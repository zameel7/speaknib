<div align="center">
  <img src="src/icon.svg" width="112" alt="" />
  <h1>Speaknib</h1>
  <p><b>Every call, in writing, with who said what. And dictation into any app. Nothing leaves your computer.</b></p>
  <p>
    <a href="https://speaknib.com/">Website</a> ·
    <a href="https://github.com/zameel7/speaknib/releases">Download</a> ·
    <a href="#use-it">Use it</a> ·
    <a href="#languages">Languages</a> ·
    <a href="#build-it">Build it</a>
  </p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/dictate-dark.png" />
    <img src="docs/dictate-light.png" width="760" alt="Speaknib's home page, showing the Control Shift Space shortcut" />
  </picture>
</div>

Speaknib turns speech into text on your own machine: no account, no subscription, no cloud. Each speech model is a download of about 30 to 40 MB. After that it works offline.

> **Early version.** Speaknib is new, and the Windows and Linux builds have had little testing. Please [report what breaks](https://github.com/zameel7/speaknib/issues).

## Install

**macOS** 14.6 or later, Apple silicon:

```sh
brew install --cask zameel7/tap/speaknib
```

Or take the `.dmg` from [Releases](https://github.com/zameel7/speaknib/releases). It is signed and notarized by Apple.

**Windows:** run the `.exe` or `.msi` from [Releases](https://github.com/zameel7/speaknib/releases). It isn't signed yet, so SmartScreen will warn you: choose *More info*, then *Run anyway*.

**Linux:** install the `.deb`, or make the `.AppImage` executable and run it. Both are on [Releases](https://github.com/zameel7/speaknib/releases).

## Use it

**Dictate.** Put the cursor where you want text.

- **Hold** <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Space</kbd>, talk, and let go.
- **Tap** it to talk hands-free. Sentences are typed as you finish them. Tap again to stop, or press <kbd>Esc</kbd> to cancel.

You can change the shortcut. macOS asks once for the microphone, and once for Accessibility, which is what lets Speaknib type into other apps.

**Teach it your words.** Add names and terms to the dictionary, and Speaknib spells them your way when you dictate. It can also learn names from your contacts, on a Mac or from a `.vcf` file. Snippets type something longer for a few words: say "my address", and get the whole address. Choose how it writes, too: formal, casual or very casual.

**Record.** Choose the microphone, the computer's sound, or a call. A call records both on separate tracks, so the transcript shows what you said and what the others said. It works with any calling app, because nothing joins the meeting. Tell people when you record them.

**Transcribe a file.** Drop audio or video on the window.

**Who said what.** After one extra download (27 MB), recordings, calls and files get a label for each speaker, and you can type their names. It can miss or mix up people who sound alike, say little, or talk over each other.

**Switch language.** Pick your languages once, then change with a click, from the menu bar, or with <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>L</kbd> in any app. Or let Speaknib detect which of them you're speaking.

Copy any transcript, or save it as text, SRT or VTT subtitles.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/call-dark.png" />
  <img src="docs/call-light.png" width="760" alt="A call transcript with each line marked with who said it" />
</picture>

## Privacy

Audio is recognized in memory and never saved or sent. Transcripts of recordings and files are kept on your disk until you delete them; dictated text isn't kept. Your dictionary, your snippets and the names from your contacts stay on your disk too; from contacts, only the names are kept. The only network requests are a daily look at GitHub for a new version, which you can turn off in the menu, and the model downloads, from Hugging Face ([speech](https://huggingface.co/TelegramMessenger/TinyASR), [speakers](https://huggingface.co/Wespeaker/wespeaker-voxceleb-resnet34-LM)).

## Languages

More than 70, including English, Spanish, French, German, Portuguese, Russian, Arabic, Hindi, Urdu, Bengali, Tamil, Telugu, Malayalam, Chinese, Japanese and Korean. It listens for one at a time. Accuracy varies by language: see the [benchmark](https://dkaraush.github.io/tinyasr/benchmark.html).

## Known limits

- Computer sound needs macOS 14.6 or later. On Linux, the sound output's monitor must be available as an input.
- On Wayland, global shortcuts and typing into other apps may not work. Use an X11 session.
- Some formats, such as Opus voice notes, need [ffmpeg](https://ffmpeg.org) installed.
- Long live recordings in Chinese can lose text ([engine bug](https://github.com/dkaraush/tinyasr/issues/96)). Short dictation and transcribing a file work.
- On a call without headphones, your microphone picks up the others too.

## Build it

You need [Rust](https://rustup.rs), Node 24 and [Tauri's prerequisites](https://tauri.app/start/prerequisites/).

```sh
npm install
npx tauri build          # Windows, Linux
npm run build:mac        # macOS: signed .app
sh scripts/release-mac.sh Speaknib-mac.zip Speaknib.dmg   # signs and notarizes the app that GitHub built
```

macOS ties the microphone and typing permissions to the app's signature, so test the signed app rather than `tauri dev`. The mac scripts use your "Developer ID Application" certificate; set `APPLE_SIGNING_IDENTITY` to use another.

```sh
cd src-tauri
cargo test                  # needs `npm run build` first
cargo test -- --ignored     # also downloads a model
```

`tests/speech.rs` explains how to test with real speech.

| Path | What it does |
|---|---|
| `src-tauri/src/dictation.rs` | The shortcut, and typing what you say |
| `src-tauri/src/record.rs` | Microphone and computer sound, side by side |
| `src-tauri/src/live.rs`, `files.rs` | Recognizing live audio and files |
| `src-tauri/src/audio.rs` | Capture and resampling |
| `src-tauri/catalog.json` | The models, pinned to one revision with checksums |
| `src-tauri/src/own.rs`, `contacts.rs`, `src-tauri/words/` | Dictionary, snippets and names |
| `src/` | The interface, in React |
| `design/` | The design system: colours, type and components ([how to use it](design/README.md)) |
| `site/` | The website: `node site/build.mjs` writes it to `site/dist` |

## Credits

Speaknib is built on [tinyasr](https://github.com/dkaraush/tinyasr) by dkaraush, [Silero VAD](https://github.com/snakers4/silero-vad), [WeSpeaker](https://github.com/wenet-e2e/wespeaker) and [Tauri](https://tauri.app).

## License

[Apache 2.0](LICENSE). The website is set in Gabarito and Atkinson Hyperlegible Next, both under the SIL Open Font License. Notices for bundled work are in [THIRD_PARTY.txt](src-tauri/resources/THIRD_PARTY.txt).
