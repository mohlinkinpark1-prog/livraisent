import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { BoutiqueNav } from '@/components/shop/BoutiqueNav'
import { ProductAdminRow } from '@/components/shop/ProductAdminRow'
import { ProductForm } from '@/components/shop/ProductForm'
import { requireRole } from '@/lib/auth/require-role'
import { getMyProducts, getMyShop } from '@/lib/queries/boutique'
import { createServerSupabase } from '@/lib/supabase/server'

async function ProductsContent() {
  const profile = await requireRole('boutique', '/boutique/products')
  const supabase = await createServerSupabase()
  const shop = await getMyShop(supabase, profile.id)
  if (!shop) notFound()
  const products = await getMyProducts(supabase, shop.id)

  return (
    <>
      <header className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold">Mes produits</h1>
        <BoutiqueNav current="/boutique/products" />
      </header>
      <section aria-labelledby="ajout" className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
        <h2 id="ajout" className="font-medium">
          Ajouter un produit
        </h2>
        <ProductForm />
      </section>
      <section aria-labelledby="liste" className="flex flex-col gap-2">
        <h2 id="liste" className="font-medium">
          {products.length} produit{products.length > 1 ? 's' : ''}
        </h2>
        {products.length === 0 ? (
          <p className="text-sm text-zinc-500">Aucun produit pour l’instant.</p>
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

export default function BoutiqueProductsPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <Link href="/" className="text-sm text-emerald-700 underline dark:text-emerald-400">
        ← Accueil
      </Link>
      <Suspense fallback={<p className="text-zinc-500">Chargement des produits…</p>}>
        <ProductsContent />
      </Suspense>
    </main>
  )
}
