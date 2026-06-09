#!/bin/bash

# Start the Reports Dashboard server via portless
# Usage: ./start.sh

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

echo "Starting Reports Dashboard server..."

# Start portless proxy if not running
if ! portless list > /dev/null 2>&1; then
  echo "Starting portless proxy..."
  portless proxy start
fi

# Start server via portless (portless handles port assignment and HTTPS)
echo "Starting server via portless..."
portless reports node server.js
