import { test } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { chromium } from 'playwright-core'
import { browserOptions } from '../app/engine.mjs'
import { start } from '../app/server.mjs'
import { readFile } from 'node:fs/promises'

async function setup(t) {
  const { server, url } = await start(0)
  t.after(() => server.close())
  const fixture = http.createServer((req, res) => {
    if (req.url === '/challenge') {
      res.writeHead(403, { 'Content-Type': 'text/html', 'cf-mitigated': 'challenge' })
      return res.end('Security check')
    }
    if (req.url === '/404') {
      res.writeHead(404, { 'Content-Type': 'text/html' })
      return res.end('Missing page')
    }
    if (req.url === '/resource') {
      res.writeHead(200, { 'Content-Type': 'text/html' })
      return res.end('<img src="/404"><main>Everything else works</main>')
    }
    if (req.url === '/dependency.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript' })
      return res.end("document.querySelector('#thirdparty').hidden=false")
    }
    res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8' })
    res.end(
      `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#eee;font:18px Arial;min-height:1800px}button{position:absolute;top:20vh;left:25vw;width:50vw;height:60vh;background:white}#thirdparty{height:65px;background:#d6fbdd}</style><button onclick="this.style.background='green';this.textContent='Готово'">Продолжить</button><div id="thirdparty" hidden>Доставка</div><script src="http://localhost:${fixture.address().port}/dependency.js"></script>`,
    )
  })
  await new Promise((resolve) => fixture.listen(0, '127.0.0.1', resolve))
  t.after(() => fixture.close())
  const browser = await chromium.launch({ ...browserOptions, chromiumSandbox: true })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 1280, height: 875 } })
  const issues = []
  page.on('pageerror', (err) => issues.push(err.message))
  page.setDefaultTimeout(15000)
  await page.goto(url)
  await page.fill('#url', 'http://127.0.0.1:' + fixture.address().port + '/')
  return { page, issues }
}
test('Свой URL, фильтр, исключение, экспорт, навигация, профили и история', async (t) => {
  const { page, issues } = await setup(t)
  await page.click('[data-do=domains]')
  await page.fill('#deny', 'localhost')
  await page.click('[data-do=set-domains]')
  await page.click('[data-do=save]')
  await page.fill('#profile-name', 'Без CDN')
  await page.click('#save-form button')
  await page.click('a[href="#profiles"]')
  await page.click('button.outline[data-do=apply]')
  await page.selectOption('#device', 'mobile')
  await page.click('#settings button[type=submit]')
  await page.waitForSelector('[data-do=allow]')
  assert.equal(await page.locator('.view img').count(), 2)
  assert.equal(
    await page
      .locator('.view img')
      .first()
      .evaluate((i) => i.naturalWidth),
    618,
  )
  await page.click('[data-do=allow]')
  await page.waitForSelector('#results [data-do=export]')
  await page.waitForSelector('.summary:has-text("localhost")')
  assert.equal(await page.locator('[data-do=allow]').count(), 0)
  const exportEvent = page.waitForEvent('download')
  await page.click('[data-do=export]')
  const file = await exportEvent
  const text = await readFile(await file.path(), 'utf8')
  assert.match(text, /localhost/)
  assert.equal(text.match(/data:image\/jpeg/g).length, 2)
  await page.reload()
  await page.waitForSelector('.view img')
  await page.click('nav a[href="#history"]')
  await page.waitForSelector('#found .row')
  assert.equal(await page.locator('#found .row').count(), 2)
  await page.setViewportSize({ width: 375, height: 720 })
  await page.locator('#found .name').first().click()
  await page.waitForSelector('.view img')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 375))
  assert.deepEqual(issues, [])
})
test('Ручной режим передаёт нажатия и прокрутку обоим браузерам', async (t) => {
  const { page, issues } = await setup(t)
  await page.selectOption('#mode', 'manual')
  await page.click('#settings button[type=submit]')
  await page.click('[data-do=confirm]')
  await page.waitForSelector('.view.active img')
  const images = () => page.locator('.view img').evaluateAll((items) => items.map((i) => i.src))
  const before = await images()
  await page.locator('.view.active').first().click()
  await page.waitForSelector('[data-do=frame][data-value="1"] .ok')
  await page.waitForSelector('.view.active')
  const after = await images()
  for (let n = 0; n < 2; n++) assert.equal(before[n] !== after[n], true)
  await page.click('[data-do=scroll-down]')
  await page.waitForSelector('[data-do=frame][data-value="2"] .ok')
  await page.click('[data-do=finish]')
  await page.waitForSelector('[data-do=export]')
  assert.deepEqual(issues, [])
})

