import { copyFile, mkdir, readFile, writeFile, readdir } from 'node:fs/promises'

const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const out = 'build/pages/'
const font = 'node_modules/@fontsource-variable/inter/'
await mkdir(out, { recursive: true })
for (const name of await readdir('public')) {
  const src = 'public/' + name
  if (name === 'index.html') {
    const html = (await readFile(src, 'utf8'))
      .replace('./main.js', './main.js?v=' + version)
      .replace('./ui.css', './ui.css?v=' + version)
    await writeFile(out + name, html.replace('<html lang="ru">', '<html lang="ru" data-pages>')
      .replace('<title>Blackout Simulator</title>', `<title>Blackout — симулятор сетевых ограничений</title>
    <meta name="description" content="Сравните сайт в двух сетях. Найдите, что перестаёт работать без CDN, сторонних сервисов или при медленном интернете." />
    <meta property="og:title" content="Blackout Simulator 2.0" />
    <meta property="og:description" content="Один сайт, две сети. Сравните снимки и настройте свою проверку." />
    <meta property="og:image" content="https://blackout-sim.github.io/preview.png" />
    <link rel="canonical" href="https://blackout-sim.github.io/" />
    <meta property="og:url" content="https://blackout-sim.github.io/" />
    <meta name="referrer" content="no-referrer" />`))
  } else if (name.endsWith('.js')) {
    const js = (await readFile(src, 'utf8'))
      .replaceAll('./catalog.mjs', './catalog.js')
      .replace(/from '(\.\/[\w-]+\.js)'/g, `from '$1?v=${version}'`)
    await writeFile(out + name, js)
  } else await copyFile(src, out + name.replace('.mjs', '.js'))
}
for (const name of ['normal.jpg', 'limited.jpg', 'preview.png']) await copyFile('site/' + name, out + name)
for (const name of ['cyrillic', 'latin'])
  await copyFile(font + 'files/inter-' + name + '-wght-normal.woff2', out + name + '.woff2')
await copyFile(font + 'LICENSE', out + 'OFL.txt')
await writeFile(out + '.nojekyll', '')
