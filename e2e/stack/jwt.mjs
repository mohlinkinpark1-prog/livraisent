// Jetons de test signés avec le secret de la base locale (jamais un vrai secret).
import crypto from 'node:crypto'

export const E2E_SECRET = process.env.E2E_JWT_SECRET ?? 'e2e-secret-local-only-not-a-real-key-000000'

const b64u = (b) => Buffer.from(b).toString('base64url')

export function sign(claims) {
  const h = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const p = b64u(JSON.stringify(claims))
  const s = crypto.createHmac('sha256', E2E_SECRET).update(`${h}.${p}`).digest('base64url')
  return `${h}.${p}.${s}`
}

/** Valeur du cookie de session @supabase/ssr pour un compte de test. */
export function sessionCookie(sub) {
  const now = Math.floor(Date.now() / 1000)
  const exp = now + 6 * 3600
  const access_token = sign({ sub, role: 'authenticated', aud: 'authenticated', exp, iat: now - 60, session_id: 'e2e' })
  const user = { id: sub, aud: 'authenticated', role: 'authenticated', email: `${sub}@test.dz`, app_metadata: {}, user_metadata: {} }
  const session = { access_token, token_type: 'bearer', expires_in: 6 * 3600, expires_at: exp, refresh_token: 'e2e', user }
  return 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url')
}
