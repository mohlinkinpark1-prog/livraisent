# Tests de parcours (e2e)

Ils ouvrent l'app dans un vrai navigateur et parcourent les écrans des 4 rôles
(visiteur/client, boutique, livreur, admin) sur des données de test.

L'app tourne contre une vraie base Postgres (toutes les migrations, donc la vraie
RLS), servie par PostgREST. Un petit faux Supabase (`stack/auth-mock.mjs`)
répond à l'authentification. Aucune clé réelle n'est utilisée.

## En local

```bash
# 1. base de test (Postgres local, variables PG* standard)
bash e2e/stack/setup-db.sh
# 2. build pointé sur le faux Supabase
NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_e2e npm run build
# 3. tests (lance faux Supabase, PostgREST et l'app) ; POSTGREST_BIN si postgrest n'est pas dans le PATH
npm run e2e
```

Sur GitHub, le workflow « Parcours » fait tout ça à chaque PR.
