#!/usr/bin/env bash
# Local copies of the real services: Postgres, PostgREST (what Supabase runs) and an S3 server.
# Needs: PG_BIN, POSTGREST, MOTO (paths to the programs). Usage: tests/stack.sh start|stop
set -euo pipefail
DIR=${STACK_DIR:-/tmp/ou-stack}
HERE=$(cd "$(dirname "$0")" && pwd)
AS=(); [ "$(id -u)" = 0 ] && AS=(runuser -u postgres --)
stop() {
  [ -f "$DIR/pids" ] && xargs -r kill < "$DIR/pids" 2>/dev/null || true
  [ -d "$DIR/pg" ] && "${AS[@]}" "$PG_BIN/pg_ctl" -D "$DIR/pg" -m immediate stop >/dev/null 2>&1 || true
}
if [ "${1:-}" = stop ]; then stop; exit; fi
stop; rm -rf "$DIR"; mkdir -p "$DIR"; chmod 777 "$DIR"
"${AS[@]}" "$PG_BIN/initdb" -D "$DIR/pg" -U postgres -A trust >/dev/null
"${AS[@]}" "$PG_BIN/pg_ctl" -D "$DIR/pg" -o "-p 54329 -k $DIR -c fsync=off" -l "$DIR/pg.log" -w start >/dev/null
P="psql -h $DIR -p 54329 -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "create role anon; create role authenticated; create role service_role bypassrls; grant usage on schema public to anon, authenticated, service_role;"
for f in "$HERE"/../supabase/migrations/*.sql; do $P -1 -f "$f"; done
cat > "$DIR/rest.conf" <<C
db-uri = "postgres://postgres@localhost:54329/postgres"
db-schemas = "public"
db-anon-role = "anon"
jwt-secret = "local-test-secret-local-test-secret-1234"
server-port = 54330
C
"$POSTGREST" "$DIR/rest.conf" >"$DIR/rest.log" 2>&1 & echo $! >> "$DIR/pids"
"$MOTO" -p 54331 >"$DIR/s3.log" 2>&1 & echo $! >> "$DIR/pids"
for i in $(seq 50); do curl -s -o /dev/null localhost:54330 && curl -s -o /dev/null localhost:54331 && break; sleep .2; done
