#!/bin/sh
# Signs the bundle that GitHub built, for the Play Store: sign-android.sh app-release.aab Speaknib.aab
# ANDROID_KEY is a folder with upload.jks and password.txt.
set -eu
cp "$1" "$2"
# the debug signature it was built with
zip -qd "$2" 'META-INF/*.SF' 'META-INF/*.RSA' 'META-INF/MANIFEST.MF' >/dev/null || true
jarsigner -keystore "$ANDROID_KEY/upload.jks" -storepass:file "$ANDROID_KEY/password.txt" -sigalg SHA256withRSA -digestalg SHA-256 "$2" upload >/dev/null
jarsigner -verify "$2" | grep -q "jar verified"
keytool -printcert -jarfile "$2" | grep -E "Owner|SHA256:"
