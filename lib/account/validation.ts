import { z } from 'zod'

/** Nom et téléphone d'un compte : mêmes règles pour la personne et pour l'admin. */
export const profileSchema = z.object({
  fullName: z.string({ error: 'Le nom est obligatoire' }).trim().min(1, { error: 'Le nom est obligatoire' }).max(120, { error: 'Nom trop long (120 caractères maximum)' }),
  phone: z
    .string()
    .transform((s) => s.replace(/[\s.-]/g, ''))
    .refine((s) => s === '' || /^0[5-7][0-9]{8}$/.test(s), { error: 'Numéro de téléphone invalide (ex. 0555123456)' }),
})

export type ProfileInput = z.input<typeof profileSchema>
