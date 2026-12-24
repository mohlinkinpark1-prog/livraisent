'use client'

import { Download } from 'lucide-react'
import { useState } from 'react'
import { useT } from '@/components/i18n/LocaleProvider'
import { useNativeApp } from '@/lib/native/app'

/** Télécharge le tableau du relevé en Excel. Absent de l'app Android, qui n'a pas de téléchargement : on y imprime en PDF. */
export function StatementDownload({ rows, fileName }: { rows: Array<Array<string | number>>; fileName: string }) {
  const t = useT()
  const native = useNativeApp()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  if (native) return null

  async function download() {
    setBusy(true)
    setFailed(false)
    try {
      const XLSX = await import('@e965/xlsx')
      const sheet = XLSX.utils.aoa_to_sheet(rows)
      sheet['!cols'] = [18, 12, 50, 14, 16].map((wch) => ({ wch }))
      const book = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(book, sheet, 'Wassalli')
      XLSX.writeFile(book, fileName)
    } catch {
      setFailed(true) // réseau coupé pendant le chargement
    }
    setBusy(false)
  }

  return (
    <>
      <button type="button" onClick={download} disabled={busy} className="btn-primary min-h-12">
        <Download aria-hidden className="h-5 w-5" />
        {t('Télécharger (Excel)')}
      </button>
      {failed && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {t('Action impossible pour le moment, réessayez')}
        </p>
      )}
    </>
  )
}
