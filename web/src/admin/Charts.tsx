import { useEffect, useId, useRef, useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Background, Handle, MarkerType, Position, ReactFlow, type Node, type NodeProps } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { ShoppingBag, Network, Archive, Layers3, Cpu, Database, ZoomIn, ZoomOut, Scan } from 'lucide-react'
import { useApp } from '../core'
import { Empty, Panel } from './components'
import type { Metrics, Sample } from '../../../shared/types'

const chartColors = {
  incoming: '#768637',
  completed: '#3a8d9d',
  backlog: '#9075bb',
  active: '#c7814d',
}
type Series = keyof typeof chartColors
export function Performance({
  metrics,
  mode = 'traffic',
}: {
  metrics: Metrics
  mode?: 'traffic' | 'backlog' | 'workers'
}) {
  const { t, lang } = useApp()
  const gid = useId().replace(/:/g, '')
  const labels = {
    incoming: t('Tiếp nhận', 'Incoming'),
    completed: t('Hoàn tất', 'Completed'),
    backlog: t('Độ sâu hàng đợi', 'Queue depth'),
    active: t('Worker xử lý', 'Active workers'),
  }
  const keys: Series[] =
    mode === 'traffic' ? ['incoming', 'completed'] : mode === 'backlog' ? ['backlog'] : ['active']
  const title =
    mode === 'traffic'
      ? t('Lưu lượng đơn hàng', 'Order traffic')
      : mode === 'backlog'
        ? t('Backlog theo thời gian', 'Queue backlog')
        : t('Hoạt động worker', 'Worker activity')
  const formatTime = (v: number) =>
    new Date(v).toLocaleTimeString(lang === 'vi' ? 'vi-VN' : 'en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  const axis = (
    <>
      <CartesianGrid vertical={false} stroke="var(--aq-line)" strokeDasharray="4 4" />
      <XAxis
        dataKey="time"
        tickFormatter={formatTime}
        minTickGap={35}
        tickLine={false}
        axisLine={false}
        tick={{ fontSize: 10, fill: 'var(--aq-muted)' }}
      />
      <YAxis
        allowDecimals={false}
        width={32}
        tickLine={false}
        axisLine={false}
        tick={{ fontSize: 10, fill: 'var(--aq-muted)' }}
      />
      <Tooltip
        labelFormatter={(v) => formatTime(Number(v))}
        contentStyle={{
          background: 'var(--aq-card)',
          border: '1px solid var(--aq-line)',
          borderRadius: 9,
          color: 'var(--aq-text)',
        }}
      />
    </>
  )
  return (
    <Panel title={title} action={<span className="aq-dim">5 s / {t('mẫu', 'sample')}</span>}>
      <div className="aq-legend">
        {keys.map((k) => (
          <span key={k}>
            <i style={{ background: chartColors[k] }} />
            {labels[k]}
          </span>
        ))}
      </div>
      {metrics.samples.length ? (
        <div className="aq-chart">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            {mode === 'traffic' ? (
              <AreaChart data={metrics.samples} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  {keys.map((k) => (
                    <linearGradient id={gid + k} key={k} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={chartColors[k]} stopOpacity=".28" />
                      <stop offset="100%" stopColor={chartColors[k]} stopOpacity=".02" />
                    </linearGradient>
                  ))}
                </defs>
                {axis}
                {keys.map((k) => (
                  <Area
                    key={k}
                    name={labels[k]}
                    dataKey={k}
                    stroke={chartColors[k]}
                    strokeWidth={2}
                    type="stepAfter"
                    fill={'url(#' + gid + k + ')'}
                    isAnimationActive={false}
                  />
                ))}
              </AreaChart>
            ) : (
              <LineChart data={metrics.samples} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                {axis}
                {keys.map((k) => (
                  <Line
                    key={k}
                    name={labels[k]}
                    dataKey={k}
                    stroke={chartColors[k]}
                    strokeWidth={2.5}
                    type="stepAfter"
                    dot={false}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      ) : (
        <Empty>{t('Chưa có mẫu đo', 'No samples yet')}</Empty>
      )}
    </Panel>
  )
}
export function Outcomes({ metrics: m }: { metrics: Metrics }) {
  const { t } = useApp()
  if (!m.received) {
    return (
      <Panel title={t('Phân bố đơn hàng', 'Order outcomes')}>
        <Empty>{t('Phiên chưa tiếp nhận đơn nào', 'No orders in this session yet')}</Empty>
      </Panel>
    )
  }
  const items = [
    [t('Đã xác nhận', 'Confirmed'), m.confirmed, '#748747'],
    [t('Hết hàng', 'Out of stock'), m.rejected, '#c6873d'],
    [t('Lỗi xử lý', 'Failed'), m.failed, '#c36866'],
    [t('Chờ hoặc đang xử lý', 'In progress'), m.pending + m.processing + m.retrying, '#8e87aa'],
  ] as const
  return (
    <Panel title={t('Phân bố đơn hàng', 'Order outcomes')}>
      <div className="aq-outcomes">
        {items.map(([s, v, c]) => (
          <div key={s}>
            <div>
              <span>{s}</span>
              <b>{v}</b>
            </div>
            <div className="aq-track">
              <i
                style={{
                  width: (m.received ? (v / m.received) * 100 : 0) + '%',
                  background: c,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </Panel>
  )
}

const icons = [ShoppingBag, Network, Archive, Layers3, Cpu, Database]
type FlowData = {
  index: number
  name: string
  value: string
  sub: string
  source: Position
  target: Position
}
function Service({ data: d }: NodeProps<Node<FlowData>>) {
  const Icon = icons[d.index]
  return (
    <div className={'aq-node aq-node-' + d.index}>
      {d.index > 0 && <Handle type="target" position={d.target} />}
      <div className="aq-node-head">
        <Icon size={18} />
        <b>{d.name}</b>
      </div>
      <span>{d.sub}</span>
      <strong>{d.value}</strong>
      {d.index < 5 && <Handle type="source" position={d.source} />}
    </div>
  )
}
const nodeTypes = { service: Service }
export function Architecture({ metrics: m }: { metrics: Metrics }) {
  const { t } = useApp()
  const host = useRef<HTMLDivElement>(null)
  const controls = useRef<{
    zoomIn: () => void
    zoomOut: () => void
    fit: () => void
  } | null>(null)
  const [width, setWidth] = useState(900)
  useEffect(() => {
    if (!host.current) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(host.current)
    return () => observer.disconnect()
  }, [])
  const compact = width < 660
  const names = [t('Khách hàng', 'Customer'), 'API Gateway', 'S3', 'SQS', 'Lambda Worker', 'DynamoDB']
  const subs = [
    t('Cửa hàng local', 'Local storefront'),
    'Express HTTP',
    t('Kho yêu cầu local', 'Local request store'),
    t('Hàng đợi local', 'Local queue'),
    t('Worker bất đồng bộ', 'Async worker'),
    'SQLite',
  ]
  const values = [
    m.received + ' ' + t('đơn riêng biệt', 'unique orders'),
    m.received + ' ' + t('đã nhận', 'accepted'),
    m.received + ' ' + t('yêu cầu đã lưu', 'stored requests'),
    m.queueDepth + ' ' + t('đang chờ', 'queued'),
    m.worker.paused
      ? t('Đã tạm dừng', 'Paused')
      : m.worker.active + ' / ' + m.worker.concurrency + ' ' + t('đang chạy', 'active'),
    m.confirmed + ' ' + t('thành công', 'confirmed'),
  ]
  const cols = compact ? 2 : 3
  const nodes = names.map((name, i) => {
    const row = Math.floor(i / cols),
      inRow = i % cols,
      reverse = row % 2 === 1
    const source = inRow === cols - 1 ? Position.Bottom : reverse ? Position.Left : Position.Right
    const target = inRow === 0 ? Position.Top : reverse ? Position.Right : Position.Left
    return {
      id: String(i),
      type: 'service',
      position: { x: (reverse ? cols - 1 - inRow : inRow) * 241, y: row * 135 },
      data: { index: i, name, sub: subs[i], value: values[i], source, target },
      draggable: false,
      ariaLabel: [name, subs[i], values[i]].join(', '),
    }
  })
  const recent: Sample | undefined = m.samples.at(-1)
  const arriving = Boolean(recent?.incoming)
  const draining = Boolean(m.processing || recent?.completed)
  const edges = nodes.slice(0, -1).map((_, i) => ({
    id: 'path' + i,
    source: String(i),
    target: String(i + 1),
    type: 'smoothstep',
    animated: i < 3 ? arriving : draining,
    markerEnd: { type: MarkerType.ArrowClosed, color: '#828b6c' },
    style: { stroke: '#828b6c', strokeWidth: 2 },
  }))
  return (
    <Panel
      title={t('Kiến trúc xử lý', 'Processing architecture')}
      action={
        <span className="aq-chip">
          <i />
          Local Simulation
        </span>
      }
    >
      <div ref={host} className={'aq-flow ' + (compact ? 'compact' : '')}>
        <ReactFlow
          key={cols}
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.12 }}
          minZoom={0.22}
          maxZoom={1.8}
          nodesConnectable={false}
          elementsSelectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          onInit={(flow) => {
            controls.current = {
              zoomIn: () => void flow.zoomIn(),
              zoomOut: () => void flow.zoomOut(),
              fit: () => void flow.fitView({ padding: 0.12 }),
            }
          }}
          zoomOnScroll={false}
          panOnScroll={false}
          preventScrolling={false}
          proOptions={{ hideAttribution: true }}
        >
          <Background color="#929888" gap={16} size={1} />
        </ReactFlow>
      </div>
      <div className="aq-flow-foot">
        <span>
          {t('Hết hàng', 'Out of stock')} <b>{m.rejected}</b>
        </span>
        <span>
          {t('Đơn lỗi', 'Failed orders')} <b>{m.failed}</b>
        </span>
        <span>
          {t('Tồn kho', 'Stock left')} <b>{m.remaining}</b>
        </span>
        <div className="aq-flow-tools" role="group" aria-label={t('Hiển thị sơ đồ', 'Diagram controls')}>
          <button
            type="button"
            className="aq-icon"
            aria-label={t('Thu nhỏ sơ đồ', 'Zoom diagram out')}
            onClick={() => controls.current?.zoomOut()}
          >
            <ZoomOut size={16} />
          </button>
          <button
            type="button"
            className="aq-icon"
            aria-label={t('Phóng to sơ đồ', 'Zoom diagram in')}
            onClick={() => controls.current?.zoomIn()}
          >
            <ZoomIn size={16} />
          </button>
          <button
            type="button"
            className="aq-icon"
            aria-label={t('Hiển thị toàn bộ sơ đồ', 'Fit entire diagram')}
            onClick={() => controls.current?.fit()}
          >
            <Scan size={16} />
          </button>
        </div>
      </div>
    </Panel>
  )
}
