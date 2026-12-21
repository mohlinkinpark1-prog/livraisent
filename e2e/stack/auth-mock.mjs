// Faux Supabase pour les tests de parcours : /auth/v1 répond à partir du jeton,
// /rest/v1 est relayé à PostgREST (port 3001) qui applique la vraie RLS.
import http from 'node:http'

const REST_PORT = Number(process.env.E2E_REST_PORT ?? 3001)
const PORT = Number(process.env.E2E_SUPABASE_PORT ?? 54321)

const claimsOf = (auth) => {
  const t = (auth ?? '').replace(/^Bearer /, '')
  if (t.split('.').length !== 3) return null
  try {
    return JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString())
  } catch {
    return null
  }
}

http
  .createServer((req, res) => {
    const url = new URL(req.url, 'http://x')
    const cors = {
      'access-control-allow-origin': req.headers.origin ?? '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': '*',
      'access-control-expose-headers': '*',
      'access-control-allow-credentials': 'true',
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors)
      return res.end()
    }
    const json = (code, body) => {
      res.writeHead(code, { ...cors, 'content-type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    if (url.pathname === '/health') return json(200, { ok: true })
    if (url.pathname.startsWith('/auth/v1/')) {
      const c = claimsOf(req.headers.authorization)
      if (url.pathname === '/auth/v1/user') {
        if (!c?.sub) return json(401, { msg: 'invalid token' })
        return json(200, { id: c.sub, aud: 'authenticated', role: 'authenticated', email: `${c.sub}@test.dz`, app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' })
      }
      if (url.pathname.includes('jwks')) return json(200, { keys: [] })
      if (url.pathname === '/auth/v1/logout') {
        res.writeHead(204, cors)
        return res.end()
      }
      return json(400, { error: 'unsupported', error_description: 'non simulé dans les tests' })
    }
    if (url.pathname.startsWith('/rest/v1/')) {
      const headers = { ...req.headers, host: `localhost:${REST_PORT}` }
      if (!claimsOf(headers.authorization)) delete headers.authorization // clé publique => rôle anon
      delete headers.apikey
      const p = http.request(
        { host: 'localhost', port: REST_PORT, path: req.url.replace('/rest/v1', ''), method: req.method, headers },
        (r) => {
          res.writeHead(r.statusCode, { ...r.headers, ...cors })
          r.pipe(res)
        },
      )
      p.on('error', (e) => json(502, { message: e.message }))
      req.pipe(p)
      return
    }
    json(404, { message: 'non simulé dans les tests' })
  })
  .listen(PORT, () => console.log(`faux Supabase sur ${PORT}`))
