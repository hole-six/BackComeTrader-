#!/usr/bin/env bash
# For each page slug: navigate the area browser (CDP 9341), run REA analyze-web-bundle + inspect-web-page (with scripts) + export-web-scripts.
# Usage: bash devtools/rea-home-static-batch.sh <slug> [<slug>...]   slug like vi_partner  (=> https://backcom.io/vi/partner)
O=docs/research/rea/home-static; T=${REA_T:-$(bash devtools/rea.sh list-browser-targets http://127.0.0.1:9341 --json 2>/dev/null | node -e "const j=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(j.normalized_result.targets[0].target_id)")}; EP=http://127.0.0.1:9341
for s in "$@"; do
  url="https://backcom.io/$(echo "$s" | sed 's#_#/#')"
  echo "=== $s -> $url"
  node devtools/rea-home-static-probe.cjs "$url" "$O/flows/noop.js" >/dev/null 2>&1
  [ -f "$O/bundles/$s-bundle.json" ] || bash devtools/rea.sh analyze-web-bundle $EP $T --observation-ms 2500 --detail summary --evidence_output "$O/bundles/$s-bundle.json" 2>&1 | grep -E "^  evidence_id|parent_evidence_id" | head -2
  [ -f "$O/bundles/$s-inspect.json" ] || bash devtools/rea.sh inspect-web-page $EP $T --observation-ms 1500 --include-script-sources --include-storage-keys --include-json-body-shapes --detail summary --evidence_output "$O/bundles/$s-inspect.json" 2>&1 | grep -E "^  evidence_id|parent_evidence_id" | head -2
  node -e "const fs=require('fs');const e=JSON.parse(fs.readFileSync('$O/bundles/$s-inspect.json','utf8'));fs.writeFileSync('$O/.nr-$s.json',JSON.stringify(e.records[0].normalized_result))"
  [ -d "$O/scripts/$s" ] || bash devtools/rea.sh export-web-scripts "$O/.nr-$s.json" "$O/scripts/$s" 2>&1 | grep -E "^evidence_id"
  rm -f "$O/.nr-$s.json"
done
