import { Route, Routes } from 'react-router-dom'
import { useApp } from '../core'
import { Home, Listing, Detail } from './Catalog'
import { Purchase } from './Purchase'
import { Auth, Profile } from './Account'
import { OrderHistory, Tracking } from './Orders'
import { Empty } from './common'
import './store.css'

export function StoreRoutes() {
  const { t } = useApp()
  return (
    <div className="fq-store">
      <Routes>
        <Route index element={<Home />} />
        <Route path="products" element={<Listing />} />
        <Route path="products/:productId" element={<Detail />} />
        <Route path="sale/:saleId" element={<Listing salePage />} />
        <Route path="flash-sale" element={<Listing salePage />} />
        <Route path="cart" element={<Purchase key="cart" />} />
        <Route path="checkout" element={<Purchase key="checkout" checkout />} />
        <Route path="login" element={<Auth key="login" />} />
        <Route path="register" element={<Auth key="register" register />} />
        <Route path="profile" element={<Profile />} />
        <Route path="me" element={<Profile />} />
        <Route path="me/orders" element={<OrderHistory />} />
        <Route path="orders/:id" element={<Tracking />} />
        <Route
          path="*"
          element={
            <Empty
              title={t('Không tìm thấy trang', 'Page not found')}
              action={t('Về cửa hàng', 'Return to store')}
              href="/"
            />
          }
        />
      </Routes>
    </div>
  )
}
export default StoreRoutes
