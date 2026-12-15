import type { SQLInputValue } from 'node:sqlite'
import type { Database } from './database.js'
import type { Sale, Sample, Metrics, Page, Order, LogEntry, User, Status } from '../shared/types.js'
import { userColumns } from './accounts.js'
import { LocalOrders, orderColumns } from './orders.js'

export type Paging = { page: number; pageSize: number }
export type OrderFilter = Paging & { saleId?: string; userId?: string; status?: Status; search?: string }
type Totals = {
  received: number
  pending: number
  processing: number
  retrying: number
  confirmed: number
  rejected: number
  failed: number
  revenue: number
  averageMs: number | null
}

export class Reporting {
  constructor(
    private db: Database,
    private engine: LocalOrders,
    private clock: () => number = Date.now,
  ) {}
  private page<T>(
    columns: string,
    from: string,
    sort: string,
    args: SQLInputValue[],
    paging: Paging,
  ): Page<T> {
    const { page, pageSize } = paging
    const { total } = this.db.one<{ total: number }>('SELECT COUNT(*) total ' + from, ...args)!
    const items = this.db.all<T>(
      `SELECT ${columns} ${from} ORDER BY ${sort} LIMIT ? OFFSET ?`,
      ...args,
      pageSize,
      (page - 1) * pageSize,
    )
    return { items, total, page, pageSize }
  }
  orders(filters: OrderFilter): Page<Order> {
    const { saleId, userId, status, search } = filters
    const conditions: string[] = []
    const args: SQLInputValue[] = []
    for (const [key, value] of Object.entries({ saleId, userId, status })) {
      if (value) {
        conditions.push(key + '=?')
        args.push(value)
      }
    }
    if (search) {
      conditions.push('(instr(lower(id), lower(?))>0 OR instr(lower(productName),lower(?))>0)')
      args.push(search, search)
    }
    return this.page(
      orderColumns,
      'FROM orders ' + (conditions.length ? 'WHERE ' + conditions.join(' AND ') : ''),
      'createdAt DESC,rowid DESC',
      args,
      filters,
    )
  }
  customers(paging: Paging, search = ''): Page<User & { orderCount: number }> {
    return this.page(
      userColumns + ', (SELECT COUNT(*) FROM orders o WHERE o.userId=users.id) orderCount',
      "FROM users WHERE role IN ('customer','guest') AND (instr(lower(name),lower(?))>0 OR instr(lower(email),lower(?))>0)",
      'createdAt DESC,users.rowid DESC',
      [search, search],
      paging,
    )
  }
  logs(saleId: string, paging: Paging): Page<LogEntry> {
    return this.page('*', 'FROM logs WHERE saleId=? OR saleId IS NULL', 'id DESC', [saleId], paging)
  }
  private samples(sale: Sale, now: number): Sample[] {
    const interval = 5000
    const firstLog = this.db.one<{ time: number }>(
      'SELECT time FROM logs WHERE saleId=? AND orderId IS NOT NULL ORDER BY time LIMIT 1',
      sale.id,
    )
    if (!firstLog) return []
    const end = Math.floor(now / interval) * interval
    const start = Math.max(Math.floor(firstLog.time / interval) * interval, end - 59 * interval)
    const history = this.db.all<{ bucket: number; event: string; n: number }>(
      `
      SELECT CASE WHEN time<? THEN -1 ELSE CAST(time/? AS INTEGER)*? END bucket,event,COUNT(*) n
      FROM logs WHERE saleId=? AND orderId IS NOT NULL GROUP BY bucket,event ORDER BY bucket`,
      start,
      interval,
      interval,
      sale.id,
    )
    let ready = 0,
      active = 0
    const buckets = new Map<number, Map<string, number>>()
    for (const row of history) {
      if (!buckets.has(row.bucket)) buckets.set(row.bucket, new Map())
      buckets.get(row.bucket)!.set(row.event, row.n)
    }
    const result: Sample[] = []
    function accumulate(time: number) {
      const events = buckets.get(time)
      const count = (name: string) => events?.get(name) ?? 0
      const incoming = count('ORDER_ACCEPTED'),
        processing = count('PROCESSING'),
        retry = count('RETRYING')
      const confirmed = count('CONFIRMED'),
        failed = count('FAILED'),
        rejected = count('REJECTED_OUT_OF_STOCK')
      const completed = confirmed + failed + rejected
      ready += incoming + count('REPLAYED') + retry - processing
      active += processing - retry - completed
      return { time, incoming, completed, backlog: ready, active, confirmed, failed, rejected }
    }
    accumulate(-1)
    for (let time = start; time <= end; time += interval) result.push(accumulate(time))
    return result
  }
  metrics(sale: Sale): Metrics {
    const counts = this.db.one<Totals>(
      `SELECT COUNT(*) received,
      COUNT(*) FILTER(WHERE status='PENDING') pending, COUNT(*) FILTER(WHERE status='PROCESSING') processing,
      COUNT(*) FILTER(WHERE status='RETRYING') retrying, COUNT(*) FILTER(WHERE status='CONFIRMED') confirmed,
      COUNT(*) FILTER(WHERE status='REJECTED_OUT_OF_STOCK') rejected, COUNT(*) FILTER(WHERE status='FAILED') failed,
      COALESCE(SUM(total) FILTER(WHERE status='CONFIRMED'),0) revenue, AVG(completedAt-createdAt) averageMs
      FROM orders WHERE saleId=?`,
      sale.id,
    )!
    const completed = counts.confirmed + counts.rejected + counts.failed
    const latency = completed
      ? this.db.one<{ ms: number }>(
          `SELECT completedAt-createdAt ms FROM orders
      WHERE saleId=? AND completedAt IS NOT NULL ORDER BY ms LIMIT 1 OFFSET ?`,
          sale.id,
          Math.ceil(0.95 * completed) - 1,
        )
      : null
    const { remaining } = this.db.one<{ remaining: number }>(
      'SELECT COALESCE(SUM(stock),0) remaining FROM inventory WHERE saleId=?',
      sale.id,
    )!
    const serverTime = this.clock()
    return {
      ...counts,
      sale,
      serverTime,
      remaining,
      queueDepth: counts.pending + counts.retrying,
      worker: this.engine.settings(),
      samples: this.samples(sale, serverTime),
      p95Ms: latency?.ms ?? null,
    }
  }
}
