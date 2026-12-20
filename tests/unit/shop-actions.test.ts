import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

const SHOP_ID = '00000000-0000-4000-8000-0000000009a1'
const PRODUCT_ID = '00000000-0000-4000-8000-0000000009c1'

type Call = { table: string; op: string; payload?: unknown; filters: Array<[string, unknown]> }
let calls: Call[]
let claims: { sub: string } | null
let ownShop: { id: string } | null
/** Lignes renvoyées par update/delete (RLS : [] si le produit n'est pas à nous). */
let mutatedRows: unknown[]
let insertError: { message: string } | null
const rpc = vi.fn()
const upload = vi.fn()
const remove = vi.fn()

function query(table: string) {
  const call: Call = { table, op: 'select', filters: [] }
  calls.push(call)
  const result = () => {
    if (table === 'shops' && call.op === 'select') return { data: ownShop, error: null }
    if (call.op === 'insert') return { data: insertError ? null : { id: 'new' }, error: insertError }
    if (call.op === 'select' && table === 'products') return { data: { image_url: null }, error: null }
    return { data: mutatedRows, error: null }
  }
  const builder = {
    select: () => builder,
    insert: (payload: unknown) => ((call.op = 'insert'), (call.payload = payload), builder),
    update: (payload: unknown) => ((call.op = 'update'), (call.payload = payload), builder),
    delete: () => ((call.op = 'delete'), builder),
    eq: (col: string, val: unknown) => (call.filters.push([col, val]), builder),
    maybeSingle: async () => result(),
    single: async () => result(),
    then: (resolve: (v: unknown) => unknown) => Promise.resolve(result()).then(resolve),
  }
  return builder
}

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabase: async () => ({
    auth: { getClaims: async () => ({ data: claims ? { claims } : null }) },
    from: query,
    rpc,
    storage: {
      from: () => ({
        upload,
        remove,
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://x.supabase.co/storage/v1/object/public/products/${path}` } }),
      }),
    },
  }),
}))

const { createProduct, updateProduct, deleteProduct, registerShop, setShopOpen } = await import('@/app/actions/shop')

beforeEach(() => {
  calls = []
  claims = { sub: 'u1' }
  ownShop = { id: SHOP_ID }
  mutatedRows = [{ id: PRODUCT_ID, image_url: null }]
  insertError = null
  rpc.mockReset().mockResolvedValue({ data: { id: SHOP_ID }, error: null })
  upload.mockReset().mockResolvedValue({ data: {}, error: null })
  remove.mockReset().mockResolvedValue({ data: [], error: null })
})

const inserts = () => calls.filter((c) => c.op === 'insert')

describe('createProduct', () => {
  it('refuse un prix nul ou négatif et un nom vide, sans toucher la base', async () => {
    await expect(createProduct({ name: 'Pain', priceDzd: 0 })).resolves.toEqual({ error: 'Le prix doit être supérieur à 0 DA' })
    await expect(createProduct({ name: 'Pain', priceDzd: -50 })).resolves.toEqual({ error: 'Le prix doit être supérieur à 0 DA' })
    await expect(createProduct({ name: 'Pain', priceDzd: 12.5 })).resolves.toEqual({ error: 'Le prix doit être en dinars entiers' })
    await expect(createProduct({ name: '   ', priceDzd: 100 })).resolves.toEqual({ error: 'Le nom est obligatoire' })
    expect(calls).toHaveLength(0)
  })

  it('insère le produit dans la boutique de l’utilisateur connecté', async () => {
    await expect(createProduct({ name: ' Pain ', description: '', priceDzd: 150 })).resolves.toEqual({})
    expect(calls[0]).toMatchObject({ table: 'shops', filters: [['owner_id', 'u1']] })
    expect(inserts()).toHaveLength(1)
    expect(inserts()[0].payload).toEqual({ shop_id: SHOP_ID, name: 'Pain', description: null, price_dzd: 150, image_url: null })
  })

  it('refuse un compte sans boutique', async () => {
    ownShop = null
    await expect(createProduct({ name: 'Pain', priceDzd: 150 })).resolves.toEqual({ error: 'Boutique introuvable' })
    expect(inserts()).toHaveLength(0)
  })

  it('dépose la photo dans le dossier de la boutique et enregistre son URL', async () => {
    const image = new File(['x'], 'pain.png', { type: 'image/png' })
    await expect(createProduct({ name: 'Pain', priceDzd: 150, image })).resolves.toEqual({})
    const path = upload.mock.calls[0][0] as string
    expect(path).toMatch(new RegExp(`^${SHOP_ID}/[0-9a-f-]{36}\\.png$`))
    expect((inserts()[0].payload as { image_url: string }).image_url).toContain(path)
  })

  it('refuse une photo qui n’est pas une image ou trop lourde', async () => {
    const pdf = new File(['x'], 'a.pdf', { type: 'application/pdf' })
    await expect(createProduct({ name: 'Pain', priceDzd: 150, image: pdf })).resolves.toEqual({
      error: 'Photo refusée : formats acceptés JPEG, PNG ou WebP',
    })
    const big = new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'a.jpg', { type: 'image/jpeg' })
    await expect(createProduct({ name: 'Pain', priceDzd: 150, image: big })).resolves.toEqual({ error: 'Photo trop lourde (2 Mo maximum)' })
    expect(upload).not.toHaveBeenCalled()
  })

  it('retire la photo déposée si l’insertion échoue', async () => {
    insertError = { message: 'boom' }
    const image = new File(['x'], 'pain.jpg', { type: 'image/jpeg' })
    await expect(createProduct({ name: 'Pain', priceDzd: 150, image })).resolves.toEqual({ error: 'Le produit n’a pas pu être ajouté, réessayez' })
    expect(remove).toHaveBeenCalledWith([upload.mock.calls[0][0]])
  })
})

