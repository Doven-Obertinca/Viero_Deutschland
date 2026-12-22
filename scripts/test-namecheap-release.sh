#!/usr/bin/env bash
set -euo pipefail
export HOME
HOME=$(mktemp -d "$PWD/.next/rehearsal.XXXXXXXX")
root="$HOME/viero-production"
mkdir -p "$root" "$HOME/app/.next/static" "$HOME/app/public" "$HOME/app/node_modules/next"
touch "$HOME/app/server.js"
for id in 1-1 2-1; do
  echo "$id" > "$HOME/app/.next/BUILD_ID"
  tar -czf "$root/$id.tar.gz" -C "$HOME/app" .
  (cd "$root" && sha256sum "$id.tar.gz" > "$id.sha256")
  bash scripts/namecheap-release.sh production deploy "$id"
  test "$(cat "$root/current/.next/BUILD_ID")" = "$id"
done
bash scripts/namecheap-release.sh production rollback 3-1
test "$(cat "$root/current/.next/BUILD_ID")" = 1-1
test -f "$root/tmp/restart.txt"
test -f "$root/viero.cjs"
