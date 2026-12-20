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

const signUpSchema = z.object({
  email,
  password: z.string().min(8, { error: 'Le mot de passe doit contenir au moins 8 caractères' }),
  full_name: z.string().trim().min(1, { error: 'Le nom est obligatoire' }).max(120),
  phone: z
    .string()
    .transform((s) => s.replace(/[\s.-]/g, ''))
    .refine((s) => s === '' || PHONE_RE.test(s), { error: 'Numéro de téléphone invalide (ex. 0555123456)' })
    .transform((s) => (s === '' ? null : s)),
})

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
    email: field(form, 'email'),
    password: field(form, 'password'),
    full_name: field(form, 'full_name'),
    phone: field(form, 'phone'),
  })
}

/** N'accepte que des chemins internes, pour éviter les redirections vers un autre site. */
export function safeNextPath(next: unknown): string {
  if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) {
    return '/'
  }
  return next
}
