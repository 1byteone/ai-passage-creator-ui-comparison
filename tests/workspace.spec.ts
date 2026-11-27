import { mkdir, readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

const screenshots = 'artifacts/screenshots'

async function prepare(page: import('@playwright/test').Page, kit = 'coss') {
  await page.goto(`/?kit=${kit}`)
  await expect(page.locator(`.dashboard-${kit}`)).toBeVisible()
  await expect(page.getByTestId('dashboard-stat-documents')).toBeVisible()
  await expect(page.getByText('从一次发布开始：创建可信的产品叙事')).toBeVisible()
}

async function startWizard(page: import('@playwright/test').Page, topic: string, project: string) {
  await page.getByRole('button', { name: '开始创作' }).first().click()
  await page.getByLabel('创作主题').fill(topic)
  for (let index = 0; index < 5; index += 1) await page.getByRole('button', { name: '下一步' }).click()
  await page.getByLabel('输出文档所在项目').selectOption({ label: project })
  await page.getByRole('button', { name: '生成标题' }).click()
  await expect(page.getByRole('heading', { name: '生成并编辑标题' })).toBeVisible()
  await page.getByLabel('编辑标题').fill(`${topic}：验收流程实测`)
  await page.getByRole('button', { name: '生成大纲并建草稿' }).click()
}

test('four UI kits render the same dashboard and support responsive theme switching', async ({ page }) => {
  await mkdir(screenshots, { recursive: true })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })

  for (const kit of ['coss', 'align', 'daisy', 'heroui']) {
    await prepare(page, kit)
    await expect(page.locator('html')).toHaveAttribute('data-kit', kit)
    if (kit === 'coss') await expect(page.getByRole('table', { name: '最近编辑文档' })).toBeVisible()
    if (kit === 'align') await expect(page.locator('.align-review-queue')).toBeVisible()
    if (kit === 'daisy') await expect(page.locator('.daisy-dashboard-stats .stat')).toHaveCount(4)
    if (kit === 'heroui') {
      const featured = page.locator('[data-slot="card"].hero-featured-draft')
      await expect(featured.getByRole('heading', { name: '继续写作' })).toBeVisible()
      await expect(featured.getByRole('button', { name: '打开编辑器' })).toBeVisible()
      const draftTitle = await featured.getByRole('heading', { level: 3 }).first().innerText()
      await expect(page.getByRole('region', { name: '最近编辑' }).getByText(draftTitle, { exact: true })).toHaveCount(0)
    }
    await page.screenshot({ path: `${screenshots}/dashboard-${kit}.png`, fullPage: true })
    await page.getByRole('button', { name: '切换暗色主题' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.screenshot({ path: `${screenshots}/dashboard-${kit}-dark.png`, fullPage: true })
    await page.getByRole('button', { name: '切换亮色主题' }).click()
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
    await expect(page.locator('.app-sidebar')).not.toBeInViewport()
    await page.screenshot({ path: `${screenshots}/dashboard-${kit}-mobile.png`, fullPage: true })
    await page.setViewportSize({ width: 1440, height: 960 })
  }

  await page.setViewportSize({ width: 390, height: 844 })
  await prepare(page, 'coss')
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
  await expect(page.locator('.app-sidebar')).not.toBeInViewport()
  await page.screenshot({ path: `${screenshots}/dashboard-mobile.png`, fullPage: true })
  expect(errors).toEqual([])
})

test('each dashboard opens its real document, project, task and blank-document flow', async ({ page }) => {
  for (const kit of ['coss', 'align', 'daisy', 'heroui']) {
    await prepare(page, kit)

    await page.getByTestId('dashboard-stat-documents').click()
    await expect(page.locator('.doc-workspace')).toBeVisible()
    await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '首页', exact: true }).click()

    await page.getByTestId('dashboard-project').first().click()
    if (kit === 'align') await expect(page.getByRole('complementary', { name: '项目检查器' }).getByRole('heading', { level: 2 })).toBeVisible()
    else {
      await expect(page.locator('.detail-list')).toBeVisible()
      await page.keyboard.press('Escape')
    }
    await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '首页', exact: true }).click()

    await page.getByTestId('dashboard-recent-document').first().click()
    if (kit === 'align') await page.getByTestId('dashboard-open-selected-document').click()
    await expect(page.locator('.ProseMirror')).toBeVisible()
    await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '首页', exact: true }).click()

    const runId = 'run-seed-review'
    if (kit === 'daisy') {
      await page.getByRole('tab', { name: '执行记录', exact: true }).click()
      await page.getByRole('button', { name: /从用户反馈中形成可验证选题/ }).click()
    }
    const task = page.locator(`.dashboard-${kit} button[data-run-id="${runId}"]`)
    await task.click()
    await expect(page).toHaveURL(new RegExp(`[?&]runId=${runId}(?:&|$)`))
    const failure = page.getByText('缺少可引用的访谈样本，已停止生成并保留当前大纲。', { exact: true }).first()
    await expect(failure).toBeVisible()
    await page.reload()
    await expect(failure).toBeVisible()
    await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '首页', exact: true }).click()

    await page.getByTestId('dashboard-create-blank').click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
  }
})

