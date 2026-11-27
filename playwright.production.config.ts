import { defineConfig, devices } from '@playwright/test'

const url = 'http://127.0.0.1:5197'

export default defineConfig({
  testDir: './tests',
  testMatch: [/production-build\.check\.ts/, /phase-two-core-pages\.spec\.ts/, /browser-smoke\.spec\.ts/, /comparison-review\.spec\.ts/],
  grepInvert: /对照页共享查询结果及失败恢复/,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: url,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 5197 --strictPort',
    url,
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
