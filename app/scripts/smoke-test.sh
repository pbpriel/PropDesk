#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:3000}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:?Set ADMIN_PASSWORD for the smoke test}"
COOKIE_JAR="$(mktemp)"
trap 'rm -f "$COOKIE_JAR"' EXIT

wait_for_server() {
  for _ in $(seq 1 30); do
    if curl -sf "$BASE_URL/admin/login" > /dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  echo "Server did not become ready at $BASE_URL"
  return 1
}

echo "Waiting for server at $BASE_URL..."
wait_for_server

status="$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/admin/login")"
if [[ "$status" != "200" ]]; then
  echo "Expected GET /admin/login -> 200, got $status"
  exit 1
fi

redirect="$(curl -s -I "$BASE_URL/admin" | tr -d '\r' | grep -i '^location:' || true)"
if [[ "$redirect" != *"/admin/login"* ]]; then
  echo "Expected GET /admin to redirect to /admin/login, got: ${redirect:-none}"
  exit 1
fi

status="$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/api/tickets")"
if [[ "$status" != "401" ]]; then
  echo "Expected GET /api/tickets (no auth) -> 401, got $status"
  exit 1
fi

status="$(curl -s -c "$COOKIE_JAR" -o /dev/null -w "%{http_code}" \
  -X POST "$BASE_URL/api/auth" \
  -H "Content-Type: application/json" \
  -d "{\"password\":\"$ADMIN_PASSWORD\"}")"
if [[ "$status" != "200" ]]; then
  echo "Expected POST /api/auth -> 200, got $status"
  exit 1
fi

status="$(curl -s -b "$COOKIE_JAR" -o /dev/null -w "%{http_code}" "$BASE_URL/admin")"
if [[ "$status" != "200" ]]; then
  echo "Expected GET /admin (authenticated) -> 200, got $status"
  exit 1
fi

status="$(curl -s -b "$COOKIE_JAR" -o /dev/null -w "%{http_code}" "$BASE_URL/api/tickets")"
if [[ "$status" != "200" ]]; then
  echo "Expected GET /api/tickets (authenticated) -> 200, got $status"
  exit 1
fi

status="$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/api/tickets?email=tenant@example.com")"
if [[ "$status" != "401" ]]; then
  echo "Expected GET /api/tickets?email= (no auth) -> 401, got $status"
  exit 1
fi

property_id="$(curl -s "$BASE_URL/api/properties" | sed -n 's/^\[{"id":\([0-9]*\).*/\1/p')"
create_body="$(curl -s -X POST "$BASE_URL/api/tickets" \
  -H "Content-Type: application/json" \
  -d "{\"property_id\":${property_id:-1},\"tenant_name\":\"Smoke Test\",\"tenant_email\":\"smoke@example.com\",\"title\":\"Smoke test ticket\",\"description\":\"Created by CI\"}")"
ticket_id="$(echo "$create_body" | sed -n 's/.*"id":\([0-9]*\).*/\1/p')"
access_code="$(echo "$create_body" | sed -n 's/.*"access_code":"\([A-Z0-9-]*\)".*/\1/p')"
if [[ -z "$ticket_id" || -z "$access_code" ]]; then
  echo "Expected POST /api/tickets to return id and access_code, got: $create_body"
  exit 1
fi

found="$(curl -s -X POST "$BASE_URL/api/tickets/lookup" -H "Content-Type: application/json" \
  -d "{\"codes\":[\"$access_code\"]}")"
if [[ "$found" != *"\"id\":$ticket_id"* || "$found" == *"access_code_hash"* ]]; then
  echo "Expected lookup with the ticket code to return ticket $ticket_id without its hash, got: $found"
  exit 1
fi

found="$(curl -s -X POST "$BASE_URL/api/tickets/lookup" -H "Content-Type: application/json" \
  -d '{"codes":["AAAAA-AAAAA"]}')"
if [[ "$found" != "[]" ]]; then
  echo "Expected lookup with a wrong code to return [], got: $found"
  exit 1
