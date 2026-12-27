import { onlineConfig, inspectPage, showReport, simulate, readMarkup } from './online.js?v=2.4.0'
import { compare, timings, choosePictures } from './compare.js?v=2.4.0'
import { catalog, serviceFlags, serviceFor } from './catalog.js?v=2.4.0'
import { setGroup, syncServices, disabledNames, pickServices } from './picker.js?v=2.4.0'
import { archive, db } from './store.js?v=2.4.0'
const $ = (s) => document.querySelector(s)
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch],
  )
const icon = (id, cls = '') =>
  `<svg aria-hidden="true" class="${cls}"><use href="./symbols.svg#${id}"/></svg>`
const btn = (action, title, id, cls = '', value = '') =>
  `<button type="button" class="${cls}" data-do="${action}" data-value="${esc(value)}">${id ? icon(id) : ''}${esc(title)}</button>`
const small = (action, title, id, value = '') =>
  `<button type="button" class="square" title="${title}" aria-label="${title}" data-do="${action}" data-value="${esc(value)}">${icon(id)}</button>`
const stamp = (id) => new Date(id).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' })
const spin = '<span class="spin"></span>'
const dialog = $('#modal'),
  form = $('#settings')
const providers = [
  ['google', 'Google', 'Карты, шрифты, аналитика', 'google'],
  ['cloudflare', 'Cloudflare', 'CDN, Turnstile, Workers', 'cf'],
  ['youtube', 'YouTube', 'Видеоплеер и превью', 'youtube'],
  ['yandex', 'Яндекс', 'Карты, Метрика, SmartCaptcha', 'yandex'],
]
const modes = {
  page: 'Открытие страницы',
  purchase: 'Покупка товара',
  custom: 'Свои шаги',
  manual: 'Ручная проверка',
}
const devices = {
  desktop: ['Компьютер', 1366, 850],
  mobile: ['Телефон', 412, 760],
  tablet: ['Планшет', 820, 1100],
}
const defaults = {
  mode: 'page',
  capture: 'fast',
  device: 'desktop',
  rate: 0,
  ...serviceFlags({ google: false }),
  allow: [],
  deny: [],
  exceptions: [],
  firstParty: false,
  onlyRU: false,
  steps: [],
}
let cfg = { ...defaults },
  timer,
  run = null,
  job = null,
  step = 0,
  filter = null,
  rows = [],
  profiles = [],
  pendingConfig = null
document.querySelectorAll('[data-icon]').forEach((i) => (i.outerHTML = icon(i.dataset.icon)))
function theme(v) {
  document.documentElement.dataset.theme = v
  $('[data-do=theme]').innerHTML =
    icon(v === 'dark' ? 'sun' : 'moon') +
    '<span>' +
    (v === 'dark' ? 'Светлая тема' : 'Тёмная тема') +
    '</span>'
  localStorage.setItem('blackout-theme', v)
}
theme(localStorage.getItem('blackout-theme') || 'light')
const presets = [
  ['clean', 'Без ограничений', 'globe', {}],
  ['google', 'Без Google', 'offline', { google: false }],
  [
    'cdn',
    'Без CDN',
    'cloud',
    Object.fromEntries(catalog.filter((x) => x.group === 'CDN и шрифты').map((x) => [x.key, false])),
  ],
  ['slow', 'Медленная сеть', 'signal', { rate: 128 }],
  ['ru', 'Только .ru, .рф, .su', 'map', { onlyRU: true }],
  ['own', 'Только свой сайт', 'shield', { firstParty: true }],
].map(([key, title, symbol, overrides]) => ({
  key,
  title,
  symbol,
  settings: { ...serviceFlags(overrides), rate: 0, onlyRU: false, firstParty: false, ...overrides },
}))
function presetButtons() {
  return presets
    .map(
      (p) =>
        `<button type="button" data-do="preset" data-value="${p.key}" title="Заменить настройки сети">${icon(p.symbol)}${p.title}${icon('check')}</button>`,
    )
    .join('')
}
$('#networks').innerHTML = presetButtons()
function hilitePresets(source = cfg) {
  for (const p of presets) {
    const active =
      !source.allow.length &&
      !source.deny.length &&
      !source.exceptions.length &&
      Object.entries(p.settings).every(([k, v]) => source[k] === v)
    document
      .querySelectorAll('[data-do=preset][data-value=' + p.key + ']')
      .forEach((el) => el.setAttribute('aria-pressed', active))
  }
}
async function status() {
  if (document.hidden) return
  const ready = await fetch('/health', { signal: AbortSignal.timeout(3500) })
    .then((r) => r.ok)
    .catch(() => false)
  $('.runtime').classList.toggle('ready', ready)
  $('.runtime span').textContent = ready ? 'Сервер доступен' : 'Нет связи с сервером'
}
const pages = document.documentElement.hasAttribute('data-pages')
const repo = 'https://github.com/qwertyyxxx/blackout'
const setupLink = repo + '#запуск'
if (pages) {
  $('.runtime').outerHTML =
    `<a class="runtime" href="${repo}" target="_blank" rel="noopener noreferrer">${icon('branch')} GitHub</a>`
  $('.hero p').textContent = 'Узнайте, какие ресурсы страницы попадут под ограничения.'
  $('.bar .primary').innerHTML = icon('play') + 'Проверить сайт'
  $('.device').hidden = true
  $('#mode').options[0].textContent = 'Анализ HTML онлайн'
  for (const option of [...$('#mode').options].slice(1)) option.textContent += ' · на ПК'
  $('.bar').insertAdjacentHTML(
    'afterend',
    `<div class="web-note">
    <span>Проверяем публичный адрес по HTTPS без параметров ссылки.</span>
    ${btn('example-url', 'Google Style Guides без CDN', 'arrow')}</div>`,
  )
  $('.options').insertAdjacentHTML(
    'beforeend',
    `<div class="how"><strong>Что покажет отчёт</strong>
    <p>Какие скрипты, стили и картинки указаны в HTML. Меняйте ограничения прямо в отчёте. Сайт не придётся загружать заново.</p></div>`,
  )
  $('.settings-footer .note').innerHTML = icon('shield') + 'История хранится в этом браузере'
} else {
  status()
  setInterval(status, 30000)
  document.addEventListener('visibilitychange', status)
}

function openLocal(config) {
  const link = 'http://127.0.0.1:4173/#prepare=' + encodeURIComponent(JSON.stringify(config))
  popup(
    'Проверка на компьютере',
    `<div class="pad launch">
    <p>Blackout откроет две сессии Chrome на вашем компьютере. Адрес и настройки передаются в локальное приложение.</p>
    <p>В первый раз откройте <a href="${setupLink}" target="_blank" rel="noopener noreferrer">инструкцию на GitHub</a>. Если Blackout уже установлен, запустите <code>npm start</code> в папке проекта.</p>
    <p>Когда сервер запустится, откройте настройки и нажмите «Запустить тест» в новой вкладке.</p>
    <a class="primary" href="${esc(link)}" target="_blank" rel="noopener noreferrer">Открыть с настройками ${icon('arrow')}</a>
    </div>`,
  )
}