describe('updateProduct', () => {
  it('renvoie une erreur pour le produit d’une autre boutique (RLS : 0 ligne)', async () => {
    mutatedRows = []
    await expect(updateProduct(PRODUCT_ID, { priceDzd: 200 })).resolves.toEqual({ error: 'Produit introuvable' })
  })

  it('met à jour seulement les champs fournis, limité à sa boutique', async () => {
    await expect(updateProduct(PRODUCT_ID, { isAvailable: false })).resolves.toEqual({})
    const update = calls.find((c) => c.op === 'update')!
    expect(update.payload).toEqual({ is_available: false })
    expect(update.filters).toEqual([
      ['id', PRODUCT_ID],
      ['shop_id', SHOP_ID],
    ])
  })

  it('valide l’identifiant et le prix', async () => {
    await expect(updateProduct('abc', { priceDzd: 200 })).resolves.toEqual({ error: 'Produit introuvable' })
    await expect(updateProduct(PRODUCT_ID, { priceDzd: 0 })).resolves.toEqual({ error: 'Le prix doit être supérieur à 0 DA' })
    expect(calls).toHaveLength(0)
  })
})

describe('deleteProduct', () => {
  it('supprime le produit et sa photo', async () => {
    mutatedRows = [{ image_url: `https://x.supabase.co/storage/v1/object/public/products/${SHOP_ID}/a.jpg` }]
    await expect(deleteProduct(PRODUCT_ID)).resolves.toEqual({})
    expect(remove).toHaveBeenCalledWith([`${SHOP_ID}/a.jpg`])
  })

  it('renvoie une erreur si le produit n’est pas à la boutique', async () => {
    mutatedRows = []
    await expect(deleteProduct(PRODUCT_ID)).resolves.toEqual({ error: 'Produit introuvable' })
    expect(remove).not.toHaveBeenCalled()
  })
})

describe('registerShop et ouverture', () => {
  const valid = { name: 'Épicerie Karim', address: '12 rue Didouche Mourad, Alger', lat: 36.7538, lng: 3.0588, phone: '0555123456' }

  it('appelle register_shop avec les champs validés', async () => {
    await expect(registerShop(valid)).resolves.toEqual({})
    expect(rpc).toHaveBeenCalledWith('register_shop', {
      p_name: valid.name,
      p_address: valid.address,
      p_lat: valid.lat,
      p_lng: valid.lng,
      p_phone: valid.phone,
    })
  })

  it('refuse un téléphone invalide avant la base et relaie les messages français', async () => {
    await expect(registerShop({ ...valid, phone: '0123' })).resolves.toEqual({ error: 'Numéro de téléphone invalide (ex. 0555123456)' })
    expect(rpc).not.toHaveBeenCalled()
    rpc.mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'Vous avez déjà une boutique ou un autre rôle' } })
    await expect(registerShop(valid)).resolves.toEqual({ error: 'Vous avez déjà une boutique ou un autre rôle' })
  })

  it('setShopOpen met à jour is_open de sa propre boutique', async () => {
    await expect(setShopOpen(true)).resolves.toEqual({})
    const update = calls.find((c) => c.op === 'update')!
    expect(update).toMatchObject({ table: 'shops', payload: { is_open: true }, filters: [['id', SHOP_ID]] })
  })
})
