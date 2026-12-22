import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { publicFile } from './serve.mjs'

const root = fileURLToPath(new URL('./', import.meta.url))
const dist = resolve(root, 'dist')
const text = (path) => readFileSync(path, 'utf8').trim()
const hash = (bytes) => createHash('sha256').update(bytes).digest('base64')

// Follow the installed dependency graph, including pnpm's per-package directories.
function dependencyPath(from, name) {
  for (let dir = from; dirname(dir) !== dir; dir = dirname(dir)) {
    const path = resolve(dir, 'node_modules', name)
    if (existsSync(resolve(path, 'package.json'))) return realpathSync(path)
  }
  throw Error('Missing production dependency ' + name)
}

export function licences() {
  const packages = new Map()
  function collect(dir) {
    const meta = JSON.parse(text(resolve(dir, 'package.json')))
    const key = meta.name + ' ' + meta.version
    if (packages.has(key)) return
    packages.set(key, dir)
    for (const name of Object.keys(meta.dependencies ?? {})) collect(dependencyPath(dir, name))
  }
  collect(root)
  const notes = ['LevelSheet', text(resolve(root, 'LICENSE')), text(resolve(root, 'THIRD-PARTY-NOTICES.txt'))]
  for (const [key, dir] of [...packages.entries()].sort()) {
    if (dir === root || key === '@pdf-lib/fontkit 1.1.1') continue
    const notices = readdirSync(dir)
      .filter((f) => /^(licen[sc]e|notice|copyrightnotice)(\.(md|txt))?$/i.test(f))
      .sort()
      .map((f) => text(resolve(dir, f)))
    if (!notices.length && key.startsWith('@radix-ui/'))
      notices.push(text(resolve(root, 'node_modules/@radix-ui/react-dialog/LICENSE')))
    if (!notices.length) throw Error('Missing licence for ' + key)
    if (key.startsWith('pako ')) {
      const zlib = text(resolve(dir, 'lib/zlib/inflate.js')).match(/\/\/ \(C\)[\s\S]+?source distribution\./)
      if (!zlib) throw Error('Missing zlib licence')
      notices.push(zlib[0].replace(/^\/\/ ?/gm, ''))
    }
    notes.push(key, ...notices)
  }
  for (const name of ['DEJAVU-SANS', 'INTER'])
    notes.push(name + ' PDF font', text(resolve(root, 'public/fonts/' + name + '-LICENSE.txt')))
  return notes.join('\n\n').replace(/\r\n/g, '\n') + '\n'
}

// Serialised into sw.js. Wait for open sessions unless the only window asks to update.
export function worker(version, files) {
  const scope = self.registration.scope
  const prefix = 'levelsheet:' + scope + ':'
  const cacheName = prefix + version
  const requests = new Map(
    Object.entries(files).map(([file, sha]) => {
      const url = file === 'index.html' ? scope : new URL(file, scope).href
      return [
        url,
        new Request(url, { integrity: 'sha256-' + sha, cache: 'reload', credentials: 'same-origin' }),
      ]
    }),
  )
  self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll([...requests.values()])))
  })
  self.addEventListener('message', (event) => {
    const action = event.data
    const port = event.ports[0]
    if (!port || !event.source?.id || !['levelsheet:check', 'levelsheet:apply'].includes(action)) return
    event.waitUntil(
      (async () => {
        // A waiting worker has no controlled clients. Include the old worker's
        // open windows and check again at activation, even after a clear check.
        const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
        const here = windows.filter((win) => win.url.startsWith(scope))
        if (here.length !== 1 || here[0].id !== event.source.id) return port.postMessage('busy')
        if (action === 'levelsheet:apply') await self.skipWaiting()
        port.postMessage('ready')
      })().catch(() => port.postMessage('error')),
    )
  })
  self.addEventListener('activate', (event) => {
    event.waitUntil(
      (async () => {
        for (const key of await caches.keys()) {
          if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key)
        }
        await self.clients.claim()
      })(),
    )
  })
  self.addEventListener('fetch', (event) => {
    const req = event.request
    if (req.method !== 'GET' || req.headers.has('range')) return
    const url = new URL(req.url)
    url.search = ''
    url.hash = ''
    const key = url.href === new URL('index.html', scope).href ? scope : url.href
    const request = requests.get(key)
    if (!request) return
    event.respondWith(
      caches.open(cacheName).then(async (cache) => (await cache.match(key)) ?? fetch(request)),
    )
  })
}

function pack() {
  writeFileSync(resolve(dist, 'licences.txt'), licences())
  const files = {}
  const paths = readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => {
      if (!entry.isFile()) throw Error('Unexpected link in dist')
      return resolve(entry.parentPath, entry.name)
        .slice(dist.length + 1)
        .replaceAll('\\', '/')
    })
    .sort()
  for (const file of paths) {
    if (file === 'sw.js' || file === 'levelsheet-files.json') continue
    if (!publicFile(file)) throw Error('Unexpected file in dist: ' + file)
    files[file] = hash(readFileSync(resolve(dist, file)))
  }
  for (const file of [
    'index.html',
    'manifest.webmanifest',
    'art/icon-16.png',
    'art/icon-32.png',
    'art/icon-48.png',
    'art/icon-152.png',
    'art/icon-167.png',
    'art/icon-180.png',
    'art/icon-192.png',
    'art/icon-512.png',
    'art/maskable-512.png',
    'art/level.png',
    'art/level-report.png',
    'art/staff.png',
    'art/rod.png',
    'art/mounted.png',
    'fonts/DejaVuSans.ttf',
    'fonts/Inter-Regular.woff',
    'fonts/Inter-Semibold.woff',
  ]) {
    if (!files[file]) throw Error('Missing offline resource: ' + file)
  }
  if (!paths.some((f) => f.endsWith('.js') && f.startsWith('assets/')))
    throw Error('Missing Vite application')
  const inventory = JSON.stringify(files)
  const version = hash(worker.toString() + inventory)
  const script = '(' + worker.toString() + ')(' + JSON.stringify(version) + ',' + inventory + ');\n'
  writeFileSync(resolve(dist, 'sw.js'), script)
  files['sw.js'] = hash(script)
  writeFileSync(resolve(dist, 'levelsheet-files.json'), JSON.stringify(files) + '\n')
  console.log('LevelSheet offline files:', Object.keys(files).length - 1, version)
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) pack()
