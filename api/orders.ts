import { randomUUID } from 'node:crypto'
import type { Database } from './database.js'
import type { Order, WorkerSettings } from '../shared/types.js'
import type { OrderRepository, ReceiptStore, QueuePort, Job, Purchase, StoredRequest } from './ports.js'
import { purchaseSignature, validateOffer, retryDecision, RETRY_LIMIT } from '../shared/order-rules.js'
import { HttpError, missing } from './errors.js'

export const orderColumns = 'orders.*,orders.id AS orderId'

type EventDetail = {
  saleId?: string
  runId?: string
  orderId?: string
  messageId?: string
  attempt?: number
  durationMs?: number
}

export class LocalOrders implements OrderRepository, ReceiptStore, QueuePort {
  constructor(
    readonly db: Database,
    readonly clock: () => number = Date.now,
  ) {}

  log(event: string, detail: EventDetail = {}, level = 'info') {
    const { saleId, runId, orderId, messageId, attempt, durationMs } = detail
    this.db.run(
      'INSERT INTO logs(time,level,event,saleId,runId,orderId,messageId,attempt,durationMs) VALUES (?,?,?,?,?,?,?,?,?)',
      this.clock(),
      level,
      event,
      saleId ?? null,
      runId ?? null,
      orderId ?? null,
      messageId ?? null,
      attempt ?? null,
      durationMs ?? null,
    )
  }
  get(id: string): Order {
    return this.db.one<Order>(`SELECT ${orderColumns} FROM orders WHERE id=?`, id) ?? missing('Order')
  }
  read(orderId: string): StoredRequest {
    const row = this.db.one<{ body: string }>('SELECT body FROM incoming WHERE orderId=?', orderId)
    if (!row) throw new Error('MISSING_RECEIPT')
    return JSON.parse(row.body) as StoredRequest
  }
  accept(userId: string, key: string, input: Purchase): Order {
    const { saleId, productId, quantity } = input
    const signature = purchaseSignature(input)
    return this.db.atomic(() => {
      const existing = this.db.one<{ orderId: string; signature: string }>(
        'SELECT orderId,signature FROM incoming WHERE userId=? AND requestKey=?',
        userId,
        key,
      )
      if (existing) {
        if (existing.signature !== signature)
          throw new HttpError(409, 'IDEMPOTENCY_CONFLICT', 'This key belongs to a different request')
        return this.get(existing.orderId)
      }
      const offer =
        this.db.one<{
          name: string
          image: string
          price: number
          runId: string
          startsAt: number
          endsAt: number
        }>(
          `
        SELECT p.name,p.image,i.price,s.runId,s.startsAt,s.endsAt FROM inventory i
        JOIN products p ON p.id=i.productId JOIN sales s ON s.id=i.saleId
        WHERE i.saleId=? AND i.productId=? AND p.active=1`,
          saleId,
          productId,
        ) ?? missing('Offer')
      const now = this.clock()
      const invalid = validateOffer(input, offer, now)
      if (invalid === 'SALE_CLOSED')
        throw new HttpError(409, 'SALE_CLOSED', 'Sale is outside its purchase window')
      if (invalid === 'PRICE_CHANGED') throw new HttpError(409, 'PRICE_CHANGED', 'Offer price changed')
      const orderId = randomUUID()
      const messageId = randomUUID()
      const body: StoredRequest = { ...input, userId, orderId }
      this.db.run(
        'INSERT INTO incoming VALUES (?,?,?,?,?,?)',
        `incoming/${saleId}/${orderId}.json`,
        userId,
        key,
        signature,
        orderId,
        JSON.stringify(body),
      )
      this.db.run(
        `INSERT INTO orders(id,userId,saleId,runId,productId,productName,image,quantity,unitPrice,total,status,createdAt,updatedAt)
        VALUES (?,?,?,?,?,?,?,?,?,?, 'PENDING',?,?)`,
        orderId,
        userId,
        saleId,
        offer.runId,
        productId,
        offer.name,
        offer.image,
        quantity,
        offer.price,
        quantity * offer.price,
        now,
        now,
      )
      this.db.run("INSERT INTO messages VALUES (?,?,'READY',?,0)", messageId, orderId, now)
      this.log('ORDER_ACCEPTED', { saleId, runId: offer.runId, orderId, messageId, attempt: 0 })
      return this.get(orderId)
    })
  }
  settings(): WorkerSettings {
    const settings = Object.fromEntries(
      this.db
        .all<{ key: string; value: string }>(
          "SELECT * FROM settings WHERE key IN ('paused','concurrency','failureRate')",
        )
        .map((r) => [r.key, r.value]),
    )
    const { n: active } = this.db.one<{ n: number }>("SELECT COUNT(*) n FROM messages WHERE state='LEASED'")!
    return {
      paused: settings.paused === 'true',
      concurrency: Number(settings.concurrency),
      failureRate: Number(settings.failureRate),
      maxAttempts: RETRY_LIMIT,
      active,
    }
  }
  configure(changes: Partial<Pick<WorkerSettings, 'paused' | 'concurrency' | 'failureRate'>>) {
    return this.db.atomic(() => {
      for (const [key, value] of Object.entries(changes))
        this.db.run('UPDATE settings SET value=? WHERE key=?', String(value), key)
      this.log('WORKER_CONFIGURED')
      return this.settings()
    })
  }
  claim(orderId?: string): Job | null {
    return this.db.atomic(() => {
      const now = this.clock()
      const expired = this.db.all<Job>(
        `SELECT m.id messageId,m.orderId,o.attempts attempt FROM messages m
        JOIN orders o ON o.id=m.orderId WHERE m.state='LEASED' AND m.availableAt<=?`,
        now,
      )
      for (const job of expired) this.failWithinTransaction(job, 'LEASE_EXPIRED')
      const settings = this.settings()
      if (settings.paused || settings.active >= settings.concurrency) return null
      const msg = this.db.one<{ id: string; orderId: string }>(
        `SELECT id,orderId FROM messages WHERE state='READY'
        AND availableAt<=? ${orderId ? 'AND orderId=?' : ''} ORDER BY availableAt,rowid LIMIT 1`,
        now,
        ...(orderId ? [orderId] : []),
      )
      if (!msg) return null
      this.db.run(
        "UPDATE messages SET state='LEASED', deliveries=deliveries+1,availableAt=? WHERE id=?",
        now + 5_000,
        msg.id,
      )
      this.db.run(
        "UPDATE orders SET status='PROCESSING',attempts=attempts+1,updatedAt=? WHERE id=?",
        now,
        msg.orderId,
      )
      const order = this.get(msg.orderId)
      const job = { orderId: order.id, messageId: msg.id, attempt: order.attempts }
      this.log('PROCESSING', { ...order, ...job })
      return job
    })
  }
  private isCurrent(job: Job) {
    return this.db.one<{ deliveries: number }>(
      `SELECT m.deliveries FROM messages m JOIN orders o ON o.id=m.orderId
      WHERE m.id=? AND m.orderId=? AND m.state='LEASED' AND o.status='PROCESSING' AND o.attempts=?`,
      job.messageId,
      job.orderId,
      job.attempt,
    )
  }
  commit(job: Job, receipt: StoredRequest) {
    this.db.atomic(() => {
      if (!this.isCurrent(job)) return // Late delivery after commit or expired lease.
      const order = this.get(job.orderId)
      if (
        receipt.orderId !== order.id ||
        receipt.quantity !== order.quantity ||
        receipt.productId !== order.productId ||
        receipt.saleId !== order.saleId
      )
        throw new Error('INVALID_RECEIPT')
      const now = this.clock()
      const change = this.db.run(
        'UPDATE inventory SET stock=stock-? WHERE saleId=? AND productId=? AND stock>=?',
        order.quantity,
        order.saleId,
        order.productId,
        order.quantity,
      )
      const status = change.changes ? 'CONFIRMED' : 'REJECTED_OUT_OF_STOCK'
      this.db.run(
        'UPDATE orders SET status=?,errorCode=?,updatedAt=?,completedAt=? WHERE id=?',
        status,
        change.changes ? null : 'OUT_OF_STOCK',
        now,
        now,
        order.id,
      )
      this.db.run('DELETE FROM messages WHERE id=?', job.messageId)
      this.log(status, { ...order, ...job, durationMs: now - order.updatedAt })
    })
  }
  private failWithinTransaction(job: Job, reason: string) {
    const lease = this.isCurrent(job)
    if (!lease) return
    const order = this.get(job.orderId)
    const now = this.clock()
    const { deadLetter: terminal, status, delayMs } = retryDecision(lease.deliveries)
    this.db.run(
      'UPDATE orders SET status=?,errorCode=?,updatedAt=?,completedAt=? WHERE id=?',
      status,
      reason,
      now,
      terminal ? now : null,
      order.id,
    )
    this.db.run(
      'UPDATE messages SET state=?,availableAt=? WHERE id=?',
      terminal ? 'DLQ' : 'READY',
      now + delayMs,
      job.messageId,
    )
    this.log(status, { ...order, ...job, durationMs: now - order.updatedAt }, terminal ? 'error' : 'warn')
  }
  fail(job: Job, reason: string) {
    this.db.atomic(() => this.failWithinTransaction(job, reason))
  }
  replay(id: string) {
    return this.db.atomic(() => {
      const order = this.get(id)
      if (order.status !== 'FAILED')
        throw new HttpError(409, 'NOT_FAILED', 'Only failed orders can be replayed')
      const msg = this.db.one<{ id: string }>("SELECT id FROM messages WHERE state='DLQ' AND orderId=?", id)
      if (!msg) throw new HttpError(409, 'MISSING_DLQ_MESSAGE', 'No dead-letter message')
      const now = this.clock()
      this.db.run("UPDATE messages SET state='READY',availableAt=?,deliveries=0 WHERE id=?", now, msg.id)
      this.db.run(
        "UPDATE orders SET status='PENDING',updatedAt=?,completedAt=NULL,errorCode=NULL WHERE id=?",
        now,
        id,
      )
      this.log('REPLAYED', { ...order, messageId: msg.id, attempt: order.attempts })
      return this.get(id)
    })
  }
}
