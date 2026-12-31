## Is Speaknib really free?

Yes. There is no paid version, no word limit and no account. It is open source under the Apache 2.0 license, so you can use it at work, change it and share it.

## Does it work without the internet?

Yes. You need a connection once for each language you download, about 30 to 40 MB. After that, everything works offline. On a computer, the app asks GitHub once a day whether there is a newer version. That sends nothing you said or typed, and you can turn it off in the menu.

## Does it send my voice anywhere?

No. Speech is recognized on your device, in memory, and the sound isn't saved. The app has no server, no analytics and no crash reports. [How to check that yourself](/guides/is-dictation-private/).

## Does this website track me?

It counts visits and downloads, so we know which pages help. It uses PostHog, without cookies, without recording your screen, and without a profile of you. If your browser sends Do Not Track or Global Privacy Control, it counts nothing. The app itself has none of this.

## Which devices does it run on?

Macs with Apple silicon and macOS 14.6 or later, Windows PCs, and Linux. It is made for modest machines: the engine needs roughly 120 MB of memory. There's no version for Intel Macs.

The apps for [iPhone, iPad and Android](/#phones) are with testers, and are coming soon to the App Store and Google Play. They type what you say. Recording calls and transcribing files need a computer.

## Which languages does it understand?

More than 70, from English and Spanish to Hindi, Arabic, Tamil, Japanese and Ukrainian. Choose the ones you speak, then switch with a click or a shortcut, or let Speaknib detect which of them it hears. [See all of them, with accuracy](/languages/).

## It hears me, but no text appears. What do I do?

On a Mac, open System Settings, Privacy & Security, Accessibility, and turn on Speaknib. If it is already on, quit Speaknib and open it again. Until it's allowed, Speaknib copies your words to the clipboard so nothing is lost. On Linux with Wayland, typing into other apps may be blocked, so try an X11 session.

On iPhone and iPad, dictation needs Allow Full Access, which you turn on for the Speaknib keyboard in Settings. On Android, the voice button needs accessibility access.

## Can I change the shortcut?

Yes, on the Dictate page. Choose **Change shortcut** and press the keys you want. A function key on its own works too. On phones there is no shortcut: you hold or tap Speaknib's button.

## Does it fix my grammar or remove "um"?

No. It adds punctuation and capital letters, and otherwise writes what you say. If you want your words rewritten, look at the apps on [our comparison pages](/compare/).

## Can it tell speakers apart?

Yes, on a computer. In a call your microphone is always you. After one extra download (27 MB), it also tells the other voices apart, in calls, recordings and files. They start as Speaker 1, Speaker 2 and so on, and you can type their names. It can make mistakes, mostly with short remarks, similar voices and people talking over each other.

## Why does Windows warn me when I install it?

The Windows app isn't signed with a paid certificate yet, and Windows warns about any unsigned download. Choose **More info**, then **Run anyway**. If you'd rather not, you can build it from [the source code](https://github.com/zameel7/speaknib).

## Who makes it?

Speaknib is an independent project. The speech model is [TinyASR](/guides/telegram-speech-model/), which Telegram trained for its own apps and published for everyone. Telegram doesn't make or endorse Speaknib.
