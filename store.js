const library = new Promise((resolve, reject) => {
  const open = indexedDB.open('blackout-web', 1)
  open.onupgradeneeded = () => {
    for (const key of ['runs', 'index', 'profiles']) open.result.createObjectStore(key, { keyPath: 'id' })
  }
  open.onsuccess = () => resolve(open.result)
  open.onerror = () => reject(Error('Откройте доступ к локальному хранилищу браузера.'))
})
export async function db(table, op = 'getAll', value) {
  const connection = await library
  return new Promise((resolve, reject) => {
    const tables = table === 'runs' ? ['runs', 'index'] : [table]
    const tx = connection.transaction(tables, op.startsWith('get') ? 'readonly' : 'readwrite')
    const query = tx.objectStore(table)[op](value)
    if (table === 'runs' && op === 'put') {
      const { id, cfg, frames } = value
      tx.objectStore('index').put({
        id,
        cfg,
        challenged: frames.some((pair) => pair.some((f) => f.navigation?.at(-1)?.challenge)),
        errors: frames.some((pair) => pair.some((f) => f.error)),
        blocks: frames
          .at(-1)[1]
          .requests.filter((r) => r.kind === 'blocked')
          .reduce((n, r) => n + r.count, 0),
      })
    } else if (table === 'runs' && ['delete', 'clear'].includes(op)) tx.objectStore('index')[op](value)
    tx.oncomplete = () => resolve(query.result)
    tx.onabort = () => reject(Error('Не удалось изменить локальную историю. Проверьте свободное место.'))
  })
}
export async function archive(run) {
  await db('runs', 'put', run)
  const keys = await db('index', 'getAllKeys')
  for (const key of keys.slice(0, -25)) await db('runs', 'delete', key)
}
