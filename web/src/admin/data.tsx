import { createContext, useContext, useState, type ReactNode } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, useApp } from '../core'
import type { Metrics, Offer, Page, Sale, Status, Product } from '../../../shared/types'

const Selection = createContext({
  id: '',
  select: (_id: string) => {},
  sales: [] as Sale[],
})

export function SaleProvider({ children }: { children: ReactNode }) {
  const { t } = useApp()
  const [selected, setSelected] = useState(() => sessionStorage.getItem('fq-admin-sale') ?? '')
  const query = useQuery({
    queryKey: ['admin', 'sales'],
    queryFn: () => api<Sale[]>('/admin/sales'),
    refetchInterval: 8000,
  })
  if (!query.data)
    return (
      <div className="aq-load" role="status">
        {query.error?.message ?? t('Đang tải phiên bán…', 'Loading sale sessions…')}
      </div>
    )
  const sales = query.data
  const now = Date.now()
  const active = sales
    .filter((s) => s.startsAt <= now && s.endsAt > now)
    .sort((a, b) => b.createdAt - a.createdAt)[0]
  const id = sales.find((s) => s.id === selected)?.id ?? active?.id ?? sales[0]?.id ?? ''
  const select = (next: string) => {
    setSelected(next)
    sessionStorage.setItem('fq-admin-sale', next)
  }
  return <Selection.Provider value={{ id, select, sales }}>{children}</Selection.Provider>
}
export const useSale = () => useContext(Selection)
export function useMetrics() {
  const { id } = useSale()
  return useQuery({
    queryKey: ['admin', 'metrics', id],
    queryFn: () => api<Metrics>('/admin/metrics?saleId=' + encodeURIComponent(id)),
    enabled: !!id,
    refetchInterval: 1500,
  })
}
export function useInventory() {
  const { id } = useSale()
  return useQuery({
    queryKey: ['admin', 'inventory', id],
    queryFn: () => api<Offer[]>('/admin/inventory?saleId=' + encodeURIComponent(id)),
    enabled: !!id,
    refetchInterval: 2500,
  })
}
export function useProducts() {
  return useQuery({
    queryKey: ['admin', 'products'],
    queryFn: () => api<Product[]>('/admin/products'),
  })
}
export function usePage<T>(
  resource: string,
  page: number,
  filters: Record<string, string> = {},
  pageSize = 12,
) {
  const { id } = useSale()
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
    ...filters,
  })
  if (resource !== 'customers') params.set('saleId', id)
  const qs = params.toString()
  return useQuery({
    queryKey: ['admin', resource, qs],
    queryFn: () => api<Page<T>>('/admin/' + resource + '?' + qs),
    enabled: !!id || resource === 'customers',
    placeholderData: keepPreviousData,
    refetchInterval: 2500,
  })
}
export function useCommand() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ path, body, method = 'POST' }: { path: string; body?: unknown; method?: string }) =>
      api<unknown>(path, {
        method,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    onSuccess: () => qc.invalidateQueries(),
  })
}
export const orderStatus: Record<Status, [string, string]> = {
  PENDING: ['Đang chờ', 'Pending'],
  PROCESSING: ['Đang xử lý', 'Processing'],
  RETRYING: ['Thử lại', 'Retrying'],
  CONFIRMED: ['Đã xác nhận', 'Confirmed'],
  REJECTED_OUT_OF_STOCK: ['Hết hàng', 'Out of stock'],
  FAILED: ['Lỗi xử lý', 'Failed'],
}
export const money = (v: number, lang: string) =>
  new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-US', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(v)
export const stamp = (v: number, lang: string) =>
  new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(v)
