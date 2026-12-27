import { chromium } from 'playwright-core'

export const browserOptions = process.env.BLACKOUT_CHROME
  ? { executablePath: process.env.BLACKOUT_CHROME }
  : { channel: 'chrome' }

// Share the sandboxed process, never a browsing context, storage, or a page.
export function createBrowserPool(idleMs = 90000) {
  let launch
  let leases = 0
  let timer
  function close() {
    clearTimeout(timer)
    const previous = launch
    launch = undefined
    return previous?.then((b) => b.close()).catch(() => {})
  }
  async function acquire() {
    clearTimeout(timer)
    leases++
    if (!launch) {
      const current = chromium.launch({ ...browserOptions, chromiumSandbox: true, timeout: 14000 })
      launch = current
      const clear = () => {
        if (launch === current) launch = undefined
      }
      current.then((b) => b.once('disconnected', clear), clear)
    }
    try {
      return await launch
    } catch (e) {
      leases--
      throw e
    }
  }
  function release() {
    if (--leases === 0) timer = setTimeout(close, idleMs).unref()
  }
  return { acquire, release, close }
}
