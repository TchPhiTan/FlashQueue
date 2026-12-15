import { MAX_ORDER_QUANTITY } from '../../shared/order-rules'

export interface PaymentAttempt {
  key: string
  price: number
}
export interface CartLine {
  productId: string
  saleId: string
  quantity: number
  attempt?: PaymentAttempt
}
export const cartKey = (ownerId: string) => 'flashqueue.cart.' + ownerId
export const sameOffer = (a: CartLine, b: CartLine) => a.saleId === b.saleId && a.productId === b.productId
export const sameLine = (a: CartLine, b: CartLine) => sameOffer(a, b) && a.attempt?.key === b.attempt?.key

export function readCart(ownerId: string): CartLine[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(cartKey(ownerId)) ?? '[]')
    if (!Array.isArray(value)) return []
    return value.filter(
      (line) =>
        line &&
        typeof line.productId === 'string' &&
        typeof line.saleId === 'string' &&
        Number.isInteger(line.quantity) &&
        line.quantity >= 1 &&
        line.quantity <= MAX_ORDER_QUANTITY &&
        (!line.attempt || (typeof line.attempt.key === 'string' && Number.isFinite(line.attempt.price))),
    )
  } catch {
    return []
  }
}

// A pending line is an exact request that may already have committed on the server.
// It keeps its quantity, price and key when its owner's carts are merged.
export function mergeCart(existing: CartLine[], incoming: CartLine[]) {
  const merged = existing.map((line) => ({ ...line }))
  for (const line of incoming) {
    const found = merged.find((item) => sameLine(item, line))
    if (!found) merged.push({ ...line })
    else if (!found.attempt) found.quantity = Math.min(MAX_ORDER_QUANTITY, found.quantity + line.quantity)
  }
  return merged
}
