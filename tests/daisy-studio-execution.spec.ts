import AxeBuilder from '@axe-core/playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import type { AgentRun, DocumentVersion, PassageDocument } from '../src/lib/types'

const output = process.env.LINGXI_STUDIO_EVIDENCE ?? 'artifacts/playwright/daisy-studio-execution'
const title = '发布前的证据核对指南'
const topic = '如何核对发布前的内容证据'
const originalSection = '列出待核对的发布证据'
const revisedSection = '先记录证据缺口和适用范围'
const failure = '验收用稿件提交失败'

const studio = (page: Page) => page.locator('.studio-page-daisy')
const position = (page: Page) => studio(page).locator('[aria-current="step"]')
const progress = (page: Page) => studio(page).getByRole('progressbar', { name: '整体进度' })
const disclosure = (page: Page) => studio(page).locator('summary').filter({ hasText: '智能体步骤与日志' })
const steps = (page: Page) => studio(page).locator('[data-run-view="daisy"]')
const action = (page: Page, name: string) => studio(page).getByRole('button', { name, exact: true })

async function prepareOutline(page: Page) {
  for (let index = 0; index < 5; index++) await action(page, '下一步').click()
  await action(page, '生成标题').click()
  await page.getByLabel('编辑标题').fill(title)
  await action(page, '生成大纲并建草稿').click()
  await expect(page.getByLabel('章节 1 标题')).toBeVisible()
}

async function startStudio(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height })
  await page.goto('/?kit=daisy&page=studio')
  await page.getByLabel('创作主题').fill(topic)
  await prepareOutline(page)
  await page.getByLabel('章节 1 标题').fill(originalSection)
}

async function enterExecution(page: Page) {
  await action(page, '执行智能体工作流').press('Enter')
  await expect(studio(page).getByRole('heading', { name: '执行创作工作流', exact: true })).toBeFocused()
  await expect(position(page)).toHaveText(/第\s*9\s*步\s*\/\s*9\s*·\s*正文/)
  await expect(studio(page).getByRole('progressbar')).toHaveCount(1)
  await expect(studio(page).locator('.wizard-daisy-steps')).toBeHidden()
  await expect(disclosure(page)).toBeVisible()
  await expect(steps(page)).toBeHidden()
  await expect(action(page, '执行工作流')).toBeInViewport({ ratio: 1 })
}

async function setTheme(page: Page, theme: 'light' | 'dark') {
  const root = page.locator('html')
  if (await root.getAttribute('data-theme') !== theme) {
    await page.getByRole('button', { name: theme === 'dark' ? '切换暗色主题' : '切换亮色主题' }).click()
  }
  await expect(root).toHaveAttribute('data-theme', theme)
}

async function capture(page: Page, name: string) {
  await page.screenshot({ path: `${output}/after/${name}.png`, animations: 'disabled' })
}

async function scan(page: Page, name: string, scope = '.studio-page-daisy') {
  const results = await new AxeBuilder({ page })
    .include(scope)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  const violations = results.violations.map((issue) => ({
    id: issue.id,
    impact: issue.impact,
    nodes: issue.nodes.map((node) => ({ target: node.target, summary: node.failureSummary })),
  }))
  await writeFile(`${output}/axe/${name}.json`, `${JSON.stringify({ url: page.url(), violations }, null, 2)}\n`)
  return violations
}

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(`console: ${message.text()}`) })
  page.on('requestfailed', (request) => {
    if (request.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(`requestfailed: ${request.url()} ${request.failure()?.errorText}`)
  })
  page.on('response', (response) => { if (response.status() >= 400) errors.push(`HTTP ${response.status()}: ${response.url()}`) })
  return errors
}

async function readStore<T>(page: Page, store: 'agentRuns' | 'documents' | 'versions'): Promise<T[]> {
  return page.evaluate((name) => new Promise<T[]>((resolve, reject) => {
    const open = indexedDB.open('lingxi-writing-workspace')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const database = open.result
      const transaction = database.transaction(name, 'readonly')
      const request = transaction.objectStore(name).getAll()
      transaction.oncomplete = () => { database.close(); resolve(request.result as T[]) }
      transaction.onabort = () => { database.close(); reject(transaction.error) }
    }
  }), store)
}

const readRuns = async (page: Page) => (await readStore<AgentRun>(page, 'agentRuns')).filter((run) => run.topic === topic)
const readDrafts = async (page: Page) => (await readStore<PassageDocument>(page, 'documents')).filter((doc) => doc.title === title)

