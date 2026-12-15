import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Boxes,
  ChevronDown,
  Globe2,
  History,
  LogOut,
  Menu,
  Moon,
  Search,
  ShoppingBag,
  Sun,
  UserRound,
  X,
  Zap,
} from 'lucide-react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useApp } from './core'
import { Button } from './components/ui/button'

function Brand() {
  return (
    <Link className="fq-brand" aria-label="FlashQueue" to="/">
      <span className="fq-symbol">
        <Zap size={26} fill="currentColor" strokeWidth={1.4} />
      </span>
      <span>
        FlashQueue<span className="fq-brand-dot">.</span>
      </span>
    </Link>
  )
}
export function Header() {
  const { t, lang, setLang, theme, toggleTheme, user, signOut, cart, notify } = useApp()
  const [open, setOpen] = useState<'menu' | 'account' | 'search' | null>(null)
  const [term, setTerm] = useState('')
  const header = useRef<HTMLElement>(null)
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    setOpen(null)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [location.pathname, location.search])
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      if (!header.current?.contains(e.target as Node)) setOpen(null)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', key)
    }
  }, [open])
  const loggedIn = user && user.role !== 'guest'
  const count = cart.reduce((sum, item) => sum + item.quantity, 0)
  const nav = (
    <>
      <NavLink to="/" end>
        {t('Cửa hàng', 'Store')}
      </NavLink>
      <NavLink to="/products">{t('Sản phẩm', 'Products')}</NavLink>
      <NavLink to="/flash-sale">Flash Sale</NavLink>
    </>
  )
  return (
    <header ref={header} className="fq-header">
      <div className="fq-bar">
        <div className="fq-width">
          <span className="fq-local">
            <i />
            LOCAL SIMULATION
          </span>
          <Link to="/admin/simulation">
            {t('Trung tâm mô phỏng', 'Simulation Center')}
            <ArrowUpRight size={13} />
          </Link>
        </div>
      </div>
      <div className="fq-headmain fq-width">
        <Brand />
        <nav className="fq-desktop-nav" aria-label={t('Điều hướng chính', 'Main navigation')}>
          {nav}
        </nav>
        <div className="fq-actions">
          <Button
            size="sm"
            variant="ghost"
            className="fq-lang"
            aria-label={t('Switch to English', 'Chuyển sang tiếng Việt')}
            onClick={() => setLang(lang === 'vi' ? 'en' : 'vi')}
          >
            <Globe2 size={16} />
            {lang.toUpperCase()}
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="fq-theme"
            aria-label={t('Đổi giao diện', 'Toggle theme')}
            onClick={toggleTheme}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </Button>
          <span className="fq-vrule" />
          <Button
            size="icon"
            variant="ghost"
            aria-expanded={open === 'search'}
            aria-label={t('Tìm kiếm', 'Search')}
            onClick={() => setOpen(open === 'search' ? null : 'search')}
          >
            <Search size={19} />
          </Button>
          <Button size="icon" variant="ghost" asChild className="fq-cart">
            <Link to="/cart" aria-label={t('Giỏ hàng', 'Shopping cart') + ' (' + count + ')'}>
              <ShoppingBag size={19} />
              {count > 0 && <sup>{count}</sup>}
            </Link>
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="fq-accountbtn"
            aria-expanded={open === 'account'}
            onClick={() => setOpen(open === 'account' ? null : 'account')}
          >
            <UserRound size={16} />
            <span>{loggedIn ? user.name : t('Tài khoản', 'Account')}</span>
            <ChevronDown size={13} />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="fq-mobilebtn"
            aria-label={t('Mở menu', 'Open menu')}
            aria-expanded={open === 'menu'}
            onClick={() => setOpen(open === 'menu' ? null : 'menu')}
          >
            {open === 'menu' ? <X size={20} /> : <Menu size={20} />}
          </Button>
        </div>
        {open === 'search' && (
          <form
            className="fq-fly fq-searchpanel"
            onSubmit={(e) => {
              e.preventDefault()
              navigate('/products?q=' + encodeURIComponent(term.trim()))
              setOpen(null)
            }}
          >
            <Search size={18} />
            <input
              autoFocus
              aria-label={t('Tìm sản phẩm', 'Find products')}
              placeholder={t('Tìm sản phẩm…', 'Search products…')}
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            />
            <Button size="sm">{t('Tìm', 'Search')}</Button>
          </form>
        )}
        {(open === 'menu' || open === 'account') && (
          <div className="fq-fly fq-menupanel">
            {open === 'menu' && <nav>{nav}</nav>}
            <Link to={loggedIn ? '/profile' : '/login'}>
              <UserRound size={16} />
              {loggedIn ? user.name : t('Đăng nhập', 'Sign in')}
            </Link>
            <Link to="/me/orders">
              <History size={16} />
              {t('Đơn hàng của tôi', 'Order history')}
            </Link>
            <Link to="/admin">
              <Boxes size={16} />
              {t('Quản trị', 'Administration')}
            </Link>
            {loggedIn && (
              <button
                onClick={async () => {
                  try {
                    await signOut()
                    navigate('/')
                    setOpen(null)
                  } catch {
                    notify(t('Đăng xuất thất bại', 'Could not sign out'))
                  }
                }}
              >
                <LogOut size={16} />
                {t('Đăng xuất', 'Sign out')}
              </button>
            )}
            {open === 'menu' && (
              <button onClick={toggleTheme}>
                {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}{' '}
                {t('Đổi giao diện', 'Toggle theme')}
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  )
}
export function Footer() {
  const { t } = useApp()
  return (
    <footer className="fq-footer">
      <div className="fq-width">
        <Brand />
        <nav>
          <Link to="/products">{t('Sản phẩm', 'Products')}</Link>
          <Link to="/me/orders">{t('Tra cứu đơn', 'My orders')}</Link>
          <Link to="/admin">
            {t('Quản trị', 'Administration')} <ArrowUpRight size={12} />
          </Link>
        </nav>
        <span>© {new Date().getFullYear()} FlashQueue</span>
      </div>
    </footer>
  )
}
