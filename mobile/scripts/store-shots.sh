#!/bin/sh
# Puts the words above real pictures of the app, for the store pages: store-shots.sh folder-of-screens play|iphone|ipad
# The pictures come from GitHub's "mobile" run: android-screens and ios-screens.
set -e
from="$(cd "$1" && pwd)"; kind="$2"
cd "$(dirname "$0")/../store"
chrome="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
case $kind in play) size=1080,1920;; iphone) size=1320,2868;; ipad) size=2064,2752; wide=1;; esac
mkdir -p "screenshots/$kind"
shot() {
  [ -f "$from/$2.png" ] || { echo "no $2"; return 0; }
  url="$(node -p 'const [w,s,t,d]=process.argv.slice(1); "file://"+process.cwd()+"/shot.html?"+new URLSearchParams({words:w,screen:"file://"+s,tone:t,wide:d})' "$3" "$from/$2.png" "$4" "$wide")"
  "$chrome" --headless=new --hide-scrollbars --allow-file-access-from-files --user-data-dir="$(mktemp -d)" --virtual-time-budget=3000 \
    --window-size="$size" --screenshot="$PWD/screenshots/$kind/$1.png" "$url" 2>/dev/null
}
if [ $kind = play ]; then
  shot 1 6-keyboard "Talk instead of typing" amber & shot 2 2-how "Hold, talk, let go" white & shot 3 3-language "It hears your language" amber & wait
  shot 4 8-dictionary "Names, spelled right" white & shot 5 a-snippets "Say a little, type a lot" amber & shot 6 9-style "Your style in every app" white & wait
  shot 7 7-home "Works without internet" ink & shot 8 b-settings "Your voice stays on your phone" white & wait
else
  # the simulator can't show our keyboard, so these are the screens that say most
  shot 1 1-hello "Talk instead of typing" ink & shot 2 2-how "Hold, talk, let go" white & shot 3 3-language "It hears your language" amber & wait
  shot 4 8-dictionary "Names, spelled right" white & shot 5 7-home "Works without internet" amber & shot 6 9-style "Formal or casual" white & wait
fi
ls "screenshots/$kind"
