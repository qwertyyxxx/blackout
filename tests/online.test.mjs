import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { browserOptions } from '../app/engine.mjs'
import worker, { publicPage, inspect } from '../edge/index.mjs'
import { onlineConfig } from '../public/online.js'

const origin = 'https://blackout-sim.github.io'
test('Публичный режим убирает параметры и отказывает локальным адресам, в том числе после редиректа', async () => {
  for (const url of [
    'https://localhost',
    'https://[::1]',
    'https://127.1/',
    'https://0x7f000001',
    'https://a.internal',
    'https://a.test:8080',
    'https://user@example.com',
    'http://example.com',
    'https://127.0.0.1.nip.io',
  ]) {
    assert.throws(() => publicPage(url))
    assert.throws(() => onlineConfig({ url }))
  }
  assert.equal(onlineConfig({ url: 'example.com/page?session=hide#token' }).url, 'https://example.com/page')
  const seen = []
  await assert.rejects(
    inspect('https://example.com/?secret', async (url, options) => {
      seen.push(url)
      assert.equal(options.redirect, 'manual')
      assert.equal(options.headers.Cookie, undefined)
      return Response.redirect('https://192.168.0.1')
    }),
    /address/,
  )
  assert.deepEqual(seen, ['https://example.com/'])
  const response = await worker.fetch(
    new Request('https://worker.example.com/analyze', {
      method: 'POST',
      body: 'https://example.com',
      headers: { Origin: 'https://other.example.com' },
    }),
  )
  assert.equal(response.status, 403)
  const result = await inspect(
    'https://example.com',
    async () => new Response('challenge', { status: 403, headers: { 'cf-mitigated': 'challenge' } }),
  )
  assert.ok(result.challenge)
  assert.deepEqual(result.resources, [])
})

test('GitHub Pages без localhost · реальный HTML-парсер, пресеты, экспорт, история, резервный файл и 404', async (t) => {
  const browser = await chromium.launch({ ...browserOptions, chromiumSandbox: true })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 375, height: 820 } })
  page.setDefaultTimeout(5500)
  const errors = [],
    requests = []
  page.on('pageerror', (e) => errors.push(e.message))
  const html =
    '<base href="https://shop.example.com/"><script src="main.js"></script><script>window.pwned=1</script><img src="pic.png?secret"><img src="pic.png?secret"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=secret"><iframe src="https://www.youtube.com/embed/a"></iframe>'
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin === origin) {
      if (url.pathname.endsWith('.woff2')) return route.abort()
      if (url.pathname === '/')
        return route.fulfill({
          contentType: 'text/html',
          body: (await readFile('public/index.html', 'utf8')).replace('lang="ru"', 'lang="ru" data-pages'),
        })
      return route.fulfill({ path: 'public' + url.pathname })
    }
    requests.push(url.href)
    const headers = { 'access-control-allow-origin': origin }
    if (url.href === 'https://shop.example.com/')
      return route.fulfill({ contentType: 'text/html', headers, body: html })
    if (url.href === 'https://shop.example.com/missing')
      return route.fulfill({ contentType: 'text/html', headers, status: 404, body: 'missing' })
    return route.abort()
  })
  await page.goto(origin)
  async function check(url) {
    await page.fill('#url', url)
    await page.click('.bar .primary')
  }
  await check('shop.example.com/?secret=abc#token')
  assert.match(await page.innerText('.overview h2'), /1 из 4/)
  assert.equal(await page.evaluate(() => document.body.scrollWidth <= innerWidth), true)
  await page.click('.live-presets [data-value=own]')
  assert.match(await page.innerText('.overview h2'), /2 из 4/)
  await page.fill('#host-search', 'google')
  await page.click('.host button')
  assert.match(await page.innerText('.overview h2'), /1 из 4/)
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#save-web')])
  const content = await readFile(await file.path(), 'utf8')
  assert.ok(!content.includes('secret') && content.includes('fonts.googleapis.com'))
  await page.reload()
  assert.match(await page.innerText('.overview h2'), /1 из 4/)
  assert.deepEqual(requests, ['https://shop.example.com/'])
  await page.click('[data-do=edit]')
  await check('shop.example.com/missing')
  await page.getByText('Страница не найдена', { exact: true }).waitFor()
  assert.equal(await page.locator('.meter').count(), 0)
  await page.click('[data-do=edit]')
  await check('shop.example.com/unreadable')
  await page.waitForSelector('#alt-read')
  assert.equal(requests.filter((x) => x.includes('microlink')).length, 0)
  await page.setInputFiles('#markup-file', {
    name: 'site.html',
    mimeType: 'text/html',
    buffer: Buffer.from(html),
  })
  await page.locator('.meter').first().waitFor()
  assert.ok((await page.innerText('.titleRow')).includes('Файл HTML'))
  assert.ok(!requests.some((r) => /127\.0\.0\.1|localhost|youtube|fonts\.googleapis\.com/.test(r)))
  assert.deepEqual(errors, [])
})
