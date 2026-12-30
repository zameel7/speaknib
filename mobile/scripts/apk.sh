#!/bin/sh
# An installable APK for 64-bit phones, signed with the debug key: for trying out, not for the store.
set -e
cd "$(dirname "$0")/.."
./scripts/engine.sh
npx expo prebuild --platform android --no-install
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a -Dorg.gradle.jvmargs="-Xmx2g -XX:MaxMetaspaceSize=1g" --max-workers=4
ls -l app/build/outputs/apk/release/*.apk
