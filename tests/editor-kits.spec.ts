import { mkdir } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

const kits = ['coss', 'align', 'daisy', 'heroui'] as const

async function openSeedDocument(page: import('@playwright/test').Page, kit: string) {
  await page.goto(`/?kit=${kit}`)
  await expect(page.locator(`.dashboard-${kit}`)).toBeVisible()
  await page.getByTestId('dashboard-recent-document').first().click()
  if (kit === 'align') await page.getByTestId('dashboard-open-selected-document').click()
  await expect(page.locator('.ProseMirror')).toBeVisible()
  await expect(page.locator(`.editor-${kit}`)).toBeVisible()
}

test('editor workbenches use kit-owned structure and remain usable on mobile', async ({ page }) => {
  await mkdir('artifacts/screenshots/editor-kits', { recursive: true })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })

  for (const kit of kits) {
    await openSeedDocument(page, kit)
    if (kit === 'coss') {
      await expect(page.getByRole('toolbar', { name: 'Coss 命令栏' }).getByRole('group', { name: '结构与插入' })).toBeVisible()
      await expect(page.locator('.assistant-panel-coss')).toBeVisible()
    }
    if (kit === 'align') {
      await expect(page.locator('.align-review-toolbar')).toBeVisible()
      await expect(page.locator('.assistant-panel-align')).toBeVisible()
    }
    if (kit === 'daisy') {
      await expect(page.locator('.daisy-toolbar-stack')).toBeVisible()
      await expect(page.locator('.assistant-panel-daisy .collapse')).toBeVisible()
    }
    if (kit === 'heroui') {
      await expect(page.locator('.hero-toolbar-card [data-slot="card-header"]')).toBeVisible()
      await expect(page.locator('.assistant-card-heroui [data-slot="card-content"]')).toBeVisible()
    }
    await page.screenshot({ path: `artifacts/screenshots/editor-kits/editor-${kit}.png`, fullPage: true })
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
    await page.screenshot({ path: `artifacts/screenshots/editor-kits/editor-${kit}-mobile.png`, fullPage: true })
    await page.setViewportSize({ width: 1440, height: 960 })
  }

  expect(errors).toEqual([])
})
