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
export function choosePictures({ popup, icon, dialog }) {
  popup('Сравнить снимки', `<form class="pad picture-form">
    <p>Выберите два снимка одинакового размера. Файлы останутся в этой вкладке.</p>
    ${['Обычная сеть', 'Тестовая сеть'].map((name) =>
      `<label class="control">${name}
        <span class="field file-field">
          <span>Выбрать</span><span class="truncate">Файл не выбран</span>
          <input required type="file" accept="image/png,image/jpeg,image/webp" aria-label="${name}">
        </span>
      </label>`).join('')}
    <p>PNG, JPEG или WebP до 12 МБ и 12 млн пикселей каждый.</p>
    <p class="issue" role="alert" hidden></p>
    <button class="primary" type="submit">${icon('split')}Сравнить</button>
  </form>`)
  const form = dialog.querySelector('.picture-form')
  const error = form.querySelector('[role=alert]')
  const button = form.querySelector('button')
  form.onchange = ({ target }) => {
    target.previousElementSibling.textContent = target.files[0]?.name || 'Файл не выбран'
    error.hidden = true
  }
  form.onsubmit = async (event) => {
    event.preventDefault()
    if (button.disabled) return
    const files = [...form.querySelectorAll('input')].map((input) => input.files[0])
    const urls = []
    const release = () => urls.forEach((url) => URL.revokeObjectURL(url))
    button.disabled = true
    error.hidden = true
    try {
      for (const file of files) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
          throw Error('Выберите изображения PNG, JPEG или WebP.')
        if (file.size > 12 * 1024 * 1024) throw Error('Размер файла превышает 12 МБ.')
        urls.push(URL.createObjectURL(file))
      }
      const [a, b] = await Promise.all(urls.map(async (url) => {
        const img = new Image()
        img.src = url
        await img.decode().catch(() => { throw Error('Не удалось прочитать снимок. Выберите другой файл.') })
        if (img.naturalWidth * img.naturalHeight > 12_000_000)
          throw Error('Уменьшите снимки до 12 млн пикселей каждый.')
        return img.naturalWidth + ' × ' + img.naturalHeight
      }))
      if (!dialog.open || !form.isConnected) return release()
      if (a !== b) throw Error(`Размеры не совпадают (${a} и ${b}). Выберите снимки одинакового размера.`)
      dialog.addEventListener('close', release, { once: true })
      compare(urls.map((image) => ({ image })), { popup, icon })
      dialog.querySelector('#modal-heading').textContent = 'Сравнение · ' + a
      dialog.querySelector('input[type=range]').focus()
    } catch (err) {
      release()
      error.textContent = err.message
      error.hidden = false
    } finally {
      button.disabled = false
    }
  }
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
    </div><p class="compare-info" aria-live="polite">Передвиньте границу, чтобы сравнить страницы.</p>
    <button class="outline save-diff" hidden>${icon('export')}Сохранить карту PNG</button>`,
    'comparison',
  )
  const root = document.querySelector('.comparison')
  const stage = root.querySelector('.wipe')
  const slider = stage.querySelector('input')
  const images = stage.querySelectorAll('img')
  const canvas = stage.querySelector('canvas')
  const btn = root.querySelector('#difference')
  const info = root.querySelector('.compare-info')
  const save = root.querySelector('.save-diff')
  save.onclick = () => {
    canvas.toBlob((blob) => {
      if (!blob) {
        info.textContent = 'Браузер не смог сохранить карту.'
        return
      }
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = 'blackout-diff.png'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    }, 'image/png')
  }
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
          Math.abs(x[i + 3] - y[i + 3]),
          Math.abs(x[i] - y[i]),
          Math.abs(x[i + 1] - y[i + 1]),
          Math.abs(x[i + 2] - y[i + 2]),
        )
        x[i + 3] = 255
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
    save.hidden = !show
    btn.setAttribute('aria-pressed', String(show))
    info.textContent = show ? summary : original
  }
}
