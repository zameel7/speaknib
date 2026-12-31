---
order: 10
title: Offline dictation in Hindi, Arabic, Tamil and 70 more
h1: Dictate in your own language, offline
short: Dictate in your language
description: Most dictation works best in English. How well offline dictation does in Hindi, Arabic, Tamil, Urdu, Indonesian and others.
published: 2026-12-30
updated: 2026-12-31
---
Dictation tools are usually built for English first. If you write in Hindi, Arabic or Tamil, you're used to worse results, or to no result at all. That's changing, and small models that run on your own device are now good in many languages.

## How well does it work?

These are errors per 100 words on [FLEURS](https://huggingface.co/datasets/google/fleurs), a public set of recordings of people reading sentences. Lower is better. They come from [the benchmark](https://dkaraush.github.io/tinyasr/benchmark.html) of the engine Speaknib uses, which also ran Apple's speech recognition on the same recordings.

| Language | Speaknib's engine | Apple's Speech framework |
|---|---|---|
| Hindi | 10.4 | 26.1 |
| Urdu | 13.1 | 92.1 |
| Marathi | 18.2 | 38.1 |
| Bengali | 14.4 | 71.4 |
| Tamil | 25.0 | 85.9 |
| Telugu | 21.2 | 61.1 |
| Spanish | 5.7 | 4.9 |
| French | 8.8 | 7.1 |

Two things stand out. For South Asian languages the small engine is far ahead. For Spanish and French, Apple's is a little better, so if you write only in those, Apple's own dictation is a fine choice.

The engine's authors measured this, not us, and people reading aloud is easier than everyday speech.

A high figure doesn't always mean unusable text. Tamil and its neighbours join many word parts into one long word, so one wrong letter counts as a whole wrong word. Counted by letters, Tamil's error is 8.2 in 100.

## Set it up

1. [Install Speaknib](/#download) and open **Languages**.
2. Find yours and download it. Related languages come together: Hindi with Marathi and Urdu, Arabic with 11 dialects.
3. Pick the language, and the script or dialect if there is a choice.
4. Hold the shortcut in any app and speak.

You don't need a keyboard layout for the language. Speaknib puts the characters in directly.

The same languages are coming to [iPhone, iPad and Android](/#phones) soon.

## If you mix languages

Many of us switch between English and another language in one sentence. Speaknib listens for one at a time. Common English words often survive, written in the other script, but don't count on it.

[See all languages and their figures](/languages/).