test('each shell uses its kit navigation structure and closes the mobile drawer after navigation', async ({ page }) => {
  await mkdir(screenshots, { recursive: true })
  const kits = ['coss', 'align', 'daisy', 'heroui'] as const

  for (const kit of kits) {
    await page.goto(`/?kit=${kit}`)
    await expect(page.locator(`.dashboard-${kit}`)).toBeVisible()
    await expect(page.locator(`.app-shell.shell-${kit}`)).toBeVisible()

    const sidebar = page.locator('.app-sidebar')
    if (kit === 'daisy') await expect(sidebar.locator('.shell-daisy-menu > li')).toHaveCount(10)
    if (kit === 'heroui') await expect(sidebar.locator('.hero-workspace-switcher [data-slot="card-header"]')).toBeVisible()
    if (kit === 'coss') await expect(sidebar.locator('.shell-navigation [data-slot="button"]')).toHaveCount(10)
    if (kit === 'align') await expect(sidebar.locator('.shell-navigation [data-ui-component="align-button"]')).toHaveCount(10)
    if (kit === 'heroui') await expect(sidebar.locator('.shell-navigation [data-slot="button"]')).toHaveCount(10)
    if (kit === 'daisy') await expect(sidebar.locator('.shell-daisy-menu .btn')).toHaveCount(10)

    await sidebar.screenshot({ path: `${screenshots}/shell-sidebar-${kit}.png` })
    await page.setViewportSize({ width: 390, height: 844 })
    const trigger = page.getByRole('button', { name: '打开导航' })
    const close = page.getByRole('button', { name: '关闭导航' })
    await trigger.focus()
    await page.keyboard.press('Enter')
    await expect(sidebar).toBeInViewport()
    await expect(page.locator('.sidebar-backdrop')).toHaveClass(/is-open/)
    await expect(close).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
    await trigger.click()
    await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '文档', exact: true }).click()
    await expect(sidebar).not.toBeInViewport()
    await expect(page.locator('.doc-workspace')).toBeVisible()
    await expect(trigger).toBeFocused()
    await page.setViewportSize({ width: 1440, height: 960 })
  }
})

