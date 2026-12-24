/**
 * Dessin des panneaux bleu nuit : un trajet pointillé qui finit sur le repère du logo.
 * Décor seulement ; en arabe il se retourne avec le sens de lecture.
 */
export function RouteArt() {
  return (
    <svg aria-hidden viewBox="0 0 390 170" className="pointer-events-none absolute end-0 top-0 -z-10 w-[390px] max-w-none rtl:-scale-x-100">
      <g fill="none" stroke="#fff" strokeWidth="10" strokeLinecap="round" opacity="0.05">
        <path d="M250 -10 L300 160 M330 -10 L350 160 M200 62 L400 26 M220 122 L400 96" />
      </g>
      <path d="M400 132 C380 134 392 104 366 104 S318 96 322 78 S340 58 352 52" fill="none" stroke="#fff" strokeOpacity="0.5" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 9" />
      <circle cx="353" cy="47" r="7" fill="#ff5a1f" fillOpacity="0.3" />
      <path d="M353 16c-7.700 0-14 6-14 13.500C339 39 353 50 353 50s14-11 14-20.500C367 22 360.700 16 353 16z" fill="#ff5a1f" />
      <path d="M347.500 29.500l4 4 7-7.500" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="origin-center [transform-box:fill-box] rtl:-scale-x-100" />
    </svg>
  )
}
