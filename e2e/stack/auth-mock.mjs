// Faux Supabase pour les tests de parcours : /auth/v1 répond à partir du jeton,
// /rest/v1 est relayé à PostgREST (port 3001) qui applique la vraie RLS.
// /storage/v1 garde les fichiers en mémoire, avec les vraies règles d'accès de storage.objects.
import { execFile } from 'node:child_process'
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

/** Exécute une requête sur storage.objects au nom de la personne connectée. Renvoie le nom du fichier si la RLS l'autorise. */
const asUser = (sub, sql, bucket, name) =>
  new Promise((resolve) => {
    const args = ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-v', `claims=${JSON.stringify({ sub, role: 'authenticated' })}`, '-v', `bucket=${bucket}`, '-v', `name=${name}`, '-d', process.env.E2E_DB ?? 'wassalli_e2e']
    const p = execFile('psql', args, (error, stdout) => resolve(!error && stdout.includes(name)))
    p.stdin.end(`select set_config('request.jwt.claims', :'claims', false) \\g /dev/null\nset role authenticated;\n${sql}`)
  })
const WRITE = `with old as (update storage.objects set created_at = now() where bucket_id = :'bucket' and name = :'name' returning name),
  new as (insert into storage.objects (bucket_id, name, owner) select :'bucket', :'name', auth.uid() where not exists (select 1 from old) returning name)
  select name from old union all select name from new;`
const READ = `select name from storage.objects where bucket_id = :'bucket' and name = :'name';`
const files = new Map()

async function storage(req, res, url, json, cors) {
  const path = decodeURIComponent(url.pathname.replace('/storage/v1/object/', ''))
  const [, bucket, name] = path.replace(/^sign\//, '').match(/^([^/]+)\/(.+)$/) ?? []
  if (req.method === 'GET' && path.startsWith('sign/')) {
    const file = files.get(`${bucket}/${name}`)
    if (!file || !url.searchParams.has('token')) return json(404, { message: 'introuvable' })
    res.writeHead(200, { ...cors, 'content-type': 'image/jpeg' })
    return res.end(file)
  }
  const sub = claimsOf(req.headers.authorization)?.sub
  if (!sub || !name) return json(403, { message: 'refusé' })
  const chunks = []
  for await (const c of req) chunks.push(c)
  if (path.startsWith('sign/')) {
    if (!(await asUser(sub, READ, bucket, name))) return json(404, { message: 'introuvable' })
    return json(200, { signedURL: `/object/sign/${bucket}/${name}?token=test` })
  }
  const form = await new Response(Buffer.concat(chunks), { headers: { 'content-type': req.headers['content-type'] } }).formData()
  const file = [...form.values()].find((v) => typeof v !== 'string')
  if (!file || !(await asUser(sub, WRITE, bucket, name))) return json(403, { message: 'refusé' })
  files.set(`${bucket}/${name}`, Buffer.from(await file.arrayBuffer()))
  return json(200, { Id: '1', Key: `${bucket}/${name}` })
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
    if (url.pathname.startsWith('/storage/v1/object/')) return void storage(req, res, url, json, cors).catch((e) => json(500, { message: e.message }))
    json(404, { message: 'non simulé dans les tests' })
  })
  .listen(PORT, () => console.log(`faux Supabase sur ${PORT}`))
