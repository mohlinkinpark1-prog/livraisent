'use client'

import { useState } from 'react'
import { updateMyVehicle } from '@/app/actions/account'
import { adminUpdateDriver } from '@/app/actions/admin'
import { SaveForm } from '@/components/account/SaveForm'
import { useT } from '@/components/i18n/LocaleProvider'
import { inputClass } from '@/components/shop/boutique-ui'
import { VEHICLE_LABELS, VEHICLE_TYPES, type VehicleType } from '@/lib/driver/vehicles'

type Props = { vehicle: VehicleType; plate: string | null; accountId?: string }

/** Véhicule et plaque du livreur : les siens, ou ceux du compte `accountId` pour l'admin. */
export function VehicleForm({ vehicle, plate, accountId }: Props) {
  const t = useT()
  const [selected, setSelected] = useState<VehicleType>(vehicle)
  return (
    <SaveForm
      onSave={async (form) => {
        const nextPlate = String(form.get('plate') ?? '')
        if (accountId) return adminUpdateDriver(accountId, selected, nextPlate)
        const changed = selected !== vehicle || (selected !== 'vélo' && nextPlate.trim() !== (plate ?? ''))
        if (changed && selected !== 'vélo' && !window.confirm(t('Vos documents seront revérifiés : vous ne pourrez plus prendre de course en attendant. Continuer ?'))) {
          return { error: 'Véhicule non modifié' }
        }
        return updateMyVehicle(selected, nextPlate)
      }}
    >
      <label className="flex flex-col gap-1 text-sm">
        {t('Véhicule')}
        <select value={selected} onChange={(e) => setSelected(e.target.value as VehicleType)} className={inputClass}>
          {VEHICLE_TYPES.map((v) => (
            <option key={v} value={v}>
              {t(VEHICLE_LABELS[v])}
            </option>
          ))}
        </select>
      </label>
      {selected !== 'vélo' && (
        <label className="flex flex-col gap-1 text-sm">
          {t('Numéro d’immatriculation')}
          <input name="plate" dir="ltr" defaultValue={plate ?? ''} placeholder="12345 116 16" required maxLength={20} className={`${inputClass} rtl:text-right`} />
        </label>
      )}
      {!accountId && <p className="text-xs text-zinc-500">{t('Changer de véhicule motorisé ou de plaque demande une nouvelle vérification de vos documents.')}</p>}
    </SaveForm>
  )
}
