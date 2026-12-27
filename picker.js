import { catalog, categories, serviceFlags, serviceFor } from './catalog.js?v=2.3.0'

const $ = (s) => document.querySelector(s)
const sets = new Map(
  catalog.map(({ key }) => [key, catalog.filter((item) => item.key === key || item.parent === key)]),
)
const map = $('.service-map')
const cells = catalog.map(({ name }) => {
  const cell = document.createElement('i')
  cell.title = name
  map.append(cell)
  return cell
})
export function setGroup(cfg, id, enabled) {
  for (const item of sets.get(id)) cfg[item.key] = enabled
}
export function syncServices(cfg, providers) {
  for (const [id, , desc] of providers) {
    const sw = $('#' + id)
    const group = sets.get(id)
    const count = group.filter(({ key }) => cfg[key]).length
    sw.indeterminate = count > 0 && count < group.length
    sw.checked = count === group.length
    sw.closest('label').querySelector('small').textContent = sw.indeterminate
      ? 'Включено ' + count + ' из ' + group.length
      : desc
  }
  const off = catalog.filter(({ key }) => !cfg[key]).length
  catalog.forEach(({ key, name }, i) => {
    cells[i].classList.toggle('off', !cfg[key])
    cells[i].title = name + (cfg[key] ? ' · включено' : ' · отключено')
  })
  const label = off ? 'Отключено ' + off + ' из ' + catalog.length : 'Все сервисы включены'
  $('.coverage-label').textContent = label
  $('.coverage').setAttribute('aria-label', label + (off ? '. Показать отключённые сервисы' : '. Открыть каталог'))
  $('#all').textContent = off ? 'Включить все' : 'Отключить все'
  $('#catalog-count').textContent = catalog.length
  $('#catalog-off').textContent = off ? 'Отключено · ' + off : 'Все включены'
}
export function disabledNames(config) {
  const flags = serviceFlags(config)
  const grouped = new Set(
    catalog
      .filter(({ key }) => sets.get(key).length > 1 && sets.get(key).every((s) => !flags[s.key]))
      .map((s) => s.key),
  )
  return catalog
    .filter((s) => !flags[s.key] && !grouped.has(s.parent))
    .map((s) => s.name + (sets.get(s.key).length > 1 && !grouped.has(s.key) ? ' (прочие домены)' : ''))
}
const icons = [
  'map',
  'speed',
  'layers',
  'shield',
  'cart',
  'play',
  'globe',
  'help',
  'branch',
  'sliders',
  'desktop',
  'list',
]
const other = 'Другие домены'
export function pickServices({ config, popup, icon, apply, found, disabledOnly }) {
  const flags = serviceFlags(config)
  const sections = [
    ['Все сервисы', 'layers'],
    ['Отключённые', 'stop'],
    ...categories.map((name, i) => [name, icons[i]]),
  ]
  if (found) sections.unshift(['На странице', 'globe'])
  const byCategory = (s, label) =>
    label === 'Все сервисы' ||
    (label === 'На странице'
      ? found.has(s.name)
      : label === 'Отключённые'
        ? !flags[s.key]
        : label === s.group)
  let selection = disabledOnly ? 'Отключённые' : sections[0][0]
  popup(
    'Доступ к сервисам',
    `
    <div class="catalog-body">
      <aside>${sections.map(([label, symbol]) => `<button data-section="${label}">${icon(symbol)}${label}<span></span></button>`).join('')}</aside>
      <section>
        <div class="picker-head">
        <label class="picker-search">${icon('search')}<input type="search" id="service-query" placeholder="Поиск по названию или домену" aria-label="Поиск по названию или домену" autocomplete="off" spellcheck="false"></label>
        <select id="service-category" class="field" aria-label="Категория">${sections.map(([label]) => `<option>${label}</option>`).join('')}</select>
        <div class="row"><span id="matches" aria-live="polite"></span><div class="bulk"><button id="enable-batch"></button><button id="batch"></button></div></div>
        </div>
        <div id="service-list"></div>
      </section>
    </div>
    <div class="picker-bottom row"><span id="count-off" role="status"></span><div class="btns">
      <button data-do="close">Отмена</button><button class="primary" id="apply-services">${found ? 'Повторить тест' : 'Применить'}</button>
    </div></div>`,
    'picker',
  )
  const query = $('#service-query'),
    menu = $('#service-category'),
    list = $('#service-list'),
    batch = $('#batch')
  const buttons = document.querySelectorAll('.picker [data-section]')
  let shown = []
  const update = (replace = true) => {
    const text = query.value.toLowerCase().trim()
    const exact = serviceFor(text)
    const matches = catalog.filter(
      (s) => s === exact || text.split(/\s+/).every((word) => s.search.includes(word)),
    )
    shown = matches.filter((s) => byCategory(s, selection))
    const active = shown.filter((s) => flags[s.key]).length
    const enable = $('#enable-batch')
    enable.hidden = active === shown.length
    batch.hidden = active === 0
    batch.textContent = 'Отключить · ' + active
    enable.textContent = 'Включить · ' + (shown.length - active)
    $('#matches').textContent = 'Найдено · ' + shown.length
    $('#count-off').textContent = 'Отключено · ' + catalog.filter((s) => !flags[s.key]).length
    buttons.forEach((b) => {
      const label = b.dataset.section
      b.setAttribute('aria-pressed', label === selection)
      b.querySelector('span').textContent = matches.filter((s) => byCategory(s, label)).length
    })
    menu.value = selection
    if (!replace) return
    let previous = ''
    list.innerHTML =
      shown
        .map((s) => {
          const title = s.group !== previous ? `<h3>${s.group}</h3>` : ''
          previous = s.group
          const summary =
            s.hosts.join(' · ') +
            (s.key === 'recaptcha' ? ' · www.google.com/recaptcha/ · www.gstatic.com/recaptcha/' : '')
          return `${title}<div class="entry"><details><summary>
      <strong>${s.name}${s.group === other ? ' · остальные домены' : ''}${icon('down')}</strong>
      <small>${summary}</small></summary>${s.group === other ? '<p>Отдельные настройки поддоменов и путей имеют приоритет.</p>' : ''}</details>
      <input type="checkbox" class="switch" role="switch" aria-label="${s.name}" data-key="${s.key}" ${flags[s.key] ? 'checked' : ''}></div>`
        })
        .join('') ||
      `<div class="no-match">${icon('search')}<p>${!text && selection === 'Отключённые' ? 'Все сервисы включены' : 'Здесь нет совпадений'}</p><button id="clear-search">Показать все сервисы</button></div>`
  }
  const select = (label) => {
    selection = label
    update()
    list.scrollTop = 0
  }
  buttons.forEach((b) => (b.onclick = () => select(b.dataset.section)))
  menu.onchange = () => select(menu.value)
  query.oninput = () => select(selection)
  list.onclick = (e) => {
    if (e.target.id === 'clear-search') {
      query.value = ''
      select('Все сервисы')
    }
  }
  list.onchange = (e) => {
    const input = e.target
    flags[input.dataset.key] = input.checked
    if (selection === 'Отключённые') {
      const i = shown.findIndex((s) => s.key === input.dataset.key)
      update()
      const inputs = list.querySelectorAll('input')
      ;(inputs[i] || inputs[i - 1] || query).focus()
    } else update(false)
  }
  const bulk = (enabled) => {
    for (const s of shown) flags[s.key] = enabled
    update()
  }
  batch.onclick = () => bulk(false)
  $('#enable-batch').onclick = () => bulk(true)
  $('#apply-services').onclick = () => {
    $('#modal').close()
    apply(flags)
  }
  update()
  if (matchMedia('(min-width:761px)').matches) query.focus()
}
