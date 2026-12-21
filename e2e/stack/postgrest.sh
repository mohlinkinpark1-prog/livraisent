#!/usr/bin/env bash
# PostgREST sur la base de test (port 3001), même secret que les jetons de test.
set -euo pipefail
export PGRST_DB_URI="postgres://authenticator:e2e@${PGHOST:-localhost}:${PGPORT:-5432}/${E2E_DB:-wassalli_e2e}"
export PGRST_DB_SCHEMAS=public
export PGRST_DB_ANON_ROLE=anon
export PGRST_JWT_SECRET="${E2E_JWT_SECRET:-e2e-secret-local-only-not-a-real-key-000000}"
export PGRST_SERVER_PORT="${E2E_REST_PORT:-3001}"
exec "${POSTGREST_BIN:-postgrest}"
