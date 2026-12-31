---
order: 13
title: The 35 MB speech model from Telegram
h1: The 35 MB speech model from Telegram
short: The speech model from Telegram
description: Speaknib runs on TinyASR, an open source speech model from Telegram. What it is, why it's so small, and how accurate it is.
published: 2026-12-30
updated: 2026-12-31
---
Speaknib doesn't have its own speech model. It uses TinyASR, which [Telegram published on Hugging Face](https://huggingface.co/TelegramMessenger/TinyASR) in December 2026. Its chief executive, Pavel Durov, [wrote that Telegram trained it for its own apps](https://t.me/durov/585), and that anyone can use it for free in their own projects. The code is written by a developer who goes by [dkaraush on GitHub](https://github.com/dkaraush/tinyasr).

It covers 75 languages and script variants, and each download is about 30 to 40 MB. That's small enough to keep on a phone, and it needs no server. Durov also calls it the best model of its kind. That is Telegram's own judgement, so look at the results below, and try your own language.

You can [try the model in your browser](https://dkaraush.github.io/tinyasr/web/) without installing anything.

## Why it's so small

**One download covers one language, or a few related ones.** English, Russian and Ukrainian share a file, and so do Hindi and Urdu. You only download the one you speak.

**Its numbers are stored in less space.** A speech model is a long list of numbers. They usually take 16 or 32 bits each. TinyASR stores most of them in 4, which loses a little precision and saves a lot of room.

**The design is compact.** It's based on Zipformer, a kind of network made for speech. It handles parts of the sound at a lower time resolution, so there is less to work out.

## How it listens

It works in two passes. The first writes words while you're still talking. The second goes back over the finished recording with more context and corrects it. Punctuation and capital letters come from the model too.

## How accurate it is

These are the project's own results on FLEURS, a set of sentences read aloud. They show wrong words per hundred, so lower is better.

| Language | TinyASR | Apple Speech | Google ML Kit |
|---|---|---|---|
| English | 7.8 | 7.4 | 11.6 |
| Hindi | 10.4 | 26.1 | 26.5 |

Apple is slightly ahead in English, and TinyASR is well ahead in Hindi. On everyday recordings from volunteers, its English score is 13.5. Much larger models can do better, but they need more memory or a server. See [the results for every language](/languages/) and [what word error rate means](/guides/word-error-rate/).

## What it learned from

Mostly [YODAS v3](https://huggingface.co/datasets/espnet/yodas3), a collection of YouTube audio that its owners shared under Creative Commons licences.

## Is it really open source?

Yes. The code and the models are under Apache 2.0, so anyone can use, change and share them, including in paid apps. It began under the stricter GPL and [changed on 29 December 2026](https://github.com/dkaraush/tinyasr/commit/ded454f), so some articles still give the old licence.

## What Speaknib adds

The model turns sound into text. Speaknib is the app around it: the shortcut that types into any window, the call recorder, telling speakers apart, and subtitles. Apps that use the same model to type for you on [iPhone, iPad and Android](/#phones) are coming soon. All of it runs on your own device.

Speaknib is a separate project. It isn't made or endorsed by Telegram, and it doesn't connect to Telegram.
