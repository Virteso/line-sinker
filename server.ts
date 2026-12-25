// Serves the page and publishes to LRCLIB. Run: bun server.ts [port]
//
// Publishing can't be done from the page itself: LRCLIB's CORS rules don't allow
// the X-Publish-Token header. Everything else talks to LRCLIB from the browser.
const API = process.env.LRCLIB_URL ?? 'https://lrclib.net'
const PORT = Number(process.argv[2] ?? 8765)

Bun.serve({
  hostname: '127.0.0.1',
  port: PORT,
  idleTimeout: 255, // solving the challenge can take a while
  routes: {
    '/': () => page('/index.html'),
    '/style.css': () => page('/style.css'),
    '/js/:name': req => /^[a-z]+\.js$/.test(req.params.name) ? page('/js/' + req.params.name) : new Response('Not found', { status: 404 }),
    '/publish': { POST: publish },
  },
  fetch: () => new Response('Not found', { status: 404 }),
})
console.log(`line-sinker: http://localhost:${PORT}  (Ctrl+C to stop)`)

async function page(path: string) {
  const file = Bun.file(import.meta.dirname + path)
  if (!await file.exists()) return new Response('Not found', { status: 404 })
  return new Response(file, { headers: { 'Cache-Control': 'no-cache' } }) // so edits show up on reload
}

async function solve(prefix: string, target: string) {
  const step = Math.max(1, navigator.hardwareConcurrency - 1)
  const workers = Array.from({ length: step }, () => new Worker(import.meta.dirname + '/solver.ts'))
  try {
    return await new Promise<number>((resolve, reject) => workers.forEach((w, start) => {
      w.onmessage = e => resolve(e.data)
      w.onerror = e => reject(Error(e.message))
      w.postMessage({ prefix, target, start, step })
    }))
  } finally { workers.forEach(w => w.terminate()) }
}

async function post(path: string, body?: string, headers = {}) {
  const r = await fetch(API + path, {
    method: 'POST', body, signal: AbortSignal.timeout(30_000),
    headers: { 'User-Agent': 'line-sinker v1.0 (https://github.com/Virteso/line-sinker)', 'Content-Type': 'application/json', ...headers },
  })
  if (!r.ok) throw Error('LRCLIB: ' + await r.text())
  return r
}

async function publish(req: Request) {
  // Only our own page may publish, not other sites open in the browser.
  if (![`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`].includes(req.headers.get('origin') ?? ''))
    return new Response('Forbidden', { status: 403 })
  try {
    const body = await req.text()
    const { prefix, target } = await (await post('/api/request-challenge')).json()
    await post('/api/publish', body, { 'X-Publish-Token': `${prefix}:${await solve(prefix, target)}` })
    return new Response('Published')
  } catch (e) {
    return new Response(`Could not publish. ${(e as Error).message}`, { status: 502 })
  }
}
