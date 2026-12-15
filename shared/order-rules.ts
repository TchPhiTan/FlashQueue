export const MAX_ORDER_QUANTITY = 10
export const RETRY_LIMIT = 5

export interface Purchase {
  saleId: string
  productId: string
  quantity: number
  expectedPrice?: number
}

export function purchaseSignature(input: Purchase) {
  return JSON.stringify([input.saleId, input.productId, input.quantity, input.expectedPrice ?? null])
}
/** Check against the offer snapshot used by the same acceptance transaction. */
export function validateOffer(
  input: Purchase,
  offer: { startsAt: number; endsAt: number; price: number },
  now: number,
) {
  if (now < offer.startsAt || now >= offer.endsAt) return 'SALE_CLOSED'
  if (input.expectedPrice !== undefined && input.expectedPrice !== offer.price) return 'PRICE_CHANGED'
  return null
}
export function retryDecision(deliveries: number) {
  const deadLetter = deliveries >= RETRY_LIMIT
  return {
    deadLetter,
    status: deadLetter ? ('FAILED' as const) : ('RETRYING' as const),
    delayMs: Math.min(1600, 100 * 2 ** (deliveries - 1)),
  }
}