$('#services').innerHTML = providers
  .map(
    ([key, title, desc, symbol]) =>
      `<label class="service">${icon(symbol)}<span><strong>${title}</strong><small>${desc}</small></span><input id="${key}" aria-label="${title}" type="checkbox" class="switch" role="switch"></label>`,
  )
  .join('')
function toast(message) {
  clearTimeout(timer)
  $('#toast').textContent = message
  $('#toast').hidden = false
  timer = setTimeout(() => ($('#toast').hidden = true), 4200)
}
function popup(title, body, cls = '') {
  dialog.className = cls
  dialog.innerHTML = `<header class="row"><h2 id="modal-heading">${esc(title)}</h2>${small('close', 'Закрыть', 'x')}</header>${body}`
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
dialog.onclick = (event) => {
  if (event.target !== dialog) return
  const b = dialog.getBoundingClientRect()
  if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom)
    dialog.close()
}
const field = (key, label, value, example) =>
  `<label>${label}<textarea class="field" rows="2" placeholder="${example}" id="${key}" spellcheck="false">${esc(value.join('\n'))}</textarea></label>`
function domains() {
  popup(
    'Фильтр доменов',
    `<div class="pad">
 <label class="row">Только зоны .ru, .рф и .su<input id="onlyRU" type="checkbox" class="switch" ${cfg.onlyRU ? 'checked' : ''}></label>
 <p class="hint">Для внешних ресурсов учитывается доменная зона, а не физическое расположение сервера.</p>
 <label class="row">Белый список<input id="firstParty" type="checkbox" class="switch" ${cfg.firstParty ? 'checked' : ''}></label>
 <div id="allowed"><p class="hint">Сайт и его поддомены доступны. Укажите остальные разрешённые домены.</p>${field('allow', '', cfg.allow, 'cdn.example.com')}</div>
 ${field('deny', 'Заблокировать', cfg.deny, 'analytics.example.com')}
 ${field('exceptions', 'Исключения из всех фильтров', cfg.exceptions, 'fonts.example.com')}
 <p class="hint">По одному имени в строке, без протокола и пути. Правила действуют и на поддомены.</p>
 <div id="invalid" class="bad"></div>${btn('set-domains', 'Применить', null, 'primary')}</div>`,
  )
  $('#firstParty').onchange = () => ($('#allowed').hidden = !$('#firstParty').checked)
  $('#firstParty').onchange()
}
function saveDomains() {
  const next = { firstParty: $('#firstParty').checked, onlyRU: $('#onlyRU').checked }
  for (const k of ['allow', 'deny', 'exceptions']) {
    const list = $('#' + k)
      .value.split(/[\s,;]+/)
      .filter(Boolean)
    if (list.length > 200 || list.some((d) => !/^([*]\.)?[\p{L}\p{N}.-]+$/u.test(d) || d.includes('..'))) {
      $('#invalid').textContent = 'Укажите до 200 доменов без протокола и пути.'
      return
    }
    next[k] = k === 'allow' && !next.firstParty ? [] : list
  }
  Object.assign(cfg, next)
  sync()
  dialog.close()
}
function sync() {
  if (pages) {
    const web = cfg.mode === 'page'
    $('.device').hidden = web
    $('#capture').closest('label').hidden = web
    $('.how').hidden = !web
    $('#rate').closest('label').firstElementChild.textContent = web
      ? 'Скорость сети для расчёта'
      : 'Скорость сети'
    $('[data-do=example-url]').hidden = !web
    $('.web-note span').textContent = web
      ? 'Браузер и сервис Blackout проверят HTTPS-адрес без параметров ссылки.'
      : 'Для этого сценария нужен локальный Blackout с Chrome.'
    $('.bar .primary').innerHTML = icon(web ? 'play' : 'arrow') + (web ? 'Проверить сайт' : 'Открыть на ПК')
  }
  hilitePresets()
  const capture = $('#capture')
  capture.disabled = cfg.mode !== 'page' || Boolean(cfg.rate)
  capture.value = capture.disabled ? 'full' : cfg.capture || 'full'
  capture.parentElement.title = capture.disabled
    ? 'Для шагов и ограничения скорости нужна полная загрузка'
    : capture.value === 'fast'
      ? 'Снимок первого экрана без ожидания фоновых ресурсов'
      : 'Ждать событие загрузки страницы'

  for (const id of ['device', 'mode', 'rate']) $('#' + id).value = cfg[id]
  syncServices(cfg, providers)
  $('.device svg').outerHTML = icon(cfg.device)
  $('.device span').textContent = devices[cfg.device][0]
  $('#domain-text').textContent =
    [
      cfg.onlyRU ? 'Зоны .ru, .рф и .su' : '',
      cfg.firstParty ? 'Белый список' : '',
      cfg.deny.length ? 'Запреты · ' + cfg.deny.length : '',
      cfg.exceptions.length ? 'Исключения · ' + cfg.exceptions.length : '',
    ]
      .filter(Boolean)
      .join(', ') || 'Все домены'
  $('#details').hidden = cfg.mode === 'page'
  $('#details').innerHTML =
    cfg.mode === 'custom'
      ? btn('steps', cfg.steps.length ? 'Настроить шаги (' + cfg.steps.length + ')' : 'Добавить шаги', 'plus')
      : cfg.mode === 'manual'
        ? 'Прокрутка и клики повторяются в обеих сессиях.'
        : 'Укажите страницу товара. Браузер добавит товар в корзину и проверит наличие выбора доставки.'
}
sync()
form.onchange = (e) => {
  const el = e.target
  if (el.id === 'url') return
  if (el.type === 'checkbox') setGroup(cfg, el.id, el.checked)
  else cfg[el.id] = el.id === 'rate' ? Number(el.value) : el.value
  sync()
  if (el.id === 'mode' && cfg.mode === 'custom') editSteps()
}
function editSteps() {
  popup(
    'Свои шаги',
    `<div class="pad"><p>После открытия страницы браузеры выполнят до шести действий в указанном порядке.</p><div id="steps"></div>${btn('step-add', 'Добавить шаг', 'plus', 'outline')}${btn('step-save', 'Готово', null, 'primary')}</div>`,
  )
  for (const item of cfg.steps.length ? cfg.steps : [{}]) addStep(item)
}
function addStep({ title = '', type = 'visible', selector = '' } = {}) {
  const area = $('#steps')
  if (area.children.length >= 6) return
  area.insertAdjacentHTML(
    'beforeend',
    `<div class="step-edit"><div class="row"><input class="field" maxlength="35" placeholder="Название шага" aria-label="Название шага" value="${esc(title)}">${small('step-delete', 'Удалить шаг', 'trash')}</div>
 <select class="field" aria-label="Действие"><option value="visible">Проверить видимость</option><option value="click" ${type === 'click' ? 'selected' : ''}>Нажать</option></select><input class="field" aria-label="CSS-селектор" placeholder="CSS-селектор, например #cart" maxlength="400" value="${esc(selector)}" required></div>`,
  )
  $('[data-do=step-add]').hidden = area.children.length >= 6
}
function saveSteps() {
  const next = []
  for (const row of document.querySelectorAll('.step-edit')) {
    const [label, selector] = row.querySelectorAll('input')
    if (!selector.value.trim()) {
      selector.value = ''
      selector.reportValidity()
      return
    }
    try {
      document.createDocumentFragment().querySelector(selector.value)
    } catch {
      selector.setCustomValidity('Проверьте синтаксис CSS-селектора.')
      selector.reportValidity()
      selector.oninput = () => selector.setCustomValidity('')
      return
    }
    next.push({
      type: row.querySelector('select').value,
      title: label.value.trim() || 'Шаг ' + (next.length + 1),
      selector: selector.value.trim(),
    })
  }
  cfg.steps = next
  if (!next.length) cfg.mode = 'page'
  sync()
  dialog.close()
}
function configDescription(c, full = false) {
  const off = disabledNames(c)
  const names =
    full || off.length <= 3 ? off.join(', ') : off.slice(0, 3).join(', ') + ' и ещё ' + (off.length - 3)
  return (
    [
      c.rate ? c.rate + ' Кбит/с' : '',
      names ? 'Без ' + names : '',
      c.firstParty ? 'Белый список ' + c.allow.join(', ') : '',
      c.onlyRU ? 'Только .ru, .рф и .su' : '',
      c.deny.length ? 'Блокировка — ' + c.deny.join(', ') : '',
      c.exceptions.length ? 'Исключения — ' + c.exceptions.join(', ') : '',
    ]
      .filter(Boolean)
      .join(' · ') || 'Без ограничений'
  )
}
function promptSave() {
  if (cfg.mode === 'custom' && !cfg.steps.length) return editSteps()
  popup(
    'Сохранить профиль',
    `<form id="save-form" class="pad"><label>Название<input class="field" id="profile-name" required autofocus maxlength="60" placeholder="Например, мобильная сеть"></label><p>Сохранятся устройство, сценарий и настройки сети. Адрес сайта можно выбирать при запуске.</p><button class="primary">Сохранить</button></form>`,
  )
  $('#save-form').onsubmit = async (ev) => {
    ev.preventDefault()
    const title = $('#profile-name').value.trim()
    if (!title) return
    const { url, host, ...settings } = cfg
    await db('profiles', 'put', { id: Date.now(), title, cfg: settings })
    dialog.close()
    toast('Профиль сохранён')
  }
}
const heading = (title, desc, action = '') =>
  `<div class="pagehead"><div><h1>${title}</h1><p>${desc}</p></div>${action}</div>`
