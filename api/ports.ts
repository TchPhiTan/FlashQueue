import type { Order, WorkerSettings } from '../shared/types.js'

import type { Purchase } from '../shared/order-rules.js'
export type { Purchase }
export interface StoredRequest extends Purchase {
  userId: string
  orderId: string
}
export interface Job {
  messageId: string
  orderId: string
  attempt: number
}
export type Result<T> = Promise<T> | T
/** Acceptance returns only after receipt, order and delivery intent are durable. */
export interface OrderRepository {
  accept(userId: string, key: string, input: Purchase): Result<Order>
  commit(job: Job, receipt: StoredRequest): Result<void>
  fail(job: Job, reason: string): Result<void>
}
export interface ReceiptStore {
  read(orderId: string): Result<StoredRequest>
}
export interface QueuePort {
  settings(): Result<WorkerSettings>
  claim(): Result<Job | null>
}
