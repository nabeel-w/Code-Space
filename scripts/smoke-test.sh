#!/usr/bin/env bash
# Builds and starts everything with Docker, then checks that it works. Used by CI.
# Needs a .env.local with BETTER_AUTH_SECRET and ENCRYPTION_KEYS.
set -euo pipefail
cd "$(dirname "$0")/.."
app=http://localhost:3000

fail() {
  echo "FAILED: $1"
  docker compose logs --tail 50
  exit 1
}
status() { curl --silent --output /dev/null --write-out '%{http_code}' "$@"; }
inside() { docker compose exec -T app "$@"; }

docker compose up --detach --wait --wait-timeout 120 app || fail "it did not become healthy"

[ "$(status $app/)" = 200 ] || fail "the home page does not load"
picture=$(curl --silent $app/ | grep --only-matching '/_next/image?url=[^ "]*' | sed -n '1{s/&amp;/\&/g;p;}')
code=$(status "$app$picture")
[ "$code" = 200 ] || fail "pictures do not load: $code for $picture"

# Needs the migrations, the database and the secrets.
jar=$(mktemp)
post() { status --cookie "$jar" --cookie-jar "$jar" --header "origin: $app" --json "$2" "$app$1"; }
[ "$(post /api/auth/sign-up/email \
  '{"name":"Smoke","email":"smoke@example.com","password":"smoke-test-password"}')" = 200 ] ||
  fail "signing up does not work"
[ "$(post /api/snippets \
  '{"title":"Hi","language":"python","files":{"main.py":"print(1)"}}')" = 201 ] ||
  fail "saving code does not work"

[ "$(inside id -u)" != 0 ] || fail "the app runs as root"
inside touch /app/server.js 2>/dev/null && fail "the app can change its own files"
# Uploaded into every sandbox, and easy to lose from the image.
for file in engine/driver.mjs live/guard.mjs; do
  inside test -s "src/server/$file" || fail "$file is missing from the image"
done
[ -z "$(inside find /app -name '.env*' -not -path '*/node_modules/*')" ] ||
  fail "the image contains an .env file"

docker compose stop db
[ "$(status $app/api/health)" = 503 ] || fail "the health check ignores the database"

image=$(docker compose images --quiet app)
echo "Everything works. The image is $(($(docker image inspect --format '{{.Size}}' "$image") / 1000000)) MB."
