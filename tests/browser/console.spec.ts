import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import type { Metrics, Order, Page as ResultPage, Sale } from '../../shared/types'

async function login(page: Page) {
  await page.goto('/admin/simulation')
  await page.getByRole('button', { name: 'Quản trị viên', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Chạy mô phỏng' })).toBeVisible()
}
async function read<T>(page: Page, path: string): Promise<T> {
  const token = await page.evaluate(() => localStorage.getItem('flashqueue.token'))
  const result = await page.request.get('/api' + path, { headers: { Authorization: 'Bearer ' + token } })
  expect(result.ok()).toBeTruthy()
  return result.json()
}
async function resetSession(page: Page, stock: number) {
  await page.getByRole('button', { name: 'Đặt lại phiên', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('spinbutton').fill(String(stock))
  const pending = page.waitForResponse((r) => r.url().endsWith('/admin/reset') && r.status() === 201)
  await dialog.getByRole('button', { name: 'Xác nhận đặt lại' }).click()
  const sale: Sale = await (await pending).json()
  await expect(page.getByLabel('Chọn phiên bán')).toHaveValue(sale.id)
  return sale
}
test('simulation runs all four burst sizes, duplicate delivery intent and real inventory reconciliation', async ({
  page,
}) => {
  test.setTimeout(90000)
  await login(page)
  const sale = await resetSession(page, 5)
  const stats = () => read<Metrics>(page, '/admin/metrics?saleId=' + sale.id)
  await page.getByLabel('Sản phẩm thử nghiệm').selectOption('iphone-16')
  await page.getByLabel('Số tác vụ đồng thời').fill('16')
  await page.getByRole('button', { name: 'Áp dụng', exact: true }).click()
  await page.getByRole('button', { name: 'Tạm dừng worker' }).click()
  await page.getByLabel('Gửi thêm yêu cầu trùng key').check()
  let total = 0
  for (const count of [10, 50, 100, 300]) {
    await page.getByRole('button', { name: String(count), exact: true }).click()
    const pending = page.waitForResponse((r) => r.url().endsWith('/admin/simulate') && r.status() === 200)
    await page.getByRole('button', { name: 'Chạy mô phỏng' }).click()
    expect(await (await pending).json()).toMatchObject({
      submitted: count * 2,
      unique: count,
      duplicates: count,
    })
    total += count
  }
  const paused = await stats()
  expect(paused.queueDepth).toBe(total)
  expect(paused.confirmed).toBe(0)
  await page.getByRole('button', { name: 'Chạy worker', exact: true }).click()
  await expect
    .poll(
      async () => {
        const m = await stats()
        return m.confirmed + m.rejected
      },
      { timeout: 30000 },
    )
    .toBe(total)
  const done = await stats()
  expect(done.confirmed).toBe(5)
  expect(done.rejected).toBe(total - 5)
  expect(done.failed).toBe(0)
  expect(done.queueDepth).toBe(0)
  await page.goto('/admin')
  await expect(page.locator('.react-flow__node')).toHaveCount(6)
  mkdirSync('evidence/local-browser', { recursive: true })
  await page.screenshot({
    path: 'evidence/local-browser/dashboard-measured.png',
    fullPage: true,
    animations: 'disabled',
  })
  writeFileSync(
    'evidence/local-browser/burst.json',
    JSON.stringify(
      {
        sale,
        productId: 'iphone-16',
        openingStock: 5,
        bursts: [10, 50, 100, 300],
        duplicates: true,
        paused,
        done,
      },
      null,
      2,
    ) + '\n',
  )
})
test('failed delivery enters DLQ and replay succeeds after worker repair', async ({ page }) => {
  await login(page)
  const sale = await resetSession(page, 24)
  await page.getByLabel('Tỷ lệ giả lập lỗi (%)').fill('100')
  await page.getByRole('button', { name: 'Áp dụng', exact: true }).click()
  await page.getByRole('button', { name: 'Chạy mô phỏng' }).click()
  const failures = () => read<ResultPage<Order>>(page, '/admin/failures?saleId=' + sale.id)
  await expect.poll(async () => (await failures()).total, { timeout: 25000 }).toBe(10)
  await page.getByLabel('Tỷ lệ giả lập lỗi (%)').fill('0')
  await page.getByRole('button', { name: 'Áp dụng', exact: true }).click()
  await page.goto('/admin/dlq')
  await page.locator('.aq-order-id').first().click()
  const id = await page
    .getByRole('dialog')
    .locator('dt')
    .filter({ hasText: 'Mã đơn' })
    .locator('+dd')
    .innerText()
  await page.getByRole('button', { name: 'Thử lại đơn' }).click()
  await expect.poll(async () => (await read<Order>(page, '/orders/' + id)).status).toBe('CONFIRMED')
  expect((await failures()).total).toBe(9)
})
