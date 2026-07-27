#!/usr/bin/env bash
set -euo pipefail

if [[ ! -f src/middleware.ts ]]; then
  echo "Missing src/middleware.ts — with the src/ layout, middleware must live beside src/app/."
  exit 1
fi

if [[ -f middleware.ts ]]; then
  echo "Found middleware.ts at the project root; move it to src/middleware.ts instead."
  exit 1
fi

echo "Middleware placement OK"
