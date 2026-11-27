import { mkdir, readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

const screenshots = 'artifacts/screenshots/phase-three'
const kits = ['coss', 'align', 'daisy', 'heroui'] as const

async function openNav(page: import('@playwright/test').Page, label: string) {
  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: label, exact: true }).click()
}

test('四套浮层支持键盘关闭、焦点约束和返回', async ({ page }) => {
  await mkdir(screenshots, { recursive: true })
  for (const kit of kits) {
    await page.setViewportSize({ width: 1440, height: 960 })
    await page.goto(`/?kit=${kit}`)
    await expect(page.locator(`.dashboard-${kit}`)).toBeVisible()
    await openNav(page, '我的项目')
    const trigger = page.getByRole('button', { name: '新建项目', exact: true })
    await trigger.focus()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog', { name: '创建项目' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByLabel('项目名称')).toBeFocused()
    await dialog.getByRole('button', { name: '创建项目' }).click()
    await expect(dialog.getByLabel('项目名称')).toHaveAttribute('aria-invalid', 'true')
    const nameErrorId = await dialog.getByLabel('项目名称').getAttribute('aria-describedby')
    expect(nameErrorId).toBeTruthy()
    await expect(dialog.locator(`#${nameErrorId}`)).toContainText('请填写项目名称')
    await page.screenshot({ path: `${screenshots}/project-dialog-keyboard-${kit}.png`, animations: 'disabled' })
    await page.keyboard.press('Shift+Tab')
    await expect(dialog).toContainText('创建项目')
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBeTruthy()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()

    if (kit === 'align') await page.setViewportSize({ width: 390, height: 844 })
    const detailTrigger = kit === 'align' ? page.locator('[data-project-id="project-editorial"]') : page.getByRole('button', { name: /品牌内容中心.*查看详情/ }).first()
    await detailTrigger.focus()
    await page.keyboard.press('Enter')
    const detail = page.getByRole('dialog', { name: '品牌内容中心' })
    await expect(detail).toBeVisible()
    expect(await detail.evaluate((element) => element.contains(document.activeElement))).toBeTruthy()
    await page.keyboard.press('Escape')
    await expect(detail).toBeHidden()
    await expect(detailTrigger).toBeFocused()
  }
})

test('真实查询故障显示错误，重试后恢复最新查询结果', async ({ page }) => {
  const pageErrors: string[] = []
  const consoleErrors: string[] = []
  const failedRequests: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()) })
  page.on('requestfailed', (request) => failedRequests.push(request.url()))
  page.on('response', (response) => { if (response.status() >= 400) failedRequests.push(`${response.status()} ${response.url()}`) })

  for (const kit of kits) {
    await page.goto(`/?kit=${kit}&view=documents`)
    await expect(page.getByTestId(`documents-${kit}`)).toBeVisible()
    await expect(page.getByRole('status').filter({ hasText: '正在读取文档' })).toBeHidden()
    await expect(page.locator('.doc-workspace')).toHaveAttribute('aria-busy', 'false')
    await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.failNext('queryDocuments', '注入的文档查询错误'))
    await page.getByRole('textbox', { name: '搜索文章' }).fill('面向决策者')
    const error = page.getByRole('alert').filter({ hasText: '文档暂时无法载入' })
    await expect(error).toContainText('注入的文档查询错误')
    await expect(page.getByRole('button', { name: /打开 .*详情/ })).toHaveCount(0)
    if (kit === 'align') {
      await expect(page.locator('.doc-pagination')).toHaveCount(0)
      await expect(page.getByRole('complementary', { name: '内容检查器' })).toContainText('未选中稿件')
    } else if (kit === 'coss') {
      await expect(page.locator('.doc-pagination')).toHaveCount(0)
    } else {
      await expect(page.locator('.doc-pagination')).toContainText('共 0 条')
    }
    await page.screenshot({ path: `${screenshots}/documents-query-failed-${kit}.png`, fullPage: true, animations: 'disabled' })
    await error.getByRole('button', { name: '重试' }).click()
    await expect(page.getByRole('button', { name: /打开 .*详情/ }).first()).toBeVisible()
    await expect(page.locator('.doc-workspace')).toHaveAttribute('aria-busy', 'false')
    await page.screenshot({ path: `${screenshots}/documents-query-recovered-${kit}.png`, fullPage: true, animations: 'disabled' })
  }
  expect(pageErrors).toEqual([])
  expect(consoleErrors).toEqual([])
  expect(failedRequests).toEqual([])
})

