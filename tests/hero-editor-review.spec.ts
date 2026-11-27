import AxeBuilder from '@axe-core/playwright'
import { mkdir, readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

const screenshots = 'artifacts/playwright/hero-editor-review/screenshots'
const title = '从一次发布开始：创建可信的产品叙事'
const project = '品牌内容中心'
const documentId = 'doc-001'

function review(page: Page, status: 'running' | 'failed' | 'ready' | 'cancelled' | 'stale') {
  return page.locator(`.hero-rewrite-review[data-rewrite-status="${status}"]`)
}

async function capture(page: Page, name: string) {
  await mkdir(screenshots, { recursive: true })
  await page.screenshot({ path: `${screenshots}/${name}.png`, animations: 'disabled' })
}

async function resumeDraft(page: Page, width: number, theme: 'light' | 'dark') {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 960 })
  await page.addInitScript((value) => localStorage.setItem('lingxi-theme', value), theme)
  await page.goto('/?kit=heroui&page=projects')
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
  await page.getByRole('button', { name: /品牌内容中心.*查看详情/ }).click()
  const detail = page.getByRole('dialog', { name: project })
  await expect(detail.getByRole('tab', { name: '待续写' })).toHaveAttribute('aria-selected', 'true')
  await detail.getByRole('button', { name: `继续写作：${title}` }).click()
  await expect(page).toHaveURL(new RegExp(`documentId=${documentId}(&|$)`))
  await expect(page.getByRole('textbox', { name: '文章标题' })).toHaveValue(title)
  await expect(page.locator('.ProseMirror p').first()).toBeVisible()
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', width)
}

async function showAssistant(page: Page) {
  const assistant = page.locator('.assistant-panel-heroui')
  if (page.viewportSize()?.width === 390) {
    await page.getByRole('button', { name: '助手', exact: true }).press('Enter')
  }
  await expect(assistant).toBeVisible()
  return assistant
}

