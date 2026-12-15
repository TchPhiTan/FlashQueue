import { test, expect } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const folder = 'evidence/local-browser'
for (const [width, height] of [
  [360, 800],
  [390, 844],
  [768, 1024],
  [1366, 768],
]) {
  test('store and console fit ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height })
    const faults: string[] = []
    page.on('pageerror', (e) => faults.push(e.message))
    await page.goto('/')
    await expect(page.locator('.fq-product')).toHaveCount(4)
    await page.evaluate(() => document.fonts.ready)
    await expect
      .poll(() => page.locator('.fq-hero-art').evaluate((img) => (img as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    mkdirSync(folder, { recursive: true })
    if (width !== 360)
      await page.screenshot({ path: folder + '/store-' + width + '.png', animations: 'disabled' })
    await page.goto('/admin/simulation')
    await page.getByRole('button', { name: 'Quản trị viên', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Chạy mô phỏng' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    if (width === 1366 || width === 390)
      await page.screenshot({ path: folder + '/simulation-' + width + '.png', animations: 'disabled' })
    await page.goto('/admin/architecture')
    await expect(page.locator('.react-flow__node')).toHaveCount(6)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    expect(faults).toEqual([])
  })
}
