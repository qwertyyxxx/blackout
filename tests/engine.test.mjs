import { test } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { normalize, blockedBy } from '../app/policy.mjs'
import { run } from '../app/engine.mjs'

const execute = async (config) => {
  const frames = []
  await run(
    normalize(config),
    (ev) => {
      if (ev.type === 'step') frames.push(ev.pair)
    },
    new AbortController().signal,
  )
  return frames
}
test('Домен, исключение и границы поддоменов', () => {
  const cfg = normalize({
    url: 'shop.example.org/p',
    google: false,
    cloudflare: false,
    deny: 'cdn.com',
    exceptions: 'maps.googleapis.com',
  })
  assert.equal(cfg.url, 'https://shop.example.org/p')
  for (const d of ['abc.google.com', 'cdnjs.cloudflare.com', 'www.cdn.com']) assert.ok(blockedBy(d, cfg))
  for (const d of ['notgoogle.com', 'cdn.com.example', 'maps.googleapis.com'])
    assert.equal(blockedBy(d, cfg), '')
  assert.throws(() => normalize({ url: 'file:///etc/hosts' }))
  assert.throws(() => normalize({ url: 'https://test:demo@example.org' }))
  assert.throws(() => normalize({ url: 'example.org', allow: 'https://example.net' }))
  const ru = normalize({ url: 'shop.net', onlyRU: true })
  assert.ok(!blockedBy('shop.net', ru) && !blockedBy('example.ru', ru) && blockedBy('test.com', ru))
  const list = normalize({ url: 'shop.net', firstParty: true, allow: 'cdn.org' })
  assert.ok(!blockedBy('shop.net', list) && !blockedBy('cdn.org', list) && blockedBy('cdn.net', list))
})
test('Любой запуск требует адрес сайта, устройство настраивается', () => {
  assert.throws(() => normalize({ demo: true }))
  const config = normalize({ url: 'https://shop.example.net', youtube: false, yandex: false })
  assert.equal(config.device, 'desktop')
  assert.equal(blockedBy('i.ytimg.com', config), 'YouTube')
  assert.equal(blockedBy('api-maps.yandex.ru', config), 'Яндекс')
  assert.equal(blockedBy('example.org', config), '')
})
test('Обычный сайт, действие и проверка зависимости после редиректа', async (t) => {
  const fixture = http.createServer((req, res) => {
    if (req.url === '/go') {
      res.writeHead(302, { Location: 'http://localhost:' + fixture.address().port + '/map.js' })
      return res.end()
    }
    if (req.url === '/map.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript' })
      return res.end('window.ready=true')
    }
    res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8' })
    res.end(
      '<script src="/go"></script><button id="a" onclick="if(window.ready)document.querySelector(\'#b\').hidden=false">Добавить</button><div id="b" hidden>Товар добавлен</div>',
    )
  })
  await new Promise((resolve) => fixture.listen(0, '127.0.0.1', resolve))
  t.after(() => fixture.close())
  const url = 'http://127.0.0.1:' + fixture.address().port
  const config = {
    url,
    mode: 'custom',
    steps: [
      { type: 'click', selector: '#a' },
      { type: 'visible', selector: '#b' },
    ],
    deny: 'localhost',
  }
  const frames = await execute(config)
  assert.equal(frames[2][0].error, '')
  assert.ok(frames[2][1].error)
  assert.ok(frames[2][1].requests.some((r) => r.kind === 'blocked' && r.host === 'localhost'))
})
test('Лимит пропускной способности применяется к реальной странице', async (t) => {
  const fixture = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8' })
    res.end('<link rel="icon" href="data:,"><main>Сеть</main>' + ' '.repeat(40000))
  })
  await new Promise((resolve) => fixture.listen(0, '127.0.0.1', resolve))
  t.after(() => fixture.close())
  const url = 'http://127.0.0.1:' + fixture.address().port
  const [[normal, slow]] = await execute({ url, mode: 'page', rate: 128 })
  assert.equal(normal.error, '')
  assert.equal(slow.error, '')
  assert.ok(slow.ms > normal.ms + 1000, JSON.stringify([normal.ms, slow.ms]))
})
test('Покупка на самостоятельном тестовом стенде останавливается на выборе доставки', async (t) => {
  let ordered = false
  const fixture = http.createServer((req, res) => {
    if (req.url === '/pay') ordered = true
    res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8' })
    res.end(`<button onclick="this.innerText='В корзине';this.onclick=()=>document.getElementById('d').hidden=false">В корзину</button>
     <section id="d" hidden><label>Способ доставки</label><a href="/pay">Оплатить</a></section>`)
  })
  await new Promise((resolve) => fixture.listen(0, '127.0.0.1', resolve))
  t.after(() => fixture.close())
  const frames = await execute({ mode: 'purchase', url: 'http://127.0.0.1:' + fixture.address().port })
  assert.equal(frames.length, 3)
  assert.ok(frames.flat().every((item) => !item.error))
  assert.equal(ordered, false)
})

