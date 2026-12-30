#!/bin/sh
# Puts an app into a .dmg with our own window (src-tauri/dmg): dmg-mac.sh Speaknib.app Speaknib.dmg
# Tauri can do this too, but only by remote-controlling Finder, which macOS asks about each time.
set -eu
here="$(cd "$(dirname "$0")/.." && pwd)"
tools="${CARGO_TARGET_DIR:-$here/src-tauri/target}/dmgbuild"
[ -x "$tools/bin/dmgbuild" ] || { python3 -m venv "$tools"; "$tools/bin/pip" install -q dmgbuild==2.0.0; }
rm -f "$2"
"$tools/bin/dmgbuild" -s "$here/src-tauri/dmg/settings.py" -D app="$1" -D background="$here/src-tauri/dmg/background.tiff" -D icon="$here/src-tauri/icons/icon.icns" Speaknib "$2"
