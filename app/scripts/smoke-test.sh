#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:3000}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-admin123}"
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

echo "Smoke tests passed"
