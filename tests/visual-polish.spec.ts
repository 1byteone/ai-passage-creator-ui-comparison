import { mkdir } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

const output = 'artifacts/screenshots/visual-polish'
const agents = '/?kit=daisy&page=agents'
const completed = '为产品发布文章建立可信的内容结构'
const failed = '从用户反馈中形成可验证选题'

test.beforeEach(async ({ page }) => {
  await mkdir(output, { recursive: true })
  await page.setViewportSize({ width: 1440, height: 960 })
})

function trackErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('requestfailed', (request) => errors.push(`${request.failure()?.errorText} ${request.url()}`))
  page.on('response', (response) => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`) })
  return errors
}

test('daisyUI 执行记录区分已完成与失败任务，日志和恢复入口可操作', async ({ page }) => {
  const errors = trackErrors(page)
  await page.goto(agents)
  const completeToggle = page.getByRole('button', { name: new RegExp(completed) })
  const failToggle = page.getByRole('button', { name: new RegExp(failed) })
  const steps = page.getByRole('list', { name: '执行步骤' })
  await expect(completeToggle).toHaveAttribute('aria-expanded', 'false')
  await expect(failToggle).toBeInViewport()
  await completeToggle.click()
  await expect(steps.locator(':scope > li')).toHaveCount(6)
  await expect(steps.locator(':scope > li[data-status="completed"]')).toHaveCount(6)
  await expect(steps.getByText('812 毫秒')).toBeVisible()
  await page.screenshot({ path: `${output}/agents-completed.png`, fullPage: true, animations: 'disabled' })
  await page.getByRole('button', { name: '打开关联文档' }).click()
  await expect(page.locator('.ProseMirror')).toBeVisible()
  await expect(page.getByRole('textbox', { name: '文章标题' })).toHaveValue('从一次发布开始：创建可信的产品叙事')

  await page.goto(agents)
  await failToggle.focus()
  await page.keyboard.press('Enter')
  await expect(failToggle).toHaveAttribute('aria-expanded', 'true')
  await expect(steps.locator(':scope > li')).toHaveCount(6)
  await expect(steps.locator(':scope > li[data-status="skipped"]')).toHaveCount(2)
  const stopped = steps.locator(':scope > li[data-status="failed"]')
  await expect(stopped).toContainText('缺少可引用的访谈样本')
  await expect(page.getByText('失败步骤：正文撰写智能体')).toBeVisible()
  const log = stopped.locator('details')
  await expect(log).not.toHaveAttribute('open', '')
  await log.locator('summary').click()
  await expect(log.locator('dd').first()).toHaveText('根据已确认的大纲撰写草稿。')
  await expect(log.locator('dt')).toHaveText(['输入', '原始输出', '日志'])
  await page.screenshot({ path: `${output}/agents-failed-log.png`, fullPage: true, animations: 'disabled' })

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
  await expect.poll(() => steps.locator(':scope > li').evaluateAll((items) => items.every((item) => {
    const icon = item.querySelector('.step-icon')!.getBoundingClientRect()
    const copy = item.querySelector('.agent-daisy-step-copy')!.getBoundingClientRect()
    return icon.right < copy.left && copy.right <= 390 && getComputedStyle(item, '::before').content === 'none'
  }))).toBe(true)
  await page.screenshot({ path: `${output}/agents-failed-mobile.png`, fullPage: true, animations: 'disabled' })
  await page.getByRole('button', { name: '使用原主题新建' }).click()
  await expect(page.getByLabel('创作主题')).toHaveValue(failed)
  expect(errors).toEqual([])
})

test('从创作向导真实执行，改过的大纲、生成正文和运行记录在刷新后对应同一文档', async ({ page }) => {
  const errors = trackErrors(page)
  const topic = '用访谈记录澄清团队的选题判断'
  const title = '访谈记录如何支撑选题判断'
  const chapter = '先核对反馈原文'
  await page.goto(agents)
  await page.getByRole('button', { name: '进入创作向导' }).click()
  await page.getByLabel('创作主题').fill(topic)
  for (let index = 0; index < 5; index += 1) await page.getByRole('button', { name: '下一步' }).click()
  await page.getByRole('button', { name: '生成标题' }).click()
  await page.getByLabel('编辑标题').fill(title)
  await page.getByRole('button', { name: '生成大纲并建草稿' }).click()
  await page.getByLabel('章节 1 标题').fill(chapter)
  await page.getByRole('button', { name: '执行智能体工作流' }).click()
  await page.getByRole('button', { name: '执行工作流', exact: true }).click()
  await expect(page.getByText('正文已保存至文档')).toBeVisible()
  await page.screenshot({ path: `${output}/studio-completed.png`, fullPage: true, animations: 'disabled' })

  await page.goto(agents)
  await page.getByRole('button', { name: new RegExp(topic) }).click()
  const steps = page.getByRole('list', { name: '执行步骤' }).locator(':scope > li')
  await expect(steps).toHaveCount(6)
  await expect(steps.nth(2).locator('.agent-daisy-result')).toContainText(chapter)
  const outline = steps.nth(2).locator('details')
  const draft = steps.nth(3).locator('details')
  await outline.locator('summary').click()
  await draft.locator('summary').click()
  const outlineOutput = await outline.locator('pre').nth(1).textContent()
  expect(outlineOutput).toContain(chapter)
  await expect(draft.locator('pre').first()).toHaveText(outlineOutput!)
  await expect(steps.nth(3).locator('.agent-daisy-result')).toContainText(title)
  await expect(steps.nth(3).locator('.agent-daisy-result')).not.toContainText('"content":')
  await page.getByRole('button', { name: '打开关联文档' }).click()
  await expect(page.getByRole('textbox', { name: '文章标题' })).toHaveValue(title)
  await expect(page.locator('.ProseMirror').getByRole('heading', { name: chapter })).toBeVisible()
  expect(errors).toEqual([])
})

test('提示词库旧演示数据在刷新后转为简体，保留收藏、自定义内容和时间', async ({ page }) => {
  const errors = trackErrors(page)
  await page.goto('/?kit=daisy&page=prompts')
  await expect(page.getByText('编辑审阅清单', { exact: true })).toBeVisible()
  const updatedAt = '2026-11-23T01:02:03.000Z'
  const body = '保留这条自行编辑的写作要求。'
  await page.evaluate(async ({ updatedAt, body }) => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('lingxi-writing-workspace')
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const database = request.result
        const transaction = database.transaction('prompts', 'readwrite')
        const store = transaction.objectStore('prompts')
        for (const [id, patch] of [
          ['prompt-editor', { title: '編輯審閱清單', category: '編輯', body: '逐段檢查主張、證據與推理。保留作者原意，標出缺少來源、適用範圍和下一步行動。不要替作者虛構資料。' }],
          ['prompt-research', { title: '研究型長文結構', body, favorite: true, updatedAt }],
        ] as const) {
          const record = store.get(id)
          record.onsuccess = () => store.put({ ...record.result, ...patch })
        }
        transaction.oncomplete = () => { database.close(); resolve() }
        transaction.onabort = () => { database.close(); reject(transaction.error) }
      }
    })
  }, { updatedAt, body })
  for (let index = 0; index < 2; index += 1) {
    await page.reload()
    await expect(page.getByText('编辑审阅清单', { exact: true })).toBeVisible()
    await expect(page.getByText(/逐段检查主张、证据与推理/)).toBeVisible()
    await expect(page.getByText(new RegExp(body))).toBeVisible()
    await expect(page.getByRole('button', { name: '取消收藏 研究型长文结构' })).toBeVisible()
    await expect(page.getByText(/編輯審閱清單|研究型長文結構/)).toHaveCount(0)
  }
  const record = await page.evaluate(() => new Promise<{ updatedAt: string; body: string; favorite: boolean }>((resolve, reject) => {
    const request = indexedDB.open('lingxi-writing-workspace')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const database = request.result
      const result = database.transaction('prompts').objectStore('prompts').get('prompt-research')
      result.onsuccess = () => { database.close(); resolve(result.result) }
      result.onerror = () => { database.close(); reject(result.error) }
    }
  }))
  expect(record).toMatchObject({ updatedAt, body, favorite: true })
  await page.screenshot({ path: `${output}/prompts-simplified-chinese.png`, fullPage: true, animations: 'disabled' })
  expect(errors).toEqual([])
})

test('Align 对照列表移除装饰边线和嵌套白底，保留真实文档入口', async ({ page }) => {
  const errors = trackErrors(page)
  await page.goto('/?kit=daisy&view=compare&page=compare')
  await page.getByRole('combobox', { name: '切换 UI 方案' }).selectOption('align')
  const align = page.getByTestId('kit-preview-align')
  const row = align.locator('.comparison-queue li').first()
  await expect(row).toBeVisible()
  for (const item of [row, align.locator('.docs-align')]) {
    await expect(item).toHaveCSS('border-left-width', '0px')
    await expect(item).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  }
  await align.screenshot({ path: `${output}/align-comparison.png`, animations: 'disabled' })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
  await expect.poll(() => align.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
  await row.getByRole('button', { name: /打开文章/ }).click()
  await expect(page.locator('.ProseMirror')).toBeVisible()
  expect(errors).toEqual([])
})
