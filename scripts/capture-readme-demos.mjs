import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { chromium, expect } from '@playwright/test'

const baseURL = process.env.README_DEMO_URL || 'http://127.0.0.1:5180'
const output = resolve(process.env.README_DEMO_OUTPUT || 'artifacts/readme-demo')
const viewport = { width: 1440, height: 900 }
const cossDocument = '从一次发布开始：创建可信的产品叙事'

const demos = {
  coss: {
    path: '/?kit=coss&page=documents',
    ready: (page) => page.getByRole('status', { name: '文档查询结果' }),
    async run({ page, click, marker, screenshot }) {
      const results = this.ready(page)
      await expect(results).toHaveText('共 24 篇文档。当前页码 1，共 3 页。')
      await screenshot('coss-table')
      const search = page.getByRole('textbox', { name: '搜索文章' })
      await click(search)
      marker('搜索文章')
      await page.keyboard.insertText('可信的产品叙事')
      await expect(results).toHaveText('共 1 篇文档。当前页码 1，共 1 页。')
      marker('筛选命中一篇')
      await pause(2100)
      await click(page.getByRole('button', { name: `打开 ${cossDocument} 详情`, exact: true }))
      const detail = page.getByRole('dialog', { name: cossDocument })
      await expect(detail.getByRole('button', { name: '打开编辑器' })).toBeInViewport()
      marker('打开文档详情')
      await screenshot()
    },
  },
  align: {
    path: '/?kit=align&page=home',
    ready: (page) => page.getByRole('heading', { name: '待继续编辑', level: 1 }),
    async run({ page, click, marker, screenshot }) {
      const next = page.getByTestId('dashboard-recent-document').nth(1)
      const title = (await next.locator('strong').innerText()).trim()
      const preview = page.getByRole('complementary', { name: '稿件预览' })
      await click(next)
      await expect(next).toHaveAttribute('aria-pressed', 'true')
      await expect(preview.getByRole('heading', { level: 2 })).toHaveText(title)
      await expect(preview.getByRole('heading', { name: '正文节选' })).toBeInViewport()
      marker('切换稿件预览')
      await screenshot()
      await pause(2500)
      await click(preview.getByRole('button', { name: '打开编辑器' }))
      await expect(page).toHaveURL(/[?&]documentId=doc-001(?:&|$)/)
      await expect(page.getByLabel('文章标题')).toHaveValue(title)
      marker('进入同一篇稿件')
    },
  },
  daisy: {
    path: '/?kit=daisy&page=home',
    ready: (page) => page.getByRole('tablist', { name: '工作台视图' }),
    async run({ page, click, marker, screenshot }) {
      const runs = this.ready(page).getByRole('tab', { name: '执行记录' })
      await click(runs)
      await expect(runs).toHaveAttribute('aria-selected', 'true')
      marker('查看执行记录')
      await pause(1250)
      const task = page.getByRole('button', { name: /从用户反馈中形成可验证选题/ })
      await click(task)
      await expect(task).toHaveAttribute('aria-expanded', 'true')
      await expect(page.getByText('缺少可引用的访谈样本，已停止生成并保留当前大纲。', { exact: true })).toBeInViewport()
      marker('展开失败原因和恢复操作')
      await screenshot()
      await pause(2500)
      await click(page.getByRole('button', { name: '打开关联文档' }))
      await expect(page).toHaveURL(/[?&]documentId=doc-003(?:&|$)/)
      await expect(page.locator('.ProseMirror')).toBeVisible()
      marker('回到关联稿件')
    },
  },
  heroui: {
    path: '/?kit=heroui&page=projects',
    ready: (page) => page.getByRole('button', { name: /品牌内容中心.*查看详情/ }),
    async run({ page, click, marker, screenshot }) {
      await click(this.ready(page))
      const detail = page.getByRole('dialog', { name: '品牌内容中心' })
      await expect(detail.getByRole('tab', { name: '待续写' })).toHaveAttribute('aria-selected', 'true')
      marker('打开项目侧栏并显示待续写')
      await pause(2000)
      const all = detail.getByRole('tab', { name: '全部文档' })
      await click(all)
      await expect(all).toHaveAttribute('aria-selected', 'true')
      await expect(detail.locator('.hero-project-document-list > li')).toHaveCount(8)
      marker('切换全部文档')
      await screenshot()
      await pause(1900)
      const documentTitle = '构建可持续的编辑日历'
      await click(detail.getByRole('button', { name: `打开文档：${documentTitle}` }))
      await expect(page).toHaveURL(/[?&]page=editor(?:&|$)/)
      await expect(page.getByLabel('文章标题')).toHaveValue(documentTitle)
      marker('从侧栏进入原稿')
    },
  },
}

