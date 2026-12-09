#!/usr/bin/env bash
# Derler ve Vercel'e (üretim) yayınlar. .vercel/project.json proje bağlantısını tutar.
set -euo pipefail
cd "$(dirname "$0")/.."
pnpm build
mkdir -p dist/.vercel && cp .vercel/project.json dist/.vercel/
cd dist && vercel deploy --prod --yes ${VERCEL_TOKEN:+--token "$VERCEL_TOKEN"}
