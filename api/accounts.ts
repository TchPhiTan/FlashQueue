import { randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'
import type { Database } from './database.js'
import type { Role, User, Session } from '../shared/types.js'
import { HttpError, missing } from './errors.js'
import { checkPassword, hashPassword } from './seed.js'

export const userColumns =
  "users.id,users.name,COALESCE(users.email,'') email,users.role,users.phone,users.address,users.createdAt"
export class Accounts {
  private secret: string
  constructor(
    private db: Database,
    private clock: () => number = Date.now,
    secret?: string,
  ) {
    this.secret = secret || db.one<{ value: string }>('SELECT value FROM settings WHERE key=?', 'jwt')!.value
  }
  user(id: string): User {
    return this.db.one<User>(`SELECT ${userColumns} FROM users WHERE id=?`, id) ?? missing('User')
  }
  private session(user: User): Session {
    return {
      user,
      token: jwt.sign({ role: user.role }, this.secret, {
        subject: user.id,
        algorithm: 'HS256',
        expiresIn: '7d',
        issuer: 'flashqueue-local',
      }),
    }
  }
  identify(token: string): User {
    try {
      const payload = jwt.verify(token, this.secret, { algorithms: ['HS256'], issuer: 'flashqueue-local' })
      if (typeof payload === 'object' && typeof payload.sub === 'string') {
        const user = this.user(payload.sub)
        if (user.role === payload.role) return user
      }
    } catch {
      /* A merged or expired guest token also expires access. */
    }
    throw new HttpError(401, 'UNAUTHORIZED', 'Please sign in')
  }
  guest(name = 'Guest'): User {
    const id = randomUUID()
    this.db.run('INSERT INTO users(id,name,role,createdAt) VALUES (?,?,?,?)', id, name, 'guest', this.clock())
    return this.user(id)
  }
  createSession() {
    return this.session(this.guest())
  }
  register(name: string, email: string, password: string, guest?: User): Session {
    const hash = hashPassword(password)
    return this.db.atomic(() => {
      if (this.db.one('SELECT id FROM users WHERE email=?', email))
        throw new HttpError(409, 'EMAIL_IN_USE', 'An account already uses this email')
      const id = guest?.role === 'guest' ? guest.id : randomUUID()
      this.db.run(
        `INSERT INTO users(id,name,email,password,role,createdAt) VALUES (?,?,?,?,'customer',?)
        ON CONFLICT(id) DO UPDATE SET name=excluded.name,email=excluded.email,password=excluded.password,role='customer'`,
        id,
        name,
        email.toLowerCase(),
        hash,
        this.clock(),
      )
      return this.session(this.user(id))
    })
  }
  login(email: string, password: string, guest?: User): Session {
    const row = this.db.one<{ id: string; password: string; role: Role }>(
      'SELECT id,password,role FROM users WHERE email=?',
      email,
    )
    if (!row?.password || !checkPassword(password, row.password))
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password')
    this.db.atomic(() => {
      if (guest?.role === 'guest' && guest.id !== row.id) {
        this.db.run('UPDATE orders SET userId=? WHERE userId=?', row.id, guest.id)
        // Keep original receipt immutable. Rebind usable idempotency keys to their new owner.
        this.db.run('UPDATE OR IGNORE incoming SET userId=? WHERE userId=?', row.id, guest.id)
        this.db.run('DELETE FROM users WHERE id=?', guest.id)
      }
    })
    return this.session(this.user(row.id))
  }
  update(id: string, fields: Partial<Pick<User, 'name' | 'phone' | 'address'>>): User {
    const user = this.user(id)
    this.db.run(
      'UPDATE users SET name=?,phone=?,address=? WHERE id=?',
      fields.name ?? user.name,
      fields.phone ?? user.phone,
      fields.address ?? user.address,
      id,
    )
    return this.user(id)
  }
}
