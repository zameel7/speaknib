#!/bin/sh
# Signed, notarized .dmg from the app that GitHub built: release-mac.sh Speaknib-mac.zip Speaknib.dmg
# ~/.apple-signing/notary.env sets APPLE_API_ISSUER, APPLE_API_KEY (the key's ID) and APPLE_API_KEY_PATH (its .p8 file):
# an App Store Connect team key.
set -eu
. "$HOME/.apple-signing/notary.env"
who="${APPLE_SIGNING_IDENTITY:-Developer ID Application}"
here="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
notarize() { xcrun notarytool submit "$1" --issuer "$APPLE_API_ISSUER" --key-id "$APPLE_API_KEY" --key "$APPLE_API_KEY_PATH" --wait; }

ditto -x -k "$1" "$work"
app="$work/Speaknib.app"
codesign --force --sign "$who" --timestamp --options runtime --entitlements "$here/src-tauri/Entitlements.plist" "$app"
ditto -c -k --keepParent "$app" "$work/app.zip"
notarize "$work/app.zip"
xcrun stapler staple "$app"
"$here/scripts/dmg-mac.sh" "$app" "$2"
codesign --sign "$who" --timestamp "$2"
notarize "$2"
xcrun stapler staple "$2"
