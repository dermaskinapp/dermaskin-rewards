#!/usr/bin/env bash
# Builds a throwaway local database from the migrations and runs the RLS tests.
# Needs a local Postgres (psql) and permission to create databases.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB="${TEST_DB:-dermaskin_test}"
PSQL="psql -X -q -v ON_ERROR_STOP=1"
dropdb --if-exists "$DB" >/dev/null 2>&1 || true
for r in anon authenticated service_role; do
  $PSQL -d postgres -c "drop role if exists $r" >/dev/null 2>&1 || true
done
createdb "$DB"
$PSQL -d "$DB" -f scripts/db/supabase-shim.sql
for f in supabase/migrations/*.sql; do
  echo "applying $f"
  $PSQL -d "$DB" -f "$f"
done
echo "applying supabase/seed.sql"
$PSQL -d "$DB" -f supabase/seed.sql >/dev/null
$PSQL -o /dev/null -d "$DB" -f scripts/db/rls-test.sql 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