test('Все правила каталога работают с поддоменами, точечными исключениями и границами имён', async () => {
  const { catalog, serviceFor } = await import('../public/catalog.mjs')
  assert.equal(new Set(catalog.map((s) => s.key)).size, catalog.length)
  const hosts = catalog.flatMap((s) => s.hosts)
  assert.equal(new Set(hosts).size, hosts.length)
  const url = 'shop.example'
  const original = normalize({ url })
  for (const s of catalog) {
    const cfg = normalize({ url, [s.key]: false })
    for (const host of s.hosts) {
      assert.equal(serviceFor(host)?.key, s.key, host)
      assert.equal(blockedBy('cdn.' + host, cfg), s.name, host)
      assert.equal(blockedBy(host, original), '', host)
      assert.equal(blockedBy(host + '.example', cfg), '')
      assert.equal(blockedBy(host, { ...cfg, exceptions: [host] }), '')
    }
  }
  const specific = normalize({ url, google: false, fonts: true, ymaps: false })
  assert.equal(blockedBy('fonts.gstatic.com', specific), '')
  assert.ok(blockedBy('maps.gstatic.com', specific))
  assert.ok(blockedBy('api-maps.yandex.ru', specific))
  assert.equal(blockedBy('mc.yandex.ru', specific), '')
  const captcha = normalize({ url, recaptcha: false })
  assert.equal(blockedBy('www.google.com', captcha, '/recaptcha/api.js'), 'reCAPTCHA')
  assert.equal(blockedBy('www.google.com', captcha, '/'), '')
  assert.equal(normalize({ url: 'shop.example/?next=https://shop.example/foo' }).host, url)
})

test('404 ресурса и переход по кнопке через 302 на страницу 404', async (t) => {
  const fixture = http.createServer((req, res) => {
    if (req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html' })
      return res.end('<img src="/missing.png?secret=test"><a id="open" href="/go">Next</a>')
    }
    if (req.url === '/go') {
      res.writeHead(302, { Location: '/missing-page?secret=test#anchor' })
      return res.end()
    }
    res.writeHead(404, { 'Content-Type': 'text/html' })
    res.end('No content')
  })
  await new Promise((resolve) => fixture.listen(0, '127.0.0.1', resolve))
  t.after(() => fixture.close())
  const url = 'http://127.0.0.1:' + fixture.address().port
  const frames = await execute({
    url,
    mode: 'custom',
    steps: [
      { type: 'click', selector: '#open' },
      { type: 'visible', selector: '#not-an-element' },
    ],
  })
  assert.equal(frames.length, 2)
  for (const item of frames[0]) {
    assert.equal(item.error, '')
    assert.equal(item.navigation.at(-1).status, 200)
    assert.ok(
      item.requests.some((r) => r.reason === 'HTTP 404' && r.paths.some((p) => p.endsWith('/missing.png'))),
    )
  }
  for (const item of frames[1]) {
    assert.match(item.error, /HTTP 404/)
    assert.deepEqual(
      item.navigation.map((s) => s.status),
      [302, 404],
    )
    assert.equal(item.navigation.at(-1).address, url + '/missing-page')
    assert.doesNotMatch(JSON.stringify([item.navigation, item.requests]), /secret|anchor/)
  }
})