const empty = (title, desc, symbol) =>
  `<div class="empty card">${icon(symbol)}<h3>${title}</h3><p>${desc}</p>${btn('home', 'Новая проверка', 'plus', 'primary')}</div>`
async function showProfiles() {
  profiles = (await db('profiles')).reverse()
  $('#profiles').innerHTML =
    heading('Профили', 'Сохранённые настройки для повторных проверок.') +
    (profiles.length
      ? `<div class="card table">${profiles
          .map(
            (
              p,
            ) => `<div class="row"><button class="name" data-do="apply" data-value="${p.id}">${esc(p.title)}<small>${pages && p.cfg.mode === 'page' ? 'Анализ HTML' : devices[p.cfg.device][0] + ' · ' + modes[p.cfg.mode]} · ${esc(configDescription(p.cfg))}</small></button>
 <div class="btns">${btn('apply', 'Применить', 'arrow', 'outline', p.id)}${small('remove-profile', 'Удалить профиль', 'trash', p.id)}</div></div>`,
          )
          .join('')}</div>`
      : empty('Профилей пока нет', 'Настройте сеть и нажмите «Сохранить профиль».', 'save'))
}
function runRows(items) {
  return `<div class="table card">${items
    .map(
      (row) => `<div class="row">
 ${icon(row.cfg.device)}
 <button class="name" data-do="open" data-value="${row.id}">${esc(row.cfg.host)}<small>${stamp(row.id)} · ${pages ? 'Прогноз по HTML' : modes[row.cfg.mode]}</small></button>
 <span class="${row.challenged ? 'pending-security' : row.errors ? 'bad' : row.blocks ? '' : 'ok'}">${row.challenged ? 'Проверка сайта' : row.errors ? 'Сбой' : row.blocks ? (pages ? 'Под фильтром · ' : 'Заблокировано · ') + row.blocks : pages ? 'Готово' : 'Успешно'}</span>
 <div class="btns">${small('rerun', 'Запустить повторно', 'repeat', row.id)}${small('forget', 'Удалить проверку', 'trash', row.id)}${small('open', 'К результатам', 'forward', row.id)}</div></div>`,
    )
    .join('')}</div>`
}
async function historyView(recent = false) {
  rows = (await db('index')).reverse()
  if (recent) {
    $('#recent').innerHTML = rows.length
      ? `<div class="row"><h2>Последние проверки</h2><a href="#history">Вся история ${icon('forward')}</a></div>` +
        runRows(rows.slice(0, 3))
      : ''
    return
  }
  $('#history').innerHTML =
    heading(
      'История',
      'Последние 25 проверок в этом браузере.',
      rows.length ? btn('clear', 'Очистить', 'trash', 'outline') : '',
    ) +
    (rows.length
      ? '<input id="query" class="field" type="search" aria-label="Поиск" placeholder="Поиск по адресу"><div id="found"></div>'
      : empty('История пока пуста', 'Здесь появятся результаты проверок.', 'history'))
  if (rows.length) {
    $('#query').oninput = () => {
      const found = rows.filter((row) => row.cfg.url.toLowerCase().includes($('#query').value.toLowerCase()))
      $('#found').innerHTML = found.length ? runRows(found) : 'Совпадений нет'
    }
    $('#query').oninput()
  }
}
function go(name) {
  if (location.hash === '#' + name) route()
  else location.hash = name
}
async function route() {
  const path = location.hash.slice(1) || 'check'
  if (!pages && path.startsWith('prepare=')) {
    history.replaceState(null, '', location.pathname + '#check')
    try {
      const response = await fetch('/prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: decodeURIComponent(path.slice(8)),
      })
      if (!response.ok) throw Error('Invalid settings')
      configure(await response.json())
      toast('Параметры загружены. Проверьте их перед запуском.')
    } catch {
      go('check')
      toast('Не удалось загрузить параметры. Проверьте адрес и настройки.')
    }
    return
  }
  const page = ['profiles', 'history'].includes(path)
    ? path
    : path.startsWith('result/')
      ? 'results'
      : 'check'
  dialog.close()
  if (job && page !== 'results') {
    job.controller.abort()
    job = null
  }
  document.querySelectorAll('main>section').forEach((section) => (section.hidden = section.id !== page))
  document
    .querySelectorAll('nav a')
    .forEach((link) =>
      link.classList.toggle('active', link.hash === '#' + (page === 'results' ? 'check' : page)),
    )
  window.scrollTo(0, 0)
  if (page !== 'results') hilitePresets()
  if (page === 'profiles') return showProfiles()
  if (page === 'history' || page === 'check') return historyView(page === 'check')
  const id = Number(path.split('/')[1])
  if (run?.id !== id) {
    if (job) {
      job.controller.abort()
      job = null
    }
    run = await db('runs', 'get', id)
    if (!run) {
      go('check')
      return
    }
    step = run.frames.length - 1
    filter = null
  }
  draw()
}
window.onhashchange = () => route().catch((err) => toast(err.message))
function requestRun(input) {
  if (job) return
  const config = structuredClone(input)
  if (config.mode === 'custom' && !config.steps.length) return editSteps()
  if (pages) return config.mode === 'page' ? checkOnline(config) : openLocal(config)
  if (
    config.mode === 'purchase' ||
    config.mode === 'manual' ||
    (config.mode === 'custom' && config.steps.some((i) => i.type === 'click'))
  ) {
    pendingConfig = config
    popup(
      'Проверка действий',
      `<div class="pad"><p>${config.mode === 'manual' ? 'Клик передаётся по одинаковым координатам в обе сессии. При разной вёрстке под курсором могут оказаться разные кнопки.' : 'Действия повторятся в двух сессиях и могут изменить данные на сайте.'}</p><p>Используйте свой тестовый стенд. Не подтверждайте заказы и платежи.</p><p>${esc(config.url)}</p>${btn('confirm', 'Продолжить', null, 'primary')}${btn('close', 'Отмена', null, 'outline')}</div>`,
    )
  } else startRun(config)
}
form.onsubmit = (ev) => {
  ev.preventDefault()
  requestRun({ ...cfg, url: $('#url').value.trim() })
}
function completeOnline(config, result) {
  dialog.onclose = null
  dialog.close()
  job = null
  run = simulate(config, result)
  step = 0
  go('result/' + run.id)
  archive(run).catch(() => toast('Не удалось сохранить проверку в этом браузере.'))
}
async function checkOnline(input, alternate = false) {
  const current = { controller: new AbortController() }
  try {
    const config = onlineConfig(input)
    job = current
    popup(
      'Проверяем страницу',
      `<div class="pad launch"><p role="status">${spin} Получаем HTML с ${esc(config.host)}</p>${btn('cancel', 'Отменить', null, 'outline')}</div>`,
    )
    dialog.onclose = () => current.controller.abort()
    const result = await inspectPage(config.url, current.controller.signal, alternate)
    if (job !== current || current.controller.signal.aborted) return
    completeOnline(config, result)
  } catch (e) {
    if (current.controller.signal.aborted && job !== current) return
    if (!current.controller.signal.aborted) {
      dialog.onclose = null
      popup(
        'Проверка не завершена',
        `<div class="pad launch"><p>${esc(e.message)}</p>
      ${e.alternate ? `<p>Можно передать адрес <b>${esc(onlineConfig(input).url)}</b> сервису Microlink. У него есть лимит запросов, результат может быть из кеша.</p><button id="alt-read" class="primary">Проверить через Microlink</button>` : ''}
      ${e.alternate || alternate ? `<p>Если у вас есть исходный HTML этой страницы, выберите файл. Он останется в браузере.</p><input type="file" id="markup-file" accept=".htm,.html,text/html" aria-label="Исходный HTML">` : ''}
      ${btn('close', 'Закрыть', null, 'outline')}</div>`,
      )
      if ($('#markup-file'))
        $('#markup-file').onchange = async (event) => {
          const file = event.target.files[0]
          if (!file) return
          const part = file.slice(0, 1500000)
          const text = await part.text()
          if (!dialog.open || !event.target.isConnected) return
          const config = onlineConfig(input)
          completeOnline(config, readMarkup(text, config.url, null, part.size, 'Файл HTML'))
        }
      if (e.alternate) $('#alt-read').onclick = () => checkOnline(input, true)
    } else dialog.close()
  } finally {
    if (job === current) job = null
  }
}
function recalculate(config) {
  run = simulate(config, run.online, run.id)
  draw()
  archive(run).catch(() => toast('Не удалось обновить историю.'))
}
async function startRun(config) {
  dialog.close()
  const current = { controller: new AbortController(), ready: false }
  job = current
  if (!$('#results').hidden) draw()
  try {
    const response = await fetch('/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
      signal: current.controller.signal,
    })
    if (!response.ok) throw Error(await response.text())
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
    let rest = '',
      complete = false
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      if (job !== current) return
      const lines = (rest + value).split('\n')
      rest = lines.pop()
      for (const line of lines) {
        const ev = JSON.parse(line)
        if (ev.type === 'error') throw Error(ev.message)
        if (ev.type === 'session') {
          current.id = ev.id
          continue
        }
        if (ev.type === 'start') {
          run = { id: Date.now(), cfg: ev.cfg, names: ev.names, frames: [] }
          step = 0
          filter = null
          go('result/' + run.id)
        }
        if (ev.type === 'progress') {
          current.phase = ev.n
          run.names[ev.n] = ev.title
        }
        if (ev.type === 'waiting')
          current.waiting = 'Ждём завершения проверки Cloudflare (до ' + ev.seconds + ' с)'
        if (ev.type === 'preview') {
          current.preview = [null, null]
          current.preview[ev.index] = ev.item
        }
        if (ev.type === 'step') {
          current.preview = null
          current.waiting = ''
          filter = null
          step = ev.n
          run.frames.push(ev.pair)
        }
        if (ev.type === 'ready') current.ready = true
        if (ev.type === 'done') complete = true
        draw()
      }
    }
    if (!complete) throw Error('Проверка прервалась.')
    if (job !== current) return
    job = null
    draw()
    await archive(run).catch(() =>
      toast('Не удалось записать историю. Скачайте отчёт, чтобы сохранить результат.'),
    )
  } catch (err) {
    if (job !== current) return
    job = null
    if (err.name === 'AbortError') toast('Проверка остановлена')
    else toast(err.message === 'Failed to fetch' ? 'Сервер проверки недоступен.' : err.message)
    go('check')
  }
}
async function act(input) {
  if (!job?.ready) return
  const session = job.id
  job.ready = false
  step = run.frames.length - 1
  draw()
  try {
    const res = await fetch('/input', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session, ...input }),
    })
    if (!res.ok) throw Error(await res.text())
  } catch (err) {
    toast(err.message)
    if (job?.id === session) {
      job.ready = true
      draw()
    }
  }
}
const serviceName = (r) => r.service ?? serviceFor(r.host)?.name
function detected(pair) {
  return new Set(pair.flatMap((item) => item.requests.map(serviceName)).filter(Boolean))
}
function navigationInfo(item) {
  if (!item?.navigation?.length) return ''
  const chain = item.navigation
  const destination = chain.at(-1)
  const show = (entry) =>
    `<span class="route-url">${entry.status ? '<b>HTTP ' + entry.status + '</b> ' : ''}${esc(entry.address)}</span>`
  if (chain.length === 1) return `<div class="chain">${show(destination)}</div>`
  return `<details class="chain"><summary>${show(destination)} <span>Переходы · ${chain.length - 1}</span></summary>${chain.slice(0, -1).map(show).join('')}</details>`
}
function challengeNotice(pair, cfg) {
  if (!pair?.some((f) => f.navigation?.at(-1)?.challenge)) return ''
  const link = /^https?:\/\//i.test(cfg.url)
    ? `<a class="outline" href="${esc(cfg.url)}" target="_blank" rel="noopener noreferrer">Открыть сайт ${icon('arrow')}</a>`
    : ''
  return `<aside class="card security-notice" role="status">${icon('shield', 'pending-security')}
    <div><h2>Сравнение остановлено</h2><p>Cloudflare запрашивает проверку безопасности. Откройте исходную ссылку в отдельной вкладке. Эта вкладка работает независимо от теста.</p></div>${link}</aside>`
}
function lane(item, i) {
  const [, w, h] = devices[run.cfg.device]
  const title = i ? 'Тестовая сеть' : 'Обычная сеть'
  const denied = blocks(item)
  const live = job?.ready && step === run.frames.length - 1
  const canZoom = !!item?.image
  const doc = item?.navigation?.at(-1)
  const block = denied.find(
    (r) =>
      r.reason !== 'Локальный ресурс' &&
      (doc ? doc.failure === r.reason && new URL(doc.address).hostname === r.host : r.phase === 0),
  )
  const failure = item && !canZoom
  const failTitle = block
    ? 'Доступ ограничен'
    : doc?.failure?.includes('ERR_CONNECTION_CLOSED')
      ? 'Соединение закрыто'
      : 'Страница недоступна'
  const failDetail = block ? block.host + ' · ' + block.reason : item?.error
  const remedy =
    i && block && !job ? btn('allow', 'Разрешить и повторить', 'repeat', 'outline', block.host) : ''
  const col = doc?.challenge ? 'pending-security' : item?.error ? 'bad' : item ? 'ok' : ''
  return `<article class="card lane">
  <header><h2>${icon(i ? 'globe' : 'wifi', col)}${title}</h2>${canZoom ? small('zoom', 'Увеличить', 'expand', i) : ''}</header>
  <div class="screen" style="--ratio:${w}/${h};--max:${(w / h) * 58}vh">
  ${
    failure
      ? `<div class="view failure">${icon(block ? 'shield' : 'warn')}<strong>${failTitle}</strong><small>${esc(failDetail)}</small>${remedy}</div>`
      : `<button class="view ${live ? 'active' : ''}" aria-label="${title}" data-do="${live ? 'interact' : 'zoom'}" data-value="${i}" ${canZoom ? '' : 'disabled'}>
  ${!item ? spin : item.image ? `<img alt="Снимок — ${title}" src="${item.image}">` : '<p>Снимок недоступен</p>'}</button>`
  }</div>
  ${navigationInfo(item)}${item ? `<div class="metrics"><span>Шаг <b>${item.skipped ? '—' : item.ms + ' мс'}</b></span><span>Загружено <b>${bytes(item.bytes)}</b></span>${item.waited ? `<span>Из них ожидание Cloudflare <b>${(item.waited / 1000).toFixed(1).replace('.', ',')} с</b></span>` : ''}<span>Запросы <b>${item.requests.reduce((n, r) => n + r.count, 0)}</b></span></div>${item.error && (!failure || item.skipped) ? `<div class="issue ${col}">${item.skipped ? 'Шаг пропущен. ' : ''}${esc(item.error)}</div>` : ''}` : ''}
 </article>`
}
function bytes(n) {
  return n > 1048576 ? (n / 1048576).toFixed(2) + ' МБ' : Math.ceil(n / 1024) + ' КБ'
}
function blocks(item) {
  return item?.requests.filter((r) => r.kind === 'blocked') || []
}
function draw() {
  const { cfg: c, frames, names } = run
  hilitePresets(c)
  if (run.online) {
    showReport($('#results'), run, { esc, btn, stamp, icon, configDescription, presets, recalculate })
    hilitePresets(c)
    return
  }
  const pair = frames[step],
    live = !!job?.id
  const activity = job ? (job.ready ? 'Управление включено' : job.waiting || names[job.phase || 0]) : ''
  const preview = pair || job?.preview
  const challenge = pair?.some((f) => f.navigation?.at(-1)?.challenge)
  const comparable = pair?.every((f) => f.image && !f.skipped) && !challenge
  const fast = c.capture === 'fast'
  const title = esc(c.host)
  const connect = live && job.ready
  const actions = job
    ? connect
      ? btn('finish', 'Завершить', 'check', 'primary')
      : btn('cancel', 'Остановить', 'x', 'outline')
    : btn('edit', 'Настройки', 'sliders', 'outline') +
      btn('repeat', 'Повторить', 'repeat', 'outline') +
      btn('export', 'Скачать отчёт', 'export', 'primary')
  $('#results').innerHTML =
    `<div class="titleRow"><div><h1>${title}</h1><small>${stamp(run.id)} · ${devices[c.device][0]} · ${modes[c.mode]}${c.capture ? ' · ' + (fast ? 'Быстрый снимок' : 'Полная загрузка') : ''}</small></div><div class="btns">${actions}</div></div>
 <div class="runbar card" ${names.length === 1 && c.mode !== 'manual' ? 'hidden' : ''}>${names
   .map((n, k) => {
     const frame = frames[k]
     const mark = frame
       ? frame.some((item) => item.error)
         ? icon('warn', 'bad')
         : icon('check', 'ok')
       : job?.phase === k
         ? spin
         : ''
     return `<button data-do="frame" data-value="${k}" aria-current="${step === k}" ${!frame ? 'disabled' : ''}>${mark}${c.mode === 'manual' ? k + 1 + '. ' : ''}${esc(n)}</button>`
   })
   .join('')} </div>
 <div class="live-tools"><span class="note">${job && !connect ? spin : icon('sliders')}${job && !connect ? esc(activity) + ' · ' : ''}${esc(configDescription(c))}</span>
 ${!job && !challenge ? `<div class="btns">${fast ? btn('full', 'Полная загрузка', 'timer', 'outline') : ''}${comparable ? btn('compare', 'Сравнить снимки', 'split', 'outline') : ''}</div>` : ''}
 ${live ? `<div class="btns">${btn('scroll-up', 'Вверх', 'up')}${btn('scroll-down', 'Вниз', 'down')}${btn('snapshot', 'Снимок', 'repeat')}</div>` : ''}</div>
 ${live ? '<p class="hint">Кликните по последнему снимку или прокрутите его. Действие повторится в обеих сессиях. Завершение после 24 действий или 90 секунд бездействия.</p>' : ''}
 ${challengeNotice(pair, c)}
 <div class="pair ${c.device}">${lane(preview?.[0], 0)}${lane(preview?.[1], 1)}</div>
 ${pair && !challenge && pair.some((f) => f.partial) ? '<p class="hint partial">На момент снимка загрузка ещё шла. В отчёт попали только полученные данные.</p>' : ''}
 ${challenge ? '' : timings(pair)}
 <section class="card table" id="analysis" ${pair ? '' : 'hidden'}></section>`
  if (c.mode === 'manual') {
    const bar = $('.runbar'),
      active = $('.runbar [aria-current=true]')
    if (active) bar.scrollLeft = Math.max(0, active.offsetLeft - bar.offsetLeft - bar.clientWidth / 2)
  }
  if (pair) analysis()
}
function analysis(search = '') {
  const pair = run.frames[step],
    right = pair[1]
  const denied = blocks(right)
  // Index once per report view so typing does not rescan all requests for every domain.
  const domains = new Map()
  pair.forEach((lane, i) => {
    for (const r of lane.requests) {
      if (!domains.has(r.host)) domains.set(r.host, [[], []])
      domains.get(r.host)[i].push(r)
    }
  })
  const index = Array.from(domains, ([host, groups]) => {
    const rows = groups.flat()
    const services = [...new Set(rows.map(serviceName).filter(Boolean))]
    const text = [host, ...services, ...rows.flatMap((r) => [r.reason, ...(r.paths || [])])]
      .join(' ')
      .toLowerCase()
    return { host, groups, rows, services, text }
  })
  const networkErrors = pair.flatMap((f) => f.requests).filter((r) => r.kind === 'error')
  const categories = { blocked: 'Блокировки', error: 'Ошибки сети', all: 'Все домены' }
  const total = {
    blocked: new Set(pair.flatMap(blocks).map((r) => r.host)).size,
    error: new Set(networkErrors.map((r) => r.host)).size,
    all: domains.size,
  }
  const docs = pair.map((item) => item.navigation?.at(-1))
  const main404 = docs.some((doc) => doc?.status === 404)
  const both404 = docs.every((doc) => doc?.status === 404)
  const missing = networkErrors.some((r) => r.reason === 'HTTP 404')
  const closed = docs.some((doc) => doc?.failure?.includes('ERR_CONNECTION_CLOSED'))
  function diagnosis() {
    if (docs.some((d) => d?.challenge)) {
      const where = docs.every((d) => d?.challenge)
        ? 'обеих сессиях'
        : docs[0]?.challenge
          ? 'обычной сети'
          : 'тестовой сети'
      return (
        'В ' +
        where +
        ' сайт показал проверку безопасности Cloudflare. Сравнить содержимое страницы не удалось.'
      )
    }
    if (both404)
      return 'Обе сессии получили HTTP 404 для страницы. Проверьте путь в адресе и перенаправления.'
    if (main404)
      return (
        'Страница вернула HTTP 404 только в ' +
        (docs[0]?.status === 404 ? 'обычной' : 'тестовой') +
        ' сети. Сравните конечные адреса в двух окнах.'
      )
    if (closed)
      return 'Соединение закрылось до получения ответа страницы. Проверьте доступность сайта в обычном браузере и повторите тест.'
    if (docs.some((d) => d?.status === 403))
      return 'Сервер отклонил запрос страницы (HTTP 403). Для доступа может потребоваться вход или подтверждение в браузере.'
    if (docs.some((d) => d?.status === 429))
      return 'Сервер ограничил частоту запросов (HTTP 429). Повторите проверку позже.'
    if (pair[0].error) return 'Сбой есть и в обычной сети. Проверьте адрес и условия выполнения шага.'
    if (right.error)
      return denied.length
        ? 'Шаг завершился с ошибкой. Разрешите домен и повторите тест, чтобы проверить его влияние.'
        : 'На тестовой стороне возникла ошибка. Сравните снимки и ответы сервера.'
    return denied.length
      ? 'Шаг выполнен. Часть запросов заблокирована. Проверьте, остались ли доступными нужные элементы.'
      : 'Обе сессии выполнили шаг.'
  }
  const message = diagnosis()
  const missingHint =
    missing && !main404 && docs.every((d) => d?.status < 400 && d?.status)
      ? ' HTTP 404 относится к отдельным ресурсам. Откройте «Ошибки сети», чтобы увидеть пути.'
      : ''
  const found = detected(pair)
  const home = !job && (main404 || closed) && new URL(run.cfg.url).href !== new URL('/', run.cfg.url).href
  filter ??= main404 ? 'error' : total.blocked ? 'blocked' : total.error ? 'error' : 'all'
  $('#analysis').innerHTML = `<div class="panel-top"><h2>Запросы</h2><div class="btns">${Object.keys(
    categories,
  )
    .map((key) =>
      btn('filter', categories[key] + ' · ' + total[key], null, key === filter ? 'selected' : '', key),
    )
    .join('')}</div></div>
 <p class="hint">${message}${missingHint}</p>
 ${home ? `<div class="recovery">${btn('root-url', 'Проверить главную', 'globe', 'outline')}${btn('edit', 'Изменить адрес', null, 'outline')}</div>` : ''}
 <div class="searchbar"><input id="domain-query" class="field" placeholder="Домен, сервис, путь или код HTTP" type="search" aria-label="Поиск по домену, сервису, пути или коду HTTP">${!job && found.size ? btn('detected', 'Сервисы на странице · ' + found.size, 'layers', 'outline') : ''}</div><div id="network-rows"></div>`
  function populate() {
    const query = $('#domain-query').value.toLowerCase().trim()
    const matches = index.filter(
      ({ text, rows }) => text.includes(query) && (filter === 'all' || rows.some((r) => r.kind === filter)),
    )
    $('#network-rows').innerHTML =
      matches
        .map(({ host, groups, services, rows }) => {
          const blocked = groups[1].some((r) => r.kind === 'blocked' && r.reason !== 'Локальный ресурс')
          const canDeny =
            !job &&
            !blocked &&
            host !== run.cfg.host &&
            !host.includes(':') &&
            groups[1].some((r) => r.kind === 'ok') &&
            !run.cfg.exceptions.some((d) => host === d || host.endsWith('.' + d))
          const paths = groups.flatMap((list, i) =>
            list.flatMap((r) =>
              (r.paths || []).map(
                (path) =>
                  '<li class="' +
                  (r.kind === 'challenge' ? 'pending-security' : r.kind === 'ok' ? '' : 'bad') +
                  '">' +
                  (i ? 'Тестовая' : 'Обычная') +
                  ' · ' +
                  esc(path) +
                  '</li>',
              ),
            ),
          )
          const info = groups
            .map((list, i) => {
              const description = list
                .map(
                  (r) =>
                    r.count +
                    ' × ' +
                    (r.kind === 'blocked' ? 'Блокировка · ' + r.reason : r.reason || 'Ответ получен'),
                )
                .join(', ')
              return `<small class="${list.some((r) => r.kind === 'error' || r.kind === 'blocked') ? 'bad' : list.some((r) => r.kind === 'challenge') ? 'pending-security' : ''}">${i ? 'Тестовая' : 'Обычная'} · ${esc(description || 'Нет запроса')}</small>`
            })
            .join('')
          return `<div class="summary"><div><details ${query || (filter === 'error' && rows.some((r) => r.reason === 'HTTP 404')) ? 'open' : ''}><summary><b>${esc(host)}</b> <span class="service-name">${esc(services.join(', '))}</span></summary><ul>${paths.join('')}</ul>${canDeny ? btn('deny-host', 'Заблокировать и повторить', 'repeat', 'outline', host) : ''}</details>${info}</div>${blocked && !job ? btn('allow', 'Разрешить и повторить', 'repeat', 'outline', host) : ''}</div>`
        })
        .join('') || '<p class="hint">Запросов по этому фильтру нет.</p>'
  }
  $('#domain-query').value = search
  $('#domain-query').oninput = populate
  populate()
}
$('#results').addEventListener(
  'wheel',
  (ev) => {
    if (!ev.target.closest('.view.active') || !job?.ready || !ev.deltaY) return
    ev.preventDefault()
    act({ type: 'scroll', delta: Math.sign(ev.deltaY) * Math.max(300, Math.min(Math.abs(ev.deltaY), 900)) })
  },
  { passive: false },
)
function download() {
  const { cfg, id, names, frames } = run
  const doc = `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Blackout Simulator · ${esc(cfg.host)}</title>
 <style>body{font:16px/1.45 system-ui;color:#16171b;max-width:1280px;margin:3vw auto;padding:16px;overflow-wrap:anywhere}section{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin-bottom:32px}img{width:100%;border:1px solid #ddd;border-radius:14px}small{display:block;color:#575963}li{margin:5px 0}.bad{color:#b52416}h2{border-top:1px solid #ddd;padding-top:16px}@media print{section{break-inside:avoid}img{width:60%}}</style>
 <h1>Blackout Simulator</h1><p>${esc(cfg.host)} · ${stamp(id)} · ${devices[cfg.device][0]} · ${modes[cfg.mode]}</p>
 <p>${esc(configDescription(cfg, true))}${cfg.capture === 'fast' ? ' · Быстрый снимок' : ' '}</p>
 ${frames
   .map(
     (pair, n) =>
       `<h2>${esc(names[n])}</h2>${pair.some((f) => f.navigation?.at(-1)?.challenge) ? '<p>Сравнение остановлено. Сайт запросил проверку безопасности Cloudflare.</p>' : ''}<section>${pair
         .map(
           (
             f,
             i,
           ) => `<div><b>${i ? 'Тестовая сеть' : 'Обычная сеть'}</b><p class="${f.error ? 'bad' : ''}">${f.skipped ? 'Пропущено' : f.ms + ' мс · ' + bytes(f.bytes) + ' · ' + esc(f.error || 'Успешно')}</p>
 ${navigationInfo(f)}
 ${f.partial ? '<p>Снимок сделан до окончания загрузки.</p>' : ''}
 ${f.timing ? `<p>Первый байт · ${f.timing.ttfb ?? '—'} мс<br>Первая отрисовка · ${f.timing.paint ?? '—'} мс<br>Готовность DOM · ${f.timing.dom ?? '—'} мс<br>Загрузка · ${f.timing.load ?? '—'} мс</p>` : ''}
 ${f.image ? `<img alt="Снимок" src="${esc(f.image)}">` : ''}
 ${f.requests
   .filter((r) => r.phase === n)
   .map(
     (r) =>
       `<small class="${r.kind === 'challenge' ? 'pending-security' : r.kind === 'ok' ? '' : 'bad'}">${esc(r.host)}${serviceName(r) ? ' · ' + esc(serviceName(r)) : ''} · ${r.count} × ${r.kind === 'blocked' ? 'Блокировка · ' : ''}${esc(r.reason || 'Ответ получен')}${r.kind === 'error' ? '<br>' + esc((r.paths || []).join(' · ')) : ''}</small>`,
   )
   .join('')}</div>`,
         )
         .join('')}</section>`,
   )
   .join('')}</html>`
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([doc], { type: 'text/html;charset=utf-8' }))
  a.download = 'Blackout-' + cfg.host + '-' + id + '.html'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
