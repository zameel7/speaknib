#!/bin/sh
# Builds the speech engine for iPhones and the simulator, and takes over the language list of the desktop app.
# Needs Xcode and: rustup target add aarch64-apple-ios aarch64-apple-ios-sim
set -e
cd "$(dirname "$0")/.."
mkdir -p src/generated
cp ../src-tauri/catalog.json ../src-tauri/names.json src/generated/
ios=modules/speaknib/ios
cd engine
export IPHONEOS_DEPLOYMENT_TARGET=16.4
for target in aarch64-apple-ios aarch64-apple-ios-sim; do
  cargo rustc --release --lib --crate-type staticlib --target $target
done
headers=target/headers
rm -rf $headers ../$ios/SpeaknibEngine.xcframework
mkdir -p $headers/SpeaknibEngine
cp ../$ios/speaknib.h $headers/SpeaknibEngine/
printf 'module SpeaknibEngine {\n  header "speaknib.h"\n  export *\n}\n' > $headers/SpeaknibEngine/module.modulemap
xcodebuild -create-xcframework \
  -library target/aarch64-apple-ios/release/libspeaknib.a -headers $headers \
  -library target/aarch64-apple-ios-sim/release/libspeaknib.a -headers $headers \
  -output ../$ios/SpeaknibEngine.xcframework
