// Public HTTPS document analysis, for a managed Worker with internet-only egress.
// No proxy response, cookies, client-supplied headers, scripted interactions or subresource requests.
const allowed = new Set(['https://blackout-sim.github.io', 'https://qwertyyxxx.github.io'])
const maxBytes = 1500000
const maxItems = 450
const protocol = 1

export function publicPage(value, base) {
  const u = new URL(value, base)
  const host = u.hostname
  if (
    u.protocol !== 'https:' ||
    u.port ||
    u.username ||
    u.password ||
    host.length > 253 ||
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/.test(host) ||
    /(?:^|\.)(?:localhost|local|localdomain|internal|onion|lan|arpa|invalid|test|example|home|alt|nip\.io|sslip\.io|chatgpt\.site)$/.test(
      host,
    ) ||
    u.href.length > 2048
  )
    throw Error('address')
  u.hash = ''
  if (!base) u.search = ''
  return u
}

async function bounded(body, limit, truncate = false) {
  if (!body) return new Uint8Array()
  const reader = body.getReader()
  const buf = new Uint8Array(limit)
  let used = 0
  try {
    while (used < limit) {
      const { value, done } = await reader.read()
      if (done) break
      buf.set(value.subarray(0, limit - used), used)
      used += Math.min(value.length, limit - used)
    }
    if (!truncate && used === limit) throw Error('body')
    return buf.subarray(0, used)
  } finally {
    reader.cancel().catch(() => {})
  }
}

export async function inspect(target, fetchPage = fetch) {
  let url = publicPage(target)
  const chain = []
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 13000)
  try {
    for (let hop = 0; hop <= 5; hop++) {
      const res = await fetchPage(url.href, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'ru,en;q=0.7',
          'User-Agent': 'BlackoutSimulator/2.4 (+https://blackout-sim.github.io/)',
        },
      })
      const { status, headers } = res
      const address = url.origin + url.pathname
      if (chain.some((row) => row.address === address && row.status === status) && !url.search)
        throw Error('redirect')
      chain.push({ status, address })
      const location = headers.get('location')
      if ([301, 302, 303, 307, 308].includes(status) && location) {
        res.body?.cancel().catch(() => {})
        url = publicPage(location, url)
        continue
      }
      const result = {
        protocol,
        chain,
        resources: [],
        bytes: 0,
        partial: false,
        challenge: headers.get('cf-mitigated') === 'challenge',
      }
      if (result.challenge || status >= 400) {
        res.body?.cancel().catch(() => {})
        return result
      }
      if (!/^(?:text\/html|application\/xhtml\+xml)\b/i.test(headers.get('content-type') || '')) {
        res.body?.cancel().catch(() => {})
        throw Error('format')
      }
      const bytes = await bounded(res.body, maxBytes, true)
      result.bytes = bytes.length
      result.partial = bytes.length === maxBytes
      const seen = new Set()
      let base = url
      function add(value, type) {
        if (!value || value.length > 3072 || value.startsWith('#')) return
        if (seen.size >= maxItems) {
          result.partial = true
          return
        }
        let link
        try {
          link = new URL(value, base)
        } catch {
          return
        }
        if (!['http:', 'https:'].includes(link.protocol) || link.username || link.password || !link.hostname)
          return
        link.hash = ''
        if (seen.has(link.href)) return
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
      const parser = new HTMLRewriter()
        .on('base[href]', {
          element(el) {
            try {
              if (base === url) base = new URL(el.getAttribute('href'), url)
            } catch {}
          },
        })
        .on('link[href]', {
          element(el) {
            const rel = (el.getAttribute('rel') || '').toLowerCase().split(/\s+/)
            const as = el.getAttribute('as')
            if (rel.includes('stylesheet')) add(el.getAttribute('href'), 'style')
            else if (rel.includes('modulepreload')) add(el.getAttribute('href'), 'script')
            else if (rel.includes('preload'))
              add(el.getAttribute('href'), ['image', 'script', 'style', 'font'].includes(as) ? as : 'other')
          },
        })
        .on('video[poster]', {
          element(el) {
            add(el.getAttribute('poster'), 'image')
          },
        })
      for (const [tag, type] of Object.entries(tags))
        parser.on(tag + '[src]', {
          element(el) {
            add(el.getAttribute('src'), type)
          },
        })
      await parser
        .transform(new Response(bytes, { headers: { 'content-type': 'text/html;charset=utf-8' } }))
        .arrayBuffer()
      return result
    }
    throw Error('redirect')
  } finally {
    clearTimeout(timeout)
  }
}

export default {
  async fetch(req) {
    const origin = req.headers.get('origin')
    const path = new URL(req.url).pathname
    const headers = {
      Vary: 'Origin',
      'Access-Control-Allow-Origin': allowed.has(origin) ? origin : 'https://blackout-sim.github.io',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    }
    const send = (payload, status = 200) => Response.json(payload, { status, headers })
    if (path === '/' && req.method === 'GET') return Response.redirect('https://blackout-sim.github.io/', 302)
    if (path === '/health' && req.method === 'GET')
      return send({ protocol, parser: typeof HTMLRewriter === 'function' })
    if (!allowed.has(origin) || path !== '/analyze') return send({ error: 'origin' }, 403)
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (req.method !== 'POST' || !/^text\/plain\b/i.test(req.headers.get('content-type') || ''))
      return send({ error: 'format' }, 400)
    try {
      const input = new TextDecoder().decode(await bounded(req.body, 2100))
      if (!input.startsWith('https://')) return send({ error: 'address' }, 400)
      return send(await inspect(input))
    } catch (e) {
      const reason = ['body', 'address', 'format', 'redirect'].includes(e.message) ? e.message : 'unreachable'
      return send({ error: reason }, reason === 'unreachable' ? 502 : 422)
    }
  },
}
