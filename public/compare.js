const elapsed = (value) => (value == null ? '—' : value + ' мс')
export function timings(pair) {
  if (!pair?.some((f) => f.timing)) return ''
  const rows = [
    ['ttfb', 'Первый байт'],
    ['dom', 'Готовность DOM'],
    ['paint', 'Первая отрисовка'],
    ['load', 'Событие загрузки'],
  ]
  const max = Math.max(1, ...pair.flatMap((f) => rows.map(([key]) => f.timing?.[key] || 0)))
  return `<details class="card timings"><summary>Время загрузки <small>от начала перехода</small></summary>
  <div class="time-row"><span></span><b>Обычная</b><b>Тестовая</b><b>Разница</b></div>
  ${rows
    .map(([key, label]) => {
      const [normal, test] = pair.map((f) => f.timing?.[key])
      const cell = (n) => `<span><b>${elapsed(n)}</b><i style="width:${(100 * (n || 0)) / max}%"></i></span>`
      const diff = test == null || normal == null ? null : test - normal
      return `<div class="time-row"><span>${label}</span>${cell(normal)}${cell(test)}<b>${diff > 0 ? '+' : ''}${elapsed(diff)}</b></div>`
    })
    .join('')}
  <p>Прочерк означает, что браузер не сообщил время события к моменту снимка. Разница рассчитана между тестовой и обычной сетью.</p></details>`
}
export function compare(pair, { popup, icon }) {
  popup(
    'Сравнение снимков',
    `<div class="compare-tools">
    <span>Обычная сеть</span><button class="outline" aria-pressed="false" id="difference">${icon('layers')}Различия</button><span>Тестовая сеть</span></div>
    <div class="wipe">
      <img alt="Тестовая сеть"><img alt="Обычная сеть">
      <canvas hidden></canvas><div class="handle">${icon('split')}</div>
      <input type="range" min="0" max="100" value="50" aria-label="Граница между снимками">
    </div><p class="compare-info" aria-live="polite">Передвиньте границу, чтобы сравнить страницы.</p>`,
    'comparison',
  )
  const root = document.querySelector('.comparison')
  const stage = root.querySelector('.wipe')
  const slider = stage.querySelector('input')
  const images = stage.querySelectorAll('img')
  const canvas = stage.querySelector('canvas')
  const btn = root.querySelector('#difference')
  const info = root.querySelector('.compare-info')
  const original = info.textContent
  let summary
  slider.oninput = () => stage.style.setProperty('--pos', slider.value + '%')
  btn.disabled = true
  images[0].src = pair[1].image
  images[1].src = pair[0].image
  Promise.all([...images].map((i) => i.decode()))
    .then(() => {
      const { naturalWidth: w, naturalHeight: h } = images[0]
      if (w !== images[1].naturalWidth || h !== images[1].naturalHeight) {
        info.textContent = 'Для карты различий нужны снимки одного размера.'
        return
      }
      stage.style.width = `min(100%, ${(61 * w) / h}dvh)`
      btn.disabled = false
    })
    .catch(() => {
      info.textContent = 'Не удалось прочитать снимки.'
    })
  btn.onclick = () => {
    if (!summary) {
      const w = (canvas.width = images[0].naturalWidth),
        h = (canvas.height = images[0].naturalHeight)
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      const [a, b] = [...images].map((img) => {
        ctx.drawImage(img, 0, 0)
        return ctx.getImageData(0, 0, w, h)
      })
      let changed = 0
      for (let i = 0; i < a.data.length; i += 4) {
        const x = a.data,
          y = b.data
        const delta = Math.max(
          Math.abs(x[i] - y[i]),
          Math.abs(x[i + 1] - y[i + 1]),
          Math.abs(x[i + 2] - y[i + 2]),
        )
        if (delta > 32) {
          changed++
          x[i] = 246
          x[i + 1] = 60
          x[i + 2] = 72
        } else {
          const gray = 145 + 0.42 * (x[i] * 0.3 + x[i + 1] * 0.6 + x[i + 2] * 0.1)
          x[i] = x[i + 1] = x[i + 2] = gray
        }
      }
      ctx.putImageData(a, 0, 0)
      summary =
        'Красным отмечено ' +
        (changed / (w * h)).toLocaleString('ru-RU', { style: 'percent', maximumFractionDigits: 2 }) +
        ' пикселей. Учитываются также анимации, баннеры и динамический контент.'
    }
    const show = canvas.hidden
    stage.classList.toggle('highlight', show)
    canvas.hidden = !show
    slider.hidden = show
    btn.setAttribute('aria-pressed', String(show))
    info.textContent = show ? summary : original
  }
}
