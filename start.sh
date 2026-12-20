#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo "============================================================"
echo "  NoteForge Local — 100% Offline Engineering Workspace"
echo "  Storage Directory: $(pwd)/workspace_data"
echo "============================================================"

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js is required (v18+)."
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "[1/3] Installing dependencies..."
  npm install
fi

if [ ! -f "dist/index.html" ] || [ ! -f "dist-server/server/index.js" ]; then
  echo "[2/3] Building production client & server bundles..."
  npm run build
fi

export PORT="${PORT:-3456}"
echo "[3/3] Starting NoteForge Local at http://127.0.0.1:${PORT} ..."

(
  sleep 1.5
  if command -v xdg-open >/dev/null 2>&1; then
    xdg-open "http://127.0.0.1:${PORT}" >/dev/null 2>&1 || true
  elif command -v open >/dev/null 2>&1; then
    open "http://127.0.0.1:${PORT}" >/dev/null 2>&1 || true
  fi
) &

exec node dist-server/server/index.js
