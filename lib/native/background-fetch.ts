import { CapacitorHttp } from '@capacitor/core'

/**
 * fetch pour l'app Android. App visible : le fetch normal. App en arrière-plan :
 * Android bride les requêtes de la WebView au bout de 5 minutes, donc on passe
 * par le réseau natif (sinon la position du livreur n'arrive plus).
 * Réservé aux corps texte : le reste (photos) garde le fetch normal.
 */
export const backgroundFetch: typeof fetch = async (input, init) => {
  const body = init?.body
  if (!document.hidden || input instanceof Request || (body != null && typeof body !== 'string')) {
    return fetch(input, init)
  }
  const res = await CapacitorHttp.request({
    url: String(input),
    method: init?.method ?? 'GET',
    headers: Object.fromEntries(new Headers(init?.headers)),
    data: body ?? undefined,
    responseType: 'text',
  })
  // Une réponse sans contenu ne peut pas avoir de corps (204, 205, 304)
  const empty = res.status === 204 || res.status === 205 || res.status === 304
  // Le natif décode lui-même le JSON : on le remet en texte pour l'appelant
  const text = typeof res.data === 'string' ? res.data : JSON.stringify(res.data)
  const type = Object.entries(res.headers ?? {}).find(([name]) => name.toLowerCase() === 'content-type')?.[1]
  return new Response(empty ? null : text, { status: res.status, headers: type ? { 'content-type': type } : {} })
}
