import { start } from './server.mjs'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'

const port = Number(process.env.PORT || 4173)
let app
try {
  app = await start(port)
} catch (err) {
  if (err.code !== 'EADDRINUSE') throw err
  const base = 'http://127.0.0.1:' + port
  const existing = await fetch(base, { signal: AbortSignal.timeout(1800) })
    .then((r) => r.text())
    .catch(() => '')
  app = existing.includes('<title>Blackout Simulator</title>') ? { url: base } : await start(0)
}
const candidates = {
  linux: ['/usr/bin/google-chrome', '/opt/google/chrome/google-chrome'],
  darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
  win32: [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA]
    .filter(Boolean)
    .map((p) => join(p, 'Google', 'Chrome', 'Application', 'chrome.exe')),
}
const chrome = process.env.BLACKOUT_CHROME || candidates[process.platform]?.find((p) => existsSync(p))
if (!chrome) {
  console.error('Установите Google Chrome или задайте BLACKOUT_CHROME.')
  app.server?.close()
  process.exitCode = 1
} else {
  const args = [
    '--app=' + app.url,
    '--user-data-dir=' + join(homedir(), '.blackout-simulator', 'desktop'),
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1120,920',
  ]
  const child = spawn(chrome, args, { stdio: 'ignore' })
  const done = () => app.server?.close()
  child.on('exit', done)
  child.on('error', (err) => {
    console.error(err.message)
    done()
  })
}
