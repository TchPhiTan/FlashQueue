import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

export class Database {
  readonly connection: DatabaseSync
  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
    this.connection = new DatabaseSync(path)
    this.connection.exec(`
      PRAGMA journal_mode=WAL;
      PRAGMA foreign_keys=ON;
      PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY,value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT COLLATE NOCASE UNIQUE,password TEXT,
        role TEXT NOT NULL,phone TEXT DEFAULT '',address TEXT DEFAULT '',createdAt INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,name TEXT NOT NULL,brand TEXT NOT NULL,category TEXT NOT NULL,
        description TEXT NOT NULL,descriptionEn TEXT NOT NULL,image TEXT NOT NULL,price INTEGER NOT NULL,
        originalPrice INTEGER NOT NULL,active INTEGER NOT NULL,specs TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sales (
        id TEXT PRIMARY KEY,name TEXT NOT NULL,runId TEXT NOT NULL UNIQUE,
        startsAt INTEGER NOT NULL,endsAt INTEGER NOT NULL,createdAt INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS inventory (
        saleId TEXT NOT NULL REFERENCES sales(id), productId TEXT NOT NULL REFERENCES products(id),
        stock INTEGER NOT NULL CHECK(stock>=0), initialStock INTEGER NOT NULL CHECK(initialStock>=0),
        price INTEGER NOT NULL,PRIMARY KEY(saleId,productId)
      );
      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,userId TEXT NOT NULL REFERENCES users(id),saleId TEXT NOT NULL REFERENCES sales(id),
        runId TEXT NOT NULL,productId TEXT NOT NULL REFERENCES products(id),productName TEXT NOT NULL,
        image TEXT NOT NULL,quantity INTEGER NOT NULL CHECK(quantity>0),unitPrice INTEGER NOT NULL,total INTEGER NOT NULL,
        status TEXT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,errorCode TEXT,createdAt INTEGER NOT NULL,
        updatedAt INTEGER NOT NULL,completedAt INTEGER
      );
      CREATE INDEX IF NOT EXISTS orderSale ON orders(saleId,createdAt);
      CREATE INDEX IF NOT EXISTS orderUser ON orders(userId,createdAt);
      CREATE TABLE IF NOT EXISTS incoming (
        path TEXT PRIMARY KEY,userId TEXT NOT NULL,requestKey TEXT NOT NULL,signature TEXT NOT NULL,
        orderId TEXT NOT NULL UNIQUE,body TEXT NOT NULL,UNIQUE(userId,requestKey)
      );
      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,orderId TEXT NOT NULL UNIQUE REFERENCES orders(id),
        state TEXT NOT NULL,availableAt INTEGER NOT NULL,deliveries INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS availableMessages ON messages(state,availableAt);
      CREATE TABLE IF NOT EXISTS logs (
        id INTEGER PRIMARY KEY,time INTEGER NOT NULL,level TEXT NOT NULL,event TEXT NOT NULL,
        saleId TEXT,runId TEXT,orderId TEXT,messageId TEXT,attempt INTEGER,durationMs INTEGER
      );
      CREATE INDEX IF NOT EXISTS saleLogs ON logs(saleId,time);
    `)
  }
  one<T>(sql: string, ...args: SQLInputValue[]): T | undefined {
    return this.connection.prepare(sql).get(...args) as T | undefined
  }
  all<T>(sql: string, ...args: SQLInputValue[]): T[] {
    return this.connection.prepare(sql).all(...args) as T[]
  }
  run(sql: string, ...args: SQLInputValue[]) {
    return this.connection.prepare(sql).run(...args)
  }
  atomic<T>(work: () => T): T {
    this.connection.exec('BEGIN IMMEDIATE')
    try {
      const result = work()
      this.connection.exec('COMMIT')
      return result
    } catch (error) {
      this.connection.exec('ROLLBACK')
      throw error
    }
  }
  close() {
    this.connection.close()
  }
}
