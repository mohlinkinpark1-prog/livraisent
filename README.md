# Wassalli

Marketplace de livraison locale multi-boutiques pour l'Algérie : espaces client, boutique, livreur et admin, carte GPS en temps réel, paiement en espèces à la livraison (dinars).

Plan d'implémentation : [`docs/superpowers/plans/2026-12-20-livraisent-plan.md`](docs/superpowers/plans/2026-12-20-livraisent-plan.md)

## Démarrer

```bash
npm install
cp .env.example .env.local   # PowerShell : Copy-Item .env.example .env.local
npm run dev                  # http://localhost:3000
```

## Commandes

| Commande | Rôle |
|---|---|
| `npm run dev` | serveur de développement |
| `npm run build` | build de production |
| `npm test` | tests unitaires (Vitest) |
| `npm run test:watch` | tests en continu |
| `npm run lint` | ESLint |

## Site de présentation

Pages statiques en français (`/decouvrir`) et en arabe (`/decouvrir/ar`), fabriquées par `scripts/build-site.mjs` avant `dev` et `build`. Textes : `site/textes.mjs`. Mise en page : `site/page.mjs`. Images et vidéos : `public/decouvrir/`.

## Stack

Next.js (App Router) + TypeScript + Tailwind, Supabase (Postgres, Auth, Realtime, Storage), MapLibre GL, Web Push, Zod, Vitest. Application Android unique pour tous les rôles avec Capacitor : [`docs/android.md`](docs/android.md).
