import { expect, test } from '@playwright/test'

test('page state boundary exposes recoverable loading, empty, error and permission states', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })

  await page.goto('/?kit=coss&demoState=error')
  await expect(page.locator('.page-state[data-page-state="error"]')).toBeVisible()
  await page.screenshot({ path: 'artifacts/screenshots/page-state-error-coss.png', fullPage: true })
  await expect(page.getByText('首页暂时无法载入')).toBeVisible()
  await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.delayNext('getSnapshot', 700))
  await page.getByRole('button', { name: '重新载入' }).click()
  await expect(page.locator('.page-state[data-page-state="loading"]')).toBeVisible()
  await page.screenshot({ path: 'artifacts/screenshots/phase-three/workspace-loading.png', fullPage: true, animations: 'disabled' })
  await expect(page.locator('.dashboard-coss')).toBeVisible()

  await page.goto('/?kit=daisy&demoState=loading')
  await expect(page.locator('.dashboard-daisy')).toBeVisible({ timeout: 5000 })

  await page.goto('/?kit=heroui&demoState=permission')
  await expect(page.locator('.page-state[data-page-state="permission"]')).toBeVisible()
  await page.screenshot({ path: 'artifacts/screenshots/page-state-permission-heroui.png', fullPage: true })
  await page.getByRole('button', { name: '新建文章', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('alert')).toContainText('只读，无法创建文章')
  await page.getByRole('button', { name: '切换到可编辑工作区' }).click()
  await expect(page.locator('.dashboard-heroui')).toBeVisible()

  await page.goto('/?kit=align')
  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '设置', exact: true }).click()
  await expect(page.locator('.settings-page-align')).toBeVisible()
  await page.getByLabel('设置页面状态').selectOption('empty')
  await expect(page.locator('.page-state[data-page-state="empty"]')).toBeVisible()
  await page.screenshot({ path: 'artifacts/screenshots/page-state-empty-align.png', fullPage: true })
  await expect(page.getByText('设置还没有可展示的数据')).toBeVisible()
  await page.getByRole('button', { name: '创建第一条内容' }).click()
  const createDialog = page.getByRole('dialog', { name: '新建文章' })
  await createDialog.getByLabel('文章标题').fill('状态恢复后的真实文章')
  await createDialog.getByRole('button', { name: '创建并编辑' }).click()
  await expect(page.locator('.editor-align')).toBeVisible()
  await expect(page.getByLabel('文章标题')).toHaveValue('状态恢复后的真实文章')

  expect(errors).toEqual([])
})

test('Dashboard、Projects、Documents、Editor 各自恢复加载与错误状态', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  const pages = [
    { key: 'home', label: '首页', success: (kit: string) => page.locator(`.dashboard-${kit}`) },
    { key: 'projects', label: '我的项目', success: (kit: string) => page.locator(`.projects-page-${kit}`) },
    { key: 'documents', label: '文档', success: (kit: string) => page.locator(`.doc-workspace-${kit}`) },
    { key: 'editor', label: '从一次发布开始：创建可信的产品叙事', success: (kit: string) => page.locator(`.editor-${kit}`) },
  ]
  for (const kit of ['coss', 'align', 'daisy', 'heroui']) {
    for (const target of pages) {
      await page.goto(`/?kit=${kit}&page=${target.key}&demoState=error`)
      await expect(page.locator('.page-state[data-page-state="error"]')).toBeVisible()
      await expect(page.getByText(`${target.label}暂时无法载入`)).toBeVisible()
      await page.screenshot({ path: `artifacts/screenshots/phase-three/error-${target.key}-${kit}.png`, fullPage: true, animations: 'disabled' })
      await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.delayNext('getSnapshot', 250))
      await page.getByRole('button', { name: '重新载入' }).click()
      await expect(page.locator('.page-state[data-page-state="loading"]')).toBeVisible()
      await expect(target.success(kit)).toBeVisible({ timeout: 10000 })
    }
  }
  expect(errors).toEqual([])
})

test('四个核心页面的空态彼此独立，并通过真实创建操作恢复', async ({ page }) => {
  const pages = [
    { key: 'home', returnNav: '首页' },
    { key: 'projects', returnNav: '我的项目' },
    { key: 'documents', returnNav: '文档' },
    { key: 'editor', returnNav: null },
  ] as const
  for (const kit of ['coss', 'align', 'daisy', 'heroui']) {
    for (const target of pages) {
      const name = `真实空态恢复-${target.key}-${kit}`
      await page.goto(`/?kit=${kit}&page=${target.key}&demoState=empty`)
      await expect(page.locator('.page-state[data-page-state="empty"]')).toBeVisible()
      await page.screenshot({ path: `artifacts/screenshots/phase-three/empty-${target.key}-${kit}.png`, fullPage: true, animations: 'disabled' })
      await page.getByRole('button', { name: '创建第一条内容' }).click()

      if (target.key === 'projects') {
        const dialog = page.getByRole('dialog', { name: '创建项目' })
        await dialog.getByLabel('项目名称').fill(name)
        await dialog.getByRole('button', { name: '创建项目' }).click()
        if (kit === 'align') {
          await expect(page.getByRole('complementary', { name: '项目检查器' }).getByRole('heading', { name, exact: true })).toBeVisible()
        } else await expect(page.getByRole('dialog', { name })).toBeVisible()
        await expect(page.locator('.page-state')).toHaveCount(0)
      } else {
        const dialog = page.getByRole('dialog', { name: '新建文章' })
        await dialog.getByLabel('文章标题').fill(name)
        await dialog.getByRole('button', { name: '创建并编辑' }).click()
        await expect(page.locator(`.editor-${kit}`)).toBeVisible()
        await expect(page.getByLabel('文章标题')).toHaveValue(name)
        if (target.returnNav) {
          await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: target.returnNav, exact: true }).click()
          await expect(page.locator('.page-state')).toHaveCount(0)
        }
      }
    }
  }
})

test('只读演示状态仅作用于当前页面，切换页面不会覆盖状态或创建数据', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  for (const kit of ['coss', 'align', 'daisy', 'heroui']) {
    await page.goto(`/?kit=${kit}&page=projects&demoState=permission`)
    await expect(page.locator('.page-state[data-page-state="permission"]')).toBeVisible()
    await page.getByRole('button', { name: '新建文章', exact: true }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('alert')).toContainText('只读，无法创建文章')
    await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '文档', exact: true }).click()
    await expect(page.getByTestId(`documents-${kit}`)).toBeVisible()
    await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '我的项目', exact: true }).click()
    await expect(page.locator('.page-state[data-page-state="permission"]')).toBeVisible()
    await page.getByRole('button', { name: '切换到可编辑工作区' }).click()
    await expect(page.locator(`.projects-page-${kit}`)).toBeVisible()
  }
  expect(errors).toEqual([])
})
