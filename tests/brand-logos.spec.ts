import { expect, test, type Page } from '@playwright/test'
import { mkdir } from 'node:fs/promises'

const kits = ['coss', 'align', 'daisy', 'heroui'] as const
const screenshots = 'artifacts/screenshots/brand-logos'
const preferenceKey = 'lingxi-brand-logos'

function monitor(page: Page) {
  const problems: string[] = []
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()) })
  page.on('requestfailed', (request) => {
    if (request.failure()?.errorText !== 'net::ERR_ABORTED') problems.push(request.url())
  })
  page.on('response', (response) => { if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`) })
  return problems
}

test('四套方案全部 68 款标志可应用，切换与刷新分别恢复选择', async ({ page }) => {
  const problems = monitor(page)
  await mkdir(screenshots, { recursive: true })
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto('/?kit=coss&page=home')
  const current = page.locator('[data-brand-logo]')
  const switchKit = page.getByRole('combobox', { name: '切换 UI 方案' })
  const trigger = page.getByRole('button', { name: '切换品牌标志' })
  const dialog = page.getByRole('dialog', { name: '切换品牌标志' })
  const finalChoices: Record<string, string> = {}

  for (const [kitIndex, kit] of kits.entries()) {
    await switchKit.selectOption(kit)
    await expect(current).toHaveAttribute('data-brand-logo', `${kit}-lingxi-01`)
    await trigger.click()
    await expect(dialog).toBeVisible()
    for (const { region, family, count } of [
      { region: '灵犀标志', family: 'lingxi', count: 8 },
      { region: '图形标志', family: 'graphic', count: 8 },
      { region: '品牌主标', family: 'primary', count: 1 },
    ]) {
      const options = dialog.getByRole('region', { name: region }).getByRole('button')
      await expect(options).toHaveCount(count)
      await expect.poll(() => options.locator('img').evaluateAll((images: HTMLImageElement[]) =>
        images.every((img) => img.complete && img.naturalWidth === 128 && img.naturalHeight === 128)
      )).toBe(true)
      for (let i = 0; i < count; i++) {
        const id = `${kit}-${family}-${String(i + 1).padStart(2, '0')}`
        const option = options.nth(i)
        await expect(option).toHaveAttribute('data-brand-option', id)
        await option.click()
        await expect(option).toHaveAttribute('aria-pressed', 'true')
        await expect(current).toHaveAttribute('data-brand-logo', id)
        await expect(page.locator('#brand-favicon')).toHaveAttribute('href', `/brand-logos/${id}.png`)
      }
    }
    const chosen = kitIndex % 2 === 0 ? `${kit}-primary-01` : `${kit}-graphic-0${kitIndex + 3}`
    await dialog.locator(`[data-brand-option="${chosen}"]`).click()
    finalChoices[kit] = chosen
    await page.screenshot({ path: `${screenshots}/picker-${kit}-1440.png`, animations: 'disabled' })
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()
    await page.screenshot({ path: `${screenshots}/workspace-${kit}-1440.png`, animations: 'disabled' })
  }
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), preferenceKey)).toEqual(finalChoices)
  await page.reload()
  for (const kit of kits) {
    await switchKit.selectOption(kit)
    await expect(current).toHaveAttribute('data-brand-logo', finalChoices[kit])
    await expect(page.locator('#brand-favicon')).toHaveAttribute('href', `/brand-logos/${finalChoices[kit]}.png`)
  }
  expect(problems).toEqual([])
})

for (const kit of kits) {
  test(`${kit} 的 390px 移动设置可以选择并保留标志`, async ({ page }) => {
    const problems = monitor(page)
    await mkdir(screenshots, { recursive: true })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`/?kit=${kit}&page=settings`)
    await page.getByRole('button', { name: '切换暗色主题' }).click()
    const settingsTrigger = page.getByRole('button', { name: '选择标志' })
    await settingsTrigger.click()
    const dialog = page.getByRole('dialog', { name: '切换品牌标志' })
    const option = dialog.locator(`[data-brand-option="${kit}-primary-01"]`)
    await option.focus()
    await expect(option).toBeInViewport({ ratio: 1 })
    await page.keyboard.press('Enter')
    await expect(option).toHaveAttribute('aria-pressed', 'true')
    const geometry = await dialog.evaluate((el) => ({ content: el.scrollWidth, width: el.clientWidth }))
    expect(geometry.content).toBeLessThanOrEqual(geometry.width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    const background = await dialog.evaluate((el) => getComputedStyle(el).backgroundColor)
    const red = Number(background.match(/\d+/)?.[0])
    expect(red).toBeLessThan(100)
    await page.screenshot({ path: `${screenshots}/picker-${kit}-390-dark.png`, animations: 'disabled' })
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(settingsTrigger).toBeFocused()
    await page.reload()
    await page.getByRole('button', { name: '打开导航' }).click()
    await expect(page.locator('[data-brand-logo]')).toHaveAttribute('data-brand-logo', `${kit}-primary-01`)
    await page.getByRole('button', { name: '切换品牌标志' }).click()
    await expect(option).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: '切换品牌标志' })).toBeFocused()
    expect(problems).toEqual([])
  })
}

test('忽略错配的历史设置并在写入失败时保留前一次选中项', async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, JSON.stringify({ align: 'coss-lingxi-08' })), preferenceKey)
  await page.goto('/?kit=align&page=home')
  await expect(page.locator('[data-brand-logo]')).toHaveAttribute('data-brand-logo', 'align-lingxi-01')
  await page.getByRole('button', { name: '切换品牌标志' }).click()
  await page.evaluate((key) => {
    const existing = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, value) {
      if (name === key) {
        Storage.prototype.setItem = existing
        throw new DOMException('Simulated storage write failure', 'QuotaExceededError')
      }
      existing.call(this, name, value)
    }
  }, preferenceKey)
  const dialog = page.getByRole('dialog', { name: '切换品牌标志' })
  const next = dialog.getByRole('button', { name: '柔角羽笔' })
  await next.click()
  await expect(dialog.getByRole('alert')).toContainText('无法保存品牌标志')
  await expect(next).toHaveAttribute('aria-pressed', 'false')
  await next.click()
  await expect(next).toHaveAttribute('aria-pressed', 'true')
  await expect(dialog.getByRole('status')).toContainText('柔角羽笔')
})
