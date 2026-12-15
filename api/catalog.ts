import { randomUUID } from 'node:crypto'
import type { Database } from './database.js'
import type { Product, Offer, Sale, Catalog } from '../shared/types.js'
import { HttpError, missing } from './errors.js'

type ProductRow = Omit<Product, 'active' | 'specs'> & { active: number; specs: string }
type InventoryRow = ProductRow & { saleId: string; stock: number; initialStock: number; offerPrice: number }
type NewSale = {
  name: string
  startsAt: number
  endsAt: number
  items: { productId: string; stock: number; price?: number }[]
}

function product(row: ProductRow): Product {
  return { ...row, active: Boolean(row.active), specs: JSON.parse(row.specs) }
}
export class CatalogRepository {
  constructor(
    private db: Database,
    private clock: () => number = Date.now,
  ) {}
  sales(): Sale[] {
    return this.db.all('SELECT * FROM sales ORDER BY createdAt DESC,rowid DESC')
  }
  sale(id?: string): Sale {
    const now = this.clock()
    const sale = id
      ? this.db.one<Sale>('SELECT * FROM sales WHERE id=?', id)
      : this.db.one<Sale>(
          `SELECT * FROM sales
      ORDER BY CASE WHEN startsAt<=? AND endsAt>? THEN 0 WHEN startsAt>? THEN 1 ELSE 2 END,createdAt DESC,rowid DESC LIMIT 1`,
          now,
          now,
          now,
        )
    return sale ?? missing('Sale')
  }
  inventory(saleId: string, activeOnly = false): Offer[] {
    return this.db
      .all<InventoryRow>(
        `SELECT p.*,i.stock,i.initialStock,i.saleId,i.price offerPrice
      FROM inventory i JOIN products p ON i.productId=p.id WHERE i.saleId=? ${activeOnly ? 'AND p.active=1' : ''} ORDER BY p.rowid`,
        saleId,
      )
      .map((row) => ({
        ...product(row),
        saleId: row.saleId,
        stock: row.stock,
        initialStock: row.initialStock,
        price: row.offerPrice,
      }))
  }
  catalog(id?: string): Catalog {
    const sale = this.sale(id)
    return { sale, products: this.inventory(sale.id, true), sales: this.sales(), serverTime: this.clock() }
  }
  products(): Product[] {
    return this.db.all<ProductRow>('SELECT * FROM products ORDER BY rowid').map(product)
  }
  product(id: string): Product {
    const row = this.db.one<ProductRow>('SELECT * FROM products WHERE id=?', id) ?? missing('Product')
    return product(row)
  }
  saveProduct(item: Product) {
    this.db.run(
      `INSERT INTO products VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      name=excluded.name,brand=excluded.brand,category=excluded.category,description=excluded.description,
      descriptionEn=excluded.descriptionEn,image=excluded.image,price=excluded.price,originalPrice=excluded.originalPrice,
      active=excluded.active,specs=excluded.specs`,
      item.id,
      item.name,
      item.brand,
      item.category,
      item.description,
      item.descriptionEn,
      item.image,
      item.price,
      item.originalPrice,
      Number(item.active),
      JSON.stringify(item.specs),
    )
    return this.product(item.id)
  }
  setStock(saleId: string, productId: string, stock: number, price?: number): Offer {
    return this.db.atomic(() => {
      this.sale(saleId)
      const p = this.product(productId)
      const existing = this.db.one<{ stock: number; initialStock: number; price: number }>(
        'SELECT stock,initialStock,price FROM inventory WHERE saleId=? AND productId=?',
        saleId,
        productId,
      )
      const opening = (existing ? existing.initialStock - existing.stock : 0) + stock
      this.db.run(
        `INSERT INTO inventory VALUES (?,?,?,?,?) ON CONFLICT(saleId,productId) DO UPDATE SET
        stock=excluded.stock,initialStock=excluded.initialStock,price=excluded.price`,
        saleId,
        productId,
        stock,
        opening,
        price ?? existing?.price ?? p.price,
      )
      return this.inventory(saleId).find((item) => item.id === productId)!
    })
  }
  createSale(input: NewSale): Sale {
    if (input.endsAt <= input.startsAt)
      throw new HttpError(400, 'INVALID_WINDOW', 'Sale must end after its opening time')
    const saleId = randomUUID()
    return this.db.atomic(() => {
      this.db.run(
        'INSERT INTO sales VALUES (?,?,?,?,?,?)',
        saleId,
        input.name,
        randomUUID(),
        input.startsAt,
        input.endsAt,
        this.clock(),
      )
      const ids = new Set<string>()
      for (const item of input.items) {
        if (ids.has(item.productId))
          throw new HttpError(400, 'DUPLICATE_SKU', 'Each product must appear only once')
        ids.add(item.productId)
        const p = this.product(item.productId)
        if (!p.active) throw new HttpError(409, 'PRODUCT_ARCHIVED', 'Sale includes an archived product')
        this.db.run(
          'INSERT INTO inventory VALUES (?,?,?,?,?)',
          saleId,
          item.productId,
          item.stock,
          item.stock,
          item.price ?? p.price,
        )
      }
      return this.sale(saleId)
    })
  }
  reset(id: string, stock?: number): Sale {
    const previous = this.sale(id)
    const items = this.inventory(id, true).map((p) => ({
      productId: p.id,
      price: p.price,
      stock: stock ?? p.initialStock,
    }))
    if (!items.length) throw new HttpError(409, 'EMPTY_SALE', 'Sale has no active products')
    const now = this.clock()
    return this.createSale({
      name: previous.name,
      startsAt: now,
      endsAt: now + Math.max(3_600_000, previous.endsAt - previous.startsAt),
      items,
    })
  }
}
