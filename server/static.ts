import fs from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'

export interface Asset {
  type: string
  body: Buffer
  gzip: Buffer | null
  cache: string
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
}

/** The built website, read into memory once. Only these files can ever be served. */
export class Site {
  private readonly files = new Map<string, Asset>()
  private readonly home: Asset
  private readonly tester: Asset
  private readonly results: Asset

  constructor(distDir: string) {
    const indexFile = path.join(distDir, 'index.html')
    if (!fs.existsSync(indexFile)) throw new Error(`No built website in ${distDir}. Run "npm run build" first.`)
    for (const entry of fs.readdirSync(distDir, { recursive: true, withFileTypes: true })) {
      const type = TYPES[path.extname(entry.name)]
      if (!entry.isFile() || !type || entry.name === 'index.html') continue
      const file = path.join(entry.parentPath, entry.name)
      const url = `/${path.relative(distDir, file).split(path.sep).join('/')}`
      // Files in assets/ have a fingerprint in their name, so they can be kept forever.
      const cache = url.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600'
      this.files.set(url, asset(type, fs.readFileSync(file), cache))
    }

    // Tells the app that a server is there. Without it, the app stays in one-laptop mode and asks nothing.
    const html = fs.readFileSync(indexFile, 'utf8').replace('<head>', '<head>\n    <meta name="clickproof-server" content="on" />')
    const nested = html.replaceAll('"./', '"../')
    // What a chat app shows as the preview of a tester link: friendly, and no hint of what is measured.
    const forTesters = nested
      .replace(/<title>.*?<\/title>/s, '<title>Can you help test a page?</title>')
      .replace(/(<meta name="description" content=")[^"]*/, '$1It takes about a minute. No account needed.')
    this.home = page(html)
    this.tester = page(forTesters)
    this.results = page(nested)
  }

  find(pathname: string): Asset | null {
    if (pathname === '/' || pathname === '/index.html') return this.home
    if (/^\/t\/[\w-]{1,64}$/.test(pathname)) return this.tester
    if (/^\/r\/[\w-]{1,64}$/.test(pathname)) return this.results
    return this.files.get(pathname) ?? null
  }
}

function asset(type: string, body: Buffer, cache: string): Asset {
  const gzip = /^text|svg/.test(type) ? gzipSync(body) : null
  return { type, body, gzip, cache }
}

const page = (html: string) => asset(TYPES['.html'], Buffer.from(html), 'no-cache')
