import type { SupabaseClient } from '@supabase/supabase-js'
import type { LogEntry } from '@/lib/admin/journal'

export const LOG_PER_PAGE = 50

/** Changements faits par les admins, les plus récents d'abord (RLS : admin). */
export async function getAdminLog(supabase: SupabaseClient, page: number): Promise<{ entries: LogEntry[]; more: boolean }> {
  const from = (page - 1) * LOG_PER_PAGE
  const { data, error } = await supabase
    .from('admin_log')
    .select('id, action, target, target_id, account_id, label, changes, created_at, admin:profiles(full_name)')
    .order('id', { ascending: false })
    .range(from, from + LOG_PER_PAGE) // une ligne de plus : y a-t-il une suite ?
  if (error) throw new Error(`Impossible de charger le journal : ${error.message}`)
  const entries = (data ?? []) as unknown as LogEntry[]
  return { entries: entries.slice(0, LOG_PER_PAGE), more: entries.length > LOG_PER_PAGE }
}