test('four project workspaces keep search, entity details and project CRUD in their native layouts', async ({ page }) => {
  await mkdir(screenshots, { recursive: true })
  const kits = ['coss', 'align', 'daisy', 'heroui'] as const

  for (const kit of kits) {
    await page.goto(`/?kit=${kit}`)
    await expect(page.locator(`.dashboard-${kit}`)).toBeVisible()
    await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '我的项目', exact: true }).click()
    await expect(page.locator(`.project-catalog-${kit}`)).toBeVisible()
    if (kit === 'coss') await expect(page.getByRole('table', { name: 'Coss UI 项目登记表' })).toBeVisible()
    if (kit === 'align') await expect(page.getByRole('list', { name: 'Align UI 项目审阅清单' })).toBeVisible()
    if (kit === 'daisy') await expect(page.getByRole('list', { name: 'daisyUI 项目列表' })).toBeVisible()
    if (kit === 'heroui') await expect(page.locator('.project-hero-card')).toHaveCount(3)

    const search = page.getByRole('textbox', { name: '搜索项目' })
    await search.fill('品牌')
    const align = kit === 'align'
    const projectRow = (name: string) => align ? page.locator('.align-project-select').filter({ hasText: name }) : page.getByRole('button', { name: new RegExp(`${name}.*查看详情`) })
    const projectDetail = (name: string) => align ? page.getByRole('complementary', { name: '项目检查器' }).filter({ has: page.getByRole('heading', { name, exact: true }) }) : page.getByRole('dialog', { name })
    if (align) await expect(page.getByTestId('projects-align').getByRole('status')).toHaveText('1 个项目')
    else await expect(page.getByText('显示 1 / 3 个项目')).toBeVisible()
    await expect(projectRow('品牌内容中心')).toBeVisible()
    await expect(projectRow('产品与增长')).toHaveCount(0)
    await search.clear()
    await search.evaluate((input) => input.blur())
    await page.screenshot({ path: `${screenshots}/projects-${kit}.png`, fullPage: true, animations: 'disabled' })

    await projectRow('品牌内容中心').first().click()
    const detail = projectDetail('品牌内容中心')
    if (align) await expect(detail).toContainText('8 篇')
    else if (kit === 'heroui') {
      await detail.getByRole('tab', { name: '全部文档', exact: true }).click()
      await expect(detail.locator('.hero-project-document-list > li')).toHaveCount(8)
      await detail.getByRole('tab', { name: '待续写', exact: true }).click()
    } else await expect(detail.locator('.drawer-doc-list button')).toHaveCount(8)
    await page.screenshot({ path: `${screenshots}/project-detail-${kit}.png`, animations: 'disabled' })
    if (!align) await page.getByRole('button', { name: '关闭详情' }).click()

    await page.getByRole('button', { name: '新建项目', exact: true }).click()
    const createDialog = page.getByRole('dialog', { name: '创建项目' })
    const projectName = `项目闭环-${kit}`
    await createDialog.getByLabel('项目名称').fill(projectName)
    await createDialog.getByLabel('描述').fill(`${kit} 方案项目列表端到端验收。`)
    await page.screenshot({ path: `${screenshots}/project-create-${kit}.png`, animations: 'disabled' })
    await createDialog.getByRole('button', { name: '创建项目' }).click()
    await expect(projectDetail(projectName)).toBeVisible()

    await page.getByRole('button', { name: '编辑项目' }).click()
    const editDialog = page.getByRole('dialog', { name: '编辑项目' })
    await editDialog.getByLabel('项目名称').fill(`${projectName}-已编辑`)
    await editDialog.getByLabel('描述').fill('已通过表单更新并保存。')
    await page.screenshot({ path: `${screenshots}/project-edit-${kit}.png`, animations: 'disabled' })
    await editDialog.getByRole('button', { name: '保存修改' }).click()
    const editedDetail = projectDetail(`${projectName}-已编辑`)
    await expect(editedDetail).toContainText('已通过表单更新并保存。')
    await page.reload()
    await expect(page.locator(`.projects-page-${kit}`)).toBeVisible()
    await projectRow(`${projectName}-已编辑`).click()
    await expect(editedDetail).toContainText('已通过表单更新并保存。')
    await page.screenshot({ path: `${screenshots}/project-workspace-${kit}.png`, fullPage: true, animations: 'disabled' })

    const askDelete = async (name: string) => {
      if (!align && kit !== 'coss') page.once('dialog', (dialog) => dialog.accept())
      await projectDetail(name).getByRole('button', { name: '删除项目' }).click()
      if (align || kit === 'coss') await page.getByRole('dialog', { name: '删除项目' }).getByRole('button', { name: '确认删除' }).click()
    }
    await askDelete(`${projectName}-已编辑`)
    await expect(page.locator('.toast-message')).toContainText('已删除')
    await expect(editedDetail).toBeHidden()

    await projectRow('品牌内容中心').first().click()
    const linkedProject = projectDetail('品牌内容中心')
    await askDelete('品牌内容中心')
    const feedback = align || kit === 'coss' ? page.getByRole('dialog', { name: '删除项目' }).getByRole('alert') : page.locator('.toast-message')
    await expect(feedback).toContainText('该项目仍关联 8 篇文档')
    await page.screenshot({ path: `${screenshots}/project-delete-blocked-${kit}.png`, animations: 'disabled' })
    if (!align && kit !== 'coss') await expect(feedback).toBeHidden()
    await page.keyboard.press('Escape')
    if (align) {
      await expect(page.getByRole('dialog', { name: '删除项目' })).toBeHidden()
      await expect(linkedProject).toBeVisible()
    }

    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
    await page.screenshot({ path: `${screenshots}/projects-${kit}-mobile.png`, fullPage: true, animations: 'disabled' })
    await page.setViewportSize({ width: 1440, height: 960 })
  }
})

