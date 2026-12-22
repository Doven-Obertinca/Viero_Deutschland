#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$HOME/viero-production"
id=$1 stage=$2 digest=$3 source_sha=$4
[[ $id =~ ^[0-9]+-[0-9]+$ && $stage =~ ^tmp/upload\.[a-zA-Z0-9]{8}$ ]]
[[ $digest == rollback && $source_sha == retained ]] || [[ $digest =~ ^[a-f0-9]{64}$ && $source_sha =~ ^[a-f0-9]{40}$ ]]
[[ -d tmp && ! -L tmp && ! -L $stage && -f viero.cjs && ! -L viero.cjs ]]
exec 9>tmp/deploy.lock
flock -n 9 || { echo deploymentBusy; exit 1; }
log() { echo "$(date -u +%FT%TZ) $id $source_sha $digest $*" | tee -a deployment.log; }
switch() {
  ln -s "$1" "$stage/$2.new" && mv -Tf "$stage/$2.new" "$2"
}
restart() {
  touch tmp/restart.txt || return 1
  if [[ $HOME == /home/dovedkhu ]] && command -v cloudlinux-selector >/dev/null; then
    timeout 30 cloudlinux-selector restart --json --interpreter nodejs --app-root viero-production >/dev/null 2>&1 || return 1
  fi
}
health() {
  timeout 120 bash "$stage/namecheap-inspect.sh" production || return 1
  local build
  build=$(cat current/.next/BUILD_ID) || return 1
  [[ $build =~ ^[A-Za-z0-9_-]+$ ]] || return 1
  [[ $(curl -qfsS --max-time 10 --resolve viero-deutschland.de:443:198.54.126.125 -o /dev/null -w '%{http_code}' "https://viero-deutschland.de/_next/static/$build/_buildManifest.js") == 200 ]]
}
log preflight
if [[ $digest != rollback ]]; then health; fi
old=$(readlink current)
prior=$(readlink previous)
target=releases/$id
[[ $old =~ ^releases/[0-9]+-[0-9]+$ && $prior =~ ^releases/[0-9]+-[0-9]+$ && ! -L releases && ! -L $target ]]
if [[ $digest == rollback ]]; then
  [[ $target == "$prior" && $target != "$old" ]]
else
  archive=$stage/$id.tar.gz
  printf '%s  %s\n' "$digest" "$archive" | sha256sum -c -
  gzip -t "$archive"
  mkdir "$stage/unpacked"
  tar --no-same-owner --no-same-permissions -xzf "$archive" -C "$stage/unpacked"
  if [[ -d $target ]]; then
    [[ $target != "$old" && $target != "$prior" ]]
    diff -qr --no-dereference "$stage/unpacked" "$target" >/dev/null
  else
    mv -T "$stage/unpacked" "$target"
  fi
fi
for file in server.js .next/BUILD_ID .next/static public node_modules/next; do
  test -e "$target/$file"
done
restore() {
  trap - EXIT HUP TERM INT
  log rollback || true
  if switch "$old" current && switch "$prior" previous && restart && health; then
    log restored
  else
    log ROLLBACK_FAILED
  fi
  exit 1
}
trap restore EXIT
trap 'exit 1' HUP TERM INT
switch "$target" current
switch "$old" previous
restart
health
log healthy
trap - EXIT HUP TERM INT
