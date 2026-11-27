import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { gzipSync } from 'node:zlib'
import { chromium, expect } from '@playwright/test'

const [baseURL, dist, output, screenshotFlag] = process.argv.slice(2)
if (!baseURL || !dist || !output) {
  throw new Error('Usage: node scripts/measure-production.mjs <preview-url> <dist> <output> [--screenshots]')
}

const kits = ['coss', 'align', 'daisy', 'heroui']
const pages = ['home', 'projects', 'documents', 'editor']
const desktop = { width: 1440, height: 960 }
const mobile = { width: 390, height: 844 }

function routeFor(kit, route) {
  return `/?kit=${kit}&page=${route}${route === 'editor' ? '&documentId=doc-001' : ''}`
}

async function waitForPage(page, kit, route) {
  const selectors = {
    home: `.dashboard-${kit}`,
    projects: `.projects-page-${kit}`,
    documents: `[data-testid="documents-${kit}"] .doc-pagination`,
    editor: '.ProseMirror[contenteditable="true"]',
    compare: '.comparison-cards[aria-busy="false"]',
  }
  await expect(page.locator(selectors[route])).toBeVisible()
}

const assetSizes = new Map()
async function sizesFor(paths) {
  return Promise.all([...paths].sort().map(async (path) => {
    if (!assetSizes.has(path)) {
      const buffer = await readFile(join(dist, 'assets', basename(path)))
      assetSizes.set(path, { path, bytes: buffer.length, gzipBytes: gzipSync(buffer).length })
    }
    return assetSizes.get(path)
  }))
}

function totals(assets, extension) {
  const matching = assets.filter(({ path }) => path.endsWith(extension))
  return {
    requests: matching.length,
    bytes: matching.reduce((sum, asset) => sum + asset.bytes, 0),
    gzipBytes: matching.reduce((sum, asset) => sum + asset.gzipBytes, 0),
  }
}

async function sample(page, kit, route, open) {
  const requested = new Set()
  const collect = (request) => {
    const url = new URL(request.url())
    if (url.origin === new URL(baseURL).origin && /^\/assets\/.+\.(js|css)$/.test(url.pathname)) {
      requested.add(url.pathname)
    }
  }
  page.on('request', collect)
  const start = performance.now()
  try {
    await open()
    await waitForPage(page, kit, route)
    const readyMs = Math.round(performance.now() - start)
    const assets = await sizesFor(requested)
    return { readyMs, js: totals(assets, '.js'), css: totals(assets, '.css'), assets }
  } finally {
    page.off('request', collect)
  }
}

function watchErrors(page) {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('requestfailed', (request) => errors.push(`${request.failure()?.errorText} ${request.url()}`))
  page.on('response', (response) => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`) })
  return errors
}

async function withPage(browser, viewport, run) {
  const context = await browser.newContext({ baseURL, viewport })
  try {
    const page = await context.newPage()
    const errors = watchErrors(page)
    const result = await run(page)
    expect(errors).toEqual([])
    return result
  } finally {
    await context.close()
  }
}

async function captureScreens(browser) {
  const folder = join(output, 'screenshots')
  await mkdir(folder, { recursive: true })
  for (const [size, viewport] of [['desktop', desktop], ['mobile', mobile]]) {
    for (const kit of kits) {
      await withPage(browser, viewport, async (page) => {
        for (const route of pages) {
          await page.goto(routeFor(kit, route))
          await waitForPage(page, kit, route)
          const widths = await page.locator('body').evaluate((body) => ({ scroll: body.scrollWidth, client: body.clientWidth }))
          expect(widths.scroll, `${kit}/${route}/${size}`).toBe(widths.client)
          await page.screenshot({ path: join(folder, `${kit}-${route}-${size}.png`), animations: 'disabled' })
        }
        if (size === 'desktop') {
          await page.evaluate(() => localStorage.setItem('lingxi-theme', 'dark'))
          await page.reload()
          await waitForPage(page, kit, 'editor')
          await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
          await page.screenshot({ path: join(folder, `${kit}-editor-dark.png`), animations: 'disabled' })
        }
      })
    }
    await withPage(browser, viewport, async (page) => {
      await page.goto('/?kit=daisy&view=compare')
      await waitForPage(page, 'daisy', 'compare')
      await page.screenshot({ path: join(folder, `compare-${size}.png`), animations: 'disabled' })
    })
  }
}

const medianReady = (samples) => samples.map(({ readyMs }) => readyMs).sort((a, b) => a - b)[1]

await mkdir(output, { recursive: true })
const browser = await chromium.launch()
try {
  const cold = {}
  for (const [kit, route] of [...kits.map((kit) => [kit, 'home']), ...kits.map((kit) => [kit, 'editor']), ['daisy', 'compare']]) {
    const samples = []
    for (let attempt = 0; attempt < 3; attempt += 1) {
      samples.push(await withPage(browser, desktop, (page) => sample(page, kit, route, () => page.goto(routeFor(kit, route)))))
    }
    cold[`${kit}/${route}`] = { medianReadyMs: medianReady(samples), samples }
    console.log(`${kit}/${route}`, samples[0].js, samples[0].css)
  }

  const editorNavigation = []
  for (let attempt = 0; attempt < 3; attempt += 1) {
    editorNavigation.push(await withPage(browser, desktop, async (page) => {
      await page.goto(routeFor('coss', 'home'))
      await waitForPage(page, 'coss', 'home')
      const open = () => page.getByTestId('dashboard-recent-document').first().click()
      const first = await sample(page, 'coss', 'editor', open)
      await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '首页', exact: true }).click()
      await waitForPage(page, 'coss', 'home')
      const repeat = await sample(page, 'coss', 'editor', open)
      return { first, repeat }
    }))
  }

  await writeFile(join(output, 'metrics.json'), `${JSON.stringify({
    browser: browser.version(),
    gzip: 'Calculated with Node gzipSync from deduplicated requested Vite assets',
    viewport: desktop,
    cold,
    editorNavigation,
  }, null, 2)}\n`)
  if (screenshotFlag === '--screenshots') await captureScreens(browser)
} finally {
  await browser.close()
}
