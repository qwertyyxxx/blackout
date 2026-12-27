import http from 'node:http'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { normalize } from './policy.mjs'
import { createBrowserPool } from './browser.mjs'
import { run } from './engine.mjs'

const files = new Map(
  [
    'index.html',
    'ui.css',
    'main.js',
    'feedback.js',
    'ui-fx.wav',
    'catalog.mjs',
    'picker.js',
    'compare.js',
    'store.js',
    'wave.js',
    'logo.svg',
    'symbols.svg',
  ].map((f) => ['/' + f, 'public/' + f]),
)
for (const font of ['cyrillic', 'latin'])
  files.set(
    '/' + font + '.woff2',
    'node_modules/@fontsource-variable/inter/files/inter-' + font + '-wght-normal.woff2',
  )
const mime = {
  html: 'text/html; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  wav: 'audio/wav',
}

export function start(port = 4173) {
  const pool = createBrowserPool()
  let active = 0
  const sessions = new Map()
  const server = http.createServer(async (req, res) => {
    const send = (code, msg) => {
      res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end(msg)
    }
    const host = req.headers.host
    const address = server.address()
    if (!address || !['127.0.0.1:' + address.port, 'localhost:' + address.port].includes(host))
      return send(403, 'Недопустимый адрес.')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
    )
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cache-Control', 'no-store')
    const path = req.url.split('?')[0]
    if (req.method === 'GET') {
      if (path === '/health') return send(200, 'OK')
      const file = files.get(path === '/' ? '/index.html' : path)
      if (!file) return send(404, 'Не найдено')
      try {
        const data = await readFile(new URL('../' + file, import.meta.url))
        res.writeHead(200, { 'Content-Type': mime[file.split('.').at(-1)] })
        return res.end(data)
      } catch {
        return send(500, 'Не удалось загрузить файл приложения.')
      }
    }
    if (
      req.method !== 'POST' ||
      !['/run', '/input', '/prepare'].includes(path) ||
      req.headers.origin !== 'http://' + host ||
      req.headers['content-type'] !== 'application/json'
    )
      return send(403, 'Откройте приложение локально.')
    let cfg
    try {
      let body = ''
      req.setEncoding('utf8')
      for await (const part of req) {
        body += part
        if (body.length > 65536) throw Error('Слишком много настроек.')
      }
      const data = JSON.parse(body)
      if (path === '/input') {
        const session = sessions.get(data.session)
        if (!session?.next) return send(409, 'Сессия ещё не готова или уже завершена.')
        const { type, x, y, delta } = data
        if (
          !['finish', 'click', 'scroll', 'snapshot'].includes(type) ||
          (type === 'click' && ![x, y].every((v) => Number.isFinite(v) && v >= 0 && v < 1)) ||
          (type === 'scroll' && (!Number.isFinite(delta) || Math.abs(delta) > 2400))
        )
          return send(400, 'Недопустимое действие.')
        const next = session.next
        session.next = null
        next({ type, x, y, delta })
        return send(200, 'OK')
      }
      cfg = normalize(data)
      if (path === '/prepare') return send(200, JSON.stringify(cfg))
    } catch (err) {
      return send(400, err.message)
    }
    if (active >= 2) return send(429, 'Уже запущены две проверки. Дождитесь окончания.')
    active++
    const controller = new AbortController()
    const emit = (data) => {
      if (!res.destroyed && !res.writableEnded) res.write(JSON.stringify(data) + '\n')
    }
    res.on('close', () => controller.abort())
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8' })
    const id = randomUUID(),
      session = {}
    if (cfg.mode === 'manual') {
      sessions.set(id, session)
      emit({ type: 'session', id })
    }
    const timeout = setTimeout(
      () => {
        emit({ type: 'error', message: 'Время сессии истекло.' })
        controller.abort()
      },
      cfg.mode === 'manual' ? 600000 : 120000,
    )
    try {
      await run(
        cfg,
        emit,
        controller.signal,
        () =>
          new Promise((resolve) => {
            const finish = () => resolve({ type: 'finish' })
            if (controller.signal.aborted) return finish()
            controller.signal.addEventListener('abort', finish, { once: true })
            const idle = setTimeout(finish, 90000)
            session.next = (event) => {
              clearTimeout(idle)
              controller.signal.removeEventListener('abort', finish)
              resolve(event)
            }
          }),
        pool,
      )
    } catch (err) {
      if (!controller.signal.aborted) {
        console.error(err.message.slice(0, 350))
        emit({
          type: 'error',
          message: /launch|executable/i.test(err.message)
            ? 'Не удалось запустить Chrome. Проверьте установку браузера.'
            : 'Браузер прервал проверку. Попробуйте ещё раз.',
        })
      }
    } finally {
      clearTimeout(timeout)
      sessions.delete(id)
      active--
      res.end()
    }
  })
  server.once('close', pool.close)
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () =>
      resolve({ server, url: 'http://127.0.0.1:' + server.address().port }),
    )
  })
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { url } = await start(Number(process.env.PORT || 4173))
  console.log('Blackout Simulator · ' + url)
}
