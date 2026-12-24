'use client'

import { useState } from 'react'
import type { AddressValue } from '@/components/map/AddressPicker'
import { EMPTY_PLACE, type Place } from '@/lib/orders/place'

/** Adresse de livraison avec son repère et sa photo, qui suivent l'adresse enregistrée choisie. */
export function useDropoff() {
  const [address, setAddress] = useState<AddressValue | null>(null)
  const [place, setPlace] = useState<Place>(EMPTY_PLACE)
  const [fromSaved, setFromSaved] = useState(false)
  return {
    address,
    place,
    setPlace,
    /** Adresse cherchée ou point touché : le repère d'une adresse enregistrée ne vaut plus. */
    chooseAddress(value: AddressValue) {
      setAddress(value)
      if (fromSaved) setPlace(EMPTY_PLACE)
      setFromSaved(false)
    },
    pickSaved(value: AddressValue, saved: Place) {
      setAddress(value)
      setPlace(saved)
      setFromSaved(true)
    },
  }
}
