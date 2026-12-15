import express from 'express'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, writeFile, readFile, mkdtemp, rm, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { randomUUID, createHash } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { createApp } from '../../api/app.js'
import { key as keySchema, purchase } from '../../api/schemas.js'
import { reconcile } from '../../api/reconcile.js'
import type { LogEntry, Order } from '../../shared/types.js'

type Mode = 'sync' | 'async'
interface VU {
  vu: number
  requests: number
  postStatus: number | null
  orderId: string | null
  status: string | null
  apiMs: number | null
  observedMs: number | null
  polls: number
  timeouts: number
  http429: number
  http5xx: number
}
const concurrency = 2,
  serviceMs = 300,
  initialStock = 5
const k6 = process.env.K6_BIN || 'k6'
const reportRoot = resolve(
  process.env.BENCH_OUTPUT ?? join('evidence', 'local-' + new Date().toISOString().replace(/[:.]/g, '-')),
)
const temp = await mkdtemp(join(tmpdir(), 'flashqueue-benchmark-'))
const vus = (process.env.BENCH_VUS ?? '1,5,10,20').split(',').map(Number)
const repeats = Number(process.env.BENCH_REPEATS ?? 3)
const modes = (process.env.BENCH_MODES ?? 'async,sync').split(',') as Mode[]
if (
  !vus.every((n) => Number.isInteger(n) && n >= 1 && n <= 300) ||
  !Number.isInteger(repeats) ||
  repeats < 1 ||
  repeats > 10 ||
  !modes.every((m) => m === 'async' || m === 'sync')
)
  throw new Error('Invalid benchmark parameters')
const writeJson = (file: string, value: unknown) => writeFile(file, JSON.stringify(value, null, 2) + '\n')