test('Каталог, категории, отмена, профиль и точечный доступ на телефоне', async (t) => {
  const { page, issues } = await setup(t)
  const open = () => page.click('[data-do=catalog]')
  await open()
  await page.fill('#service-query', 'fonts.gstatic.com')
  assert.equal(await page.locator('.entry').count(), 1)
  await page.click('[data-key=fonts]')
  await page.click('.picker-bottom [data-do=close]')
  await open()
  assert.equal(await page.isChecked('[data-key=fonts]'), false)
  await page.fill('#service-query', 'mc.yandex.ru')
  assert.equal(await page.locator('.entry').count(), 1)
  await page.click('[data-key=metrika]')
  await page.fill('#service-query', '')
  await page.click('[data-section="Оплата"]')
  await page.click('#batch')
  assert.equal(await page.locator('.entry :checked').count(), 0)
  await page.click('#apply-services')
  assert.ok(await page.locator('#yandex').evaluate((e) => e.indeterminate))
  await page.click('[data-do=save]')
  await page.fill('#profile-name', 'Проверка каталога')
  await page.click('#save-form button')
  await page.click('#all')
  await page.click('nav a[href="#profiles"]')
  await page.click('button.outline[data-do=apply]')
  await page.setViewportSize({ width: 375, height: 720 })
  await open()
  await page.selectOption('#service-category', 'Отключённые')
  for (const key of ['stripe', 'metrika', 'google']) {
    assert.ok(await page.locator('[data-key=' + key + ']').count())
  }
  await page.selectOption('#service-category', 'Все сервисы')
  await page.fill('#service-query', 'google fonts')
  await page.click('[data-key=fonts]')
  assert.ok(await page.locator('.picker').evaluate((el) => el.scrollWidth === el.clientWidth))
  await page.click('#apply-services')
  const body = page.waitForRequest((r) => r.url().endsWith('/run'))
  await page.click('#settings button[type=submit]')
  const config = (await body).postDataJSON()
  assert.ok(config.fonts && !config.google && config.ymaps && !config.metrika && !config.stripe)
  await page.waitForSelector('[data-do=export]')
  assert.deepEqual(issues, [])
})

test('Восстановление после 404 страницы и диагностика 404 ресурса', async (t) => {
  const { page, issues } = await setup(t)
  const base = await page.inputValue('#url')
  await page.fill('#url', base + '404')
  await page.click('#settings button[type=submit]')
  await page.waitForSelector('[data-do=root-url]')
  assert.equal(await page.locator('.chain:has-text("HTTP 404")').count(), 2)
  assert.match(await page.innerText('#analysis'), /Обе сессии получили HTTP 404/)
  await page.click('[data-do=root-url]')
  await page.waitForSelector('.chain:has-text("HTTP 200")')
  await page.waitForSelector('[data-do=export]')
  assert.equal(await page.locator('[data-do=root-url]').count(), 0)
  await page.click('.summary:has-text("localhost") summary')
  await page.click('[data-do=deny-host]')
  await page.waitForSelector('[data-do=allow]')
  await page.click('[data-do=edit]')
  await page.fill('#url', base + 'resource')
  await page.click('#settings button[type=submit]')
  await page.waitForSelector('[data-do=export]')
  assert.match(await page.innerText('#analysis'), /отдельным ресурсам/)
  assert.equal(await page.locator('.lane .issue').count(), 0)
  await page.click('[data-do=filter][data-value=blocked]')
  assert.match(await page.innerText('#network-rows'), /по этому фильтру нет/)
  assert.deepEqual(issues, [])
})

test('Проверка безопасности в двух сессиях отличается от локальной блокировки', async (t) => {
  const { page, issues } = await setup(t)
  const target = (await page.inputValue('#url')) + 'challenge'
  await page.fill('#url', target)
  await page.selectOption('#mode', 'manual')
  await page.click('#settings button[type=submit]')
  await page.click('[data-do=confirm]')
  await page.getByText('Ждём завершения проверки Cloudflare', { exact: false }).waitFor()
  await page.waitForSelector('[data-do=export]')
  assert.match(
    await page.innerText('#analysis'),
    /обеих сессиях сайт показал проверку безопасности Cloudflare/,
  )
  assert.equal(await page.locator('.chain:has-text("HTTP 403")').count(), 2)
  assert.equal(await page.locator('[data-do=allow]').count(), 0)
  assert.equal(await page.locator('.view.active').count(), 0)
  assert.equal(await page.locator('.security-notice a').getAttribute('href'), target)
  assert.equal(await page.locator('.security-notice a').getAttribute('rel'), 'noopener noreferrer')
  await page.setViewportSize({ width: 375, height: 720 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 375))
  await page.click('nav a[href="#history"]')
  await page.locator('#found .row').first().waitFor()
  assert.match(await page.innerText('#found'), /Проверка сайта/)
  assert.deepEqual(issues, [])
})

