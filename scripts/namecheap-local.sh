#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
repo=Doven-Obertinca/Viero_Deutschland
host=dovedkhu@198.54.126.125
opts=(-o StrictHostKeyChecking=yes -o BatchMode=yes -o IdentitiesOnly=yes -o ConnectTimeout=10 -o ServerAliveInterval=15 -o ServerAliveCountMax=3 -i "$HOME/.ssh/viero_namecheap_deploy")
remote() { ssh "${opts[@]}" -p 21098 "$host" "$@"; }
if [[ $1 == inspect ]]; then
  remote 'bash -s -- production' < scripts/namecheap-inspect.sh
  exit
fi
if [[ $1 == rollback ]]; then
  [[ $2 =~ ^[0-9]+-[0-9]+$ ]]
  stage=$(remote 'cd viero-production && mktemp -d tmp/upload.XXXXXXXX')
  [[ $stage =~ ^tmp/upload\.[a-zA-Z0-9]{8}$ ]]
  scp "${opts[@]}" -P 21098 scripts/namecheap-inspect.sh "$host:viero-production/$stage/"
  remote "bash -s -- $2 $stage rollback retained" < scripts/namecheap-transaction.sh
  exit
fi
id=$1
[[ $id =~ ^[0-9]+-[0-9]+$ ]]
run=${id%-*}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
sha=$(gh api "repos/$repo/actions/runs/$run" --jq 'select(.path==".github/workflows/deploy-namecheap.yml" and .head_branch=="main" and .event=="workflow_dispatch" and .conclusion=="success") | "\(.id)-\(.run_attempt) \(.head_sha)"')
[[ $sha == "$id $(gh api "repos/$repo/commits/main" --jq .sha)" ]]
gh run view "$run" -R "$repo" --log | grep -F 'SITE_URL: https://viero-deutschland.de' >/dev/null
gh run download "$run" -R "$repo" -n "viero-production-$id" -D "$work"
digest=$(shasum -a 256 "$work/$id.tar.gz" | cut -d' ' -f1)
[[ $(cat "$work/$id.sha256") == "$digest  $id.tar.gz" ]]
python3 scripts/namecheap-archive.py "$work/$id.tar.gz"
echo "$sha $digest"
remote 'bash -s -- production' < scripts/namecheap-inspect.sh
[[ ${2:-} == --check ]] && exit 0
[[ $# == 1 ]]
stage=$(remote 'cd viero-production && mktemp -d tmp/upload.XXXXXXXX')
[[ $stage =~ ^tmp/upload\.[a-zA-Z0-9]{8}$ ]]
# Never select a partial upload. Retries reuse the validated local download.
for attempt in 1 2 3; do
  if scp "${opts[@]}" -P 21098 "$work/$id.tar.gz" scripts/namecheap-inspect.sh "$host:viero-production/$stage/"; then
    break
  fi
  [[ $attempt != 3 ]] || exit 1
  sleep "$attempt"
done
[[ $(gh api "repos/$repo/commits/main" --jq .sha) == "${sha#* }" ]]
remote "bash -s -- $id $stage $digest ${sha#* }" < scripts/namecheap-transaction.sh
