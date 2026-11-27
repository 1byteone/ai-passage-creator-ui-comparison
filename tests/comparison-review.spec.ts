import AxeBuilder from '@axe-core/playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

const kits = ['align', 'coss', 'daisy', 'heroui'] as const
const output = 'artifacts/screenshots/comparison-review'
const legacyUrl = '/?kit=daisy&view=compare&page=compare'

function trackErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('requestfailed', (request) => errors.push(`${request.method()} ${request.url()}`))
  page.on('response', (response) => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`) })
  return errors
}

test('对照页按剩余宽度排列，折叠后切换四套方案并可打开移动导航', async ({ page }) => {
  const errors = trackErrors(page)
  await mkdir(output, { recursive: true })
  await page.setViewportSize({ width: 1344, height: 896 })
  await page.goto(legacyUrl)
  const sidebar = page.locator('#workspace-sidebar')
  const cards = page.locator('.comparison-card')
  const picker = page.getByRole('combobox', { name: '切换 UI 方案' })
  const columns = () => page.locator('.comparison-cards').evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length)
  await expect(cards).toHaveCount(4)
  await expect.poll(columns).toBe(2)
  await page.getByRole('button', { name: '收起侧栏' }).click()
  for (const kit of kits) {
    await picker.selectOption(kit)
    await expect(page.locator('html')).toHaveAttribute('data-kit', kit)
    await expect(page.getByRole('button', { name: '展开侧栏' })).toHaveAttribute('aria-expanded', 'false')
    await expect.poll(() => sidebar.evaluate((element) => Math.round(element.getBoundingClientRect().width))).toBe(80)
    await expect.poll(columns).toBe(4)
    await expect(page.getByTestId(`kit-preview-${kit}`).getByText('当前方案', { exact: true })).toBeVisible()
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 1344)
    expect(await cards.evaluateAll((nodes) => nodes.every((node) => node.scrollWidth <= node.clientWidth + 1))).toBe(true)
    if (kit === 'align') {
      await expect(page.locator('.comparison-cards')).toHaveAttribute('aria-busy', 'false')
      await page.screenshot({ path: `${output}/align-collapsed.png`, fullPage: true, animations: 'disabled' })
      await page.getByRole('button', { name: '展开侧栏' }).click()
      await expect.poll(columns).toBe(2)
      await expect.poll(() => sidebar.evaluate((element) => Math.round(element.getBoundingClientRect().width))).toBe(260)
      await page.screenshot({ path: `${output}/align-expanded.png`, fullPage: true, animations: 'disabled' })
      await page.getByRole('button', { name: '收起侧栏' }).click()
    }
  }
  await page.getByRole('button', { name: '切换暗色主题' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.screenshot({ path: `${output}/heroui-dark-collapsed.png`, fullPage: true, animations: 'disabled' })
  await page.getByRole('button', { name: '切换亮色主题' }).click()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(columns).toBe(1)
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
  await expect(sidebar).toHaveAttribute('inert', '')
  await page.getByRole('button', { name: '打开导航' }).click()
  await expect(sidebar).toBeInViewport()
  await expect(sidebar.getByText('灵犀工作区')).toBeVisible()
  await picker.selectOption('daisy')
  await expect(sidebar.getByRole('button', { name: '方案对照与说明' })).toBeVisible()
  await page.getByRole('button', { name: '关闭导航' }).click()
  await expect(sidebar).not.toBeInViewport()
  await page.screenshot({ path: `${output}/daisy-mobile.png`, fullPage: true, animations: 'disabled' })
  await page.setViewportSize({ width: 1344, height: 896 })
  await expect.poll(() => sidebar.evaluate((element) => Math.round(element.getBoundingClientRect().width))).toBe(80)
  expect(errors).toEqual([])
})

test('对照页共享查询结果及失败恢复，顶栏进入真实文档搜索', async ({ page }) => {
  const errors = trackErrors(page)
  await page.goto(legacyUrl)
  const results = page.getByRole('button', { name: /打开文章：.*可信的产品叙事/ })
  const search = page.getByRole('textbox', { name: '搜索四套方案的文档' })
  await expect(page.locator('.comparison-cards')).toHaveAttribute('aria-busy', 'false')
  await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.failNext('queryDocuments', '模拟对照页查询失败'))
  await search.fill('可信的产品叙事')
  await expect(page.getByRole('alert')).toHaveText('模拟对照页查询失败')
  await expect(results).toHaveCount(0)
  await page.getByRole('button', { name: '重试查询' }).click()
  await expect(results).toHaveCount(4)
  const status = page.getByRole('combobox', { name: '按文档状态筛选' })
  await status.selectOption('archived')
  await expect(page.getByText('没有匹配的文章')).toHaveCount(4)
  await status.selectOption('all')
  await expect(results).toHaveCount(4)
  await page.getByRole('button', { name: '查找文档', exact: true }).press('Enter')
  const documentSearch = page.getByRole('textbox', { name: '搜索文章', exact: true })
  await expect(documentSearch).toBeFocused()
  await documentSearch.fill('可信的产品叙事')
  await expect(page.getByRole('button', { name: /打开 .*可信的产品叙事.*详情/ })).toBeVisible()
  await expect(page.locator('[data-testid="documents-daisy"] .doc-pagination')).toContainText('共 1 条')
  expect(errors).toEqual([])
})

test('对照页新建表单按方案呈现，取消保留状态，创建后刷新恢复', async ({ page }) => {
  const errors = trackErrors(page)
  await page.goto(legacyUrl)
  const search = page.getByRole('textbox', { name: '搜索四套方案的文档' })
  await search.fill('可信的产品叙事')
  await expect(page.getByRole('button', { name: /打开文章：.*可信的产品叙事/ })).toHaveCount(4)
  const alignCreate = page.getByTestId('kit-preview-align').getByRole('button', { name: '新建文章' })
  await alignCreate.click()
  const dialog = page.getByRole('dialog', { name: '新建文章' })
  await expect(dialog).toHaveAttribute('data-ui-overlay', 'align')
  await expect(page.locator('html')).toHaveAttribute('data-kit', 'daisy')
  await expect(dialog.getByRole('textbox', { name: '文章标题' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(alignCreate).toBeFocused()
  await expect(search).toHaveValue('可信的产品叙事')
  await expect(page.locator('html')).toHaveAttribute('data-kit', 'daisy')

  await page.getByTestId('kit-preview-heroui').getByRole('button', { name: '新建文章' }).click()
  await expect(dialog).toHaveAttribute('data-ui-overlay', 'heroui')
  await dialog.getByRole('button', { name: '创建并编辑' }).click()
  await expect(dialog.getByText('文章标题不能为空。')).toBeVisible()
  const title = '对照工作区验收文章'
  await dialog.getByRole('textbox', { name: '文章标题' }).fill(title)
  await dialog.getByRole('button', { name: '创建并编辑' }).click()
  await expect(page.locator('.ProseMirror')).toBeVisible()
  await expect(page.getByRole('textbox', { name: '文章标题' })).toHaveValue(title)
  await expect(page.locator('html')).toHaveAttribute('data-kit', 'heroui')
  await expect(page).toHaveURL(/documentId=/)
  await page.reload()
  await expect(page.getByRole('textbox', { name: '文章标题' })).toHaveValue(title)
  expect(errors).toEqual([])
})

test('对照页四套外壳、亮暗主题和两个场景的 axe 回归', async ({ page }) => {
  test.setTimeout(120_000)
  const errors = trackErrors(page)
  const scans = []
  await mkdir(output, { recursive: true })
  await page.setViewportSize({ width: 1344, height: 896 })
  await page.goto(legacyUrl)
  const scenes = [{ name: '文档列表', id: 'documents' }, { name: '创作表单', id: 'form' }]
  const picker = page.getByRole('combobox', { name: '切换 UI 方案' })
  for (const kit of kits) {
    await picker.selectOption(kit)
    await expect(page.locator('html')).toHaveAttribute('data-kit', kit)
    const sidebar = page.locator('#workspace-sidebar')
    const identity = await sidebar.getByText('个人工作区', { exact: true }).boundingBox()
    const create = await sidebar.getByRole('button', { name: '开始创作' }).boundingBox()
    expect(identity).not.toBeNull()
    expect(create).not.toBeNull()
    expect(identity!.y + identity!.height).toBeLessThan(create!.y)
    for (const theme of ['light', 'dark'] as const) {
      const html = page.locator('html')
      if (await html.getAttribute('data-theme') !== theme) {
        await page.getByRole('button', { name: theme === 'light' ? '切换亮色主题' : '切换暗色主题' }).click()
      }
      await expect(html).toHaveAttribute('data-theme', theme)
      for (const scene of scenes) {
        const tab = page.getByRole('button', { name: scene.name, exact: true })
        await tab.click()
        await expect(tab).toHaveAttribute('aria-pressed', 'true')
        const cards = page.locator('.comparison-cards')
        await expect(cards).toHaveAttribute('aria-busy', 'false')
        if (scene.id === 'documents') await expect(cards.getByRole('button', { name: /打开文章：/ })).toHaveCount(12)
        await page.mouse.move(0, 0)
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
        scans.push({ kit, theme, scene: scene.id, violations: violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })) })) })
        if (kit === 'heroui') await page.screenshot({ path: `${output}/heroui-${theme}-${scene.id}.png`, fullPage: true, animations: 'disabled' })
      }
    }
  }
  await writeFile(`${output}/axe-comparison.json`, JSON.stringify(scans, null, 2))
  expect(scans).toHaveLength(16)
  expect(scans.filter(({ violations }) => violations.length)).toEqual([])
  expect(errors).toEqual([])
})
