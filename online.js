import { blockedBy, domainList, inList, serviceFor } from './catalog.js?v=2.4.0'

const endpoint = 'https://blackout.bulat123boss.chatgpt.site/analyze'
const maxBytes = 1500000
const addressError = 'Введите публичный HTTPS-адрес без логина, пароля и нестандартного порта.'
const labels = {
  script: 'Скрипты',
  style: 'Стили',
  font: 'Шрифты',
  image: 'Изображения',
  media: 'Медиа',
  frame: 'Виджеты',
  other: 'Прочее',
}

export function onlineConfig(config) {
  let url
  const raw = config.url.trim()
  try {
    url = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : 'https://' + raw)
  } catch {
    throw Error(addressError)
  }
  const host = url.hostname
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    url.href.length > 2048 ||
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/.test(host) ||
    /(?:^|\.)(?:localhost|local|localdomain|internal|onion|lan|arpa|invalid|test|example|home|alt|nip\.io|sslip\.io|chatgpt\.site)$/.test(
      host,
    )
  )
    throw Error(addressError)
  url.search = url.hash = ''
  return {
    ...config,
    host,
    url: url.href,
    allow: domainList(config.allow),
    deny: domainList(config.deny),
    exceptions: domainList(config.exceptions),
  }
}

// Never attach parsed elements to a browsing context, even briefly.
export function readMarkup(text, address, status, bytes, source) {
  const template = document.implementation.createHTMLDocument('').createElement('template')
  template.innerHTML = text
  const root = template.content
  const result = {
    protocol: 1,
    chain: [{ address, status }],
    source,
    bytes,
    partial: bytes >= maxBytes,
    resources: [],
    challenge: !!root.querySelector(
      '#challenge-running,#challenge-form,script[src*="/cdn-cgi/challenge-platform/"]',
    ),
  }
  if (status >= 400 || result.challenge) return result
  let base = address
  try {
    base = new URL(root.querySelector('base[href]').getAttribute('href'), address)
  } catch {}
  const seen = new Set()
  function add(raw, type) {
    if (!raw || raw.startsWith('#') || raw.length > 3072) return
    let link
    try {
      link = new URL(raw, base)
    } catch {
      return
    }
    if (!['http:', 'https:'].includes(link.protocol) || link.username || link.password) return
    link.hash = ''
    if (seen.has(link.href)) return
    if (seen.size >= 450) {
      result.partial = true
      return
    }
    seen.add(link.href)
    result.resources.push({ host: link.hostname, path: link.pathname.slice(0, 180), type })
  }
  const tags = {
    script: 'script',
    img: 'image',
    iframe: 'frame',
    audio: 'media',
    video: 'media',
    source: 'media',
    embed: 'frame',
  }
  for (const tag of root.querySelectorAll(
    'link[href],script[src],img[src],iframe[src],audio[src],video,source[src],embed[src]',
  )) {
    if (tag.localName !== 'link') {
      add(tag.getAttribute('src'), tags[tag.localName])
      if (tag.localName === 'video') add(tag.getAttribute('poster'), 'image')
      continue
    }
    const rel = (tag.getAttribute('rel') || '').toLowerCase().split(/\s+/)
    const as = tag.getAttribute('as')
    if (rel.includes('stylesheet')) add(tag.getAttribute('href'), 'style')
    else if (rel.includes('modulepreload')) add(tag.getAttribute('href'), 'script')
    else if (rel.includes('preload'))
      add(tag.getAttribute('href'), ['image', 'script', 'style', 'font'].includes(as) ? as : 'other')
  }
  return result
}

async function limited(response, limit) {
  const reader = response.body.getReader()
  const buffer = new Uint8Array(limit)
  let length = 0
  try {
    while (length < limit) {
      const { done, value } = await reader.read()
      if (done) break
      const part = value.subarray(0, limit - length)
      buffer.set(part, length)
      length += part.length
    }
  } finally {
    reader.cancel().catch(() => {})
  }
  return buffer.subarray(0, length)
}

const opts = (signal, ms) => ({
  signal: AbortSignal.any([signal, AbortSignal.timeout(ms)]),
  credentials: 'omit',
  cache: 'no-store',
  referrerPolicy: 'no-referrer',
  redirect: 'error',
})

async function direct(url, signal) {
  const response = await fetch(url, opts(signal, 8500))
  if (!response.ok) return readMarkup('', url, response.status, 0, 'Браузер')
  if (!/^(text\/html|application\/xhtml\+xml)\b/i.test(response.headers.get('content-type'))) {
    response.body?.cancel().catch(() => {})
    throw Error('format')
  }
  const buffer = await limited(response, maxBytes)
  return readMarkup(new TextDecoder().decode(buffer), url, response.status, buffer.length, 'Браузер')
}

