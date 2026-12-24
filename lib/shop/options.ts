import { z } from 'zod'

/** Choix d'un produit : un groupe simple demande une réponse, un groupe multiple est facultatif. */
export type OptionGroup = { name: string; multiple: boolean; choices: Array<{ name: string; price_dzd: number }> }
/** Choix du client, par groupe : { Taille: ['M'], Suppléments: ['Fromage'] }. */
export type Choices = Record<string, string[]>

const label = z.string().trim().min(1, { error: 'Donnez un nom à chaque choix' }).max(40, { error: 'Nom trop long (40 caractères maximum)' })
const distinct = (list: Array<{ name: string }>) => new Set(list.map((x) => x.name)).size === list.length

/** Mêmes règles que la base (0043). */
export const optionsSchema = z
  .array(
    z.object({
      name: label,
      multiple: z.boolean(),
      choices: z
        .array(z.object({ name: label, price_dzd: z.int({ error: 'Supplément de prix invalide' }).min(0, { error: 'Supplément de prix invalide' }).max(100_000, { error: 'Supplément de prix invalide' }) }))
        .min(1, { error: 'Entre 1 et 20 choix par groupe' })
        .max(20, { error: 'Entre 1 et 20 choix par groupe' })
        .refine(distinct, { error: 'Deux choix portent le même nom' }),
    }),
  )
  .max(5, { error: 'Cinq groupes de choix maximum' })
  .refine(distinct, { error: 'Deux groupes de choix portent le même nom' })

/**
 * Libellé et supplément de prix de ces choix, comme la base les calculera ; null s'ils
 * ne valent plus (taille retirée, choix oublié).
 */
export function resolveChoices(options: OptionGroup[] = [], choices: Choices = {}): { label: string; extraDzd: number } | null {
  if (Object.keys(choices).some((k) => !options.some((g) => g.name === k))) return null
  const names: string[] = []
  let extraDzd = 0
  for (const g of options) {
    const asked = choices[g.name] ?? []
    const found = g.choices.filter((c) => asked.includes(c.name))
    if (found.length !== asked.length || (!g.multiple && found.length !== 1)) return null
    for (const c of found) {
      names.push(c.name)
      extraDzd += c.price_dzd
    }
  }
  return { label: names.length > 0 ? ` (${names.join(', ')})` : '', extraDzd }
}
