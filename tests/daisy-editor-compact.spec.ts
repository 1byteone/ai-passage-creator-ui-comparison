import { mkdir } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

test('daisyUI 窄屏目录跳转与编辑命令', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => localStorage.setItem('lingxi-theme', 'dark'))
  await page.goto('/?kit=daisy&page=editor&documentId=doc-001')

  const editor = page.locator('.ProseMirror')
  const outline = page.getByRole('navigation', { name: '文章章节' })
  const outlineToggle = page.locator('.daisy-outline-disclosure > summary')
  await expect(editor).toBeVisible()
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
  await expect(outline).toBeHidden()

  await outlineToggle.press('Enter')
  await outline.getByRole('button', { name: '编辑检查清单' }).click()
  await expect(outline).toBeHidden()
  await expect(editor).toBeFocused()

  const format = page.getByRole('combobox', { name: '段落格式' })
  await expect(format).toHaveValue('h2')
  await format.selectOption('h3')
  await expect(editor.getByRole('heading', { level: 3, name: '编辑检查清单' })).toBeVisible()

  const more = page.getByLabel('更多编辑命令')
  const list = page.getByRole('button', { name: '无序列表', exact: true })
  await more.press('Enter')
  await page.keyboard.press('Tab')
  await expect(list).toBeFocused()

  const screenshots = 'artifacts/playwright/daisy-hero-workflow/screenshots'
  await mkdir(screenshots, { recursive: true })
  await page.screenshot({ path: `${screenshots}/daisy-editor-dark-390-commands.png` })

  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
  await expect(more).toBeFocused()

  await more.press('Enter')
  await page.getByRole('button', { name: '分隔线', exact: true }).click()
  const divider = editor.locator('hr')
  await expect(divider).toHaveCount(1)
  await expect(list).toBeHidden()
  await page.getByRole('button', { name: '撤销', exact: true }).click()
  await expect(divider).toHaveCount(0)
  await page.getByRole('button', { name: '重做', exact: true }).click()
  await expect(divider).toHaveCount(1)

  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: `${screenshots}/daisy-editor-dark-390.png` })
  expect(errors).toEqual([])
})
