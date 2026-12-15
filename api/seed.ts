import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import type { Database } from './database.js'

export function hashPassword(value: string) {
  const salt = randomBytes(16).toString('hex')
  return salt + '.' + scryptSync(value, salt, 64).toString('hex')
}
export function checkPassword(value: string, hash: string) {
  const [salt, digest] = hash.split('.')
  return timingSafeEqual(Buffer.from(digest, 'hex'), scryptSync(value, salt, 64))
}

const items = [
  [
    'airpods-max',
    'AirPods Max',
    'Audio',
    10990000,
    13990000,
    24,
    'Tai nghe chụp tai với âm thanh không gian và chế độ chống ồn chủ động.',
    'Over-ear headphones with spatial audio and active noise cancellation.',
    { Chip: 'Apple H1', Audio: 'Spatial Audio', USB: 'USB-C' },
  ],
  [
    'iphone-16',
    'iPhone 16',
    'Phone',
    17990000,
    22990000,
    18,
    'iPhone 16 với chip A18 và camera Fusion 48 MP.',
    'iPhone 16 with the A18 chip and a 48MP Fusion camera.',
    { Chip: 'A18', Display: '6.1″ Super Retina XDR', Camera: '48 MP' },
  ],
  [
    'macbook-air',
    'MacBook Air',
    'Laptop',
    22990000,
    27990000,
    12,
    'Máy tính xách tay mỏng nhẹ với màn hình Liquid Retina và chip Apple Silicon.',
    'A lightweight notebook with a Liquid Retina display and Apple Silicon.',
    { Display: '13.6″ Liquid Retina', Memory: '16 GB', Storage: '256 GB' },
  ],
  [
    'airpods-pro',
    'AirPods Pro',
    'Audio',
    4490000,
    6190000,
    36,
    'Tai nghe không dây kèm hộp sạc, chống ồn chủ động và âm thanh thích ứng.',
    'Wireless earbuds with a charging case, active noise cancellation and adaptive audio.',
    { Audio: 'Adaptive Audio', Chip: 'Apple H2', USB: 'USB-C' },
  ],
  [
    'apple-watch',
    'Apple Watch',
    'Wearable',
    7990000,
    9990000,
    20,
    'Đồng hồ thông minh với màn hình Retina và theo dõi hoạt động hàng ngày.',
    'A smartwatch with a Retina display and daily activity tracking.',
    { Display: 'Retina OLED', Connectivity: 'GPS', Case: 'Aluminium' },
  ],
  [
    'ipad-air',
    'iPad Air',
    'Tablet',
    13990000,
    16990000,
    16,
    'Máy tính bảng với màn hình Liquid Retina 11 inch, hỗ trợ Apple Pencil.',
    'An 11-inch Liquid Retina tablet with Apple Pencil support.',
    { Display: '11″ Liquid Retina', Storage: '128 GB', USB: 'USB-C' },
  ],
] as const

export function seed(db: Database, now: number) {
  if (db.one('SELECT 1 FROM settings WHERE key=?', 'initialized')) return
  db.atomic(() => {
    db.run(
      'INSERT INTO sales VALUES (?,?,?,?,?,?)',
      'launch',
      'Flash Sale',
      randomUUID(),
      now - 3_600_000,
      now + 86_400_000,
      now,
    )
    for (const [
      id,
      name,
      category,
      price,
      originalPrice,
      stock,
      description,
      descriptionEn,
      specs,
    ] of items) {
      db.run(
        'INSERT INTO products VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        id,
        name,
        'Apple',
        category,
        description,
        descriptionEn,
        '/images/' + id + '.webp',
        price,
        originalPrice,
        1,
        JSON.stringify(specs),
      )
      db.run('INSERT INTO inventory VALUES (?,?,?,?,?)', 'launch', id, stock, stock, price)
    }
    for (const [name, email, role] of [
      ['FlashQueue Admin', 'admin@flashqueue.local', 'admin'],
      ['Minh Anh', 'demo@flashqueue.local', 'customer'],
    ]) {
      db.run(
        'INSERT INTO users (id,name,email,password,role,createdAt) VALUES (?,?,?,?,?,?)',
        randomUUID(),
        name,
        email,
        hashPassword('FlashQueue123!'),
        role,
        now,
      )
    }
    for (const [key, value] of [
      ['paused', 'false'],
      ['concurrency', '2'],
      ['failureRate', '0'],
      ['jwt', randomBytes(48).toString('hex')],
      ['initialized', '1'],
    ]) {
      db.run('INSERT INTO settings VALUES (?,?)', key, value)
    }
  })
}
