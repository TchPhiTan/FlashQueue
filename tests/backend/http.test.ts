import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { randomUUID } from 'node:crypto'
import { createApp } from '../../api/app.js'
import type { Session, Order, Page, Offer, Sale, Metrics } from '../../shared/types.js'

test('HTTP: authorization, guest ownership, price validation, simulation, replay identity and admin CRUD', async (t) => {
  const local = createApp({ path: ':memory:' })
  const server = local.app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()))
    await local.close()
  })
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api'
  async function request<T>(path: string, method = 'GET', body?: unknown, token?: string, key?: string) {
    const response = await fetch(base + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(key ? { 'Idempotency-Key': key } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    return { status: response.status, data: (await response.json()) as T }
  }
  const session = async () => (await request<Session>('/sessions', 'POST', {})).data
  const a = await session(),
    b = await session()
  const buy = { saleId: 'launch', productId: 'airpods-max', quantity: 1 }
  assert.equal((await request('/admin/metrics')).status, 401)
  assert.equal((await request('/admin/metrics', 'GET', undefined, b.token)).status, 403)
  assert.equal(
    (await request('/orders', 'POST', { ...buy, quantity: 1.5 }, a.token, randomUUID())).status,
    400,
  )
  assert.equal(
    (await request('/orders', 'POST', { ...buy, expectedPrice: 1 }, a.token, randomUUID())).status,
    409,
  )
  const key = randomUUID()
  const batch = await Promise.all(
    Array.from({ length: 10 }, () => request<Order>('/orders', 'POST', buy, a.token, key)),
  )
  assert.ok(batch.every((r) => r.status === 202 && r.data.id === batch[0].data.id))
  const id = batch[0].data.id
  assert.equal((await request('/orders/' + id, 'GET', undefined, b.token)).status, 404)
  assert.equal((await request<Page<Order>>('/me/orders', 'GET', undefined, b.token)).data.total, 0)
  const credentials = { name: 'An', email: 'an@example.local', password: 'demopassword' }
  const registered = await request<Session>('/auth/register', 'POST', credentials, a.token)
  assert.equal(registered.status, 201)
  assert.equal((await request('/me', 'GET', undefined, a.token)).status, 401)
  const account = registered.data
  assert.equal((await request<Page<Order>>('/me/orders', 'GET', undefined, account.token)).data.total, 1)
  const keyB = randomUUID()
  const orderB = (await request<Order>('/orders', 'POST', buy, b.token, keyB)).data
  const signed = await request<Session>(
    '/auth/login',
    'POST',
    { email: credentials.email, password: credentials.password },
    b.token,
  )
  assert.equal(signed.status, 200)
  assert.equal((await request('/me', 'GET', undefined, b.token)).status, 401)
  assert.equal((await request<Order>('/orders', 'POST', buy, signed.data.token, keyB)).data.id, orderB.id)
  const admin = (
    await request<Session>('/auth/login', 'POST', {
      email: 'admin@flashqueue.local',
      password: 'FlashQueue123!',
    })
  ).data.token
  const newItem = await request<{ id: string }>(
    '/admin/products',
    'POST',
    { name: 'Test', price: 5000, brand: 'Test', category: 'Audio' },
    admin,
  )
  assert.equal(newItem.status, 201)
  const newSale = await request<Sale>(
    '/admin/sales',
    'POST',
    {
      name: 'Test sale',
      startsAt: Date.now() - 1000,
      endsAt: Date.now() + 60_000,
      items: [{ productId: newItem.data.id, stock: 5, price: 4000 }],
    },
    admin,
  )
  assert.equal(newSale.status, 201)
  await request('/admin/worker', 'PATCH', { paused: true }, admin)
  const sim = await request<{ submitted: number; unique: number; duplicates: number }>(
    '/admin/simulate',
    'POST',
    { count: 10, saleId: newSale.data.id, productId: newItem.data.id, duplicates: true },
    admin,
  )
  assert.deepEqual([sim.status, sim.data.submitted, sim.data.unique, sim.data.duplicates], [200, 20, 10, 10])
  const metrics = await request<Metrics>('/admin/metrics?saleId=' + newSale.data.id, 'GET', undefined, admin)
  assert.equal(metrics.data.received, 10)
  assert.equal(metrics.data.queueDepth, 10)
  assert.equal((await request('/admin/reset', 'POST', { saleId: newSale.data.id }, admin)).status, 400)
  assert.equal(
    (
      await request<Offer>(
        '/admin/inventory',
        'PATCH',
        { saleId: newSale.data.id, productId: newItem.data.id, stock: 3 },
        admin,
      )
    ).data.stock,
    3,
  )
  assert.equal((await request('/admin/products/' + newItem.data.id, 'DELETE', undefined, admin)).status, 200)
  assert.equal((await request('/products/' + newItem.data.id + '?saleId=' + newSale.data.id)).status, 404)
})