fi

status="$(curl -s -o /dev/null -w "%{http_code}" -X PATCH "$BASE_URL/api/tickets/$ticket_id" \
  -H "Content-Type: application/json" \
  -d "{\"access_code\":\"AAAAA-AAAAA\",\"property_id\":${property_id:-1},\"tenant_name\":\"X\",\"title\":\"X\",\"description\":\"X\"}")"
if [[ "$status" != "403" ]]; then
  echo "Expected tenant edit with a wrong code -> 403, got $status"
  exit 1
fi

status="$(curl -s -o /dev/null -w "%{http_code}" -X PATCH "$BASE_URL/api/tickets/$ticket_id" \
  -H "Content-Type: application/json" \
  -d "{\"access_code\":\"$access_code\",\"property_id\":${property_id:-1},\"tenant_name\":\"Smoke Test\",\"title\":\"Smoke test ticket (edited)\",\"description\":\"Created by CI\"}")"
if [[ "$status" != "200" ]]; then
  echo "Expected tenant edit with the right code -> 200, got $status"
  exit 1
fi

status="$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE_URL/api/tickets/$ticket_id/attachments" \
  -F "files=@/dev/null;type=image/png;filename=x.png")"
if [[ "$status" != "403" ]]; then
  echo "Expected attachment upload without a code -> 403, got $status"
  exit 1
fi

status="$(curl -s -b "$COOKIE_JAR" -o /dev/null -w "%{http_code}" -X PATCH "$BASE_URL/api/tickets/$ticket_id" \
  -H "Content-Type: application/json" -d '{"status":"not-a-status"}')"
if [[ "$status" != "400" ]]; then
  echo "Expected admin update with an invalid status -> 400, got $status"
  exit 1
fi

# --- Ticket files are served only through signed, expiring app links ---
png="$(mktemp --suffix=.png)"
printf '\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\rIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82' > "$png"
upload="$(curl -s -X POST "$BASE_URL/api/tickets/$ticket_id/attachments" \
  -F "access_code=$access_code" -F "files=@$png;type=image/png;filename=pixel.png")"
rm -f "$png"
file_url="$(echo "$upload" | sed -n 's/.*"url":"\([^"]*\)".*/\1/p')"
if [[ "$file_url" != /api/uploads/tickets/*\?t=* ]]; then
  echo "Expected upload to return a signed /api/uploads link, got: $upload"
  exit 1
fi

status="$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL$file_url")"
if [[ "$status" != "200" ]]; then
  echo "Expected file with its signed link -> 200, got $status"
  exit 1
fi

bare_url="${file_url%%\?*}"
status="$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL$bare_url")"
if [[ "$status" != "403" ]]; then
  echo "Expected file without a signed link -> 403, got $status"
  exit 1
fi

status="$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL$bare_url?t=not-a-token")"
if [[ "$status" != "403" ]]; then
  echo "Expected file with a forged link -> 403, got $status"
  exit 1
fi

token="${file_url#*\?t=}"
status="$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/api/uploads/tickets/$ticket_id/other.png?t=$token")"
if [[ "$status" != "403" ]]; then
  echo "Expected a link signed for one file to be refused for another -> 403, got $status"
  exit 1
fi

status="$(curl -s -b "$COOKIE_JAR" -o /dev/null -w "%{http_code}" "$BASE_URL$bare_url")"
if [[ "$status" != "200" ]]; then
  echo "Expected signed-in admin to open the file -> 200, got $status"
  exit 1
fi

found="$(curl -s -X POST "$BASE_URL/api/tickets/lookup" -H "Content-Type: application/json" \
  -d "{\"codes\":[\"$access_code\"]}")"
if [[ "$found" != *'"url":"/api/uploads/tickets/'*'?t='* || "$found" == *"blob.vercel-storage.com"* ]]; then
  echo "Expected lookup to return only signed app links for files, got: $found"
  exit 1
fi

echo "Smoke tests passed"
