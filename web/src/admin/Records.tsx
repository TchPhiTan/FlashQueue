import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search, RotateCcw, Pencil, ChevronRight, ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api, useApp } from '../core'
import { useCommand, usePage, orderStatus, money, stamp } from './data'
import { Badge, Empty, Field, Modal, Pager, Panel, Problem, Submit, Wait } from './components'
import type { Order, User, Status, LogEntry } from '../../../shared/types'

export function Orders({ failed = false, overview = false }: { failed?: boolean; overview?: boolean }) {
  const { t, lang, notify } = useApp()
  const [search, setSearch] = useState(''),
    [status, setStatus] = useState(''),
    [page, setPage] = useState(1)
  const [selected, setSelected] = useState<string | null>(null)
  const query = usePage<Order>(
    failed ? 'failures' : 'orders',
    page,
    {
      ...(search.trim() ? { search: search.trim() } : {}),
      ...(status ? { status } : {}),
    },
    overview ? 5 : 12,
  )
  const mutation = useCommand()
  const data = query.data
  const detail = useQuery({
    queryKey: ['admin', 'order-detail', selected],
    queryFn: () => api<Order>('/orders/' + encodeURIComponent(selected!)),
    enabled: !!selected,
    refetchInterval: (q) =>
      q.state.data && ['PENDING', 'PROCESSING', 'RETRYING'].includes(q.state.data.status) ? 1500 : false,
  })
  const order = detail.data ?? data?.items.find((o) => o.id === selected)
  const title = overview
    ? t('Đơn hàng gần đây', 'Recent orders')
    : failed
      ? t('Đơn cần xử lý lại', 'Orders awaiting replay')
      : t('Danh sách đơn', 'Order list')
  return (
    <Panel
      title={title}
      action={
        overview ? (
          <Link className="aq-link" to="/admin/orders">
            {t('Xem tất cả', 'View all')} <ArrowUpRight size={14} />
          </Link>
        ) : undefined
      }
    >
      {!overview && (
        <div className="aq-toolbar">
          <label className="aq-search">
            <Search size={16} />
            <input
              type="search"
              aria-label={t('Tìm mã đơn', 'Search order ID')}
              placeholder={t('Tìm mã đơn…', 'Search order ID…')}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </label>
          {!failed && (
            <select
              aria-label={t('Lọc trạng thái', 'Filter status')}
              value={status}
              onChange={(e) => {
                setStatus(e.target.value)
                setPage(1)
              }}
            >
              <option value="">{t('Mọi trạng thái', 'All statuses')}</option>
              {(Object.keys(orderStatus) as Status[]).map((s) => (
                <option value={s} key={s}>
                  {t(...orderStatus[s])}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      {!data ? (
        <Wait error={query.error} />
      ) : (
        <>
          {data.items.length ? (
            <div className="aq-table-scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      t('Mã đơn', 'Order ID'),
                      t('Sản phẩm', 'Product'),
                      t('Trạng thái', 'Status'),
                      overview ? t('Số lượng', 'Qty') : t('Lần thử', 'Attempts'),
                      t('Tiếp nhận', 'Received'),
                      '',
                    ].map((s, i) => (
                      <th key={i}>{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <button
                          className="aq-order-id"
                          title={o.orderId}
                          onClick={() => {
                            mutation.reset()
                            setSelected(o.id)
                          }}
                        >
                          #{o.orderId.slice(0, 8)}
                        </button>
                      </td>
                      <td>{o.productName}</td>
                      <td>
                        <Badge status={o.status} />
                      </td>
                      <td>{overview ? o.quantity : o.attempts}</td>
                      <td className="aq-nobr">{stamp(o.createdAt, lang)}</td>
                      <td>
                        <button
                          className="aq-icon"
                          aria-label={t('Chi tiết đơn ', 'Order details ') + o.orderId}
                          onClick={() => {
                            mutation.reset()
                            setSelected(o.id)
                          }}
                        >
                          <ChevronRight size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>
              {failed
                ? t('Chưa có đơn trong dead-letter queue', 'No orders in the dead-letter queue')
                : t('Chưa có đơn phù hợp', 'No matching orders')}
            </Empty>
          )}
          {!overview && <Pager total={data.total} size={data.pageSize} page={page} set={setPage} />}
        </>
      )}
      {selected && !order && (
        <Modal title={t('Chi tiết đơn hàng', 'Order details')} close={() => setSelected(null)}>
          <Wait error={detail.error} />
        </Modal>
      )}
      {selected && order && (
        <Modal title={t('Chi tiết đơn hàng', 'Order details')} close={() => setSelected(null)}>
          <Badge status={order.status} />
          <dl className="aq-detail">
            {[
              [t('Mã đơn', 'Order ID'), order.orderId],
              [t('Mã khách', 'Customer ID'), order.userId],
              [t('Mã phiên', 'Sale ID'), order.saleId],
              ['Run ID', order.runId],
              [t('Sản phẩm', 'Product'), order.productName],
              [t('Số lượng', 'Quantity'), order.quantity],
              [t('Thành tiền', 'Total'), money(order.total, lang)],
              [t('Lần thử', 'Attempts'), order.attempts],
              [t('Đã nhận', 'Received'), stamp(order.createdAt, lang)],
              [t('Hoàn tất', 'Completed'), order.completedAt ? stamp(order.completedAt, lang) : '—'],
              [t('Mã lỗi', 'Error code'), order.errorCode ?? '—'],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <Problem error={mutation.error} />
          {order.status === 'FAILED' && (
            <div className="aq-actions">
              <button
                className="aq-btn aq-primary"
                disabled={mutation.isPending}
                onClick={() =>
                  mutation.mutate(
                    { path: '/admin/replay/' + order.id, body: {} },
                    {
                      onSuccess: () => {
                        setSelected(null)
                        notify(t('Đã đưa đơn về hàng đợi', 'Order returned to queue'))
                      },
                    },
                  )
                }
              >
                <RotateCcw size={15} />
                {t('Thử lại đơn', 'Replay order')}
              </button>
            </div>
          )}
        </Modal>
      )}
    </Panel>
  )
}
type Customer = User & { orderCount: number }
export function Customers() {
  const { t, lang, notify } = useApp()
  const [page, setPage] = useState(1),
    [search, setSearch] = useState(''),
    [editing, setEditing] = useState<Customer | null>(null)
  const { data, error } = usePage<Customer>('customers', page, search.trim() ? { search: search.trim() } : {})
  const mutation = useCommand()
  return (
    <Panel title={t('Danh bạ khách hàng', 'Customer directory')}>
      <div className="aq-toolbar">
        <label className="aq-search">
          <Search size={16} />
          <input
            type="search"
            aria-label={t('Tìm khách hàng', 'Search customers')}
            value={search}
            placeholder={t('Tìm tên hoặc email…', 'Search name or email…')}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
        </label>
      </div>
      {!data ? (
        <Wait error={error} />
      ) : (
        <>
          {data.items.length ? (
            <div className="aq-table-scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      t('Khách hàng', 'Customer'),
                      'Email',
                      t('Số đơn', 'Orders'),
                      t('Ngày tạo', 'Created'),
                      '',
                    ].map((s, i) => (
                      <th key={i}>{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <div className="aq-person">
                          <span>{(c.name || c.id).slice(0, 2).toUpperCase()}</span>
                          <strong>{c.name || c.id}</strong>
                        </div>
                      </td>
                      <td>{c.email || '—'}</td>
                      <td>{c.orderCount}</td>
                      <td className="aq-nobr">{stamp(c.createdAt, lang)}</td>
                      <td>
                        <button
                          className="aq-icon"
                          aria-label={t('Sửa khách ', 'Edit customer ') + c.name}
                          onClick={() => {
                            mutation.reset()
                            setEditing(c)
                          }}
                        >
                          <Pencil size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>{t('Không tìm thấy khách hàng', 'No customers found')}</Empty>
          )}
          <Pager total={data.total} size={data.pageSize} page={page} set={setPage} />
        </>
      )}
      {editing && (
        <Modal title={t('Hồ sơ khách hàng', 'Customer profile')} close={() => setEditing(null)}>
          <p>{editing.email || editing.id}</p>
          <form
            className="aq-form"
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              mutation.mutate(
                {
                  path: '/admin/customers/' + editing.id,
                  method: 'PATCH',
                  body: {
                    name: f.get('name'),
                    phone: f.get('phone'),
                    address: f.get('address'),
                  },
                },
                {
                  onSuccess: () => {
                    notify(t('Đã lưu hồ sơ', 'Profile saved'))
                    setEditing(null)
                  },
                },
              )
            }}
          >
            <Field label={t('Họ tên', 'Name')} wide>
              <input required name="name" defaultValue={editing.name} />
            </Field>
            <Field label={t('Điện thoại', 'Phone')} wide>
              <input name="phone" type="tel" defaultValue={editing.phone} />
            </Field>
            <Field label={t('Địa chỉ', 'Address')} wide>
              <textarea name="address" rows={2} defaultValue={editing.address} />
            </Field>
            <Problem error={mutation.error} />
            <div className="aq-actions">
              <Submit busy={mutation.isPending}>{t('Lưu hồ sơ', 'Save profile')}</Submit>
            </div>
          </form>
        </Modal>
      )}
    </Panel>
  )
}
export function Logs() {
  const { t, lang } = useApp()
  const [page, setPage] = useState(1),
    [selected, setSelected] = useState<LogEntry | null>(null)
  const { data, error } = usePage<LogEntry>('logs', page)
  return (
    <Panel title={t('Sự kiện hệ thống', 'System events')}>
      {!data ? (
        <Wait error={error} />
      ) : (
        <>
          {data.items.length ? (
            <div className="aq-table-scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      t('Thời gian', 'Time'),
                      t('Mức độ', 'Level'),
                      t('Sự kiện', 'Event'),
                      t('Mã đơn', 'Order ID'),
                      t('Lần thử', 'Attempt'),
                      t('Thời lượng', 'Duration'),
                    ].map((s) => (
                      <th key={s}>{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((l) => (
                    <tr key={l.id}>
                      <td className="aq-nobr">{stamp(l.time, lang)}</td>
                      <td>
                        <span
                          className={
                            'aq-badge ' + (l.level.toLowerCase() === 'error' ? 'aq-failed' : 'aq-processing')
                          }
                        >
                          {l.level}
                        </span>
                      </td>
                      <td>
                        <button className="aq-order-id" onClick={() => setSelected(l)}>
                          {l.event}
                        </button>
                      </td>
                      <td>
                        <code>{l.orderId?.slice(0, 8) ?? '—'}</code>
                      </td>
                      <td>{l.attempt ?? '—'}</td>
                      <td>{l.durationMs == null ? '—' : l.durationMs + ' ms'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>{t('Chưa có sự kiện trong phiên', 'No events for this sale')}</Empty>
          )}
          <Pager total={data.total} size={data.pageSize} page={page} set={setPage} />
        </>
      )}
      {selected && (
        <Modal title={selected.event} close={() => setSelected(null)}>
          <pre className="aq-pre">{JSON.stringify(selected, null, 2)}</pre>
        </Modal>
      )}
    </Panel>
  )
}
