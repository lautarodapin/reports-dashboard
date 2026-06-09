#!/bin/bash

# Test script for Article API endpoints

echo "Testing Article API endpoints..."

# Start server in background
cd "$(dirname "$0")"
node server.js &
SERVER_PID=$!
sleep 2

# Cleanup function
cleanup() {
    echo "Stopping server..."
    kill $SERVER_PID 2>/dev/null
    exit $1
}

# Test 1: List all articles
echo "1. Testing GET /api/articles..."
RESPONSE=$(curl -s http://localhost:3000/api/articles)
if echo "$RESPONSE" | jq -e 'type == "array"' > /dev/null; then
    echo "   ✓ Returns array of articles"
else
    echo "   ✗ Failed to return array"
    cleanup 1
fi

# Test 2: Filter by article_type
echo "2. Testing filtering by article_type..."
RESPONSE=$(curl -s "http://localhost:3000/api/articles?article_type=analysis")
if echo "$RESPONSE" | jq -e '.[0].article_type == "analysis"' > /dev/null; then
    echo "   ✓ Filtering by article_type works"
else
    echo "   ✗ Filtering by article_type failed"
fi

# Test 3: Filter by status
echo "3. Testing filtering by status..."
RESPONSE=$(curl -s "http://localhost:3000/api/articles?status=approved")
if echo "$RESPONSE" | jq -e '.[0].status == "approved"' > /dev/null; then
    echo "   ✓ Filtering by status works"
else
    echo "   ✗ Filtering by status failed"
fi

# Test 4: Get article detail
echo "4. Testing GET /api/articles/:id..."
RESPONSE=$(curl -s http://localhost:3000/api/articles/art-2026-06-08-001)
if echo "$RESPONSE" | jq -e '.article_id == "art-2026-06-08-001"' > /dev/null; then
    echo "   ✓ Get article detail works"
else
    echo "   ✗ Get article detail failed"
fi

# Test 5: Get non-existent article
echo "5. Testing GET /api/articles/:id (404)..."
STATUS=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/articles/non-existent)
if [ "$STATUS" -eq 404 ]; then
    echo "   ✓ Returns 404 for non-existent article"
else
    echo "   ✗ Expected 404, got $STATUS"
fi

# Test 6: Update article status
echo "6. Testing PATCH /api/articles/:id..."
RESPONSE=$(curl -s -X PATCH -H "Content-Type: application/json" \
    -d '{"status": "needs_review", "reviewer_notes": "Test update"}' \
    http://localhost:3000/api/articles/art-2026-06-08-002)
if echo "$RESPONSE" | jq -e '.status == "needs_review"' > /dev/null; then
    echo "   ✓ Update article status works"
else
    echo "   ✗ Update article status failed"
fi

# Test 7: Invalid status validation
echo "7. Testing PATCH validation..."
STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X PATCH -H "Content-Type: application/json" \
    -d '{"status": "invalid"}' \
    http://localhost:3000/api/articles/art-2026-06-08-001)
if [ "$STATUS" -eq 400 ]; then
    echo "   ✓ Returns 400 for invalid status"
else
    echo "   ✗ Expected 400, got $STATUS"
fi

echo ""
echo "All tests completed!"
cleanup 0