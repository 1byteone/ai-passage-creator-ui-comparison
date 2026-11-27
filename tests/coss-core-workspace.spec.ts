import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { mkdir } from 'node:fs/promises'

const output = 'artifacts/screenshots/coss-core-workspace/after'
const paths = {
  home: '.dashboard-coss',
  projects: '[data-testid="projects-coss"]',
  documents: '[data-testid="documents-coss"]',
  editor: '.ProseMirror',
}

function monitor(page: Page) {
  const issues: string[] = []
  page.on('pageerror', (error) => issues.push(error.message))
  page.on('console', (event) => { if (event.type() === 'error') issues.push(event.text()) })
  page.on('requestfailed', (request) => { if (request.failure()?.errorText !== 'net::ERR_ABORTED') issues.push(request.url()) })
  page.on('response', (response) => { if (response.status() >= 400) issues.push(`${response.status()} ${response.url()}`) })
  return issues
}

test('Coss 核心四页在三种视口和亮暗主题没有横向溢出', async ({ page }) => {
  test.setTimeout(120_000)
  const issues = monitor(page)
  await mkdir(output, { recursive: true })
  await page.goto('/?kit=coss&page=home')
  for (const [width, height] of [[1440, 960], [1280, 800], [390, 844]]) {
    await page.setViewportSize({ width, height })
    for (const theme of ['light', 'dark']) {
      await page.evaluate((value) => localStorage.setItem('lingxi-theme', value), theme)
      for (const [route, target] of Object.entries(paths)) {
        await page.goto(`/?kit=coss&page=${route}${route === 'editor' ? '&documentId=doc-001' : ''}`)
        await expect(page.locator(target)).toBeVisible()
        if (route === 'documents') await expect(page.locator('[data-record-id]').first()).toBeVisible()
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
        await expect(page.locator('body')).toHaveJSProperty('scrollWidth', width)
        if (route === 'projects' || route === 'documents') {
          const search = page.getByRole('textbox', { name: route === 'projects' ? '搜索项目' : '搜索文章' })
          const iconGap = await search.evaluate((input) => {
            const icon = input.closest('label')?.querySelector('svg')
            if (!icon) throw new Error('缺少搜索图标')
            const textLeft = input.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(input).paddingLeft)
            return textLeft - icon.getBoundingClientRect().right
          })
          expect(iconGap).toBeGreaterThanOrEqual(4)
        }
        await page.screenshot({ path: `${output}/${route}-${width}-${theme}.png`, animations: 'disabled' })
      }
    }
  }
  expect(issues).toEqual([])
})

test('Coss 首页任务、项目关联筛选、菜单和删除失败重试使用真实实体', async ({ page }) => {
  const issues = monitor(page)
  await mkdir(output, { recursive: true })
  await page.goto('/?kit=coss&page=home')
  await page.locator('[data-run-id="run-seed-review"]').click()
  await expect(page).toHaveURL(/runId=run-seed-review/)
  await expect(page.locator('.agent-coss-inspector')).toContainText('重新执行')
  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '我的项目' }).click()
  const search = page.getByRole('textbox', { name: '搜索项目' })
  await search.fill('品牌内容')
  await expect(page.getByRole('row').filter({ has: page.getByRole('button', { name: '品牌内容中心 查看详情' }) })).toBeVisible()
  const filter = page.getByRole('combobox', { name: '文档关联' })
  await filter.selectOption('empty')
  await expect(page.getByText('没有匹配的项目')).toBeVisible()
  await page.screenshot({ path: `${output}/projects-empty.png`, animations: 'disabled' })
  await page.getByRole('button', { name: '清除筛选' }).click()
  await expect(search).toBeFocused()
  const menu = page.getByRole('button', { name: '项目操作：品牌内容中心' })
  await menu.focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('menuitem', { name: '查看项目文档' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('combobox', { name: '项目筛选' })).toHaveValue('project-editorial')
  await expect(page.locator('[data-record-id]')).toHaveCount(8)

  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '我的项目' }).click()
  await page.getByRole('button', { name: '新建项目', exact: true }).click()
  const form = page.getByRole('dialog', { name: '创建项目' })
  await form.getByLabel('项目名称').fill('夏季选题登记')
  await page.screenshot({ path: `${output}/project-form.png`, animations: 'disabled' })
  await form.getByRole('button', { name: '创建项目' }).click()
  await page.getByRole('dialog', { name: '夏季选题登记' }).getByRole('button', { name: '删除项目' }).click()
  const confirm = page.getByRole('dialog', { name: '删除项目' })
  await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.failNext('deleteProject', '本地写入受阻，请重试。'))
  await confirm.getByRole('button', { name: '确认删除' }).click()
  await expect(confirm.getByRole('alert')).toHaveText('本地写入受阻，请重试。')
  await page.screenshot({ path: `${output}/project-delete-error.png`, animations: 'disabled' })
  await confirm.getByRole('button', { name: '确认删除' }).click()
  await expect(confirm).toBeHidden()
  await page.reload()
  await expect(search).toBeVisible()
  await expect(page.getByRole('button', { name: '夏季选题登记 查看详情' })).toHaveCount(0)
  expect(issues).toEqual([])
})

