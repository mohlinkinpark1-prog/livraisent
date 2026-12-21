'use client'

import { Printer } from 'lucide-react'
import { printPage } from '@/lib/native/print'
import { useT } from '@/components/i18n/LocaleProvider'

export function PrintButton() {
  const t = useT()
  return (
    <button type="button" onClick={printPage} className="btn-primary min-h-12 gap-2 print:hidden">
      <Printer aria-hidden className="h-5 w-5" />
      {t('Imprimer')}
    </button>
  )
}
