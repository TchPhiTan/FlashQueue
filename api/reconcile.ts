import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { Database } from './database.js'
import { LocalOrders } from './orders.js'

/** Audit every receipt and sale. Repair only nonterminal orders with a receipt and no queue entry. */
export function reconcile(db: Database, repair = false, clock: () => number = Date.now) {
  return db.atomic(() => {
    const engine = new LocalOrders(db, clock)
    const missingOrders = db.all<{ orderId: string }>(
      `SELECT r.orderId FROM incoming r LEFT JOIN orders o ON r.orderId=o.id WHERE o.id IS NULL`,
    )
    const missingReceipts = db.all<{ orderId: string }>(
      `SELECT o.id orderId FROM orders o LEFT JOIN incoming r ON r.orderId=o.id WHERE r.path IS NULL`,
    )
    const missingJobs = db.all<{
      orderId: string
      status: string
    }>(`SELECT o.id orderId,o.status FROM orders o JOIN incoming r ON r.orderId=o.id
      LEFT JOIN messages m ON m.orderId=o.id WHERE m.id IS NULL AND o.status IN ('PENDING','RETRYING','PROCESSING')`)
    const inventory = db.all<{
      saleId: string
      productId: string
      initialStock: number
      stock: number
      confirmedUnits: number
    }>(`
      SELECT i.saleId,i.productId,i.initialStock,i.stock,COALESCE(SUM(o.quantity),0) confirmedUnits FROM inventory i
      LEFT JOIN orders o ON o.saleId=i.saleId AND o.productId=i.productId AND o.status='CONFIRMED' GROUP BY i.saleId,i.productId`)
    const inconsistencies = inventory.filter((r) => r.initialStock - r.confirmedUnits !== r.stock)
    const restored: string[] = []
    if (repair)
      for (const row of missingJobs) {
        const o = engine.get(row.orderId)
        const messageId = randomUUID()
        db.run("INSERT INTO messages VALUES (?,?,'READY',?,0)", messageId, o.id, clock())
        if (o.status === 'PROCESSING') {
          db.run(
            "UPDATE orders SET status='RETRYING',updatedAt=?,errorCode='MISSING_DELIVERY' WHERE id=?",
            clock(),
            o.id,
          )
          engine.log('RETRYING', { ...o, orderId: o.id, messageId, attempt: o.attempts }, 'warn')
        }
        engine.log('DELIVERY_RESTORED', { ...o, orderId: o.id, messageId, attempt: o.attempts }, 'warn')
        restored.push(o.id)
      }
    return { missingOrders, missingReceipts, missingJobs, inconsistencies, restored }
  })
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = process.env.DATABASE_PATH ?? 'data/flashqueue.sqlite'
  if (!existsSync(path)) throw new Error('No initialized SQLite database at ' + path)
  const db = new Database(path)
  try {
    console.log(JSON.stringify(reconcile(db, process.argv.includes('--repair')), null, 2))
  } finally {
    db.close()
  }
}
