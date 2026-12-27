// A single user-activated context and local sprite. No audio fetch until enabled.
const clips = { press: [0, 0.23], toggle: [0.25, 0.2], pop: [0.5, 0.36], done: [1, 0.99] }
const button = document.querySelector('[data-do=sound]')
let enabled = localStorage.getItem('blackout-fx') === 'on'
let ctx, buffer, gain
function show() {
  button.setAttribute('aria-pressed', String(enabled))
  button.title = button.ariaLabel = enabled ? 'Выключить звуки' : 'Включить звуки'
  button.innerHTML =
    '<svg aria-hidden="true"><use href="./symbols.svg#' +
    (enabled ? 'sound' : 'quiet') +
    '"/></svg><span>Звуки</span><small>' +
    (enabled ? 'Вкл' : 'Выкл') +
    '</small>'
}
show()
export async function play(name) {
  if (!enabled || document.hidden) return
  try {
    if (!ctx) {
      ctx = new AudioContext()
      gain = ctx.createGain()
      gain.gain.value = 0.45
      gain.connect(ctx.destination)
      buffer = fetch('./ui-fx.wav')
        .then((r) => r.arrayBuffer())
        .then((b) => ctx.decodeAudioData(b))
    }
    const [data] = await Promise.all([buffer, ctx.resume()])
    if (!enabled || document.hidden) return
    const node = ctx.createBufferSource()
    node.buffer = data
    node.connect(gain)
    node.start(0, ...clips[name])
  } catch {
    enabled = false
    localStorage.removeItem('blackout-fx')
    ctx?.close().catch(() => {})
    ctx = null
    gain = null
    show()
    button.title = 'Не удалось включить звук'
  }
}
button.addEventListener('click', () => {
  enabled = !enabled
  localStorage.setItem('blackout-fx', enabled ? 'on' : 'off')
  show()
  if (gain) gain.gain.value = enabled ? 0.45 : 0
  if (enabled) play('pop')
})
document.addEventListener(
  'click',
  (ev) => {
    const target = ev.target.closest('button,nav a')
    if (!target || target === button || target.disabled) return
    play(target.matches('[data-do=preset],[data-do=switch-all],#difference') ? 'toggle' : 'press')
  },
  true,
)
document.addEventListener('change', (ev) => {
  if (ev.target.matches('select,.switch')) play('toggle')
})