test('Пресеты, время загрузки, сравнение снимков и переход в полный режим', async (t) => {
  const { page, issues } = await setup(t)
  await page.click('[data-do=preset][data-value=slow]')
  assert.equal(await page.inputValue('#rate'), '128')
  assert.ok(await page.isDisabled('#capture'))
  await page.click('[data-do=preset][data-value=own]')
  assert.equal(await page.inputValue('#rate'), '0')
  assert.equal(await page.inputValue('#capture'), 'fast')
  await page.click('#settings button[type=submit]')
  await page.waitForSelector('[data-do=compare]')
  await page.click('.timings summary')
  assert.match(await page.innerText('.timings'), /Первая отрисовка/)
  await page.click('[data-do=compare]')
  await page.locator('.wipe input').press('ArrowRight')
  assert.equal(await page.inputValue('.wipe input'), '51')
  await page.click('#difference')
  assert.ok(await page.isVisible('.wipe canvas'))
  assert.match(await page.innerText('.compare-info'), /Красным отмечено/)
  assert.doesNotMatch(await page.innerText('.compare-info'), /отмечено 0\s*%/)
  await page.click('#difference')
  await page.keyboard.press('Escape')
  const done = page.waitForRequest((r) => r.url().endsWith('/run'))
  await page.click('[data-do=full]')
  assert.equal((await done).postDataJSON().capture, 'full')
  await page.waitForSelector('[data-do=export]')
  await page.setViewportSize({ width: 375, height: 720 })
  await page.click('[data-do=compare]')
  assert.ok(await page.locator('#modal').evaluate((d) => d.scrollWidth <= d.clientWidth))
  await page.click('#modal [data-do=close]')
  await page.click('[data-do=edit]')
  await page.click('[data-do=presets]')
  await page.click('.preset-menu [data-value=clean]')
  assert.equal(await page.innerText('#domain-text'), 'Все домены')
  assert.deepEqual(issues, [])
})

test('Звуки включаются по выбору, запоминаются и не загружаются без действия', async (t) => {
  const { page, issues } = await setup(t)
  const sound = page.locator('[data-do=sound]')
  const played = () => page.evaluate(() => window.cues)
  await page.addInitScript(() => {
    window.cues = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.cues.push(args.slice(1))
      return start.apply(this, args)
    }
  })
  let requests = 0
  page.on('request', (req) => {
    if (req.url().endsWith('/ui-fx.wav')) requests++
  })
  await page.reload()
  await page.click('#all')
  assert.equal(await sound.getAttribute('aria-pressed'), 'false')
  assert.equal(requests, 0)
  await sound.click()
  await page.waitForFunction(() => window.cues.length === 1)
  await page.click('#google')
  await page.waitForFunction(() => window.cues.length === 2)
  assert.equal(requests, 1)
  assert.deepEqual(
    (await played()).map((c) => c[0]),
    [0.5, 0.25],
  )
  await page.reload()
  assert.equal(await sound.getAttribute('aria-pressed'), 'true')
  await page.setViewportSize({ width: 320, height: 680 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 320))
  await sound.click()
  await page.click('#all')
  assert.equal(requests, 1)
  assert.deepEqual(await played(), [])
  assert.deepEqual(issues, [])
})

test('A link from Pages imports validated settings without running a test', async (t) => {
  const { page, issues } = await setup(t)
  const posts = []
  page.on('request', (r) => {
    if (r.method() === 'POST') posts.push(new URL(r.url()).pathname)
  })
  const config = { url: 'example.org', rate: 128, device: 'mobile', google: false }
  await page.goto(page.url().split('#')[0] + '#prepare=' + encodeURIComponent(JSON.stringify(config)))
  await page.waitForFunction(() => document.querySelector('#url').value === 'https://example.org/')
  assert.equal(new URL(page.url()).hash, '#check')
  assert.equal(await page.inputValue('#device'), 'mobile')
  assert.equal(await page.inputValue('#rate'), '128')
  assert.deepEqual(posts, ['/prepare'])
  assert.deepEqual(issues, [])
})

test('Карта сервисов следует настройкам и открывает список отключённых', async (t) => {
  const { page, issues } = await setup(t)
  const cells = page.locator('.service-map i')
  const disabled = page.locator('.service-map .off')
  const count = await disabled.count()
  assert.ok(count > 0 && count < await cells.count())
  await page.click('.coverage')
  assert.equal(await page.inputValue('#service-category'), 'Отключённые')
  assert.equal(await page.locator('#service-list input').count(), count)
  await page.click('#enable-batch')
  await page.click('#apply-services')
  assert.equal(await disabled.count(), 0)
  await page.click('.coverage')
  assert.equal(await page.inputValue('#service-category'), 'Все сервисы')
  await page.keyboard.press('Escape')
  await page.click('#all')
  assert.equal(await disabled.count(), await cells.count())
  assert.deepEqual(issues, [])
})
