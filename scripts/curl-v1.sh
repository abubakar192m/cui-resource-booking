#!/usr/bin/env bash
# Calls every /api/v1 route and status code against a running API and prints each command
# with the real response (status line, x-correlation-id, x-cache and body).
# Usage: npm run db:seed && npm run dev   (in another terminal), then
#        bash scripts/curl-v1.sh | tee evidence/curl-v1.txt
set -euo pipefail
BASE="${BASE:-http://localhost:4000}"
JSON='Content-Type: application/json'
LAST="$(mktemp)"
trap 'rm -f "$LAST"' EXIT

# Prints a field of the JSON on stdin, e.g. field data.0.id
field() {
  node -e '
    let s = ""; process.stdin.on("data", (c) => (s += c)).on("end", () => {
      let v = JSON.parse(s);
      for (const k of process.argv[1].split(".")) v = v?.[k];
      process.stdout.write(String(v ?? ""));
    });' "$1"
}

# Shows the command, then the response without the noisy headers.
call() {
  local label="$1"; shift
  echo "### $label"
  echo "\$ curl $*" | sed -E 's/Bearer [A-Za-z0-9._-]+/Bearer <token>/g'
  curl -s -i "$@" | tr -d '\r' > "$LAST"
  # Tokens are masked so this output can be committed.
  grep -iE '^(HTTP/|x-correlation-id:|x-cache:|[{\[])' "$LAST" |
    sed -E 's/"accessToken":"[^"]+"/"accessToken":"<redacted JWT>"/'
  echo
}

echo "# /api/v1 contract, real responses from $BASE"
echo "# Generated $(date -u +%Y-%m-%dT%H:%M:%SZ) by scripts/curl-v1.sh (after npm run db:seed)"
echo

STUDENT=$(curl -s -X POST "$BASE/api/v1/auth/login" -H "$JSON" -d '{"username":"student1","password":"pass1234"}' | field accessToken)
STUDENT2=$(curl -s -X POST "$BASE/api/v1/auth/login" -H "$JSON" -d '{"username":"student2","password":"pass1234"}' | field accessToken)
STAFF=$(curl -s -X POST "$BASE/api/v1/auth/login" -H "$JSON" -d '{"username":"staff1","password":"pass1234"}' | field accessToken)
CAMERA=$(curl -s "$BASE/api/v1/resources?q=thermal" | field data.0.id)
KIT=$(curl -s "$BASE/api/v1/resources?q=breadboard" | field data.0.id)
UNKNOWN=0123456789abcdef01234567

call "GET /health -> 200, correlation id echoed" "$BASE/health" -H 'x-correlation-id: exam-28'
call "GET /health without an id -> 200, id generated" "$BASE/health"

call "POST /api/v1/auth/login (username) -> 200" -X POST "$BASE/api/v1/auth/login" -H "$JSON" \
  -d '{"username":"student1","password":"pass1234"}'
call "POST /api/v1/auth/login (wrong password) -> 401" -X POST "$BASE/api/v1/auth/login" -H "$JSON" \
  -d '{"username":"student1","password":"wrong-pass"}'
call "POST /api/v1/auth/login (no username) -> 422" -X POST "$BASE/api/v1/auth/login" -H "$JSON" \
  -d '{"password":"pass1234"}'

call "GET /api/v1/resources (page 1, limit 2) -> 200" "$BASE/api/v1/resources?page=1&limit=2"
call "GET /api/v1/resources (limit 500 is capped at 50, page past the end) -> 200, data []" \
  "$BASE/api/v1/resources?page=2&limit=500"
call "GET /api/v1/resources?q=scope -> 200" "$BASE/api/v1/resources?q=scope&limit=5"
call "GET /api/v1/resources?page=abc -> 422" "$BASE/api/v1/resources?page=abc"
call "GET /api/v1/resources/:id -> 200" "$BASE/api/v1/resources/$CAMERA"
call "GET /api/v1/resources/:id (unknown) -> 404" "$BASE/api/v1/resources/$UNKNOWN"

call "POST /api/v1/bookings (no token) -> 401" -X POST "$BASE/api/v1/bookings" -H "$JSON" \
  -d "{\"resourceId\":\"$KIT\"}"
call "POST /api/v1/bookings (staff) -> 403" -X POST "$BASE/api/v1/bookings" -H "$JSON" \
  -H "Authorization: Bearer $STAFF" -d "{\"resourceId\":\"$KIT\"}"
