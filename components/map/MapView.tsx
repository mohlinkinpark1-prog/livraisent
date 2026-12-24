'use client'

import 'maplibre-gl/dist/maplibre-gl.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import { LocateFixed } from 'lucide-react'
import type { Map as MlMap, Marker as MlMarker } from 'maplibre-gl'
import { distanceKm } from '@/lib/geo/distance'
import { createMarkerElement, markerShape, updateMarkerElement, type MapMarker } from '@/lib/geo/map-markers'
import { bearing } from '@/lib/geo/movement'
import { getMapProvider } from '@/lib/geo/provider'
import type { DemandZone } from '@/lib/queries/courses'
import type { LatLng } from '@/lib/types'
import { useT } from '@/components/i18n/LocaleProvider'

type Props = {
  center: LatLng
  markers: MapMarker[]
  route?: GeoJSON.LineString | null
  /** Trait pointillé à vol d'oiseau. */
  guide?: LatLng[] | null
  zones?: DemandZone[]
  /**
   * Points à garder tous visibles. La vue suit tant que la personne n'a pas bougé
   * la carte ; ensuite un bouton la ramène.
   */
  fit?: LatLng[]
  onMapClick?: (p: LatLng) => void
  zoom?: number
  className?: string
}

const ROUTE_SOURCE = 'livraisent-route'
const GUIDE_SOURCE = 'livraisent-guide'
const ZONES_SOURCE = 'livraisent-zones'
const ACCENT = '#c94218'
const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }
/** Une position arrive toutes les 5 s : le glissement comble presque l'attente. */
const GLIDE_MS = 4_000
/** Plus loin, c'est une correction du GPS, pas un déplacement. */
const GLIDE_MAX_KM = 0.5
/** En dessous, le GPS tremble à l'arrêt : le cap ne veut rien dire. */
const HEADING_MIN_KM = 0.008

type Placed = { marker: MlMarker; element: HTMLElement | null; shape: string; at: LatLng; frame: number }

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Fait glisser un repère vers sa nouvelle position et tourne sa flèche. */
function move(placed: Placed, to: LatLng) {
  const target = placed.at
  if (target.lat === to.lat && target.lng === to.lng) return
  const km = distanceKm(target, to)
  placed.at = to
  cancelAnimationFrame(placed.frame)
  const arrow = placed.element?.querySelector<HTMLElement>('.map-marker-heading')
  if (arrow && km >= HEADING_MIN_KM) {
    arrow.hidden = false
    arrow.style.transform = `rotate(${bearing(target, to)}deg)`
  }
  if (!arrow || km > GLIDE_MAX_KM || reducedMotion()) {
    placed.marker.setLngLat([to.lng, to.lat])
    return
  }
  const from = placed.marker.getLngLat()
  const start = performance.now()
  const step = (now: number) => {
    const f = Math.min(1, Math.max(0, (now - start) / GLIDE_MS))
    placed.marker.setLngLat([from.lng + (to.lng - from.lng) * f, from.lat + (to.lat - from.lat) * f])
    if (f < 1) placed.frame = requestAnimationFrame(step)
  }
  placed.frame = requestAnimationFrame(step)
}

