#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

VERSION="$(node -e 'const m = JSON.parse(require("node:fs").readFileSync("manifest.json", "utf8")); console.log(m.version);')"
OUT_ZIP="dutymeter-quick-checker-${VERSION}.zip"

echo "Validating manifest.json..."
node -e '
  const fs = require("node:fs");
  const m = JSON.parse(fs.readFileSync("manifest.json", "utf8"));
  if (m.manifest_version !== 3) throw new Error("Expected manifest_version 3");
  if (!m.browser_specific_settings?.gecko?.id) throw new Error("Missing gecko.id");
  console.log("Manifest OK:", m.name, "v" + m.version);
'

if [[ ! -f icons/icon-48.png || ! -f icons/icon-128.png ]]; then
  echo "Generating PNG icons..."
  node scripts/generate-icons.mjs
fi

rm -f "$OUT_ZIP"

zip -r -X "$OUT_ZIP" \
  manifest.json \
  popup.html \
  popup.css \
  popup.js \
  LICENSE \
  src \
  icons \
  -x "*.DS_Store" "*__MACOSX*"

echo "Built $OUT_ZIP ($(wc -c < "$OUT_ZIP" | tr -d ' ') bytes)"
unzip -l "$OUT_ZIP"