async function showHistoryRun(page: Page, runId: string) {
  await page.goto(`/?kit=daisy&page=agents&runId=${runId}`)
  const run = page.locator(`[id="agent-run-${runId}"]`)
  await expect(run).toBeVisible()
  await expect(page.getByRole('button', { name: new RegExp(topic) }).and(page.locator(`[aria-controls="agent-run-${runId}"]`))).toHaveAttribute('aria-expanded', 'true')
  return run
}

async function openCurrentRun(page: Page, runId: string) {
  await action(page, '查看本次执行记录').press('Enter')
  await expect(page).toHaveURL(new RegExp(`[?&]runId=${runId}(?:&|$)`))
  const toggle = page.locator(`[aria-controls="agent-run-${runId}"]`)
  await expect(toggle).toBeFocused()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  return page.locator(`[id="agent-run-${runId}"]`)
}

test.beforeAll(async () => {
  await mkdir(`${output}/after`, { recursive: true })
  await mkdir(`${output}/axe`, { recursive: true })
})

test('daisyUI 桌面执行失败可查看日志并修改大纲，用同一稿件重跑', async ({ page }) => {
  const errors = watchErrors(page)
  await startStudio(page, 1440, 960)
  const [originalDoc] = await readDrafts(page)
  expect(originalDoc).toBeDefined()
  await enterExecution(page)
  await setTheme(page, 'light')
  await capture(page, 'desktop-light-idle')
  const lightIdle = await scan(page, 'desktop-light-idle')
  await setTheme(page, 'dark')
  await capture(page, 'desktop-dark-idle')
  const darkIdle = await scan(page, 'desktop-dark-idle')

  await page.evaluate((message) => {
    if (!window.__LINGXI_TEST_HOOKS__) throw new Error('Fault injection requires the Vite development server.')
    window.__LINGXI_TEST_HOOKS__.failNext('updateDocument', message)
  }, failure)
  await action(page, '执行工作流').press('Enter')
  await expect(action(page, '暂停')).toBeFocused()
  await expect(studio(page).getByRole('status')).toContainText(/智能体|最终编辑/)
  await capture(page, 'desktop-dark-running')
  const alert = studio(page).getByRole('alert')
  await expect(alert).toContainText(failure)
  await expect(action(page, '重新执行')).toBeFocused()
  await expect(action(page, '打开编辑器')).toBeHidden()
  await capture(page, 'desktop-dark-failed')
  const darkFailed = await scan(page, 'desktop-dark-failed')

  await disclosure(page).press('Enter')
  await expect(steps(page)).toBeVisible()
  const finalStep = steps(page).locator('summary').filter({ hasText: '最终编辑' })
  await finalStep.press('Space')
  await expect(finalStep.locator('..')).toContainText(failure)
  await expect(finalStep.locator('..').getByText(failure, { exact: true })).toBeVisible()
  await expect(finalStep).toBeFocused()
  await capture(page, 'desktop-dark-failure-log')
  const darkLog = await scan(page, 'desktop-dark-failure-log')

  const [failedRun] = await readRuns(page)
  expect(failedRun).toMatchObject({ status: 'failed', documentId: originalDoc.id })
  expect(failedRun.steps.at(-1)?.log).toContain(failure)
  await action(page, '返回大纲').press('Enter')
  await expect(studio(page).getByRole('heading', { name: '调整文章大纲', exact: true })).toBeFocused()
  const firstSection = page.getByLabel('章节 1 标题')
  await expect(firstSection).toHaveValue(originalSection)
  await firstSection.fill(revisedSection)
  await enterExecution(page)
  await setTheme(page, 'light')
  await action(page, '执行工作流').press('Enter')
  const openEditor = action(page, '打开编辑器')
  await expect(openEditor).toBeFocused()
  await expect(progress(page)).toHaveJSProperty('value', 100)
  await expect(openEditor).toBeInViewport({ ratio: 1 })
  await capture(page, 'desktop-light-completed')
  const lightCompleted = await scan(page, 'desktop-light-completed')

  const runs = await readRuns(page)
  expect(runs).toHaveLength(2)
  const completed = runs.find((run) => run.status === 'completed')!
  expect(completed).toMatchObject({ documentId: originalDoc.id, progress: 100 })
  expect(completed.id).not.toBe(failedRun.id)
  expect(completed.configuration?.outline[0].title).toBe(revisedSection)
  expect(runs.find((run) => run.id === failedRun.id)?.configuration?.outline[0].title).toBe(originalSection)
  expect(await readDrafts(page)).toHaveLength(1)
  const versions = (await readStore<DocumentVersion>(page, 'versions')).filter((version) => version.documentId === originalDoc.id)
  expect(versions.filter((version) => version.note === '智能体工作流正文初稿')).toHaveLength(1)
  const completedHistory = await openCurrentRun(page, completed.id)
  await expect(completedHistory).toContainText('已完成 6 / 6 步')
  const briefStep = completedHistory.getByRole('listitem').filter({ hasText: '主题整理智能体' })
  await expect(briefStep.locator('.agent-daisy-result')).toHaveText('教程，面向内容运营与编辑。')
  await expect(briefStep.locator('details')).not.toHaveAttribute('open', '')
  await briefStep.locator('summary').click()
  await expect(briefStep.locator('pre').nth(1)).toContainText('"brief"')
  await briefStep.locator('summary').click()
  await capture(page, 'desktop-light-history')
  const lightHistory = await scan(page, 'desktop-light-history', '.agent-page-daisy')
  await completedHistory.getByRole('button', { name: '打开关联文档' }).click()
  await expect(page).toHaveURL(new RegExp(`[?&]documentId=${originalDoc.id}(?:&|$)`))
  await expect(page.locator('.ProseMirror h2').first()).toHaveText(revisedSection)
  await page.reload()
  await expect(page.locator('.ProseMirror h2').first()).toHaveText(revisedSection)
  expect([...lightIdle, ...darkIdle, ...darkFailed, ...darkLog, ...lightCompleted, ...lightHistory]).toEqual([])
  expect(errors).toEqual([])
})

