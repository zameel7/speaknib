#!/bin/sh
# Signed, notarized .dmg. ~/.apple-signing/notary.env sets APPLE_API_ISSUER, APPLE_API_KEY (the key's ID) and
# APPLE_API_KEY_PATH (its .p8 file): an App Store Connect team key.
set -eu
. "$HOME/.apple-signing/notary.env"
export APPLE_API_ISSUER APPLE_API_KEY APPLE_API_KEY_PATH
export APPLE_SIGNING_IDENTITY="${APPLE_SIGNING_IDENTITY:-Developer ID Application}"
cd "$(dirname "$0")/.."
version=$(node -p 'require("./package.json").version')
out="${CARGO_TARGET_DIR:-$PWD/src-tauri/target}/release/bundle"
dmg="$out/dmg/Speaknib_${version}_aarch64.dmg"
# signs and notarizes the app
npx tauri build --bundles app
mkdir -p "$out/dmg"
./scripts/dmg-mac.sh "$out/macos/Speaknib.app" "$dmg"
codesign --sign "$APPLE_SIGNING_IDENTITY" --timestamp "$dmg"
xcrun notarytool submit "$dmg" --issuer "$APPLE_API_ISSUER" --key-id "$APPLE_API_KEY" --key "$APPLE_API_KEY_PATH" --wait
xcrun stapler staple "$dmg"
echo "$dmg"