test('Coss 文档命中、空结果和翻页更新同一个读屏状态', async ({ page }) => {
  await page.goto('/?kit=coss&page=documents')
  const result = page.getByRole('status', { name: '文档查询结果' })
  await expect(result).toHaveText('共 24 篇文档。当前页码 1，共 3 页。')
  const liveRegion = await result.elementHandle()
  await page.getByRole('button', { name: '下一页' }).click()
  await expect(result).toHaveText('共 24 篇文档。当前页码 2，共 3 页。')

  const search = page.getByRole('textbox', { name: '搜索文章' })
  await search.fill('可信的产品叙事')
  await expect(result).toHaveText('共 1 篇文档。当前页码 1，共 1 页。')
  await expect(search).toBeFocused()
  await search.fill('no-coss-doc-november')
  await expect(result).toHaveText('未找到符合当前条件的文档。')
  await expect(page.getByText('没有符合条件的文章')).toBeVisible()
  await page.getByRole('button', { name: '清除筛选' }).click()
  await expect(result).toHaveText('共 24 篇文档。当前页码 1，共 3 页。')
  expect(await liveRegion.evaluate((element) => element.isConnected)).toBe(true)
})

test('Coss 返回文档保留页码排序并回焦，编辑器目录与插入命令作用于 Tiptap', async ({ page }) => {
  const issues = monitor(page)
  await page.goto('/?kit=coss&page=documents')
  await page.getByRole('combobox', { name: '排序方式' }).selectOption('title')
  await page.getByRole('button', { name: '下一页' }).click()
  const edit = page.locator('button[data-document-id]').first()
  const id = await edit.getAttribute('data-document-id')
  await edit.click()
  expect(id).toBeTruthy()
  await expect(page).toHaveURL(new RegExp('documentId=' + id))
  const content = page.locator('.ProseMirror')
  await content.fill('本次写作的工作安排')
  await page.getByRole('combobox', { name: '段落格式' }).selectOption('h2')
  const outline = page.getByRole('navigation', { name: '文章章节' })
  await outline.getByRole('button', { name: '本次写作的工作安排' }).click()
  await expect(content.locator('h2')).toHaveText('本次写作的工作安排')
  await expect(content).toBeFocused()
  await expect(page.locator('.save-indicator')).toHaveText('已保存')
  await page.getByRole('button', { name: '插入', exact: true }).click()
  await page.getByRole('menuitem', { name: '插入表格' }).click()
  await expect(content.locator('table')).toBeVisible()
  await page.getByRole('button', { name: '撤销', exact: true }).click()
  await expect(content.locator('table')).toHaveCount(0)
  await page.getByRole('button', { name: '文档索引' }).click()
  await expect(page.getByRole('combobox', { name: '排序方式' })).toHaveValue('title')
  await expect(page.getByText(/第 2 页/)).toBeVisible()
  await expect(page.locator(`button[data-document-id="${id}"]`)).toBeFocused()
  await page.reload()
  await expect(page.getByText(/第 2 页/)).toBeVisible()
  await page.locator(`button[data-document-id="${id}"]`).click()
  await expect(content.getByRole('heading', { name: '本次写作的工作安排', level: 2 })).toBeVisible()
  expect(issues).toEqual([])
})