test('文档查询乱序完成时只呈现最后一次搜索结果', async ({ page }) => {
  await page.goto('/?kit=coss&view=documents')
  await expect(page.getByTestId('documents-coss')).toBeVisible()
  await expect(page.locator('.doc-workspace')).toHaveAttribute('aria-busy', 'false')
  const search = page.getByRole('textbox', { name: '搜索文章' })
  await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.delayNext('queryDocuments', 500))
  await search.fill('用户反馈')
  await search.fill('品牌语气')
  await expect(page.getByRole('button', { name: /打开 品牌语气指南：把形容词变成编辑动作.*详情/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /打开 .*详情/ })).toHaveCount(1)
  await expect(page.locator('.doc-pagination')).toContainText('共 1 条')
  await page.screenshot({ path: `${screenshots}/documents-latest-query-wins.png`, fullPage: true, animations: 'disabled' })
})

test('四套项目表单在失败后保留输入、显示运行状态并防止重复创建', async ({ page }) => {
  await mkdir(screenshots, { recursive: true })
  for (const kit of kits) {
    const name = `阶段三防重复项目-${kit}`
    await page.goto(`/?kit=${kit}`)
    await openNav(page, '我的项目')
    await page.getByRole('button', { name: '新建项目', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: '创建项目' })
    await dialog.getByLabel('项目名称').fill(name)
    await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.failNext('createProject', '注入的项目创建错误'))
    await dialog.getByRole('button', { name: '创建项目' }).click()
    await expect(dialog.getByRole('alert')).toContainText('注入的项目创建错误')
    await expect(dialog.getByLabel('项目名称')).toHaveValue(name)
    await page.screenshot({ path: `${screenshots}/project-create-failed-${kit}.png`, animations: 'disabled' })

    await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.delayNext('createProject', 450))
    await dialog.getByRole('button', { name: '创建项目' }).click()
    const pending = dialog.getByRole('button', { name: '保存中…' })
    await expect(pending).toBeDisabled()
    if (kit === 'align') await expect(page.getByRole('complementary', { name: '项目检查器' }).getByRole('heading', { name, exact: true })).toBeVisible()
    else await expect(page.getByRole('dialog', { name })).toBeVisible()
    await page.reload()
    await expect(page.locator(`.projects-page-${kit}`)).toBeVisible()
    const created = kit === 'align' ? page.locator('.align-project-select').filter({ hasText: name }) : page.getByRole('button', { name: new RegExp(`${name}.*查看详情`) })
    await expect(created).toHaveCount(1)
  }
})

test('四套文档详情中的收藏失败可重试并在刷新后保持结果', async ({ page }) => {
  for (const kit of kits) {
    await page.goto(`/?kit=${kit}&view=documents`)
    await expect(page.getByTestId(`documents-${kit}`)).toBeVisible()
    await expect(page.locator('.doc-workspace')).toHaveAttribute('aria-busy', 'false')
    const title = '从一次发布开始：创建可信的产品叙事'
    await page.getByRole('button', { name: new RegExp(`打开 ${title}.*详情`) }).click()
    const detail = page.getByRole('dialog', { name: title })
    const favorite = detail.getByRole('button', { name: /^(已收藏|收藏文档)$/ })
    const initialFavorite = await favorite.getAttribute('aria-pressed')
    await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.failNext('updateDocument', '注入的收藏更新错误'))
    await favorite.click()
    await expect(detail.locator('[data-action-status="failed"]')).toContainText('注入的收藏更新错误')
    await expect(detail.getByRole('button', { name: /^(已收藏|收藏文档)$/ })).toHaveAttribute('aria-pressed', initialFavorite ?? 'false')
    await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.delayNext('updateDocument', 350))
    await detail.getByRole('button', { name: /^(已收藏|收藏文档)$/ }).click()
    await expect(detail.locator('[data-action-status="pending"]')).toBeVisible()
    await expect(detail.getByRole('button', { name: '正在更新…' })).toBeDisabled()
    const expectedMessage = initialFavorite === 'true' ? '已取消收藏' : '已加入收藏'
    await expect(detail.locator('[data-action-status="completed"]')).toContainText(expectedMessage)
    const expectedFavorite = initialFavorite === 'true' ? 'false' : 'true'
    await expect(detail.getByRole('button', { name: /^(已收藏|收藏文档)$/ })).toHaveAttribute('aria-pressed', expectedFavorite)
    await page.screenshot({ path: `${screenshots}/document-favorite-updated-${kit}.png`, animations: 'disabled' })

    await page.reload()
    await expect(page.getByTestId(`documents-${kit}`)).toBeVisible()
    await page.getByRole('button', { name: new RegExp(`打开 ${title}.*详情`) }).click()
    await expect(page.getByRole('dialog', { name: title }).getByRole('button', { name: /^(已收藏|收藏文档)$/ })).toHaveAttribute('aria-pressed', expectedFavorite)
  }
})

