import { mkdir } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

const screenshots = 'artifacts/playwright/daisy-hero-workflow/screenshots'

test('HeroUI projects resume drafts and expose the full document list', async ({ page }) => {
  const projectName = '品牌内容中心'
  const draftTitle = '把客户访谈记录整理成团队可以继续编辑和核对证据的产品发布稿'
  const finishedTitle = '构建可持续的编辑日历'

  await page.goto('/?kit=heroui&page=projects')
  const projectButton = (name: string) => page.getByRole('button', { name: new RegExp(`${name}.*查看详情`) })
  await expect(projectButton(projectName)).toBeVisible()

  await page.getByRole('button', { name: '新建文章', exact: true }).click()
  const createDialog = page.getByRole('dialog', { name: '新建文章' })
  await createDialog.getByLabel('文章标题').fill(draftTitle)
  await createDialog.getByLabel('所属项目').selectOption({ label: projectName })
  await createDialog.getByRole('button', { name: '创建并编辑' }).click()
  await expect(page).toHaveURL(/documentId=[^&]+/)
  await expect(page.getByRole('textbox', { name: '文章标题' })).toHaveValue(draftTitle)
  const draftId = new URL(page.url()).searchParams.get('documentId')

  await page.goto('/?kit=heroui&page=projects')
  await page.setViewportSize({ width: 390, height: 844 })
  await projectButton(projectName).click()
  const detail = page.getByRole('dialog', { name: projectName })
  const writing = detail.getByRole('tab', { name: '待续写' })
  const all = detail.getByRole('tab', { name: '全部文档' })
  const draft = detail.getByRole('button', { name: `继续写作：${draftTitle}` })
  const finished = detail.getByRole('button', { name: `打开文档：${finishedTitle}` })
  const items = detail.getByRole('listitem')

  await expect(writing).toHaveAttribute('aria-selected', 'true')
  await expect(items.first().getByRole('button')).toHaveAccessibleName(`继续写作：${draftTitle}`)
  await expect(items.first()).toContainText('草稿')
  await expect(items.first().locator('time')).toHaveAttribute('datetime', /T/)
  await expect(finished).toHaveCount(0)
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
  await expect(detail.locator('.workspace-overlay-body')).toHaveJSProperty('scrollWidth', await detail.locator('.workspace-overlay-body').evaluate((body) => body.clientWidth))
  await mkdir(screenshots, { recursive: true })
  await page.screenshot({ path: `${screenshots}/heroui-project-writing-390.png`, animations: 'disabled' })

  await writing.press('ArrowRight')
  await expect(all).toHaveAttribute('aria-selected', 'true')
  await expect(items).toHaveCount(9)
  await expect(finished).toBeVisible()
  await page.screenshot({ path: `${screenshots}/heroui-project-all-390.png`, animations: 'disabled' })

  await detail.getByRole('button', { name: '关闭详情' }).click()
  await projectButton('产品与增长').click()
  const otherProject = page.getByRole('dialog', { name: '产品与增长' })
  await expect(otherProject.getByRole('tab', { name: '待续写' })).toHaveAttribute('aria-selected', 'true')
  await expect(otherProject.getByText(draftTitle, { exact: true })).toHaveCount(0)
  await otherProject.getByRole('button', { name: '关闭详情' }).click()

  await projectButton(projectName).click()
  await expect(writing).toHaveAttribute('aria-selected', 'true')
  await draft.click()
  await expect.poll(() => new URL(page.url()).searchParams.get('documentId')).toBe(draftId)
  await expect(page.getByRole('textbox', { name: '文章标题' })).toHaveValue(draftTitle)
})
