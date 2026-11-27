import { mkdir } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

const kits = ['coss', 'align', 'daisy', 'heroui'] as const
const screenshots = 'artifacts/screenshots/phase-two'

async function openNav(page: import('@playwright/test').Page, label: string) {
  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: label, exact: true }).click()
}

test('阶段二四个核心页面使用方案专属结构并保持业务闭环', async ({ page }) => {
  await mkdir(screenshots, { recursive: true })
  const errors: string[] = []
  const failedRequests: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('requestfailed', (request) => failedRequests.push(`${request.method()} ${request.url()}`))
  page.on('response', (response) => { if (response.status() >= 400) failedRequests.push(`${response.status()} ${response.url()}`) })

  for (const kit of kits) {
    await page.setViewportSize({ width: 1440, height: 960 })
    await page.goto(`/?kit=${kit}`)
    await expect(page.locator(`.dashboard-${kit}`)).toBeVisible()
    if (kit === 'coss') await expect(page.locator('.coss-dashboard-table')).toBeVisible()
    if (kit === 'align') await expect(page.locator('.align-review-queue')).toBeVisible()
    if (kit === 'daisy') await expect(page.locator('.daisy-dashboard-stats')).toBeVisible()
    if (kit === 'heroui') {
      const featured = page.locator('.hero-featured-draft')
      await expect(featured.getByRole('button', { name: '打开编辑器' })).toBeVisible()
    }
    await page.screenshot({ path: `${screenshots}/dashboard-${kit}.png`, fullPage: true, animations: 'disabled' })

    await openNav(page, '我的项目')
    await expect(page.locator(`.projects-page-${kit}`)).toBeVisible()
    await expect(page.locator(`.project-search-${kit}[data-control-api]`)).toBeVisible()
    if (kit === 'coss') await expect(page.getByRole('table', { name: 'Coss UI 项目登记表' })).toBeVisible()
    if (kit === 'align') await expect(page.getByRole('list', { name: 'Align UI 项目审阅清单' })).toBeVisible()
    if (kit === 'daisy') await expect(page.getByRole('list', { name: 'daisyUI 项目列表' })).toBeVisible()
    if (kit === 'heroui') await expect(page.locator('.project-hero-card').first()).toBeVisible()
    await page.getByRole('textbox', { name: '搜索项目' }).fill('品牌')
    await expect(kit === 'align' ? page.getByTestId('projects-align').getByRole('status') : page.getByText('显示 1 / 3 个项目')).toContainText(kit === 'align' ? '1 个项目' : '显示 1 / 3 个项目')
    await page.screenshot({ path: `${screenshots}/projects-${kit}.png`, fullPage: true, animations: 'disabled' })
    if (kit === 'align') {
      await page.locator('[data-project-id="project-editorial"]').click()
      await expect(page.getByRole('complementary', { name: '项目检查器' })).toContainText('品牌内容中心')
    } else {
      await page.getByRole('button', { name: /品牌内容中心.*查看详情/ }).first().click()
      await expect(page.getByRole('dialog', { name: '品牌内容中心' })).toBeVisible()
    }
    await page.screenshot({ path: `${screenshots}/project-detail-${kit}.png`, animations: 'disabled' })
    if (kit !== 'align') await page.getByRole('button', { name: '关闭详情' }).click()

    await openNav(page, '文档')
    await expect(page.getByTestId(`documents-${kit}`)).toBeVisible()
    await expect(page.locator('[data-filter-api]')).toBeVisible()
    if (kit === 'coss') await expect(page.locator('[data-filter-api="coss-native"]')).toBeVisible()
    if (kit === 'align') await expect(page.locator('[data-filter-api="align-review-controls"]')).toBeVisible()
    if (kit === 'daisy') await expect(page.locator('[data-filter-api="daisy-semantics"]')).toBeVisible()
    if (kit === 'heroui') await expect(page.locator('[data-filter-api="heroui-composite"]')).toBeVisible()
    await page.getByRole('textbox', { name: '搜索文章' }).fill('面向决策者')
    if (kit === 'align') {
      const queue = page.getByTestId('documents-align')
      await expect(queue.locator('.doc-align-list-head')).toContainText('1 篇')
      await expect(queue.locator('.doc-align-select')).toHaveCount(1)
    } else if (kit === 'coss') {
      await expect(page.locator('.doc-pagination-coss')).toContainText('共 1 条')
      await expect(page.locator('[data-record-id]')).toHaveCount(1)
    } else {
      await expect(page.getByText('1 篇', { exact: true })).toBeVisible()
    }
    await page.screenshot({ path: `${screenshots}/documents-${kit}.png`, fullPage: true, animations: 'disabled' })
    await page.getByRole('textbox', { name: '搜索文章' }).clear()

    await page.goto(`/?kit=${kit}`)
    await page.getByTestId('dashboard-recent-document').first().click()
    if (kit === 'align') await page.getByTestId('dashboard-open-selected-document').click()
    await expect(page.locator(`.editor-${kit}`)).toBeVisible()
    await expect(page.locator(`[data-action-api]`)).toBeVisible()
    if (kit === 'coss') await expect(page.locator('[data-action-api="coss-command-list"]')).toBeVisible()
    if (kit === 'align') await expect(page.locator('[data-action-api="align-review-actions"]')).toBeVisible()
    if (kit === 'daisy') await expect(page.locator('[data-action-api="daisy-action-menu"]')).toBeVisible()
    if (kit === 'heroui') await expect(page.locator('[data-action-api="heroui-card-actions"]')).toBeVisible()
    await page.screenshot({ path: `${screenshots}/editor-${kit}.png`, fullPage: true, animations: 'disabled' })
    const paragraph = page.locator('.ProseMirror p').first()
    await paragraph.selectText()
    await page.getByRole('button', { name: '改写选中内容' }).click()
    await expect(page.locator(`[data-rewrite-view="${kit}"]`)).toBeVisible()
    await page.screenshot({ path: `${screenshots}/ai-diff-${kit}.png`, fullPage: true, animations: 'disabled' })
    await page.getByRole('button', { name: '拒绝' }).click()

    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
    await page.screenshot({ path: `${screenshots}/mobile-${kit}.png`, fullPage: true, animations: 'disabled' })

    await page.goto(`/?kit=${kit}&demoState=empty`)
    await expect(page.locator('.page-state[data-page-state="empty"]')).toBeVisible()
    await page.screenshot({ path: `${screenshots}/empty-${kit}.png`, fullPage: true, animations: 'disabled' })
    await page.goto(`/?kit=${kit}&demoState=error`)
    await expect(page.locator('.page-state[data-page-state="error"]')).toBeVisible()
    await page.screenshot({ path: `${screenshots}/error-${kit}.png`, fullPage: true, animations: 'disabled' })
  }

  expect(errors).toEqual([])
  expect(failedRequests).toEqual([])
})