test('四套文档详情删除在失败后可重试并在刷新后移除实体', async ({ page }) => {
  for (const kit of kits) {
    const title = `阶段三删除恢复-${kit}`
    await page.goto(`/?kit=${kit}`)
    await openNav(page, '文档')
    await page.getByRole('banner').getByRole('button', { name: '新建文章', exact: true }).click()
    const createDialog = page.getByRole('dialog', { name: '新建文章' })
    await createDialog.getByLabel('文章标题').fill(title)
    await createDialog.getByRole('button', { name: '创建并编辑' }).click()
    await expect(page.locator(`.editor-${kit}`)).toBeVisible()
    await openNav(page, '文档')
    await expect(page.getByTestId(`documents-${kit}`)).toBeVisible()
    await expect(page.locator('.doc-workspace')).toHaveAttribute('aria-busy', 'false')
    await page.getByRole('textbox', { name: '搜索文章' }).fill(title)
    await page.getByRole('button', { name: new RegExp(`打开 ${title}.*详情`) }).click()
    const detail = page.getByRole('dialog', { name: title })
    await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.failNext('deleteDocument', '注入的文档删除错误'))
    page.once('dialog', (dialog) => dialog.accept())
    await detail.getByRole('button', { name: '删除文档' }).click()
    await expect(detail.locator('[data-action-status="failed"]')).toContainText('注入的文档删除错误')
    await page.screenshot({ path: `${screenshots}/document-delete-failed-${kit}.png`, animations: 'disabled' })

    await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.delayNext('deleteDocument', 350))
    page.once('dialog', (dialog) => dialog.accept())
    await detail.getByRole('button', { name: '删除文档' }).click()
    await expect(detail.locator('[data-action-status="pending"]')).toBeVisible()
    await expect(detail.getByRole('button', { name: '正在处理…' })).toBeDisabled()
    await expect(detail).toBeHidden()
    await expect(page.getByText('没有符合条件的文章')).toBeVisible()
    await page.screenshot({ path: `${screenshots}/document-delete-completed-${kit}.png`, fullPage: true, animations: 'disabled' })
    await page.reload()
    await openNav(page, '文档')
    await page.getByRole('textbox', { name: '搜索文章' }).fill(title)
    await expect(page.getByText('没有符合条件的文章')).toBeVisible()
  }
})

test('版本恢复失败可重试，Markdown 导出失败反馈仍确认文件已生成', async ({ page }) => {
  await mkdir('artifacts/downloads/phase-three', { recursive: true })
  await page.goto('/?kit=coss')
  await page.getByTestId('dashboard-recent-document').first().click()
  await page.getByRole('button', { name: '版本历史' }).click()
  await page.getByLabel('选择文档').selectOption({ label: '从一次发布开始：创建可信的产品叙事' })
  const restore = page.getByRole('button', { name: '恢复此版本' })
  await expect(restore).toBeVisible()
  await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.failNext('restoreVersion', '注入的版本恢复错误'))
  page.once('dialog', (dialog) => dialog.accept())
  await restore.click()
  await expect(page.locator('[data-action-status="failed"]')).toContainText('注入的版本恢复错误')
  await page.screenshot({ path: `${screenshots}/version-restore-failed.png`, animations: 'disabled' })
  await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.delayNext('restoreVersion', 400))
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: '恢复此版本' }).click()
  const restoring = page.getByRole('button', { name: '正在恢复…' })
  await expect(restoring).toBeDisabled()
  await expect(page.locator('[data-action-status="completed"]')).toContainText('已恢复版本')

  await page.goto('/?kit=coss')
  await page.getByTestId('dashboard-recent-document').first().click()
  await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.failNext('recordUsage', '注入的导出记录错误'))
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 Markdown' }).click()
  const download = await downloadPromise
  const outputPath = `artifacts/downloads/phase-three/${download.suggestedFilename()}`
  await download.saveAs(outputPath)
  expect(download.suggestedFilename()).toMatch(/\.md$/)
  expect(await readFile(outputPath, 'utf8')).toContain('可信的产品叙事')
  await expect(page.locator('[data-export-state="completed"]')).toContainText('导出记录未能保存')
  await expect(page.getByRole('alert')).toContainText('注入的导出记录错误')
  await page.screenshot({ path: `${screenshots}/editor-export-record-failed.png`, animations: 'disabled' })
})

