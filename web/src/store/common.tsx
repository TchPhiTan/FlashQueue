import { useEffect, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronRight,
  Clock3,
  LoaderCircle,
  Minus,
  PackageX,
  Plus,
  RefreshCw,
  ShoppingBag,
  XCircle,
} from 'lucide-react'
import type { Catalog, Offer, Sale, Status } from '../../../shared/types'
import { api, useApp } from '../core'
import { errorText } from '../errorText'

import { MAX_ORDER_QUANTITY as maxQuantity } from '../../../shared/order-rules'
export { maxQuantity }
export function money(amount: number) {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount)
}
export function useCatalog(saleId?: string) {
  return useQuery({
    queryKey: ['catalog', saleId || 'current'],
    queryFn: () => api<Catalog>('/products' + (saleId ? '?saleId=' + encodeURIComponent(saleId) : '')),
    refetchInterval: 10000,
  })
}
export function useServerClock(serverTime?: number) {
  const [now, setNow] = useState(serverTime ?? Date.now())
  useEffect(() => {
    const offset = (serverTime ?? Date.now()) - Date.now()
    const tick = () => setNow(Date.now() + offset)
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [serverTime])
  return now
}
export function salePhase(sale: Sale, now: number) {
  if (now < sale.startsAt) return 'upcoming'
  if (now >= sale.endsAt) return 'ended'
  return 'live'
}
export function countdown(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map((v) =>
    String(v).padStart(2, '0'),
  )
}
export function Timer({ sale, now }: { sale: Sale; now: number }) {
  const { t } = useApp()
  const phase = salePhase(sale, now)
  if (phase === 'ended') return <span className="fq-muted">{t('Phiên đã kết thúc', 'Sale ended')}</span>
  const digits = countdown((phase === 'upcoming' ? sale.startsAt : sale.endsAt) - now)
  return (
    <div className="fq-timer">
      <span>{phase === 'upcoming' ? t('Mở sau', 'Starts in') : t('Kết thúc sau', 'Ends in')}</span>
      <time aria-label={digits.join(':')}>
        {digits.map((part, index) => (
          <span key={index}>
            <b>{part}</b>
            {index < 2 && <i>:</i>}
          </span>
        ))}
      </time>
    </div>
  )
}
export function Busy() {
  const { t } = useApp()
  return (
    <div className="fq-empty" role="status">
      <LoaderCircle className="fq-spin" />
      {t('Đang tải…', 'Loading…')}
    </div>
  )
}
export function Problem({ error, retry }: { error: unknown; retry?: () => void }) {
  const { t } = useApp()
  return (
    <div className="fq-error" role="alert">
      <AlertCircle size={18} />
      <span>{errorText(error, t)}</span>
      {retry && (
        <button type="button" onClick={retry}>
          {t('Thử lại', 'Retry')}
        </button>
      )}
    </div>
  )
}
export function Empty({
  title,
  children,
  action,
  href,
}: {
  title: string
  children?: ReactNode
  action?: string
  href?: string
}) {
  return (
    <div className="fq-empty">
      <i>
        <ShoppingBag size={26} />
      </i>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action && href && (
        <Link className="fq-btn" to={href}>
          {action}
          <ArrowRight size={16} />
        </Link>
      )}
    </div>
  )
}
export function Crumbs({ current, collection = false }: { current: string; collection?: boolean }) {
  const { t } = useApp()
  return (
    <nav className="fq-crumb" aria-label={t('Điều hướng', 'Breadcrumb')}>
      <Link to="/">{t('Cửa hàng', 'Store')}</Link>
      <ChevronRight size={13} />
      {collection && (
        <>
          <Link to="/products">{t('Sản phẩm', 'Products')}</Link>
          <ChevronRight size={13} />
        </>
      )}
      <span>{current}</span>
    </nav>
  )
}
export function Stepper({
  value,
  onChange,
  max = maxQuantity,
}: {
  value: number
  max?: number
  onChange: (value: number) => void
}) {
  const { t } = useApp()
  return (
    <div className="fq-stepper" aria-label={t('Số lượng', 'Quantity')}>
      <button
        type="button"
        aria-label={t('Giảm số lượng', 'Decrease quantity')}
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
      >
        <Minus size={15} />
      </button>
      <span>{value}</span>
      <button
        type="button"
        aria-label={t('Tăng số lượng', 'Increase quantity')}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        <Plus size={15} />
      </button>
    </div>
  )
}
export function ProductImage({
  product,
  priority = false,
}: {
  product: Pick<Offer, 'name' | 'image'>
  priority?: boolean
}) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [product.image])
  return failed || !product.image ? (
    <div className="fq-image-fallback">
      <ShoppingBag size={38} />
    </div>
  ) : (
    <img
      src={product.image}
      alt={product.name}
      loading={priority ? 'eager' : 'lazy'}
      onError={() => setFailed(true)}
    />
  )
}
export function Prices({ product }: { product: Offer }) {
  return (
    <div className="fq-prices">
      <strong>{money(product.price)}</strong>
      {product.originalPrice > product.price && <del>{money(product.originalPrice)}</del>}
    </div>
  )
}
export function discount(product: Offer) {
  return product.originalPrice > product.price
    ? Math.round(100 * (1 - product.price / product.originalPrice))
    : 0
}
export function productUrl(product: Offer) {
  return '/products/' + encodeURIComponent(product.id) + '?saleId=' + encodeURIComponent(product.saleId)
}
const categoryNames: Record<string, [string, string]> = {
  audio: ['Âm thanh', 'Audio'],
  'âm thanh': ['Âm thanh', 'Audio'],
  headphones: ['Âm thanh', 'Audio'],
  phone: ['Điện thoại', 'Phones'],
  phones: ['Điện thoại', 'Phones'],
  smartphone: ['Điện thoại', 'Phones'],
  'điện thoại': ['Điện thoại', 'Phones'],
  laptop: ['Máy tính', 'Computers'],
  laptops: ['Máy tính', 'Computers'],
  computers: ['Máy tính', 'Computers'],
  'máy tính': ['Máy tính', 'Computers'],
  tablet: ['Máy tính bảng', 'Tablets'],
  tablets: ['Máy tính bảng', 'Tablets'],
  'máy tính bảng': ['Máy tính bảng', 'Tablets'],
  wearable: ['Đồng hồ', 'Wearables'],
  wearables: ['Đồng hồ', 'Wearables'],
  'đồng hồ': ['Đồng hồ', 'Wearables'],
  accessories: ['Phụ kiện', 'Accessories'],
}
type T = (vi: string, en: string) => string
export function categoryText(category: string, t: T) {
  const pair = categoryNames[category.trim().toLowerCase()]
  return pair ? t(...pair) : category
}
export const terminal = (status: Status) => ['CONFIRMED', 'REJECTED_OUT_OF_STOCK', 'FAILED'].includes(status)
export function statusText(status: Status, t: T) {
  const names: Record<Status, [string, string]> = {
    PENDING: ['Đã tiếp nhận', 'Received'],
    PROCESSING: ['Đang xử lý', 'Processing'],
    RETRYING: ['Đang thử lại', 'Retrying'],
    CONFIRMED: ['Đã xác nhận', 'Confirmed'],
    REJECTED_OUT_OF_STOCK: ['Hết hàng', 'Out of stock'],
    FAILED: ['Xử lý thất bại', 'Processing failed'],
  }
  return t(...names[status])
}
export function StatusPill({ status }: { status: Status }) {
  const { t } = useApp()
  const Icon = {
    PENDING: Clock3,
    PROCESSING: LoaderCircle,
    RETRYING: RefreshCw,
    CONFIRMED: Check,
    REJECTED_OUT_OF_STOCK: PackageX,
    FAILED: XCircle,
  }[status]
  return (
    <span className={'fq-status fq-' + status.toLowerCase()}>
      <Icon size={14} />
      {statusText(status, t)}
    </span>
  )
}
export const localDate = (value: number, lang: string) =>
  new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(value)
