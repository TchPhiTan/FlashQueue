import { lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { AppProvider, queryClient, useApp } from './core'
import { Header, Footer } from './Shell'
import '@fontsource-variable/inter'
import './global.css'

const StoreRoutes = lazy(() => import('./store/StoreRoutes').then((m) => ({ default: m.StoreRoutes })))
const AdminRoutes = lazy(() => import('./admin/AdminRoutes').then((m) => ({ default: m.AdminRoutes })))
function Administration() {
  const { user } = useApp()
  const location = useLocation()
  return user?.role === 'admin' ? (
    <AdminRoutes />
  ) : (
    <Navigate replace to={'/login?next=' + encodeURIComponent(location.pathname + location.search)} />
  )
}
function Application() {
  const { t } = useApp()
  return (
    <>
      <a className="fq-skip" href="#content">
        {t('Đến nội dung', 'Skip to content')}
      </a>
      <Header />
      <div id="content" tabIndex={-1} className="fq-content">
        <Suspense fallback={<p className="fq-boot">{t('Đang tải…', 'Loading…')}</p>}>
          <Routes>
            <Route path="/admin/*" element={<Administration />} />
            <Route path="/*" element={<StoreRoutes />} />
          </Routes>
        </Suspense>
      </div>
      <Footer />
    </>
  )
}
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <BrowserRouter>
      <AppProvider>
        <Application />
      </AppProvider>
    </BrowserRouter>
  </QueryClientProvider>,
)
