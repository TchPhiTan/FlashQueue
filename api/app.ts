import { randomUUID } from 'node:crypto'
import express, { type Request, type Response, type NextFunction } from 'express'
import { ZodError } from 'zod'
import type { User } from '../shared/types.js'
import { Database } from './database.js'
import { HttpError, missing } from './errors.js'
import { seed } from './seed.js'
import { Accounts } from './accounts.js'
import { CatalogRepository } from './catalog.js'
import { LocalOrders } from './orders.js'
import { Reporting } from './reporting.js'
import { Worker } from '../worker/runner.js'
import * as schema from './schemas.js'

interface AppOptions {
  path?: string
  clock?: () => number
  secret?: string
  workerDelayMs?: number
}
export function createApp(options: AppOptions = {}) {
  const clock = options.clock ?? Date.now
  const db = new Database(options.path ?? process.env.DATABASE_PATH ?? 'data/flashqueue.sqlite')
  seed(db, clock())
  const accounts = new Accounts(db, clock, options.secret ?? process.env.JWT_SECRET)
  const catalog = new CatalogRepository(db, clock)
  const orders = new LocalOrders(db, clock)
  const reports = new Reporting(db, orders, clock)
  const worker = new Worker(orders, orders, orders, options.workerDelayMs)
  const app = express()
  app.disable('x-powered-by')
  const api = express.Router()
  app.use('/api', api)
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  api.use(express.json({ limit: '128kb' }))
  function optionalUser(req: Request): User | undefined {
    const auth = req.get('authorization')
    if (!auth) return undefined
    if (!auth.startsWith('Bearer ')) throw new HttpError(401, 'UNAUTHORIZED', 'Bearer token required')
    return accounts.identify(auth.slice(7))
  }
  function currentUser(req: Request): User {
    const user = optionalUser(req)
    if (!user) throw new HttpError(401, 'UNAUTHORIZED', 'Please sign in')
    return user
  }
  function selectedSale(req: Request) {
    return catalog.sale(schema.saleQuery.parse(req.query).saleId)
  }
  api.get('/health', (_req, res) => res.json({ mode: 'local', status: 'ok', serverTime: clock() }))
  api.post('/sessions', (_req, res) => res.status(201).json(accounts.createSession()))
  api.post('/auth/register', (req, res) => {
    const { name, email, password } = schema.register.parse(req.body)
    res.status(201).json(accounts.register(name, email, password, optionalUser(req)))
  })
  api.post('/auth/login', (req, res) => {
    const { email, password } = schema.login.parse(req.body)
    res.json(accounts.login(email, password, optionalUser(req)))
  })
  api.get('/me', (req, res) => res.json(currentUser(req)))
  api.patch('/me', (req, res) =>
    res.json(accounts.update(currentUser(req).id, schema.profile.parse(req.body))),
  )
  api.get('/sales', (_req, res) => res.json(catalog.sales()))
  api.get('/products', (req, res) => res.json(catalog.catalog(schema.saleQuery.parse(req.query).saleId)))
  api.get('/products/:id', (req, res) => {
    const item = catalog.inventory(selectedSale(req).id, true).find((p) => p.id === req.params.id)
    res.json(item ?? missing('Offer'))
  })
  api.post('/orders', async (req, res) => {
    const user = currentUser(req)
    const order = await orders.accept(
      user.id,
      schema.key.parse(req.get('Idempotency-Key')),
      schema.purchase.parse(req.body),
    )
    res.status(202).json({ ...order, statusUrl: '/api/orders/' + order.id })
  })
  api.get('/orders/:id', (req, res) => {
    const user = currentUser(req)
    const order = orders.get(req.params.id)
    if (order.userId !== user.id && user.role !== 'admin') missing('Order')
    res.json(order)
  })
  api.get('/me/orders', (req, res) =>
    res.json(reports.orders({ ...schema.listQuery.parse(req.query), userId: currentUser(req).id })),
  )

  api.use('/admin', (req, _res, next) => {
    if (currentUser(req).role !== 'admin')
      throw new HttpError(403, 'FORBIDDEN', 'Administrator access required')
    next()
  })
  api.get('/admin/products', (_req, res) => res.json(catalog.products()))
  api.post('/admin/products', (req, res) => {
    const p = schema.productFields.parse(req.body)
    const item = catalog.saveProduct({
      id: randomUUID(),
      description: '',
      descriptionEn: '',
      originalPrice: p.price,
      specs: {},
      image: '/images/airpods-max.webp',
      active: true,
      ...p,
    })
    orders.log('PRODUCT_CREATED')
    res.status(201).json(item)
  })
  api.patch('/admin/products/:id', (req, res) => {
    const p = catalog.product(req.params.id)
    const item = catalog.saveProduct({ ...p, ...schema.productFields.partial().parse(req.body) })
    orders.log('PRODUCT_UPDATED')
    res.json(item)
  })
  api.delete('/admin/products/:id', (req, res) => {
    const p = catalog.product(req.params.id)
    catalog.saveProduct({ ...p, active: false })
    orders.log('PRODUCT_ARCHIVED')
    res.json({ ok: true })
  })
  api.get('/admin/sales', (_req, res) => res.json(catalog.sales()))
  api.post('/admin/sales', (req, res) => {
    const sale = catalog.createSale(schema.saleFields.parse(req.body))
    orders.log('SALE_CREATED', { saleId: sale.id, runId: sale.runId })
    res.status(201).json(sale)
  })
  api.get('/admin/inventory', (req, res) => res.json(catalog.inventory(selectedSale(req).id)))
  api.patch('/admin/inventory', (req, res) => {
    const { saleId, productId, stock, price } = schema.inventory.parse(req.body)
    const item = catalog.setStock(saleId, productId, stock, price)
    orders.log('INVENTORY_UPDATED', { saleId, runId: catalog.sale(saleId).runId })
    res.json(item)
  })
  api.get('/admin/orders', (req, res) =>
    res.json(reports.orders({ ...schema.listQuery.parse(req.query), saleId: selectedSale(req).id })),
  )
  api.get('/admin/failures', (req, res) =>
    res.json(
      reports.orders({
        ...schema.listQuery.parse(req.query),
        saleId: selectedSale(req).id,
        status: 'FAILED',
      }),
    ),
  )
  api.get('/admin/customers', (req, res) => {
    const q = schema.listQuery.parse(req.query)
    res.json(reports.customers(q, q.search))
  })
  api.patch('/admin/customers/:id', (req, res) => {
    const user = accounts.user(req.params.id)
    if (user.role === 'admin') missing('Customer')
    res.json(accounts.update(user.id, schema.profile.parse(req.body)))
  })
  api.get('/admin/metrics', (req, res) => res.json(reports.metrics(selectedSale(req))))
  api.get('/admin/logs', (req, res) =>
    res.json(reports.logs(selectedSale(req).id, schema.paging.parse(req.query))),
  )
  api.get('/admin/worker', (_req, res) => res.json(orders.settings()))
  api.patch('/admin/worker', (req, res) => res.json(orders.configure(schema.worker.parse(req.body))))
  api.post('/admin/replay/:id', (req, res) => res.json(orders.replay(req.params.id)))
  api.post('/admin/reset', (req, res) => {
    const input = schema.reset.parse(req.body)
    const sale = catalog.reset(input.saleId, input.stock)
    orders.log('SIMULATION_RESET', { saleId: sale.id, runId: sale.runId })
    res.status(201).json(sale)
  })
  api.post('/admin/simulate', async (req, res) => {
    const { count, productId, saleId, duplicates } = schema.simulation.parse(req.body)
    const sale = catalog.sale(saleId)
    const request = { saleId, productId, quantity: 1 }
    const ids = new Set<string>()
    let submitted = 0
    for (let i = 0; i < count; i++) {
      const user = accounts.guest('Simulation ' + (i + 1))
      const key = randomUUID()
      for (let copy = 0; copy < (duplicates ? 2 : 1); copy++) {
        const received = orders.accept(user.id, key, request)
        ids.add(received.id)
        submitted++
      }
      if ((i + 1) % 10 === 0) await new Promise<void>((resolve) => setImmediate(resolve))
    }
    orders.log('BURST_SUBMITTED', { saleId, runId: sale.runId })
    res.json({ submitted, unique: ids.size, duplicates: submitted - ids.size, runId: sale.runId })
  })
  api.use((_req, _res, next) => next(new HttpError(404, 'NOT_FOUND', 'API endpoint not found')))
  api.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof ZodError) {
      const issue = error.issues[0]
      res.status(400).json({ code: 'VALIDATION_ERROR', error: issue.path.join('.') + ' ' + issue.message })
    } else if (error instanceof HttpError) {
      res.status(error.status).json({ code: error.code, error: error.message })
    } else if (
      error &&
      typeof error === 'object' &&
      'type' in error &&
      ['entity.parse.failed', 'entity.too.large'].includes(String(error.type))
    ) {
      res
        .status(error.type === 'entity.too.large' ? 413 : 400)
        .json({ code: 'INVALID_BODY', error: 'Invalid JSON request body' })
    } else {
      console.error(
        JSON.stringify({
          event: 'API_ERROR',
          message: error instanceof Error ? error.message : 'Unknown error',
        }),
      )
      res.status(500).json({ code: 'INTERNAL_ERROR', error: 'Local API could not complete this request' })
    }
  })
  return {
    app,
    db,
    accounts,
    catalog,
    orders,
    reports,
    worker,
    async close() {
      await worker.stop()
      db.close()
    },
  }
}
