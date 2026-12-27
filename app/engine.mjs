import { serviceFor } from '../public/catalog.mjs'
import { createBrowserPool } from './browser.mjs'
export { browserOptions } from './browser.mjs'
import { blockedBy, isLocal } from './policy.mjs'

import { setTimeout as wait } from 'node:timers/promises'

export const devices = {
  desktop: { width: 1366, height: 850 },
  tablet: { width: 820, height: 1100 },
  mobile: { width: 412, height: 760 },
}
export function labels(cfg) {
  return [
    cfg.mode === 'purchase' ? 'Витрина' : 'Страница',
    ...(cfg.mode === 'purchase' ? ['Корзина', 'Доставка'] : cfg.steps.map((x) => x.title)),
  ]
}

class StepError extends Error {}
function describe(error) {
  if (error instanceof StepError) return error.message
  const cause = error.message.match(/net::([A-Z_]+)/)?.[1]
  if (cause) return 'Ошибка загрузки · ' + cause
  if (error.name === 'TimeoutError') return 'Истекло время ожидания.'
  if (/selector|querySelector/.test(error.message)) return 'Проверьте CSS-селектор.'
  return 'Не удалось выполнить действие.'
}
async function createLane(browser, cfg, index, register) {
  const context = await browser.newContext({
    viewport: devices[cfg.device],
    deviceScaleFactor: cfg.device === 'desktop' ? 1 : 1.5,
    locale: 'ru-RU',
    serviceWorkers: 'block',
    acceptDownloads: false,
    isMobile: cfg.device !== 'desktop',
    hasTouch: cfg.device !== 'desktop',
  })
  await register(context)
  const log = new Map(),
    page = await context.newPage()
  let phase = 0
  const answered = new WeakSet()
  let navigation = []
  function noteNavigation(req, status, failure = '') {
    if (!req.isNavigationRequest()) return
    try {
      if (req.frame() !== page.mainFrame()) return
    } catch {
      return
    } // A frame may be gone before its request is reported.
    const url = new URL(req.url())
    if (!/^https?:$/.test(url.protocol)) return
    // Keep only the current top-level redirect chain. Omit query parameters and fragments.
    if (!req.redirectedFrom()) navigation = []
    const entry = { status, failure, address: url.origin + url.pathname.slice(0, 512) }
    navigation.push(entry)
    return entry
  }
  page.on('popup', (pop) => pop.close().catch(() => {}))
  page.setDefaultTimeout(4500)
  const record = (url, kind, reason = '', status = '') => {
    let u
    try {
      u = new URL(url)
    } catch {
      return
    }
    const host = u.hostname
    if (!host || log.size >= 800) return
    const service = serviceFor(host, u.pathname)?.name || ''
    const key = [phase, host, kind, reason, service].join(' ')
    const item = log.get(key) || { phase, host, kind, reason, service, count: 0, paths: [] }
    // Never log tokens in query strings or capture response bodies.
    if (item.paths.length < 10) {
      const path = (status ? status + '  ' : '') + u.pathname.slice(0, 180)
      if (!item.paths.includes(path)) item.paths.push(path)
    }
    item.count++
    log.set(key, item)
  }
  const client = await context.newCDPSession(page)
  let bytes = 0
  const remote = new Set()
  client.on('Network.responseReceived', ({ requestId, response }) => {
    if (/^https?:/.test(response.url)) remote.add(requestId)
  })
  client.on('Network.loadingFinished', (ev) => {
    if (remote.delete(ev.requestId)) bytes += ev.encodedDataLength || 0
  })
  client.on('Network.loadingFailed', (ev) => remote.delete(ev.requestId))
  await client.send('Network.enable')
  await client.send('Network.setCacheDisabled', { cacheDisabled: true })
  if (index && cfg.rate)
    await client.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 75,
      downloadThroughput: cfg.rate * 125,
      uploadThroughput: cfg.rate * 125,
    })
  const denied = new WeakSet(),
    redirects = new Set()
  const reasonFor = ({ hostname: host, pathname }) => {
    if (isLocal(host) && !isLocal(cfg.host)) return 'Локальный ресурс'
    return index ? blockedBy(host, cfg, pathname) : ''
  }
  // Playwright routes only see the first URL in a redirect chain.
  {
    client.on('Fetch.requestPaused', async (event) => {
      const { requestId, request, redirectedRequestId } = event
      try {
        const reason = redirectedRequestId && reasonFor(new URL(request.url))
        if (reason) {
          redirects.add(request.url)
          record(request.url, 'blocked', reason)
          await client.send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' })
        } else await client.send('Fetch.continueRequest', { requestId })
      } catch {
        /* navigation was cancelled or the page closed */
      }
    })
    await client.send('Fetch.enable', { patterns: [{ urlPattern: '*', requestStage: 'Request' }] })
  }
  await context.route('**/*', async (route) => {
    const req = route.request(),
      url = new URL(req.url())
    const reason = reasonFor(url)
    if (reason) {
      denied.add(req)
      record(req.url(), 'blocked', reason)
      return route.abort('blockedbyclient')
    }
    return route.continue()
  })
  await context.routeWebSocket('**/*', (socket) => {
    const u = new URL(socket.url())
    let reason = index ? blockedBy(u.hostname, cfg) : ''
    if (reason || (isLocal(u.hostname) && !isLocal(cfg.host))) {
      record(u.href, 'blocked', reason || 'Локальный ресурс')
      return socket.close()
    }
    socket.connectToServer()
  })
  page.on('response', (res) => {
    if (res.status() >= 400) answered.add(res.request())
    const doc = noteNavigation(res.request(), res.status())
    if (doc && res.headers()['cf-mitigated'] === 'challenge') doc.challenge = true
    record(
      res.url(),
      doc?.challenge ? 'challenge' : res.status() >= 400 ? 'error' : 'ok',
      doc?.challenge
        ? 'Проверка Cloudflare · HTTP ' + res.status()
        : res.status() >= 400
          ? 'HTTP ' + res.status()
          : '',
      res.status(),
    )
  })
  page.on('requestfailed', (req) => {
    const failure = req.failure()?.errorText || 'Сетевая ошибка'
    if (answered.has(req)) return
    noteNavigation(
      req,
      null,
      denied.has(req) || redirects.has(req.url()) ? reasonFor(new URL(req.url())) : failure,
    )

    if (!denied.has(req) && !redirects.has(req.url()))
      record(req.url(), 'error', req.failure()?.errorText || 'Сетевая ошибка')
  })
  return {
    page,
    context,
    log,
    navigation: () => navigation.slice(),
    async quickShot() {
      const { data } = await client.send('Page.captureScreenshot', {
        format: 'jpeg',
        quality: 90,
        fromSurface: true,
        optimizeForSpeed: true,
      })
      return 'data:image/jpeg;base64,' + data
    },
    bytes: () => bytes,
    phase: (n) => {
      phase = n
    },
  }
}