test('daisyUI 390px 可暂停继续与取消，刷新保留中断记录及原配置', async ({ page }) => {
  const errors = watchErrors(page)
  await startStudio(page, 390, 844)
  await enterExecution(page)
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
  await setTheme(page, 'dark')
  await capture(page, 'mobile-dark-idle')
  const darkIdle = await scan(page, 'mobile-dark-idle')
  await setTheme(page, 'light')
  await capture(page, 'mobile-light-idle')
  const lightIdle = await scan(page, 'mobile-light-idle')

  const pause = action(page, '暂停')
  const resume = action(page, '继续')
  const cancel = action(page, '取消')
  const retry = action(page, '重新执行')
  await action(page, '执行工作流').press('Enter')
  await expect(pause).toBeFocused()
  await expect(pause).toBeInViewport({ ratio: 1 })
  await expect(cancel).toBeInViewport({ ratio: 1 })
  await capture(page, 'mobile-light-running')
  await pause.press('Enter')
  await expect(resume).toBeFocused()
  await expect(studio(page).getByRole('status')).toContainText('工作流已暂停')
  await expect.poll(async () => (await readRuns(page))[0]?.status).toBe('paused')
  const [pausedRun] = await readRuns(page)
  await capture(page, 'mobile-light-paused')
  const lightPaused = await scan(page, 'mobile-light-paused')
  expect((await readRuns(page))[0].progress).toBe(pausedRun.progress)
  await resume.press('Enter')
  await expect(pause).toBeFocused()
  await expect.poll(async () => (await readRuns(page))[0]?.status).toBe('running')
  await cancel.press('Enter')
  await expect(retry).toBeFocused()
  await expect(studio(page).getByRole('status')).toContainText('工作流已取消')
  expect((await readRuns(page))[0]).toMatchObject({ id: pausedRun.id, status: 'cancelled', cancellationReason: 'user' })
  await setTheme(page, 'dark')
  await capture(page, 'mobile-dark-cancelled')

  await retry.press('Enter')
  await pause.press('Enter')
  await expect(resume).toBeFocused()
  await expect.poll(async () => (await readRuns(page)).some((run) => run.status === 'paused')).toBe(true)
  const interrupted = (await readRuns(page)).find((run) => run.status === 'paused')!
  expect(interrupted.id).not.toBe(pausedRun.id)
  expect(interrupted.documentId).toBe(pausedRun.documentId)
  await capture(page, 'mobile-dark-paused')
  const darkPaused = await scan(page, 'mobile-dark-paused')

  await page.reload()
  await expect(page.getByLabel('创作主题')).toBeVisible()
  const interruptedHistory = await showHistoryRun(page, interrupted.id)
  const historyRows = await readRuns(page)
  expect(historyRows.map((run) => run.status)).toEqual(['cancelled', 'cancelled'])
  const reloadedRun = historyRows.find((run) => run.id === interrupted.id)!
  expect(reloadedRun.cancellationReason).toBe('reload')
  expect(reloadedRun.steps.flatMap((step) => step.log)).toContain('页面重新加载，执行已中断。可使用原配置新建。')
  expect(reloadedRun.steps.some(({ status }) => status === 'pending' || status === 'running')).toBe(false)
  const interruptedToggle = page.locator(`[aria-controls="agent-run-${interrupted.id}"]`)
  await expect(interruptedToggle).toBeFocused()
  await expect(interruptedToggle).toContainText('已中断')
  await expect(page.locator(`[aria-controls="agent-run-${pausedRun.id}"]`)).toContainText('已取消')
  await expect(interruptedHistory.locator('.agent-daisy-outcome')).toHaveText('页面重新加载，执行已中断。')
  const useConfiguration = interruptedHistory.getByRole('button', { name: '使用原配置新建' })
  await expect(useConfiguration).toBeInViewport({ ratio: 1 })
  await capture(page, 'mobile-dark-interrupted-history')
  const interruptedAxe = await scan(page, 'mobile-dark-interrupted-history', '.agent-page-daisy')
  await useConfiguration.click()
  await expect(page.getByLabel('创作主题')).toHaveValue(topic)
  await prepareOutline(page)
  await expect(page.getByLabel('章节 1 标题')).toHaveValue(originalSection)
  const drafts = await readDrafts(page)
  expect(drafts).toHaveLength(2)
  expect(drafts.map((doc) => doc.id)).toContain(interrupted.documentId)
  const versions = await readStore<DocumentVersion>(page, 'versions')
  expect(versions.some((version) => version.documentId === interrupted.documentId && version.note === '智能体工作流正文初稿')).toBe(false)
  const replacement = drafts.find((doc) => doc.id !== interrupted.documentId)!
  await enterExecution(page)
  await action(page, '执行工作流').press('Enter')
  const openEditor = action(page, '打开编辑器')
  await expect(openEditor).toBeFocused()
  await expect(openEditor).toBeInViewport({ ratio: 1 })
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
  await capture(page, 'mobile-dark-completed')
  const darkCompleted = await scan(page, 'mobile-dark-completed')
  await openEditor.press('Enter')
  await expect(page).toHaveURL(new RegExp(`[?&]documentId=${replacement.id}(?:&|$)`))
  await expect(page.locator('.ProseMirror h2').first()).toHaveText(originalSection)
  expect([...darkIdle, ...lightIdle, ...lightPaused, ...darkPaused, ...darkCompleted, ...interruptedAxe]).toEqual([])
  expect(errors).toEqual([])
})

