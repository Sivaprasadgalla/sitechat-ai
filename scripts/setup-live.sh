#!/usr/bin/env bash
# Creates the tables and your admin login on the live database.
# Usage: scripts/setup-live.sh        Safe to run again: it updates the tables and resets the password.
set -euo pipefail
cd "$(dirname "$0")/../platform"

read -rp "Your admin email: " email
echo "Paste DATABASE_URL (it stays hidden), then press Enter:"
url=""
while [ -z "$url" ]; do
  IFS= read -rs line || { echo "No database address given." >&2; exit 1; }
  # Accepts the bare address, or a DATABASE_URL=... line from Vercel.
  [[ $line =~ postgres(ql)?://[^\"\'[:space:]]+ ]] && url="${BASH_REMATCH[0]}"
done
while IFS= read -rs -t 0.3 _; do :; done # drop anything else that was pasted
echo "Got it."

# Table changes need a direct connection, not Neon's pooled one.
export DATABASE_URL="${url/-pooler./.}" DATABASE_URL_UNPOOLED=""
pnpm -s db:migrate
# Empty on purpose, so the local test password in .env.local is never used here.
ADMIN_PASSWORD="" pnpm -s admin:create "$email"