async function visibleButton(page, pattern) {
  return page
    .getByRole('button', { name: pattern })
    .or(page.getByRole('link', { name: pattern }))
    .filter({ visible: true })
    .first()
}
async function safeClick(element) {
  if (element.waitFor) await element.waitFor({ state: 'visible' })
  else await element.waitForElementState('visible')
  const danger = await element.evaluate((el) => {
    const label = [el.innerText, el.value, el.title, el.getAttribute('aria-label')].join(' ')
    return /оплатить|подтвердить заказ|сделать заказ|в один клик|купить сейчас|отправить|удалить|buy now|pay now|place order|confirm order|delete|submit order/i.test(
      label,
    )
  })
  if (danger) throw new StepError('Действие остановлено до подтверждения или оплаты.')
  await element.click()
}
async function purchase(page, n) {
  if (n === 1) {
    const add = await visibleButton(page, /^(?:добавить в корзину|в корзину|add to (?:cart|bag))\s*$/i)
    if (!(await add.isVisible())) {
      try {
        await add.waitFor({ timeout: 2600 })
      } catch {
        throw new StepError('Не найдена кнопка «В корзину». Укажите страницу товара или свои шаги.')
      }
    }
    await safeClick(add)
    {
      const changed = page
        .getByText(
          /добавлен.{0,15}в корзину|в корзине|перейти в корзину|added to (?:cart|bag)|view cart|корзина\s*\(?[1-9]/i,
        )
        .filter({ visible: true })
        .first()
      try {
        await changed.waitFor({ timeout: 3700 })
      } catch {
        throw new StepError(
          'Клик выполнен, но добавление не подтверждено. Проверьте снимок или задайте свои шаги.',
        )
      }
    }
    return
  }
  const delivery = page
    .getByText(
      /выберите (?:способ доставки|пункт выдачи)|выбрать пункт выдачи|способ доставки|адрес доставки|shipping method|delivery address|pickup point/i,
    )
    .filter({ visible: true })
    .first()
  for (let i = 0; i < 2; i++) {
    if (await delivery.isVisible()) return
    const next = await visibleButton(
      page,
      i === 0
        ? /^(?:перейти в корзину|в корзине|открыть корзину|корзина|view cart|go to cart)(?:\s*\(?\d+\)?)?$/i
        : /^(?:перейти к оформлению|доставка|выбрать доставку|proceed to checkout|shipping)$/i,
    )
    if (await next.isVisible()) {
      await safeClick(next)
      await wait(550)
    }
  }
  try {
    await delivery.waitFor({ timeout: 2700 })
  } catch {
    throw new StepError('Блок доставки не найден. Проверьте снимок или укажите свой селектор.')
  }
}
// Only observe the site's own top-level navigation, without reloading or interacting.
const settleMs = 8000
async function waitForDocument(lane, signal, notify) {
  if (!lane.navigation().at(-1)?.challenge) return 0
  const started = Date.now()
  notify()
  while (Date.now() - started < settleMs) {
    await wait(125, undefined, { signal })
    const doc = lane.navigation().at(-1)
    if (doc?.challenge || (doc?.status >= 300 && doc.status < 400)) continue
    if (!doc?.failure) {
      await lane.page.waitForLoadState('domcontentloaded', { timeout: 4000 }).catch(() => {})
      await wait(350, undefined, { signal })
      if (lane.navigation().at(-1)?.challenge) continue
    }
    break
  }
  return Date.now() - started
}
// Limit the visual wait only for a quick, single-page check. Do not remove
// requests, change the selected bandwidth, or reuse the other session's cache.
async function firstView(page, signal) {
  await wait(110, undefined, { signal })
  return page
    .waitForFunction(
      () => {
        if (!document.body) return false
        const visible = (el) => {
          const rect = el.getBoundingClientRect()
          return rect.top < innerHeight && rect.bottom > 0 && rect.left < innerWidth && rect.right > 0
        }
        const images = Array.from(document.images)
        return (
          (document.body.innerText.trim() ||
            document.querySelector('svg,video,canvas,iframe') ||
            images.length) &&
          !images.some((img) => !img.complete && visible(img)) &&
          document.fonts.status !== 'loading'
        )
      },
      null,
      { timeout: 1300, polling: 70 },
    )
    .then((handle) => handle.dispose())
    .then(() => true)
    .catch(() => false)
}
async function timings(page) {
  const values = await page
    .evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0]
      if (!nav) return null
      const ms = (n) => (n > 0 ? Math.round(n) : null)
      return {
        ttfb: ms(nav.responseStart),
        dom: ms(nav.domContentLoadedEventEnd),
        paint: ms(performance.getEntriesByName('first-contentful-paint')[0]?.startTime),
        load: ms(nav.loadEventEnd),
      }
    })
    .catch(() => null)
  if (!values) return null
  return Object.fromEntries(
    ['ttfb', 'dom', 'paint', 'load'].map((key) => [
      key,
      Number.isFinite(values[key]) && values[key] >= 0 ? Math.round(values[key]) : null,
    ]),
  )
}
async function capture(lane, cfg, n, signal, input, notify) {
  const { page, log } = lane
  lane.phase(n)
  const start = Date.now()
  let error = ''
  let waited = 0
  let partial = false
  const quick = cfg.capture === 'fast' && cfg.mode === 'page' && !cfg.rate
  try {
    if (n === 0) {
      const res = await page.goto(cfg.url, {
        waitUntil: 'domcontentloaded',
        timeout: cfg.rate ? 36000 : 20000,
      })
      if (!res) throw new StepError('Браузер не получил ответ страницы.')
      if (!quick)
        await page.waitForLoadState('load', { timeout: cfg.rate ? 10000 : 4000 }).catch(() => {
          partial = true
        })
      await page.locator('body').waitFor({ state: 'attached' })
    } else if (input) {
      if (input.type === 'scroll') {
        await page.mouse.move(devices[cfg.device].width / 2, devices[cfg.device].height / 2)
        await page.mouse.wheel(0, input.delta)
      } else if (input.type === 'click') {
        // Resolve each pane against its own current document, without forwarding text or credentials.
        const node = await page.evaluateHandle(({ x, y }) => {
          const el = document.elementFromPoint(x * innerWidth, y * innerHeight)
          return el?.closest('a,button,input,[role="button"],summary,label,select') || el
        }, input)
        try {
          const el = node.asElement()
          if (
            !el ||
            (await el.evaluate((e) =>
              e.matches('iframe,input[type=password],input[type=file],input[type=submit]'),
            ))
          )
            throw new StepError('Этот элемент недоступен для нажатия.')
          await safeClick(el)
        } finally {
          await node.dispose()
        }
      }
    } else if (cfg.mode === 'purchase') await purchase(page, n)
    else {
      const step = cfg.steps[n - 1]
      const element = page
        .locator('css=' + step.selector)
        .filter({ visible: true })
        .first()
      if (step.type === 'click') await safeClick(element)
      else {
        await element.waitFor({ state: 'visible' })
        await element.scrollIntoViewIfNeeded()
      }
    }
    if (quick) partial = !(await firstView(page, signal))
    else await wait(input ? 220 : 350, undefined, { signal })
    waited = await waitForDocument(lane, signal, notify)
    if (
      n === 0 &&
      !(await page
        .locator('body')
        .evaluate((b) => b.innerText.trim() || b.querySelector('img,svg,video,canvas,iframe') !== null))
    )
      throw new StepError('Страница открылась без видимого содержания.')
  } catch (err) {
    error = describe(err)
  }
  signal.throwIfAborted()
  const ms = Date.now() - start
  let image = ''
  const navigation = lane.navigation()
  const main = navigation.at(-1)
  if (main?.status >= 400)
    error = main.status === 404 ? 'Страница не найдена · HTTP 404' : 'Страница вернула HTTP ' + main.status
  if (main?.challenge) error = 'Проверка безопасности Cloudflare · HTTP ' + main.status
  if (main?.failure) {
    error = main.failure.startsWith('net::')
      ? 'Ошибка загрузки · ' + main.failure.slice(5)
      : 'Доступ ограничен · ' + main.failure
  }
  if (!main?.failure && !(n === 0 && error.startsWith('Ошибка загрузки')))
    try {
      const shot = await page.screenshot({
        type: 'jpeg',
        quality: 94,
        timeout: quick ? 1400 : 6000,
        animations: 'disabled',
      })
      image = 'data:image/jpeg;base64,' + shot.toString('base64')
    } catch {
      if (quick && !signal.aborted) image = await lane.quickShot().catch(() => '')
      if (!image) error ||= 'Снимок страницы недоступен.'
    }
  const timing = n === 0 && image ? await timings(page) : null
  return {
    timing,
    partial: partial || Boolean(quick && timing && !timing.load),
    image,
    waited,
    ms,
    error,
    navigation,
    bytes: lane.bytes(),
    requests: [...log.values()].map((item) => ({ ...item })),
  }
}

