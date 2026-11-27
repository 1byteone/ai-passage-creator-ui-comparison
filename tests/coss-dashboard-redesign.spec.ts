import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const screenshots = 'artifacts/screenshots/workspace-redesign/after'

test('Coss 首页先展示文档，键盘打开真实文章，窄屏保留文档状态', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('requestfailed', (request) => errors.push(`${request.url()}: ${request.failure()?.errorText}`))
  page.on('response', (response) => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`) })

  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto('/?kit=coss&page=home')
  const dashboard = page.locator('.dashboard-coss')
  const table = dashboard.getByRole('table', { name: '最近编辑文档' })
  const document = dashboard.getByTestId('dashboard-recent-document').first()
  const projects = dashboard.getByRole('region', { name: '我的项目' })
  const activity = dashboard.getByRole('region', { name: /近 7 天更新/ })
  await expect(dashboard.getByRole('heading', { level: 1, name: '最近编辑' })).toBeVisible()
  await expect(table).toHaveAttribute('data-slot', 'table')
  await expect(document).toHaveAttribute('data-slot', 'button')
  await expect(document).toBeInViewport({ ratio: 1 })
  await expect(activity.getByRole('meter')).toHaveCount(7)
  expect((await document.boundingBox())!.y).toBeLessThan(230)
  expect((await projects.boundingBox())!.x).toBeGreaterThan((await table.boundingBox())!.x + (await table.boundingBox())!.width)
  await page.screenshot({ path: `${screenshots}/coss-home-desktop.png`, animations: 'disabled' })

  await page.getByRole('button', { name: '切换暗色主题' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  expect((await new AxeBuilder({ page }).include('.dashboard-coss').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations).toEqual([])
  await page.screenshot({ path: `${screenshots}/coss-home-dark.png`, animations: 'disabled' })
  await page.getByRole('button', { name: '切换亮色主题' }).click()

  for (const [width, height, name] of [[1024, 768, 'tablet'], [390, 844, 'mobile']] as const) {
    await page.setViewportSize({ width, height })
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', width)
    await expect(document).toBeInViewport({ ratio: 1 })
    await expect(table.getByRole('columnheader', { name: '状态' })).toBeVisible()
    expect((await projects.boundingBox())!.y).toBeGreaterThan((await table.boundingBox())!.y + (await table.boundingBox())!.height)
    expect((await activity.boundingBox())!.y).toBeGreaterThan((await projects.boundingBox())!.y)
    await page.screenshot({ path: `${screenshots}/coss-home-${name}.png`, animations: 'disabled' })
  }

  await dashboard.getByRole('button', { name: '全部文档' }).focus()
  await page.keyboard.press('Tab')
  await expect(dashboard.getByRole('button', { name: '新建文档' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(document).toBeFocused()
  await page.screenshot({ path: `${screenshots}/coss-home-keyboard.png`, animations: 'disabled' })
  const title = await document.locator('span').first().evaluate((element) => element.firstChild?.textContent)
  await page.keyboard.press('Enter')
  await expect(page.locator('.ProseMirror')).toBeVisible()
  await expect(page.getByLabel('文章标题')).toHaveValue(title!)
  expect(errors).toEqual([])
})

test('Coss 从首页创建空白文档，刷新后列表与计数读取持久化数据', async ({ page }) => {
  const title = '首页创建后的真实文档'
  await page.goto('/?kit=coss&page=home')
  const footer = page.locator('.coss-document-footer')
  await expect(footer).toContainText(/\d+ 篇文档/)
  const originalCount = Number(await footer.locator('strong').textContent())
  await page.getByTestId('dashboard-create-blank').click()
  const dialog = page.getByRole('dialog', { name: '新建文章' })
  await dialog.getByLabel('文章标题').fill(title)
  await dialog.getByRole('button', { name: '创建并编辑' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.locator('.ProseMirror')).toBeVisible()
  await expect(page.getByRole('main').getByLabel('文章标题')).toHaveValue(title)
  await page.goto('/?kit=coss&page=home')
  await page.reload()
  await expect(page.getByTestId('dashboard-recent-document').first()).toContainText(title)
  await expect(footer).toContainText(`${originalCount + 1} 篇文档`)
})
