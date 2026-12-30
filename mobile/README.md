# Speaknib for phones (prototype)

**Android:** a voice button above whatever keyboard you use. Tap it, talk, tap again: the words are typed where the cursor is. Speech is recognized on the phone.

**iPhone:** a keyboard with a microphone key. iOS gives keyboards no microphone, so the app listens in the background, for as long as the person turned that on, and the keyboard types the words. See `modules/speaknib/ios/Link.swift`.

- `engine/`: the speech engine (Rust), the same one the desktop app uses, built for 64-bit phones.
- `modules/speaknib/`: the voice button, recording and typing (Kotlin), and listening on iPhone (Swift). They work while the app is not open, so nothing here depends on React Native.
- `targets/keyboard/`: the iPhone keyboard.
- `App.tsx`: the setup screen (Expo, React Native).

## Build

GitHub builds both for every change (`.github/workflows/mobile.yml`): an APK and an app for the iPhone simulator. To build the APK yourself:

Needs Node, the Android SDK and NDK, Rust with `rustup target add aarch64-linux-android`, and `cargo install cargo-ndk`.

```
npm install
npm run apk
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

Expo Go can't run it, because of the native code. The `android/` folder is generated: change `app.json` or the module instead.

## Test the engine

```
cd engine
TINYASR_MODEL_DIR=<folder with en-ru-uk.tzf> TINYASR_CLIPS=<folder with a 16 kHz mono hello.wav> cargo test --release
```
