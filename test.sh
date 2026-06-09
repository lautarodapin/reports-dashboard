#!/bin/bash

# Test script for Reports Dashboard
# This script verifies that the dashboard is working correctly

PORT=${PORT:-3000}

echo "Testing Reports Dashboard..."
echo ""

# Test 1: Check if server is running
echo "1. Checking if server is running..."
if curl -s http://localhost:$PORT/api/reports > /dev/null; then
  echo "   ✓ Server is running on localhost:$PORT"
else
  echo "   ✗ Server is not running on localhost:$PORT"
  exit 1
fi

# Test 2: Check API response
echo "2. Testing API response..."
API_RESPONSE=$(curl -s http://localhost:$PORT/api/reports)
if echo "$API_RESPONSE" | jq -e '.[0].filename' > /dev/null; then
  echo "   ✓ API returns valid JSON with report data"
else
  echo "   ✗ API response is invalid"
  exit 1
fi

# Test 3: Check report count
echo "3. Checking report count..."
REPORT_COUNT=$(echo "$API_RESPONSE" | jq length)
if [ "$REPORT_COUNT" -gt 0 ]; then
  echo "   ✓ Found $REPORT_COUNT report(s)"
else
  echo "   ✗ No reports found"
  exit 1
fi

# Test 4: Check report detail endpoint
echo "4. Testing report detail endpoint..."
FIRST_REPORT=$(echo "$API_RESPONSE" | jq -r '.[0].filename')
DETAIL_RESPONSE=$(curl -s "http://localhost:$PORT/api/reports/$FIRST_REPORT")
if echo "$DETAIL_RESPONSE" | jq -e '.content' > /dev/null; then
  echo "   ✓ Report detail endpoint works"
else
  echo "   ✗ Report detail endpoint failed"
  exit 1
fi

# Test 5: Check if dashboard HTML loads
echo "5. Testing dashboard HTML..."
HTML_RESPONSE=$(curl -s http://localhost:$PORT/)
if echo "$HTML_RESPONSE" | grep -q "Collector Foundry"; then
  echo "   ✓ Dashboard HTML loads correctly"
else
  echo "   ✗ Dashboard HTML failed to load"
  exit 1
fi

# Test 6: Check if CSS loads
echo "6. Testing CSS file..."
CSS_RESPONSE=$(curl -s http://localhost:$PORT/style.css)
if echo "$CSS_RESPONSE" | grep -q "font-family"; then
  echo "   ✓ CSS file loads correctly"
else
  echo "   ✗ CSS file failed to load"
  exit 1
fi

# Test 7: Check if JavaScript loads
echo "7. Testing JavaScript file..."
JS_RESPONSE=$(curl -s http://localhost:$PORT/app.js)
if echo "$JS_RESPONSE" | grep -q "DOMContentLoaded"; then
  echo "   ✓ JavaScript file loads correctly"
else
  echo "   ✗ JavaScript file failed to load"
  exit 1
fi

echo ""
echo "All tests passed! ✓"
echo ""
echo "Dashboard is accessible at:"
echo "  - http://localhost:$PORT"
echo "  - https://reports.localhost/ (via portless)"
echo ""
echo "API endpoints:"
echo "  - List reports: http://localhost:$PORT/api/reports"
echo "  - Get report: http://localhost:$PORT/api/reports/{filename}"