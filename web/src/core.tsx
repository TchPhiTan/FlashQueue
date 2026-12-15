import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
  type Dispatch,
  type SetStateAction,
} from 'react'
import { QueryClient } from '@tanstack/react-query'
import { Check, RotateCw } from 'lucide-react'
import { cartKey, mergeCart, readCart, type CartLine } from './cart'
import type { User, Session } from '../../shared/types'
import { Button } from './components/ui/button'

export type { User }
export type { CartLine } from './cart'
type Lang = 'vi' | 'en'
const tokenKey = 'flashqueue.token'
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 1500, refetchOnWindowFocus: true },
    mutations: { retry: false },
  },
})

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message)
  }
}
export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  const token = localStorage.getItem(tokenKey)
  if (token) headers.set('Authorization', 'Bearer ' + token)
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const response = await fetch('/api' + path, { ...options, headers })
  const value = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new ApiError(response.status, value.code ?? 'HTTP_ERROR', value.error || 'HTTP ' + response.status)
  }
  return value as T
}
interface AppState {
  lang: Lang
  t: (vi: string, en: string) => string
  setLang: (lang: Lang) => void
  theme: string
  toggleTheme: () => void
  user: User | null
  setUser: (user: User) => void
  signIn: (email: string, password: string) => Promise<User>
  signUp: (name: string, email: string, password: string) => Promise<User>
  signOut: () => Promise<void>
  cart: CartLine[]
  setCart: Dispatch<SetStateAction<CartLine[]>>
  addToCart: (line: CartLine) => void
  notify: (text: string) => void
}
const AppContext = createContext<AppState | null>(null)
export function useApp() {
  const state = useContext(AppContext)
  if (!state) throw new Error('AppProvider required')
  return state
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(localStorage.getItem('flashqueue.lang') === 'en' ? 'en' : 'vi')
  const [theme, setTheme] = useState(localStorage.getItem('flashqueue.theme') === 'dark' ? 'dark' : 'light')
  const [user, setUser] = useState<User | null>(null)
  const [cart, changeCart] = useState<CartLine[]>([])
  const [attempt, setAttempt] = useState(0)
  const [startupError, setStartupError] = useState(false)
  const [toast, setToast] = useState<{ text: string } | null>(null)
  const t = useCallback((vi: string, en: string) => (lang === 'vi' ? vi : en), [lang])
  const notify = useCallback((text: string) => setToast({ text }), [])

  useEffect(() => {
    localStorage.setItem('flashqueue.lang', lang)
    document.documentElement.lang = lang
  }, [lang])
  useEffect(() => {
    localStorage.setItem('flashqueue.theme', theme)
    document.documentElement.dataset.theme = theme
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 3200)
    return () => clearTimeout(timer)
  }, [toast])
  useEffect(() => {
    let live = true
    async function init() {
      let current: User | undefined
      if (localStorage.getItem(tokenKey)) {
        try {
          current = await api<User>('/me')
        } catch (error) {
          if (!(error instanceof ApiError && error.status === 401)) throw error
        }
      }
      if (!current) {
        const session = await api<Session>('/sessions', { method: 'POST', body: '{}' })
        if (!live) return
        localStorage.setItem(tokenKey, session.token)
        current = session.user
      }
      if (live) {
        changeCart(readCart(current.id))
        setUser(current)
      }
    }
    setStartupError(false)
    void init().catch(() => {
      if (live) setStartupError(true)
    })
    return () => {
      live = false
    }
  }, [attempt])
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === tokenKey) {
        queryClient.clear()
        setUser(null)
        setAttempt((n) => n + 1)
      } else if (user && event.key === cartKey(user.id)) changeCart(readCart(user.id))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [user])
  function setCart(value: SetStateAction<CartLine[]>) {
    if (!user) return
    const lines = typeof value === 'function' ? value(readCart(user.id)) : value
    localStorage.setItem(cartKey(user.id), JSON.stringify(lines))
    changeCart(lines)
  }
  async function authenticate(path: string, payload: object, transfer: boolean) {
    const session = await api<Session>(path, { method: 'POST', body: JSON.stringify(payload) })
    const saved = readCart(session.user.id)
    const mergeGuest = transfer && user?.role === 'guest' && user.id !== session.user.id
    const next = mergeGuest ? mergeCart(saved, readCart(user.id)) : saved
    if (mergeGuest) localStorage.removeItem(cartKey(user.id))
    localStorage.setItem(cartKey(session.user.id), JSON.stringify(next))
    localStorage.setItem(tokenKey, session.token)
    queryClient.clear()
    setUser(session.user)
    changeCart(next)
    return session.user
  }
  const value: AppState = {
    lang,
    t,
    setLang,
    user,
    setUser,
    theme,
    toggleTheme: () => setTheme((old) => (old === 'dark' ? 'light' : 'dark')),
    cart,
    setCart,
    addToCart: (line) => setCart((previous) => mergeCart(previous, [line])),
    notify,
    signIn: (email, password) => authenticate('/auth/login', { email, password }, true),
    signUp: (name, email, password) => authenticate('/auth/register', { name, email, password }, true),
    signOut: async () => {
      await authenticate('/sessions', {}, false)
    },
  }
  return (
    <AppContext.Provider value={value}>
      {user ? (
        children
      ) : (
        <div className="fq-boot">
          <strong>FlashQueue</strong>
          <p>
            {startupError
              ? t('Chưa kết nối được API local.', 'Could not connect to the local API.')
              : t('Đang mở cửa hàng…', 'Opening the store…')}
          </p>
          {startupError && (
            <Button onClick={() => setAttempt((n) => n + 1)}>
              <RotateCw size={16} />
              {t('Thử lại', 'Retry')}
            </Button>
          )}
        </div>
      )}
      {toast && (
        <div className="fq-toast" role="status">
          <Check size={17} />
          {toast.text}
        </div>
      )}
    </AppContext.Provider>
  )
}
