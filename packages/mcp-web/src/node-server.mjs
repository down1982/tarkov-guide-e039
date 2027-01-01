import http from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createHandler } from './worker.mjs'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
}

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
}

export function normalizeBasePath(raw) {
  if (!raw || typeof raw !== 'string') return ''
  const trimmed = raw.trim().replace(/\/+$/, '')
  if (!trimmed || trimmed === '/') return ''
  return trimmed.startsWith('/') ? trimmed : '/' + trimmed
}

function loadOptionalEnvFile(filePath, target) {
  if (!filePath || !existsSync(filePath)) return
  const allowed = new Set(['LLM_BASE_URL', 'LLM_MODEL', 'LLM_API_KEY'])
  for (const line of readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const clean = line.trim()
    if (!clean || clean.startsWith('#')) continue
    const idx = clean.indexOf('=')
    if (idx <= 0) continue
    const key = clean.slice(0, idx).trim()
    const val = clean
      .slice(idx + 1)
      .trim()
      .replace(/^["']|["']$/g, '')
    if (allowed.has(key) && val && !target[key]) target[key] = val
  }
}

function createMemoryLimiter(limitPerMinute = 6) {
  const windows = new Map()
  return {
    limit({ key }) {
      const now = Date.now()
      if (windows.size >= 4096) {
        for (const [id, entry] of windows) if (entry.end <= now) windows.delete(id)
        if (windows.size >= 4096 && !windows.has(key)) return { success: false }
      }
      if (!windows.has(key) || windows.get(key).end <= now) windows.set(key, { end: now + 60000, count: 0 })
      return { success: ++windows.get(key).count <= limitPerMinute }
    },
  }
}

function isLoopback(addr) {
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1'
}

function isLoopbackHost(host) {
  return /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(host || '')
}

export function createNodeServer(options = {}) {
  const distDir = path.resolve(options.distDir || fileURLToPath(new URL('../dist', import.meta.url)))
  const basePath = normalizeBasePath(options.basePath ?? process.env.BASE_PATH ?? '')
  const env = {
    LLM_BASE_URL: options.env?.LLM_BASE_URL ?? process.env.LLM_BASE_URL,
    LLM_MODEL: options.env?.LLM_MODEL ?? process.env.LLM_MODEL,
    LLM_API_KEY: options.env?.LLM_API_KEY ?? process.env.LLM_API_KEY,
  }
  loadOptionalEnvFile(options.envFile ?? process.env.ENV_FILE, env)
  const limiter = options.limiter || createMemoryLimiter(6)
  const workerHandle = createHandler(options.requestFetch || fetch)

  function serveAsset(relPath, viaPrefix) {
    const cleanRel = relPath === '/' ? '/index.html' : relPath
    let decoded
    try {
      decoded = decodeURIComponent(cleanRel)
    } catch {
      return new Response('Bad Request', { status: 400 })
    }
    const target = path.resolve(distDir, '.' + decoded)
    if (target !== distDir && !target.startsWith(distDir + path.sep)) {
      return new Response('Forbidden', { status: 403 })
    }
    if (!existsSync(target) || !statSync(target).isFile()) {
      return new Response('Not Found', { status: 404 })
    }
    const ext = path.extname(target).toLowerCase()
    const headers = {
      ...SECURITY_HEADERS,
      'Content-Type': MIME[ext] || 'application/octet-stream',
    }
    if (cleanRel.startsWith('/db/')) headers['Cache-Control'] = 'no-cache'

    if (cleanRel === '/index.html' && viaPrefix && basePath) {
      const html = readFileSync(target, 'utf8').replace('<head>', `<head>\n    <base href="${basePath}/" />`)
      return new Response(html, { status: 200, headers })
    }
    if (cleanRel === '/llms.txt' && viaPrefix && basePath) {
      const txt = readFileSync(target, 'utf8')
        .replaceAll('(/data/', '(' + basePath + '/data/')
        .replaceAll('`/mcp`', '`' + basePath + '/mcp`')
      return new Response(txt, { status: 200, headers })
    }
    return new Response(readFileSync(target), { status: 200, headers })
  }

  return http.createServer(async (req, res) => {
    try {
      const remoteAddr = req.socket?.remoteAddress || '127.0.0.1'
      const trustProxy = isLoopback(remoteAddr)
      const fwdProto = trustProxy
        ? String(req.headers['x-forwarded-proto'] || '')
            .split(',')[0]
            .trim()
        : ''
      const proto = fwdProto === 'https' || fwdProto === 'http' ? fwdProto : 'http'
      const fwdHost = trustProxy
        ? String(req.headers['x-forwarded-host'] || '')
            .split(',')[0]
            .trim()
        : ''
      const rawHost =
        (fwdHost && /^[A-Za-z0-9._:-]+$/.test(fwdHost) ? fwdHost : req.headers.host) || '127.0.0.1'

      const parsed = new URL(req.url || '/', 'http://127.0.0.1')
      let relPath = parsed.pathname
      let viaPrefix = false
      if (basePath && (relPath === basePath || relPath.startsWith(basePath + '/'))) {
        relPath = relPath.slice(basePath.length) || '/'
        viaPrefix = true
      } else if (
        basePath &&
        trustProxy &&
        (Boolean(fwdHost) || Boolean(req.headers['tailscale-user-login']) || !isLoopbackHost(rawHost))
      ) {
        viaPrefix = true
      }

      if (relPath === '/healthz') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end(JSON.stringify({ ok: true, basePath: basePath || '/' }))
        return
      }

      const webUrl = new URL(relPath + parsed.search, `${proto}://${rawHost}`)
      const headers = new Headers()
      for (const [k, v] of Object.entries(req.headers)) {
        if (v === undefined) continue
        if (Array.isArray(v)) for (const item of v) headers.append(k, item)
        else headers.set(k, v)
      }

      const hasBody = !['GET', 'HEAD'].includes(req.method || 'GET')
      let bodyBytes
      if (hasBody) {
        const chunks = []
        let total = 0
        for await (const chunk of req) {
          total += chunk.length
          if (total > 32768) {
            res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' })
            res.end(JSON.stringify({ error: '请求体过大' }))
            return
          }
          chunks.push(chunk)
        }
        bodyBytes = Buffer.concat(chunks)
      }

      const webRequest = new Request(webUrl, {
        method: req.method || 'GET',
        headers,
        body: hasBody ? bodyBytes : undefined,
      })

      const clientIP =
        (trustProxy &&
          (String(req.headers['tailscale-user-login'] || '').trim() ||
            String(req.headers['x-forwarded-for'] || '')
              .split(',')[0]
              .trim())) ||
        remoteAddr

      const response = await workerHandle(
        webRequest,
        {
          ...env,
          CHAT_LIMITER: limiter,
          ASSETS: {
            fetch: (assetReq) => {
              const assetUrl = typeof assetReq === 'string' ? new URL(assetReq) : new URL(assetReq.url)
              return serveAsset(assetUrl.pathname, viaPrefix)
            },
          },
        },
        clientIP
      )

      const outHeaders = {}
      response.headers.forEach((value, key) => {
        outHeaders[key] = value
      })
      res.writeHead(response.status, outHeaders)
      if (req.method === 'HEAD' || !response.body) {
        res.end()
        return
      }
      const reader = response.body.getReader()
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        res.write(value)
      }
      res.end()
    } catch {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify({ error: '服务内部异常' }))
      } else {
        res.end()
      }
    }
  })
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
if (isMain) {
  const host = process.env.HOST || '127.0.0.1'
  const port = Number(process.env.PORT || 8787)
  const basePath = normalizeBasePath(process.env.BASE_PATH || '')
  const server = createNodeServer({ basePath })
  server.listen(port, host, () => {
    console.log(`tarkov-guide-e039 listening on http://${host}:${port}${basePath || '/'}`)
  })
}
