import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { BoutiqueNav } from '@/components/shop/BoutiqueNav'
import { OpenToggle } from '@/components/shop/OpenToggle'
import { ShopDetailsForm } from '@/components/shop/ShopDetailsForm'
import { requireRole } from '@/lib/auth/require-role'
import { getMyShop } from '@/lib/queries/boutique'
import { createServerSupabase } from '@/lib/supabase/server'

async function SettingsContent() {
  const profile = await requireRole('boutique', '/boutique/settings')
  const supabase = await createServerSupabase()
  const shop = await getMyShop(supabase, profile.id)
  if (!shop) notFound()

  return (
    <>
      <header className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold">Réglages de la boutique</h1>
        <BoutiqueNav current="/boutique/settings" />
      </header>
      {shop.is_active && <OpenToggle isOpen={shop.is_open} />}
      <ShopDetailsForm shop={shop} />
    </>
  )
}

export default function BoutiqueSettingsPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <Link href="/" className="text-sm text-emerald-700 underline dark:text-emerald-400">
        ← Accueil
      </Link>
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <SettingsContent />
      </Suspense>
    </main>
  )
}