call "POST /api/v1/bookings (Thermal Camera, 0 left) -> 409" -X POST "$BASE/api/v1/bookings" -H "$JSON" \
  -H "Authorization: Bearer $STUDENT" -H 'x-correlation-id: exam-28' -d "{\"resourceId\":\"$CAMERA\",\"quantity\":1}"
call "POST /api/v1/bookings (quantity 0) -> 422" -X POST "$BASE/api/v1/bookings" -H "$JSON" \
  -H "Authorization: Bearer $STUDENT" -d "{\"resourceId\":\"$KIT\",\"quantity\":0}"
call "POST /api/v1/bookings (unknown resource) -> 404" -X POST "$BASE/api/v1/bookings" -H "$JSON" \
  -H "Authorization: Bearer $STUDENT" -d "{\"resourceId\":\"$UNKNOWN\"}"

call "POST /api/v1/bookings (only the item: quantity 1, today + 7 days) -> 201" -X POST \
  "$BASE/api/v1/bookings" -H "$JSON" -H "Authorization: Bearer $STUDENT" -d "{\"resourceId\":\"$KIT\"}"
call "POST /api/v1/bookings (2 Breadboard Kits) -> 201" -X POST "$BASE/api/v1/bookings" -H "$JSON" \
  -H "Authorization: Bearer $STUDENT" -d "{\"resourceId\":\"$KIT\",\"quantity\":2,\"purpose\":\"Lab 3\"}"
BOOKING=$(tail -n 1 "$LAST" | field data.id)

call "GET /api/v1/bookings/mine (no token) -> 401" "$BASE/api/v1/bookings/mine"
call "GET /api/v1/bookings/mine (staff) -> 403" "$BASE/api/v1/bookings/mine" -H "Authorization: Bearer $STAFF"
call "GET /api/v1/bookings/mine?status=pending (student1) -> 200" "$BASE/api/v1/bookings/mine?status=pending" \
  -H "Authorization: Bearer $STUDENT"
call "GET /api/v1/bookings (staff, 2 per page) -> 200" "$BASE/api/v1/bookings?pageSize=2" \
  -H "Authorization: Bearer $STAFF"
call "GET /api/v1/bookings (student) -> 403" "$BASE/api/v1/bookings" -H "Authorization: Bearer $STUDENT"

STATUS="$BASE/api/v1/bookings/$BOOKING/status"
call "PATCH status (student) -> 403" -X PATCH "$STATUS" -H "$JSON" -H "Authorization: Bearer $STUDENT" \
  -d '{"status":"confirmed"}'
call "PATCH status 'lost' -> 422" -X PATCH "$STATUS" -H "$JSON" -H "Authorization: Bearer $STAFF" \
  -d '{"status":"lost"}'
call "PATCH status pending -> completed (skipped) -> 409" -X PATCH "$STATUS" -H "$JSON" \
  -H "Authorization: Bearer $STAFF" -d '{"status":"completed"}'
call "PATCH status pending -> confirmed -> 200" -X PATCH "$STATUS" -H "$JSON" \
  -H "Authorization: Bearer $STAFF" -d '{"status":"confirmed"}'
call "PATCH status confirmed -> pending (backward) -> 409" -X PATCH "$STATUS" -H "$JSON" \
  -H "Authorization: Bearer $STAFF" -d '{"status":"pending"}'
call "PATCH status (unknown booking) -> 404" -X PATCH "$BASE/api/v1/bookings/$UNKNOWN/status" -H "$JSON" \
  -H "Authorization: Bearer $STAFF" -d '{"status":"confirmed"}'

call "PATCH cancel (another student) -> 404" -X PATCH "$BASE/api/v1/bookings/$BOOKING/cancel" \
  -H "Authorization: Bearer $STUDENT2"
call "PATCH cancel (owner) -> 200" -X PATCH "$BASE/api/v1/bookings/$BOOKING/cancel" \
  -H "Authorization: Bearer $STUDENT"
call "PATCH cancel again -> 409" -X PATCH "$BASE/api/v1/bookings/$BOOKING/cancel" \
  -H "Authorization: Bearer $STUDENT"
call "Unknown route -> 404 JSON" "$BASE/api/v1/nope" -H 'x-correlation-id: exam-28'
