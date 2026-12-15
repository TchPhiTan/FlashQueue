import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  Eye,
  EyeOff,
  FlaskConical,
  LogOut,
  Package,
  Settings2,
  UserRound,
  Zap,
} from 'lucide-react'
import type { User } from '../../../shared/types'
import { api, useApp } from '../core'
import { Crumbs, Empty, Problem } from './common'

export function Auth({ register = false }: { register?: boolean }) {
  const { t, signIn, signUp } = useApp()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [reveal, setReveal] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const next = params.get('next') || params.get('redirect') || ''
  const redirect = next.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : ''
  const title = register ? t('Tạo tài khoản', 'Create an account') : t('Đăng nhập', 'Sign in')
  const navigateAfter = (user: User) => {
    if (redirect.startsWith('/admin') && user.role !== 'admin') {
      setError(
        new Error(
          t('Trang này cần tài khoản quản trị viên.', 'This page requires an administrator account.'),
        ),
      )
      return
    }
    navigate(redirect || (user.role === 'admin' ? '/admin' : '/profile'), { replace: true })
  }
  async function authenticate(formEmail: string, formPassword: string, create: boolean) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      navigateAfter(
        create ? await signUp(name.trim(), formEmail, formPassword) : await signIn(formEmail, formPassword),
      )
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    void authenticate(email.trim(), password, register)
  }
  return (
    <div className="fq-wrap fq-page fq-auth-page">
      <section className="fq-form-card">
        <i className="fq-auth-mark">
          <Zap size={22} fill="currentColor" />
        </i>
        <h1>{title}</h1>
        <p>
          {register
            ? t(
                'Lưu hồ sơ cá nhân và theo dõi các đơn hàng trên FlashQueue.',
                'Save your profile and track your FlashQueue orders.',
              )
            : t('Truy cập hồ sơ và lịch sử mua sắm của bạn.', 'Access your profile and shopping history.')}
        </p>
        <form onSubmit={submit} className="fq-form">
          {register && (
            <label>
              {t('Họ và tên', 'Full name')}
              <input
                required
                maxLength={80}
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
              />
            </label>
          )}
          <label>
            Email
            <input
              required
              type="email"
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </label>
          <label>
            {t('Mật khẩu', 'Password')}
            <span className="fq-password">
              <input
                required
                type={reveal ? 'text' : 'password'}
                minLength={register ? 8 : 1}
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={register ? 'new-password' : 'current-password'}
              />
              <button
                type="button"
                aria-label={reveal ? t('Ẩn mật khẩu', 'Hide password') : t('Hiện mật khẩu', 'Show password')}
                onClick={() => setReveal(!reveal)}
              >
                {reveal ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </span>
          </label>
          {register && (
            <small className="fq-muted">{t('Sử dụng ít nhất 8 ký tự.', 'Use at least 8 characters.')}</small>
          )}
          {error != null && <Problem error={error} />}
          <button disabled={busy} className="fq-btn">
            {busy ? t('Đang xử lý…', 'Please wait…') : title}
            <ArrowRight size={16} />
          </button>
        </form>
        <p className="fq-switch-auth">
          {register
            ? t('Đã có tài khoản?', 'Already have an account?')
            : t('Chưa có tài khoản?', 'New here?')}{' '}
          <Link
            to={
              (register ? '/login' : '/register') + (redirect ? '?next=' + encodeURIComponent(redirect) : '')
            }
          >
            {register ? t('Đăng nhập', 'Sign in') : t('Đăng ký', 'Register')}
          </Link>
        </p>
        {!register && (
          <div className="fq-demo-accounts">
            <small>
              <FlaskConical size={15} />
              {t('Tài khoản trình diễn', 'Demo accounts')}
            </small>
            <div>
              {(['demo', 'admin'] as const).map((role) => (
                <button
                  key={role}
                  type="button"
                  disabled={busy}
                  className="fq-btn fq-btn-outline"
                  onClick={() => authenticate(role + '@flashqueue.local', 'FlashQueue123!', false)}
                >
                  {role === 'demo' ? <UserRound size={15} /> : <Settings2 size={15} />}{' '}
                  {role === 'demo' ? t('Khách hàng', 'Customer') : t('Quản trị viên', 'Administrator')}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
export function Profile() {
  const { user, t, setUser, signOut, notify } = useApp()
  const navigate = useNavigate()
  const [name, setName] = useState(user?.name ?? '')
  const [phone, setPhone] = useState(user?.phone ?? '')
  const [address, setAddress] = useState(user?.address ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  async function save(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const updated = await api<User>('/me', {
        method: 'PATCH',
        body: JSON.stringify({ name: name.trim(), phone: phone.trim(), address: address.trim() }),
      })
      setUser(updated)
      notify(t('Đã lưu hồ sơ', 'Profile saved'))
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }
  async function logout() {
    setBusy(true)
    try {
      await signOut()
      navigate('/')
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }
  const title = t('Hồ sơ cá nhân', 'My profile')
  if (!user || user.role === 'guest')
    return (
      <div className="fq-wrap fq-page">
        <Empty
          title={t('Bạn đang mua sắm với tư cách khách', 'You’re shopping as a guest')}
          href="/login?next=/profile"
          action={t('Đăng nhập', 'Sign in')}
        >
          {t(
            'Đăng nhập để lưu thông tin và quản lý đơn hàng trên nhiều thiết bị.',
            'Sign in to save your details and manage orders across devices.',
          )}
        </Empty>
        <Link className="fq-back" to="/me/orders">
          <Package size={16} />
          {t('Đơn hàng của phiên khách này', 'Orders from this guest session')}
        </Link>
      </div>
    )
  return (
    <div className="fq-wrap fq-page">
      <Crumbs current={title} />
      <div className="fq-page-title">
        <div className="fq-kicker">
          <i />
          {t('TÀI KHOẢN', 'MY ACCOUNT')}
        </div>
        <h1>{title}</h1>
      </div>
      <div className="fq-profile-layout">
        <section className="fq-panel">
          <h2>{t('Thông tin cá nhân', 'Personal information')}</h2>
          <form onSubmit={save} className="fq-form">
            <label>
              Email
              <input type="email" readOnly value={user.email} />
            </label>
            <label>
              {t('Họ và tên', 'Full name')}
              <input
                required
                minLength={2}
                maxLength={80}
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              {t('Số điện thoại', 'Phone number')}
              <input
                type="tel"
                maxLength={30}
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </label>
            <label>
              {t('Địa chỉ', 'Address')}
              <textarea
                maxLength={240}
                autoComplete="street-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </label>
            {error != null && <Problem error={error} />}
            <button className="fq-btn" disabled={busy}>
              {t('Lưu thay đổi', 'Save changes')}
            </button>
          </form>
        </section>
        <aside className="fq-panel fq-account-links">
          <b>{user.name}</b>
          <span>{user.email}</span>
          <Link to="/me/orders">
            <Package size={17} />
            {t('Lịch sử đơn hàng', 'Order history')}
            <ArrowRight size={16} />
          </Link>
          {user.role === 'admin' && (
            <Link to="/admin">
              <Settings2 size={17} />
              {t('Quản trị', 'Administration')}
              <ArrowRight size={16} />
            </Link>
          )}
          <button onClick={logout} disabled={busy}>
            <LogOut size={17} />
            {t('Đăng xuất', 'Sign out')}
          </button>
        </aside>
      </div>
    </div>
  )
}