async function inspectContext(page: Page, shot: string) {
  const assistant = await showAssistant(page)
  const context = assistant.getByRole('tab', { name: '上下文' })
  await context.click()
  await expect(context).toHaveAttribute('aria-selected', 'true')
  await expect(assistant.getByRole('tabpanel')).toContainText(title)
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', page.viewportSize()?.width)
  await capture(page, shot)
  await context.press('ArrowLeft')
  await expect(assistant.getByRole('tab', { name: '助手' })).toHaveAttribute('aria-selected', 'true')
  if (page.viewportSize()?.width === 390) {
    await expect(assistant).toHaveRole('dialog')
    await expect(assistant.getByRole('button', { name: '关闭助手面板' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(assistant).toBeHidden()
    await expect(page.getByRole('button', { name: '助手', exact: true })).toBeFocused()
  }
}

async function startRewrite(page: Page) {
  await page.locator('.ProseMirror p').first().selectText()
  const assistant = await showAssistant(page)
  await assistant.getByRole('button', { name: '改写选中内容' }).press('Enter')
  return assistant
}

async function checkOriginalTabContrast(page: Page) {
  const original = review(page, 'ready').getByRole('tab', { name: '选中原文' })
  await expect(original).toHaveAttribute('aria-selected', 'false')
  await original.hover()
  await expect(original).toHaveCSS('opacity', '1')
  const result = await new AxeBuilder({ page })
    .include('.hero-rewrite-review')
    .withRules(['color-contrast'])
    .analyze()
  expect(result.violations).toEqual([])
}

test('HeroUI 窄屏续写、失败重试、键盘审阅以及保存刷新', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const editor = page.locator('.ProseMirror')
  const paragraph = editor.locator('p').first()
  const failed = review(page, 'failed')
  const ready = review(page, 'ready')
  const failure = '注入的 AI 记录失败'

  await resumeDraft(page, 390, 'light')
  const original = await paragraph.innerText()
  await capture(page, 'editor-390-light')
  const moreCommands = page.getByRole('button', { name: '更多编辑命令' })
  await moreCommands.press('Enter')
  const commands = page.getByRole('menu', { name: '更多编辑命令' })
  await expect(commands.getByRole('menuitem', { name: '插入表格' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(commands).toBeHidden()
  await expect(moreCommands).toBeFocused()
  await inspectContext(page, 'context-390-light')

  await page.evaluate((message) => {
    window.__LINGXI_TEST_HOOKS__?.delayNext('streamAi', 1000)
    window.__LINGXI_TEST_HOOKS__?.failNext('recordUsage', message)
  }, failure)
  const assistant = await startRewrite(page)
  await expect(review(page, 'running').getByRole('heading', { name: '正在改写' })).toBeVisible()
  await expect(failed).toContainText(failure)
  await expect(failed.getByRole('heading', { name: '改写失败' })).toBeFocused()
  await expect(paragraph).toHaveText(original)
  await capture(page, 'rewrite-failed-390-light')

  await failed.getByRole('button', { name: '重试改写' }).press('Enter')
  await expect(ready.getByRole('heading')).toBeFocused()
  const originalTab = ready.getByRole('tab', { name: '选中原文' })
  const proposedTab = ready.getByRole('tab', { name: '修改建议' })
  await expect(proposedTab).toHaveAttribute('aria-selected', 'true')
  await proposedTab.press('ArrowLeft')
  await expect(originalTab).toBeFocused()
  await expect(originalTab).toHaveAttribute('aria-selected', 'true')
  await expect(ready.getByRole('tabpanel')).toContainText(original)
  await originalTab.press('ArrowRight')
  await expect(proposedTab).toBeFocused()
  await expect(ready.locator('ins')).toBeVisible()
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390)
  await capture(page, 'rewrite-ready-390-light')

  await ready.getByRole('button', { name: '拒绝', exact: true }).press('Enter')
  await expect(assistant).toBeHidden()
  await expect(editor).toBeFocused()
  await expect(paragraph).toHaveText(original)
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe(original)

  await showAssistant(page)
  await assistant.getByRole('button', { name: '改写选中内容' }).press('Enter')
  const replacement = await ready.locator('ins').innerText()
  expect(replacement).not.toBe(original)
  await ready.getByRole('button', { name: '替换原文' }).press('Enter')
  await expect(editor).toBeFocused()
  await expect(paragraph).toHaveText(replacement)
  await expect(page.locator('.save-indicator')).toContainText('已保存')
  await page.reload()
  await expect(page).toHaveURL(new RegExp(`documentId=${documentId}(&|$)`))
  await expect(page.getByRole('textbox', { name: '文章标题' })).toHaveValue(title)
  await expect(paragraph).toHaveText(replacement)
  expect(errors).toEqual([])
})

test('HeroUI 桌面改写取消、原文变化保护和 Markdown 导出', async ({ page }) => {
  const editor = page.locator('.ProseMirror')
  const paragraph = editor.locator('p').first()
  const running = review(page, 'running')
  const cancelled = review(page, 'cancelled')
  const stale = review(page, 'stale')
  const changed = '编辑已经更新了这一段。'

  await resumeDraft(page, 1440, 'light')
  const original = await paragraph.innerText()
  await capture(page, 'editor-1440-light')
  await inspectContext(page, 'context-1440-light')

  await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.delayNext('streamAi', 1200))
  await startRewrite(page)
  await running.getByRole('button', { name: '取消改写' }).press('Enter')
  await expect(cancelled.getByRole('heading', { name: '改写已取消' })).toBeFocused()
  await cancelled.getByRole('button', { name: '返回正文' }).press('Enter')
  await expect(editor).toBeFocused()
  await expect(paragraph).toHaveText(original)

  await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.delayNext('streamAi', 1200))
  await startRewrite(page)
  await expect(running).toBeVisible()
  await paragraph.selectText()
  await page.keyboard.insertText(changed)
  await expect(stale.getByRole('heading', { name: '选区已变化' })).toBeVisible()
  await expect(stale.getByRole('button', { name: '替换原文' })).toHaveCount(0)
  await expect(editor).toBeFocused()
  await expect(paragraph).toHaveText(changed)
  await capture(page, 'rewrite-stale-1440-light')
  await stale.getByRole('button', { name: '返回正文' }).press('Enter')
  await expect(editor).toBeFocused()
  await expect(page.locator('.save-indicator')).toContainText('已保存')
  await startRewrite(page)
  await expect(review(page, 'ready').locator('ins')).toBeVisible()
  await checkOriginalTabContrast(page)
  await capture(page, 'rewrite-ready-1440-light')
  await review(page, 'ready').getByRole('button', { name: '拒绝', exact: true }).press('Enter')

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 Markdown' }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/\.md$/)
  expect(await readFile(await file.path(), 'utf8')).toContain(changed)
})

for (const width of [1440, 390]) {
  test(`HeroUI ${width}px 暗色编辑器、上下文和改写审阅`, async ({ page }) => {
    await resumeDraft(page, width, 'dark')
    await capture(page, `editor-${width}-dark`)
    await inspectContext(page, `context-${width}-dark`)
    await startRewrite(page)
    await expect(review(page, 'ready').locator('ins')).toBeVisible()
    if (width === 1440) await checkOriginalTabContrast(page)
    await expect(page.locator('html')).toHaveJSProperty('scrollWidth', width)
    await capture(page, `rewrite-ready-${width}-dark`)
  })
}
