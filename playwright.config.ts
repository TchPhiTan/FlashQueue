import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'

const installedChrome = process.platform === 'darwin' && existsSync('/Applications/Google Chrome.app')
export default defineConfig({
  testDir: './tests/browser',
  testMatch: '**/*.spec.ts',
  timeout: 45000,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4187',
    channel: process.env.PLAYWRIGHT_CHANNEL || (installedChrome ? 'chrome' : undefined),
    viewport: { width: 1366, height: 768 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node --import tsx tests/browser/server.ts',
    url: 'http://127.0.0.1:4187/api/health',
    timeout: 30000,
    reuseExistingServer: false,
  },
})
