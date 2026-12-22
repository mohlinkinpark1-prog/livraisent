import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ProductAdminRow } from '@/components/shop/ProductAdminRow'
import { ProductForm } from '@/components/shop/ProductForm'
import { ProductImport } from '@/components/shop/ProductImport'
import { requireRole } from '@/lib/auth/require-role'
import { getMyProducts, getMyShop } from '@/lib/queries/boutique'
import { createServerSupabase } from '@/lib/supabase/server'
import { getT } from '@/lib/i18n/server'

async function ProductsContent() {
  const t = await getT()
  const profile = await requireRole('boutique', '/boutique/products')
  const supabase = await createServerSupabase()
  const shop = await getMyShop(supabase, profile.id)
  if (!shop) notFound()
  const products = await getMyProducts(supabase, shop.id)

  return (
    <>
      <header className="flex flex-col gap-3">
        <h1 className="text-3xl font-bold">{t('Mes produits')}</h1>
      </header>
      <section aria-labelledby="ajout" className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
        <h2 id="ajout" className="font-medium">
          {t('Ajouter un produit')}
        </h2>
        <ProductForm />
      </section>
      <ProductImport
        shopName={shop.name}
        products={products.map((p) => ({
          name: p.name,
          description: p.description,
          price_dzd: p.price_dzd,
          is_available: p.is_available,
          image_url: p.image_url,
        }))}
      />
      <section aria-labelledby="liste" className="flex flex-col gap-2">
        <h2 id="liste" className="font-medium">
          {products.length > 1 ? t('{n} produits', { n: products.length }) : t('{n} produit', { n: products.length })}
        </h2>
        {products.length === 0 ? (
          <p className="text-sm text-zinc-500">{t('Aucun produit pour l’instant.')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {products.map((p) => (
              <ProductAdminRow key={p.id} product={p} />
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

export default async function BoutiqueProductsPage() {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement des produits…')}</p>}>
        <ProductsContent />
      </Suspense>
    </main>
  )
}
