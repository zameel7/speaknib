#!/bin/sh
# Builds the speech engine for phones and takes over the language list of the desktop app.
# Needs: rustup target add aarch64-linux-android; cargo install cargo-ndk; the Android NDK.
# For an emulator on a PC as well: ABIS="arm64-v8a x86_64", and the target x86_64-linux-android.
set -e
targets=""
for abi in ${ABIS:-arm64-v8a}; do targets="$targets -t $abi"; done
cd "$(dirname "$0")/.."
mkdir -p src/generated
cp ../src-tauri/catalog.json ../src-tauri/names.json src/generated/
cd engine
cargo ndk $targets -P 24 -o ../modules/speaknib/android/src/main/jniLibs build --release