export async function inspectPage(url, signal, alternate = false) {
  if (alternate) {
    const query = new URLSearchParams({
      url,
      'data.html.selector': 'html',
      'data.html.type': 'html',
      javascript: 'false',
    })
    try {
      const res = await fetch('https://api.microlink.io/?' + query, opts(signal, 16000))
      if (res.status === 429) throw Error('quota')
      if (!res.ok) throw Error()
      const { data } = JSON.parse(new TextDecoder().decode(await limited(res, 3500000)))
      if (typeof data?.html !== 'string' || !data.html.trim()) throw Error()
      const buf = new TextEncoder().encode(data.html).subarray(0, maxBytes)
      return readMarkup(
        new TextDecoder().decode(buf),
        url,
        null,
        buf.length,
        'Microlink · возможна копия из кеша',
      )
    } catch (e) {
      throw Error(
        e.message === 'quota'
          ? 'Лимит Microlink исчерпан. Попробуйте позже.'
          : 'Microlink не смог получить разметку. Проверьте адрес или попробуйте другой сайт.',
      )
    }
  }
  try {
    return await direct(url, signal)
  } catch (e) {
    if (e.message === 'format') throw Error('По адресу нет HTML-страницы.')
    signal.throwIfAborted()
  }
  let data
  try {
    const res = await fetch(endpoint, { ...opts(signal, 9000), method: 'POST', body: url })
    data = await res.json()
    if (res.ok && data.protocol === 1 && data.chain?.length && Array.isArray(data.resources))
      return { ...data, source: 'Обработчик Blackout' }
  } catch {
    signal.throwIfAborted()
  }
  if (data?.error === 'format') throw Error('По адресу нет HTML-страницы.')
  if (data?.error === 'address') throw Error(addressError)
  if (data?.error === 'redirect') throw Error('Слишком много перенаправлений. Введите конечный адрес.')
  throw Object.assign(
    Error(
      'Браузер и обработчик Blackout не смогли прочитать HTML. Сайт может работать у обычных посетителей.',
    ),
    { alternate: true },
  )
}

export function simulate(cfg, online, id = Date.now()) {
  const navigation = online.chain.map((item) => ({ ...item }))
  const last = navigation.at(-1)
  last.challenge = online.challenge
  const error = last.status >= 400 || last.challenge
  const rules = { ...cfg, host: new URL(last.address).hostname }
  const requests = online.resources.map(({ host, path, type }) => {
    const reason = blockedBy(host, rules, path)
    return {
      host,
      path,
      type,
      reason,
      service: serviceFor(host, path)?.name || '',
      kind: reason ? 'blocked' : 'ok',
      count: 1,
    }
  })
  return {
    id,
    cfg,
    online,
    frames: [
      [
        { navigation, error, requests: [] },
        { navigation, error, requests },
      ],
    ],
  }
}

