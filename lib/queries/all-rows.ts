/** Au plus 1000 lignes par réponse de la base : au-delà, elle coupe sans prévenir. */
const PAGE = 1000

/** Lit toutes les pages d'une requête. Elle doit avoir un ordre stable (finir par `id`). */
export async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<{ data: T[]; error: { message: string } | null }> {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1)
    if (error) return { data: rows, error }
    const got = (data ?? []) as T[]
    rows.push(...got)
    if (got.length < PAGE) return { data: rows, error: null }
  }
}