function installCapturePointer() {
  const pointer = document.createElement('div')
  pointer.setAttribute('aria-hidden', 'true')
  pointer.setAttribute('data-readme-capture-pointer', '')
  pointer.style.cssText = 'position:fixed;top:0;left:0;z-index:2147483647;width:18px;height:18px;border-radius:50%;background:#223142;border:2px solid #fff;box-shadow:0 1px 4px #0009;pointer-events:none;opacity:0'
  document.documentElement.append(pointer)
  window.addEventListener('mousemove', (event) => {
    pointer.style.opacity = '1'
    pointer.style.transform = `translate(${event.clientX - 9}px,${event.clientY - 9}px)`
  })
  window.addEventListener('mousedown', () => {
    pointer.animate([{ outline: '4px solid #1669e8' }, { outline: '12px solid transparent' }], { duration: 380 })
  })
}

async function capture(browser, kit, demo) {
  const temporary = await mkdtemp(join(output, `${kit}-recording-`))
  const context = await browser.newContext({
    baseURL,
    viewport,
    deviceScaleFactor: 1,
    colorScheme: 'light',
    locale: 'zh-CN',
    recordVideo: { dir: temporary, size: viewport },
  })
  const errors = []
  const markers = []
  const screenshots = []
  const started = performance.now()
  let page

  const marker = (state) => {
    const second = Number(((performance.now() - started) / 1000).toFixed(3))
    markers.push({ second, state })
    console.log(`${kit} ${second.toFixed(2)}s ${state}`)
  }

  try {
    page = await context.newPage()
    page.on('pageerror', (error) => errors.push(`pageerror ${error.stack || error.message}`))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(`console ${message.text()}`)
    })
    page.on('requestfailed', (request) => errors.push(`requestfailed ${request.url()} ${request.failure()?.errorText}`))
    page.on('response', (response) => {
      if (response.status() >= 400) errors.push(`HTTP ${response.status()} ${response.url()}`)
    })

    await page.goto(demo.path)
    await expect(demo.ready(page)).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await page.evaluate(installCapturePointer)
    marker('页面已载入')
    await pause(1900)

    let mousePosition = { x: 0, y: 0 }
    async function click(locator) {
      await expect(locator).toBeVisible()
      await locator.scrollIntoViewIfNeeded()
      const box = await locator.boundingBox()
      if (!box) throw new Error(`无法取得点击目标的位置。 ${locator}`)
      const x = box.x + box.width / 2
      const y = box.y + box.height / 2
      const from = mousePosition
      for (let step = 1; step <= 14; step++) {
        const ratio = step / 14
        const ease = ratio * ratio * (3 - 2 * ratio)
        await page.mouse.move(from.x + (x - from.x) * ease, from.y + (y - from.y) * ease)
        await pause(26)
      }
      mousePosition = { x, y }
      await pause(260)
      await locator.click()
    }

    async function screenshot(name = kit) {
      await pause(700)
      const filename = `${name}.png`
      await page.screenshot({
        path: join(temporary, filename),
        animations: 'disabled',
        style: '[data-readme-capture-pointer] { visibility: hidden !important; }',
      })
      screenshots.push(filename)
      marker(`保存浏览器截图 ${filename}`)
    }

    await demo.run({ page, click, marker, screenshot })
    await pause(3000)
    marker('结束录制')
    if (errors.length) throw new Error(errors.join('\n'))
    await context.close()
    await page.video().saveAs(join(output, `${kit}.webm`))
    for (const filename of screenshots) {
      await rename(join(temporary, filename), join(output, filename))
    }
  } catch (error) {
    errors.push(error.stack || error.message)
    throw error
  } finally {
    await context.close()
    await writeFile(join(output, `${kit}.capture.json`), JSON.stringify({ viewport, markers, errors }, null, 2) + '\n')
    if (errors.length === 0) await rm(temporary, { recursive: true })
  }
}

const selection = process.argv.slice(2)
const kits = selection.length ? selection : Object.keys(demos)
for (const kit of kits) {
  if (!Object.hasOwn(demos, kit)) throw new Error(`未知组件方案：${kit}`)
}
await mkdir(output, { recursive: true })
const browser = await chromium.launch()
try {
  for (const kit of kits) {
    await capture(browser, kit, demos[kit])
  }
} finally {
  await browser.close()
}