function percentile(values: number[], p: number) {
  if (!values.length) return null
  return values.toSorted((a, b) => a - b)[Math.max(0, Math.ceil(values.length * p) - 1)]
}
async function fingerprint() {
  const hash = createHash('sha256')
  for (const folder of ['api', 'worker', 'shared', 'tests/load']) {
    for (const file of (await readdir(folder)).filter((n) => /\.(ts|js)$/.test(n)).sort()) {
      hash.update(join(folder, file)).update(await readFile(join(folder, file)))
    }
  }
  return hash.digest('hex')
}
async function runK6(dir: string, env: Record<string, string>) {
  const processK6 = spawn(
    k6,
    [
      'run',
      '--quiet',
      '--log-format',
      'raw',
      '--no-color',
      '--console-output',
      join(dir, 'vu.log'),
      '--summary-export',
      join(dir, 'k6-summary.json'),
      'tests/load/purchase.k6.js',
    ],
    { env: { ...process.env, ...env, K6_NO_USAGE_REPORT: 'true' }, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  const output: string[] = []
  processK6.stdout.on('data', (chunk) => output.push(String(chunk)))
  processK6.stderr.on('data', (chunk) => output.push(String(chunk)))
  const [code] = await once(processK6, 'exit')
  await writeFile(join(dir, 'k6-output.txt'), output.join(''))
  return code
}
async function run(mode: Mode, customers: number, repeat: number) {
  const local = createApp({ path: join(temp, randomUUID() + '.sqlite'), workerDelayMs: serviceMs })
  const now = Date.now()
  const sale = local.catalog.createSale({
    name: `K6 ${mode} · ${customers} VU · ${repeat}`,
    startsAt: now - 60_000,
    endsAt: now + 3_600_000,
    items: [{ productId: 'airpods-max', stock: initialStock }],
  })
  local.orders.configure({ concurrency, failureRate: 0, paused: false })
  const app = express()
  if (mode === 'sync') {
    // Benchmark-only baseline: each HTTP handler waits for its own delivery slot and performs the worker's transaction.
    // This route is absent from the storefront server. Async mode runs the normal background delivery loop instead.
    app.post('/api/benchmark/orders', express.json(), async (req, res) => {
      const user = local.accounts.identify((req.get('Authorization') ?? '').replace(/^Bearer /, ''))
      const accepted = local.orders.accept(
        user.id,
        keySchema.parse(req.get('Idempotency-Key')),
        purchase.parse(req.body),
      )
      const deadline = Date.now() + 60_000
      while (Date.now() < deadline) {
        const job = local.orders.claim(accepted.id)
        if (job) await local.worker.deliver(job)
        const order = local.orders.get(accepted.id)
        if (order.completedAt !== null) {
          res.json(order)
          return
        }
        await delay(15)
      }
      res.status(503).json({ error: 'Benchmark timed out' })
    })
  } else local.worker.start()
  app.use(local.app)
  const server = app.listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const dir = join(reportRoot, sale.runId)
    await mkdir(dir, { recursive: true })
    await writeJson(join(dir, 'configuration.json'), {
      mode,
      customers,
      repeat,
      concurrency,
      serviceMs,
      initialStock,
      sale,
    })
    const k6Exit = await runK6(dir, {
      VUS: String(customers),
      RUN_ID: sale.runId,
      SALE_ID: sale.id,
      MODE: mode,
      BASE_URL: 'http://127.0.0.1:' + (server.address() as AddressInfo).port,
    })
    const raw = await readFile(join(dir, 'vu.log'), 'utf8')
    const rows: VU[] = raw
      .split(/\r?\n/)
      .filter((line) => line.trim().startsWith('{'))
      .map((line) => JSON.parse(line))
    const orders = local.reports.orders({ saleId: sale.id, page: 1, pageSize: customers }).items
    const trace = local.db.all<LogEntry>('SELECT * FROM logs WHERE saleId=? ORDER BY id', sale.id)
    const report = local.reports.metrics(sale)
    const audit = reconcile(local.db)
    const ids = new Set(rows.map((row) => row.orderId).filter((id): id is string => !!id))
    const stored = new Set(orders.map((o) => o.id))
    const missingIds = Array.from(ids).filter((id) => !stored.has(id))
    const unacknowledged = Array.from(stored).filter((id) => !ids.has(id))
    const starts = orders.map((o) => o.createdAt),
      ends = orders.flatMap((o) => (o.completedAt === null ? [] : [o.completedAt]))
    const span = starts.length && ends.length ? Math.max(...ends) - Math.min(...starts) : null
    const drain = starts.length && ends.length ? Math.max(...ends) - Math.max(...starts) : null
    let depth = 0,
      maxBacklog = 0
    for (const event of trace) {
      if (['ORDER_ACCEPTED', 'REPLAYED', 'RETRYING'].includes(event.event)) depth++
      else if (event.event === 'PROCESSING') depth--
      maxBacklog = Math.max(maxBacklog, depth)
    }
    const orderLatency = (o: Order) => (o.completedAt !== null ? [o.completedAt - o.createdAt] : [])
    const summary = {
      mode,
      customers,
      repeat,
      saleId: sale.id,
      runId: sale.runId,
      k6Exit,
      vuRecords: rows.length,
      httpRequests: rows.reduce((n, r) => n + r.requests, 0),
      posts: rows.filter((r) => r.postStatus !== null).length,
      http202: rows.filter((r) => r.postStatus === 202).length,
      http200Sync: rows.filter((r) => r.postStatus === 200).length,
      http429: rows.reduce((n, r) => n + r.http429, 0),
      http5xx: rows.reduce((n, r) => n + r.http5xx, 0),
      timeouts: rows.reduce((n, r) => n + r.timeouts, 0),
      uniqueResponses: ids.size,
      duplicateResponses: rows.filter((r) => r.orderId).length - ids.size,
      missingIds,
      unacknowledged,
      p95ApiMs: percentile(
        rows.flatMap((r) => (r.apiMs === null ? [] : [r.apiMs])),
        0.95,
      ),
      p95TerminalMs: percentile(orders.flatMap(orderLatency), 0.95),
      p95ObservedMs: percentile(
        rows.flatMap((r) => (r.observedMs === null ? [] : [r.observedMs])),
        0.95,
      ),
      throughputPerSecond: span ? (ends.length * 1000) / span : null,
      firstAcceptToLastTerminalMs: span,
      afterFinalAcceptToLastTerminalMs: drain,
      maxBacklog,
      received: report.received,
      confirmed: report.confirmed,
      outOfStock: report.rejected,
      failed: report.failed,
      remaining: report.remaining,
    }
    await writeJson(join(dir, 'orders.json'), orders)
    await writeJson(join(dir, 'events.json'), trace)
    await writeJson(join(dir, 'reconciliation.json'), audit)
    await writeJson(join(dir, 'result.json'), summary)
    if (
      k6Exit !== 0 ||
      rows.length !== customers ||
      ids.size !== customers ||
      orders.length !== customers ||
      missingIds.length ||
      unacknowledged.length ||
      report.confirmed !== Math.min(customers, initialStock) ||
      report.rejected !== Math.max(0, customers - initialStock) ||
      audit.inconsistencies.length
    ) {
      throw new Error('Benchmark failed. Inspect ' + dir)
    }
    return summary
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()))
    await local.close()
  }
}

try {
  const binary = spawnSync(k6, ['version'], { encoding: 'utf8' })
  if (binary.status !== 0) throw new Error('Set K6_BIN to a local k6 executable.')
  await mkdir(reportRoot, { recursive: true })
  const git = spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' })
  await writeJson(join(reportRoot, 'environment.json'), {
    measuredAt: new Date().toISOString(),
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    k6: binary.stdout.trim(),
    commit: git.status === 0 ? git.stdout.trim() : null,
    sourceSha256: await fingerprint(),
    vus,
    repeats,
    modes,
    concurrency,
    serviceMs,
    initialStock,
    pollIntervalMs: 100,
  })
  const summary = []
  for (const customers of vus)
    for (let repeat = 1; repeat <= repeats; repeat++)
      for (const mode of modes) {
        const result = await run(mode, customers, repeat)
        summary.push(result)
        await writeJson(join(reportRoot, 'summary.json'), summary)
        console.log(
          `${mode} · ${customers} VU · ${repeat}/${repeats} · ${result.confirmed} confirmed · ${result.outOfStock} out of stock`,
        )
      }
  console.log(reportRoot)
} finally {
  await rm(temp, { recursive: true, force: true })
}
