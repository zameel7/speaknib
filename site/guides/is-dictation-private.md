---
order: 6
title: Is dictation private? Where your voice goes
h1: Where does your voice go when you dictate?
short: Is dictation private?
description: Some dictation apps send your voice to a server, others keep it on your device. How to tell which, and how to check for yourself.
published: 2026-12-30
updated: 2026-12-31
---
When you dictate, a speech model has to hear you. The question that matters is where that model runs. If it runs on a server, a recording of your voice travels there every time you speak. If it runs on your device, it doesn't have to go anywhere.

## Three ways apps do it

**Always in the cloud.** Wispr Flow says [transcription always occurs on the cloud](https://wisprflow.ai/data-controls), whatever your privacy settings. Windows voice typing [uses online speech recognition](https://support.microsoft.com/en-us/windows/use-voice-typing-to-talk-instead-of-type-on-your-pc-fec94565-c4bd-329d-e59a-af033fa5689f).

**Your choice.** Superwhisper and MacWhisper offer both local and cloud models. Check which is selected, because [Superwhisper's cloud models are the default](https://superwhisper.com/docs). Apple's dictation runs on the Mac for some languages and on Apple's servers for others.

**Always on your device.** Speaknib has no server to send your voice to.

## The cloud isn't always wrong

Cloud models can be larger, so they can be more accurate, and they can rewrite your words as well as record them. Good services encrypt the audio and promise not to keep it or train on it. But you are relying on a promise, and on nobody breaking in. With on-device recognition there is nothing to rely on.

It matters most when the words aren't only yours to share: patients, clients, students, sources, colleagues.

## Check it yourself

You don't need to trust a privacy page.

1. Turn off Wi-Fi and unplug the network cable. On a phone, turn on airplane mode and check that Wi-Fi is off.
2. Dictate a sentence.

If it still works, the speech is being recognized on your device. That doesn't prove nothing is sent later, so for certainty use a firewall that reports outgoing connections, such as Little Snitch or LuLu on a Mac, and watch what the app does when you're online.

## What Speaknib connects to

On a computer, two things. Hugging Face, a site that hosts speech models, when you choose to download a language or the speaker labels. And GitHub, once a day, to ask whether there is a newer version, which you can turn off. The [phone apps](/#phones), which are coming soon, connect only to Hugging Face, for languages. None of the apps has accounts, analytics or crash reports of its own. The [privacy policy](/privacy/) has the details. You can confirm that in [the source code](https://github.com/zameel7/speaknib).

Remember that the app you dictate *into* has its own rules. If you dictate an email, your email provider gets the email.