test('comparison page presents distinct, interactive component implementations', async ({ page }) => {
  await mkdir(screenshots, { recursive: true })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto('/?kit=daisy&view=compare')
  await expect(page.getByRole('heading', { name: '同一批文档，四种界面' })).toBeVisible()
  await expect(page.getByRole('table', { name: 'Coss UI 文档表格' })).toBeInViewport()
  await expect(page.getByRole('list', { name: 'Align UI 文档队列' })).toBeInViewport()
  await expect(page.getByRole('list', { name: 'daisyUI 文档列表' })).toBeInViewport()
  await expect(page.getByTestId('kit-preview-heroui').locator('[data-slot="card"]')).toHaveCount(3)
  await page.screenshot({ path: `${screenshots}/comparison-workspaces.png`, fullPage: true })

  const search = page.getByRole('textbox', { name: '搜索四套方案的文档' })
  await search.fill('可信的产品叙事')
  await expect(page.getByRole('button', { name: /打开文章：.*可信的产品叙事/ })).toHaveCount(4)
  await page.getByRole('combobox', { name: '按文档状态筛选' }).selectOption('archived')
  await expect(page.getByText('没有匹配的文章')).toHaveCount(4)
  await page.getByRole('combobox', { name: '按文档状态筛选' }).selectOption('all')
  await page.getByTestId('kit-preview-heroui').getByRole('button', { name: /打开文章：.*可信的产品叙事/ }).click()
  await expect(page.locator('.ProseMirror')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-kit', 'heroui')

  await page.getByRole('button', { name: '方案对照与说明' }).click()
  await expect(page).toHaveURL(/view=compare/)
  await page.reload()
  await expect(page.getByRole('heading', { name: '同一批文档，四种界面' })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
  await page.screenshot({ path: `${screenshots}/comparison-workspaces-mobile.png`, fullPage: true })
  await page.setViewportSize({ width: 1440, height: 960 })

  await page.getByRole('button', { name: '创作表单' }).click()

  for (const kit of ['coss', 'align', 'daisy', 'heroui']) {
    await expect(page.getByTestId(`kit-preview-${kit}`)).toBeVisible()
    await expect(page.getByTestId(`kit-preview-${kit}`).getByRole('button', { name: '验证表单' })).toBeVisible()
  }

  const inputRadii = await page.locator('.comparison-card .component-field input:not([type="checkbox"])').evaluateAll((inputs) => inputs.map((input) => getComputedStyle(input).borderRadius))
  expect(new Set(inputRadii).size).toBe(4)
  await page.screenshot({ path: `${screenshots}/comparison-ui-showcase.png`, fullPage: true })

  const cossPreview = page.getByTestId('kit-preview-coss')
  const cossTitle = cossPreview.getByRole('textbox', { name: 'Coss UI 工作流名称' })
  await cossTitle.fill('   ')
  await cossPreview.getByRole('button', { name: '验证表单' }).click()
  await expect(cossPreview.getByRole('status')).toContainText('请先填写工作流名称')
  await cossTitle.fill('内容创作工作流')
  await cossPreview.getByRole('button', { name: '验证表单' }).click()
  await expect(cossPreview.getByRole('status')).toContainText('校验通过：深度文章')

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
  await expect(page.locator('.app-sidebar')).not.toBeInViewport()
  await expect(page.getByTestId('kit-preview-heroui')).toBeVisible()
  await page.screenshot({ path: `${screenshots}/comparison-mobile.png`, fullPage: true })
  await page.setViewportSize({ width: 1440, height: 960 })

  const alignPreview = page.getByTestId('kit-preview-align')
  await alignPreview.getByRole('button', { name: '进入真实创作向导' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-kit', 'align')
  await expect(page.getByRole('heading', { name: '输入创作主题' })).toBeVisible()
  expect(errors).toEqual([])
})

test('the document workspace keeps its business controls across four layouts', async ({ page }) => {
  await mkdir(screenshots, { recursive: true })
  const title = '从一次发布开始：创建可信的产品叙事'
  const layouts = {
    coss: '[data-slot="table"]',
    align: '.doc-align-queue',
    daisy: '.doc-daisy-list',
    heroui: '.comparison-card-stack [data-slot="card"]',
  }
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('requestfailed', (request) => errors.push(`${request.method()} ${request.url()}: ${request.failure()?.errorText ?? 'request failed'}`))

  for (const [kit, layout] of Object.entries(layouts)) {
    await prepare(page, kit)
    await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '文档', exact: true }).click()
    await expect(page.getByRole('button', { name: '下一页' })).toBeEnabled()
    await page.getByRole('button', { name: '下一页' }).click()
    await expect(page.getByText(/第 2 页/)).toBeVisible()
    await page.getByRole('button', { name: '上一页' }).click()
    await expect(page.getByText(/第 1 页/)).toBeVisible()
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
      await page.getByRole('combobox', { name: '状态筛选' }).selectOption('published')
      await expect(page.getByText('没有符合条件的文章')).toBeVisible()
      await page.getByRole('combobox', { name: '状态筛选' }).selectOption('all')
    }
    const detailOpener = page.getByRole('button', { name: new RegExp(`打开 ${title}.*详情`) })
    await expect(detailOpener).toBeVisible()
    await expect(page.getByTestId(`documents-${kit}`).locator(layout).filter({ hasText: title })).toBeVisible()
    await detailOpener.click()
    const detail = page.getByRole('dialog', { name: title })
    await expect(detail).toBeVisible()
    await expect(detail).toHaveAttribute('data-ui-overlay', kit)
    await page.screenshot({ path: `${screenshots}/document-detail-${kit}.png`, animations: 'disabled' })
    await page.keyboard.press('Escape')
    await expect(detail).toBeHidden()
    await expect(detailOpener).toBeFocused()
    const search = page.getByRole('textbox', { name: '搜索文章' })
    await search.clear()
    await expect(search).toHaveValue('')
    await expect(page.getByRole('button', { name: '下一页' })).toBeEnabled()
    await page.screenshot({ path: `${screenshots}/documents-${kit}.png`, fullPage: true })
  }
  await page.setViewportSize({ width: 390, height: 844 })
  for (const kit of Object.keys(layouts)) {
    await page.goto(`/?kit=${kit}&view=documents`)
    await expect(page.getByTestId(`documents-${kit}`)).toBeVisible()
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
    await page.screenshot({ path: `${screenshots}/documents-${kit}-mobile.png`, fullPage: true })
  }
  expect(errors).toEqual([])
})

test('project and document forms, search, filters, details, deletion and persistence work', async ({ page }) => {
  await mkdir(screenshots, { recursive: true })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  await prepare(page)

  await page.getByRole('button', { name: '我的项目' }).click()
  await page.getByRole('button', { name: '新建项目' }).click()
  await page.getByLabel('项目名称').fill('浏览器验收项目')
  await page.getByLabel('描述').fill('通过真实浏览器操作验证项目数据持久化。')
  await page.screenshot({ path: `${screenshots}/project-create-dialog.png` })
  await page.getByRole('button', { name: '创建项目', exact: true }).click()
  await expect(page.getByRole('heading', { name: '浏览器验收项目' })).toBeVisible()
  await page.getByRole('button', { name: '关闭详情' }).click()

  await page.getByRole('button', { name: '新建文章' }).click()
  await page.getByLabel('文章标题').fill('可删除的浏览器验收文档')
  await page.getByLabel('所属项目').selectOption({ label: '浏览器验收项目' })
  await page.screenshot({ path: `${screenshots}/document-create-dialog.png` })
  await page.getByRole('button', { name: '创建并编辑' }).click()
  await expect(page.locator('.ProseMirror')).toBeVisible()
  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '文档', exact: true }).click()
  await page.getByRole('textbox', { name: '搜索文章' }).fill('可删除的浏览器验收文档')
  const row = page.getByRole('row').filter({ hasText: '可删除的浏览器验收文档' })
  await expect(row).toBeVisible()
  await page.screenshot({ path: `${screenshots}/documents-filtered.png`, fullPage: true })
  await row.getByRole('button', { name: /打开 .*详情/ }).click()
  const drawer = page.getByRole('dialog', { name: '可删除的浏览器验收文档' })
  await expect(drawer).toBeVisible()
  await page.screenshot({ path: `${screenshots}/document-detail-drawer.png` })
  page.once('dialog', (dialog) => dialog.accept())
  await drawer.getByRole('button', { name: '删除文档' }).click()
  await expect(page.getByText('没有符合条件的文章')).toBeVisible()

  await page.reload()
  await expect(page.getByRole('textbox', { name: '搜索文章' })).toBeVisible()
  await page.getByRole('button', { name: '我的项目' }).click()
  await expect(page.getByRole('button', { name: '浏览器验收项目 0', exact: true })).toBeVisible()
  expect(errors).toEqual([])
})

