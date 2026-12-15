import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import {
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  CalendarClock,
  ChevronDown,
  CircleCheck,
  Cpu,
  Headphones,
  Laptop,
  Package,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Smartphone,
  Tablet,
  Watch,
  X,
  Zap,
} from 'lucide-react'
import type { Offer } from '../../../shared/types'
import { useApp } from '../core'
import {
  Busy,
  Crumbs,
  Empty,
  Prices,
  Problem,
  ProductImage,
  Stepper,
  Timer,
  categoryText,
  discount,
  localDate,
  maxQuantity,
  productUrl,
  salePhase,
  useCatalog,
  useServerClock,
} from './common'

function AddButton({
  product,
  open,
  large = false,
  quantity = 1,
}: {
  product: Offer
  open: boolean
  large?: boolean
  quantity?: number
}) {
  const { t, addToCart, notify, cart } = useApp()
  const previous =
    cart.find((line) => !line.attempt && line.productId === product.id && line.saleId === product.saleId)
      ?.quantity ?? 0
  const atLimit = previous + quantity > Math.min(product.stock, maxQuantity)
  const label = !open
    ? t('Ngoài giờ bán', 'Sale closed')
    : product.stock === 0
      ? t('Hết hàng', 'Sold out')
      : atLimit
        ? t('Đạt giới hạn giỏ hàng', 'Cart limit reached')
        : t('Thêm vào giỏ', 'Add to bag')
  const add = () => {
    addToCart({ productId: product.id, saleId: product.saleId, quantity })
    notify(t('Đã thêm vào giỏ', 'Added to bag') + ' · ' + product.name)
  }
  return (
    <button
      type="button"
      className={large ? 'fq-btn fq-btn-outline' : 'fq-bag-btn'}
      disabled={!open || atLimit}
      onClick={add}
      title={label}
      aria-label={label + ' · ' + product.name}
    >
      <ShoppingBag size={large ? 18 : 16} />
      {large && label}
    </button>
  )
}

