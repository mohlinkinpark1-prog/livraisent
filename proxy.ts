import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { homeFor } from '@/lib/auth/roles'
import { supabaseEnv } from '@/lib/supabase/env'
import type { Role } from '@/lib/types'

/** Redirection qui garde les cookies de session rafraîchis par Supabase. */
function redirectWithCookies(url: URL, from: NextResponse): NextResponse {
  const res = NextResponse.redirect(url)
  for (const cookie of from.cookies.getAll()) res.cookies.set(cookie)
  return res
}

const PROTECTED_PREFIXES = ['/boutique', '/livreur', '/admin', '/checkout', '/orders', '/envoyer', '/classement', '/compte']

/** Pages réservées à un compte connecté (le rôle est vérifié par requireRole). */
export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))
}

/**
 * Rafraîchit la session Supabase à chaque requête et renvoie vers /login
 * les visiteurs non connectés qui demandent un espace protégé.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })
  const { url, key } = supabaseEnv()

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value)
        response = NextResponse.next({ request })
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options)
        }
        for (const [h, v] of Object.entries(headers ?? {})) response.headers.set(h, v)
      },
    },
  })

  // getClaims vérifie le jeton (et le rafraîchit si besoin) ; ne rien intercaler avant.
  const { data } = await supabase.auth.getClaims()
  const { pathname, search } = request.nextUrl

  if (!data?.claims && isProtectedPath(pathname)) {
    const login = request.nextUrl.clone()
    login.pathname = '/login'
    login.search = ''
    login.searchParams.set('next', `${pathname}${search}`)
    return NextResponse.redirect(login)
  }

  // L'accueil public est celui des clients : les autres rôles vont dans leur espace.
  if (data?.claims && pathname === '/') {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', data.claims.sub)
      .maybeSingle<{ role: Role }>()
    const home = profile ? homeFor(profile.role) : '/'
    if (home !== '/') {
      const target = request.nextUrl.clone()
      target.pathname = home
      target.search = ''
      return redirectWithCookies(target, response)
    }
  }

  return response
}

export const config = {
  matcher: [
    // Tout sauf les fichiers statiques, les images optimisées et les icônes
    '/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|icons/|maplibre/|decouvrir(?:/|$)|api/whatsapp|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
