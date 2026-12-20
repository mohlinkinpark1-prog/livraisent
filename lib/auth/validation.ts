import { z } from 'zod'

const PHONE_RE = /^0[5-7][0-9]{8}$/

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Adresse email invalide' }))

const signInSchema = z.object({
  email,
  password: z.string().min(1, { error: 'Mot de passe obligatoire' }),
})

/** Ce que la personne veut faire en s'inscrivant. Ce n'est PAS le rôle : il
 * reste « client » jusqu'à l'inscription livreur ou boutique (fonctions en base). */
export const SIGNUP_INTENTS = ['client', 'livreur', 'boutique'] as const
export type SignupIntent = (typeof SIGNUP_INTENTS)[number]

const signUpSchema = z.object({
  intent: z.enum(SIGNUP_INTENTS).catch('client'),
  email,
  password: z.string().min(8, { error: 'Le mot de passe doit contenir au moins 8 caractères' }),
  full_name: z.string().trim().min(1, { error: 'Le nom est obligatoire' }).max(120),
  phone: z
    .string()
    .transform((s) => s.replace(/[\s.-]/g, ''))
    .refine((s) => s === '' || PHONE_RE.test(s), { error: 'Numéro de téléphone invalide (ex. 0555123456)' })
    .transform((s) => (s === '' ? null : s)),
})

const guestSchema = z.object({
  full_name: z.string().trim().min(1, { error: 'Votre nom est obligatoire' }).max(120),
  phone: z
    .string()
    .transform((s) => s.replace(/[\s.-]/g, ''))
    .refine((s) => PHONE_RE.test(s), { error: 'Numéro de téléphone obligatoire (ex. 0555123456), le livreur vous appellera' }),
})

export type GuestInput = z.infer<typeof guestSchema>
export type SignInInput = z.infer<typeof signInSchema>
export type SignUpInput = z.infer<typeof signUpSchema>
type Parsed<T> = { ok: true; data: T } | { ok: false; error: string }

function field(form: FormData, name: string): string {
  const v = form.get(name)
  return typeof v === 'string' ? v : ''
}

function parse<T>(schema: z.ZodType<T>, input: unknown): Parsed<T> {
  const r = schema.safeParse(input)
  return r.success ? { ok: true, data: r.data } : { ok: false, error: r.error.issues[0]?.message ?? 'Formulaire invalide' }
}

export function parseSignIn(form: FormData): Parsed<SignInInput> {
  return parse(signInSchema, { email: field(form, 'email'), password: field(form, 'password') })
}

export function parseSignUp(form: FormData): Parsed<SignUpInput> {
  return parse(signUpSchema, {
    intent: field(form, 'intent'),
    email: field(form, 'email'),
    password: field(form, 'password'),
    full_name: field(form, 'full_name'),
    phone: field(form, 'phone'),
  })
}

/** Commande sans compte : nom et téléphone suffisent (le livreur doit pouvoir appeler). */
export function parseGuest(form: FormData): Parsed<GuestInput> {
  return parse(guestSchema, { full_name: field(form, 'full_name'), phone: field(form, 'phone') })
}

/** Après l'inscription : un futur livreur ou une future boutique va finir son inscription. */
export function signupDestination(intent: unknown, next: string): string {
  if (intent === 'livreur') return '/livreur'
  if (intent === 'boutique') return '/boutique'
  return next
}

/** N'accepte que des chemins internes, pour éviter les redirections vers un autre site. */
export function safeNextPath(next: unknown): string {
  if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) {
    return '/'
  }
  return next
}