test('Промежуточный экран сам сменился страницей, браузер продолжает сценарий без повторного запуска', async (t) => {
  let visits = 0
  const fixture = http.createServer((req, res) => {
    if (req.url === '/opening') {
      visits++
      res.writeHead(403, { 'cf-mitigated': 'challenge', 'Content-Type': 'text/html' })
      return res.end('<main>Please wait</main><script>setTimeout(()=>location.replace("/done"),950)</script>')
    }
    res.writeHead(200, { 'Content-Type': 'text/html' })
    res.end('<main id="done">Ready</main>')
  })
  await new Promise((resolve) => fixture.listen(0, '127.0.0.1', resolve))
  t.after(() => fixture.close())
  const url = 'http://127.0.0.1:' + fixture.address().port + '/opening'
  const frames = await execute({ url, mode: 'custom', steps: [{ type: 'visible', selector: '#done' }] })
  assert.equal(visits, 2)
  assert.equal(frames.length, 2)
  for (const item of frames[0]) {
    assert.ok(item.waited > 0)
    assert.equal(item.navigation.at(-1).status, 200)
    assert.equal(item.requests.filter((r) => r.kind === 'error').length, 0)
  }
  assert.ok(frames.flat().every((item) => !item.error))
})

test('Быстрый режим не ждёт изображение ниже экрана, полный видит загрузку', async (t) => {
  const fixture = http.createServer((req, res) => {
    if (req.url === '/below.svg') {
      const id = setTimeout(() => {
        res.writeHead(200, { 'Content-Type': 'image/svg+xml' })
        res.end('<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50"/>')
      }, 1600)
      res.on('close', () => clearTimeout(id))
      return
    }
    res.writeHead(200, { 'Content-Type': 'text/html' })
    res.end('<main style="height:3000px">Hello</main><img src="/below.svg">')
  })
  await new Promise((resolve) => fixture.listen(0, '127.0.0.1', resolve))
  t.after(() => fixture.close())
  const url = 'http://127.0.0.1:' + fixture.address().port
  const [fast] = await execute({ url, capture: 'fast' })
  const [full] = await execute({ url, capture: 'full' })
  assert.ok(fast.every((item) => item.partial && item.image && item.timing?.dom && !item.timing.load))
  assert.ok(full.every((item) => !item.partial && item.image && item.timing?.load >= 1500))
  assert.equal(normalize({ url, capture: 'fast', rate: 128 }).capture, 'full')
  assert.equal(normalize({ url, capture: 'fast', mode: 'purchase' }).capture, 'full')
})

test('Один процесс Chrome сохраняет изоляцию запусков и закрывает контексты после отмены', async (t) => {
  const { createBrowserPool } = await import('../app/browser.mjs')
  const pool = createBrowserPool()
  const browser = await pool.acquire()
  t.after(async () => {
    pool.release()
    await pool.close()
  })
  const fixture = http.createServer((req, res) => {
    if (req.url === '/wait') return
    res.writeHead(req.headers.cookie ? 409 : 200, { 'Content-Type': 'text/html', 'Set-Cookie': 'visited=1' })
    res.end('<p>ok</p>')
  })
  await new Promise((resolve) => fixture.listen(0, '127.0.0.1', resolve))
  t.after(() => fixture.close())
  const url = 'http://127.0.0.1:' + fixture.address().port
  const controller = new AbortController()
  const other = run(
    normalize({ url: url + '/wait' }),
    (ev) => {
      if (ev.type === 'progress') setTimeout(() => controller.abort(), 80)
    },
    controller.signal,
    undefined,
    pool,
  )
  const check = async () => {
    let pair
    await run(
      normalize({ url, capture: 'fast' }),
      (ev) => {
        if (ev.pair) pair = ev.pair
      },
      new AbortController().signal,
      undefined,
      pool,
    )
    assert.ok(pair.every((item) => !item.error && item.navigation.at(-1).status === 200))
  }
  await Promise.all([assert.rejects(other), check()])
  await check()
  assert.equal(browser.contexts().length, 0)
  assert.ok(browser.isConnected())
})