/** Carte MapLibre (fournisseur choisi par lib/geo/provider). Composant client uniquement. */
export function MapView({ center, markers, route = null, guide = null, zones, fit, onMapClick, zoom = 13, className }: Props) {
  const t = useT()
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MlMap | null>(null)
  const libRef = useRef<typeof import('maplibre-gl') | null>(null)
  const placedRef = useRef(new Map<string, Placed>())
  const clickRef = useRef(onMapClick)
  const [ready, setReady] = useState(false)
  /** Style chargé : on peut ajouter des tracés. */
  const [styled, setStyled] = useState(false)
  /** La personne a bougé la carte : on ne la recentre plus sans elle. */
  const [moved, setMoved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    clickRef.current = onMapClick
  }, [onMapClick])

  // Création unique de la carte
  useEffect(() => {
    const placed = placedRef.current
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
          // Plan toujours au nord et à plat : la flèche du livreur reste juste
          dragRotate: false,
          touchPitch: false,
        })
      } catch (e) {
        console.error('Carte :', e) // souvent WebGL désactivé ou trop ancien
        setError('webgl')
        return
      }
      map.addControl(new lib.NavigationControl({ showCompass: false }), 'top-right')
      map.on('click', (e) => clickRef.current?.({ lat: e.lngLat.lat, lng: e.lngLat.lng }))
      map.touchZoomRotate?.disableRotation()
      map.on('load', () => setStyled(true))
      // originalEvent : un geste, pas un recentrage fait par l'app
      map.on('movestart', (e) => {
        if ((e as { originalEvent?: Event }).originalEvent) setMoved(true)
      })
      mapRef.current = map
      setReady(true)
    })()
    return () => {
      cancelled = true
      placed.forEach((p) => cancelAnimationFrame(p.frame))
      placed.clear()
      map?.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- la carte n'est créée qu'une fois ; centre et marqueurs suivent via les effets ci-dessous
  }, [])

  // Recentrage
  const hasFit = Boolean(fit?.length)
  useEffect(() => {
    if (ready && !hasFit) mapRef.current?.easeTo({ center: [center.lng, center.lat] })
  }, [ready, hasFit, center.lat, center.lng])

  // Cadrage : au premier affichage et quand un point sort de la vue
  const fitKey = fit?.map((p) => `${p.lat},${p.lng}`).join(';') ?? ''
  const fitCount = useRef(0)
  const frameAll = useCallback((points: LatLng[], animate: boolean) => {
    const lngs = points.map((p) => p.lng)
    const lats = points.map((p) => p.lat)
    mapRef.current?.fitBounds(
      [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
      // La place d'une icône et de son nom, sans passer sous les boutons de zoom
      { padding: { top: 84, bottom: 56, left: 76, right: 76 }, maxZoom: 16, duration: animate && !reducedMotion() ? 600 : 0 },
    )
  }, [])
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || !fit?.length || moved) return
    const visible = map.getBounds()
    if (fitCount.current === fit.length && fit.every((p) => visible.contains([p.lng, p.lat]))) return
    frameAll(fit, fitCount.current > 0)
    fitCount.current = fit.length
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fitKey résume fit
  }, [ready, fitKey, moved, frameAll])

  // Repères : déplacés s'ils existent déjà, sinon créés
  useEffect(() => {
    const map = mapRef.current
    const lib = libRef.current
    if (!ready || !map || !lib) return
    const placed = placedRef.current
    const seen = new Set<string>()
    markers.forEach((m, i) => {
      const id = m.id ?? String(i)
      seen.add(id)
      const shape = markerShape(m)
      const existing = placed.get(id)
      if (existing?.shape === shape) {
        if (existing.element) updateMarkerElement(existing.element, m)
        move(existing, m)
        return
      }
      if (existing) {
        cancelAnimationFrame(existing.frame)
        existing.marker.remove()
      }
      const element = m.icon || m.price !== undefined ? createMarkerElement(m) : null
      const pin = m.icon === 'shop' || m.icon === 'home' || m.price !== undefined
      const marker = new lib.Marker(element ? { element, anchor: pin ? 'bottom' : 'center' } : { color: m.color ?? '#059669' }).setLngLat([m.lng, m.lat])
      if (m.price === undefined) marker.setPopup(new lib.Popup({ offset: pin ? 56 : 28 }).setText(m.label))
      marker.addTo(map)
      placed.set(id, { marker, element, shape, at: { lat: m.lat, lng: m.lng }, frame: 0 })
    })
    for (const [id, p] of placed) {
      if (seen.has(id)) continue
      cancelAnimationFrame(p.frame)
      p.marker.remove()
      placed.delete(id)
    }
  }, [ready, markers])

  // Zones demandées, trait pointillé et itinéraire, dans cet ordre sous les repères
  useEffect(() => {
    const map = mapRef.current
    if (!styled || !map) return
    const put = (id: string, data: GeoJSON.GeoJSON, add: () => void) => {
      const source = map.getSource(id) as { setData?: (d: GeoJSON.GeoJSON) => void } | undefined
      if (source?.setData) return source.setData(data)
      map.addSource(id, { type: 'geojson', data })
      add()
    }
    const top = Math.max(1, ...(zones ?? []).map((z) => z.orders))
    put(
      ZONES_SOURCE,
      {
        type: 'FeatureCollection',
        features: (zones ?? []).map((z) => ({
          type: 'Feature',
          properties: { weight: z.orders / top },
          geometry: { type: 'Point', coordinates: [z.lng, z.lat] },
        })),
      },
      () =>
        map.addLayer({
          id: ZONES_SOURCE,
          type: 'circle',
          source: ZONES_SOURCE,
          paint: {
            'circle-color': ACCENT,
            // Environ 700 m sur le terrain, à tous les zooms
            'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 10, 11, 20, 11264],
            'circle-opacity': ['interpolate', ['linear'], ['get', 'weight'], 0, 0.1, 1, 0.3],
            'circle-blur': 0.4,
          },
        }),
    )
    put(GUIDE_SOURCE, guide && guide.length > 1 ? { type: 'LineString', coordinates: guide.map((p) => [p.lng, p.lat]) } : EMPTY, () =>
      map.addLayer({
        id: GUIDE_SOURCE,
        type: 'line',
        source: GUIDE_SOURCE,
        layout: { 'line-cap': 'round' },
        paint: { 'line-color': '#2d3a4f', 'line-width': 4, 'line-dasharray': [0.1, 2] },
      }),
    )
    put(ROUTE_SOURCE, route ?? EMPTY, () => {
      const layout = { 'line-cap': 'round', 'line-join': 'round' } as const
      map.addLayer({ id: `${ROUTE_SOURCE}-bord`, type: 'line', source: ROUTE_SOURCE, layout, paint: { 'line-color': '#ffffff', 'line-width': 10 } })
      map.addLayer({ id: ROUTE_SOURCE, type: 'line', source: ROUTE_SOURCE, layout, paint: { 'line-color': ACCENT, 'line-width': 6 } })
    })
  }, [styled, route, guide, zones])

  if (error) {
    return (
      <div className={`flex items-center justify-center rounded-xl bg-zinc-100 p-4 text-sm text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400 ${hasFit ? 'h-40' : (className ?? 'h-64')}`}>
        <p className="text-center">
          {t('La carte ne peut pas s’afficher sur cet appareil pour le moment.')}{' '}
          {error === 'webgl' ? t('Essayez de mettre à jour votre navigateur.') : t('Les adresses et les boutons restent utilisables.')}
        </p>
      </div>
    )
  }
  return (
    // isolate : les repères ne passent pas au-dessus du menu
    <div className={`relative isolate overflow-hidden rounded-xl ${className ?? 'h-64'}`}>
      <div ref={container} dir="ltr" className="h-full w-full" />
      {hasFit && moved && (
        <button
          type="button"
          onClick={() => {
            setMoved(false)
            frameAll(fit!, true)
          }}
          aria-label={t('Recentrer la carte')}
          className="map-recenter absolute end-3 z-10 grid h-12 w-12 place-items-center rounded-full bg-surface text-link shadow-lg"
        >
          <LocateFixed aria-hidden className="h-5 w-5" />
        </button>
      )}
    </div>
  )
}
