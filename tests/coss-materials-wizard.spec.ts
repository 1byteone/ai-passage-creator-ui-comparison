import { expect, test, type Page } from '@playwright/test'

const promptName = '编辑审阅清单'
const promptText = '逐段检查主张、证据与推理。保留作者原意，标出缺少来源、适用范围和下一步行动。不要替作者虚构资料。'
const templateName = '产品发布稿'
const templateSection = '用户遇到的问题'
const projectId = 'project-editorial'

async function applySource(page: Page, route: 'templates' | 'prompts', sourceName: string) {
  await page.goto(`/?kit=coss&page=${route}`)
  const table = page.getByRole('table', { name: route === 'templates' ? '模板目录' : '提示词目录' })
  const row = table.getByRole('row').filter({ hasText: sourceName })
  const previewButton = row.getByRole('button', { name: new RegExp(sourceName) }).first()
  const applyButton = row.getByRole('button', { name: '应用', exact: true })
  await expect(previewButton).toBeInViewport({ ratio: 1 })
  await expect(applyButton).toBeInViewport({ ratio: 1 })
  expect(await table.evaluate((element) => {
    const container = element.parentElement!
    return container.scrollWidth - container.clientWidth
  })).toBe(0)
  await previewButton.click()
  const preview = page.getByRole('dialog', { name: sourceName })
  await expect(preview.getByText(route === 'templates' ? templateSection : promptText, { exact: true })).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(previewButton).toBeFocused()
  await previewButton.click()
  await preview.getByRole('button', { name: '应用到创作' }).click()
  await expect(page.getByRole('textbox', { name: '创作主题' })).toBeVisible()
}

for (const removed of ['template', 'prompt'] as const) {
  test(`Coss 从两个素材目录进入向导，独立移除 ${removed === 'template' ? '模板' : '提示词'} 后生成并恢复同一稿件`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.addInitScript((theme) => localStorage.setItem('lingxi-theme', theme), removed === 'template' ? 'dark' : 'light')
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
    page.on('requestfailed', (request) => { if (request.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(request.url()) })
    page.on('response', (response) => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`) })

    await applySource(page, 'templates', templateName)
    await applySource(page, 'prompts', promptName)
    const template = page.getByLabel('文章模板')
    const prompt = page.getByRole('region', { name: '已应用提示词' })
    const progress = page.getByRole('navigation', { name: '创作步骤' })
    await page.reload()
    await expect(progress.getByRole('button', { name: '正文', exact: true })).toBeInViewport({ ratio: 1 })
    await expect(template).toHaveValue('tpl-launch')
    await expect(prompt).toContainText(promptName)
    if (removed === 'template') {
      await template.selectOption('')
      await expect(prompt).toContainText(promptName)
    } else {
      await prompt.getByRole('button', { name: '移除提示词' }).click()
      await expect(page.getByRole('textbox', { name: '创作主题' })).toBeFocused()
    }
    await page.reload()
    if (removed === 'template') {
      await expect(prompt).toContainText(promptName)
      await page.getByText('创作素材', { exact: true }).click()
      await expect(template).toHaveValue('')
    } else {
      await expect(prompt).toHaveCount(0)
      await expect(template).toHaveValue('tpl-launch')
    }

    const title = `Coss 素材转稿验收 · ${removed === 'template' ? '保留提示词' : '保留模板'}`
    await page.getByRole('textbox', { name: '创作主题' }).fill('让编辑从可检查的证据开始')
    for (let step = 1; step < 6; step++) await page.getByRole('button', { name: '下一步' }).click()
    await page.getByLabel('输出文档所在项目').selectOption(projectId)
    await page.getByRole('button', { name: '生成标题' }).click()
    await page.getByLabel('编辑标题').fill(title)
    await page.getByRole('button', { name: '生成大纲并建草稿' }).click()
    const opening = page.getByLabel('章节 1 标题')
    if (removed === 'template') await expect(opening).not.toHaveValue(templateSection)
    else await expect(opening).toHaveValue(templateSection)
    await opening.fill('编辑先决定保留哪些事实')
    await page.getByLabel('章节 2 标题').fill('先写可核对的范围')
    await page.locator('.outline-edit-row').nth(1).getByRole('button', { name: '上移章节' }).click()
    await expect(opening).toHaveValue('先写可核对的范围')
    await page.getByRole('button', { name: '执行智能体工作流' }).click()
    await expect(progress.getByRole('button', { name: '正文', exact: true })).toHaveAttribute('aria-current', 'step')
    await page.getByRole('button', { name: '执行工作流', exact: true }).click()
    await page.getByRole('button', { name: '打开编辑器' }).click()

    const documentId = new URL(page.url()).searchParams.get('documentId')
    if (!documentId) throw new Error('向导未打开生成的文档')
    const body = page.locator('.ProseMirror')
    await expect(body.getByRole('heading', { level: 2 }).first()).toHaveText('先写可核对的范围')
    await expect(body.getByRole('heading', { level: 2 }).nth(1)).toHaveText('编辑先决定保留哪些事实')
    if (removed === 'template') await expect(body).toContainText(promptText)
    else await expect(body).not.toContainText(promptText)
    await page.reload()
    await expect(page.getByRole('textbox', { name: '文章标题' })).toHaveValue(title)
    await expect(body.getByRole('heading', { level: 2 }).first()).toHaveText('先写可核对的范围')
    await page.getByRole('button', { name: '文档索引' }).click()
    await page.getByRole('combobox', { name: '项目筛选' }).selectOption(projectId)
    const record = page.locator(`[data-record-id="${documentId}"]`)
    await record.getByRole('button', { name: /^打开 .* 详情$/ }).click()
    const detail = page.getByRole('dialog', { name: title })
    await expect(detail).toContainText('品牌内容中心')
    await detail.getByRole('button', { name: '打开编辑器' }).click()
    expect(new URL(page.url()).searchParams.get('documentId')).toBe(documentId)
    expect(errors).toEqual([])
  })
}
