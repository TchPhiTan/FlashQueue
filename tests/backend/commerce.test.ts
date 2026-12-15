import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../../api/app.js'

function fixture(path = ':memory:') {
  let now = Date.now()
  const local = createApp({ path, clock: () => now })
  const customer = local.accounts.guest()
  const buy = { saleId: 'launch', productId: 'airpods-max', quantity: 1 }
  const accept = (key = randomUUID()) => local.orders.accept(customer.id, key, buy)
  const stock = () => local.catalog.inventory('launch').find((p) => p.id === buy.productId)!.stock
  return {
    local,
    customer,
    buy,
    accept,
    stock,
    advance: (ms: number) => {
      now += ms
    },
  }
}

test('T02/T03/T04/T08: 15 accepted, inventory 5, paused backlog, safe replay before and after commit', async (t) => {
  const { local, buy, customer, stock, advance } = fixture()
  t.after(() => local.close())
  local.catalog.setStock('launch', buy.productId, 5)
  local.orders.configure({ paused: true, concurrency: 4 })
  const keys = Array.from({ length: 15 }, () => randomUUID())
  const received = await Promise.all(
    [...keys, ...Array<string>(9).fill(keys[0])].map(async (key) =>
      local.orders.accept(customer.id, key, buy),
    ),
  )
  assert.equal(new Set(received.map((o) => o.id)).size, 15)
  assert.equal(local.orders.claim(), null)
  assert.equal(local.reports.metrics(local.catalog.sale()).queueDepth, 15)
  assert.throws(() => local.orders.accept(customer.id, keys[0], { ...buy, quantity: 2 }), /different request/)
  local.orders.configure({ paused: false })
  const batch = Array.from({ length: 4 }, () => local.orders.claim()!)
  assert.equal(local.orders.claim(), null)
  advance(50)
  for (const job of batch) {
    const receipt = local.orders.read(job.orderId)
    local.orders.commit(job, receipt)
    local.orders.commit(job, receipt) // lost acknowledgement
  }
  for (let job = local.orders.claim(); job; job = local.orders.claim()) await local.worker.process(job)
  const metrics = local.reports.metrics(local.catalog.sale())
  assert.equal(metrics.confirmed, 5)
  assert.equal(metrics.rejected, 10)
  assert.equal(metrics.failed, 0)
  assert.equal(metrics.queueDepth, 0)
  assert.equal(metrics.samples.at(-1)?.backlog, 0)
  assert.equal(
    metrics.samples.reduce((sum, s) => sum + s.incoming, 0),
    15,
  )
  assert.equal(
    metrics.samples.reduce((sum, s) => sum + s.completed, 0),
    15,
  )
  assert.equal(metrics.samples.at(-1)?.active, 0)
  assert.equal(stock(), 0)
  advance(2 * 86_400_000) // an old accepted key remains valid after closure
  assert.equal(local.orders.accept(customer.id, keys[0], buy).id, received[0].id)
  assert.throws(() => local.orders.accept(customer.id, randomUUID(), buy), /window/)
})

test('T05: five delivery attempts, durable dead letter, redrive after repair, protected terminal orders', async (t) => {
  const { local, buy, stock, advance, accept } = fixture()
  t.after(() => local.close())
  local.catalog.setStock('launch', buy.productId, 2)
  const bad = accept()
  const good = accept()
  const first = local.orders.claim()!,
    second = local.orders.claim()!
  local.orders.configure({ failureRate: 100 })
  await local.worker.process(first)
  local.orders.configure({ failureRate: 0 })
  await local.worker.process(second)
  assert.equal(local.orders.get(good.id).status, 'CONFIRMED')
  local.orders.configure({ failureRate: 100 })
  while (local.orders.get(bad.id).status !== 'FAILED') {
    advance(2000)
    await local.worker.process(local.orders.claim()!)
  }
  assert.equal(local.orders.get(bad.id).attempts, 5)
  assert.equal(local.orders.claim(), null)
  assert.equal(stock(), 1)
  assert.throws(() => local.orders.replay(good.id), /Only failed/)
  local.orders.configure({ failureRate: 0 })
  assert.equal(local.orders.replay(bad.id).status, 'PENDING')
  await local.worker.process(local.orders.claim()!)
  assert.equal(local.orders.get(bad.id).attempts, 6)
  assert.equal(local.orders.get(bad.id).status, 'CONFIRMED')
  assert.equal(stock(), 0)
})

test('SQLite restart keeps identity and accepted receipts; expired lease is recovered with stale ACK harmless', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'flashqueue-test-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const path = join(folder, 'flashqueue.sqlite')
  const a = fixture(path)
  const session = a.local.accounts.createSession()
  const key = randomUUID()
  const order = a.local.orders.accept(session.user.id, key, a.buy)
  const lost = a.local.orders.claim()!
  const startStock = a.stock()
  await a.local.close()
  const b = fixture(path)
  t.after(() => b.local.close())
  b.advance(10_000)
  assert.equal(b.local.accounts.identify(session.token).id, session.user.id)
  assert.equal(b.local.orders.accept(session.user.id, key, b.buy).id, order.id)
  assert.equal(b.local.orders.claim(), null) // lease -> backoff
  b.advance(2000)
  const replacement = b.local.orders.claim()!
  b.local.orders.commit(lost, b.local.orders.read(order.id))
  assert.equal(b.stock(), startStock)
  await b.local.worker.process(replacement)
  assert.equal(b.stock(), startStock - 1)
  assert.equal(b.local.orders.get(order.id).status, 'CONFIRMED')
})

test('updating remaining inventory reconciles confirmed units and preserves price snapshots across sales', async (t) => {
  const { local, customer, buy, stock } = fixture()
  t.after(() => local.close())
  const { id, total } = local.orders.accept(customer.id, randomUUID(), { ...buy, quantity: 2 })
  await local.worker.process(local.orders.claim()!)
  const remaining = local.catalog.setStock('launch', buy.productId, 4, 100)
  assert.equal(remaining.initialStock, 6)
  assert.equal(stock(), 4)
  assert.equal(local.orders.get(id).total, total)
  assert.throws(
    () => local.orders.accept(customer.id, randomUUID(), { ...buy, expectedPrice: total }),
    /price changed/,
  )
  const fresh = local.catalog.reset('launch', 7)
  assert.notEqual(fresh.runId, local.catalog.sale('launch').runId)
  assert.equal(local.catalog.catalog().sale.id, fresh.id)
  assert.equal(local.reports.metrics(fresh).received, 0)
  assert.equal(local.catalog.inventory(fresh.id)[0].stock, 7)
  assert.equal(local.reports.metrics(local.catalog.sale('launch')).confirmed, 1)
})

test('audit repairs a missing pending delivery while retaining final orders and balance', async (t) => {
  const { reconcile } = await import('../../api/reconcile.js')
  const { local, stock, accept } = fixture()
  t.after(() => local.close())
  const original = stock(),
    o = accept()
  local.db.run('DELETE FROM messages WHERE orderId=?', o.id)
  assert.equal(reconcile(local.db).missingJobs[0].orderId, o.id)
  assert.deepEqual(reconcile(local.db, true, local.orders.clock).restored, [o.id])
  await local.worker.process(local.orders.claim()!)
  assert.deepEqual(reconcile(local.db, true, local.orders.clock).restored, [])
  assert.deepEqual(reconcile(local.db).inconsistencies, [])
  assert.equal(stock(), original - 1)
})
