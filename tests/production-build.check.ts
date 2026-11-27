import { expect, test } from '@playwright/test'

const cases = [
  { route: '/?kit=align&page=editor&documentId=doc-003', module: 'EditorPage', ready: '.ProseMirror[contenteditable="true"]' },
  { route: '/?kit=daisy&view=compare', module: 'ComparisonPage', ready: '.comparison-cards[aria-busy="false"]' },
]

for (const { route, module, ready } of cases) {
  test(`${module} 分块加载失败后可重载并恢复当前地址`, async ({ page }, testInfo) => {
    const chunkPattern = new RegExp(`/assets/${module}-[^/]+\\.js$`)
    const expectedFailures: string[] = []
    const unexpectedErrors: string[] = []
    let failChunk = true
    let respondToChunk!: () => void
    const chunkHeld = new Promise<void>((resolve) => { respondToChunk = resolve })

    page.on('requestfailed', (request) => {
      const error = `${request.failure()?.errorText} ${request.url()}`
      if (failChunk && chunkPattern.test(request.url())) expectedFailures.push(error)
      else unexpectedErrors.push(error)
    })
    page.on('response', (response) => {
      if (response.status() >= 400) unexpectedErrors.push(`${response.status()} ${response.url()}`)
    })
    page.on('pageerror', (error) => unexpectedErrors.push(error.message))
    page.on('console', (message) => {
      if (message.type() !== 'error') return
      const text = message.text()
      if (failChunk && (text.includes('net::ERR_FAILED') || text.includes(`Failed to fetch dynamically imported module: ${testInfo.project.use.baseURL}/assets/${module}-`))) {
        expectedFailures.push(text)
      } else {
        unexpectedErrors.push(text)
      }
    })

    await page.route(chunkPattern, async (chunk) => {
      await chunkHeld
      await chunk.abort('failed')
    }, { times: 1 })

    await page.goto(route, { waitUntil: 'domcontentloaded' })
    try {
      await expect(page.getByRole('status').filter({ hasText: '正在载入页面…' })).toBeVisible()
    } finally {
      respondToChunk()
    }
    await expect(page.getByRole('alert')).toHaveText('页面加载失败')
    await expect(page.getByRole('navigation', { name: '主导航' })).toBeVisible()
    expect(expectedFailures.some((failure) => chunkPattern.test(failure))).toBe(true)
    const urlBeforeReload = page.url()
    failChunk = false
    await page.getByRole('button', { name: '重新加载页面' }).click()
    await expect(page.locator(ready)).toBeVisible()
    await expect(page).toHaveURL(urlBeforeReload)
    expect(unexpectedErrors).toEqual([])

    await testInfo.attach('受控分块请求失败', { body: expectedFailures.join('\n'), contentType: 'text/plain' })
  })
}
