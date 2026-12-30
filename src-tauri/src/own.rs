//! The user's own words in a dictation: names and spellings as they want them, and snippets.

use std::sync::Arc;

use speaknib_words::hearing::{AGAIN, RATE, with_names};
use speaknib_words::memory::{Memory, Place};
use speaknib_words::{Entry, Names};
use tinyasr::Models;

use crate::live::{Word, text};

/// Audio on both sides of a sentence, in seconds: word times are not exact.
const MARGIN: f32 = 0.2;

pub fn entries(memory: &Memory) -> Vec<Entry> {
    serde_json::from_str(&memory.read("words")).unwrap_or_default()
}

pub fn contacts(memory: &Memory) -> Vec<String> {
    serde_json::from_str(&memory.read("names")).unwrap_or_default()
}

/// Hears each sentence of a dictation again, if it has something like one of the user's names in it.
pub struct Own<'a> {
    memory: &'a Memory,
    /// Beginnings of these at the end of a text wait for the rest.
    phrases: Vec<Vec<String>>,
    /// None: there are none, and no audio is kept.
    names: Option<Names>,
    /// The sound since the last sentence, and how much came before it.
    audio: Vec<f32>,
    before: usize,
}

impl<'a> Own<'a> {
    pub fn new(memory: &'a Memory) -> Own<'a> {
        let entries = entries(memory);
        let any = entries.iter().any(|e| !e.snippet) || !contacts(memory).is_empty();
        let phrases = entries.iter().map(|e| parts(&e.heard)).filter(|p| p.len() > 1).collect();
        Own { memory, phrases, names: any.then(|| memory.names()), audio: Vec::new(), before: 0 }
    }

    /// All of the dictation's audio, 16 kHz, in order.
    pub fn heard(&mut self, pcm: &[f32]) {
        if self.names.is_some() {
            self.audio.extend_from_slice(pcm);
            // a long silence, or a sentence too long to hear again. Not each time: it moves the rest
            if self.audio.len() > 2 * AGAIN {
                self.drop_audio(self.audio.len() - AGAIN);
            }
        }
    }

    fn drop_audio(&mut self, n: usize) {
        let n = n.min(self.audio.len());
        self.audio.drain(..n);
        self.before += n;
    }

    /// The text of the next final words, with the names spelled right.
    pub fn sentence(&mut self, words: &[Word], models: Option<&(Arc<Models>, String)>) -> String {
        let said = text(words);
        let (Some(names), [first, .., last] | [first @ last]) = (&self.names, words) else { return said };
        let at = |s: f32| (s.max(0.0) * RATE as f32) as usize;
        let from = at(first.start - MARGIN);
        let to = (at(last.end + MARGIN).saturating_sub(self.before)).min(self.audio.len());
        let fixed = match models {
            // its beginning is still there
            Some((m, lang)) if at(first.start) >= self.before => {
                let from = from.saturating_sub(self.before).min(to);
                with_names(&said, &self.audio[from..to], m, lang, names)
            }
            _ => said,
        };
        self.drop_audio(at(last.end - MARGIN).saturating_sub(self.before));
        fixed
    }

    /// The user's spellings and snippets put in.
    pub fn finish(&self, text: &str) -> String {
        if text.is_empty() { String::new() } else { self.memory.finish(text, &Place::default()) }
    }

    /// The full stop that the user's style leaves out after `text`. It is written only when another sentence follows.
    pub fn stop<'t>(&self, text: &'t str) -> &'t str {
        self.memory.style(&Place::default()).stop(text)
    }

    /// Whether `text` stops inside what may become a snippet. The engine cuts very long sentences at a pause.
    pub fn open(&self, text: &str) -> bool {
        if text.trim_end().ends_with(['.', '!', '?', '…', '。', '！', '？', '।', '؟']) {
            return false;
        }
        let end = parts(text);
        self.phrases.iter().any(|p| (1..p.len()).any(|n| end.ends_with(&p[..n])))
    }
}

fn parts(text: &str) -> Vec<String> {
    text.split_whitespace().map(|w| w.trim_matches(|c: char| !c.is_alphanumeric()).to_lowercase()).filter(|w| !w.is_empty()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn memory(name: &str, words: &str) -> (Memory, std::path::PathBuf) {
        let dir = std::env::temp_dir().join(format!("speaknib-own-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let m = Memory::new(&dir);
        m.write("words", words).unwrap();
        (m, dir)
    }

    #[test]
    fn waits_for_the_rest_of_a_snippet() {
        let (m, dir) = memory("open", r#"[{"write":"12 Rose Street","heard":"my home address","snippet":true},{"write":"Speaknib","heard":"speaknip"}]"#);
        let own = Own::new(&m);
        assert!(own.open("Please send it to my"));
        assert!(own.open("Please send it to My, home"));
        assert!(!own.open("Please send it to my home address"));
        assert!(!own.open("That one is my."));
        assert!(!own.open("I use speaknip"));
        assert!(!own.open(""));
        assert_eq!(own.finish("Send it to my home address."), "Send it to 12 Rose Street.");
        assert_eq!(own.finish(""), "");
        m.write("settings", r#"{"other":"casual"}"#).unwrap();
        assert_eq!((own.finish("See you."), own.stop("See you.")), ("See you".into(), "."));
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn keeps_audio_only_for_names() {
        let (m, dir) = memory("audio", "[]");
        let mut own = Own::new(&m);
        own.heard(&[0.0; 100]);
        assert!(own.audio.is_empty());
        m.write("names", r#"["Zameel"]"#).unwrap();
        let mut own = Own::new(&m);
        for _ in 0..130 {
            own.heard(&[0.0; RATE]);
        }
        assert!(own.audio.len() <= 2 * AGAIN);
        assert_eq!(own.before + own.audio.len(), 130 * RATE);
        // what was said goes, whatever came after it stays
        let w = |text: &str, start, end| Word { text: text.into(), start, end, join: false, speaker: None };
        assert_eq!(own.sentence(&[w("Hello", 127.0, 127.5), w("there.", 127.5, 128.2)], None), "Hello there.");
        assert_eq!(own.before, 128 * RATE);
        assert_eq!(own.sentence(&[], None), "");
        std::fs::remove_dir_all(dir).unwrap();
    }
}
