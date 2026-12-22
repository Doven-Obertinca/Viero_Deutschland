#!/usr/bin/env bash
set -euo pipefail
umask 077
case "$1" in
  preview) root="$HOME/viero-next-release" ;;
  production) echo "Use scripts/namecheap-local.sh" >&2; exit 2 ;;
  *) exit 2 ;;
esac
cd "$root"
[[ "$3" =~ ^[0-9]+-[0-9]+$ ]]
mkdir -p releases tmp
switch_link() {
  ln -s "$1" "$2.$3"
  if [[ "$(uname)" == Darwin ]]; then
    mv -fh "$2.$3" "$2"
  else
    mv -Tf "$2.$3" "$2"
  fi
}
old=$(readlink current || true)
if [[ "$2" == rollback ]]; then
  target=$(readlink previous)
elif [[ "$2" == deploy ]]; then
  target="releases/$3"
  sha256sum -c "$3.sha256"
  mkdir "$target"
  tar -xzf "$3.tar.gz" -C "$target"
else
  exit 2
fi
[[ "$target" =~ ^releases/[0-9]+-[0-9]+$ ]]
for file in server.js .next/BUILD_ID .next/static public node_modules/next; do
  test -e "$target/$file"
done
if [[ -n "$old" ]]; then
  [[ "$old" =~ ^releases/[0-9]+-[0-9]+$ ]]
  switch_link "$old" previous "$3"
fi
# Passenger startup file stays outside immutable Next builds.
if [[ ! -e viero.cjs ]]; then
  printf '%s\n' 'require("./current/server.js");' > viero.cjs
fi
switch_link "$target" current "$3"
touch tmp/restart.txt
printf 'Selected %s (previous %s)\n' "$target" "$old"
