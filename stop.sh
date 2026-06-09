#!/bin/bash

# Stop the Reports Dashboard server and portless proxy
# Usage: ./stop.sh

set -e

echo "Stopping Reports Dashboard server..."

# Kill node server.js processes
if pgrep -f "node server.js" > /dev/null; then
  pkill -f "node server.js"
  echo "Server stopped"
else
  echo "Server not running"
fi

# Stop portless proxy
echo "Stopping portless proxy..."
portless proxy stop 2>/dev/null || true

echo "Done"
