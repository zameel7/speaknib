#!/bin/sh
# Draws the store pictures from store/art.html: the App Store's product page header and search result, and Google Play's feature graphic.
set -e
cd "$(dirname "$0")/../store"
chrome="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
draw() {
  "$chrome" --headless=new --hide-scrollbars --allow-file-access-from-files --user-data-dir="$(mktemp -d)" --virtual-time-budget=2000 \
    --window-size="$2" --screenshot="$PWD/graphics/$1.png" "file://$PWD/art.html#$3" 2>/dev/null
}
draw app-store-header-3840x1646 3840,1646 header &
draw app-store-search-3840x2560 3840,2560 search &
draw play-feature-1024x500 1024,500 play &
wait
sips -z 512 512 ../assets/icon.png --out graphics/play-icon-512.png >/dev/null