test('Coss 暗色详情展示对应实体，390px 差异面板可拒绝建议并恢复输入', async ({ page }) => {
  const issues = monitor(page)
  await mkdir(output, { recursive: true })
  await page.addInitScript(() => localStorage.setItem('lingxi-theme', 'dark'))
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto('/?kit=coss&page=projects')
  const project = page.getByRole('button', { name: '品牌内容中心 查看详情' })
  await project.click()
  const projectDialog = page.getByRole('dialog', { name: '品牌内容中心' })
  await expect(projectDialog.getByRole('button', { name: '删除项目' })).toBeVisible()
  await page.screenshot({ path: `${output}/project-detail-dark.png`, animations: 'disabled' })
  await page.setViewportSize({ width: 390, height: 844 })
  const recentDocument = projectDialog.getByRole('button', { name: '知识库资料如何进入创作上下文' })
  await expect(recentDocument).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: `${output}/project-detail-390-dark.png`, animations: 'disabled' })
  const projectContrast = await new AxeBuilder({ page }).include('[data-ui-overlay="coss"]').withRules(['color-contrast']).analyze()
  expect(projectContrast.violations).toEqual([])
  await page.keyboard.press('Escape')
  await expect(project).toBeFocused()

  await page.goto('/?kit=coss&page=documents')
  const detail = page.locator('[data-record-id="doc-001"]').getByRole('button', { name: /^打开 .* 详情$/ })
  await detail.click()
  const documentDialog = page.getByRole('dialog', { name: '从一次发布开始：创建可信的产品叙事' })
  await expect(documentDialog).toContainText('品牌内容中心')
  await page.screenshot({ path: `${output}/document-detail-390-dark.png`, animations: 'disabled' })
  const documentContrast = await new AxeBuilder({ page }).include('[data-ui-overlay="coss"]').withRules(['color-contrast']).analyze()
  expect(documentContrast.violations).toEqual([])
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.screenshot({ path: `${output}/document-detail-dark.png`, animations: 'disabled' })
  await page.keyboard.press('Escape')
  await expect(detail).toBeFocused()

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?kit=coss&page=editor&documentId=doc-001')
  const paragraph = page.locator('.ProseMirror p').first()
  const original = await paragraph.innerText()
  await paragraph.selectText()
  await page.locator('.editor-topline-coss').getByRole('button', { name: '助手', exact: true }).click()
  const assistant = page.getByRole('complementary', { name: 'AI 写作助手' })
  await assistant.getByRole('button', { name: '改写选中内容' }).click()
  const diff = assistant.locator('[data-rewrite-view="coss"]')
  await expect(diff).toContainText(original)
  await expect(assistant.getByRole('textbox', { name: '给 AI 的消息' })).toBeHidden()
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
  for (const action of ['拒绝', '插入', '替换原文']) {
    await expect(diff.getByRole('button', { name: action, exact: true })).toBeInViewport({ ratio: 1 })
  }
  await page.screenshot({ path: `${output}/editor-diff-390-dark.png`, animations: 'disabled' })
  await diff.getByRole('button', { name: '拒绝' }).click()
  await expect(paragraph).toHaveText(original)
  await expect(assistant.getByRole('textbox', { name: '给 AI 的消息' })).toBeVisible()
  expect(issues).toEqual([])
})

test('Coss 文档详情在 390px 下容纳不含空格的长项目名称', async ({ page }) => {
  const issues = monitor(page)
  const projectName = 'LingxiEditorialProjectWithoutSpaces'.repeat(2).slice(0, 60)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?kit=coss&page=projects')
  await page.getByRole('button', { name: '品牌内容中心 查看详情' }).click()
  await page.getByRole('button', { name: '编辑项目', exact: true }).click()
  const form = page.getByRole('dialog', { name: '编辑项目' })
  await form.getByLabel('项目名称').fill(projectName)
  await form.getByRole('button', { name: '保存修改' }).click()
  await expect(form).toBeHidden()

  for (const theme of ['light', 'dark']) {
    await page.evaluate((value) => localStorage.setItem('lingxi-theme', value), theme)
    await page.goto('/?kit=coss&page=documents')
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    const trigger = page.locator('[data-record-id="doc-001"]').getByRole('button', { name: /^打开 .* 详情$/ })
    await trigger.click()
    const detail = page.getByRole('dialog', { name: '从一次发布开始：创建可信的产品叙事' })
    const editor = detail.getByRole('button', { name: '打开编辑器', exact: true })
    await expect(detail.getByText(projectName, { exact: true })).toBeVisible()
    await expect(editor).toBeInViewport({ ratio: 1 })
    await expect.poll(() => detail.evaluate((panel) => panel.scrollWidth - panel.clientWidth)).toBe(0)
    await editor.click()
    await expect(page).toHaveURL(/documentId=doc-001/)
  }

  expect(issues).toEqual([])
})
