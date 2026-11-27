import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  reporter: 'list',
  outputDir: './artifacts/playwright/coss-materials-workflow/canvas-overlap-output',
  use: {
    baseURL: 'http://127.0.0.1:5193',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{
    name: 'chromium',
    testMatch: /coss-canvas-conversion\.spec\.ts/,
    use: { ...devices['Desktop Chrome'] },
  }],
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 5193 --strictPort',
    url: 'http://127.0.0.1:5193',
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
