import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'

const url = process.env.SUPABASE_TEST_URL
const publishableKey = process.env.SUPABASE_TEST_PUBLISHABLE_KEY
const serviceKey = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY

/** Vrai si les variables du projet Supabase de test sont présentes. */
export const hasTestDb = Boolean(url && publishableKey && serviceKey)

const noSession = { auth: { persistSession: false, autoRefreshToken: false } }

/** Client service role : ignore la RLS. Réservé à la préparation des données de test. */
export function serviceClient(): SupabaseClient {
  if (!hasTestDb) throw new Error('Variables SUPABASE_TEST_* manquantes (.env.test)')
  return createClient(url!, serviceKey!, noSession)
}

export type TestRole = 'client' | 'boutique' | 'livreur' | 'admin'

/** Crée un compte de test avec le rôle demandé et renvoie un client connecté (soumis à la RLS). */
export async function createTestUser(role: TestRole): Promise<{ id: string; client: SupabaseClient }> {
  const svc = serviceClient()
  const email = `test-${role}-${randomUUID()}@livraisent.test`
  const password = `Mdp-${randomUUID()}`

  const created = await svc.auth.admin.createUser({ email, password, email_confirm: true })
  if (created.error) throw created.error
  const id = created.data.user.id

  // Le trigger handle_new_user (tâche 3) crée le profil client ; on force le rôle ici.
  const profile = await svc.from('profiles').upsert({ id, role, full_name: `Test ${role}` })
  if (profile.error) throw profile.error
  if (role === 'livreur') {
    const driver = await svc.from('driver_profiles').upsert({ id, vehicle_type: 'moto' })
    if (driver.error) throw driver.error
  }

  const client = createClient(url!, publishableKey!, noSession)
  const signIn = await client.auth.signInWithPassword({ email, password })
  if (signIn.error) throw signIn.error
  return { id, client }
}
