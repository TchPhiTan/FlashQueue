import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Check,
  Circle,
  Copy,
  CreditCard,
  ListOrdered,
  PackageCheck,
  PackageX,
  RefreshCw,
} from 'lucide-react'
import { api, useApp } from '../core'
import type { Order, Page } from '../../../shared/types'
import {
  Busy,
  Crumbs,
  Empty,
  Problem,
  ProductImage,
  StatusPill,
  localDate,
  money,
  statusText,
  terminal,
} from './common'

export function OrderHistory() {
  const { t, lang, user } = useApp()
  const [page, setPage] = useState(1)
  const query = useQuery({
    queryKey: ['my-orders', user?.id, page],
    queryFn: () => api<Page<Order>>('/me/orders?page=' + page + '&pageSize=10'),
    refetchInterval: (q) => (q.state.data?.items.some((order) => !terminal(order.status)) ? 3000 : false),
  })
  const title = t('Lịch sử đơn hàng', 'Order history')
  return (
    <div className="fq-wrap fq-page">
      <Crumbs current={title} />
      <div className="fq-page-title">
        <div className="fq-kicker">
          <i />
          {t('ĐƠN HÀNG CỦA TÔI', 'MY ORDERS')}
        </div>
        <h1>{title}</h1>
      </div>
      {query.isLoading ? (
        <Busy />
      ) : query.error ? (
        <Problem error={query.error} retry={() => query.refetch()} />
      ) : !query.data?.items.length ? (
        <Empty
          title={t('Chưa có đơn hàng', 'No orders yet')}
          action={t('Khám phá sản phẩm', 'Explore products')}
          href="/products"
        />
      ) : (
        <>
          <div className="fq-panel fq-order-list">
            {query.data.items.map((o) => (
              <Link to={'/orders/' + o.id} key={o.id}>
                <div className="fq-thumb">
                  <ProductImage product={{ name: o.productName, image: o.image }} />
                </div>
                <div className="fq-history-info">
                  <small>
                    #{o.id.slice(0, 8)} · {localDate(o.createdAt, lang)}
                  </small>
                  <b>{o.productName}</b>
                  <span>
                    {o.quantity} × {money(o.unitPrice)}
                  </span>
                </div>
                <StatusPill status={o.status} />
                <ChevronRight className="fq-order-arrow" size={16} />
              </Link>
            ))}
          </div>
          {query.data.total > 10 && (
            <div className="fq-pagination">
              <button
                aria-label={t('Trang trước', 'Previous page')}
                disabled={page <= 1}
                onClick={() => setPage((n) => n - 1)}
              >
                <ChevronLeft size={17} />
              </button>
              <span>
                {page} / {Math.ceil(query.data.total / 10)}
              </span>
              <button
                aria-label={t('Trang sau', 'Next page')}
                disabled={page * 10 >= query.data.total}
                onClick={() => setPage((n) => n + 1)}
              >
                <ChevronRight size={17} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
export function Tracking() {
  const { id } = useParams()
  const { user, t, lang, notify } = useApp()
  const query = useQuery({
    queryKey: ['order', user?.id, id],
    queryFn: () => api<Order>('/orders/' + encodeURIComponent(id ?? '')),
    refetchInterval: (q) => {
      const order = q.state.data
      if (!order || terminal(order.status)) return false
      return Date.now() - order.createdAt > 30000 ? 6000 : 2000
    },
  })
  const title = t('Theo dõi đơn hàng', 'Order tracking')
  if (query.isLoading) return <Busy />
  if (query.error || !query.data)
    return (
      <div className="fq-wrap fq-page">
        <Crumbs current={title} />
        <Problem error={query.error} retry={() => query.refetch()} />
      </div>
    )
  const o = query.data
  const done = terminal(o.status),
    okay = o.status === 'CONFIRMED'
  const progress = done ? 2 : o.attempts > 0 ? 1 : 0
  const message = {
    PENDING: t(
      'Hệ thống đã tiếp nhận yêu cầu. Đơn đang chờ worker xử lý.',
      'Your order has been received and is waiting for a worker.',
    ),
    PROCESSING: t(
      'Worker đang kiểm tra tồn kho và xác nhận đơn.',
      'A worker is checking inventory and confirming your order.',
    ),
    RETRYING: t('Worker sẽ tự thử lại sau lỗi tạm thời.', 'The worker will retry after a temporary error.'),
    CONFIRMED: t(
      'Đã giữ đủ số lượng sản phẩm cho đơn hàng của bạn.',
      'The requested quantity has been reserved for your order.',
    ),
    REJECTED_OUT_OF_STOCK: t(
      'Tồn kho không đủ tại thời điểm xử lý. Đơn đã kết thúc.',
      'There was insufficient stock when the worker processed this order.',
    ),
    FAILED: t(
      'Đơn đã vượt số lần thử và đang chờ quản trị viên xử lý.',
      'Retry attempts are exhausted. This order is awaiting administrator review.',
    ),
  }[o.status]
  async function copy() {
    try {
      await navigator.clipboard.writeText(o.id)
      notify(t('Đã sao chép mã đơn', 'Order number copied'))
    } catch {
      notify(t('Chọn mã đơn bên cạnh để sao chép thủ công.', 'Select the order number to copy it manually.'))
    }
  }
  return (
    <div className="fq-wrap fq-page">
      <Crumbs current={title} />
      <div className="fq-page-title">
        <div className="fq-kicker">
          <i />
          {t('ĐƠN HÀNG CỦA TÔI', 'MY ORDERS')}
        </div>
        <h1>{title}</h1>
      </div>
      <div className="fq-purchase-layout">
        <section className="fq-panel">
          <div className="fq-track-title">
            <h2>{t('Trạng thái đơn', 'Order status')}</h2>
            <StatusPill status={o.status} />
          </div>
          <p className="fq-track-message">{message}</p>
          <div className="fq-code">
            <code>{o.id}</code>
            <button aria-label={t('Sao chép mã đơn', 'Copy order number')} onClick={copy}>
              <Copy size={16} />
            </button>
          </div>
          <ol className="fq-timeline">
            {[
              t('Đã nhận yêu cầu', 'Request received'),
              t('Xử lý tồn kho', 'Inventory processing'),
              done ? statusText(o.status, t) : t('Kết quả đơn hàng', 'Order result'),
            ].map((label, index) => {
              const Icon = index > progress ? Circle : index === 2 ? (okay ? PackageCheck : PackageX) : Check
              const timestamp = index === 0 ? o.createdAt : index === 2 ? o.completedAt : null
              return (
                <li key={index} className={index <= progress ? 'active' : ''}>
                  <i>
                    <Icon size={15} />
                  </i>
                  <div>
                    <b>{label}</b>
                    {timestamp && <small>{localDate(timestamp, lang)}</small>}
                    {index === 1 && o.attempts > 0 && (
                      <small>
                        {t('Số lần thử', 'Attempts')} · {o.attempts}
                      </small>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
          {!done && Date.now() - o.createdAt > 30000 && (
            <p className="fq-track-message">
              {t(
                'Đơn vẫn đang chờ xử lý. Bạn có thể mở lại từ Lịch sử đơn hàng.',
                'Still processing. You can return from your order history.',
              )}
            </p>
          )}
          <div className="fq-track-links">
            <Link className="fq-back" to="/me/orders">
              <ListOrdered size={16} />
              {t('Lịch sử đơn hàng', 'Order history')}
            </Link>
            <button
              type="button"
              className="fq-back"
              disabled={query.isFetching}
              onClick={() => query.refetch()}
            >
              <RefreshCw size={15} />
              {t('Cập nhật', 'Refresh')}
            </button>
          </div>
        </section>
        <aside className="fq-panel fq-summary">
          <h2>{t('Chi tiết thanh toán', 'Payment details')}</h2>
          <div className="fq-cart-line">
            <div className="fq-thumb">
              <ProductImage product={{ name: o.productName, image: o.image }} />
            </div>
            <div className="fq-cart-product">
              <b>{o.productName}</b>
              <span>
                {o.quantity} × {money(o.unitPrice)}
              </span>
            </div>
          </div>
          <div className="fq-total">
            <span>{t('Tổng cộng', 'Total')}</span>
            <b>{money(o.total)}</b>
          </div>
          <p className="fq-summary-note">
            <CreditCard size={16} />
            {t('Thanh toán mô phỏng', 'Simulated payment')}
          </p>
        </aside>
      </div>
    </div>
  )
}
