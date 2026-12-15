import { test, expect } from '@playwright/test'

test('two independent shoppers, accepted checkout, inventory, registration and refresh', async ({
  page,
  browser,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'AirPods Max.' })).toBeVisible()
  const initial = await page.request.get('/api/products').then((r) => r.json())
  const stock = initial.products.find((p: { id: string }) => p.id === 'airpods-max').stock
  await page.getByRole('link', { name: 'Khám phá ngay' }).click()
  await page.getByRole('button', { name: 'Mua ngay' }).click()
  await page.getByRole('button', { name: 'Xác nhận thanh toán' }).click()
  await expect(page).toHaveURL(/\/orders\/[\da-f-]+$/)
  await expect(page.locator('.fq-status')).toHaveText('Đã xác nhận', { timeout: 12000 })
  const orderUrl = page.url()
  const final = await page.request.get('/api/products').then((r) => r.json())
  expect(final.products.find((p: { id: string }) => p.id === 'airpods-max').stock).toBe(stock - 1)
  const stranger = await browser.newContext()
  try {
    const other = await stranger.newPage()
    await other.goto(orderUrl)
    await expect(other.getByRole('alert')).toBeVisible()
    await expect(other.locator('.fq-code')).toHaveCount(0)
  } finally {
    await stranger.close()
  }
  await page.goto('/register')
  await page.getByLabel('Họ và tên').fill('Khách nghiệm thu')
  await page.getByLabel('Email').fill('browser-' + Date.now() + '@example.local')
  await page.locator('input[autocomplete="new-password"]').fill('TestSession123!')
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click()
  await expect(page).toHaveURL(/\/profile$/)
  await page.goto('/me/orders')
  await page.reload()
  await page.locator('a[href="' + new URL(orderUrl).pathname + '"]').click()
  await expect(page.locator('.fq-status')).toHaveText('Đã xác nhận')
})

test('product search, persistent bag, English and dark theme', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click()
  await page.getByRole('textbox', { name: 'Tìm sản phẩm' }).fill('MacBook')
  await page.getByRole('button', { name: 'Tìm', exact: true }).click()
  await expect(page.locator('.fq-product')).toHaveCount(1)
  await page.getByRole('button', { name: /Thêm vào giỏ.*MacBook/ }).click()
  await page.goto('/register')
  await page.getByLabel('Họ và tên').fill('Khách giỏ hàng')
  await page.getByLabel('Email').fill('bag-' + Date.now() + '@example.local')
  await page.locator('input[autocomplete="new-password"]').fill('Shopper123!')
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click()
  await expect(page).toHaveURL(/\/profile$/)
  await page.goto('/cart')
  await expect(page.locator('.fq-stepper span')).toHaveText('1')
  await page.getByRole('button', { name: 'Switch to English' }).click()
  await page.getByRole('button', { name: 'Toggle theme' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(page.getByRole('heading', { name: 'Shopping bag', exact: true })).toBeVisible()
})

test('lost acknowledgement retains its key across refresh and guest-to-customer cart merge', async ({
  page,
}) => {
  const email = 'recovery-' + Date.now() + '@example.local'
  const password = 'Recovery123!'
  await page.goto('/register')
  await page.getByLabel('Họ và tên').fill('Khách khôi phục')
  await page.getByLabel('Email').fill(email)
  await page.locator('input[autocomplete="new-password"]').fill(password)
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click()
  await expect(page).toHaveURL(/\/profile$/)
  await page.goto('/products/macbook-air')
  await page.getByRole('button', { name: 'Tăng số lượng' }).click()
  await page.getByRole('button', { name: /Thêm vào giỏ.*MacBook/ }).click()
  await page.goto('/profile')
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click()
  await expect(page).not.toHaveURL(/\/profile$/)
  await page.goto('/products/macbook-air')
  await page.getByRole('button', { name: 'Mua ngay' }).click()
  let acceptedId = ''
  await page.route(
    '**/api/orders',
    async (route) => {
      const result = await route.fetch()
      expect(result.status()).toBe(202)
      acceptedId = (await result.json()).id
      await route.abort('connectionreset')
    },
    { times: 1 },
  )
  await page.getByRole('button', { name: 'Xác nhận thanh toán' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Có yêu cầu đang chờ kiểm tra lại.')).toBeVisible()
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.locator('input[autocomplete="current-password"]').fill(password)
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page).toHaveURL(/\/profile$/)
  await page.goto('/checkout')
  await expect(page.locator('.fq-cart-line')).toHaveCount(2)
  await page.getByRole('button', { name: 'Xác nhận thanh toán' }).click()
  await expect(page.locator('.fq-receipts a')).toHaveCount(2)
  const token = await page.evaluate(() => localStorage.getItem('flashqueue.token'))
  const history = await page.request
    .get('/api/me/orders', { headers: { Authorization: 'Bearer ' + token } })
    .then((r) => r.json())
  expect(history.total).toBe(2)
  expect(history.items.find((o: { id: string }) => o.id === acceptedId)?.quantity).toBe(1)
  expect(history.items.map((o: { quantity: number }) => o.quantity).sort()).toEqual([1, 2])
})
