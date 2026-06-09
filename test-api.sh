#!/bin/bash
# Test script for Article Review Dashboard API

set -e

PORT=${PORT:-3000}
BASE_URL="http://localhost:$PORT"
PASSED=0
FAILED=0

test_endpoint() {
  local name="$1"
  local url="$2"
  local method="${3:-GET}"
  local data="$4"
  
  if [ "$method" = "GET" ]; then
    response=$(curl -s -w "\n%{http_code}" "$BASE_URL$url")
  else
    response=$(curl -s -w "\n%{http_code}" -X "$method" -H "Content-Type: application/json" -d "$data" "$BASE_URL$url")
  fi
  
  http_code=$(echo "$response" | tail -n1)
  body=$(echo "$response" | sed '$d')
  
  if [ "$http_code" -ge 200 ] && [ "$http_code" -lt 300 ]; then
    echo "✓ $name: HTTP $http_code"
    PASSED=$((PASSED + 1))
  else
    echo "✗ $name: HTTP $http_code"
    echo "  Response: $body"
    FAILED=$((FAILED + 1))
  fi
}

echo "Testing Article Review Dashboard API..."
echo "========================================"

test_endpoint "GET /api/articles" "/api/articles"
test_endpoint "GET /api/articles/:id" "/api/articles/art-2026-06-08-001"
test_endpoint "GET /api/articles with filter" "/api/articles?article_type=news"
test_endpoint "PATCH /api/articles/:id" "/api/articles/art-2026-06-08-002" "PATCH" '{"status":"approved"}'
test_endpoint "GET /api/reports" "/api/reports"
test_endpoint "GET /api/reports/:filename" "/api/reports/daily-summary-2026-06-08.md"

echo "========================================"
echo "Results: $PASSED passed, $FAILED failed"

if [ $FAILED -gt 0 ]; then
  exit 1
fi