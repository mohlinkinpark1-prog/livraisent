#!/usr/bin/env bash
# Applique le shim Supabase + les migrations sur une base Postgres jetable,
# puis lance les tests pgTAP de supabase/tests. Usage : tests/db/local/run.sh
set -euo pipefail
cd "$(dirname "$0")/../../.."
DB="${LOCAL_TEST_DB:-livraisent_test}"
PSQL=(psql -v ON_ERROR_STOP=1 -q -X)
dropdb --if-exists "$DB"
createdb "$DB"
"${PSQL[@]}" -d "$DB" -f tests/db/local/supabase-shim.sql
for f in supabase/migrations/*.sql; do
  echo "migration : $f"
  "${PSQL[@]}" -d "$DB" -f "$f"
done
status=0
for t in supabase/tests/*.sql; do
  echo "test : $t"
  out=$(psql -X -q -t -A -d "$DB" -f "$t" 2>&1) || status=1
  echo "$out"
  if grep -qE '^not ok|Looks like you failed|ERROR' <<<"$out"; then status=1; fi
done
exit $status
