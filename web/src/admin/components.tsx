import { useEffect, useRef, type ReactNode } from 'react'
import {
  Check,
  Clock3,
  XCircle,
  RotateCcw,
  Timer,
  PackageX,
  Inbox,
  X,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  type LucideIcon,
} from 'lucide-react'
import { useApp } from '../core'
import { errorText } from '../errorText'
import { orderStatus } from './data'
import type { Status } from '../../../shared/types'

export function Panel({
  title,
  action,
  children,
  className = '',
}: {
  title?: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={'aq-panel ' + className}>
      {title && (
        <div className="aq-panel-title">
          <h2>{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}
export function Metric({
  icon: Icon,
  title,
  value,
  tone = '',
}: {
  icon: LucideIcon
  title: string
  value: string | number
  tone?: string
}) {
  return (
    <div className={'aq-stat ' + tone}>
      <div className="aq-stat-top">
        <span>{title}</span>
        <Icon size={17} strokeWidth={1.7} />
      </div>
      <strong>{value}</strong>
    </div>
  )
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="aq-empty">
      <Inbox size={23} />
      <span>{children}</span>
    </div>
  )
}
export function Problem({ error }: { error: Error | null }) {
  const { t } = useApp()
  return error ? (
    <p className="aq-error" role="alert">
      <AlertCircle size={16} />
      {errorText(error, t)}
    </p>
  ) : null
}
export function Wait({ error }: { error?: Error | null }) {
  const { t } = useApp()
  return error ? (
    <Problem error={error} />
  ) : (
    <div className="aq-load" role="status">
      {t('Đang tải…', 'Loading…')}
    </div>
  )
}
const statusIcons = {
  PENDING: Clock3,
  PROCESSING: Timer,
  RETRYING: RotateCcw,
  CONFIRMED: Check,
  REJECTED_OUT_OF_STOCK: PackageX,
  FAILED: XCircle,
}
export function Badge({ status }: { status: Status }) {
  const { t } = useApp()
  const Icon = statusIcons[status]
  return (
    <span className={'aq-badge aq-' + status.toLowerCase()}>
      <Icon size={13} />
      {t(...orderStatus[status])}
    </span>
  )
}
export function Pager({
  total,
  size,
  page,
  set,
}: {
  total: number
  size: number
  page: number
  set: (p: number) => void
}) {
  const { t } = useApp()
  const last = Math.max(1, Math.ceil(total / size))
  if (!total) return null
  return (
    <div className="aq-pager">
      <span>
        {(page - 1) * size + 1}–{Math.min(total, page * size)} / {total}
      </span>
      <div>
        <button
          type="button"
          className="aq-icon"
          onClick={() => set(page - 1)}
          disabled={page <= 1}
          aria-label={t('Trang trước', 'Previous page')}
        >
          <ChevronLeft size={15} />
        </button>
        <span>
          {page} / {last}
        </span>
        <button
          type="button"
          className="aq-icon"
          onClick={() => set(page + 1)}
          disabled={page >= last}
          aria-label={t('Trang tiếp', 'Next page')}
        >
          <ChevronRight size={15} />
        </button>
      </div>
    </div>
  )
}
export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const { t } = useApp()
  useEffect(() => {
    const d = ref.current
    d?.showModal()
    return () => d?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="aq-dialog"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="aq-panel-title">
        <h2>{title}</h2>
        <button type="button" className="aq-icon" aria-label={t('Đóng', 'Close')} onClick={close}>
          <X size={17} />
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function Field({
  label,
  children,
  wide = false,
}: {
  label: string
  children: ReactNode
  wide?: boolean
}) {
  return (
    <label className={'aq-field ' + (wide ? 'aq-wide' : '')}>
      <span>{label}</span>
      {children}
    </label>
  )
}
export function Submit({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button className="aq-btn aq-primary" disabled={busy} type="submit">
      {children}
    </button>
  )
}
