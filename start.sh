#!/usr/bin/env bash
# Start Mind Light locally in Plain Mode (no AI API keys required).
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "${ROOT_DIR}"

export VITE_PHIL_MODE="${VITE_PHIL_MODE:-off}"
export PHIL_MODE="${PHIL_MODE:-off}"

if command -v supabase >/dev/null 2>&1 && command -v docker >/dev/null 2>&1; then
  echo "Starting local Supabase (Postgres 17 + RLS + Edge Functions)..."
  supabase start
  echo "Starting Mind Light web workspace at http://localhost:5173..."
  cd "${ROOT_DIR}/app"
  if [ ! -d node_modules ]; then
    npm install
  fi
  npm run dev
elif command -v docker >/dev/null 2>&1; then
  echo "Starting Postgres 17 + Mind Light via Docker Compose (Plain Mode)..."
  docker compose -f "${ROOT_DIR}/deploy/docker-compose.yml" up
else
  echo "Docker is not running. Starting frontend dev server only from ./app..."
  cd "${ROOT_DIR}/app"
  if [ ! -d node_modules ]; then
    npm install
  fi
  npm run dev
fi
