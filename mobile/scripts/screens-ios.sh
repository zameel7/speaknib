#!/bin/sh
# Goes through the first run in the simulator and takes a picture of each screen: screens-ios.sh Speaknib.app folder
# Those of the iPhone go into the folder, those of the iPad into ipad/ in it.
# Needs Maestro (https://maestro.mobile.dev).
set -e
app="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
mkdir -p "$2"
out="$(cd "$2" && pwd)"
flow="$(cd "$(dirname "$0")" && pwd)/screens-ios.yaml"

# the biggest ones of the newest system: the App Store scales its pictures down for the others
newest() {
  xcrun simctl list devices available -j | python3 -c '
import json, re, sys
all = [(tuple(map(int, re.findall(r"\d+", system.rsplit(".", 1)[1]))), d["name"], d["udid"])
       for system, devices in json.load(sys.stdin)["devices"].items() if "iOS" in system
       for d in devices if re.search(sys.argv[1], d["name"])]
print(max(all)[2])' "$1"
}
# the first start on a rented Mac takes minutes
export MAESTRO_DRIVER_STARTUP_TIMEOUT=600000 MAESTRO_CLI_NO_ANALYTICS=1

pictures() {
  device="$(newest "$1")"; to="$2"
  mkdir -p "$to"
  xcrun simctl boot "$device"
  xcrun simctl bootstatus "$device" -b >/dev/null
  xcrun simctl status_bar "$device" override --time 9:41 --batteryState charged --batteryLevel 100 --wifiBars 3 --cellularBars 4
  xcrun simctl install "$device" "$app"
  xcrun simctl privacy "$device" grant microphone com.speaknib.www
  xcrun simctl spawn "$device" defaults write -g AppleKeyboards -array com.speaknib.www.keyboard "en_US@sw=QWERTY;hw=Automatic"
  (cd "$to" && maestro --device "$device" test --test-output-dir "$to/run" "$flow") || { xcrun simctl io "$device" screenshot "$to/failed.png"; failed=1; }
  # it keeps them in a folder of its own for each run
  find "$to/run" -name "[0-9a]-*.png" -exec cp {} "$to" \;
  rm -rf "$to/run"
  xcrun simctl shutdown "$device"
}
failed=0
pictures "Pro Max$" "$out"
pictures "^iPad Pro 13" "$out/ipad"
ls "$out" "$out/ipad"
exit $failed