test('document search shows a recoverable empty state', async ({ page }) => {
  await mkdir(screenshots, { recursive: true })
  await prepare(page)
  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '文档', exact: true }).click()
  await page.getByRole('textbox', { name: '搜索文章' }).fill('不存在的验收关键词-灵犀-2026')
  await expect(page.getByText('没有符合条件的文章')).toBeVisible()
  await page.screenshot({ path: `${screenshots}/documents-empty-state.png`, fullPage: true })
  await page.getByRole('button', { name: '清除筛选' }).click()
  await expect(page.getByRole('row').nth(1)).toBeVisible()
})

for (const kit of ['coss', 'align', 'daisy', 'heroui']) {
test(`${kit} completes the writing workflow, restores versions and exports Markdown`, async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 })
  await mkdir(screenshots, { recursive: true })
  const errors: string[] = []
  const failedRequests: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('requestfailed', (request) => failedRequests.push(`${request.method()} ${request.url()}`))
  page.on('response', (response) => { if (response.status() >= 400) failedRequests.push(`${response.status()} ${response.url()}`) })
  await prepare(page, kit)
  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '我的项目', exact: true }).click()
  await page.getByRole('button', { name: '新建项目' }).click()
  const projectForm = page.getByRole('dialog', { name: '创建项目' })
  await expect(projectForm).toHaveAttribute('data-ui-overlay', kit)
  await projectForm.getByRole('button', { name: '创建项目' }).click()
  await expect(projectForm.getByRole('alert')).toContainText('请填写项目名称')
  await page.screenshot({ path: `${screenshots}/invalid-form-${kit}.png`, animations: 'disabled' })
  await projectForm.getByLabel('项目名称').fill('创作流程验收项目')
  await projectForm.getByLabel('描述').fill('从选题、审阅、版本恢复到文章导出。')
  await page.screenshot({ path: `${screenshots}/project-create-${kit}.png`, animations: 'disabled' })
  await projectForm.getByRole('button', { name: '创建项目' }).click()
  if (kit === 'align') {
    await expect(page.getByRole('complementary', { name: '项目检查器' }).getByRole('heading', { name: '创作流程验收项目' })).toBeVisible()
  } else {
    const projectDetail = page.getByRole('dialog', { name: '创作流程验收项目' })
    await expect(projectDetail).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(projectDetail).toBeHidden()
  }

  await page.getByRole('button', { name: '模板' }).click()
  if (kit === 'align') {
    const catalog = page.getByRole('region', { name: '模板目录' })
    await catalog.getByRole('button', { name: /^产品教程/ }).click()
    const preview = page.getByRole('complementary', { name: '所选模板' })
    await expect(preview.getByRole('heading', { name: '产品教程' })).toBeVisible()
    await preview.getByRole('button', { name: '使用模板' }).click()
    await expect(page.getByLabel('文章模板')).toHaveValue('tpl-guide')
  } else {
    const template = page.locator('.library-card').filter({ hasText: '产品教程' }).first()
    await expect(template).toBeVisible()
    await template.locator('.library-card-footer').getByRole('button').last().click()
  }
  await startWizard(page, 'AI 编辑建议如何进入正式文章', '创作流程验收项目')
  await expect(page.getByLabel('章节 1 标题')).toHaveValue('适用场景')
  await page.getByLabel('章节 1 标题').fill('验收专用的编辑控制章节')
  await page.getByLabel('章节 2 标题').fill('真实来源与证据边界')
  await page.getByRole('button', { name: '增加章节' }).click()
  await expect(page.getByLabel('章节 6 标题')).toBeVisible()
  await page.locator('.outline-edit-row').nth(1).getByRole('button', { name: '上移章节', exact: true }).click()
  await expect(page.getByLabel('章节 1 标题')).toHaveValue('真实来源与证据边界')
  await page.getByRole('button', { name: '执行智能体工作流' }).click()

  const execute = page.getByRole('button', { name: '执行工作流' })
  await execute.click()
  await expect(page.getByRole('button', { name: '暂停' })).toBeVisible()
  await page.getByRole('button', { name: '取消', exact: true }).click()
  await expect(page.getByText(/工作流已取消/)).toBeVisible()
  await page.getByRole('button', { name: '重新执行' }).click()
  await page.getByRole('button', { name: '暂停' }).click()
  await expect(page.getByText(/工作流已暂停/)).toBeVisible()
  if (kit === 'daisy') await page.locator('summary').filter({ hasText: '智能体步骤与日志' }).click()
  await expect(page.locator(`[data-run-view="${kit}"]`)).toBeVisible()
  await page.screenshot({ path: `${screenshots}/agent-running-${kit}.png`, fullPage: true })
  await page.getByRole('button', { name: '继续' }).click()
  await expect(page.getByRole('button', { name: kit === 'daisy' ? '打开编辑器' : '工作流已完成' })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText(/正文已保存至文档/)).toBeVisible()
  await expect(page.locator('.toast-message')).toBeHidden()
  const stage = page.locator(`[data-run-view="${kit}"]`)
  const outlineName = /大纲规划智能体/
  if (kit === 'heroui') await stage.getByRole('tab', { name: outlineName }).click()
  else if (kit === 'daisy') await stage.locator('summary').filter({ hasText: outlineName }).click()
  else await stage.getByRole('button', { name: outlineName }).click()
  await expect(stage.getByText(/验收专用的编辑控制章节/).first()).toBeVisible()
  await page.screenshot({ path: `${screenshots}/agent-completed-${kit}.png`, fullPage: true })
  await page.getByRole('button', { name: '打开编辑器' }).click()

  const editor = page.locator('.ProseMirror')
  await expect(editor.getByRole('heading', { name: '验收专用的编辑控制章节' })).toBeVisible()
  await expect(editor.getByRole('heading').first()).toHaveText('真实来源与证据边界')
  const firstParagraph = editor.locator('p').first()
  const original = (await firstParagraph.innerText()).trim()
  await firstParagraph.selectText()
  await expect(page.getByRole('button', { name: '改写选中内容' })).toBeEnabled()

  await page.getByRole('button', { name: '改写选中内容' }).click()
  await expect(page.getByText('建议改写')).toBeVisible()
  const diff = page.locator(`[data-rewrite-view="${kit}"]`)
  await expect(diff).toBeVisible()
  if (kit === 'heroui') {
    await diff.getByRole('tab', { name: '选中原文' }).click()
    await expect(diff.getByRole('tabpanel').getByRole('region', { name: '选中原文内容' })).toHaveText(original)
    await diff.getByRole('tab', { name: '修改建议' }).click()
  } else if (kit === 'daisy') {
    await diff.locator('summary').click()
    await expect(diff.locator('del')).toHaveText(original)
  } else {
    await expect(diff.locator('del')).toHaveText(original)
  }
  await expect(diff.locator('ins')).toBeVisible()
  await page.screenshot({ path: `${screenshots}/editor-ai-diff-${kit}.png`, animations: 'disabled' })
  await page.getByRole('button', { name: '拒绝' }).click()
  await expect(firstParagraph).toHaveText(original)

  await firstParagraph.selectText()
  await expect(page.getByRole('button', { name: '改写选中内容' })).toBeEnabled()
  await page.getByRole('button', { name: '改写选中内容' }).click()
  await expect(page.getByText('建议改写')).toBeVisible()
  await page.getByRole('button', { name: '替换原文' }).click()
  await expect(page.getByText('已应用改写，可在工具栏撤销。')).toBeVisible()
  await expect(page.locator('.save-indicator')).toContainText('已保存')
  const changed = (await editor.innerText()).includes('这项调整以清晰、直接呈现')
  expect(changed).toBeTruthy()

  await page.getByRole('button', { name: '撤销' }).click()
  await expect(firstParagraph).toHaveText(original)
  await expect(page.locator('.save-indicator')).toContainText('已保存')
  await page.reload()
  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '文档', exact: true }).click()
  const documentSearch = page.getByRole('textbox', { name: '搜索文章' })
  await documentSearch.fill('AI 编辑建议如何进入正式文章：验收流程实测')
  await page.getByRole('button', { name: /打开 AI 编辑建议如何进入正式文章：验收流程实测.*详情/ }).click()
  const generatedDetail = page.getByRole('dialog', { name: 'AI 编辑建议如何进入正式文章：验收流程实测' })
  await expect(generatedDetail).toContainText('创作流程验收项目')
  await generatedDetail.getByRole('button', { name: '打开编辑器' }).click()
  await expect(page.locator('.ProseMirror').getByRole('heading', { name: '验收专用的编辑控制章节' })).toBeVisible()

  await page.getByRole('button', { name: '版本历史' }).click()
  await page.getByLabel('选择文档').selectOption({ label: 'AI 编辑建议如何进入正式文章：验收流程实测' })
  const historyVersion = page.getByRole('button', { name: /版本 2/ }).first()
  await expect(historyVersion).toBeVisible()
  await historyVersion.click()
  if (kit !== 'align') page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: '恢复此版本' }).click()
  if (kit === 'align') {
    const confirmation = page.getByRole('dialog', { name: '恢复版本 2' })
    await confirmation.getByRole('button', { name: '确认恢复' }).click()
  }
  await expect(page.locator('.version-action-feedback[data-action-status="completed"]')).toContainText('已恢复版本 2')
  await expect(page.locator('.toast-message')).toBeHidden()
  await page.screenshot({ path: `${screenshots}/version-restored-${kit}.png`, fullPage: true })
  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '文档', exact: true }).click()
  await page.getByRole('textbox', { name: '搜索文章' }).fill('AI 编辑建议如何进入正式文章：验收流程实测')
  await page.getByRole('button', { name: /打开 AI 编辑建议如何进入正式文章：验收流程实测.*详情/ }).click()
  await generatedDetail.getByRole('button', { name: '打开编辑器' }).click()
  await expect(page.locator('.ProseMirror').getByRole('heading', { name: '验收专用的编辑控制章节' })).toBeVisible()
  await page.getByRole('button', { name: '生成文章摘要' }).click()
  await expect(page.locator('.summary-preview')).toBeVisible()
  await expect(page.getByText('摘要已保存到文章资料。')).toBeVisible()
  await page.locator('.summary-preview').scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${screenshots}/workflow-final-${kit}.png`, animations: 'disabled' })
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 Markdown', exact: true }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/\.md$/)
  await mkdir('artifacts/downloads', { recursive: true })
  const markdownPath = `artifacts/downloads/${kit}-${download.suggestedFilename()}`
  await download.saveAs(markdownPath)
  const markdown = await readFile(markdownPath, 'utf8')
  expect(markdown).toContain('验收专用的编辑控制章节')

  expect(errors).toEqual([])
  expect(failedRequests).toEqual([])
})
}

test('canvas keeps pending node edits across navigation and restores them after refresh', async ({ page }) => {
  await mkdir(screenshots, { recursive: true })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  await prepare(page)
  await page.getByRole('button', { name: '画布', exact: true }).click()
  const initial = await page.locator('.canvas-node').count()
  await page.getByRole('button', { name: '文字', exact: true }).click()
  const createdNode = page.getByRole('textbox', { name: '文字节点标题' }).locator('xpath=ancestor::article[1]')
  await expect(createdNode).toBeVisible()
  const nodeId = await createdNode.getAttribute('data-node-id')
  expect(nodeId).toBeTruthy()
  const node = page.locator(`.canvas-node[data-node-id="${nodeId}"]`)
  const titleInput = node.locator('input')
  await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.delayNext('saveCanvas', 1800))
  await titleInput.fill('刷新持久化节点')
  await titleInput.blur()
  await expect(page.getByRole('status').filter({ hasText: '正在保存画布' })).toBeVisible()
  await page.getByRole('button', { name: '首页', exact: true }).click()
  await expect(page.locator('.canvas-page')).toHaveCount(0)
  await page.getByRole('button', { name: '画布', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: '正在保存画布' })).toBeVisible()
  await expect(titleInput).toHaveValue('刷新持久化节点')
  const bodyInput = node.locator('textarea')
  await bodyInput.fill('此段文字必须从 IndexedDB 恢复。')
  await expect(page.getByRole('status').filter({ hasText: '画布已保存' })).toBeVisible()
  await expect(bodyInput).toBeFocused()
  await expect(bodyInput).toHaveValue('此段文字必须从 IndexedDB 恢复。')
  await expect(page.locator('.canvas-node')).toHaveCount(initial + 1)
  await page.screenshot({ path: `${screenshots}/canvas-workspace.png`, fullPage: true })
  await page.reload()
  await page.getByRole('button', { name: '画布', exact: true }).click()
  const restoredNode = page.locator(`.canvas-node[data-node-id="${nodeId}"]`)
  await expect(restoredNode.locator('input')).toHaveValue('刷新持久化节点')
  await expect(restoredNode.locator('textarea')).toHaveValue('此段文字必须从 IndexedDB 恢复。')

  const linkedNode = page.locator('[data-node-id="node-document"]')
  await expect(linkedNode).toHaveCount(1)
  await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.failNext('saveCanvas', '文档删除验收用画布保存失败'))
  await restoredNode.locator('textarea').fill('删除关联文档后仍可重试保存这段正文。')
  await expect(page.locator('.canvas-footer')).toContainText('画布保存失败')
  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '文档', exact: true }).click()
  await page.getByRole('textbox', { name: '搜索文章' }).fill('从一次发布开始：创建可信的产品叙事')
  const documentRow = page.getByRole('row').filter({ hasText: '从一次发布开始：创建可信的产品叙事' })
  await documentRow.getByRole('button', { name: /打开 .*详情/ }).click()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('dialog').getByRole('button', { name: '删除文档' }).click()
  await expect(documentRow).toHaveCount(0)
  await page.getByRole('button', { name: '画布', exact: true }).click()
  await expect(linkedNode).toHaveCount(0)
  await page.getByRole('button', { name: '重试保存画布' }).click()
  await expect(page.locator('.canvas-footer')).toContainText('画布已保存')
  await page.reload()
  await expect(restoredNode.locator('textarea')).toHaveValue('删除关联文档后仍可重试保存这段正文。')
  await expect(linkedNode).toHaveCount(0)
  await expect(page.locator('.canvas-footer')).toContainText('1 条连线')
  expect(errors).toEqual([])
})
