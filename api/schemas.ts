import { z } from 'zod'
import { MAX_ORDER_QUANTITY } from '../shared/order-rules.js'
const label = z.string().trim().min(1).max(150)
const price = z.number().int().min(0).max(10_000_000_000)
const stock = z.number().int().min(0).max(1_000_000)
const time = z.number().int().min(0).max(8_640_000_000_000_000)
const email = z.email().trim().toLowerCase().max(254)
const description = z.string().trim().max(4000)
const safeImage = z
  .string()
  .max(2000)
  .refine((v) => /^\/(?!\/)[^\\]+$/.test(v) || /^https?:\/\//.test(v), 'Use a local path or HTTP image URL')
export const profile = z
  .object({
    name: label.optional(),
    phone: z.string().trim().max(30).optional(),
    address: z.string().trim().max(500).optional(),
  })
  .strict()
export const login = z.object({ email, password: z.string().min(1).max(160) }).strict()
export const register = login.extend({ name: label, password: z.string().min(8).max(160) })
export const purchase = z
  .object({
    saleId: label,
    productId: label,
    quantity: z.number().int().min(1).max(MAX_ORDER_QUANTITY),
    expectedPrice: price.optional(),
  })
  .strict()
export const key = z.string().trim().min(8).max(128)
export const productFields = z
  .object({
    name: label,
    brand: label,
    category: label,
    price,
    originalPrice: price.optional(),
    image: safeImage.optional(),
    description: description.optional(),
    descriptionEn: description.optional(),
    active: z.boolean().optional(),
    specs: z.record(z.string().max(80), z.string().max(300)).optional(),
  })
  .strict()
export const saleFields = z
  .object({
    name: label,
    startsAt: time,
    endsAt: time,
    items: z
      .array(z.object({ productId: label, stock, price: price.optional() }).strict())
      .min(1)
      .max(100),
  })
  .strict()
export const inventory = z
  .object({ saleId: label, productId: label, stock, price: price.optional() })
  .strict()
export const worker = z
  .object({
    paused: z.boolean().optional(),
    concurrency: z.number().int().min(1).max(16).optional(),
    failureRate: z.number().min(0).max(100).optional(),
  })
  .strict()
export const simulation = z
  .object({
    saleId: label,
    productId: label,
    count: z.union([z.literal(10), z.literal(50), z.literal(100), z.literal(300)]),
    duplicates: z.boolean().optional(),
  })
  .strict()
export const reset = z.object({ saleId: label, confirmed: z.literal(true), stock: stock.optional() }).strict()
export const paging = z.object({
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(300).default(25),
})
export const saleQuery = z.object({ saleId: label.optional() })
export const listQuery = paging.extend({
  saleId: label.optional(),
  search: z.string().max(150).optional(),
  status: z
    .enum(['PENDING', 'PROCESSING', 'RETRYING', 'CONFIRMED', 'REJECTED_OUT_OF_STOCK', 'FAILED'])
    .optional(),
})