function download(report, host) {
  const link = document.createElement('a')
  link.download = 'Blackout-' + host + '.txt'
  link.href = URL.createObjectURL(new Blob([report], { type: 'text/plain;charset=utf-8' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}

export function showReport(
  container,
  run,
  { esc, btn, stamp, icon, configDescription, presets, recalculate },
) {
  const { cfg, online, id } = run
  const { requests, error, navigation } = run.frames[0][1]
  const last = navigation.at(-1)
  const groups = new Map()
  for (const item of requests) {
    if (!groups.has(item.host)) groups.set(item.host, [])
    groups.get(item.host).push(item)
  }
  const blocked = requests.filter((r) => r.reason)
  const total = requests.length
  const types = Object.entries(labels)
    .map(([key, name]) => {
      const count = requests.filter((r) => r.type === key).length
      const lost = blocked.filter((r) => r.type === key).length
      return { name, count, lost }
    })
    .filter((x) => x.count)
  const mainRule = navigation
    .map(({ address }) => {
      const u = new URL(address)
      return blockedBy(u.hostname, { ...cfg, host: u.hostname }, u.pathname)
    })
    .find(Boolean)
  const headline = last.challenge
    ? 'Сайт запросил проверку безопасности'
    : last.status === 404
      ? 'Страница не найдена'
      : error
        ? 'Сайт вернул ошибку'
        : mainRule
          ? 'Фильтр затронет саму страницу'
          : !total
            ? 'Прямых ссылок на ресурсы не найдено'
            : !blocked.length
              ? 'Фильтры не затронули найденные ресурсы'
              : 'Под фильтром · ' + blocked.length + ' из ' + total
  const note = error
    ? 'Разметка целевой страницы не получена. Сравнение недоступно.'
    : (mainRule
        ? 'Правило «' +
          mainRule +
          '» может остановить загрузку до запроса ресурсов. Ниже показаны правила для каждого файла отдельно. '
        : '') +
      (online.partial ? 'Обработана часть страницы. ' : '') +
      'Прогноз по ссылкам в HTML. Скрипты не запускались, доступность файлов не проверялась.'
  const time =
    cfg.rate && !error
      ? 'При ' +
        cfg.rate +
        ' Кбит/с передача этого объёма HTML без сжатия заняла бы ≈ ' +
        (Math.ceil((online.bytes * 8) / (cfg.rate * 100)) / 10).toLocaleString('ru-RU') +
        ' с.'
      : ''
  const meta = [
    online.source,
    last.status && 'HTTP ' + last.status,
    !error && Math.ceil(online.bytes / 1024) + ' КБ HTML',
  ]
    .filter(Boolean)
    .join(' · ')
  const bar = (title, removed, symbol) => `<div class="meter">
    <strong>${icon(symbol)}${title}</strong>
    <div><b>${total - removed}</b> из ${total}</div>
    <div class="track"><i style="width:${(100 * (total - removed)) / total}%"></i></div>
    <small>${removed ? 'Под фильтром · ' + removed : 'Без блокировок'}</small></div>`
  container.innerHTML = `<div class="titleRow"><div><h1>${esc(cfg.host)}</h1><small>${stamp(id)} · ${esc(meta)}</small></div>
    <div class="btns">${btn('edit', 'Настройки', 'sliders', 'outline')}${btn('repeat', 'Повторить', 'repeat', 'outline')}
    <button class="primary" id="save-web">${icon('export')}Скачать отчёт</button></div></div>
    <div class="forecast">
    <div class="rules">${icon('sliders')}${esc(configDescription(cfg))}</div>
    <section class="card overview">
    <h2>${esc(headline)}</h2><p>${esc(note)} ${esc(time)}</p>
    ${
      total
        ? `<div class="meters">${bar('Все ресурсы', 0, 'globe')}${bar('После фильтров', blocked.length, 'sliders')}</div>
    <div class="by-type">${types.map(({ name, count, lost }) => `<div>${name} <b class="${lost ? 'bad' : ''}">${count - lost} / ${count}</b></div>`).join('')}</div>`
        : ''
    }
    <details class="origin"><summary>${esc(last.address)}</summary>${navigation.map((item) => `<p>${item.status || 'Код неизвестен'} · ${esc(item.address)}</p>`).join('')}</details>
    </section>
    ${
      total
        ? `<div class="live-presets">${presets.map((p) => btn('preset', p.title, p.symbol, '', p.key)).join('')}</div>
      <section class="card hosts"><div><h2>Домены · ${groups.size}</h2><input id="host-search" type="search" class="field" placeholder="Домен или сервис" aria-label="Домен или сервис"></div>
      <div id="host-list"></div></section>`
        : ''
    }</div>`
  container.querySelector('#save-web').onclick = () =>
    download(
      [
        'Blackout · ' + stamp(id),
        cfg.url,
        meta,
        configDescription(cfg, true),
        headline,
        note,
        time,
        ...navigation.map((i) => [i.status, i.address].join(' ')),
        '',
        ...requests.map((i) =>
          [i.reason || 'Разрешено', labels[i.type], i.host + i.path, i.service].join('  '),
        ),
      ].join('\n'),
      cfg.host,
    )
  if (!total) return
  const list = container.querySelector('#host-list')
  const search = container.querySelector('#host-search')
  const sorted = [...groups].sort(
    (a, b) =>
      b[1].filter((i) => i.reason).length - a[1].filter((i) => i.reason).length || b[1].length - a[1].length,
  )
  function render() {
    const q = search.value.toLowerCase().trim()
    list.innerHTML =
      sorted
        .map(([host, items], index) => {
          const services = [...new Set(items.map((i) => i.service).filter(Boolean))].join(', ')
          if (!(host + ' ' + services).toLowerCase().includes(q)) return ''
          const affected = items.filter((i) => i.reason)
          const subtitle = [services, ...new Set(items.map((i) => labels[i.type])), 'Всего · ' + items.length]
            .filter(Boolean)
            .join(' · ')
          const inherited = inList(
            host,
            cfg.exceptions.filter((h) => h !== host),
          )
          const title = inherited
            ? 'Исключение для родительского домена'
            : cfg.exceptions.includes(host) || cfg.deny.includes(host)
              ? 'Снять правило'
              : affected.length
                ? 'Разрешить'
                : 'Заблокировать'
          return `<div class="host"><details><summary><b>${esc(host)}</b><small>${esc(subtitle)}</small></summary>
        ${items.map((i) => `<p>${esc(labels[i.type])} · ${esc(i.path)} <span class="bad">${esc(i.reason)}</span></p>`).join('')}</details>
        <span class="${affected.length ? 'bad' : 'ok'}">${affected.length ? 'Под фильтром · ' + affected.length : 'Разрешено'}</span>
        ${inherited ? `<small>${title}</small>` : `<button type="button" class="outline" data-host-index="${index}">${title}</button>`}</div>`
        })
        .join('') || '<p>Совпадений нет</p>'
  }
  list.onclick = (e) => {
    const button = e.target.closest('[data-host-index]')
    if (!button) return
    const [host, items] = sorted[Number(button.dataset.hostIndex)]
    const next = structuredClone(cfg)
    if (cfg.exceptions.includes(host) || cfg.deny.includes(host)) {
      next.exceptions = cfg.exceptions.filter((x) => x !== host)
      next.deny = cfg.deny.filter((x) => x !== host)
    } else next[items.some((i) => i.reason) ? 'exceptions' : 'deny'].push(host)
    if (next.deny.length > 200 || next.exceptions.length > 200) {
      button.textContent = 'Лимит 200 доменов'
      return
    }
    recalculate(next)
    const input = container.querySelector('#host-search')
    input.value = search.value
    input.oninput()
  }
  search.oninput = render
  render()
}
