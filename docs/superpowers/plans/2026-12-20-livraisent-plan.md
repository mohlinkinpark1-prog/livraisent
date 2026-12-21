# Livraisent - Plan d'implémentation

> **Pour les agents de code :** SOUS-SKILL REQUISE : utiliser `subagent-driven-development` (recommandé) ou `executing-plans` pour exécuter ce plan tâche par tâche. Les étapes sont des cases à cocher (`- [ ]`).

**Objectif :** Construire la PWA Livraisent - marketplace de livraison locale multi-boutiques **en Algérie** avec espaces client, boutique, livreur, admin minimal, carte GPS temps réel et paiement à la livraison (espèces, en dinars).

**Architecture :** Une seule app Next.js (App Router, TypeScript, Tailwind) en PWA, adossée à Supabase (Postgres + Auth + Realtime + Storage). La carte utilise MapLibre GL ; tuiles, géocodage et itinéraires passent par un **fournisseur configurable par variables d'environnement** (MapTiler par défaut, Stadia Maps en alternative), jamais par les serveurs publics OSM / Photon / OSRM de démo, interdits en production. L'**espace livreur est aussi emballé dans une app Android Capacitor** pour garder le GPS quand l'écran est éteint (tâche 18). Les notifications passent par Web Push (VAPID). Toute la logique sensible (création de commande, acceptation atomique d'une course, confirmation de livraison) vit dans des fonctions Postgres `security definer`, jamais dans l'UI.

**Stack :** Next.js (dernière version stable, 16 au moment du socle), React 19, TypeScript, Tailwind CSS, Supabase (supabase-js v2, Supabase CLI pour les migrations), MapLibre GL, web-push, Zod, Vitest + Testing Library, Playwright, Capacitor (app livreur).

## Corrections intégrées après revue (20/12/2026)

| # | Correction | Où |
|---|---|---|
| 1 | Marché **Algérie** : montants en dinars entiers (`*_dzd`, pas de centimes), affichage « 1 500 DA », frais 200 DA dans `platform_settings`, coordonnées de test à Alger | Contraintes, tâches 2, 4, 7, 17 |
| 2 | **Cartes utilisables en production** : tuiles, géocodage, itinéraires derrière `lib/geo/provider.ts`, fournisseur choisi par variable d'env (Stadia ou MapTiler) | Tâches 1, 6, 13 |
| 3 | **GPS en arrière-plan** : app Android Capacitor pour l'espace livreur, source de position injectable | Tâches 13, 18 |
| 4 | Commandes `ready` visibles **seulement par les livreurs actifs** (plus par les clients) | Tâche 2 |
| 5 | Code de livraison **bloqué après 5 essais ratés** | Tâches 2, 13 |
| 6 | La boutique peut **refuser** une commande en attente (`pending → cancelled` avec motif) | Tâche 10 |
| 7 | **Partage part boutique / part livreur / commission** calculé et figé à la création | Tâches 7, 10, 13 |
| 8 | **iPhone** : notifications seulement si l'app est ajoutée à l'écran d'accueil, message explicatif | Tâche 15 |
| 9 | **Supabase gratuit** : pause après 7 jours sans activité, à prévoir | Contraintes, tâche 17 |

**Spec :** `docs/superpowers/specs/2026-12-20-livraison-multi-boutiques-design.md`

## Contraintes globales

