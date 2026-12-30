#!/bin/sh
# Signs the app that GitHub built, for TestFlight and the App Store: sign-ios.sh speaknib-iphoneos.zip Speaknib.ipa
# IOS_DIST is a folder with distribution.p12 and p12-password.txt, IOS_PROFILES one with app.mobileprovision and
# keyboard.mobileprovision. The certificate goes into a keychain of its own, which is deleted afterwards.
set -eu
zip="$1"; ipa="$2"
work="$(mktemp -d)"; chain="$work/sign.keychain-db"
trap 'security delete-keychain "$chain" 2>/dev/null; rm -rf "$work"' EXIT
mkdir "$work/Payload"
ditto -x -k "$zip" "$work/Payload"
app="$work/Payload/Speaknib.app"; keyboard="$app/PlugIns/SpeaknibKeyboard.appex"

lock="$(openssl rand -hex 16)"
security create-keychain -p "$lock" "$chain"
security unlock-keychain -p "$lock" "$chain"
security import "$IOS_DIST/distribution.p12" -k "$chain" -P "$(tr -d '\n' < "$IOS_DIST/p12-password.txt")" -T /usr/bin/codesign >/dev/null
security set-key-partition-list -S apple-tool:,apple: -s -k "$lock" "$chain" >/dev/null
who="$(security find-identity -p codesigning "$chain" | awk '/Apple Distribution/ { print $2; exit }')"

sign() { codesign --force --keychain "$chain" --sign "$who" --timestamp=none "$@"; }
rights() { security cms -D -i "$1" | plutil -extract Entitlements xml1 -o "$2" - && plutil -remove keychain-access-groups "$2"; }
find "$app/Frameworks" -maxdepth 1 \( -name '*.framework' -o -name '*.dylib' \) 2>/dev/null | while read -r f; do sign "$f"; done
for part in keyboard app; do
  [ $part = app ] && at="$app" || at="$keyboard"
  cp "$IOS_PROFILES/$part.mobileprovision" "$at/embedded.mobileprovision"
  rights "$at/embedded.mobileprovision" "$work/$part.plist"
  sign --entitlements "$work/$part.plist" --generate-entitlement-der "$at"
done
codesign --verify --deep --strict "$app"
rm -f "$ipa"
ditto -c -k --norsrc --keepParent "$work/Payload" "$ipa"
