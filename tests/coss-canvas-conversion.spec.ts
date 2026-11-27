import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const screenshots = 'artifacts/screenshots/coss-materials-workflow'

async function expectCanvasNodesNotToOverlap(page: import('@playwright/test').Page) {
  const boxes = await page.locator('.canvas-node').evaluateAll((elements) => elements.map((element) => {
    const { x, y, width, height } = element.getBoundingClientRect()
    return { x, y, width, height }
  }))

  for (let leftIndex = 0; leftIndex < boxes.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < boxes.length; rightIndex += 1) {
      const left = boxes[leftIndex]
      const right = boxes[rightIndex]
      const overlap = left.x < right.x + right.width
        && left.x + left.width > right.x
        && left.y < right.y + right.height
        && left.y + left.height > right.y
      expect(overlap, `画布节点 ${leftIndex + 1} 与 ${rightIndex + 1} 不应重叠`).toBe(false)
    }
  }
}

test('Coss 从节点选集按顺序转稿，写入失败可在窄屏重试', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('requestfailed', (request) => {
    if (request.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(`${request.url()} ${request.failure()?.errorText}`)
  })
  page.on('response', (response) => { if (response.status() >= 400) errors.push(`${response.url()} ${response.status()}`) })

  const textTitle = '读者的实际问题'
  const outlineTitle = '从问题到行动'
  const textBody = '先向读者说明资料的采集时间和来源。'
  const outlineBody = '核对证据后，发送一份可审阅的摘要。'
  const title = '画布转入的项目稿'
  const projectId = 'project-editorial'

  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto('/?kit=coss&page=canvas')
  const selection = page.getByRole('region', { name: '节点选集' })
  const openConversion = selection.getByRole('button', { name: '转换成文章' })
  await expect(openConversion).toBeDisabled()
  await page.getByRole('button', { name: '新增节点', exact: true }).click()
  await page.getByLabel('文字节点标题', { exact: true }).fill(textTitle)
  await page.getByLabel(`${textTitle}内容`, { exact: true }).fill(textBody)
  await expect(page.locator('.canvas-footer').getByRole('status')).toHaveText('画布已保存')
  await page.getByRole('button', { name: '大纲', exact: true }).click()
  await page.getByLabel('大纲节点标题', { exact: true }).fill(outlineTitle)
  await page.getByLabel(`${outlineTitle}内容`, { exact: true }).fill(outlineBody)
  await expect(page.locator('.canvas-footer').getByRole('status')).toHaveText('画布已保存')
  await expectCanvasNodesNotToOverlap(page)
  await page.reload()
  await expect(openConversion).toBeDisabled()

  const textCheckbox = selection.getByRole('checkbox', { name: textTitle, exact: true })
  const outlineCheckbox = selection.getByRole('checkbox', { name: outlineTitle, exact: true })
  await textCheckbox.focus()
  await page.keyboard.press('Space')
  await expect(textCheckbox).toBeChecked()
  await outlineCheckbox.check()
  await expect(selection).toContainText('2 个节点已选中')
  await page.screenshot({ path: `${screenshots}/canvas-selection-1440.png`, animations: 'disabled' })

  await openConversion.click()
  const dialog = page.getByRole('dialog', { name: '转为项目稿件' })
  await expect(dialog.getByLabel('第 1 节标题')).toHaveValue(textTitle)
  await expect(dialog.getByLabel('第 1 节内容')).toHaveValue(textBody)
  await expect(dialog.getByLabel('第 2 节标题')).toHaveValue(outlineTitle)
  await expect(dialog.getByLabel('第 2 节内容')).toHaveValue(outlineBody)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(openConversion).toBeFocused()

  await page.evaluate(() => { localStorage.setItem('lingxi-theme', 'dark'); location.reload() })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.setViewportSize({ width: 390, height: 844 })
  const selectionAfterReload = page.getByRole('region', { name: '节点选集' })
  const reopenedConversion = selectionAfterReload.getByRole('button', { name: '转换成文章' })
  await selectionAfterReload.getByRole('checkbox', { name: textTitle, exact: true }).check()
  await selectionAfterReload.getByRole('checkbox', { name: outlineTitle, exact: true }).check()
  await reopenedConversion.click()
  const { violations } = await new AxeBuilder({ page }).include('.coss-overlay-panel').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations.map(({ id }) => id)).toEqual([])
  await page.screenshot({ path: `${screenshots}/canvas-conversion-dark-390.png`, animations: 'disabled' })
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(reopenedConversion).toBeFocused()

  await page.setViewportSize({ width: 390, height: 844 })
  await openConversion.click()
  await dialog.getByLabel('所属项目').selectOption(projectId)
  await dialog.getByLabel('文章标题').fill(title)
  await dialog.getByRole('button', { name: '上移第 2 节' }).click()
  await expect(dialog.getByLabel('第 1 节标题')).toHaveValue(outlineTitle)
  await expect(dialog.getByLabel('第 2 节标题')).toHaveValue(textTitle)
  await page.evaluate(() => window.__LINGXI_TEST_HOOKS__?.failNext('updateDocument', '转稿验收用版本写入失败'))
  const createDraft = dialog.getByRole('button', { name: '创建并打开稿件' })
  await createDraft.click()
  await expect(dialog.getByRole('alert')).toHaveText('转稿验收用版本写入失败')
  await expect(dialog.getByRole('alert')).toBeInViewport({ ratio: 1 })
  await expect(createDraft).toBeInViewport({ ratio: 1 })
  const viewport = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }))
  expect(viewport.scroll).toBeLessThanOrEqual(viewport.client)
  await page.screenshot({ path: `${screenshots}/canvas-conversion-error-390.png`, animations: 'disabled' })
  await createDraft.click()

  await expect(page).toHaveURL(/[?&]page=editor(?:&|$)/)
  const documentId = new URL(page.url()).searchParams.get('documentId')
  expect(documentId).toBeTruthy()
  const editor = page.locator('.ProseMirror')
  await expect(editor.locator('h2')).toHaveText([outlineTitle, textTitle])
  await expect(editor).toContainText(outlineBody)
  await expect(editor).toContainText(textBody)
  await page.reload()
  await expect(editor.locator('h2')).toHaveText([outlineTitle, textTitle])
  expect(new URL(page.url()).searchParams.get('documentId')).toBe(documentId)

  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto('/?kit=coss&page=documents')
  const draft = page.getByRole('row').filter({ has: page.locator(`[data-document-id="${documentId}"]`) })
  await expect(draft).toContainText(title)
  await expect(draft).toContainText('品牌内容中心')
  await page.goto('/?kit=coss&page=settings')
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 JSON' }).click()
  const backup = JSON.parse(await readFile((await (await downloadPromise).path())!, 'utf8'))
  expect(backup.documents.filter((document: { title: string }) => document.title === title))
    .toEqual([expect.objectContaining({ id: documentId, projectId, version: 1 })])
  expect(backup.versions.filter((version: { documentId: string }) => version.documentId === documentId))
    .toEqual([expect.objectContaining({ note: '从创作画布转入' })])
  expect(errors).toEqual([])
})
