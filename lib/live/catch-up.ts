/**
 * Rattrapage du direct. Le Realtime n'envoie que ce qui change pendant que la
 * connexion est ouverte : téléphone en veille, réseau coupé ou app en arrière-plan,
 * les changements ratés ne reviennent jamais. On relit donc au retour.
 *
 * Appelle `onResume` quand la page redevient visible, quand le réseau revient, et
 * toutes les `everyMs` tant que la page est visible. Renvoie la fonction d'arrêt.
 */
export function onResumeOrEvery(onResume: () => void, everyMs: number): () => void {
  const ifVisible = () => {
    if (document.visibilityState === 'visible') onResume()
  }
  // Page restaurée telle quelle par le bouton retour du navigateur
  const onPageShow = (e: PageTransitionEvent) => {
    if (e.persisted) onResume()
  }
  document.addEventListener('visibilitychange', ifVisible)
  window.addEventListener('online', ifVisible)
  window.addEventListener('pageshow', onPageShow)
  const timer = setInterval(ifVisible, everyMs)
  return () => {
    document.removeEventListener('visibilitychange', ifVisible)
    window.removeEventListener('online', ifVisible)
    window.removeEventListener('pageshow', onPageShow)
    clearInterval(timer)
  }
}