export function ProductCard({ product, open }: { product: Offer; open: boolean }) {
  const { t } = useApp()
  const pct = discount(product)
  return (
    <article className="fq-product">
      <Link className="fq-product-image" to={productUrl(product)} aria-label={product.name}>
        {pct > 0 && <span className="fq-off">−{pct}%</span>}
        <ProductImage product={product} />
      </Link>
      <div className="fq-product-info">
        <div className="fq-card-type">
          {product.brand} <i /> {categoryText(product.category, t)}
        </div>
        <h3>
          <Link to={productUrl(product)}>{product.name}</Link>
        </h3>
        <div className="fq-card-action">
          <Prices product={product} />
          <AddButton product={product} open={open} />
        </div>
        <div className="fq-card-stock">
          <div>
            <i
              style={{
                width: Math.min(100, (product.stock / Math.max(product.initialStock, 1)) * 100) + '%',
              }}
            />
          </div>
          <span>
            {t('Còn', 'Stock')} {product.stock}
          </span>
        </div>
      </div>
    </article>
  )
}
function Hero({ featured }: { featured?: Offer }) {
  const { t } = useApp()
  const reduced = useReducedMotion()
  return (
    <section className="fq-hero" aria-label="AirPods Max">
      <div className="fq-hero-text">
        <div className="fq-hero-label">
          <i />
          {t('BỘ SƯU TẬP ÂM THANH', 'THE AUDIO COLLECTION')}
        </div>
        <motion.h1
          initial={reduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          AirPods <em>Max.</em>
        </motion.h1>
        <p>
          {t(
            'Âm thanh chân thực đến từng chi tiết. Đắm mình trong không gian âm nhạc của riêng bạn.',
            'High-fidelity sound in every detail. Immerse yourself in a soundscape that’s entirely your own.',
          )}
        </p>
        <div className="fq-hero-links">
          <Link className="fq-btn fq-lime" to={featured ? productUrl(featured) : '/products'}>
            {t('Khám phá ngay', 'Explore now')}
            <ArrowUpRight size={17} />
          </Link>
          <Link className="fq-hero-secondary" to="/products">
            {t('Xem sản phẩm', 'Shop all')}
            <ArrowRight size={16} />
          </Link>
        </div>
      </div>
      <img className="fq-hero-art" src="/images/hero.webp" alt="" fetchPriority="high" />
      <div className="fq-hero-caption">
        <AudioLines size={17} />
        <span>
          APPLE <i /> AIRPODS MAX
        </span>
      </div>
    </section>
  )
}
const categoryIcon = (category: string) => {
  const s = category
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
  if (/audio|am thanh|headphone/.test(s)) return Headphones
  if (/phone|dien thoai/.test(s)) return Smartphone
  if (/tablet|may tinh bang/.test(s)) return Tablet
  if (/laptop|computer|may tinh/.test(s)) return Laptop
  if (/wear|watch|dong ho/.test(s)) return Watch
  return Cpu
}
export function Home() {
  const { t } = useApp()
  const query = useCatalog()
  const now = useServerClock(query.data?.serverTime)
  const data = query.data
  const featured = data?.products.find((p) => p.name.toLowerCase().includes('airpods max'))
  const categories = Array.from(new Set(data?.products.map((p) => p.category)))
  const open = !!data && salePhase(data.sale, now) === 'live'
  return (
    <div className="fq-wrap fq-home">
      <Hero featured={featured} />
      <section className="fq-section" aria-labelledby="home-sale">
        <div className="fq-section-head">
          <div>
            <div className="fq-kicker">
              <i />
              {t('ƯU ĐÃI GIỚI HẠN', 'LIMITED-TIME OFFERS')}
            </div>
            <div className="fq-title-line">
              <h2 id="home-sale">
                <Zap className="fq-title-bolt" fill="currentColor" />
                Flash Sale
              </h2>
              {data && <Timer sale={data.sale} now={now} />}
            </div>
          </div>
          <Link className="fq-view-all" to="/flash-sale">
            {t('Xem tất cả', 'View all')}
            <ArrowUpRight size={16} />
          </Link>
        </div>
        {query.isLoading ? (
          <Busy />
        ) : query.error ? (
          <Problem error={query.error} retry={() => query.refetch()} />
        ) : data?.products.length ? (
          <div className="fq-grid">
            {data.products.slice(0, 4).map((p) => (
              <ProductCard key={p.id} product={p} open={open} />
            ))}
          </div>
        ) : (
          <Empty title={t('Chưa có sản phẩm trong phiên này', 'No products in this sale')} />
        )}
      </section>
      {categories.length > 0 && (
        <section className="fq-section">
          <div className="fq-section-head">
            <h2>{t('Khám phá danh mục', 'Browse by category')}</h2>
          </div>
          <div className="fq-categories">
            {categories.map((c) => {
              const Icon = categoryIcon(c)
              return (
                <Link key={c} to={'/products?category=' + encodeURIComponent(c)}>
                  <Icon size={22} strokeWidth={1.6} />
                  <span>{categoryText(c, t)}</span>
                  <ArrowUpRight size={15} />
                </Link>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
export function Listing({ salePage = false }: { salePage?: boolean }) {
  const { saleId } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { t, lang } = useApp()
  const query = useCatalog(salePage ? saleId : undefined)
  const now = useServerClock(query.data?.serverTime)
  const search = params.get('q') ?? ''
  const category = params.get('category') ?? ''
  const sort = params.get('sort') ?? 'featured'
  const inStock = params.get('stock') === '1'
  const setFilter = (name: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    setParams(next, { replace: true })
  }
  const normalize = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .toLowerCase()
  const data = query.data
  const source = data?.products ?? []
  const items = source.filter(
    (p) =>
      (!category || p.category === category) &&
      (!inStock || p.stock > 0) &&
      normalize(p.name + ' ' + p.brand + ' ' + categoryText(p.category, t)).includes(
        normalize(search.trim()),
      ),
  )
  if (sort === 'asc') items.sort((a, b) => a.price - b.price)
  if (sort === 'desc') items.sort((a, b) => b.price - a.price)
  if (sort === 'name') items.sort((a, b) => a.name.localeCompare(b.name, lang))
  const title = salePage ? 'Flash Sale' : t('Tất cả sản phẩm', 'All products')
  const phase = data ? salePhase(data.sale, now) : null
  return (
    <div className="fq-wrap fq-page">
      <Crumbs current={title} />
      <div className={'fq-list-intro ' + (salePage ? 'fq-list-sale' : '')}>
        <div>
          <div className="fq-kicker">
            <i />
            {salePage
              ? t('PHIÊN BÁN GIỚI HẠN', 'LIMITED-TIME SALE')
              : t('DANH MỤC CỬA HÀNG', 'STORE CATALOG')}
          </div>
          <h1>
            {title}
            {salePage && <Zap size={34} fill="currentColor" />}
          </h1>
          {salePage && data && (
            <p>
              <span>{data.sale.name}</span>
              {' · '}
              {phase === 'live'
                ? t('Đang mở bán', 'Live now')
                : phase === 'upcoming'
                  ? t('Sắp mở bán', 'Upcoming')
                  : t('Đã kết thúc', 'Ended')}
            </p>
          )}
        </div>
        {salePage && data && (
          <div className="fq-sale-detail">
            <Timer sale={data.sale} now={now} />
            <small>
              <CalendarClock size={14} />
              {t('Mở bán', 'Opens')} {localDate(data.sale.startsAt, lang)}
            </small>
          </div>
        )}
      </div>
      {salePage && data && data.sales.length > 1 && (
        <label className="fq-select-label">
          {t('Chọn phiên bán', 'Select sale')}
          <select
            value={data.sale.id}
            onChange={(e) => navigate('/sale/' + encodeURIComponent(e.target.value))}
          >
            {data.sales.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {s.runId.slice(0, 8)} · {localDate(s.startsAt, lang)}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="fq-list-tools">
        <label className="fq-search">
          <Search size={18} />
          <input
            type="search"
            aria-label={t('Tìm sản phẩm', 'Search products')}
            placeholder={t('Tìm sản phẩm…', 'Search products…')}
            value={search}
            onChange={(e) => setFilter('q', e.target.value)}
          />
        </label>
        <label className="fq-filter">
          <SlidersHorizontal size={16} />
          <select
            value={sort}
            aria-label={t('Sắp xếp', 'Sort')}
            onChange={(e) => setFilter('sort', e.target.value)}
          >
            <option value="featured">{t('Nổi bật', 'Featured')}</option>
            <option value="asc">{t('Giá tăng dần', 'Price: low to high')}</option>
            <option value="desc">{t('Giá giảm dần', 'Price: high to low')}</option>
            <option value="name">{t('Tên A–Z', 'Name A–Z')}</option>
          </select>
          <ChevronDown size={14} />
        </label>
        <label className="fq-check">
          <input
            type="checkbox"
            checked={inStock}
            onChange={(e) => setFilter('stock', e.target.checked ? '1' : '')}
          />
          {t('Còn hàng', 'In stock')}
        </label>
      </div>
      <div className="fq-pills">
        <button
          className={!category ? 'active' : ''}
          aria-pressed={!category}
          onClick={() => setFilter('category', '')}
        >
          {t('Tất cả', 'All')}
        </button>
        {Array.from(new Set(source.map((p) => p.category))).map((c) => (
          <button
            key={c}
            aria-pressed={category === c}
            className={category === c ? 'active' : ''}
            onClick={() => setFilter('category', c)}
          >
            {categoryText(c, t)}
          </button>
        ))}
      </div>
      {query.isLoading ? (
        <Busy />
      ) : query.error ? (
        <Problem error={query.error} retry={() => query.refetch()} />
      ) : (
        <>
          <p className="fq-results">
            {items.length} {t('sản phẩm', 'products')}
          </p>
          {items.length > 0 ? (
            <div className="fq-grid">
              {items.map((p) => (
                <ProductCard product={p} open={phase === 'live'} key={p.id} />
              ))}
            </div>
          ) : (
            <div className="fq-empty">
              <Search />
              <h2>{t('Không tìm thấy sản phẩm', 'No products found')}</h2>
              <button className="fq-btn fq-btn-outline" onClick={() => setParams({})}>
                <X size={15} />
                {t('Xóa bộ lọc', 'Clear filters')}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
const specLabels: Record<string, string> = {
  Chip: 'Bộ xử lý',
  Display: 'Màn hình',
  Audio: 'Âm thanh',
  USB: 'Cổng kết nối',
  Storage: 'Dung lượng lưu trữ',
  Memory: 'Bộ nhớ RAM',
  Connectivity: 'Kết nối',
  Case: 'Vỏ đồng hồ',
  Camera: 'Camera',
}
const specValues: Record<string, string> = {
  'Spatial Audio': 'Âm thanh không gian',
  'Adaptive Audio': 'Âm thanh thích ứng',
  Aluminium: 'Nhôm',
}
export function Detail() {
  const { productId } = useParams()
  const [params] = useSearchParams()
  const query = useCatalog(params.get('saleId') ?? undefined)
  const now = useServerClock(query.data?.serverTime)
  const { t, lang, cart, setCart } = useApp()
  const navigate = useNavigate()
  const [quantity, setQuantity] = useState(1)
  const p = query.data?.products.find((item) => item.id === productId)
  if (query.isLoading) return <Busy />
  if (query.error)
    return (
      <div className="fq-wrap fq-page">
        <Problem error={query.error} retry={() => query.refetch()} />
      </div>
    )
  if (!p || !query.data)
    return (
      <Empty
        title={t('Không tìm thấy sản phẩm', 'Product not found')}
        href="/products"
        action={t('Xem sản phẩm', 'Browse products')}
      />
    )
  const data = query.data
  const open = salePhase(data.sale, now) === 'live'
  const qty = Math.min(quantity, Math.max(1, p.stock), maxQuantity)
  const related = data.products.filter((other) => other.id !== p.id).slice(0, 4)
  function buy() {
    if (!p) return
    const lines = cart.filter((line) => line.attempt || line.productId !== p.id || line.saleId !== p.saleId)
    setCart([...lines, { productId: p.id, saleId: p.saleId, quantity: qty }])
    navigate('/checkout')
  }
  return (
    <div className="fq-wrap fq-page">
      <Crumbs current={p.name} collection />
      <section className="fq-detail">
        <div className="fq-detail-image">
          {discount(p) > 0 && <span className="fq-off">−{discount(p)}%</span>}
          <ProductImage product={p} priority />
        </div>
        <div className="fq-detail-info">
          <div className="fq-kicker">
            <i />
            {p.brand} / {categoryText(p.category, t)}
          </div>
          <h1>{p.name}</h1>
          <Prices product={p} />
          <p>{lang === 'vi' ? p.description : p.descriptionEn || p.description}</p>
          <div className="fq-detail-sale">
            <b>
              <Zap size={17} fill="currentColor" />
              Flash Sale
            </b>
            <Timer sale={data.sale} now={now} />
          </div>
          <div className="fq-quantity-row">
            <div>
              <b>{t('Số lượng', 'Quantity')}</b>
              <small>
                <Package size={14} />
                {t('Còn', 'Stock')} {p.stock}
              </small>
            </div>
            <Stepper value={qty} max={Math.min(maxQuantity, p.stock)} onChange={setQuantity} />
          </div>
          <div className="fq-buyrow">
            <button className="fq-btn" disabled={!open || !p.stock} onClick={buy}>
              {open
                ? p.stock
                  ? t('Mua ngay', 'Buy now')
                  : t('Hết hàng', 'Sold out')
                : t('Ngoài giờ bán', 'Sale closed')}
              <ArrowRight size={17} />
            </button>
            <AddButton product={p} open={open} large quantity={qty} />
          </div>
          <small className="fq-detail-note">
            <CircleCheck size={15} />
            {t('Thanh toán mô phỏng tại bước xác nhận đơn', 'Simulated payment at checkout')}
          </small>
        </div>
      </section>
      {Object.keys(p.specs).length > 0 && (
        <section className="fq-section">
          <h2>{t('Thông số kỹ thuật', 'Technical specifications')}</h2>
          <dl className="fq-specs">
            {Object.entries(p.specs).map(([key, value]) => (
              <div key={key}>
                <dt>{lang === 'vi' ? (specLabels[key] ?? key) : key}</dt>
                <dd>{lang === 'vi' ? (specValues[value] ?? value) : value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {related.length > 0 && (
        <section className="fq-section">
          <div className="fq-section-head">
            <h2>{t('Khám phá thêm', 'More to explore')}</h2>
            <Link className="fq-view-all" to="/products">
              {t('Xem tất cả', 'View all')}
              <ArrowUpRight size={15} />
            </Link>
          </div>
          <div className="fq-grid">
            {related.map((item) => (
              <ProductCard product={item} key={item.id} open={open} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
