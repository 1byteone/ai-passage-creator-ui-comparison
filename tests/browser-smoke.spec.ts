import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

const kits = ['coss', 'align', 'daisy', 'heroui'] as const
let scratchDir: string | null = null

test.afterEach(async () => {
  if (scratchDir) await rm(scratchDir, { recursive: true, force: true })
  scratchDir = null
})

test('跨浏览器核心工作区搜索、筛选、详情、AI Diff、持久化和下载', async ({ page }) => {
  scratchDir = await mkdtemp(join(tmpdir(), 'lingxi-phase-four-'))
  const pageErrors: string[] = []
  const consoleErrors: string[] = []
  const failedRequests: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()) })
  page.on('requestfailed', (request) => failedRequests.push(`${request.method()} ${request.url()}`))
  page.on('response', (response) => { if (response.status() >= 400) failedRequests.push(`${response.status()} ${response.url()}`) })

  for (const kit of kits) {
    await page.setViewportSize({ width: 1440, height: 960 })
    await page.goto(`/?kit=${kit}`)
    await expect(page.locator(`.dashboard-${kit}`)).toBeVisible()

    await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '我的项目', exact: true }).click()
    await page.getByRole('textbox', { name: '搜索项目' }).fill('品牌')
    if (kit === 'align') {
      await expect(page.getByTestId('projects-align').getByRole('status')).toHaveText('1 个项目')
      await page.locator('[data-project-id="project-editorial"]').click()
      await expect(page.getByRole('complementary', { name: '项目检查器' })).toContainText('品牌内容中心')
    } else {
      await expect(page.getByText('显示 1 / 3 个项目')).toBeVisible()
      await page.getByRole('button', { name: /品牌内容中心.*查看详情/ }).first().click()
      await expect(page.getByRole('dialog', { name: '品牌内容中心' })).toBeVisible()
      await page.keyboard.press('Escape')
    }

    await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '文档', exact: true }).click()
    await expect(page.getByRole('button', { name: '下一页' })).toBeEnabled()
    await page.getByRole('button', { name: '下一页' }).click()
    await expect(page.getByText(/第 2 页/)).toBeVisible()
    await page.getByRole('button', { name: '上一页' }).click()
    await page.getByRole('textbox', { name: '搜索文章' }).fill('可信的产品叙事')
    if (kit === 'heroui') {
      await page.getByRole('button', { name: '全部状态' }).click()
      await page.getByRole('option', { name: '已发布' }).click()
      await expect(page.getByText('没有符合条件的文章')).toBeVisible()
      await page.getByRole('button', { name: '已发布' }).click()
      await page.getByRole('option', { name: '全部状态' }).click()
    } else if (kit === 'daisy') {
      const statuses = page.getByRole('group', { name: '按文档状态筛选' })
      const published = statuses.getByRole('button', { name: /^已发布/ })
      await published.click()
      await expect(published).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByText('没有符合条件的文章')).toBeVisible()
      await statuses.getByRole('button', { name: /^全部/ }).click()
    } else {
      const statuses = page.getByRole('combobox', { name: '状态筛选' })
      await statuses.selectOption('published')
      await expect(page.getByText('没有符合条件的文章')).toBeVisible()
      await statuses.selectOption('all')
    }
    await page.getByRole('textbox', { name: '搜索文章' }).clear()
    await page.getByRole('button', { name: '下一页' }).click()
    await expect(page.getByText(/第 2 页/)).toBeVisible()

    await page.goto(`/?kit=${kit}&page=editor&documentId=doc-001`)
    const editor = page.locator('.ProseMirror')
    await expect(editor).toBeVisible()
    const title = page.getByRole('textbox', { name: '文章标题' })
    const revisedTitle = `从一次发布开始：创建可信的产品叙事（${kit} 浏览器验证）`
    await title.fill(revisedTitle)
    await title.press('Enter')
    await expect(title).not.toBeFocused()
    if (kit === 'align' || kit === 'coss') {
      await expect(title).toHaveValue(revisedTitle)
      await expect.poll(() => page.locator('.app-topbar').innerText()).toContain(revisedTitle)
    } else await expect(page.locator('.outline-title')).toHaveText(revisedTitle)
    const beforeRewrite = await editor.innerText()
    const paragraph = editor.locator('p').first()
    const original = (await paragraph.innerText()).trim()
    await paragraph.selectText()
    await page.getByRole('button', { name: '改写选中内容' }).click()
    const diff = page.locator(`[data-rewrite-view="${kit}"]`)
    await expect(diff).toBeVisible({ timeout: 10_000 })
    await expect(diff.locator('ins')).toBeVisible()
    await page.getByRole('button', { name: '拒绝' }).click()
    await expect(paragraph).toHaveText(original)

    await paragraph.selectText()
    await page.getByRole('button', { name: '改写选中内容' }).click()
    await expect(diff).toBeVisible()
    await page.getByRole('button', { name: '替换原文' }).click()
    await expect(page.locator('.save-indicator')).toContainText('已保存', { timeout: 15_000 })
    const rewrittenParagraph = (await paragraph.innerText()).trim()
    expect(rewrittenParagraph).not.toBe(original)
    const savedContent = await editor.innerText()
    expect(savedContent).not.toBe(beforeRewrite)
    const savedText = savedContent.replace(/\s+/g, '')
    await page.reload()
    await expect(editor).toBeVisible()
    await expect(title).toHaveValue(revisedTitle)
    await expect.poll(async () => (await editor.innerText()).replace(/\s+/g, '')).toBe(savedText)

    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: '导出 Markdown', exact: true }).click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toMatch(/\.md$/)
    expect(download.suggestedFilename()).toContain(`${kit}-浏览器验证`)
    const output = join(scratchDir, `${kit}-${download.suggestedFilename()}`)
    await download.saveAs(output)
    expect(await readFile(output, 'utf8')).toContain(rewrittenParagraph)
  }

  expect(pageErrors).toEqual([])
  expect(failedRequests).toEqual([])
  expect(consoleErrors).toEqual([])
})