- **Statuts de commande** (enum `order_status`) : `pending`, `accepted`, `ready`, `assigned`, `picked_up`, `delivered`, `failed`, `cancelled`.
- **Rôles** (enum `user_role`) : `client`, `boutique`, `livreur`, `admin`.
- **Monnaie** : dinar algérien (DZD), **entiers sans centimes**. Toutes les colonnes et variables d'argent finissent par `_dzd` / `Dzd` (type `integer`). Affichage via `formatDzd(n)` de `lib/money.ts` : `new Intl.NumberFormat('fr-DZ').format(n) + ' DA'` → « 1 500 DA ».
- **Frais de livraison** : une seule source de vérité, la table `platform_settings` (`delivery_fee_dzd = 200` à la création, en dinars entiers). Jamais de montant en dur côté client.
- **Partage de l'argent** (paiement espèces au livreur) : `shop_amount_dzd = subtotal_dzd - commission`, `driver_amount_dzd = delivery_fee_dzd`, `platform_amount_dzd = commission` où `commission = round(subtotal_dzd * platform_commission_pct / 100)` (0 % au lancement). Calculé dans `create_order` et figé sur la commande ; même règle en TypeScript dans `lib/orders/split.ts` pour l'affichage.
- **Zone et coordonnées** : Algérie. Centre par défaut de la carte et coordonnées de test : Alger (36.7538, 3.0588). Téléphones au format algérien (`05`, `06`, `07` + 8 chiffres).
- **Fournisseur de cartes** : jamais d'URL de tuiles / géocodage / itinéraire en dur dans les composants. Tout passe par `lib/geo/provider.ts`, qui lit `NEXT_PUBLIC_MAP_PROVIDER` (`stadia` | `maptiler`) et `NEXT_PUBLIC_MAP_API_KEY`. Vérifier avant le lancement que l'offre choisie autorise l'usage commercial (les offres gratuites sont souvent réservées au non commercial).
- **Positions GPS** : toutes les 5 s pendant une course, toutes les 30 s quand le livreur est simplement en ligne.
- **Code de livraison** : 4 chiffres, stocké dans `delivery_codes`, lisible uniquement par le client de la commande (et l'admin). Le livreur ne le lit jamais, il le saisit dans `confirm_delivery`.
- **RLS activée sur toutes les tables.** Aucun contrôle d'accès ne repose uniquement sur l'UI.
- **Gratuit au lancement** : aucun code de facturation, pas de Stripe.
- **Interface en français** ; identifiants de code en anglais (tables, fonctions, types).
- **Environnement de dev** : Windows / PowerShell, npm sur le PC ; les mêmes commandes `npm` marchent en bash dans le cloud (seuls les blocs `git` / `powershell` changent de shell).
- Les commandes de base de données s'exécutent avec la Supabase CLI (`supabase db push`, `supabase migration new`). Les tests d'intégration base tournent contre un projet Supabase de dev via `.env.test` (ou `supabase start` si Docker est installé).
- **Supabase gratuit** : un projet gratuit est mis en pause après 7 jours sans activité (il faut le relancer à la main depuis le tableau de bord). Pour le dev c'est acceptable ; pour la production, passer au plan payant avant l'ouverture au public (voir tâche 17).

## Points de vigilance (revue)

1. **Géolocalisation refusée ou indisponible** → l'app doit afficher la saisie manuelle d'adresse + sélection sur carte, sans crash (tâche 6).
2. **Perte de réseau du livreur pendant une course** → positions mises en file locale puis renvoyées à la reconnexion (tâche 13).
3. **Deux livreurs qui acceptent la même course en même temps** → exactement un gagnant, l'autre reçoit un message clair (tâche 12).
4. **Prix ou produit modifié entre le panier et la commande** → le serveur relit les prix en base et rejette les produits indisponibles (tâche 7).
5. **Position du livreur périmée** (téléphone en veille, réseau coupé) → le suivi client affiche « position il y a X min » au-delà de 2 min au lieu de faire croire à une position live (tâche 14).
6. **Écran du livreur éteint / autre appli au premier plan** → une PWA perd le GPS ; l'app Android Capacitor continue d'envoyer la position en arrière-plan (tâche 18).
7. **Code de livraison deviné par essais** → au-delà de 5 essais ratés, `confirm_delivery` bloque la commande jusqu'à déblocage admin (tâche 13).
8. **Adresse client exposée** → une commande `ready` n'est visible que par les livreurs actifs, jamais par les autres clients ou boutiques (tâche 2).

---

## Structure des fichiers

```
livraisent/
├─ app/
│  ├─ layout.tsx, page.tsx                  # accueil client (liste des boutiques)
│  ├─ (auth)/login/page.tsx, (auth)/signup/page.tsx
│  ├─ shops/[shopId]/page.tsx               # boutique + produits
│  ├─ cart/page.tsx, checkout/page.tsx
│  ├─ orders/[orderId]/page.tsx             # suivi client
│  ├─ boutique/page.tsx, boutique/products/page.tsx,
│  │  boutique/orders/page.tsx, boutique/settings/page.tsx
│  ├─ livreur/page.tsx, livreur/course/[orderId]/page.tsx
│  ├─ admin/page.tsx
│  └─ api/push/subscribe/route.ts
├─ components/
│  ├─ map/MapView.tsx, map/AddressPicker.tsx, map/DeliveryTracker.tsx
│  ├─ shop/ShopCard.tsx, shop/ProductCard.tsx, shop/ProductForm.tsx
│  ├─ cart/CartLineRow.tsx
│  └─ orders/OrderTimeline.tsx, orders/OrderStatusBadge.tsx
├─ lib/
│  ├─ supabase/client.ts, supabase/server.ts, supabase/admin.ts
│  ├─ types.ts, config.ts, money.ts         # money.ts : formatDzd
│  ├─ cart.ts
│  ├─ auth/require-role.ts
│  ├─ orders/state-machine.ts, orders/split.ts
│  ├─ queries/shops.ts
│  ├─ geo/provider.ts                       # fournisseur cartes (Stadia / MapTiler)
│  ├─ geo/geocode.ts, geo/route.ts, geo/position-sender.ts, geo/heartbeat.ts
│  ├─ geo/position-source.ts                # navigateur ou Capacitor (arrière-plan)
│  └─ notifications/send.ts, notifications/ios.ts
├─ hooks/useOrderLive.ts, hooks/useGeolocation.ts
├─ middleware.ts
├─ supabase/migrations/0001_schema.sql ... 0009_push.sql
├─ public/sw.js, public/manifest.webmanifest, public/icons/
├─ mobile/                                 # projet Capacitor (app livreur Android)
├─ tests/                                  # Vitest (unit + intégration db)
└─ e2e/                                    # Playwright
```

---

### Task 1: Socle du projet

> **Fait le 20/12/2026** dans le cloud : Next.js 16.5, React 19.3, Tailwind 4.3, Vitest 5. `@types/node` passé en `^22` (requis par Vitest 5). `tests/db/**` exclu de `npm test` (lancé par `npm run test:db`, tâche 2).

**Fichiers :**
- Créer : `package.json`, `tsconfig.json`, `next.config.ts` (Tailwind v4 : pas de `tailwind.config.ts`, la config vit dans `app/globals.css`), `vitest.config.ts`, `tests/smoke.test.ts`, `.env.example`, `README.md`

**Interfaces :**
- Produit : `npm run dev`, `npm run build`, `npm test` opérationnels pour toutes les tâches suivantes.

- [x] **Étape 1 : Scaffolder Next.js dans le dossier projet**

Dans `C:\Users\momo\Desktop\livraisent` ou dans le clone cloud (le dossier contient déjà `docs/` et `.git/`) :

```powershell
npx create-next-app@latest . --ts --tailwind --app --eslint --use-npm --no-src-dir --import-alias "@/*"
```

Si le CLI refuse le dossier non vide, scafolder dans `_scaffold/` puis déplacer le contenu à la racine et supprimer `_scaffold/`.

- [x] **Étape 2 : Installer les dépendances du projet**

```powershell
npm i @supabase/supabase-js maplibre-gl web-push zod
npm i -D @types/node@^22 vitest @vitejs/plugin-react jsdom @testing-library/dom @types/web-push @testing-library/react @testing-library/jest-dom @testing-library/user-event vite-tsconfig-paths
```

- [x] **Étape 3 : Écrire le test fumée qui échoue**

`tests/smoke.test.ts` :

```ts
import { describe, expect, it } from 'vitest'

describe('smoke', () => {
  it('runs', () => {
    expect(1 + 1).toBe(2)
  })
})
```

- [x] **Étape 4 : Configurer Vitest**

`vitest.config.ts` :

```ts
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['tests/setup.ts'],
    exclude: ['e2e/**', 'node_modules/**'],
  },
})
```

`tests/setup.ts` : `import '@testing-library/jest-dom/vitest'`.
Ajouter `"test": "vitest run"` et `"test:watch": "vitest"` dans `package.json`.

- [x] **Étape 5 : Lancer les tests et la compilation**

Run : `npm test` puis `npm run build`
Attendu : 1 test PASS, build sans erreur.

- [x] **Étape 6 : Créer `.env.example`**

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
NEXT_PUBLIC_VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:contact@example.com
# Cartes : stadia | maptiler (tuiles, géocodage, itinéraires)
NEXT_PUBLIC_MAP_PROVIDER=stadia
NEXT_PUBLIC_MAP_API_KEY=
# Centre par défaut (Alger)
NEXT_PUBLIC_DEFAULT_LAT=36.7538
NEXT_PUBLIC_DEFAULT_LNG=3.0588
```

Ajouter aussi `lib/money.ts` (`formatDzd`) avec son test `tests/unit/money.test.ts` (`formatDzd(1500)` contient `1` `500` et `DA`, sans décimales), utilisé dès la tâche 4.

- [x] **Étape 7 : Commit**

```powershell
git add -A
git commit -m "chore: socle Next.js + Vitest"
```

---

### Task 2: Schéma Supabase et règles d'accès (RLS)

> **Avancement 20/12/2026 :** migrations schéma, RLS et `0003_private_helpers` (helpers RLS déplacés dans le schéma `private`, non exposé par l'API) **appliquées sur le projet Supabase de dev `livraisent-dev`** (région eu-west-3, `https://himsdimbnjwhmnxiupqt.supabase.co`). Les fichiers portent le numéro de version Supabase (`20261220175900_0001_schema.sql`…) pour que `supabase db push` reconnaisse l'historique : garder ce format (`supabase migration new <nom>`) pour les suivantes. 22 tests pgTAP (`supabase/tests/rls_test.sql`) passent sur le projet distant et en local (`npm run test:db:local`), conseiller sécurité Supabase sans alerte. Reste : remplir `.env.test` (clé service role à copier depuis le tableau de bord Supabase, jamais versionnée) pour lancer `npm run test:db`. Écarts avec le texte ci-dessous : `orders.shop_id` obligatoire, la boutique n'a pas accès à `delivery_codes`, helpers `is_open_course()` / `can_see_order()` en plus, véhicule `moto` ajouté.

**Fichiers :**
- Créer : `supabase/migrations/0001_schema.sql`, `supabase/migrations/0002_rls.sql`, `tests/db/helpers.ts`, `tests/db/rls.test.ts`
- Modifier : `package.json` (script `"test:db": "vitest run --config vitest.db.config.ts"`), `.env.example` (`SUPABASE_TEST_URL`, `SUPABASE_TEST_ANON_KEY`, `SUPABASE_TEST_SERVICE_ROLE_KEY`)

**Interfaces :**
- Produit : toutes les tables de la spec §5 + `delivery_codes` + `order_tracking` + `platform_settings` + `push_subscriptions` (remplie tâche 15), les enums `user_role` et `order_status`, et des helpers SQL `is_admin()`, `owns_shop(uuid)`, `is_order_shop(uuid)`, `is_order_customer(uuid)`, `is_order_driver(uuid)` utilisés par toutes les policies.
- Produit : `tests/db/helpers.ts` exporte `createTestUser(role: 'client' | 'boutique' | 'livreur'): Promise<{ id: string; client: SupabaseClient }>` (via service role + signIn) et `serviceClient(): SupabaseClient`.

- [ ] **Étape 1 : Écrire le test d'intégration qui échoue**

`tests/db/rls.test.ts` :

```ts
import { describe, expect, it } from 'vitest'
import { createTestUser, serviceClient } from './helpers'

describe('RLS orders', () => {
  it("un client ne peut pas lire la commande d'un autre client", async () => {
    const svc = serviceClient()
    const alice = await createTestUser('client')
    const bob = await createTestUser('client')
    const order = await svc.from('orders').insert({
      customer_id: alice.id, shop_id: null, status: 'pending',
      subtotal_dzd: 1000, delivery_fee_dzd: 200, total_dzd: 1200,
      shop_amount_dzd: 1000, driver_amount_dzd: 200, platform_amount_dzd: 0,
      delivery_address: '12 rue Didouche Mourad, Alger', delivery_lat: 36.7538, delivery_lng: 3.0588,
    }).select().single()
    expect(order.error).toBeNull()
    const seen = await bob.client.from('orders').select().eq('id', order.data!.id)
    expect(seen.data).toEqual([])
  })

  it("une commande prête n'est visible que par un livreur actif", async () => {
    // commande status 'ready', driver_id null (service role)
    // un autre client : select → []
    // une autre boutique : select → []
    // un livreur actif : select → 1 ligne
  })
})
```

Les tests base tournent avec `vitest.db.config.ts` (environment `node`, pas de setup DOM) et lisent les variables `SUPABASE_TEST_*`.

- [ ] **Étape 2 : Lancer le test, le voir échouer**

Run : `npm run test:db`
Attendu : FAIL - la table `orders` n'existe pas.

- [ ] **Étape 3 : Écrire la migration du schéma**

`0001_schema.sql` doit créer exactement les colonnes de la spec §5, plus :

```sql
create type user_role as enum ('client', 'boutique', 'livreur', 'admin');
create type order_status as enum ('pending','accepted','ready','assigned','picked_up','delivered','failed','cancelled');

create table platform_settings (
  key text primary key,
  value text not null
);
insert into platform_settings values
  ('delivery_fee_dzd', '200'),          -- frais de livraison en DA
  ('platform_commission_pct', '0'),      -- commission plateforme (0 % au lancement)
  ('delivery_code_max_attempts', '5');   -- essais de code avant blocage

create table delivery_codes (
  order_id uuid primary key references orders(id) on delete cascade,
  code text not null check (code ~ '^\d{4}$'),
  failed_attempts int not null default 0,   -- incrémenté par confirm_delivery
  locked_at timestamptz                     -- non nul = bloqué (déblocage admin)
);

create table order_tracking (
  order_id uuid primary key references orders(id) on delete cascade,
  driver_id uuid not null references profiles(id),
  lat double precision not null,
  lng double precision not null,
  updated_at timestamptz not null default now()
);

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  endpoint text not null unique,
  keys jsonb not null,
  created_at timestamptz not null default now()
);
```

`orders.status` : `order_status not null default 'pending'`. `orders.delivery_code` n'existe pas (il vit dans `delivery_codes`). `orders.cash_received_dzd int` (encaissement livreur). Tous les montants sont des `integer` en dinars : `subtotal_dzd`, `delivery_fee_dzd`, `total_dzd`, plus le partage figé `shop_amount_dzd`, `driver_amount_dzd`, `platform_amount_dzd` (check : `shop_amount_dzd + driver_amount_dzd + platform_amount_dzd = total_dzd`). `orders.cancel_reason text`, `orders.cancelled_by user_role` (refus boutique, annulation client/admin). Index : `orders(customer_id)`, `orders(shop_id)`, `orders(driver_id)`, `orders(status) where driver_id is null`, `order_tracking(order_id)`.

- [ ] **Étape 4 : Écrire la migration RLS**

`0002_rls.sql` : `alter table ... enable row level security;` sur **toutes** les tables, puis les helpers (en `security definer`, `stable`) et les policies :

- `profiles` : select soi-même ou admin ; update seulement `full_name`, `phone` (via `grant update (full_name, phone) on profiles to authenticated`, le rôle n'est jamais modifiable par l'utilisateur).
- `shops` / `products` : select public si `is_active` / `is_available` ; insert/update/delete par le propriétaire (`owner_id = auth.uid()`) ; admin tout.
- `orders` : select si client de la commande, boutique de la commande, livreur assigné, admin, **ou** (`status = 'ready'` et `driver_id is null` **et `is_active_driver()`**) pour la liste des courses. `is_active_driver()` (helper `security definer`) : le profil a le rôle `livreur`, est actif et a une ligne `driver_profiles` active. Un client ou une boutique ne voit donc jamais l'adresse d'une commande qui n'est pas la sienne ; insert interdit directement (tout passe par `create_order`, tâche 7) ; update interdit directement (tout passe par les RPC des tâches 10, 12, 13).
- `order_items` : select si l'on peut voir la commande parente.
- `delivery_codes` : select uniquement pour le client de la commande et l'admin. La boutique ne lit pas cette table ; si elle doit afficher « code bloqué », passer par une RPC dédiée (tâche 13). **Aucune policy pour les livreurs.** Aucune écriture directe : seules les RPC `create_order`, `confirm_delivery` et `admin_unlock_delivery_code` y touchent.
- `driver_profiles` : select soi-même ou admin ; update de ses champs de position/online uniquement pour soi.
- `order_offers` : select pour le livreur concerné.
- `order_tracking` : select pour le client, la boutique de la commande, le livreur concerné, l'admin ; insert/update uniquement par le livreur assigné.
- `push_subscriptions` : select/insert/delete par son propriétaire.
- `platform_settings` : select public, écriture admin.

- [ ] **Étape 5 : Appliquer les migrations au projet de dev**

Run : `supabase link --project-ref <ref>` puis `supabase db push`
(si Docker : `supabase start` puis `supabase db reset`).

- [ ] **Étape 6 : Relancer le test et vérifier qu'il passe**

Run : `npm run test:db`
Attendu : PASS, Bob ne voit pas la commande d'Alice.

- [ ] **Étape 7 : Commit**

```powershell
git add supabase tests/db package.json .env.example
git commit -m "feat(db): schéma initial et RLS par rôle"
```

---

### Task 3: Authentification et rôles

> **Fait le 20/12/2026.** Écarts avec le texte ci-dessous, imposés par les versions actuelles :
> - Next.js 16 a renommé `middleware.ts` en **`proxy.ts`** (fonction `proxy`, runtime Node). Le test est `tests/unit/proxy.test.ts`.
> - Supabase recommande la **clé publishable** (`sb_publishable_…`) : variable `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` au lieu de `ANON_KEY`. Session vérifiée par `auth.getClaims()`.
> - Pages d'auth : le formulaire est dans un `<Suspense>` (Cache Components de Next 16 l'exige pour lire `searchParams`).
> - Ajouts : `lib/auth/validation.ts` (Zod, messages français, `safeNextPath` contre les redirections externes), `app/auth/callback/route.ts` (lien de confirmation d'email), `supabase/tests/roles_test.sql` (14 tests pgTAP, verts en local et sur le projet de dev), tests `require-role` et `auth-validation`.
> - Le trigger `handle_new_user` met **toujours** le rôle `client`, même si les métadonnées d'inscription demandent autre chose.
> - Le conseiller Supabase signale `register_shop` / `register_driver` comme appelables par un compte connecté : c'est voulu, les deux fonctions vérifient elles-mêmes le rôle.
> - Configuration Supabase à faire dans le tableau de bord avant la mise en ligne : Authentication → URL Configuration → Site URL et Redirect URLs (`https://<domaine>/auth/callback`).

**Fichiers :**
- Créer : `lib/supabase/client.ts`, `lib/supabase/server.ts`, `lib/supabase/admin.ts`, `lib/types.ts`, `lib/auth/require-role.ts`, `middleware.ts`, `app/(auth)/login/page.tsx`, `app/(auth)/signup/page.tsx`, `supabase/migrations/0003_roles.sql`, `tests/unit/middleware.test.ts`, `tests/db/roles.test.ts`

**Interfaces :**
- Produit : `lib/types.ts` :

```ts
export type Role = 'client' | 'boutique' | 'livreur' | 'admin'
export type OrderStatus = 'pending' | 'accepted' | 'ready' | 'assigned' | 'picked_up' | 'delivered' | 'failed' | 'cancelled'
export type Profile = { id: string; role: Role; full_name: string; phone: string | null }
export type LatLng = { lat: number; lng: number }
```

- Produit : `createBrowserClient()` (client), `createServerSupabase()` (server components / actions, basé sur les cookies), `createAdminClient()` (service role, usage serveur uniquement).
- Produit : `requireRole(role: Role | Role[]): Promise<Profile>` - redirige vers `/login` si non connecté, `notFound()` (404) si mauvais rôle.
- Produit : RPC `register_shop(p_name text, p_address text, p_lat float8, p_lng float8, p_phone text) returns shops` et `register_driver(p_vehicle_type text) returns driver_profiles` - mettent à jour `profiles.role` et créent la ligne métier. Trigger `handle_new_user()` : crée `profiles` avec role `client` à l'inscription.

- [ ] **Étape 1 : Écrire le test qui échoue**

`tests/unit/middleware.test.ts` : `middleware()` appelé avec une requête `NextRequest` vers `/boutique` sans cookie de session répond une redirection vers `/login?next=/boutique`.

`tests/db/roles.test.ts` :

```ts
it('register_shop passe le rôle à boutique et interdit un second shop', async () => {
  const user = await createTestUser('client')
  const shop = await user.client.rpc('register_shop', { p_name: 'Épicerie Test', p_address: '12 rue Didouche Mourad, Alger', p_lat: 36.7538, p_lng: 3.0588, p_phone: '0555000000' })
  expect(shop.error).toBeNull()
  const profile = await user.client.from('profiles').select('role').eq('id', user.id).single()
  expect(profile.data!.role).toBe('boutique')
  const second = await user.client.rpc('register_shop', { p_name: 'Bis', p_address: 'x', p_lat: 0, p_lng: 0, p_phone: '0' })
  expect(second.error).not.toBeNull()
})
```

- [ ] **Étape 2 : Lancer, voir échouer**

Run : `npm test -- middleware` puis `npm run test:db`
Attendu : FAIL - `middleware` n'existe pas, `register_shop` non plus.

- [ ] **Étape 3 : Créer les clients Supabase**

`lib/supabase/client.ts` utilise `createBrowserClient` de `@supabase/ssr` (ajouter `@supabase/ssr` via `npm i @supabase/ssr`). `server.ts` gère les cookies via `next/headers` (`cookies()`), `admin.ts` utilise `SUPABASE_SERVICE_ROLE_KEY` et ne doit jamais être importé dans un composant client.

- [ ] **Étape 4 : Migration rôles + pages d'auth + middleware**

`0003_roles.sql` : trigger `handle_new_user`, fonctions `register_shop` / `register_driver` en `security definer` avec `search_path = public`, et `grant update (full_name, phone) on profiles to authenticated;`.
Pages : formulaire email + mot de passe, messages d'erreur en français. `middleware.ts` protège `/boutique`, `/livreur`, `/admin` (préfixes) et laisse le reste public.

- [ ] **Étape 5 : Relancer, vérifier que tout passe**

Run : `npm test` et `npm run test:db`
Attendu : PASS.

- [ ] **Étape 6 : Commit**

```powershell
git add -A
git commit -m "feat(auth): connexion, rôles et middleware"
```

---

### Task 4: Catalogue client

> **Fait le 20/12/2026.** Écarts : le catalogue public lit Supabase avec un client sans session (`lib/supabase/public.ts`) ; `getOpenShops` / `getShopWithProducts` acceptent un client en paramètre (tests sans réseau) ; une boutique fermée reste consultable avec un bandeau « fermée » ; `ProductCard` a un emplacement `action` pour le bouton panier de la tâche 5 ; page d'erreur `app/error.tsx` en français ; contenus lus dans `<Suspense>` (Next 16).

**Fichiers :**
- Créer : `lib/queries/shops.ts`, `components/shop/ShopCard.tsx`, `components/shop/ProductCard.tsx`, `app/page.tsx`, `app/shops/[shopId]/page.tsx`, `tests/unit/shop-card.test.tsx`, `tests/unit/shops-query.test.ts`

**Interfaces :**
- Consomme : `createServerSupabase()` (tâche 3), types `Profile`.
- Produit :

```ts
export type Shop = { id: string; name: string; description: string | null; address: string; is_open: boolean }
export type Product = { id: string; shop_id: string; name: string; description: string | null; price_dzd: number; image_url: string | null }
export async function getOpenShops(): Promise<Shop[]>
export async function getShopWithProducts(shopId: string): Promise<{ shop: Shop; products: Product[] } | null>
```

- `ShopCard({ shop })` affiche le nom, l'adresse, un badge « Ouverte / Fermée » en français, et un lien vers `/shops/[id]`.

- [ ] **Étape 1 : Écrire les tests qui échouent**

`tests/unit/shop-card.test.tsx` :

```tsx
it('affiche le badge Fermée quand la boutique est fermée', () => {
  render(<ShopCard shop={{ id: '1', name: 'Chez Momo', description: null, address: 'Rue A', is_open: false }} />)
  expect(screen.getByText('Fermée')).toBeInTheDocument()
  expect(screen.getByRole('link')).toHaveAttribute('href', '/shops/1')
})
```

`tests/unit/shops-query.test.ts` : `getOpenShops` ne renvoie pas une boutique `is_open: false` ni une boutique `is_active: false` (mock du client Supabase).

- [ ] **Étape 2 : Lancer, voir échouer**

Run : `npm test -- shop`
Attendu : FAIL - composants et fonctions inexistants.

- [ ] **Étape 3 : Implémenter**

`lib/queries/shops.ts` (filtre `is_open = true` **et** `is_active = true`), les deux composants, les deux pages en server components. Le prix s'affiche en dinars avec `formatDzd(price_dzd)` (tâche 1) → « 450 DA », jamais de décimales.

- [ ] **Étape 4 : Vérifier que tout passe**

Run : `npm test`
Attendu : PASS.

- [ ] **Étape 5 : Commit**

```powershell
git add -A
git commit -m "feat(client): catalogue des boutiques et produits"
```

---

### Task 5: Panier

> **Fait le 20/12/2026.** Ajouts : `cartCount`, quantité bornée 1–99, panier relu validé (un JSON abîmé donne `null`), `hooks/useCart.ts` (useSyncExternalStore, suit aussi les autres onglets), `AddToCartButton` (désactivé si la boutique est fermée) et `CartLink` (compteur). Écart : le lien retour vers la boutique ne vide plus le panier ; un bouton « Vider le panier » le fait. `tests/setup.ts` démonte les rendus entre tests.

**Fichiers :**
- Créer : `lib/cart.ts`, `app/cart/page.tsx`, `components/cart/CartLineRow.tsx`, `tests/unit/cart.test.ts`

**Interfaces :**
- Produit :

```ts
export type CartLine = { productId: string; shopId: string; name: string; priceDzd: number; quantity: number }
export type Cart = { shopId: string; shopName: string; lines: CartLine[] }
export function addToCart(cart: Cart | null, line: CartLine, shopName: string): { cart: Cart; replaced: boolean }
export function setQuantity(cart: Cart, productId: string, quantity: number): Cart   // quantity 0 retire la ligne
export function cartTotal(cart: Cart | null): number
export function loadCart(): Cart | null      // localStorage 'livraisent.cart'
export function saveCart(cart: Cart | null): void
```

- `replaced = true` quand le produit vient d'une autre boutique : le panier est remplacé par ce seul produit, l'UI affiche « Panier vidé : un seul magasin par commande ».

- [ ] **Étape 1 : Écrire les tests qui échouent**

`tests/unit/cart.test.ts` :

```ts
it('additionne la même ligne deux fois', () => {
  const line = { productId: 'p1', shopId: 's1', name: 'Pain', priceDzd: 150, quantity: 1 }
  const one = addToCart(null, line, 'Boulangerie')
  const two = addToCart(one.cart, line, 'Boulangerie')
  expect(two.cart.lines[0].quantity).toBe(2)
  expect(two.replaced).toBe(false)
})
it('remplace le panier si autre boutique', () => {
  const cart = { shopId: 's1', shopName: 'A', lines: [{ productId: 'p1', shopId: 's1', name: 'Pain', priceDzd: 150, quantity: 1 }] }
  const res = addToCart(cart, { productId: 'p2', shopId: 's2', name: 'Lait', priceDzd: 90, quantity: 1 }, 'B')
  expect(res.replaced).toBe(true)
  expect(res.cart.shopId).toBe('s2')
  expect(res.cart.lines).toHaveLength(1)
})
it('cartTotal somme les lignes', () => {
  expect(cartTotal({ shopId: 's', shopName: 'x', lines: [
    { productId: 'a', shopId: 's', name: 'a', priceDzd: 100, quantity: 2 },
    { productId: 'b', shopId: 's', name: 'b', priceDzd: 50, quantity: 1 },
  ] })).toBe(250)
})
it('setQuantity(0) retire la ligne', () => {
  const cart = { shopId: 's', shopName: 'x', lines: [{ productId: 'a', shopId: 's', name: 'a', priceDzd: 100, quantity: 2 }] }
  expect(setQuantity(cart, 'a', 0).lines).toHaveLength(0)
})
```

- [ ] **Étape 2 : Lancer, voir échouer**

Run : `npm test -- cart`
Attendu : FAIL - module inexistant.

- [ ] **Étape 3 : Implémenter `lib/cart.ts`**

Fonctions pures sauf `loadCart` / `saveCart` (localStorage, retournent `null` proprement si JSON invalide ou absent).

- [ ] **Étape 4 : Vérifier que les tests passent**

Run : `npm test -- cart`
Attendu : PASS.

- [ ] **Étape 5 : Page panier**

`app/cart/page.tsx` : liste des lignes, boutons +/-, total, bouton « Commander » vers `/checkout`. Lien retour boutique qui vide le panier.

- [ ] **Étape 6 : Commit**

```powershell
git add -A
git commit -m "feat(client): panier"
```

---

### Task 6: Adresse de livraison et carte

> **Fait le 20/12/2026, avec MapTiler par défaut** (Momo a une clé). Écarts : `MapProvider` couvre la carte et le géocodage (aller et inverse) ; **MapTiler n'a pas d'API d'itinéraires publique** (offre entreprise en bêta), donc la tâche 13 utilise **OpenRouteService** pour les itinéraires (choix de Momo, 20/12/2026). `useGeolocation().request()` renvoie une promesse (`LatLng | null`) ; un clic sur la carte ou « Ma position » remplit l'adresse par géocodage inverse, avec un libellé de secours « Point choisi sur la carte (lat, lng) » ; recherche à partir de 3 caractères ; `lib/config.ts` donne le centre par défaut (Alger). La carte n'est pas encore visible dans une page : elle arrive au paiement (tâche 7).

**Fichiers :**
- Créer : `components/map/MapView.tsx`, `components/map/AddressPicker.tsx`, `lib/geo/provider.ts`, `lib/geo/geocode.ts`, `tests/unit/map-provider.test.ts`, `hooks/useGeolocation.ts`, `tests/unit/geocode.test.ts`, `tests/unit/address-picker.test.tsx`, `tests/unit/map-view.test.tsx`

**Interfaces :**
- Produit :

```ts
export type Place = { label: string; lat: number; lng: number }
export async function searchAddress(query: string): Promise<Place[]>   // via getMapProvider().geocodeUrl(query), résultats limités à l'Algérie (country=dz)

// lib/geo/provider.ts
export type MapProviderName = 'stadia' | 'maptiler'
export type MapProvider = {
  name: MapProviderName
  styleUrl: string                                   // style vectoriel MapLibre (avec la clé)
  geocodeUrl(query: string, focus?: LatLng): string  // limité à country=dz, langue fr
  parseGeocode(json: unknown): Place[]
  routeRequest(from: LatLng, to: LatLng): { url: string; init?: RequestInit }
  parseRoute(json: unknown): RouteResult | null      // RouteResult défini tâche 13
  attribution: string
}
export function getMapProvider(env?: Record<string, string | undefined>): MapProvider
// stadia   : tuiles + géocodage (Pelias) + itinéraires (Valhalla) avec une seule clé
// maptiler : tuiles + géocodage ; itinéraires via Stadia ou OpenRouteService (NEXT_PUBLIC_ROUTING_PROVIDER)
export function useGeolocation(): { position: LatLng | null; error: string | null; request: () => void }
// MapView: composant client
export function MapView(props: {
  center: LatLng
  markers: Array<LatLng & { label: string }>
  route?: GeoJSON.FeatureCollection | null
  onMapClick?: (p: LatLng) => void
  className?: string
}): JSX.Element
// AddressPicker: contrôlé
export function AddressPicker(props: {
  value: { address: string; lat: number; lng: number } | null
  onChange: (v: { address: string; lat: number; lng: number }) => void
}): JSX.Element
```

- [ ] **Étape 1 : Écrire les tests qui échouent**

`tests/unit/geocode.test.ts` : mock de `fetch` renvoyant deux features GeoJSON du fournisseur → `searchAddress('boulangerie')` renvoie `[{ label, lat, lng }]` avec les coordonnées `[lng, lat]` correctement inversées.

`tests/unit/map-provider.test.ts` : `getMapProvider({ NEXT_PUBLIC_MAP_PROVIDER: 'stadia', NEXT_PUBLIC_MAP_API_KEY: 'k' })` renvoie un `styleUrl` et une `geocodeUrl` contenant la clé et `dz` ; `maptiler` idem ; fournisseur inconnu ou clé absente → erreur explicite (« Clé de carte manquante ») ; aucune URL ne contient `tile.openstreetmap.org`, `photon.komoot.io` ni `router.project-osrm.org`.

`tests/unit/address-picker.test.tsx` (point de vigilance 1) :

```tsx
it("affiche la saisie manuelle si la géolocalisation est refusée", async () => {
  vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition: (_ok, err) => err({ code: 1, message: 'denied' }) } })
  render(<AddressPicker value={null} onChange={vi.fn()} />)
  await userEvent.click(screen.getByRole('button', { name: 'Ma position' }))
  expect(screen.getByPlaceholderText("Saisir l'adresse")).toBeInTheDocument()
  expect(screen.getByText(/géolocalisation.*refus/i)).toBeInTheDocument()
})
```

`tests/unit/map-view.test.tsx` : `maplibre-gl` mocké - vérifie qu'un marqueur est ajouté pour chaque entrée de `markers` et que le clic carte appelle `onMapClick` avec `{ lat, lng }`.

- [ ] **Étape 2 : Lancer, voir échouer**

Run : `npm test -- geocode address map provider`
Attendu : FAIL.

- [ ] **Étape 3 : Implémenter**

- `provider.ts` : les deux fournisseurs, choisis par `NEXT_PUBLIC_MAP_PROVIDER`. Lire la doc du fournisseur au moment d'écrire l'adaptateur (formats d'URL et de réponse).
- `geocode.ts` : `getMapProvider().geocodeUrl(query, focus)` puis `parseGeocode`, label `properties.label ?? [name, street, city].filter(Boolean).join(', ')`, retour `[]` si réseau en erreur (jamais d'exception qui casse l'UI). Les adresses algériennes sont souvent imprécises : la sélection sur carte reste toujours possible et un champ « Indications pour le livreur » (repère, étage) accompagne l'adresse.
- `useGeolocation.ts` : `navigator.geolocation.getCurrentPosition` avec messages d'erreur français selon `code` (1 refusé, 2 indisponible, 3 délai dépassé).
- `MapView.tsx` : `'use client'`, initialise `maplibre-gl` dans un `useEffect`, style `getMapProvider().styleUrl`, attribution du fournisseur + OpenStreetMap affichée, centre par défaut Alger (`NEXT_PUBLIC_DEFAULT_LAT/LNG`).
- `AddressPicker.tsx` : champ de recherche debounce 300 ms → liste de résultats cliquables, bouton « Ma position », carte cliquable pour replacer le pin. Si géolocalisation refusée : garde la saisie manuelle et affiche le message, ne bloque rien.

- [ ] **Étape 4 : Vérifier que tout passe**

Run : `npm test`
Attendu : PASS.

- [ ] **Étape 5 : Commit**

```powershell
git add -A
git commit -m "feat(client): sélection d'adresse et carte"
```

---

### Task 7: Création de commande

> **Fait le 20/12/2026**, appliqué au projet de dev. Ajouts : 16 tests pgTAP (verts en local et sur le projet distant) (`supabase/tests/create_order_test.sql`) ; doublons regroupés ; quantité entière 1–99 ; 50 lignes maximum ; adresse dans la zone Algérie (lat 18,9–37,2, lng −8,7–12) ; une boutique ne commande pas chez elle-même ; code tiré de `gen_random_uuid()` (pas besoin de pgcrypto) ; frais lus côté serveur (`lib/queries/settings.ts`) pour l'affichage ; `/checkout` et `/orders` protégés par le proxy (connexion requise) ; champ « Indications pour le livreur » (notes).

**Fichiers :**
- Créer : `supabase/migrations/0004_create_order.sql`, `app/checkout/page.tsx`, `lib/orders/create-order.ts`, `tests/db/create-order.test.ts`

**Interfaces :**
- Consomme : `AddressPicker` (tâche 6), `loadCart` (tâche 5).
- Produit :

```ts
// server action
export async function createOrder(input: {
  shopId: string
  items: Array<{ productId: string; quantity: number }>
  address: string; lat: number; lng: number; notes?: string
}): Promise<{ orderId: string } | { error: string }>
```

- Produit : RPC Postgres :

```sql
create function create_order(
  p_shop_id uuid, p_items jsonb, p_address text,
  p_lat float8, p_lng float8, p_notes text default null
) returns orders
```

Règles dans la fonction (`security definer`) : boutique active et ouverte, chaque produit appartient à la boutique et `is_available`, quantité entière ≥ 1, prix relus en base (jamais ceux du client), `delivery_fee_dzd` et `platform_commission_pct` lus dans `platform_settings`, **partage calculé et figé** (`shop_amount_dzd`, `driver_amount_dzd`, `platform_amount_dzd`, règle des contraintes globales), code 4 chiffres aléatoire (`gen_random_bytes`, pas `random()`) inséré dans `delivery_codes`, insertion `orders` + `order_items` (instantané nom/prix) dans la même transaction.

- Produit : `lib/orders/split.ts` :

```ts
export type Split = { shopDzd: number; driverDzd: number; platformDzd: number; totalDzd: number }
export function computeSplit(subtotalDzd: number, deliveryFeeDzd: number, commissionPct: number): Split
```

Test unitaire `tests/unit/split.test.ts` : `computeSplit(1000, 200, 0)` → `{ shopDzd: 1000, driverDzd: 200, platformDzd: 0, totalDzd: 1200 }` ; `computeSplit(1000, 200, 5)` → `shopDzd 950, platformDzd 50` ; la somme des trois parts vaut toujours le total (arrondi au dinar).

- [ ] **Étape 1 : Écrire les tests d'intégration qui échouent**

`tests/db/create-order.test.ts` (4 cas) :

```ts
it('crée la commande avec les prix de la base, pas du client', async () => { /* panier avec prix falsifié 1 centime → total = prix réel + frais */ })
it('refuse une boutique fermée', async () => { /* is_open=false → error non nul */ })
it('refuse un produit d'une autre boutique', async () => { /* error non nul */ })
it('rejette un produit rendu indisponible entre-temps', async () => { /* is_available=false → error non nul */ })
```

Cas 1 : après création, `orders.total_dzd === products.price_dzd + 200` (frais lus dans `platform_settings`), `shop_amount_dzd === subtotal_dzd`, `driver_amount_dzd === 200`, et `delivery_codes.code` matche `/^\d{4}$/`.

- [ ] **Étape 2 : Lancer, voir échouer**

Run : `npm run test:db -- create-order`
Attendu : FAIL - fonction `create_order` inexistante.

- [ ] **Étape 3 : Écrire la migration `0004_create_order.sql`**

`create_order` en `security definer set search_path = public`, `revoke all on function ... from public; grant execute ... to authenticated;`. Lever une exception avec un message français clair (`raise exception 'Boutique fermée'`).

- [ ] **Étape 4 : Relancer, vérifier que ça passe**

Run : `npm run test:db -- create-order`
Attendu : PASS (4 tests).

- [ ] **Étape 5 : Page checkout + server action**

`lib/orders/create-order.ts` (`'use server'`) valide l'entrée avec Zod (adresse non vide, lat/lng bornes), appelle la RPC, `revalidatePath`, renvoie `{ orderId }`. `app/checkout/page.tsx` : récap panier, `AddressPicker`, notes, bouton « Commander ». En succès : vide le panier et redirige vers `/orders/[orderId]`.

- [ ] **Étape 6 : Commit**

```powershell
git add -A
git commit -m "feat: création de commande atomique avec validation serveur"
```

---

### Task 8: Suivi client

> **Fait le 20/12/2026.** Écarts : l'étape « En préparation » s'appelle « Prête » (statut `ready`) ; la frise est remplacée par un message (« Commande annulée » avec le motif, ou « Livraison impossible ») ; la lecture passe par `lib/queries/orders.ts` (`getOrderDetail`, testable sans réseau, identifiant non UUID → 404) ; le code de livraison n'est demandé à la base que pour le client de la commande et disparaît une fois la commande terminée ; heure affichée en `Africa/Algiers`. La page se rafraîchit à la main pour l'instant : le temps réel arrive en tâche 14.

**Fichiers :**
- Créer : `components/orders/OrderTimeline.tsx`, `components/orders/OrderStatusBadge.tsx`, `app/orders/[orderId]/page.tsx`, `tests/unit/order-timeline.test.tsx`

**Interfaces :**
- Produit : `OrderTimeline({ status }: { status: OrderStatus })` - étapes françaises : « Commande envoyée », « Acceptée par la boutique », « En préparation », « Livreur en route », « Récupérée », « Livrée ». `OrderStatusBadge({ status })` : libellé français + couleur.
- La page `/orders/[orderId]` : server component, `requireRole('client')`, lit la commande et son code (RLS), `notFound()` si invisible, affiche le code à 4 chiffres en gros, le récap et le total.

- [ ] **Étape 1 : Écrire les tests qui échouent**

```tsx
it('marque les étapes franchies selon le statut', () => {
  render(<OrderTimeline status="assigned" />)
  expect(screen.getByText('En préparation')).toHaveClass('done')
  expect(screen.getByText('Livreur en route')).toHaveClass('done')
  expect(screen.getByText('Récupérée')).not.toHaveClass('done')
})
it('affiche Annulée pour cancelled', () => {
  render(<OrderStatusBadge status="cancelled" />)
  expect(screen.getByText('Annulée')).toBeInTheDocument()
})
```

- [ ] **Étape 2 : Lancer, voir échouer** - Run : `npm test -- order-timeline`. Attendu : FAIL.
- [ ] **Étape 3 : Implémenter les composants et la page.**
- [ ] **Étape 4 : Vérifier** - Run : `npm test`. Attendu : PASS.
- [ ] **Étape 5 : Commit**

```powershell
git add -A
git commit -m "feat(client): suivi de commande"
```

---

### Task 9: Espace boutique - inscription et catalogue

> **Fait le 20/12/2026 sur le PC de Momo** (Node 26.15.1 : Node 22.14 ne fait plus tourner Vitest 5). Migration `0006_product_images` appliquée sur `livraisent-dev` : bucket public `products` (JPEG / PNG / WebP, 2 Mo), écriture seulement dans le dossier `{shop_id}/` d'une boutique active (`private.owns_shop_folder`), test pgTAP `supabase/tests/product_images_test.sql` (shim local complété avec un `storage` minimal). Écarts : `/boutique` accepte aussi un compte client et lui montre le formulaire « Ouvrir ma boutique » (register_shop) ; actions en plus `updateShopSettings` et `setShopOpen` ; `updateProduct` accepte aussi une nouvelle photo ; supprimer un produit garde l'instantané des commandes passées (`product_id` passe à null) ; `bodySizeLimit` des Server Actions à 3 Mo ; lien « Vous êtes commerçant ? » en bas de l'accueil. Le tableau de bord affiche le nombre de commandes en attente, la page des commandes arrive en tâche 10.

**Fichiers :**
- Créer : `app/boutique/page.tsx`, `app/boutique/products/page.tsx`, `app/boutique/settings/page.tsx`, `app/actions/shop.ts`, `components/shop/ProductForm.tsx`, `tests/unit/shop-actions.test.ts`

**Interfaces :**
- Consomme : `requireRole('boutique')` (tâche 3), `register_shop` (tâche 3).
- Produit :

```ts
// app/actions/shop.ts ('use server')
export async function registerShop(input: { name: string; address: string; lat: number; lng: number; phone: string }): Promise<{ error?: string }>
export async function createProduct(input: { name: string; description?: string; priceDzd: number; image?: File }): Promise<{ error?: string }>
export async function updateProduct(id: string, input: { name?: string; description?: string; priceDzd?: number; isAvailable?: boolean }): Promise<{ error?: string }>
export async function deleteProduct(id: string): Promise<{ error?: string }>
```

- [ ] **Étape 1 : Écrire les tests qui échouent**

`tests/unit/shop-actions.test.ts` (Supabase server client mocké) :
- `createProduct` refuse `priceDzd <= 0` et un nom vide (message français).
- `createProduct` insère bien `shop_id` = boutique de l'utilisateur connecté.
- `updateProduct` d'un produit d'une autre boutique renvoie une erreur (le mock RLS renvoie 0 ligne).

- [ ] **Étape 2 : Lancer, voir échouer** - Run : `npm test -- shop-actions`. Attendu : FAIL.
- [ ] **Étape 3 : Implémenter**

Actions avec validation Zod. Upload d'image dans le bucket Storage `products` (public en lecture), chemin `{shop_id}/{uuid}.{ext}`. Pages : dashboard boutique (statut, lien commandes), liste produits avec formulaire d'ajout/édition, réglages (nom, adresse, ouvert/fermé via `is_open`).

- [ ] **Étape 4 : Vérifier** - Run : `npm test`. Attendu : PASS.
- [ ] **Étape 5 : Commit**

```powershell
git add -A
git commit -m "feat(boutique): inscription et gestion du catalogue"
```

---

### Task 9b: Interfaces par rôle (ajoutée le 20/12/2026 à la demande de Momo)

> **Fait le 20/12/2026.** Une seule app ; après la connexion, tout change selon le rôle.
> - `lib/auth/roles.ts` : accueil par rôle (client `/`, boutique `/boutique`, livreur `/livreur`, admin `/admin`), `postLoginPath` (page demandée si le rôle y a droit, sinon son accueil ; un client peut entrer dans `/boutique` et `/livreur` pour s'inscrire), menu et nom de chaque espace. Tests `tests/unit/roles.test.ts`.
> - `signIn` redirige vers l'espace du rôle ; le proxy renvoie une boutique, un livreur ou un admin qui ouvre `/` vers son accueil.
> - Barre du haut commune `components/layout/AppHeader.tsx` (menu du rôle, nom, déconnexion ; connexion / inscription pour un visiteur) ; elle pose `data-role`, qui choisit la palette.
> - **Couleurs, règle 60-30-10** (skill ui-ux-pro-max) dans `app/globals.css`, jetons Tailwind `surface` (60 % fond), `brand` / `link` (30 % barre, menu, liens), `accent` (10 % boutons d'action) : client orange + bleu, boutique bleu + vert, livreur ardoise + orange, admin neutre + violet (pas de palette admin dans ui-ux-pro-max : choix par défaut). Contraste ≥ 4,5:1. Les badges de statut de commande gardent leurs couleurs de sens (succès, alerte).
> - `/livreur` et `/admin` existent comme pages d'accueil provisoires (contenu aux tâches 11 et 16).
> - Pour un nouvel écran : utiliser `bg-accent text-accent-fg` pour l'action principale, `text-link` pour les liens, jamais de couleur de marque en dur.

---

### Task 10: Espace boutique - commandes entrantes

> **Fait le 20/12/2026 sur le PC de Momo.** Migration `20261220205110_0007_shop_order_transitions.sql` appliquée sur livraisent-dev : `shop_accept_order`, `shop_mark_ready`, `shop_reject_order` (motif obligatoire, `cancelled_by = boutique`), toutes en security definer via `private.lock_shop_order` (commande de sa boutique, verrouillée). Aucune modification directe des commandes (42501). Tests pgTAP `supabase/tests/shop_transitions_test.sql`, vérifiés sur la base de dev dans une transaction annulée. Page `/boutique/orders` : à accepter, en préparation, prêtes ou en livraison, terminées du jour (minuit heure d'Alger), part de la boutique mise en avant, bouton Actualiser en attendant le temps réel (tâche 14). Actions `app/actions/shop-orders.ts`, machine à états `lib/orders/state-machine.ts`.

**Fichiers :**
- Créer : `lib/orders/state-machine.ts`, `app/boutique/orders/page.tsx`, `supabase/migrations/0005_shop_order_transitions.sql`, `tests/unit/state-machine.test.ts`, `tests/db/shop-transitions.test.ts`

**Interfaces :**
- Produit :

```ts
export type TransitionActor = 'client' | 'boutique' | 'livreur' | 'admin'
export function canTransition(from: OrderStatus, to: OrderStatus, actor: TransitionActor): boolean
```

Transitions autorisées : client `pending → cancelled` ; boutique `pending → accepted`, **`pending → cancelled` (refus, motif obligatoire)**, `accepted → cancelled` (rupture, motif obligatoire), `accepted → ready`, `ready → cancelled` ; livreur `ready → assigned` (via RPC), `assigned → picked_up`, `picked_up → delivered`, `picked_up → failed` ; admin `* → cancelled`.

- Produit : RPC `shop_accept_order(p_order_id uuid) returns orders`, `shop_mark_ready(p_order_id uuid) returns orders` et `shop_reject_order(p_order_id uuid, p_reason text) returns orders` (motif non vide, remplit `cancel_reason` et `cancelled_by = 'boutique'`, notifie le client en tâche 15) - vérifient que l'appelant est bien le propriétaire de la boutique de la commande et que le statut courant est valide, sinon exception française.

- [ ] **Étape 1 : Écrire les tests qui échouent**

Unitaires :

```ts
it('pending → accepted seulement par la boutique', () => {
  expect(canTransition('pending', 'accepted', 'boutique')).toBe(true)
  expect(canTransition('pending', 'accepted', 'client')).toBe(false)
})
it('livrée est terminale', () => {
  expect(canTransition('delivered', 'cancelled', 'admin')).toBe(false)
})
```

```ts
it('la boutique peut refuser une commande en attente, avec motif', () => {
  expect(canTransition('pending', 'cancelled', 'boutique')).toBe(true)
})
```

Intégration : une autre boutique que celle de la commande ne peut pas l'accepter (`error` non nul) ; le client non plus ; `shop_reject_order` avec motif vide → erreur ; avec motif → statut `cancelled`, `cancelled_by = 'boutique'`.

- [ ] **Étape 2 : Lancer, voir échouer** - Run : `npm test -- state && npm run test:db -- shop-transitions`. Attendu : FAIL.
- [ ] **Étape 3 : Implémenter** la machine à états, la migration (RPC), et la page `/boutique/orders` : commandes du jour, boutons « Accepter » et « Refuser » (pending, le refus demande un motif) puis « Prête » (accepted), affichage total, **part boutique** (`shop_amount_dzd`, ce que le livreur lui doit) et adresse client.
- [ ] **Étape 4 : Vérifier** - Run : `npm test && npm run test:db`. Attendu : PASS.
- [ ] **Étape 5 : Commit**

```powershell
git add -A
git commit -m "feat(boutique): réception et traitement des commandes"
```

---

### Task 11: Espace livreur - inscription et disponibilité

> **Fait le 20/12/2026 sur le PC de Momo.** Pas de nouvelle migration : `register_driver` (0004) et les droits RLS de `driver_profiles` (0002) suffisaient, vérifiés sur livraisent-dev (inscription → rôle livreur, une seule fois ; mise à jour de sa propre ligne seulement ; `is_active` non modifiable ; compte suspendu → 0 ligne). Moto ajoutée aux véhicules (`lib/driver/vehicles.ts`, comme la contrainte en base). `startHeartbeat(driverId, { immediate })` : position toutes les 30 s, une première tout de suite au passage en ligne. Page `/livreur` : inscription pour un client, sinon interrupteur « En ligne » et stats du jour (livrées, gains, en cours).

**Fichiers :**
- Créer : `app/livreur/page.tsx`, `app/actions/driver.ts`, `lib/geo/heartbeat.ts`, `supabase/migrations/0006_driver.sql`, `tests/unit/heartbeat.test.ts`

**Interfaces :**
- Produit :

```ts
// app/actions/driver.ts ('use server')
export async function registerDriver(input: { vehicleType: 'vélo' | 'scooter' | 'voiture' }): Promise<{ error?: string }>
export async function setOnline(online: boolean): Promise<{ error?: string }>
// lib/geo/heartbeat.ts
export function startHeartbeat(): () => void   // retourne stop()
```

`startHeartbeat` : si en ligne, toutes les 30 s, `getCurrentPosition` puis update `driver_profiles.current_lat/lng/last_seen_at`. Si la position échoue, on n'interrompt pas le heartbeat (le livreur reste en ligne).

- [ ] **Étape 1 : Écrire les tests qui échouent**

`tests/unit/heartbeat.test.ts` avec `vi.useFakeTimers()` : après `startHeartbeat()`, avancer de 30 s appelle `getCurrentPosition` une fois et met à jour la ligne du livreur (mock) ; `stop()` empêche les appels suivants ; une erreur de géoloc n'arrête pas les ticks suivants.

- [ ] **Étape 2 : Lancer, voir échouer** - Run : `npm test -- heartbeat`. Attendu : FAIL.
- [ ] **Étape 3 : Implémenter** la page livreur (inscription si pas encore livreur, interrupteur « En ligne », stats du jour), les actions et le heartbeat.
- [ ] **Étape 4 : Vérifier** - Run : `npm test`. Attendu : PASS.
- [ ] **Étape 5 : Commit**

```powershell
git add -A
git commit -m "feat(livreur): inscription et disponibilité"
```

---

### Task 12: Espace livreur - accepter une course

> **Fait le 20/12/2026 sur le PC de Momo.** Migration `20261220210549_0008_driver_accept.sql` appliquée sur livraisent-dev. En plus du plan : le livreur doit être **en ligne**, et il ne peut avoir **qu'une course à la fois** (« Terminez d'abord votre course en cours »), car il encaisse et remet l'argent course par course. Vérifié sur la base de dev (client refusé, hors ligne refusé, commande pas prête refusée, un seul gagnant, la course prise disparaît pour les autres). Tests pgTAP `supabase/tests/driver_accept_test.sql` (la vraie simultanée n'est pas rejouable via SQL unique : l'UPDATE conditionnel la garantit). `acceptCourse` est dans `app/actions/driver.ts` (server action) plutôt que `lib/orders/driver-accept.ts`. Page `/livreur/offers` : courses triées par distance de la boutique, gain, trajet, montant à encaisser et à remettre ; après acceptation → `/orders/[id]` en attendant l'écran de course de la tâche 13.

**Fichiers :**
- Créer : `supabase/migrations/0007_driver_accept.sql`, `lib/orders/driver-accept.ts`, `app/livreur/offers/page.tsx`, `tests/db/driver-accept.test.ts`

**Interfaces :**
- Produit : RPC `driver_accept_order(p_order_id uuid) returns orders` :

```sql
update orders
   set driver_id = auth.uid(), status = 'assigned', assigned_at = now()
 where id = p_order_id and driver_id is null and status = 'ready'
returning *;
-- si aucune ligne : raise exception 'Course déjà prise'
```

Vérifie aussi que l'appelant a le rôle `livreur`. La fonction crée une ligne `order_tracking` vide de position ? Non : `order_tracking` est rempli dès le premier envoi GPS (tâche 13).

- `lib/orders/driver-accept.ts` :

```ts
export async function acceptCourse(orderId: string): Promise<{ ok: true } | { ok: false; error: string }>
```

- [ ] **Étape 1 : Écrire le test d'intégration qui échoue**

```ts
it('deux livreurs qui acceptent en même temps : un seul gagne', async () => {
  const order = await createReadyOrder()          // helper : commande prête sans livreur
  const d1 = await createTestUser('livreur')
  const d2 = await createTestUser('livreur')
  const [r1, r2] = await Promise.all([
    d1.client.rpc('driver_accept_order', { p_order_id: order.id }),
    d2.client.rpc('driver_accept_order', { p_order_id: order.id }),
  ])
  const wins = [r1, r2].filter(r => !r.error)
  expect(wins).toHaveLength(1)
  const final = await serviceClient().from('orders').select('driver_id').eq('id', order.id).single()
  expect([d1.id, d2.id]).toContain(final.data!.driver_id)
})
```

- [ ] **Étape 2 : Lancer, voir échouer** - Run : `npm run test:db -- driver-accept`. Attendu : FAIL - RPC inexistante.
- [ ] **Étape 3 : Écrire la migration.** `security definer`, vérifie le rôle, l'UPDATE conditionnel suffit pour l'atomicité (verrou de ligne).
- [ ] **Étape 4 : Relancer, vérifier que ça passe** - Run : `npm run test:db -- driver-accept`. Attendu : PASS - exactement un gagnant.
- [ ] **Étape 5 : Page `/livreur/offers`** : liste des commandes `ready` sans livreur (RLS), distance boutique→client si positions connues, bouton « Accepter » qui appelle `acceptCourse`, message « Course déjà prise » en cas d'échec.
- [ ] **Étape 6 : Commit**

```powershell
git add -A
git commit -m "feat(livreur): acceptation atomique des courses"
```

---

### Task 13: Espace livreur - la course (GPS, livraison, encaissement)

> **Fait le 20/12/2026 sur le PC de Momo.** Migration `20261220211343_0009_delivery.sql` appliquée sur livraisent-dev (`mark_picked_up`, `confirm_delivery` en jsonb, `private.lock_driver_order`). Vérifié sur la base de dev : autre livreur refusé, livreur sans accès aux codes, pas de livraison avant récupération, compteur 4→0 puis blocage même avec le bon code, essais bien enregistrés, bon code → livrée avec montant reçu, plus de position après livraison. Tests pgTAP `supabase/tests/delivery_test.sql`. **Itinéraires : `api.openrouteservice.org` renvoie 410 depuis le 24/11/2026**, le service est maintenant sur `https://api.heigit.org/openrouteservice/v2/directions/{profil}/geojson` (même clé, même en-tête `Authorization`) ; testé avec la vraie clé (Alger centre → Bab Ezzouar : 13 km, 15 min). `lib/geo/ors.ts` (serveur, cache 30 s) derrière `POST /api/route`. `startPositionSender(orderId, driverId, opts)` : le driver_id est requis par order_tracking. Écran `/livreur/course/[orderId]` : carte (vous, boutique, client), itinéraire vers l'étape suivante rafraîchi toutes les 30 s, lien Google Maps, bouton « J'ai récupéré la commande », formulaire code + montant reçu avec essais restants, récap d'argent, Wake Lock et bandeau « Gardez l'écran allumé ».

> **Itinéraires : OpenRouteService** (choix de Momo). `POST https://api.heigit.org/openrouteservice/v2/directions/{profil}/geojson` (ancienne adresse api.openrouteservice.org fermée le 24/11/2026), en-tête `Authorization: <clé>`, corps `{ "coordinates": [[lng, lat], [lng, lat]] }`, réponse GeoJSON : `features[0].geometry` (LineString) et `features[0].properties.summary.distance` (m) / `.duration` (s). Profil `driving-car` pour moto, scooter et voiture, `cycling-regular` pour vélo. La clé reste côté serveur (`ORS_API_KEY`) : `getRoute` appelle la route Next `app/api/route/route.ts` (connexion requise, coordonnées validées par Zod), qui appelle ORS. Le quota gratuit est journalier : rafraîchir l'ETA toutes les 30 s seulement pendant une course, et mettre en cache 30 s par couple de points. Ajouter `app/api/route/route.ts` et `tests/unit/route-api.test.ts` aux fichiers ci-dessous.

**Fichiers :**
- Créer : `lib/geo/route.ts`, `lib/geo/position-sender.ts`, `components/map/DriverCourseMap.tsx`, `app/livreur/course/[orderId]/page.tsx`, `supabase/migrations/0008_delivery.sql`, `tests/unit/position-sender.test.ts`, `tests/unit/route.test.ts`, `tests/db/delivery.test.ts`

**Interfaces :**
- Produit :

```ts
// lib/geo/route.ts
export type RouteResult = { distanceMeters: number; durationSeconds: number; geometry: GeoJSON.LineString }
export async function getRoute(from: LatLng, to: LatLng): Promise<RouteResult | null>
// via getMapProvider().routeRequest / parseRoute (tâche 6), profil moto/voiture

// lib/geo/position-sender.ts
export function startPositionSender(orderId: string): () => void
```

`startPositionSender(orderId, source = defaultPositionSource())` : la source de positions est injectable (`lib/geo/position-source.ts`, interface `PositionSource = { watch(cb: (p: LatLng) => void, onError: (e: string) => void): () => void }`). Dans le navigateur : `navigator.geolocation.watchPosition`. Dans l'app Capacitor (tâche 18) : le plugin de géolocalisation en arrière-plan. Ensuite : 5 s de throttle, upsert `order_tracking` (`order_id`, `driver_id`, `lat`, `lng`, `updated_at`), et si `navigator.onLine === false` ou envoi en échec, empile dans `localStorage['livraisent.posqueue.' + orderId]` ; au retour de l'événement `online`, vide la file dans l'ordre.

- Produit : RPC `mark_picked_up(p_order_id uuid) returns orders` et `confirm_delivery(p_order_id uuid, p_code text, p_cash_received_dzd int) returns jsonb` - vérifie que l'appelant est le livreur assigné, puis le code dans `delivery_codes`, et en cas de succès enregistre `delivered_at` + `cash_received_dzd`.

**Limite d'essais :** si `locked_at` est non nul → `{ ok: false, error: 'Code bloqué, contactez le support' }`. Mauvais code → `failed_attempts + 1`, et à `delivery_code_max_attempts` (5) on pose `locked_at = now()` ; réponse `{ ok: false, error: 'Code incorrect', remaining: n }`. **Attention :** ne pas utiliser `raise exception` pour un mauvais code, sinon la transaction est annulée et le compteur n'augmente jamais. Succès → `{ ok: true, order: ... }`. Déblocage : `admin_unlock_delivery_code(p_order_id)` (tâche 16) remet le compteur à 0.

- [ ] **Étape 1 : Écrire les tests qui échouent**

`tests/unit/position-sender.test.ts` (point de vigilance 2) :

```ts
it('met les positions en file hors ligne et les renvoie à la reconnexion', async () => {
  // navigator.onLine = false (mock), watchPosition émet une position
  // → upsert non appelé, localStorage contient 1 entrée
  // → navigator.onLine = true, window.dispatchEvent(new Event('online'))
  // → upsert appelé avec la position en attente, file vidée
})
```

`tests/unit/route.test.ts` : mock de la réponse du fournisseur d'itinéraires → `getRoute` renvoie `distanceMeters`, `durationSeconds`, `geometry` ; en cas d'erreur réseau renvoie `null`.

`tests/db/delivery.test.ts` :

```ts
it('bloque le code après 5 essais ratés, même avec le bon code ensuite', async () => {
  // 5 × confirm_delivery(order, '0000', 1200) → ok false, remaining 4..0
  // delivery_codes.failed_attempts = 5 (lu en service role) et locked_at non nul
  // confirm_delivery(order, bonCode, 1200) → ok false, 'Code bloqué'
})
it('confirm_delivery avec mauvais code échoue, avec bon code passe', async () => {
  // commande assignée + delivery_codes.code = '1234'
  // livreur : confirm_delivery(order, '9999', 1000) → ok false, 'Code incorrect', remaining 4
  // livreur : confirm_delivery(order, '1234', 1000) → ok true, status 'delivered', cash_received_dzd 1000
})
it('le livreur ne peut pas lire delivery_codes', async () => {
  const res = await driver.client.from('delivery_codes').select().eq('order_id', order.id)
  expect(res.data).toEqual([])
})
```

- [ ] **Étape 2 : Lancer, voir échouer** - Run : `npm test -- position route && npm run test:db -- delivery`. Attendu : FAIL.
- [ ] **Étape 3 : Implémenter** `route.ts`, `position-sender.ts`, la migration `0008`, et la page course : carte avec itinéraire boutique→client, boutons « Récupérée », « Livré » (saisie code + montant reçu, essais restants affichés), récap d'argent : « À encaisser : total », « À remettre à la boutique : part boutique », « Votre part : frais de livraison ». Dans le navigateur, la position n'est envoyée que tant que la page est ouverte et l'écran allumé : afficher un bandeau « Gardez l'écran allumé ou utilisez l'app Android Livraisent » (Wake Lock API si dispo).
- [ ] **Étape 4 : Vérifier** - Run : `npm test && npm run test:db`. Attendu : PASS.
- [ ] **Étape 5 : Commit**

```powershell
git add -A
git commit -m "feat(livreur): course avec GPS, livraison et encaissement"
```

---

### Task 14: Temps réel (carte live)

> **Fait le 20/12/2026 sur le PC de Momo.** Migration `20261220212838_0010_realtime.sql` appliquée sur livraisent-dev : `orders` et `order_tracking` ajoutées à la publication `supabase_realtime` (elle était vide). Realtime applique la RLS de l'abonné : chacun ne reçoit que ses commandes. `useOrderLive(orderId, initialOrder, initialPosition)` part des données du serveur (pas de requête en plus). Client : `components/orders/LiveOrderTracking.tsx` (carte et heure d'arrivée seulement quand un livreur est en route ; changement de statut → `router.refresh()` pour mettre à jour le reste de la page, dont le code de livraison). Boutique : `components/shop/ShopOrdersLive.tsx` recharge la liste à chaque changement (regroupé sur 1 s) et affiche une notification si le navigateur l'autorise déjà (les notifications push complètes sont la tâche 15). Pas testé de bout en bout avec deux comptes connectés : à vérifier par Momo.

**Fichiers :**
- Créer : `hooks/useOrderLive.ts`, `components/map/DeliveryTracker.tsx`, `tests/unit/use-order-live.test.tsx`
- Modifier : `app/orders/[orderId]/page.tsx`, `app/boutique/orders/page.tsx`

**Interfaces :**
- Produit :

```ts
export function useOrderLive(orderId: string): {
  order: Order | null
  driverPosition: { lat: number; lng: number; updatedAt: string } | null
}
```

S'abonne à `postgres_changes` sur `orders` (`id=eq.orderId`) et `order_tracking` (`order_id=eq.orderId`), se désabonne au démontage. `Order` = ligne `orders` + `items: OrderItem[]`.

- `DeliveryTracker({ orderId })` : carte avec la boutique, l'adresse client et le livreur ; si `updatedAt` a plus de 2 min, affiche « Position il y a X min » au lieu du badge « En direct » (point de vigilance 5) ; ETA via `getRoute` rafraîchi toutes les 30 s.

- [ ] **Étape 1 : Écrire les tests qui échouent**

```tsx
it('met à jour la commande à la réception dun changement', async () => {
  // mock supabase.channel().on().subscribe() qui capture les callbacks
  const { result } = renderHook(() => useOrderLive('o1'))
  act(() => channelEmit('postgres_changes', { new: { id: 'o1', status: 'accepted' } }))
  expect(result.current.order?.status).toBe('accepted')
})
it('affiche une position périmée au-delà de 2 minutes', () => {
  // updatedAt = il y a 5 min → texte /Position il y a .* min/
})
```

- [ ] **Étape 2 : Lancer, voir échouer** - Run : `npm test -- use-order-live`. Attendu : FAIL.
- [ ] **Étape 3 : Implémenter** le hook, le tracker, et remplacer le placeholder de suivi dans les pages client/boutique.
- [ ] **Étape 4 : Vérifier** - Run : `npm test`. Attendu : PASS.
- [ ] **Étape 5 : Commit**

```powershell
git add -A
git commit -m "feat: suivi temps réel de la commande et du livreur"
```

---

### Task 15: Notifications Web Push

> **Code fait le 20/12/2026 sur le PC de Momo, pas encore actif.** Il manque dans `.env.local` : les clés VAPID (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`) et `SUPABASE_SERVICE_ROLE_KEY` de livraisent-dev. Sans elles, rien n'est envoyé et le bouton n'apparaît pas (l'app marche normalement). Pas de migration : les policies de `push_subscriptions` existaient (0002). web-push 4 est en ESM : imports nommés (`sendNotification`, `setVapidDetails`), pas d'import par défaut. Envois dans `after()` via `lib/notifications/later.ts` → `notifyOrderEvent` (`lib/notifications/order-events.ts`, textes testés) ; en plus du plan : « picked_up » → client (« Préparez X DA en espèces et votre code »). Livreurs prévenus d'une course prête : en ligne, vus il y a moins de 10 min, à moins de 15 km de la boutique (ou position inconnue). Bouton `EnableNotifications` sur l'accueil boutique, l'espace livreur et la page de commande du client ; `RegisterSW` dans le layout.

**Fichiers :**
- Créer : `public/sw.js`, `app/api/push/subscribe/route.ts`, `lib/notifications/send.ts`, `supabase/migrations/0009_push.sql` (si non déjà créée en tâche 2 : policies de `push_subscriptions`), `tests/unit/push-send.test.ts`, `tests/unit/push-route.test.ts`

**Interfaces :**
- Produit :

```ts
// lib/notifications/send.ts (serveur uniquement)
export async function sendPushToUser(userId: string, payload: { title: string; body: string; url?: string }): Promise<void>
// app/api/push/subscribe/route.ts
// POST body: PushSubscriptionJSON ; réponse 204 ; 401 si non connecté
// public/sw.js
// self.addEventListener('push', ...) affiche la notification ; 'notificationclick' ouvre payload.url
```

Points de branchement : commande créée → propriétaire boutique ; acceptée → client ; refusée par la boutique → client (avec le motif) ; prête → livreurs en ligne ; assignée → client + boutique ; livrée → client + boutique.

- [ ] **Étape 1 : Écrire les tests qui échouent**

`tests/unit/push-send.test.ts` : avec `web-push` mocké - envoie à chaque abonnement du user ; un abonnement qui répond 410 est supprimé de `push_subscriptions` ; un payload contient `{ title, body, url }` JSON.

`tests/unit/push-route.test.ts` : body invalide (pas d'`endpoint`) → 400 ; non authentifié → 401 ; valide → insertion et 204.

- [ ] **Étape 2 : Lancer, voir échouer** - Run : `npm test -- push`. Attendu : FAIL.
- [ ] **Étape 3 : Implémenter**

Générer les clés : `npx web-push generate-vapid-keys` (à mettre dans `.env.local`). `send.ts` : `webpush.setVapidDetails(...)`, pour chaque subscription `webpush.sendNotification(subscription, JSON.stringify(payload))`, catch 404/410 → delete. Le service worker est enregistré par un petit composant client `components/notifications/RegisterSW.tsx` monté dans le layout ; bouton « Activer les notifications » qui appelle `Notification.requestPermission()` puis `pushManager.subscribe` et POST l'abonnement.

**iPhone / iPad :** Safari n'autorise le Web Push que si l'app est **ajoutée à l'écran d'accueil** (iOS 16.4 et plus). `lib/notifications/ios.ts` exporte `pushSupport(): 'ok' | 'ios-needs-install' | 'unsupported'` (iOS détecté via `navigator.userAgent` / `maxTouchPoints`, mode installé via `matchMedia('(display-mode: standalone)')` ou `navigator.standalone`). Si `ios-needs-install`, le bouton est remplacé par l'explication : « Sur iPhone, touchez Partager puis “Sur l'écran d'accueil”, ouvrez Livraisent depuis l'icône, puis activez les notifications. » Test `tests/unit/push-support.test.ts` : iPhone Safari non installé → `ios-needs-install` ; iPhone installé → `ok` ; Android Chrome → `ok`.

- [ ] **Étape 4 : Vérifier** - Run : `npm test`. Attendu : PASS.
- [ ] **Étape 5 : Commit**

```powershell
git add -A
git commit -m "feat: notifications push"
```

---

### Task 16: Admin minimal

> **Fait le 21/12/2026.** Fonctions `admin_set_account_active`, `admin_cancel_order`, `admin_unlock_delivery_code` et `admin_update_pricing` (migration 0015, 17 tests pgTAP), chacune refuse tout appel non admin. Page `/admin` : compteurs, commandes en cours (annuler avec motif, débloquer un code), boutiques et livreurs (désactiver / réactiver), prix de livraison et commission. Le compte admin se crée sans inscription (rôle donné en base).

**Fichiers :**
- Créer : `app/admin/page.tsx`, `app/actions/admin.ts`, `tests/unit/admin-actions.test.ts`, `tests/db/admin.test.ts`

**Interfaces :**
- Produit :

```ts
// app/actions/admin.ts ('use server')
export async function setAccountActive(profileId: string, active: boolean): Promise<{ error?: string }>
export async function adminCancelOrder(orderId: string, reason: string): Promise<{ error?: string }>
export async function adminUnlockDeliveryCode(orderId: string): Promise<{ error?: string }>   // RPC admin_unlock_delivery_code
```

`setAccountActive` : désactive le profil et, si boutique, `shops.is_active` ; si livreur, `driver_profiles.is_active`. Un utilisateur désactivé ne peut plus rien lire/écrire (policy `profiles.is_active` + `requireRole`).

- [ ] **Étape 1 : Écrire les tests qui échouent**

`tests/db/admin.test.ts` : un admin peut lire toutes les commandes ; un client ne peut pas appeler `adminCancelOrder` (exception) ; après désactivation d'une boutique, elle disparaît du catalogue (`getOpenShops` ∅) et ses requêtes échouent.

`tests/unit/admin-actions.test.ts` : un non-admin reçoit une erreur avant tout appel à la base (mock).

- [ ] **Étape 2 : Lancer, voir échouer** - Run : `npm test -- admin && npm run test:db -- admin`. Attendu : FAIL.
- [ ] **Étape 3 : Implémenter** la page admin (3 tableaux : boutiques, livreurs, commandes en cours ; bouton désactiver/réactiver ; annuler une commande avec motif ; débloquer un code de livraison bloqué après 5 essais) et les actions. Test db supplémentaire : après `admin_unlock_delivery_code`, `failed_attempts = 0`, `locked_at` nul, et un client ne peut pas appeler cette RPC.
- [ ] **Étape 4 : Vérifier** - Run : `npm test && npm run test:db`. Attendu : PASS.
- [ ] **Étape 5 : Commit**

```powershell
git add -A
git commit -m "feat(admin): administration minimale"
```

---

### Task 17: E2E, PWA et déploiement

**Fichiers :**
- Créer : `playwright.config.ts`, `e2e/order-flow.spec.ts`, `public/manifest.webmanifest`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `README.md` (section déploiement)
- Modifier : `app/layout.tsx` (manifest, thème, meta PWA)

**Interfaces :**
- Consomme toutes les précédentes. Produit : `npm run e2e`.

- [ ] **Étape 1 : Installer Playwright**

```powershell
npm i -D @playwright/test
npx playwright install chromium
```

Ajouter `"e2e": "playwright test"` dans `package.json`. `playwright.config.ts` : `webServer` lance `npm run dev`, `baseURL http://localhost:3000`, `use: { geolocation: { latitude: 36.7538, longitude: 3.0588 }, permissions: ['geolocation'] }`.

- [ ] **Étape 2 : Écrire l'E2E du parcours complet**

`e2e/order-flow.spec.ts` :

```ts
test('client → boutique → livreur → livré', async ({ browser }) => {
  // 3 contextes navigateur (client, boutique, livreur) créés sur des comptes seedés
  // client : ajoute un produit, commande avec adresse saisie
  // boutique : accepte, marque prête
  // livreur : accepte la course, saisit le code affiché côté client, confirme
  // client : voit le statut « Livrée »
})
```

Les comptes seedés (un client, une boutique avec produit, un livreur) sont créés par un script `tests/seed/e2e-seed.ts` (service role, exécuté en `globalSetup`).

- [ ] **Étape 3 : Lancer, voir échouer** - Run : `npm run e2e`. Attendu : FAIL au début du parcours, corriger jusqu'au PASS complet (c'est le test qui valide tout le produit bout en bout).

- [ ] **Étape 4 : PWA**

`public/manifest.webmanifest` (name Livraisent, start_url `/`, display standalone, couleurs, icônes 192/512), balises dans `app/layout.tsx` (`<link rel="manifest">`, `theme-color`, `apple-touch-icon`). Générer des icônes simples (logo « L » sur fond couleur).

- [ ] **Étape 5 : Déploiement**

1. Créer le projet Supabase de production, `supabase link` + `supabase db push`.
2. Créer le projet Vercel connecté au repo, variables d'env de `.env.example` remplies (clés Supabase prod, VAPID générées par `npx web-push generate-vapid-keys`).
3. Créer le premier compte admin : s'inscrire sur l'app, puis en SQL `update profiles set role = 'admin' where id = '<uuid>';` (et `is_active = true`).
4. **Fournisseur de cartes :** créer le compte Stadia (ou MapTiler), restreindre la clé au domaine de production, remplir `NEXT_PUBLIC_MAP_PROVIDER` / `NEXT_PUBLIC_MAP_API_KEY`, et **vérifier que l'offre autorise l'usage commercial** (sinon prendre l'offre payante d'entrée).
5. **Pause Supabase :** un projet gratuit est mis en pause après 7 jours sans activité. Avant l'ouverture au public, passer la production au plan payant. Pour le projet de dev, accepter la pause (relance manuelle depuis le tableau de bord) ou ajouter un workflow GitHub Actions planifié qui fait une petite requête tous les 3 jours.
6. Déployer et refaire un parcours de commande réel avec le téléphone (app Android livreur de la tâche 18 incluse).

- [ ] **Étape 6 : Checklist terrain** (à cocher avec le vrai téléphone, une commande réelle)

- [ ] GPS du livreur envoyé pendant toute la course (5 s)
- [ ] Le client voit le livreur avancer sur la carte
- [ ] Le code de livraison n'est jamais visible côté livreur
- [ ] Position périmée affichée si on coupe le réseau du livreur 3 min
- [ ] Hors ligne : les positions repartent à la reconnexion
- [ ] Deux livreurs qui tapent « Accepter » : un seul gagne
- [ ] Paiement espèces : totaux affichés corrects en DA (part boutique / part livreur / commission)
- [ ] App Android livreur : écran éteint 5 min pendant une course, la position continue d'arriver côté client
- [ ] 5 codes faux : la livraison est bloquée, l'admin la débloque
- [ ] La boutique refuse une commande : le client voit « Refusée » et le motif
- [ ] Un autre client ne voit jamais les courses prêtes ni leurs adresses
- [ ] iPhone : message « ajoutez à l'écran d'accueil », puis notifications reçues une fois installée

- [ ] **Étape 7 : Commit**

```powershell
git add -A
git commit -m "feat: PWA, E2E et déploiement"
```

---

### Task 18: App Android livreur (Capacitor, GPS en arrière-plan)

> **Fait le 21/12/2026**, avec un changement voulu par Momo : une seule application pour tous les rôles (`dz.wassalli.app`), l'espace change après la connexion. Voir `docs/android.md`.

**Pourquoi :** une PWA perd le GPS dès que l'écran s'éteint ou que le livreur change d'appli. L'app Android garde la course suivie en arrière-plan avec une notification permanente « Course en cours ». iOS pourra suivre plus tard avec le même code.

**Fichiers :**
- Créer : `mobile/capacitor.config.ts`, `mobile/package.json`, `mobile/android/` (généré), `lib/geo/position-source.ts` (variante Capacitor), `tests/unit/position-source.test.ts`, `docs/android-livreur.md`

**Interfaces :**
- Consomme : `PositionSource` et `startPositionSender` (tâche 13), `startHeartbeat` (tâche 11).
- Produit : `defaultPositionSource(): PositionSource` qui renvoie la source Capacitor si `Capacitor.isNativePlatform()`, sinon la source navigateur.

- [ ] **Étape 1 : Écrire le test qui échoue**

`tests/unit/position-source.test.ts` : avec `@capacitor/core` mocké en natif, `defaultPositionSource()` utilise le plugin d'arrière-plan (mock) et lui transmet les positions ; en web, il utilise `navigator.geolocation.watchPosition` ; `stop()` retire bien le watcher dans les deux cas.

- [ ] **Étape 2 : Lancer, voir échouer** - Run : `npm test -- position-source`. Attendu : FAIL.

- [ ] **Étape 3 : Choisir et installer le plugin**

Comparer au moment de la tâche (maintenance, compatibilité avec la version de Capacitor, licence) : `@capacitor-community/background-geolocation` (gratuit), `@capgo/background-geolocation`, ou `@transistorsoft/capacitor-background-geolocation` (payant en production Android). Par défaut : le plugin communautaire gratuit.

```powershell
cd mobile
npm i @capacitor/core @capacitor/cli @capacitor/android <plugin-choisi>
npx cap init Livraisent dz.livraisent.livreur --web-dir=www
npx cap add android
```

`capacitor.config.ts` : `server.url` = URL de production + `/livreur` (l'app charge l'espace livreur déployé, pas de build statique de Next), `server.allowNavigation` limité au domaine de l'app et à Supabase. Permissions Android : `ACCESS_FINE_LOCATION`, `ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `POST_NOTIFICATIONS`.

- [ ] **Étape 4 : Implémenter** la source Capacitor (notification de service « Course en cours - Livraisent », filtre de distance 10 m), et l'écran d'explication avant la demande de permission « Toujours autoriser » (exigé par Google Play).

- [ ] **Étape 5 : Vérifier** - Run : `npm test`. Attendu : PASS. Puis `npx cap sync android` et build d'un APK de debug (Android Studio ou `./gradlew assembleDebug`), installé sur un vrai téléphone : écran éteint 5 min pendant une course, la position continue d'arriver.

- [ ] **Étape 6 : Documenter** dans `docs/android-livreur.md` : installer l'APK, autoriser la localisation « Toujours », désactiver l'optimisation de batterie pour Livraisent (Samsung, Xiaomi, Oppo tuent les apps en arrière-plan), et publication Play Store plus tard (déclaration de localisation en arrière-plan).

- [ ] **Étape 7 : Commit**

```powershell
git add -A
git commit -m "feat(livreur): app Android Capacitor avec GPS en arrière-plan"
```

---

## Après l'essai sur PC (21/12/2026)

- **Prix de livraison négocié** (choix de Momo) : le client propose un prix en commandant (prix conseillé = `delivery_fee_dzd`, fourchette `delivery_fee_min_dzd`–`delivery_fee_max_dzd`, 100–3000 DA). Un livreur accepte la course à ce prix ou fait une contre-offre (`driver_counter_offer`, une par livreur, remplaçable). Le client voit les contre-offres en direct et en accepte une (`customer_accept_counter_offer` : course attribuée à ce livreur, frais, total et part livreur recalculés) ou les refuse. Migration 0014, table `fee_counter_offers` (lecture : le livreur, le client, l'admin ; écriture uniquement par fonctions). Notifications : contre-offre → client ; prix accepté → livreur.
- **Position approximative** : la précision GPS est enregistrée (`accuracy_m`, migration 0013). Au-delà de 1 km (PC sans GPS, position par IP), la carte affiche « position approximative » sans heure d'arrivée, et le livreur est invité à utiliser son téléphone.
- **Brave** : si l'abonnement push échoue sur Brave, l'app explique le réglage « Utiliser les services Google pour la messagerie push » (brave://settings/privacy).

- **Livraisons libres** (demande de Momo, 21/12/2026) : page `/envoyer`. Le client donne une adresse de départ, une adresse d'arrivée, décrit le colis et propose un prix (négociable). La course est tout de suite proposée aux livreurs (statut `ready`), sans boutique (`orders.kind = 'errand'`, `shop_id` nul, migration 0016). Le livreur encaisse seulement la livraison et garde tout. Le client peut annuler tant qu'aucun livreur ne l'a prise. Transport seulement pour l'instant : pas d'achats avancés par le livreur.

## Auto-revue du plan

- **Couverture de la spec** : espaces client (4, 5, 6, 7, 8, 14), boutique (9, 10), livreur (11, 12, 13), admin (16), GPS/carte (6, 13, 14), notifications (15), sécurité/RLS (2, 3), erreurs (6, 7, 12, 13, 14), tests (chaque tâche + 17), lots (mappés 1→18). Paiement espèces et partage boutique/livreur : tâches 7, 10, 13 + checklist 17. GPS en arrière-plan : tâche 18. Marché Algérie (DZD, Alger) : contraintes globales. Gratuit au lancement : aucune tâche de facturation.
- **Cohérence des noms** : `create_order`, `shop_accept_order`, `shop_mark_ready`, `driver_accept_order`, `mark_picked_up`, `confirm_delivery`, `register_shop`, `register_driver`, `shop_reject_order`, `admin_unlock_delivery_code`, `computeSplit`, `getMapProvider`, `defaultPositionSource` - utilisés avec le même nom dans toutes les tâches. `startPositionSender` / `startHeartbeat` distincts. `OrderStatus` / `Role` définis une seule fois en tâche 3.
- **Points de vigilance** : chacun a son test dans sa tâche (1→6, 2→13, 3→12, 4→7, 5→14, 6→18, 7→13, 8→2).
### Notes et avis, fiche du livreur (inspiré de Yassir / inDrive)

- Migration `0017_ratings` : table `ratings` (lecture : l'auteur, la personne notée, l'admin ; écriture seulement par `rate_order`), RPC `rate_order` (commande livrée, une note par personne, 7 jours), RPC `get_user_cards` (prénom, note moyenne, nombre d'avis, courses livrées, véhicule ; aucun contact).
- Le client note le livreur sur la page de la commande livrée ; le livreur note le client sur l'écran « Course livrée ».
- Fiche du livreur sur les contre-offres et dans le suivi ; fiche du client sur les offres et la course du livreur.
- Pas encore de photo : il faudra un espace de stockage des avatars (à faire plus tard).

### Vérification des livreurs

- Migration `0018_driver_verification` : statut de vérification sur `driver_profiles` (none, pending, approved, rejected), espace privé `driver-documents` (« {id}/identite|permis|plaque »), RPC `submit_driver_documents` et `admin_review_driver`.
- Un livreur non vérifié ne peut ni passer en ligne, ni voir les courses, ni accepter ou contre-proposer. Vélo : pièce d'identité seulement.
- Les livreurs déjà inscrits sont marqués vérifiés par la migration (comptes de test).
- Photos réduites en JPEG 1600 px dans le navigateur, puis envoyées directement à Supabase Storage. L'admin les voit par liens signés de 10 minutes.

### Wassalli : nom, thème, historique, classement, délais

- L'app s'appelle Wassalli (وصّلي). Thème « La Casbah » pour tous les espaces : ivoire #FBF8F3 (60 %), bleu nuit #1B2A4A (30 %), terre cuite #C24A27 (10 %, boutons). Police Cairo (latin et arabe). Logo : porte en arc et flèche (`LogoMark`, `app/icon.svg`).
- Migration `0019_guests_ranking_timeouts` : un client invité ne peut pas être noté ; `get_driver_ranking` (prénom, véhicule, note, courses) ; course prête sans livreur relancée à 10 min et annulée à 30 min par `private.process_order_timeouts` (pg_cron chaque minute), notifications envoyées par `/api/cron/order-timeouts` (appelée par pg_net, sans secret : chaque événement n'est récupéré qu'une fois).
- Pages : `/orders` (mes commandes), `/livreur/historique`, `/classement`.
