import { useState } from 'react'
import {
  Activity,
  ArrowDownToLine,
  CheckCheck,
  Timer,
  Package,
  CircleAlert,
  Cpu,
  Layers3,
  Play,
  Pause,
  RotateCcw,
  Boxes,
  QrCode,
  Copy,
  Users,
  FlaskConical,
  Wallet,
  Clock,
  ArrowUpRight,
  PackageX,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Link } from 'react-router-dom'
import type { Metrics, Sale } from '../../../shared/types'
import { useApp } from '../core'
import { useCommand, useInventory, useMetrics, useSale, stamp, money } from './data'
import { Empty, Field, Metric, Modal, Panel, Problem, Submit, Wait } from './components'
import { Architecture, Outcomes, Performance } from './Charts'
import { InventoryEditor } from './Catalog'
import { Orders } from './Records'

function Stats({ m }: { m: Metrics }) {
  const { t } = useApp()
  return (
    <div className="aq-stats">
      <Metric
        icon={ArrowDownToLine}
        title={t('Đơn tiếp nhận', 'Accepted orders')}
        value={m.received}
        tone="aq-highlight"
      />
      <Metric icon={Layers3} title={t('Độ sâu hàng đợi', 'Queue depth')} value={m.queueDepth} />
      <Metric icon={CheckCheck} title={t('Đã xác nhận', 'Confirmed orders')} value={m.confirmed} />
      <Metric icon={Package} title={t('Tồn còn lại', 'Remaining inventory')} value={m.remaining} />
    </div>
  )
}
function QrPanel({ sale }: { sale: Sale }) {
  const { t, notify } = useApp()
  const url = new URL('/sale/' + encodeURIComponent(sale.id), window.location.origin).href
  return (
    <Panel title={t('Mở phiên trên điện thoại', 'Open sale on mobile')} action={<QrCode size={18} />}>
      <div className="aq-qr">
        <div>
          <QRCodeSVG value={url} size={110} marginSize={2} title={sale.name} />
        </div>
        <section>
          <h3>{sale.name}</h3>
          <small>
            {t(
              'Mở cùng địa chỉ máy chủ trong mạng LAN để quét QR bằng điện thoại.',
              'Open this dashboard via its LAN address to scan from a phone.',
            )}
          </small>
          <code>{url}</code>
          <button
            className="aq-link"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url)
                notify(t('Đã sao chép đường dẫn', 'Sale link copied'))
              } catch {
                notify(t('Chọn đường dẫn bên trên để sao chép.', 'Select the link above to copy it.'))
              }
            }}
          >
            <Copy size={13} />
            {t('Sao chép URL', 'Copy URL')}
          </button>
        </section>
      </div>
    </Panel>
  )
}
export function Overview() {
  const { t } = useApp(),
    q = useMetrics()
  if (!q.data) return <Wait error={q.error} />
  const m = q.data
  return (
    <>
      <Stats m={m} />
      <div className="aq-columns">
        <Performance metrics={m} />
        <Outcomes metrics={m} />
      </div>
      <div className="aq-columns">
        <QrPanel sale={m.sale} />
        <Panel
          title={t('Trạng thái xử lý', 'Processing status')}
          action={
            <Link className="aq-link" to="/admin/workers">
              {t('Worker', 'Workers')}
              <ArrowUpRight size={14} />
            </Link>
          }
        >
          <div className="aq-summary">
            {[
              [t('Chờ xử lý', 'Pending'), m.pending],
              [t('Đang xử lý', 'Processing'), m.processing],
              [t('Chờ thử lại', 'Retrying'), m.retrying],
              [t('Đã dừng do lỗi', 'Failed'), m.failed],
              [t('Hết hàng', 'Out of stock'), m.rejected],
            ].map(([s, v]) => (
              <div key={s}>
                <span>{s}</span>
                <b>{v}</b>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <Architecture metrics={m} />
      <Orders overview />
    </>
  )
}
function WorkerControls({ m }: { m: Metrics }) {
  const { t, notify } = useApp(),
    cmd = useCommand()
  const { worker: w } = m
  const patch = (body: Record<string, number | boolean>) =>
    cmd.mutate(
      { path: '/admin/worker', method: 'PATCH', body },
      {
        onSuccess: () => notify(t('Đã cập nhật worker', 'Worker settings updated')),
      },
    )
  return (
    <Panel
      title={t('Điều khiển worker', 'Worker controls')}
      action={
        <span className={'aq-badge ' + (w.paused ? 'aq-pending' : 'aq-confirmed')}>
          {w.paused ? <Pause size={12} /> : <Activity size={12} />}{' '}
          {w.paused ? t('Đã dừng', 'Paused') : t('Đang chạy', 'Running')}
        </span>
      }
    >
      <p className="aq-hint">
        {t(
          'Cấu hình này áp dụng cho worker của tất cả phiên.',
          'These settings apply to the worker across all sessions.',
        )}
      </p>
      <form
        key={w.concurrency + '-' + w.failureRate}
        className="aq-form"
        onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          patch({
            concurrency: Number(f.get('concurrency')),
            failureRate: Number(f.get('rate')),
          })
        }}
      >
        <Field label={t('Số tác vụ đồng thời', 'Concurrency')}>
          <input type="number" required min={1} max={16} name="concurrency" defaultValue={w.concurrency} />
        </Field>
        <Field label={t('Tỷ lệ giả lập lỗi (%)', 'Injected failure rate (%)')}>
          <input type="number" min={0} max={100} required name="rate" defaultValue={w.failureRate} />
        </Field>
        <div className="aq-actions aq-left">
          <Submit busy={cmd.isPending}>{t('Áp dụng', 'Apply')}</Submit>
          <button
            className="aq-btn"
            type="button"
            disabled={cmd.isPending}
            onClick={() => patch({ paused: !w.paused })}
          >
            {w.paused ? <Play size={15} /> : <Pause size={15} />}{' '}
            {w.paused ? t('Chạy worker', 'Resume worker') : t('Tạm dừng worker', 'Pause worker')}
          </button>
        </div>
      </form>
      <Problem error={cmd.error} />
      <div className="aq-flow-foot">
        <span>
          {t('Tác vụ đang chạy', 'Running tasks')} <b>{w.active}</b>
        </span>
        <span>
          {t('Giới hạn lần thử', 'Max attempts')} <b>{w.maxAttempts}</b>
        </span>
      </div>
    </Panel>
  )
}
type Result = {
  submitted: number
  unique: number
  duplicates: number
  runId: string
}
export function Simulation() {
  const { t, notify } = useApp(),
    { id, select } = useSale()
  const metrics = useMetrics(),
    inventory = useInventory(),
    submit = useCommand(),
    reset = useCommand()
  const [count, setCount] = useState(10),
    [chosen, choose] = useState(''),
    [dups, setDups] = useState(false),
    [confirm, setConfirm] = useState(false),
    [editing, edit] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  if (!metrics.data || !inventory.data) return <Wait error={metrics.error ?? inventory.error} />
  const m = metrics.data,
    offers = inventory.data,
    o = offers.find((i) => i.id === chosen) ?? offers[0]
  const open = m.serverTime >= m.sale.startsAt && m.serverTime < m.sale.endsAt
  return (
    <>
      <Stats m={m} />
      <div className="aq-columns aq-equal">
        <Panel title={t('Tạo tải mô phỏng', 'Generate traffic')} action={<FlaskConical size={18} />}>
          <div className="aq-stack">
            {o ? (
              <>
                <Field label={t('Sản phẩm thử nghiệm', 'Test product')}>
                  <select value={o.id} onChange={(e) => choose(e.target.value)}>
                    {offers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="aq-between">
                  <small>
                    {t('Tồn còn lại', 'Remaining stock')} <b>{o.stock}</b>
                  </small>
                  <button className="aq-link" onClick={() => edit(true)}>
                    <Boxes size={14} />
                    {t('Chỉnh kho', 'Adjust stock')}
                  </button>
                </div>
                <fieldset>
                  <legend>{t('Số khách giả lập', 'Simulated customers')}</legend>
                  <div className="aq-segments">
                    {[10, 50, 100, 300].map((n) => (
                      <button
                        type="button"
                        aria-pressed={count === n}
                        className={count === n ? 'chosen' : ''}
                        key={n}
                        onClick={() => setCount(n)}
                      >
                        <Users size={13} />
                        {n}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <label className="aq-check">
                  <input type="checkbox" checked={dups} onChange={(e) => setDups(e.target.checked)} />
                  {t('Gửi thêm yêu cầu trùng key', 'Send duplicate requests')}
                </label>
                {!open && (
                  <span className="aq-hint">
                    {t(
                      'Phiên nằm ngoài giờ mở bán. Hãy tạo phiên mới để chạy thử.',
                      'This sale is closed. Start a new session to run a simulation.',
                    )}
                  </span>
                )}
                <button
                  className="aq-btn aq-primary"
                  disabled={!open || submit.isPending || reset.isPending}
                  onClick={() =>
                    submit.mutate(
                      {
                        path: '/admin/simulate',
                        body: {
                          saleId: id,
                          productId: o.id,
                          count,
                          duplicates: dups,
                        },
                      },
                      {
                        onSuccess: (r) => {
                          setResult(r as Result)
                          notify(t('Đã gửi tải thử nghiệm', 'Test requests submitted'))
                        },
                      },
                    )
                  }
                >
                  <Play size={15} />
                  {submit.isPending ? t('Đang gửi…', 'Submitting…') : t('Chạy mô phỏng', 'Run simulation')}
                </button>
              </>
            ) : (
              <Empty>{t('Phiên chưa có sản phẩm', 'This sale has no products')}</Empty>
            )}
            <Problem error={submit.error} />
            {result && (
              <div className="aq-receipt" role="status">
                <strong>{t('Kết quả lần gửi', 'Submission result')}</strong>
                <span>
                  {t('Yêu cầu đã gửi', 'Requests sent')} <b>{result.submitted}</b> ·{' '}
                  {t('Đơn riêng biệt', 'Unique orders')} <b>{result.unique}</b> · {t('Trùng', 'Duplicates')}{' '}
                  <b>{result.duplicates}</b>
                </span>
                <code>{result.runId}</code>
              </div>
            )}
          </div>
        </Panel>
        <WorkerControls m={m} />
      </div>
      <Performance metrics={m} />
      <div className="aq-columns aq-equal">
        <Performance metrics={m} mode="backlog" />
        <Performance metrics={m} mode="workers" />
      </div>
      <Orders failed />
      <Panel title={t('Đặt lại phiên thử nghiệm', 'Reset simulation session')}>
        <p className="aq-hint">
          {t(
            'Tạo phiên và runId mới. Bạn có thể chọn lại phiên cũ để đối soát đơn hàng.',
            'Create a fresh sale and run ID. Previous sessions remain available for reconciliation.',
          )}
        </p>
        <button
          className="aq-btn"
          disabled={submit.isPending}
          onClick={() => {
            reset.reset()
            setConfirm(true)
          }}
        >
          <RotateCcw size={15} />
          {t('Đặt lại phiên', 'Reset session')}
        </button>
      </Panel>
      {editing && o && <InventoryEditor offer={o} close={() => edit(false)} />}
      {confirm && (
        <Modal
          title={t('Tạo phiên thử nghiệm mới?', 'Start a fresh simulation session?')}
          close={() => setConfirm(false)}
        >
          <p>
            {m.sale.name} · {m.sale.runId}
          </p>
          <form
            className="aq-form"
            onSubmit={(e) => {
              e.preventDefault()
              const value = new FormData(e.currentTarget).get('stock')
              reset.mutate(
                {
                  path: '/admin/reset',
                  body: {
                    saleId: id,
                    confirmed: true,
                    ...(value !== '' ? { stock: Number(value) } : {}),
                  },
                },
                {
                  onSuccess: (r) => {
                    select((r as Sale).id)
                    setResult(null)
                    setConfirm(false)
                    notify(t('Đã mở phiên mới', 'New session created'))
                  },
                },
              )
            }}
          >
            <Field
              label={t('Tồn đầu cho mỗi sản phẩm (tuỳ chọn)', 'Opening stock per product (optional)')}
              wide
            >
              <input
                type="number"
                step={1}
                min={0}
                name="stock"
                placeholder={t('Dùng tồn đầu của phiên cũ', 'Use previous opening stock')}
              />
            </Field>
            <Problem error={reset.error} />
            <div className="aq-actions">
              <button type="button" className="aq-btn" onClick={() => setConfirm(false)}>
                {t('Huỷ', 'Cancel')}
              </button>
              <Submit busy={reset.isPending}>{t('Xác nhận đặt lại', 'Confirm reset')}</Submit>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
export function Monitoring({ mode }: { mode: 'workers' | 'queue' | 'analytics' | 'architecture' }) {
  const { t, lang } = useApp(),
    q = useMetrics()
  if (!q.data) return <Wait error={q.error} />
  const m = q.data
  if (mode === 'architecture')
    return (
      <>
        <Stats m={m} />
        <Architecture metrics={m} />
        <div className="aq-columns">
          <Outcomes metrics={m} />
          <Performance metrics={m} mode="backlog" />
        </div>
      </>
    )
  if (mode === 'workers')
    return (
      <>
        <div className="aq-stats">
          <Metric icon={Cpu} title={t('Worker hoạt động', 'Active workers')} value={m.worker.active} />
          <Metric icon={Layers3} title={t('Concurrency', 'Concurrency')} value={m.worker.concurrency} />
          <Metric
            icon={Activity}
            title={t('Đang xử lý trong phiên', 'Processing in sale')}
            value={m.processing}
          />
          <Metric icon={CircleAlert} title={t('Đơn vào DLQ', 'Dead letters')} value={m.failed} />
        </div>
        <WorkerControls m={m} />
        <Performance metrics={m} mode="workers" />
      </>
    )
  if (mode === 'queue')
    return (
      <>
        <div className="aq-stats">
          <Metric icon={Layers3} title={t('Độ sâu hàng đợi', 'Queue depth')} value={m.queueDepth} />
          <Metric icon={Timer} title={t('Chờ xử lý', 'Pending')} value={m.pending} />
          <Metric icon={RotateCcw} title={t('Chờ thử lại', 'Retrying')} value={m.retrying} />
          <Metric icon={PackageX} title="Dead-letter queue" value={m.failed} />
        </div>
        <Performance metrics={m} mode="backlog" />
        <Orders overview />
      </>
    )
  return (
    <>
      <div className="aq-stats">
        <Metric
          icon={Wallet}
          title={t('Doanh thu xác nhận', 'Confirmed revenue')}
          value={money(m.revenue, lang)}
          tone="aq-highlight"
        />
        <Metric
          icon={Clock}
          title={t('Thời gian xử lý p95', 'p95 completion time')}
          value={m.p95Ms == null ? t('Chưa có dữ liệu', 'No data') : m.p95Ms + ' ms'}
        />
        <Metric
          icon={Timer}
          title={t('Thời gian trung bình', 'Average completion time')}
          value={m.averageMs == null ? t('Chưa có dữ liệu', 'No data') : Math.round(m.averageMs) + ' ms'}
        />
        <Metric
          icon={CheckCheck}
          title={t('Tỷ lệ xác nhận', 'Confirmation rate')}
          value={m.received ? ((100 * m.confirmed) / m.received).toFixed(1) + '%' : '—'}
        />
      </div>
      <Performance metrics={m} />
      <div className="aq-columns">
        <Performance metrics={m} mode="backlog" />
        <Outcomes metrics={m} />
      </div>
      <p className="aq-dim">
        {t('Thời điểm đo', 'Sampled at')} {stamp(m.serverTime, lang)} · Local Simulation
      </p>
    </>
  )
}