function help() {
  if (pages)
    return popup(
      'Как работает проверка',
      `<div class="pad">
  <h3>Онлайн</h3><p>Введите публичный HTTPS-адрес. Браузер запрашивает страницу напрямую без cookies. Если чтение запрещено, домен и путь без параметров и фрагмента ссылки получит обработчик Blackout на ChatGPT Sites. Только по отдельной кнопке можно отправить тот же адрес в Microlink. Не вставляйте приватные ссылки. Сайт может перенаправить запрос или потребовать проверку безопасности.</p>
  <h3>Прогноз</h3><p>Сервис находит ссылки в исходном HTML и применяет к ним выбранные правила. JavaScript не запускается. Вложенные запросы, содержимое CSS и корзину этот режим не проверяет. На больших страницах берём первые 1,5 МБ и до 450 ресурсов.</p>
  <h3>Как найти причину</h3><p>Попробуйте «Только свой сайт». Раскройте домен, чтобы узнать, что от него зависит. Разрешайте домены по одному. Пересчёт выполняется в браузере, последние 25 отчётов хранятся здесь же.</p>
  <h3>Снимки и действия</h3><p>Для двух сессий Chrome, ручных действий и корзины выберите сценарий с пометкой «на ПК». Понадобится локальная версия Blackout.</p></div>`,
    )
  popup(
    'Как работает проверка',
    `<div class="pad">
 <h3>Два браузера</h3><p>Введите URL, выберите устройство и запустите тест. Слева — обычная сеть, справа — выбранные ограничения. Оба окна открываются с чистыми cookie. Для локального сайта укажите http:// и порт.</p>
 <h3>Сравнение снимков</h3><p>Чтобы сравнить два файла без запуска теста, нажмите «Сравнить снимки» и выберите изображения одинакового размера. Обработка выполняется в этой вкладке.</p>
 <h3>Быстрые пресеты</h3><p>Пресет заменяет правила сети, включая списки доменов и исключения. Адрес, устройство и сценарий сохраняются. Чтобы вернуть предыдущие правила, нажмите «Отменить» в уведомлении.</p>
 <h3>Режим загрузки</h3><p>Быстрый снимок показывает первый экран. Фоновые запросы, отложенные изображения и поздние изменения могут в него не попасть. Полный режим ждёт событие загрузки и подходит для детального анализа. При ограничении скорости или выполнении действий он включается автоматически.</p>
 <h3>Сценарии</h3><p>«Покупка товара» ищет стандартные кнопки корзины и блок доставки. Для нестандартного магазина укажите CSS-селекторы в «Своих шагах». Для ручного сравнения выберите «Ручная проверка».</p>
 <h3>Каталог сервисов</h3><p>«Все сервисы» открывает поиск по названию и домену. Нажмите на название, чтобы увидеть список доменов. Групповая кнопка меняет все результаты поиска в текущей категории. На главной серый переключатель с ползунком посередине означает частичный доступ.</p>
 <h3>Правила сети</h3><p>Выключенный переключатель блокирует известные домены сервиса. Собственные домены сайтов за Cloudflare остаются доступны. Исключения имеют приоритет. Скорость ограничивается только справа.</p>
 <h3>Проверка Cloudflare</h3><p>Симулятор ждёт до 8 секунд, пока сайт сам откроет страницу. Если проверка остаётся, оба сценария останавливаются. Ссылка «Открыть сайт» ведёт на исходный адрес в отдельной вкладке. Её данные не передаются в тест.</p>
 <h3>Диагностика</h3><p>Под снимком указан ответ основной страницы. В «Сервисах на странице» можно изменить правила для найденных зависимостей и повторить тест. Выберите шаг, раскройте доступный домен, чтобы заблокировать его, или найдите заблокированный домен и разрешите его для повторного теста. Так можно проверить предполагаемую причину. Ручная сессия при повторе начинается с первой страницы.</p>
 <h3>Данные</h3><p>Проверки выполняются в Chrome на этом компьютере. Последние 25 результатов остаются в текущем браузере. В отчёт входят снимки сайтов, проверьте их перед отправкой.</p></div>`,
  )
}
function configure(c) {
  cfg = { ...structuredClone(c), ...serviceFlags(c) }
  if (c.url) $('#url').value = c.url
  sync()
  go('check')
}
document.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-do]')
  if (!button) return
  const { do: action, value } = button.dataset
  try {
    switch (action) {
      case 'pictures':
        choosePictures({ popup, icon, dialog })
        break
      case 'example-url':
        requestRun({ ...defaults, ...presets.find(p => p.key === 'cdn').settings, url: 'https://google.github.io/styleguide/' })
        break
      case 'help':
        help()
        break
      case 'close':
        dialog.close()
        break
      case 'theme':
        theme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light')
        break
      case 'home':
        go('check')
        break
      case 'presets':
        popup('Быстрые пресеты', '<div class="preset-menu">' + presetButtons() + '</div>')
        hilitePresets()
        break
      case 'preset': {
        const p = presets.find((p) => p.key === value)
        const previous = structuredClone(!$('#results').hidden && run ? run.cfg : cfg)
        if (!$('#results').hidden && run?.online) {
          recalculate({ ...previous, ...p.settings, allow: [], deny: [], exceptions: [] })
          break
        }
        if (previous.url && !$('#results').hidden) $('#url').value = previous.url
        cfg = { ...previous, ...p.settings, allow: [], deny: [], exceptions: [] }
        dialog.close()
        sync()
        go('check')
        toast(p.title)
        const undo = document.createElement('button')
        undo.textContent = 'Отменить'
        undo.onclick = () => {
          cfg = previous
          sync()
          $('#toast').hidden = true
        }
        $('#toast').append(undo)
        break
      }
      case 'reset':
        cfg = { ...defaults }
        sync()
        toast('Настройки сброшены')
        break
      case 'switch-all': {
        const next = catalog.some(({ key }) => !cfg[key])
        for (const { key } of catalog) cfg[key] = next
        sync()
        break
      }
      case 'coverage':
      case 'catalog':
        pickServices({
          config: cfg,
          disabledOnly: action === 'coverage' && catalog.some(({ key }) => !cfg[key]),
          popup,
          icon,
          apply: (flags) => {
            Object.assign(cfg, flags)
            sync()
          },
        })
        break
      case 'detected':
        pickServices({
          config: run.cfg,
          popup,
          icon,
          found: detected(run.frames[step]),
          apply: (flags) => requestRun({ ...run.cfg, ...flags }),
        })
        break
      case 'root-url':
        requestRun({ ...run.cfg, url: new URL('/', run.cfg.url).href, mode: 'page', steps: [] })
        break
      case 'domains':
        domains()
        break
      case 'set-domains':
        saveDomains()
        break
      case 'save':
        promptSave()
        break
      case 'steps':
        editSteps()
        break
      case 'step-add':
        addStep()
        break
      case 'step-delete':
        button.closest('.step-edit').remove()
        $('[data-do=step-add]').hidden = false
        break
      case 'step-save':
        saveSteps()
        break
      case 'apply':
        configure(profiles.find((p) => p.id === Number(value)).cfg)
        toast('Профиль применён')
        break
      case 'remove-profile':
        if (confirm('Удалить профиль?')) {
          await db('profiles', 'delete', Number(value))
          await showProfiles()
        }
        break
      case 'clear':
        if (confirm('Удалить всю историю проверок?')) {
          await db('runs', 'clear')
          run = null
          await historyView()
        }
        break
      case 'forget':
        if (confirm('Удалить проверку?')) {
          await db('runs', 'delete', Number(value))
          if (run?.id === Number(value)) run = null
          await route()
        }
        break
      case 'open':
        go('result/' + value)
        break
      case 'rerun':
        requestRun(rows.find((r) => r.id === Number(value)).cfg)
        break
      case 'confirm':
        startRun(pendingConfig)
        break
      case 'cancel':
        job?.controller.abort()
        break
      case 'edit':
        configure(run.cfg)
        break
      case 'compare':
        compare(run.frames[step], { popup, icon })
        break
      case 'full':
        requestRun({ ...run.cfg, capture: 'full' })
        break
      case 'repeat':
        requestRun(run.cfg)
        break
      case 'deny-host':
        requestRun({ ...run.cfg, deny: [...new Set([...run.cfg.deny, value])] })
        break
      case 'allow':
        requestRun({ ...run.cfg, exceptions: [...new Set([...run.cfg.exceptions, value])] })
        break
      case 'frame':
        step = Number(value)
        filter = null
        draw()
        break
      case 'zoom': {
        const shot = (run.frames[step] || job?.preview)?.[Number(value)]
        if (shot?.image)
          popup(
            (Number(value) ? 'Тестовая' : 'Обычная') + ' сеть',
            `<img src="${shot.image}" alt="Снимок сайта">`,
            'zoom',
          )
        break
      }
      case 'export':
        download()
        break
      case 'filter':
        filter = value
        analysis($('#domain-query').value)
        break
      case 'finish':
      case 'snapshot':
        act({ type: action })
        break
      case 'scroll-up':
      case 'scroll-down':
        act({
          type: 'scroll',
          delta: Math.floor(devices[run.cfg.device][2] * 0.74) * (action === 'scroll-up' ? -1 : 1),
        })
        break
      case 'interact': {
        const rect = button.querySelector('img')?.getBoundingClientRect()
        if (
          !rect ||
          event.clientX < rect.left ||
          event.clientX >= rect.right ||
          event.clientY < rect.top ||
          event.clientY >= rect.bottom
        )
          return
        act({
          type: 'click',
          x: (event.clientX - rect.left) / rect.width,
          y: (event.clientY - rect.top) / rect.height,
        })
        break
      }
    }
  } catch (err) {
    toast(err.message)
  }
})
route().catch((err) => toast(err.message))
