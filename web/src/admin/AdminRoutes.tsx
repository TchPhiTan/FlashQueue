import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import {
  LayoutDashboard,
  Package,
  Boxes,
  CalendarDays,
  ShoppingBag,
  Users,
  Layers3,
  Cpu,
  Inbox,
  ChartNoAxesCombined,
  ScrollText,
  FlaskConical,
  Network,
  SlidersHorizontal,
  ChevronDown,
  Clock3,
  PanelLeftClose,
  Menu,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useApp } from '../core'
import { SaleProvider, useSale, useMetrics, stamp } from './data'
import { Customers, Orders, Logs } from './Records'
import { ProductsPage, InventoryPage, SalesPage } from './Catalog'
import { Monitoring, Overview, Simulation } from './Monitor'
import './admin.css'

type Item = [string, string, string, LucideIcon]
const sections: { group: [string, string]; items: Item[] }[] = [
  {
    group: ['Quản trị', 'Workspace'],
    items: [
      ['', 'Tổng quan', 'Overview', LayoutDashboard],
      ['products', 'Sản phẩm', 'Products', Package],
      ['inventory', 'Tồn kho', 'Inventory', Boxes],
      ['sales', 'Flash Sale', 'Flash sales', CalendarDays],
      ['orders', 'Đơn hàng', 'Orders', ShoppingBag],
      ['customers', 'Khách hàng', 'Customers', Users],
    ],
  },
  {
    group: ['Vận hành', 'Operations'],
    items: [
      ['queue', 'Hàng đợi', 'Queue', Layers3],
      ['workers', 'Worker', 'Workers', Cpu],
      ['dlq', 'Dead-letter queue', 'Dead-letter queue', Inbox],
      ['analytics', 'Phân tích', 'Analytics', ChartNoAxesCombined],
      ['logs', 'Nhật ký', 'System logs', ScrollText],
    ],
  },
  {
    group: ['Phòng thử nghiệm', 'Demo lab'],
    items: [
      ['simulation', 'Trung tâm mô phỏng', 'Simulation center', FlaskConical],
      ['architecture', 'Kiến trúc', 'Architecture', Network],
    ],
  },
]
function Console() {
  const { t, lang } = useApp(),
    { id, select, sales } = useSale(),
    metrics = useMetrics()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [pathname])
  const page =
    sections
      .flatMap((s) => s.items)
      .find((i) => pathname.replace(/\/$/, '') === '/admin' + (i[0] ? '/' + i[0] : '')) ??
    sections[0].items[0]
  const sale = sales.find((s) => s.id === id)
  return (
    <div className="aq-admin">
      <div className="aq-shell">
        <aside className={'aq-side ' + (open ? 'open' : '')}>
          <div className="aq-side-title">
            <span className="aq-appicon">
              <SlidersHorizontal size={19} />
            </span>
            <div>
              <strong>FlashQueue</strong>
              <small>{t('Không gian quản trị', 'Admin workspace')}</small>
            </div>
            <button
              type="button"
              className="aq-mobile-menu aq-icon"
              onClick={() => setOpen(!open)}
              aria-label={t('Mở menu quản trị', 'Toggle administration menu')}
              aria-expanded={open}
            >
              {open ? <PanelLeftClose size={18} /> : <Menu size={18} />}
            </button>
          </div>
          <nav aria-label={t('Menu quản trị', 'Administration')} className="aq-navigation">
            {sections.map((s) => (
              <div key={s.group[1]}>
                <h3>{t(...s.group)}</h3>
                {s.items.map(([path, vi, en, Icon]) => (
                  <NavLink key={path} to={'/admin' + (path ? '/' + path : '')} end>
                    {({ isActive }) => (
                      <>
                        <Icon size={17} strokeWidth={isActive ? 2 : 1.65} />
                        <span>{t(vi, en)}</span>
                        {isActive && <i />}
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>
        </aside>
        <div className="aq-content">
          <div className="aq-heading">
            <div>
              <span className="aq-chip">
                <i />
                Local Simulation
              </span>
              <h1>{t(page[1], page[2])}</h1>
            </div>
            <label className="aq-select-sale">
              <span>{t('Phiên bán', 'Sale session')}</span>
              <div>
                <select
                  aria-label={t('Chọn phiên bán', 'Select sale session')}
                  value={id}
                  onChange={(e) => select(e.target.value)}
                >
                  {sales.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · {s.runId.slice(0, 8)} · {stamp(s.startsAt, lang)}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} />
              </div>
            </label>
          </div>
          <div className="aq-subheading">
            <span>
              <Clock3 size={13} />
              {metrics.data
                ? t('Cập nhật ', 'Updated ') + stamp(metrics.data.serverTime, lang)
                : t('Đang đồng bộ…', 'Syncing…')}
            </span>
            {sale && <code title={sale.runId}>Run {sale.runId.slice(0, 12)}</code>}
          </div>
          <div key={id} className="aq-page">
            <Routes>
              <Route index element={<Overview />} />
              <Route path="products" element={<ProductsPage />} />
              <Route path="inventory" element={<InventoryPage />} />
              <Route path="sales" element={<SalesPage />} />
              <Route path="orders" element={<Orders />} />
              <Route path="customers" element={<Customers />} />
              <Route path="queue" element={<Monitoring mode="queue" />} />
              <Route path="workers" element={<Monitoring mode="workers" />} />
              <Route path="dlq" element={<Orders failed />} />
              <Route path="analytics" element={<Monitoring mode="analytics" />} />
              <Route path="logs" element={<Logs />} />
              <Route path="simulation" element={<Simulation />} />
              <Route path="architecture" element={<Monitoring mode="architecture" />} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Routes>
          </div>
        </div>
      </div>
    </div>
  )
}
export function AdminRoutes() {
  return (
    <SaleProvider>
      <Console />
    </SaleProvider>
  )
}
export default AdminRoutes
