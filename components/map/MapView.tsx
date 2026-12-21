'use client'

import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useRef, useState } from 'react'
import type { Map as MlMap, Marker as MlMarker } from 'maplibre-gl'
import { getMapProvider } from '@/lib/geo/provider'
import type { LatLng } from '@/lib/types'
import { useT } from '@/components/i18n/LocaleProvider'

type MarkerInput = LatLng & { label: string; color?: string }

type Props = {
  center: LatLng
  markers: MarkerInput[]
  route?: GeoJSON.FeatureCollection | GeoJSON.LineString | null
  onMapClick?: (p: LatLng) => void
  zoom?: number
  className?: string
}

const ROUTE_SOURCE = 'livraisent-route'

/** Carte MapLibre (fournisseur choisi par lib/geo/provider). Composant client uniquement. */
export function MapView({ center, markers, route = null, onMapClick, zoom = 13, className }: Props) {
  const t = useT()
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MlMap | null>(null)
  const libRef = useRef<typeof import('maplibre-gl') | null>(null)
  const markerRefs = useRef<MlMarker[]>([])
  const clickRef = useRef(onMapClick)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    clickRef.current = onMapClick
  }, [onMapClick])

  // Création unique de la carte
  useEffect(() => {
    let cancelled = false
    let map: MlMap | null = null
    ;(async () => {
      let styleUrl: string
      try {
        styleUrl = getMapProvider().styleUrl
      } catch (e) {
        // détail technique pour le développeur, message simple pour la personne
        console.error('Carte :', e)
        setError('config')
        return
      }
      const lib = await import('maplibre-gl')
      if (cancelled || !container.current) return
      // MapLibre 6 cherche son worker à côté de son propre fichier, que Turbopack
      // ne sert pas : sans ça le fond s'affiche mais aucune tuile. Le fichier est
      // copié dans public/maplibre par scripts/copy-public-assets.mjs.
      lib.setWorkerUrl(`/maplibre/maplibre-gl-worker.mjs?v=${lib.getVersion()}`)
      libRef.current = lib
      try {
        map = new lib.Map({
          container: container.current,
          style: styleUrl,
          center: [center.lng, center.lat],
          zoom,
          attributionControl: { compact: true },
        })
      } catch (e) {
        console.error('Carte :', e) // souvent WebGL désactivé ou trop ancien
        setError('webgl')
        return
      }
      map.addControl(new lib.NavigationControl({ showCompass: false }), 'top-right')
      map.on('click', (e) => clickRef.current?.({ lat: e.lngLat.lat, lng: e.lngLat.lng }))
      mapRef.current = map
      setReady(true)
    })()
    return () => {
      cancelled = true
      map?.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- la carte n'est créée qu'une fois ; centre et marqueurs suivent via les effets ci-dessous
  }, [])

  // Recentrage
  useEffect(() => {
    if (ready) mapRef.current?.easeTo({ center: [center.lng, center.lat] })
  }, [ready, center.lat, center.lng])

  // Marqueurs
  useEffect(() => {
    const map = mapRef.current
    const lib = libRef.current
    if (!ready || !map || !lib) return
    markerRefs.current.forEach((m) => m.remove())
    markerRefs.current = markers.map((m) =>
      new lib.Marker({ color: m.color ?? '#059669' })
        .setLngLat([m.lng, m.lat])
        .setPopup(new lib.Popup({ offset: 24 }).setText(m.label))
        .addTo(map),
    )
  }, [ready, markers])

  // Itinéraire (ligne)
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    const draw = () => {
      const existing = map.getSource(ROUTE_SOURCE) as { setData?: (d: unknown) => void } | undefined
      const data = route ?? { type: 'FeatureCollection', features: [] }
      if (existing?.setData) {
        existing.setData(data)
        return
      }
      map.addSource(ROUTE_SOURCE, { type: 'geojson', data: data as GeoJSON.GeoJSON })
      map.addLayer({
        id: ROUTE_SOURCE,
        type: 'line',
        source: ROUTE_SOURCE,
        paint: { 'line-color': '#059669', 'line-width': 5, 'line-opacity': 0.8 },
      })
    }
    if (map.isStyleLoaded()) draw()
    else if (route) map.on('load', draw)
  }, [ready, route])

  if (error) {
    return (
      <div className={`flex items-center justify-center rounded-xl bg-zinc-100 p-4 text-sm text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400 ${className ?? 'h-64'}`}>
        <p className="text-center">
          {t('La carte ne peut pas s’afficher sur cet appareil pour le moment.')}{' '}
          {error === 'webgl' ? t('Essayez de mettre à jour votre navigateur.') : t('Les adresses et les boutons restent utilisables.')}
        </p>
      </div>
    )
  }
  return <div ref={container} className={`overflow-hidden rounded-xl ${className ?? 'h-64'}`} />
}
