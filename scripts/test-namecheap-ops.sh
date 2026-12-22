#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node <<'JS'
const assert = require("node:assert/strict");
const code = require("node:fs").readFileSync("scripts/namecheap-inspect.sh","utf8");
const scan = code.slice(code.indexOf("function scan()"),code.indexOf("let matches = scan()"));
const fs = {
  readdirSync:()=>["1","2","3","4"],
  statSync:d=>({uid:d.endsWith("1") ? -1 : process.getuid()}),
  readlinkSync:d=>d.endsWith("exe") ? process.execPath : d.includes("/2/") ? "preview" : "production",
  realpathSync:x=>x,
  readFileSync:d=>d.endsWith("comm")?"next-server (v1":"KEY=fake\0"
};
const run = new Function("fs","release",scan+"return scan()")
assert.deepEqual(run(fs,"production").map(m=>m.pid),["3","4"]);
fs.readdirSync=()=>["1","2","3"];
assert.equal(run(fs,"production").length,1);
fs.readdirSync=()=>[];
assert.equal(run(fs,"production").length,0);
JS
export HOME
HOME=$(mktemp -d)
trap 'rm -rf "$HOME"' EXIT
python3 - "$HOME" <<'PY'
import sys,tarfile,subprocess
for name in ["../escape","/absolute",".env.production","link"]:
    path=sys.argv[1]+"/bad.gz"
    with tarfile.open(path,"w:gz") as t:
        for f in ["server.js",".next/BUILD_ID",".next/static","public","node_modules/next",name]:
            m=tarfile.TarInfo(f)
            if f=="link":
                m.type=tarfile.SYMTYPE
                m.linkname="../outside"
            t.addfile(m)
    assert subprocess.call(["python3","scripts/namecheap-archive.py",path]) != 0
PY
[[ $(uname) == Linux ]] || exit 0
root="$HOME/viero-production"
stage=tmp/upload.12345678
mkdir -p "$root/$stage" "$root/releases" "$HOME/bin" "$HOME/app/.next/static" "$HOME/app/public" "$HOME/app/node_modules/next"
touch "$root/viero.cjs" "$HOME/app/server.js"
echo build > "$HOME/app/.next/BUILD_ID"
ln -s releases/1-1 "$root/current"
ln -s releases/0-1 "$root/previous"
for id in 0-1 1-1; do cp -R "$HOME/app" "$root/releases/$id"; done
echo '[[ $(readlink current) != releases/2-1 ]]' > "$root/$stage/namecheap-inspect.sh"
curl() { echo 200; }
export -f curl
run() {
  bash scripts/namecheap-transaction.sh "$id" "$stage" "$1" 0000000000000000000000000000000000000000
}
for id in 2-1 3-1; do
  file="$root/$stage/$id.tar.gz"
  tar -czf "$file" -C "$HOME/app" .
  digest=$(sha256sum "$file" | cut -d' ' -f1)
  if run "$(printf '%064d' 0)"; then exit 1; fi
  if (flock 8; run "$digest") 8>"$root/tmp/deploy.lock"; then exit 1; fi
  if [[ $id == 2-1 ]]; then
    if run "$digest"; then exit 1; fi
    grep -q restored "$root/deployment.log"
    [[ $(readlink "$root/current") == releases/1-1 && $(readlink "$root/previous") == releases/0-1 ]]
  else
    run "$digest"
    [[ $(readlink "$root/current") == releases/3-1 && $(readlink "$root/previous") == releases/1-1 ]]
  fi
done
bash scripts/namecheap-transaction.sh 1-1 "$stage" rollback retained
[[ $(readlink "$root/current") == releases/1-1 && $(readlink "$root/previous") == releases/3-1 ]]

# Exercise the local entry point and real transaction with no network or credentials.
fixture=$HOME/fixture
mkdir "$fixture"
cp "$root/$stage/3-1.tar.gz" "$fixture/4-1.tar.gz"
(cd "$fixture" && sha256sum 4-1.tar.gz > 4-1.sha256)
export fixture
gh() {
  case "$1 $2" in
    "api "*runs/4) echo "4-1 0000000000000000000000000000000000000000" ;;
    "api "*commits/main) echo 0000000000000000000000000000000000000000 ;;
    "run view") echo 'SITE_URL: https://viero-deutschland.de' ;;
    "run download") cp "$fixture"/4-1.* "${!#}/" ;;
    *) return 1 ;;
  esac
}
ssh() {
  case "${!#}" in
    "bash -s -- production") cat >/dev/null ;;
    "cd viero-production && mktemp -d tmp/upload.XXXXXXXX") (cd "$HOME/viero-production" && mktemp -d tmp/upload.XXXXXXXX) ;;
    "bash -s -- 4-1 "*) bash -c "${!#}" ;;
    *) return 1 ;;
  esac
}
scp() {
  local dest="${!#}"
  dest="$HOME/${dest#*:}"
  if [[ ! -e $fixture/interrupted ]]; then
    touch "$fixture/interrupted" "$dest/4-1.tar.gz"
    return 1
  fi
  cp "${@: -3:1}" "$dest/"
  echo 'exit 0' > "$dest/namecheap-inspect.sh"
}
export -f gh ssh scp
bash scripts/namecheap-local.sh 4-1
[[ $(readlink "$root/current") == releases/4-1 && -e $fixture/interrupted ]]
