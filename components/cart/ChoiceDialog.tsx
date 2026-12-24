'use client'

import { useEffect, useRef, useState } from 'react'
import { useT } from '@/components/i18n/LocaleProvider'
import { formatDzd } from '@/lib/money'
import { resolveChoices, type Choices, type OptionGroup } from '@/lib/shop/options'

/** Taille, couleur, suppléments : demandés avant d'ajouter au panier. */
export function ChoiceDialog({
  name,
  priceDzd,
  options,
  onAdd,
  onClose,
}: {
  name: string
  priceDzd: number
  options: OptionGroup[]
  onAdd: (choices: Choices) => void
  onClose: () => void
}) {
  const t = useT()
  const ref = useRef<HTMLDialogElement>(null)
  const [choices, setChoices] = useState<Choices>({})
  useEffect(() => ref.current?.showModal(), [])
  const resolved = resolveChoices(options, choices)

  function toggle(g: OptionGroup, choice: string, on: boolean) {
    const others = g.multiple ? (choices[g.name] ?? []).filter((c) => c !== choice) : []
    setChoices({ ...choices, [g.name]: on ? [...others, choice] : others })
  }

  return (
    <dialog ref={ref} onClose={onClose} aria-label={name} className="m-auto max-h-[85dvh] w-[min(26rem,calc(100vw-2rem))] overflow-y-auto rounded-3xl bg-surface p-5 text-start text-foreground backdrop:bg-black/50">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (resolved) onAdd(choices)
        }}
      >
        <h2 className="text-xl font-bold"><bdi>{name}</bdi></h2>
        {options.map((g) => (
          <fieldset key={g.name} className="flex flex-col">
            <legend className="mb-1 font-semibold">
              <bdi>{g.name}</bdi> {g.multiple && <span className="text-sm font-normal text-zinc-500">({t('facultatif')})</span>}
            </legend>
            {g.choices.map((c) => (
              <label key={c.name} className="flex min-h-11 items-center gap-3">
                <input
                  type={g.multiple ? 'checkbox' : 'radio'}
                  name={g.name}
                  required={!g.multiple}
                  checked={(choices[g.name] ?? []).includes(c.name)}
                  onChange={(e) => toggle(g, c.name, e.target.checked)}
                  className="h-5 w-5"
                />
                <span className="flex-1"><bdi>{c.name}</bdi></span>
                {c.price_dzd > 0 && <span className="text-sm text-zinc-500 tabular-nums"><bdi>{'\u200e'}+{formatDzd(c.price_dzd, t)}</bdi></span>}
              </label>
            ))}
          </fieldset>
        ))}
        <div className="flex gap-2">
          <button type="submit" className="btn-primary flex-1">
            {t('Ajouter')} · {formatDzd(priceDzd + (resolved?.extraDzd ?? 0), t)}
          </button>
          <button type="button" onClick={() => ref.current?.close()} className="btn-ghost">
            {t('Annuler')}
          </button>
        </div>
      </form>
    </dialog>
  )
}
