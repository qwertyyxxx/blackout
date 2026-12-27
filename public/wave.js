// Network routes follow a single, gently folded mesh.
export function wave(canvas) {
  const ctx = canvas.getContext('2d')
  const m = matchMedia('(prefers-reduced-motion: reduce)')
  let w,
    h,
    r,
    raf,
    prev = 0
  function paint(ms) {
    if (!m.matches) raf = requestAnimationFrame(paint)
    if (ms - prev < 40 && ms !== 0) return
    prev = ms
    const dark = document.documentElement.dataset.theme === 'dark'
    ctx.clearRect(0, 0, w, h)
    const clock = ms / 1000
    const a = Math.sin(clock * 0.39),
      b = Math.cos(clock * 0.36)
    const points = 190
    const lines = 52
    function y(u, k) {
      const t = u + k * 0.09
      const peak = Math.exp(-Math.pow((t - 0.665 - b * 0.025) * 6.8, 2))
      const dip = Math.exp(-Math.pow((t - 0.37 + a * 0.03) * 7, 2))
      return (
        h *
        (0.59 +
          0.088 * Math.sin(10 * u + 3.45 * k + a * 0.26) -
          peak * (0.231 - 0.083 * k) +
          dip * (0.11 + 0.12 * k) +
          0.186 * k * Math.sin(7 * u + 2.7 + a * 0.15) +
          0.11 * k)
      )
    }
    const ink = ctx.createLinearGradient(0, 0, w, 0)
    if (dark) {
      ink.addColorStop(0, '#83baef')
      ink.addColorStop(0.52, '#7399ff')
      ink.addColorStop(1, '#938cff')
    } else {
      ink.addColorStop(0, '#a8c5ff')
      ink.addColorStop(0.36, '#519aff')
      ink.addColorStop(0.67, '#204fff')
      ink.addColorStop(1, '#767af9')
    }
    ctx.strokeStyle = ink
    for (let i = 0; i < lines; i++) {
      const k = i / (lines - 1) - 0.5
      ctx.globalAlpha = 0.48 + 0.31 * Math.abs(k)
      ctx.lineWidth = 0.85
      ctx.beginPath()
      for (let j = 0; j <= points; j++) {
        const u = j / points
        ctx.lineTo(u * w, y(u, k))
      }
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }
  function update() {
    cancelAnimationFrame(raf)
    w = canvas.clientWidth
    h = canvas.clientHeight
    if (!w || !h || document.hidden) return
    r = Math.min(devicePixelRatio, 2)
    canvas.width = w * r
    canvas.height = h * r
    ctx.scale(r, r)
    paint(0)
  }
  new ResizeObserver(update).observe(canvas)
  new MutationObserver(update).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  })
  document.addEventListener('visibilitychange', update)
  m.addEventListener('change', update)
}