test('daisyUI 离开暂停的向导后从首页打开同一条中断记录', async ({ page }) => {
  const errors = watchErrors(page)
  await startStudio(page, 1440, 960)
  await enterExecution(page)
  await action(page, '执行工作流').press('Enter')
  await action(page, '暂停').press('Enter')
  await expect.poll(async () => (await readRuns(page))[0]?.status).toBe('paused')
  const [paused] = await readRuns(page)
  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '首页', exact: true }).click()
  await expect.poll(async () => (await readRuns(page))[0]?.cancellationReason).toBe('navigation')
  await page.getByRole('tab', { name: '执行记录', exact: true }).click()
  const recent = page.getByRole('list', { name: '最近任务' })
  await recent.getByRole('button', { name: new RegExp(topic) }).click()
  await expect(recent).toContainText('离开创作向导，执行已中断。')
  await recent.getByRole('button', { name: '查看执行详情' }).click()
  await expect(page).toHaveURL(new RegExp(`[?&]runId=${paused.id}(?:&|$)`))
  const history = page.locator(`[id="agent-run-${paused.id}"]`)
  await expect(history.locator('.agent-daisy-outcome')).toHaveText('离开创作向导，执行已中断。')
  await expect(history.getByRole('button', { name: '使用原配置新建' })).toBeVisible()
  const versions = await readStore<DocumentVersion>(page, 'versions')
  expect(versions.some((version) => version.documentId === paused.documentId && version.note === '智能体工作流正文初稿')).toBe(false)
  expect(errors).toEqual([])
})
