import { mkdir } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

const kits = ['coss', 'align', 'daisy', 'heroui'] as const
const screenshots = 'artifacts/screenshots/secondary-pages'

async function openNav(page: import('@playwright/test').Page, label: string) {
  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: label, exact: true }).click()
}

test('secondary pages expose distinct kit-owned layouts', async ({ page }) => {
  await mkdir(screenshots, { recursive: true })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })

  for (const kit of kits) {
    await page.goto(`/?kit=${kit}`)
    await expect(page.locator(`.dashboard-${kit}`)).toBeVisible()

    await page.getByRole('button', { name: '开始创作' }).first().click()
    await expect(page.locator(`.studio-page-${kit}`)).toBeVisible()
    await expect(page.locator(kit === 'coss' ? '.wizard-progress-coss' : kit === 'align' ? '.align-wizard-progress progress' : kit === 'daisy' ? '.wizard-daisy-steps' : '.wizard-hero-tabs')).toBeVisible()
    await page.screenshot({ path: `${screenshots}/studio-${kit}.png`, fullPage: true })
    await openNav(page, '模板')

    await expect(page.locator(`.library-page-${kit}`)).toBeVisible()
    await expect(page.locator(kit === 'coss' ? '.library-registry' : kit === 'align' ? '.library-review-board' : kit === 'daisy' ? '.library-daisy-list' : '.library-hero-grid')).toBeVisible()
    await page.screenshot({ path: `${screenshots}/templates-${kit}.png`, fullPage: true })

    await openNav(page, 'AI 智能体')
    await expect(page.locator(`.agent-page-${kit}`)).toBeVisible()
    await expect(page.locator(kit === 'coss' ? '.agent-registry' : kit === 'align' ? '.agent-inspection-board' : kit === 'daisy' ? '.agent-daisy-board' : '.agent-hero-grid')).toBeVisible()
    await page.screenshot({ path: `${screenshots}/agents-${kit}.png`, fullPage: true })

    await openNav(page, '知识库')
    await expect(page.locator(`.knowledge-page-${kit}`)).toBeVisible()
    await page.screenshot({ path: `${screenshots}/knowledge-${kit}.png`, fullPage: true })

    await openNav(page, '历史记录')
    await expect(page.locator(`.history-page-${kit}`)).toBeVisible()
    await page.screenshot({ path: `${screenshots}/history-${kit}.png`, fullPage: true })

    await openNav(page, '设置')
    await expect(page.locator(`.settings-page-${kit}`)).toBeVisible()
    await page.screenshot({ path: `${screenshots}/settings-${kit}.png`, fullPage: true })

    await openNav(page, '画布')
    await expect(page.locator(`.canvas-page-${kit}`)).toBeVisible()
    await expect(page.locator(`.canvas-toolbar.canvas-toolbar-${kit}`)).toBeVisible()
    await page.screenshot({ path: `${screenshots}/canvas-${kit}.png`, fullPage: true })
  }

  expect(errors).toEqual([])
})

test('secondary catalog and run controls fit a 390px viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const route of ['templates', 'prompts']) {
    await page.goto(`/?kit=daisy&page=${route}`)
    const library = page.locator('.library-page-daisy')
    const row = library.locator('.library-menu-row').first()
    await expect(row).toBeVisible()
    const layout = await row.evaluate((element) => {
      const copy = element.querySelector('.library-menu-copy')!.getBoundingClientRect()
      const actions = element.querySelector('.library-record-actions')!.getBoundingClientRect()
      const search = document.querySelector('.library-tools .search-field')!
      const icon = search.querySelector('svg')!.getBoundingClientRect()
      const input = search.querySelector('input')!.getBoundingClientRect()
      return { copyBottom: copy.bottom, actionsTop: actions.top, iconRight: icon.right, inputLeft: input.left, iconTop: icon.top, inputTop: input.top }
    })
    expect(layout.copyBottom).toBeLessThan(layout.actionsTop)
    expect(layout.iconRight).toBeLessThan(layout.inputLeft)
    expect(Math.abs(layout.iconTop - layout.inputTop)).toBeLessThan(3)
  }

  await page.goto('/?kit=coss&page=agents')
  const table = page.getByRole('table', { name: 'Coss UI 智能体执行表格' })
  const row = table.getByRole('row').filter({ hasText: '从用户反馈中形成可验证选题' })
  await expect(row.getByRole('button')).toHaveCount(1)
  const run = row.getByRole('button')
  await expect(run).toBeInViewport({ ratio: 1 })
  await expect(row.getByRole('cell', { name: '执行失败 50%' })).toBeInViewport({ ratio: 1 })
  const overflow = await table.evaluate((element) => element.parentElement!.scrollWidth - element.parentElement!.clientWidth)
  expect(overflow).toBe(0)
  await run.focus()
  await page.keyboard.press('Enter')
  await expect(run).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('.agent-coss-inspector')).toContainText('缺少可引用的访谈样本')
})

test('引用定位到正确的资料片段，并提示已删除的资料或片段', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const kit of kits) {
    const url = `/?kit=${kit}&page=knowledge&kb=kb-brand`
    await page.goto(`${url}&source=src-tone&chunk=1`)
    const reference = page.locator('[data-active-source="src-tone"] [data-cited="true"]')
    await expect(reference).toHaveText('避免绝对化承诺；说明适用范围与已知限制。')

    await page.goto(`${url}&source=src-tone&chunk=99`)
    await expect(page.getByRole('status').filter({ hasText: '原资料已不可用' })).toBeVisible()

    await page.goto(`${url}&source=deleted-source&chunk=0`)
    await expect(page.getByRole('status').filter({ hasText: '原资料已不可用' })).toBeVisible()
    await expect(reference).toHaveCount(0)
  }
})
