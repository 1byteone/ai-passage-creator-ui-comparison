import AxeBuilder from '@axe-core/playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

const kits = ['coss', 'align', 'daisy', 'heroui'] as const
const output = 'artifacts/screenshots/phase-four'
type Scan = { kit: string; page: string; viewport: string; violations: Array<{ id: string; impact: string | null; description: string; nodes: Array<{ target: string; summary: string }> }> }

test('四套核心页面视口截图、弹层截图和 axe 自动扫描', async ({ browser, baseURL }) => {
  test.setTimeout(180_000)
  await mkdir(output, { recursive: true })
  const scans: Scan[] = []
  const errors: string[] = []
  async function captureKit(page: Page, kit: (typeof kits)[number]) {
    page.on('pageerror', (error) => errors.push(`${kit} pageerror: ${error.message}`))
    page.on('console', (message) => { if (message.type() === 'error') errors.push(`${kit} console: ${message.text()}`) })
    page.on('requestfailed', (request) => errors.push(`${kit} requestfailed: ${request.method()} ${request.url()}`))
    page.on('response', (response) => { if (response.status() >= 400) errors.push(`${kit} http ${response.status()}: ${response.url()}`) })

    async function scan(view: string, viewport: string) {
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      scans.push({ kit, page: view, viewport, violations: result.violations.map((item) => ({
        id: item.id,
        impact: item.impact,
        description: item.help,
        nodes: item.nodes.map((node) => ({ target: node.target.join(' '), summary: node.failureSummary ?? '' })),
      })) })
    }

    for (const viewport of [{ name: 'desktop', width: 1440, height: 960 }, { name: 'mobile', width: 390, height: 844 }]) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height })
      for (const view of ['home', 'projects', 'documents'] as const) {
        await page.goto(`/?kit=${kit}&page=${view}`)
        const target = view === 'home' ? page.locator(`.dashboard-${kit}`) : view === 'projects' ? page.locator(`.projects-page-${kit}`) : page.getByTestId(`documents-${kit}`)
        await expect(target).toBeVisible()
        if (view === 'home' && kit === 'daisy') {
          await target.getByRole('tab', { name: '执行记录', exact: true }).click()
          const taskRows = target.getByRole('list', { name: '最近任务' }).getByRole('listitem')
          await expect(taskRows).toHaveCount(2)
          await expect(taskRows.locator('.badge')).toHaveText(['已完成', '执行失败'])
          await taskRows.last().getByRole('button').click()
          await scan('home-expanded-run', viewport.name)
          await target.getByRole('tab', { name: '待继续稿件', exact: true }).click()
        }
        if (viewport.name === 'mobile') {
          await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
          if (view === 'home' && kit === 'daisy') {
            const metrics = page.locator('.daisy-dashboard-stats > .stat')
            await expect(metrics).toHaveCount(4)
            const boxes = await metrics.evaluateAll((nodes) => nodes.map((node) => {
              const { x, y } = node.getBoundingClientRect()
              return { x, y, scrollWidth: node.scrollWidth, clientWidth: node.clientWidth }
            }))
            expect(boxes[0].y).toBe(boxes[1].y)
            expect(boxes[2].y).toBeGreaterThan(boxes[0].y)
            expect(boxes[2].y).toBe(boxes[3].y)
            expect(boxes[0].x).toBe(boxes[2].x)
            expect(boxes[1].x).toBe(boxes[3].x)
            expect(boxes.every((box) => box.scrollWidth <= box.clientWidth + 1)).toBe(true)
          }
          if (view === 'projects' && kit === 'coss') {
            await expect(target.getByRole('button', { name: '项目操作：品牌内容中心' })).toBeInViewport({ ratio: 1 })
            const table = target.locator('[data-slot="table-container"]')
            expect(await table.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
          }
        }
        await scan(view, viewport.name)
        const filename = view === 'home' ? 'dashboard' : view
        await page.screenshot({ path: `${output}/${filename}-${kit}-${viewport.name}.png`, fullPage: true, animations: 'disabled' })
      }

      await page.goto(`/?kit=${kit}&page=editor&documentId=doc-001`)
      await expect(page.locator('.ProseMirror')).toBeVisible()
      if (viewport.name === 'mobile') {
        await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
        const title = page.getByRole('textbox', { name: '文章标题' })
        const size = await title.evaluate((element) => ({
          viewportHeight: element.clientHeight,
          contentHeight: element.scrollHeight,
          lineHeight: Number.parseFloat(getComputedStyle(element).lineHeight),
        }))
        expect(size.viewportHeight).toBeGreaterThanOrEqual(Math.floor(size.lineHeight * 2))
        expect(size.contentHeight).toBeLessThanOrEqual(size.viewportHeight + 1)
      }
      await scan('editor', viewport.name)
      await page.screenshot({ path: `${output}/editor-${kit}-${viewport.name}.png`, fullPage: true, animations: 'disabled' })

      if (viewport.name === 'desktop') {
        await page.goto(`/?kit=${kit}&page=projects`)
        await page.getByRole('button', { name: '新建项目', exact: true }).click()
        const createForm = page.getByRole('dialog', { name: '创建项目' })
        await expect(createForm).toBeVisible()
        await createForm.getByRole('button', { name: '创建项目' }).click()
        await expect(createForm.getByLabel('项目名称')).toHaveAttribute('aria-invalid', 'true')
        await expect(createForm.getByLabel('项目名称')).toBeFocused()
        await scan('project-create-validation-error', viewport.name)
        await page.screenshot({ path: `${output}/project-create-error-${kit}.png`, animations: 'disabled' })
        await page.keyboard.press('Escape')

        await page.goto(`/?kit=${kit}&page=projects`)
        if (kit === 'align') {
          await page.locator('[data-project-id="project-editorial"]').click()
          const inspector = page.getByRole('complementary', { name: '项目检查器' })
          await expect(inspector.getByRole('heading', { name: '品牌内容中心', exact: true })).toBeVisible()
          await expect(inspector).toContainText('8 篇')
          await scan('project-inspector', viewport.name)
        } else {
          await page.getByRole('button', { name: /品牌内容中心.*查看详情/ }).first().click()
          const detail = page.getByRole('dialog', { name: '品牌内容中心' })
          await expect(detail).toBeVisible()
          await expect(detail.locator('.detail-list > div')).toHaveCount(3)
          if (kit === 'heroui') {
            await detail.getByRole('tab', { name: '全部文档', exact: true }).click()
            await expect(detail.locator('.hero-project-document-list > li')).toHaveCount(8)
            await detail.getByRole('tab', { name: '待续写', exact: true }).click()
          } else await expect(detail.locator('.drawer-doc-list button')).toHaveCount(8)
        }
        await page.screenshot({ path: `${output}/project-detail-${kit}.png`, animations: 'disabled' })
        if (kit !== 'align') await scan('project-detail-dialog', viewport.name)

        await page.goto(`/?kit=${kit}&page=editor&documentId=doc-001`)
        await page.locator('.ProseMirror p').first().selectText()
        await page.getByRole('button', { name: '改写选中内容' }).click()
        await expect(page.locator(`[data-rewrite-view="${kit}"]`)).toBeVisible()
        await scan('ai-diff', viewport.name)
        await page.screenshot({ path: `${output}/ai-diff-${kit}.png`, fullPage: true, animations: 'disabled' })
        await page.getByRole('button', { name: '拒绝' }).click()
      }
    }

    await page.setViewportSize({ width: 1440, height: 960 })
    for (const state of ['empty', 'error'] as const) {
      await page.goto(`/?kit=${kit}&page=home&demoState=${state}`)
      const statePage = page.locator(`.page-state[data-page-state="${state}"]`)
      await expect(statePage).toBeVisible()
      await scan(`home-${state}`, 'desktop')
      await page.screenshot({ path: `${output}/${state}-${kit}-desktop.png`, fullPage: true, animations: 'disabled' })
    }
  }

  for (const kit of kits) {
    // Each kit starts with the same seeded data, including AI usage and activity.
    const context = await browser.newContext({ baseURL })
    try {
      await captureKit(await context.newPage(), kit)
    } finally {
      await context.close()
    }
  }

  await writeFile(`${output}/axe-results.json`, `${JSON.stringify(scans, null, 2)}\n`)
  const serious = scans.flatMap((item) => item.violations).filter((item) => item.impact === 'serious' || item.impact === 'critical')
  expect(serious, `严重或危急 axe 违规详见 ${output}/axe-results.json`).toEqual([])
  expect(errors).toEqual([])
})
