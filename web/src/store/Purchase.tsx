import { useState } from 'react'
import { useQueries, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  LoaderCircle,
  LockKeyhole,
  ReceiptText,
  ShoppingBag,
  Trash2,
  WalletCards,
} from 'lucide-react'
import type { Catalog, Order } from '../../../shared/types'
import { api, useApp, type CartLine } from '../core'
import { Busy, Crumbs, Empty, Problem, ProductImage, Stepper, maxQuantity, money } from './common'

import { sameLine } from '../cart'
interface Receipt {
  id: string
  name: string
}
function newKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) => v.toString(16).padStart(2, '0')).join(
    '',
  )
}
export function Purchase({ checkout = false }: { checkout?: boolean }) {
  const { t, cart, setCart, user } = useApp()
  const navigate = useNavigate()
  const cache = useQueryClient()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [receipts, setReceipts] = useState<Receipt[]>([])
  const saleIds = [...new Set(cart.map((line) => line.saleId))]
  const catalogs = useQueries({
    queries: saleIds.map((id) => ({
      queryKey: ['catalog', id],
      queryFn: () => api<Catalog>('/products?saleId=' + encodeURIComponent(id)),
      staleTime: 0,
      refetchOnMount: 'always' as const,
    })),
  })
  const items = cart.map((line) => {
    const result = catalogs[saleIds.indexOf(line.saleId)]
    const c = result.data
    const p = c?.products.find((item) => item.id === line.productId)
    const now = c ? c.serverTime + Math.max(0, Date.now() - result.dataUpdatedAt) : Date.now()
    const prior = line.attempt
    const valid = !!c && !!p && p.stock >= line.quantity && now >= c.sale.startsAt && now < c.sale.endsAt
    return { line, product: p, prior, valid, result }
  })
  const waiting = catalogs.some((q) => q.isPending)
  const ready = !!items.length && items.every((item) => item.valid || item.prior)
  const total = items.reduce(
    (sum, item) => sum + (item.prior?.price ?? item.product?.price ?? 0) * item.line.quantity,
    0,
  )
  const quantity = items.reduce((sum, item) => sum + item.line.quantity, 0)
  const title = checkout ? t('Thanh toán', 'Checkout') : t('Giỏ hàng', 'Shopping bag')
  function change(line: CartLine, qty: number) {
    setError(null)
    const next =
      qty > 0
        ? cart.map((item) => (sameLine(item, line) ? { ...item, quantity: qty } : item))
        : cart.filter((item) => !sameLine(item, line))
    setCart(next)
  }
  async function submit() {
    if (!ready || submitting || !user) return
    setSubmitting(true)
    setError(null)
    const accepted: Receipt[] = []
    try {
      for (const item of items) {
        let attempt = item.line.attempt
        // Read the current persisted cart as part of attaching the key, before any HTTP request.
        // A second submitter can reuse the key already attached by the first submitter.
        setCart((lines) => {
          const line =
            lines.find((l) => sameLine(l, item.line)) ??
            lines.find(
              (l) =>
                l.saleId === item.line.saleId &&
                l.productId === item.line.productId &&
                l.quantity === item.line.quantity &&
                l.attempt,
            )
          if (!line || line.quantity !== item.line.quantity)
            throw new Error(
              t('Giỏ hàng đã thay đổi. Vui lòng kiểm tra lại.', 'Your cart changed. Please review it again.'),
            )
          attempt = line.attempt ?? { key: newKey(), price: item.product!.price }
          return lines.map((l) => (l === line ? { ...line, attempt } : l))
        })
        if (!attempt) throw new Error(t('Vui lòng kiểm tra lại giỏ hàng.', 'Please review your cart.'))
        const { saleId, productId, quantity } = item.line
        let order: Order
        try {
          order = await api<Order>('/orders', {
            method: 'POST',
            headers: { 'Idempotency-Key': attempt.key },
            body: JSON.stringify({ saleId, productId, quantity, expectedPrice: attempt.price }),
          })
        } catch (err) {
          // A 4xx response explicitly rejects the request. A lost response keeps the same key.
          const failure = err as { status?: number }
          if (failure.status && [400, 404, 409, 410].includes(failure.status))
            setCart((lines) =>
              lines.map((line) =>
                line.attempt?.key === attempt!.key ? { saleId, productId, quantity } : line,
              ),
            )
          throw err
        }
        setCart((lines) => lines.filter((line) => line.attempt?.key !== attempt!.key))
        accepted.push({ id: order.id, name: order.productName })
        setReceipts((prev) => [...prev, { id: order.id, name: order.productName }])
      }
      if (accepted.length === 1 && receipts.length === 0)
        navigate('/orders/' + encodeURIComponent(accepted[0].id), { replace: true })
    } catch (err) {
      setError(err)
    } finally {
      void cache.invalidateQueries({ queryKey: ['catalog'] })
      void cache.invalidateQueries({ queryKey: ['my-orders'] })
      setSubmitting(false)
    }
  }
  return (
    <div className="fq-wrap fq-page">
      <Crumbs current={title} />
      <div className="fq-page-title">
        <div className="fq-kicker">
          <i />
          {t('CỬA HÀNG FLASHQUEUE', 'FLASHQUEUE STORE')}
        </div>
        <h1>{title}</h1>
      </div>
      {receipts.length > 0 && (
        <div className="fq-receipts">
          <h2>
            <CheckCircle2 size={22} />
            {t('Đã tiếp nhận đơn hàng', 'Orders received')}
          </h2>
          <p>{t('Mở từng đơn để xem kết quả xử lý.', 'Open each order to see its processing result.')}</p>
          {receipts.map((receipt) => (
            <Link to={'/orders/' + receipt.id} key={receipt.id}>
              {receipt.name}
              <code>#{receipt.id.slice(0, 8)}</code>
              <ArrowRight size={16} />
            </Link>
          ))}
        </div>
      )}
      {!cart.length ? (
        receipts.length ? (
          <Link className="fq-btn" to="/me/orders">
            {t('Lịch sử đơn hàng', 'Order history')}
            <ArrowRight size={16} />
          </Link>
        ) : (
          <Empty
            title={t('Giỏ hàng đang trống', 'Your shopping bag is empty')}
            href="/products"
            action={t('Khám phá sản phẩm', 'Explore products')}
          >
            {t('Chọn một sản phẩm để bắt đầu đặt hàng.', 'Choose a product to start your order.')}
          </Empty>
        )
      ) : waiting ? (
        <Busy />
      ) : (
        <div className="fq-purchase-layout">
          <section>
            <div className="fq-panel">
              <h2>
                {checkout
                  ? t('Kiểm tra đơn hàng', 'Review your order')
                  : t('Sản phẩm đã chọn', 'Selected products')}{' '}
                <span className="fq-count">{quantity}</span>
              </h2>
              {catalogs
                .filter((q) => q.error)
                .map((q, i) => (
                  <Problem key={i} error={q.error} retry={() => q.refetch()} />
                ))}
              {items.map(({ product: p, line, prior, valid }) => (
                <div key={line.attempt?.key ?? line.saleId + '/' + line.productId} className="fq-cart-line">
                  <div className="fq-thumb">{p ? <ProductImage product={p} /> : <ShoppingBag />}</div>
                  <div className="fq-cart-product">
                    <small>
                      {p?.brand} · {line.saleId}
                    </small>
                    {p ? (
                      <Link
                        to={
                          '/products/' +
                          encodeURIComponent(p.id) +
                          '?saleId=' +
                          encodeURIComponent(line.saleId)
                        }
                      >
                        {p.name}
                      </Link>
                    ) : (
                      <b>{line.productId}</b>
                    )}
                    <span>
                      {money(prior?.price ?? p?.price ?? 0)}
                      {checkout && ' × ' + line.quantity}
                    </span>
                    {!valid && !prior && (
                      <small className="fq-warning">
                        {t(
                          'Đã hết phiên, hết hàng hoặc số lượng vượt tồn kho.',
                          'Sale closed or insufficient stock.',
                        )}
                      </small>
                    )}
                    {prior && (
                      <small>
                        {t(
                          'Có yêu cầu đang chờ kiểm tra lại.',
                          'A previous request is awaiting verification.',
                        )}
                      </small>
                    )}
                  </div>
                  {!checkout && !prior && (
                    <div className="fq-cart-controls">
                      <Stepper
                        value={line.quantity}
                        max={Math.min(maxQuantity, p?.stock ?? 1)}
                        onChange={(v) => change(line, v)}
                      />
                      <button
                        type="button"
                        className="fq-quiet-btn"
                        aria-label={t('Xóa', 'Remove') + ' ' + (p?.name ?? line.productId)}
                        onClick={() => change(line, 0)}
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            {checkout && (
              <div className="fq-panel fq-payment-panel">
                <h2>{t('Phương thức thanh toán', 'Payment method')}</h2>
                <div className="fq-wallet">
                  <WalletCards size={24} />
                  <div>
                    <b>{t('Ví mô phỏng', 'Demo wallet')}</b>
                    <p>
                      {t(
                        'Giao dịch thử nghiệm trên localhost. Ví không trừ tiền thật.',
                        'Local test transaction. Your wallet will not be charged.',
                      )}
                    </p>
                  </div>
                  <CheckCircle2 size={19} />
                </div>
              </div>
            )}
            <Link to={checkout ? '/cart' : '/products'} className="fq-back">
              <ArrowLeft size={16} />
              {checkout
                ? t('Chỉnh sửa giỏ hàng', 'Edit shopping bag')
                : t('Tiếp tục mua sắm', 'Continue shopping')}
            </Link>
          </section>
          <aside className="fq-panel fq-summary">
            <ReceiptText size={23} />
            <h2>{t('Tóm tắt đơn hàng', 'Order summary')}</h2>
            <div>
              <span>{t('Số lượng', 'Items')}</span>
              <b>{quantity}</b>
            </div>
            <div>
              <span>{t('Tạm tính', 'Subtotal')}</span>
              <b>{money(total)}</b>
            </div>
            <div className="fq-total">
              <span>{t('Tổng cộng', 'Total')}</span>
              <b>{money(total)}</b>
            </div>
            {error != null && <Problem error={error} />}
            {checkout ? (
              <button
                type="button"
                className="fq-btn"
                disabled={submitting || !ready || !user}
                onClick={submit}
              >
                {submitting ? <LoaderCircle size={17} className="fq-spin" /> : <CreditCard size={17} />}{' '}
                {submitting
                  ? t('Đang gửi…', 'Submitting…')
                  : error
                    ? t('Thử thanh toán lại', 'Retry payment')
                    : t('Xác nhận thanh toán', 'Confirm payment')}
              </button>
            ) : (
              <button
                type="button"
                className="fq-btn"
                disabled={!ready}
                onClick={() => navigate('/checkout')}
              >
                {t('Tiến hành thanh toán', 'Proceed to checkout')}
                <ArrowRight size={16} />
              </button>
            )}
            <p className="fq-summary-note">
              <LockKeyhole size={15} />
              {checkout
                ? t(
                    'Mỗi sản phẩm tạo một mã đơn riêng để theo dõi.',
                    'Each product receives a separate tracking number.',
                  )
                : t(
                    'Giá và tồn kho được kiểm tra khi đặt hàng.',
                    'Price and stock are verified at checkout.',
                  )}
            </p>
          </aside>
        </div>
      )}
    </div>
  )
}
