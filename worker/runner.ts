import type { OrderRepository, QueuePort, ReceiptStore, Job } from '../api/ports.js'

/** Local delivery loop. Concurrency counts claimed messages, including simulated processing time. */
export class Worker {
  private interval?: ReturnType<typeof setInterval>
  private tasks = new Set<Promise<void>>()
  private pumping = false
  constructor(
    private queue: QueuePort,
    private receipts: ReceiptStore,
    private orders: OrderRepository,
    private delayMs = 300,
    private random: () => number = Math.random,
  ) {}
  async process(job: Job) {
    try {
      const receipt = await this.receipts.read(job.orderId)
      const { failureRate } = await this.queue.settings()
      if (this.random() * 100 < failureRate) {
        await this.orders.fail(job, 'SIMULATED_WORKER_ERROR')
        return
      }
      await this.orders.commit(job, receipt)
    } catch {
      await this.orders.fail(job, 'PROCESSING_ERROR')
    }
  }
  async deliver(job: Job) {
    await new Promise<void>((resolve) => setTimeout(resolve, this.delayMs))
    await this.process(job)
  }
  async pump() {
    if (this.pumping) return
    this.pumping = true
    try {
      while (this.interval) {
        const job = await this.queue.claim()
        if (!job) break
        const task = this.deliver(job)
        this.tasks.add(task)
        void task
          .catch((e) => console.error(JSON.stringify({ event: 'WORKER_DELIVERY_ERROR', message: String(e) })))
          .finally(() => this.tasks.delete(task))
      }
    } finally {
      this.pumping = false
    }
  }
  start() {
    if (!this.interval)
      this.interval = setInterval(() => {
        void this.pump().catch((e) =>
          console.error(JSON.stringify({ event: 'WORKER_POLL_ERROR', message: String(e) })),
        )
      }, 80)
  }
  async stop() {
    clearInterval(this.interval)
    this.interval = undefined
    // Let an outstanding asynchronous claim register its delivery before closing the database.
    while (this.pumping) await new Promise((resolve) => setTimeout(resolve, 1))
    await Promise.allSettled(this.tasks)
  }
}