test('自动保存失败可见、可重试且刷新后恢复持久化内容', async ({ page }) => {
  const pageErrors: string[] = []
  const consoleErrors: string[] = []
  const failedRequests: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()) })
  page.on('requestfailed', (request) => failedRequests.push(request.url()))
  page.on('response', (response) => { if (response.status() >= 400) failedRequests.push(`${response.status()} ${response.url()}`) })

  await page.goto('/?kit=align')
  await page.getByRole('button', { name: /如何把复杂功能写成清楚的用户价值/ }).click()
  await page.getByTestId('dashboard-open-selected-document').click()
  await expect(page.locator('.editor-align')).toBeVisible()
  await expect(page.locator('.save-indicator')).toHaveText('已保存')
  const title = await page.getByRole('textbox', { name: '文章标题' }).inputValue()
  const documentId = await page.evaluate(() => new URLSearchParams(location.search).get('documentId'))
  expect(documentId).toBe('doc-002')
  await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.failNext('updateDocument', '注入的保存错误'))
  const editor = page.locator('.ProseMirror')
  await editor.click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type(' 保存失败后重试的持久化标记')
  await expect(page.locator('.save-indicator')).toHaveText('保存失败', { timeout: 10000 })
  await expect(page.getByRole('button', { name: '重试保存' })).toBeVisible()
  await page.screenshot({ path: `${screenshots}/editor-save-failed.png`, animations: 'disabled' })
  await page.getByRole('button', { name: '重试保存' }).click()
  await expect(page.locator('.save-indicator')).toHaveText('已保存', { timeout: 10000 })
  await page.screenshot({ path: `${screenshots}/editor-save-recovered.png`, animations: 'disabled' })
  await page.reload()
  await expect(page.locator('.editor-align')).toBeVisible()
  await expect(page.getByRole('textbox', { name: '文章标题' })).toHaveValue(title)
  expect(await page.evaluate(() => new URLSearchParams(location.search).get('documentId'))).toBe(documentId)
  await expect(page.locator('.ProseMirror')).toContainText('保存失败后重试的持久化标记')
  expect(pageErrors).toEqual([])
  expect(consoleErrors).toEqual([])
  expect(failedRequests).toEqual([])
})

test('AI 改写能报告失败、取消和完成，且未接受前不改正文', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  await page.goto('/?kit=coss')
  await page.getByTestId('dashboard-recent-document').first().click()
  await expect(page.locator('.editor-coss')).toBeVisible()
  const paragraph = page.locator('.ProseMirror p').first()
  const original = await paragraph.innerText()

  await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.failNext('recordUsage', '注入的 AI 记录失败'))
  await paragraph.selectText()
  await page.getByRole('button', { name: '改写选中内容' }).click()
  await expect(page.locator('.assistant-run-feedback')).toHaveAttribute('data-ai-status', 'failed')
  await expect(page.locator('.assistant-run-feedback[role="status"]')).toContainText('注入的 AI 记录失败')
  await expect(page.locator('.ProseMirror p').first()).toHaveText(original)
  await page.screenshot({ path: `${screenshots}/editor-ai-failed.png`, animations: 'disabled' })

  await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.delayNext('streamAi', 10_000))
  await paragraph.selectText()
  await page.getByRole('button', { name: '改写选中内容' }).click()
  await expect(page.locator('.assistant-run-feedback')).toHaveAttribute('data-ai-status', 'running')
  await expect(page.getByRole('button', { name: '改写选中内容' })).toBeDisabled()
  await page.getByRole('button', { name: '取消生成' }).click()
  await expect(page.locator('.assistant-run-feedback')).toHaveAttribute('data-ai-status', 'cancelled')
  await expect(page.locator(`[data-rewrite-view="coss"]`)).toHaveCount(0)
  await expect(page.locator('.ProseMirror p').first()).toHaveText(original)
  await expect(page.locator('.toast-message.error')).toBeHidden({ timeout: 5000 })
  await page.screenshot({ path: `${screenshots}/editor-ai-cancelled.png`, animations: 'disabled' })

  await paragraph.selectText()
  await page.getByRole('button', { name: '改写选中内容' }).click()
  await expect(page.locator('.assistant-run-feedback')).toHaveAttribute('data-ai-status', 'completed')
  await expect(page.locator('[data-rewrite-view="coss"]')).toBeVisible()
  await page.screenshot({ path: `${screenshots}/editor-ai-completed.png`, animations: 'disabled' })
  await page.getByRole('button', { name: '拒绝' }).click()
  await expect(page.locator('.ProseMirror p').first()).toHaveText(original)
  expect(errors).toEqual([])
})

test('390px 下核心页面可操作且没有横向溢出', async ({ page }) => {
  await mkdir(screenshots, { recursive: true })
  for (const kit of kits) {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`/?kit=${kit}`)
    await expect(page.locator(`.dashboard-${kit}`)).toBeVisible()
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
    await page.getByRole('button', { name: '打开导航' }).click()
    await openNav(page, '文档')
    await expect(page.getByTestId(`documents-${kit}`)).toBeVisible()
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
    await page.screenshot({ path: `${screenshots}/mobile-documents-${kit}.png`, fullPage: true, animations: 'disabled' })
  }
})
