import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { isProtectedPath, proxy } from '@/proxy'

describe('isProtectedPath', () => {
  it('protège les espaces boutique, livreur, admin, la commande et le suivi', () => {
    expect(isProtectedPath('/boutique')).toBe(true)
    expect(isProtectedPath('/boutique/orders')).toBe(true)
    expect(isProtectedPath('/livreur/course/1')).toBe(true)
    expect(isProtectedPath('/admin')).toBe(true)
    expect(isProtectedPath('/checkout')).toBe(true)
    expect(isProtectedPath('/orders/42')).toBe(true)
  })
  it('laisse public le reste', () => {
    expect(isProtectedPath('/')).toBe(false)
    expect(isProtectedPath('/shops/1')).toBe(false)
    expect(isProtectedPath('/login')).toBe(false)
    expect(isProtectedPath('/boutiques')).toBe(false)
  })
})

describe('proxy', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://exemple.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test')
  })

  it('redirige vers /login?next=/boutique sans session', async () => {
    const res = await proxy(new NextRequest('http://localhost:3000/boutique'))
    expect(res.status).toBe(307)
    const location = new URL(res.headers.get('location')!)
    expect(location.pathname).toBe('/login')
    expect(location.searchParams.get('next')).toBe('/boutique')
  })

  it('garde le chemin complet dans next', async () => {
    const res = await proxy(new NextRequest('http://localhost:3000/livreur/course/42?x=1'))
    const location = new URL(res.headers.get('location')!)
    expect(location.searchParams.get('next')).toBe('/livreur/course/42?x=1')
  })

  it('laisse passer une page publique sans session', async () => {
    const res = await proxy(new NextRequest('http://localhost:3000/'))
    expect(res.headers.get('location')).toBeNull()
    expect(res.status).toBe(200)
  })
})
