import { useState, type FormEvent } from 'react'
import { Edit3, Package, Plus, Archive, CalendarDays, Check, ArrowRight } from 'lucide-react'
import { useApp } from '../core'
import { useCommand, useInventory, useProducts, useSale, money, stamp } from './data'
import { Empty, Field, Modal, Panel, Problem, Submit, Wait } from './components'
import type { Sale, Product, Offer } from '../../../shared/types'

const textValue = (form: FormData, name: string) => String(form.get(name) ?? '').trim()
function ProductEditor({ product: p, close }: { product?: Product; close: () => void }) {
  const { t, notify } = useApp()
  const mutation = useCommand()
  const [specError, setSpecError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const f = new FormData(event.currentTarget)
    let specs: Record<string, string>
    try {
      specs = JSON.parse(textValue(f, 'specs') || '{}')
      if (
        !specs ||
        Array.isArray(specs) ||
        typeof specs !== 'object' ||
        !Object.values(specs).every((v) => typeof v === 'string')
      )
        throw Error()
    } catch {
      setSpecError(
        t(
          'Thông số cần là một đối tượng JSON gồm các cặp văn bản.',
          'Specs must be a JSON object with text values.',
        ),
      )
      return
    }
    setSpecError('')
    const body = {
      name: textValue(f, 'name'),
      brand: textValue(f, 'brand'),
      category: textValue(f, 'category'),
      description: textValue(f, 'description'),
      descriptionEn: textValue(f, 'descriptionEn'),
      price: Number(f.get('price')),
      originalPrice: Number(f.get('originalPrice')) || Number(f.get('price')),
      specs,
      active: f.get('active') === 'on',
      ...(textValue(f, 'image') ? { image: textValue(f, 'image') } : {}),
    }
    mutation.mutate(
      {
        path: '/admin/products' + (p ? '/' + p.id : ''),
        method: p ? 'PATCH' : 'POST',
        body,
      },
      {
        onSuccess: () => {
          notify(t('Đã lưu sản phẩm', 'Product saved'))
          close()
        },
      },
    )
  }
  return (
    <Modal
      title={p ? t('Chỉnh sửa sản phẩm', 'Edit product') : t('Thêm sản phẩm', 'New product')}
      close={close}
    >
      <form className="aq-form" onSubmit={submit}>
        <Field label={t('Tên sản phẩm', 'Product name')} wide>
          <input name="name" required maxLength={120} defaultValue={p?.name} />
        </Field>
        <Field label={t('Thương hiệu', 'Brand')}>
          <input name="brand" required maxLength={80} defaultValue={p?.brand} />
        </Field>
        <Field label={t('Danh mục', 'Category')}>
          <input name="category" required maxLength={80} defaultValue={p?.category} />
        </Field>
        <Field label={t('Giá bán (₫)', 'Price (₫)')}>
          <input name="price" type="number" min={1} step={1} required defaultValue={p?.price} />
        </Field>
        <Field label={t('Giá niêm yết (₫)', 'List price (₫)')}>
          <input
            name="originalPrice"
            type="number"
            min={1}
            step={1}
            defaultValue={p?.originalPrice || undefined}
          />
        </Field>
        <Field label={t('Đường dẫn ảnh', 'Image URL or path')} wide>
          <input name="image" placeholder="/images/…" defaultValue={p?.image} />
        </Field>
        <Field label={t('Mô tả tiếng Việt', 'Vietnamese description')} wide>
          <textarea name="description" rows={2} defaultValue={p?.description} />
        </Field>
        <Field label={t('Mô tả tiếng Anh', 'English description')} wide>
          <textarea name="descriptionEn" rows={2} defaultValue={p?.descriptionEn} />
        </Field>
        <Field label={t('Thông số (JSON)', 'Specifications (JSON)')} wide>
          <textarea name="specs" rows={2} defaultValue={JSON.stringify(p?.specs ?? {}, null, 2)} />
        </Field>
        <label className="aq-check aq-wide">
          <input type="checkbox" name="active" defaultChecked={p?.active ?? true} />
          {t('Đang kinh doanh', 'Available for sale')}
        </label>
        {specError && (
          <p role="alert" className="aq-error aq-wide">
            {specError}
          </p>
        )}
        <Problem error={mutation.error} />
        <div className="aq-actions">
          <Submit busy={mutation.isPending}>{t('Lưu sản phẩm', 'Save product')}</Submit>
        </div>
      </form>
    </Modal>
  )
}
export function ProductsPage() {
  const { t, lang, notify } = useApp()
  const { data, error } = useProducts()
  const [editor, setEditor] = useState<Product | 'new' | null>(null)
  const [archive, setArchive] = useState<Product | null>(null)
  const [search, setSearch] = useState('')
  const mutation = useCommand()
  if (!data) return <Wait error={error} />
  const products = data.filter((p) =>
    (p.name + ' ' + p.brand + ' ' + p.category).toLowerCase().includes(search.trim().toLowerCase()),
  )
  return (
    <>
      <Panel
        title={t('Danh mục sản phẩm', 'Product catalog')}
        action={
          <button className="aq-btn aq-primary" onClick={() => setEditor('new')}>
            <Plus size={16} />
            {t('Thêm sản phẩm', 'Add product')}
          </button>
        }
      >
        <div className="aq-toolbar">
          <input
            aria-label={t('Tìm sản phẩm', 'Find products')}
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Tìm tên, thương hiệu, danh mục…', 'Search name, brand, category…')}
          />
        </div>
        <div className="aq-table-scroll">
          <table>
            <thead>
              <tr>
                {[
                  t('Sản phẩm', 'Product'),
                  t('Danh mục', 'Category'),
                  t('Giá bán', 'Catalog price'),
                  t('Trạng thái', 'Status'),
                  t('Thao tác', 'Actions'),
                ].map((s) => (
                  <th key={s}>{s}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className="aq-product">
                      <img src={p.image} alt="" loading="lazy" />
                      <div>
                        <strong>{p.name}</strong>
                        <small>{p.brand}</small>
                      </div>
                    </div>
                  </td>
                  <td>{p.category}</td>
                  <td>{money(p.price, lang)}</td>
                  <td>
                    <span className={'aq-badge ' + (p.active ? 'aq-confirmed' : 'aq-pending')}>
                      {p.active ? <Check size={13} /> : <Archive size={13} />}{' '}
                      {p.active ? t('Đang bán', 'Active') : t('Lưu trữ', 'Archived')}
                    </span>
                  </td>
                  <td>
                    <div className="aq-row">
                      <button
                        className="aq-icon"
                        aria-label={t('Sửa ', 'Edit ') + p.name}
                        onClick={() => setEditor(p)}
                      >
                        <Edit3 size={16} />
                      </button>
                      {p.active && (
                        <button
                          className="aq-icon"
                          aria-label={t('Lưu trữ ', 'Archive ') + p.name}
                          onClick={() => {
                            mutation.reset()
                            setArchive(p)
                          }}
                        >
                          <Archive size={16} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!products.length && <Empty>{t('Không tìm thấy sản phẩm', 'No products found')}</Empty>}
      </Panel>
      {editor && (
        <ProductEditor product={editor === 'new' ? undefined : editor} close={() => setEditor(null)} />
      )}
      {archive && (
        <Modal title={t('Lưu trữ sản phẩm?', 'Archive product?')} close={() => setArchive(null)}>
          <p>
            {archive.name} ·{' '}
            {t('Sản phẩm sẽ được ẩn khỏi cửa hàng.', 'This product will be hidden from the storefront.')}
          </p>
          <Problem error={mutation.error} />
          <div className="aq-actions">
            <button className="aq-btn" onClick={() => setArchive(null)}>
              {t('Huỷ', 'Cancel')}
            </button>
            <button
              className="aq-btn aq-danger"
              disabled={mutation.isPending}
              onClick={() =>
                mutation.mutate(
                  { path: '/admin/products/' + archive.id, method: 'DELETE' },
                  {
                    onSuccess: () => {
                      setArchive(null)
                      notify(t('Đã lưu trữ sản phẩm', 'Product archived'))
                    },
                  },
                )
              }
            >
              {t('Lưu trữ', 'Archive')}
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
export function InventoryEditor({ offer: o, close }: { offer: Offer; close: () => void }) {
  const { t, notify } = useApp()
  const mutation = useCommand()
  return (
    <Modal title={t('Điều chỉnh tồn kho', 'Adjust inventory')} close={close}>
      <p>{o.name}</p>
      <form
        className="aq-form"
        onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          mutation.mutate(
            {
              path: '/admin/inventory',
              method: 'PATCH',
              body: {
                saleId: o.saleId,
                productId: o.id,
                stock: Number(f.get('stock')),
                price: Number(f.get('price')),
              },
            },
            {
              onSuccess: () => {
                notify(t('Đã cập nhật tồn kho', 'Inventory updated'))
                close()
              },
            },
          )
        }}
      >
        <Field label={t('Tồn còn lại', 'Remaining units')}>
          <input required type="number" min={0} step={1} name="stock" defaultValue={o.stock} />
        </Field>
        <Field label={t('Giá trong phiên (₫)', 'Sale price (₫)')}>
          <input required type="number" min={1} step={1} name="price" defaultValue={o.price} />
        </Field>
        <Problem error={mutation.error} />
        <div className="aq-actions">
          <Submit busy={mutation.isPending}>{t('Lưu thay đổi', 'Save changes')}</Submit>
        </div>
      </form>
    </Modal>
  )
}
export function InventoryPage() {
  const { t, lang } = useApp()
  const { data, error } = useInventory()
  const [editing, edit] = useState<Offer | null>(null)
  if (!data) return <Wait error={error} />
  return (
    <Panel title={t('Tồn kho theo phiên', 'Sale inventory')}>
      <div className="aq-table-scroll">
        <table>
          <thead>
            <tr>
              {[
                t('Sản phẩm', 'Product'),
                t('Tồn đầu', 'Opening stock'),
                t('Còn lại', 'Remaining'),
                t('Giá trong phiên', 'Sale price'),
                '',
              ].map((s, i) => (
                <th key={i}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((o) => (
              <tr key={o.id}>
                <td>
                  <div className="aq-product">
                    <img src={o.image} alt="" />
                    <strong>{o.name}</strong>
                  </div>
                </td>
                <td>{o.initialStock}</td>
                <td>
                  <strong>{o.stock}</strong>
                  <div className="aq-stock-track">
                    <i
                      style={{
                        width: (o.initialStock ? (o.stock / o.initialStock) * 100 : 0) + '%',
                      }}
                    />
                  </div>
                </td>
                <td>{money(o.price, lang)}</td>
                <td>
                  <button className="aq-btn" onClick={() => edit(o)}>
                    <Edit3 size={14} />
                    {t('Sửa', 'Edit')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!data.length && <Empty>{t('Phiên chưa có sản phẩm', 'No items in this sale')}</Empty>}
      {editing && <InventoryEditor offer={editing} close={() => edit(null)} />}
    </Panel>
  )
}
const localDate = (ms: number) =>
  new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16)
type SaleItem = { productId: string; stock: number; price: number }
function SaleEditor({ close }: { close: () => void }) {
  const { t, notify } = useApp(),
    { select } = useSale()
  const products = useProducts()
  const [items, setItems] = useState<SaleItem[]>([])
  const [error, setError] = useState('')
  const mutation = useCommand()
  function updateItem(productId: string, values: Partial<SaleItem>) {
    setItems(items.map((item) => (item.productId === productId ? { ...item, ...values } : item)))
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const startsAt = new Date(textValue(f, 'startsAt')).getTime(),
      endsAt = new Date(textValue(f, 'endsAt')).getTime()
    if (!items.length || endsAt <= startsAt) {
      setError(
        t(
          'Chọn sản phẩm và đặt giờ kết thúc sau giờ mở bán.',
          'Select a product and enter an end time after the start.',
        ),
      )
      return
    }
    setError('')
    mutation.mutate(
      {
        path: '/admin/sales',
        body: { name: textValue(f, 'name'), startsAt, endsAt, items },
      },
      {
        onSuccess: (result) => {
          select((result as Sale).id)
          notify(t('Đã tạo phiên bán', 'Sale created'))
          close()
        },
      },
    )
  }
  return (
    <Modal title={t('Tạo phiên Flash Sale', 'Create flash sale')} close={close}>
      <form className="aq-form" onSubmit={submit}>
        <Field label={t('Tên phiên', 'Sale name')} wide>
          <input required maxLength={100} name="name" />
        </Field>
        <Field label={t('Mở bán', 'Starts at')}>
          <input required type="datetime-local" name="startsAt" defaultValue={localDate(Date.now())} />
        </Field>
        <Field label={t('Kết thúc', 'Ends at')}>
          <input
            required
            type="datetime-local"
            name="endsAt"
            defaultValue={localDate(Date.now() + 3600000)}
          />
        </Field>
        <Field label={t('Thêm sản phẩm vào phiên', 'Add products to sale')} wide>
          <select
            value=""
            onChange={(e) => {
              const p = products.data?.find((p) => p.id === e.target.value)
              if (p) setItems([...items, { productId: p.id, stock: 5, price: p.price }])
            }}
          >
            <option value="">{t('Chọn sản phẩm', 'Select a product')}</option>
            {products.data
              ?.filter((p) => p.active && !items.some((i) => i.productId === p.id))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </Field>
        <Problem error={products.error} />
        {items.map((item) => (
          <div className="aq-sale-item aq-wide" key={item.productId}>
            <div className="aq-between">
              <b>{products.data?.find((p) => p.id === item.productId)?.name}</b>
              <button
                type="button"
                className="aq-link"
                onClick={() => setItems(items.filter((i) => i.productId !== item.productId))}
              >
                {t('Bỏ', 'Remove')}
              </button>
            </div>
            <div className="aq-form">
              <Field label={t('Tồn đầu', 'Opening stock')}>
                <input
                  required
                  min={0}
                  type="number"
                  value={item.stock}
                  onChange={(e) =>
                    updateItem(item.productId, {
                      stock: Number(e.target.value),
                    })
                  }
                />
              </Field>
              <Field label={t('Giá (₫)', 'Price (₫)')}>
                <input
                  required
                  min={1}
                  type="number"
                  value={item.price}
                  onChange={(e) =>
                    updateItem(item.productId, {
                      price: Number(e.target.value),
                    })
                  }
                />
              </Field>
            </div>
          </div>
        ))}
        {error && (
          <p className="aq-error aq-wide" role="alert">
            {error}
          </p>
        )}
        <Problem error={mutation.error} />
        <div className="aq-actions">
          <Submit busy={mutation.isPending || products.isPending}>{t('Tạo phiên', 'Create sale')}</Submit>
        </div>
      </form>
    </Modal>
  )
}
export function SalesPage() {
  const { t, lang } = useApp()
  const { sales, select, id } = useSale()
  const [create, setCreate] = useState(false)
  return (
    <Panel
      title={t('Các phiên bán', 'Sale sessions')}
      action={
        <button className="aq-btn aq-primary" onClick={() => setCreate(true)}>
          <Plus size={16} />
          {t('Tạo phiên', 'Create sale')}
        </button>
      }
    >
      <div className="aq-sale-list">
        {sales.map((s) => (
          <div className="aq-sale" key={s.id}>
            <div className="aq-sale-icon">
              <CalendarDays size={20} />
            </div>
            <div className="aq-sale-main">
              <strong>{s.name}</strong>
              <small>
                {stamp(s.startsAt, lang)} — {stamp(s.endsAt, lang)}
              </small>
              <code>{s.id}</code>
            </div>
            <button className="aq-btn" disabled={id === s.id} onClick={() => select(s.id)}>
              {s.id === id ? (
                <>
                  <Check size={14} />
                  {t('Đang chọn', 'Selected')}
                </>
              ) : (
                <>
                  {t('Chọn phiên', 'Select')}
                  <ArrowRight size={14} />
                </>
              )}
            </button>
          </div>
        ))}
      </div>
      {!sales.length && (
        <Empty>
          <Package size={16} />
          {t('Chưa có phiên bán', 'No sales yet')}
        </Empty>
      )}
      {create && <SaleEditor close={() => setCreate(false)} />}
    </Panel>
  )
}
