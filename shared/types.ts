export type Role = 'guest' | 'customer' | 'admin'
export interface User {
  id: string
  name: string
  email: string
  role: Role
  phone: string
  address: string
  createdAt: number
}
export interface Product {
  id: string
  name: string
  brand: string
  category: string
  description: string
  descriptionEn: string
  image: string
  price: number
  originalPrice: number
  active: boolean
  specs: Record<string, string>
}
export interface Offer extends Product {
  stock: number
  initialStock: number
  saleId: string
}
export interface Sale {
  id: string
  name: string
  runId: string
  startsAt: number
  endsAt: number
  createdAt: number
}
export interface Catalog {
  products: Offer[]
  sale: Sale
  sales: Sale[]
  serverTime: number
}
export type Status = 'PENDING' | 'PROCESSING' | 'RETRYING' | 'CONFIRMED' | 'REJECTED_OUT_OF_STOCK' | 'FAILED'
export interface Order {
  id: string
  orderId: string
  userId: string
  saleId: string
  runId: string
  productId: string
  productName: string
  image: string
  quantity: number
  unitPrice: number
  total: number
  status: Status
  attempts: number
  errorCode: string | null
  createdAt: number
  updatedAt: number
  completedAt: number | null
}
export interface WorkerSettings {
  paused: boolean
  concurrency: number
  failureRate: number
  active: number
  maxAttempts: number
}
export interface Sample {
  time: number
  incoming: number
  completed: number
  backlog: number
  active: number
  confirmed: number
  failed: number
  rejected: number
}
export interface Metrics {
  sale: Sale
  serverTime: number
  received: number
  pending: number
  processing: number
  retrying: number
  confirmed: number
  rejected: number
  failed: number
  remaining: number
  revenue: number
  queueDepth: number
  worker: WorkerSettings
  samples: Sample[]
  p95Ms: number | null
  averageMs: number | null
}
export interface LogEntry {
  id: number
  time: number
  level: string
  event: string
  saleId: string | null
  runId: string | null
  orderId: string | null
  messageId: string | null
  attempt: number | null
  durationMs: number | null
}
export interface Page<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}
export interface Session {
  token: string
  user: User
}
