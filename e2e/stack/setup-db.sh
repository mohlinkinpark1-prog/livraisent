#!/usr/bin/env bash
# Base jetable pour les tests de parcours : shim Supabase + toutes les migrations
# + données de test, et le rôle « authenticator » utilisé par PostgREST.
# Usage : e2e/stack/setup-db.sh   (variables PG* standard pour la connexion)
set -euo pipefail
cd "$(dirname "$0")/../.."
DB="${E2E_DB:-wassalli_e2e}"
PSQL=(psql -v ON_ERROR_STOP=1 -q -X)
dropdb --if-exists "$DB"
createdb "$DB"
# pgTAP sert aux tests SQL, pas aux parcours : on le saute (absent de l'image postgres officielle)
grep -v "extension if not exists pgtap" tests/db/local/supabase-shim.sql | "${PSQL[@]}" -d "$DB"
for f in supabase/migrations/*.sql; do "${PSQL[@]}" -d "$DB" -f "$f"; done
"${PSQL[@]}" -d "$DB" -f e2e/stack/seed.sql
"${PSQL[@]}" -d "$DB" <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticator') then
    create role authenticator login password 'e2e' noinherit;
  end if;
end $$;
alter role authenticator login password 'e2e';
grant anon, authenticated to authenticator;
SQL
echo "base $DB prête"
