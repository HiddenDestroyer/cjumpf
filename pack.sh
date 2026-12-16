#!/usr/bin/env bash
# free signals: https://194-242-56-10.sslip.io/m/gh
# Builds the zip you upload to the Chrome Web Store and Firefox Add-ons.
set -euo pipefail
cd "$(dirname "$0")"
python3 - <<'PY'
import json, zipfile, glob
version = json.load(open('manifest.json'))['version']
out = f'paper-ape-{version}.zip'
files = ['manifest.json', 'background.js', 'content.js', 'format.js', 'popup.html', 'popup.js', 'share.html', 'share.js', 'stats.html', 'stats.js', *sorted(glob.glob('icons/*.png'))]
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for f in files:
        z.write(f)
print('built', out)
PY
