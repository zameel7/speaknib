//! Which language is spoken, and hearing a sentence a second time.

use std::sync::LazyLock;

use tinyasr::{DEFAULT_BEAM, Event, Models, Options, Session, Word, lid};

use crate::{Names, confirm};

pub const RATE: usize = 16_000;
const VAD: &[u8] = include_bytes!("../../resources/silero_vad.onnx");
/// Speech needed to tell languages apart, in samples.
const ENOUGH: usize = 2 * RATE;
/// How sure to be of a language after less than that.
const SURE: f32 = 0.5;
/// How sure to be that a part of an English sentence is not English.
const PART_SURE: f32 = 0.4;
/// A longer recording is not heard a second time: that would keep the person waiting.
pub const AGAIN: usize = 60 * RATE;
/// How much to lean towards names. More makes up names in other sentences.
const LEAN: f32 = 3.0;

static DETECTOR: LazyLock<Result<lid::Model, &'static str>> = LazyLock::new(|| {
    let mut m = lid::Model::from_bytes(include_bytes!("../../resources/tinylid.bin"))?;
    m.set_vad(VAD)?;
    Ok(m)
});

/// Languages whose model also writes English, as their speakers mix the two.
fn mixes(lang: &str) -> bool {
    matches!(lang, "ml" | "ta" | "te" | "kn")
}

/// The spoken one of the languages `among`, by index; the first is the one spoken last. None: more is needed. When
/// `last`, no more will come.
pub fn spoken(audio: &[f32], last: bool, among: &[&str]) -> Option<usize> {
    if among.len() < 2 {
        return Some(0);
    }
    let Ok(d) = &*DETECTOR else { return Some(0) };
    let speech = d.speech(audio).unwrap_or_default();
    if speech.len() < ENOUGH && !last {
        return None;
    }
    let place = |lang: &str| among.iter().position(|l| *l == lang);
    let Some((lang, sure)) = d.detect(audio, among) else { return Some(0) };
    let Some(at) = place(&lang) else { return Some(0) };
    if speech.len() < ENOUGH && sure < SURE {
        return Some(0);
    }
    let mixed: Vec<&str> = among.iter().copied().filter(|l| mixes(l)).collect();
    if lang != "en" || mixed.is_empty() {
        return Some(at);
    }
    // English, or a mix that is mostly English: only the parts tell
    let step = (speech.len() / 12).max(ENOUGH);
    for part in speech.chunks(step).filter(|p| p.len() >= RATE) {
        let part = &part[..part.len().min(3 * RATE)];
        if let Some((l, sure)) = d.detect(part, among)
            && mixes(&l)
            && sure >= PART_SURE
        {
            return place(&l);
        }
    }
    Some(at)
}

/// Adds a word to the text so far.
pub fn add(text: &mut String, w: &Word) {
    if !w.join && !text.is_empty() && !text.ends_with('\n') {
        text.push(' ');
    }
    text.push_str(&w.text);
}

/// `text` with the person's `names` spelled right, where they were said. Only a sentence with something like a name in it
/// is heard again. That second search is wider and can lose words, so nothing but the names is taken from it.
pub fn with_names(text: &str, audio: &[f32], models: &Models, lang: &str, names: &Names) -> String {
    if audio.len() > AGAIN {
        return text.into();
    }
    let near = names.near(text);
    if near.is_empty() {
        return text.into();
    }
    let Ok(mut s) = Session::new(models, lang, Options { beam: DEFAULT_BEAM, low_cpu: true, ..Options::default() }) else { return text.into() };
    s.set_context_phrases(&near, LEAN);
    let mut second = String::new();
    let events = [s.push(audio), s.finish()];
    for e in events.into_iter().flatten() {
        if let Event::Commit(words) = e {
            words.iter().for_each(|w| add(&mut second, w));
        }
    }
    confirm(text, &second, &near)
}
