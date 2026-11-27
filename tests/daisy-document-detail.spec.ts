import { mkdir } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const screenshots = 'artifacts/screenshots/workspace-redesign/daisy/after'
const route = '/?kit=daisy&page=documents'
const firstTitle = '面向决策者的内容摘要结构'
const nextTitle = '从一次发布开始：创建可信的产品叙事'

const openButton = (page: Page, title: string) => page.getByRole('button', { name: `查看文档操作：${title}`, exact: true })
const capture = (page: Page, name: string) => page.screenshot({ path: `${screenshots}/document-detail-${name}.png`, animations: 'disabled' })

test.use({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' })

test.beforeAll(async () => {
  await mkdir(screenshots, { recursive: true })
})

const errors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => {
  const observed: string[] = []
  errors.set(page, observed)
  page.on('pageerror', (error) => observed.push(error.message))
  page.on('console', (entry) => { if (entry.type() === 'error') observed.push(entry.text()) })
  page.on('requestfailed', (request) => observed.push(`${request.method()} ${request.url()}: ${request.failure()?.errorText}`))
  page.on('response', (response) => { if (response.status() >= 400) observed.push(`${response.status()} ${response.url()}`) })
})
test.afterEach(({ page }) => {
  expect(errors.get(page)).toEqual([])
})

test('daisyUI 文档详情分开展示真实正文和元数据，键盘可切换且换稿恢复默认标签', async ({ page }) => {
  await page.goto(route)
  const opener = openButton(page, firstTitle)
  await opener.click()
  const detail = page.getByRole('dialog', { name: firstTitle })
  const tabs = detail.getByRole('tablist', { name: '文档详情' })
  const content = tabs.getByRole('tab', { name: '内容', exact: true })
  const metadata = tabs.getByRole('tab', { name: '元数据', exact: true })
  const contentPanel = detail.getByRole('tabpanel', { name: '内容', exact: true })
  const metadataPanel = detail.getByRole('tabpanel', { name: '元数据', exact: true })

  await expect(content).toHaveAttribute('aria-selected', 'true')
  await expect(contentPanel.getByRole('heading', { name: '正文节选' })).toBeVisible()
  await expect(contentPanel).toContainText('决策摘要先给结论，再说明依据、影响和待决问题')
  await expect(metadataPanel).toHaveCount(0)
  await capture(page, 'content-desktop')

  await content.focus()
  await content.press('End')
  await expect(metadata).toBeFocused()
  await expect(metadata).toHaveAttribute('aria-selected', 'true')
  await expect(content).toHaveAttribute('tabindex', '-1')
  await expect(metadataPanel).toContainText('产品与增长')
  await expect(metadataPanel).toContainText('草稿')
  await expect(metadataPanel).toContainText('v4')
  await expect(metadataPanel).toContainText('编辑方法')
  await expect(metadataPanel).toContainText('内容策略')
  await expect(metadataPanel.getByText('创建时间')).toBeVisible()
  await expect(metadataPanel.getByText('最近更新')).toBeVisible()
  await expect(contentPanel).toHaveCount(0)
  await capture(page, 'metadata-desktop')

  await page.keyboard.press('Tab')
  await expect(metadataPanel).toBeFocused()
  await metadata.focus()
  await metadata.press('Home')
  await expect(content).toBeFocused()
  await content.press('ArrowLeft')
  await expect(metadata).toBeFocused()
  await metadata.press('ArrowRight')
  await expect(content).toBeFocused()
  await metadata.click()
  await page.keyboard.press('Escape')
  await expect(detail).toHaveCount(0)
  await expect(opener).toBeFocused()

  await openButton(page, nextTitle).click()
  const next = page.getByRole('dialog', { name: nextTitle })
  await expect(next.getByRole('tab', { name: '内容', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(next.getByRole('tabpanel', { name: '内容', exact: true })).toContainText('完整的产品叙事不是一句口号')
  await next.getByRole('tab', { name: '元数据', exact: true }).click()
  await expect(next.getByRole('tabpanel', { name: '元数据', exact: true })).toContainText('品牌内容中心')
  await next.getByRole('button', { name: '打开编辑器' }).click()
  await expect(page).toHaveURL(/page=editor&documentId=doc-001/)
  await expect(page.locator('.ProseMirror')).toContainText('完整的产品叙事不是一句口号')
})

test('daisyUI 从任一详情标签可收藏、取消删除和确认删除，结果刷新后保留', async ({ page }) => {
  await page.goto(route)
  await openButton(page, firstTitle).click()
  const detail = page.getByRole('dialog', { name: firstTitle })
  const metadata = detail.getByRole('tab', { name: '元数据', exact: true })
  const content = detail.getByRole('tab', { name: '内容', exact: true })
  await metadata.click()
  const favorite = detail.getByRole('button', { name: /收藏/ })
  await expect(favorite).toHaveAttribute('aria-pressed', 'false')
  await favorite.click()
  await expect(favorite).toHaveAttribute('aria-pressed', 'true')
  await expect(detail.getByRole('status')).toHaveText('已加入收藏。')
  await content.click()
  await expect(detail.getByRole('status')).toHaveText('已加入收藏。')
  await page.reload()
  await openButton(page, firstTitle).click()
  await expect(favorite).toHaveAttribute('aria-pressed', 'true')

  const deleteButton = detail.getByRole('button', { name: '删除文档' })
  page.once('dialog', (confirmation) => confirmation.dismiss())
  await deleteButton.click()
  await expect(detail.getByRole('tabpanel', { name: '内容', exact: true })).toBeVisible()
  await metadata.click()
  page.once('dialog', (confirmation) => confirmation.accept())
  await deleteButton.click()
  await expect(detail).toHaveCount(0)
  await expect(openButton(page, firstTitle)).toHaveCount(0)
  await expect(openButton(page, nextTitle)).toBeVisible()
  await page.reload()
  await expect(openButton(page, nextTitle)).toBeVisible()
  await expect(openButton(page, firstTitle)).toHaveCount(0)
})

test('daisyUI 文档详情在 390px 亮暗主题可用并通过两种标签的 axe 扫描', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(route)
  const detail = page.getByRole('dialog', { name: firstTitle })
  const tabs = detail.getByRole('tablist', { name: '文档详情' })
  const content = tabs.getByRole('tab', { name: '内容', exact: true })
  const metadata = tabs.getByRole('tab', { name: '元数据', exact: true })

  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') await page.getByRole('button', { name: '切换暗色主题' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    await openButton(page, firstTitle).click()
    const suffix = theme === 'dark' ? 'mobile-dark' : 'mobile'
    await capture(page, `content-${suffix}`)
    const contentScan = await new AxeBuilder({ page }).include('.doc-detail-daisy-stack').analyze()
    expect(contentScan.violations).toEqual([])
    await content.focus()
    await content.press('ArrowRight')
    await expect(metadata).toBeFocused()
    await capture(page, `metadata-${suffix}`)
    const metadataScan = await new AxeBuilder({ page }).include('.doc-detail-daisy-stack').analyze()
    expect(metadataScan.violations).toEqual([])
    const bounds = await detail.locator('.daisy-overlay-panel').evaluate((panel) => [panel.scrollWidth, panel.clientWidth])
    expect(bounds[0]).toBeLessThanOrEqual(bounds[1] + 1)
    await expect(detail.getByRole('button', { name: '打开编辑器' })).toBeInViewport()
    await expect(detail.getByRole('button', { name: '删除文档' })).toBeInViewport()
    await page.keyboard.press('Escape')
    await expect(detail).toHaveCount(0)
  }
})