// One fresh context per lane. Advance both through the same step before moving on.
export async function run(cfg, emit, signal, manual, shared) {
  const names = labels(cfg)
  emit({ type: 'start', names, cfg })
  const pool = shared || createBrowserPool()
  const contexts = new Set()
  let finished = false
  const close = () => {
    finished = true
    return Promise.all([...contexts].map((c) => c.close().catch(() => {})))
  }
  const register = async (context) => {
    if (finished || signal.aborted) {
      await context.close().catch(() => {})
      throw Error('Проверка остановлена.')
    }
    contexts.add(context)
  }
  signal.throwIfAborted()
  const browser = await pool.acquire()
  try {
    signal.throwIfAborted()
    signal.addEventListener('abort', close, { once: true })
    const lanes = await Promise.all([0, 1].map((i) => createLane(browser, cfg, i, register)))
    let previous = []
    let input
    for (let n = 0; n < names.length; n++) {
      signal.throwIfAborted()
      emit({ type: 'progress', n, title: names[n] })
      let reported = false
      const notify = () => {
        if (!reported) emit({ type: 'waiting', n, seconds: settleMs / 1000 })
        reported = true
      }
      let preview
      const pair = await Promise.all(
        lanes.map((lane, i) =>
          previous[i]?.error && cfg.mode !== 'manual'
            ? { ...previous[i], skipped: true }
            : capture(lane, cfg, n, signal, input, notify).then((item) => {
                if (n === 0 && !preview)
                  preview = setTimeout(() => {
                    if (!signal.aborted) emit({ type: 'preview', index: i, item })
                  }, 180)
                return item
              }),
        ),
      ).finally(() => clearTimeout(preview))
      previous = pair
      emit({ type: 'step', n, pair })
      // Never send the next action to a security page or compare mismatched steps.
      if (pair.some((item) => item.navigation.at(-1)?.challenge)) break
      if (cfg.mode === 'manual' && n < 24 && manual) {
        emit({ type: 'ready' })
        input = await manual()
        if (!input || input.type === 'finish') break
        names.push(input.type === 'click' ? 'Нажатие' : input.type === 'scroll' ? 'Прокрутка' : 'Снимок')
      } else if (pair.every((f) => f.error)) break
    }
    emit({ type: 'done' })
  } finally {
    signal.removeEventListener('abort', close)
    await close()
    pool.release()
    if (!shared) await pool.close()
  }
}
