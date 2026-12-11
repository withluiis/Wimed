#!/usr/bin/env bash
# Prueba las migraciones y flujos en un Postgres local (no requiere Supabase).
# Uso: PGHOST=/tmp PGPORT=54329 PGUSER=pgtest ./supabase/tests/run.sh
set -uo pipefail
cd "$(dirname "$0")"
DB=wimed_test
OUT=$(mktemp)
psql -d postgres -qc "drop database if exists $DB" -c "create database $DB" || exit 1
psql -d $DB -q -v ON_ERROR_STOP=1 -f 00_stub_supabase.sql || exit 1
for f in ../migrations/*.sql; do psql -d $DB -q -v ON_ERROR_STOP=1 -f "$f" || exit 1; done
psql -d $DB -v ON_ERROR_STOP=1 -f 10_flows.sql >"$OUT" 2>&1
STATUS=$?
grep -E 'ok  - |ERROR|ASSERT|NO FALLO|PRUEBAS' "$OUT" | sed -E 's/^psql:[^ ]+ (NOTICE:  )?//'
echo "--- $(grep -c 'ok  - ' "$OUT") comprobaciones OK · psql exit=$STATUS ---"
exit $STATUS
