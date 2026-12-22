// The portable copy needs only this file, the Windows launcher and dist/.
import { createHash } from 'node:crypto'
import { readFile, realpath } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const root = fileURLToPath(new URL('./dist/', import.meta.url))
const host = '127.0.0.1'
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

export function publicFile(file) {
  return (
    ['index.html', 'manifest.webmanifest', 'licences.txt'].includes(file) ||
    /^art\/[A-Za-z0-9_-]+\.png$/.test(file) ||
    /^fonts\/[A-Za-z0-9_-]+\.(?:ttf|woff2?|txt)$/.test(file) ||
    /^assets\/[A-Za-z0-9_~-]+\.(?:js|css|png|ttf|woff2?)$/.test(file)
  )
}

export const headers = {
  'Cache-Control': 'no-cache, no-transform',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), geolocation=(), payment=(), usb=()',
  'Content-Security-Policy': [
    "default-src 'none'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data: blob:",
    "worker-src 'self'",
    "manifest-src 'self'",
    "connect-src 'self'",
  ].join('; '),
}

async function serve() {
  const { values } = parseArgs({ options: { port: { type: 'string', default: '4747' } } })
  if (!/^\d{1,5}$/.test(values.port) || Number(values.port) > 65535) throw Error('Invalid port.')
  const base = await realpath(root)
  const inventory = resolve(base, 'levelsheet-files.json')
  const readFiles = async () => JSON.parse(await readFile(inventory, 'utf8'))
  const initial = await readFiles()
  if (!initial['index.html'] || !initial['sw.js']) throw Error('Incomplete LevelSheet build.')

  const server = createServer(async (req, res) => {
    for (const [name, value] of Object.entries(headers)) res.setHeader(name, value)
    const authority = host + ':' + server.address().port
    if (
      req.headers.host !== authority ||
      (req.headers.origin && req.headers.origin !== 'http://' + authority)
    )
      return res.writeHead(403).end()
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    const route = req.url.split('?')[0]
    const file = route === '/' ? 'index.html' : route.slice(1)
    if (!route.startsWith('/') || (file !== 'sw.js' && !publicFile(file))) return res.writeHead(404).end()
    try {
      // Read the current package allowlist so a rebuilt trial works without restarting Node.
      const files = await readFiles()
      if (!Object.hasOwn(files, file)) return res.writeHead(404).end()
      const path = await realpath(resolve(base, file))
      if (!path.startsWith(base + sep)) return res.writeHead(404).end()
      const bytes = await readFile(path)
      if (createHash('sha256').update(bytes).digest('base64') !== files[file]) return res.writeHead(503).end()
      res.writeHead(200, {
        'Content-Type': mime[extname(file)],
        'Content-Length': bytes.length,
        'X-LevelSheet': files['sw.js'],
      })
      res.end(req.method === 'HEAD' ? undefined : bytes)
    } catch {
      res.writeHead(503).end()
    }
  })
  server.listen(Number(values.port), host, () =>
    console.log('http://' + host + ':' + server.address().port + '/'),
  )
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) await serve()
