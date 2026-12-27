import { isIP } from 'node:net'

import { catalog, serviceFor, serviceFlags } from '../public/catalog.mjs'
export const inList = (host, list) => list.some((d) => host === d || host.endsWith('.' + d))
export function domainList(raw = '') {
  const values = Array.isArray(raw)
    ? raw
    : String(raw)
        .trim()
        .split(/[\s,;]+/)
  if (values.length > 200) throw Error('Укажите до 200 доменов.')
  return [
    ...new Set(
      values.filter(Boolean).map((value) => {
        const d = String(value).trim().replace(/^\*\./, '').replace(/\.$/, '')
        if (!/^[\p{L}\p{N}.-]+$/u.test(d) || d.includes('..') || d.length > 253)
          throw Error('В списке нужны домены без протокола и пути.')
        return new URL('https://' + d).hostname
      }),
    ),
  ]
}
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
export function blockedBy(host, cfg, path = '') {
  host = host.toLowerCase().replace(/\.$/, '')
  if (inList(host, cfg.exceptions)) return ''
  if (inList(host, cfg.deny)) return 'Блок-лист'
  const service = serviceFor(host, path)
  if (service && cfg[service.key] === false) {
    if (
      service.parent &&
      !cfg[service.parent] &&
      !catalog.some((s) => s.parent === service.parent && cfg[s.key])
    )
      return catalog.find((s) => s.key === service.parent).name
    return service.name
  }
  if (inList(host, [cfg.host])) return ''
  if (cfg.onlyRU && !inList(host, ['ru', 'su', 'xn--p1ai'])) return 'Вне зон .ru, .рф, .su'
  if ((cfg.firstParty || cfg.allow.length) && !inList(host, cfg.allow)) return 'Вне белого списка'
  return ''
}
export function isLocal(host) {
  const h = host.replace(/\.$/, '').toLowerCase()
  if (inList(h, ['localhost', 'local', 'internal'])) return true
  if (h.startsWith('[')) return /^\[(?:fc|fd|fe[89ab]|::)/.test(h)
  return isIP(h) && /^(?:127\.|0\.|10\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(h)
}
