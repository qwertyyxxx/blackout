import { isIP } from 'node:net'

import { serviceFlags, domainList, inList } from '../public/catalog.mjs'
export { inList, domainList, blockedBy } from '../public/catalog.mjs'
export function normalize(input) {
  const raw = String(input.url || '').trim()
  if (!raw || raw.length > 2048 || /^[a-z]+:(?!\/\/|\d)/i.test(raw)) throw Error('Проверьте адрес сайта.')
  let url
  try {
    url = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : 'https://' + raw)
  } catch {
    throw Error('Проверьте адрес сайта.')
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
    throw Error('Нужен адрес HTTP или HTTPS без логина и пароля.')
  let mode = input.mode || 'page'
  if (!['page', 'purchase', 'custom', 'manual'].includes(mode)) throw Error('Выберите сценарий.')
  const steps = []
  if (mode === 'custom') {
    if (!Array.isArray(input.steps) || !input.steps.length || input.steps.length > 6)
      throw Error('Добавьте от 1 до 6 шагов.')
    for (const step of input.steps) {
      let selector = String(step.selector || '').trim()
      if (!selector || selector.length > 400 || !['click', 'visible'].includes(step.type))
        throw Error('Проверьте селекторы шагов.')
      steps.push({
        selector,
        type: step.type,
        title: String(step.title || 'Шаг ' + (steps.length + 1)).slice(0, 35),
      })
    }
  }
  return {
    device: ['desktop', 'tablet', 'mobile'].includes(input.device) ? input.device : 'desktop',
    ...serviceFlags(input),
    capture: input.capture === 'fast' && mode === 'page' && !Number(input.rate) ? 'fast' : 'full',
    url: url.href,
    host: url.hostname,
    mode,
    steps,
    allow: domainList(input.allow),
    deny: domainList(input.deny),
    exceptions: domainList(input.exceptions),
    onlyRU: input.onlyRU === true,
    firstParty: input.firstParty === true,
    rate: [128, 512, 1024, 5000].includes(input.rate) ? input.rate : 0,
  }
}
export function isLocal(host) {
  const h = host.replace(/\.$/, '').toLowerCase()
  if (inList(h, ['localhost', 'local', 'internal'])) return true
  if (h.startsWith('[')) return /^\[(?:fc|fd|fe[89ab]|::)/.test(h)
  return isIP(h) && /^(?:127\.|0\.|10\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(h)
}
