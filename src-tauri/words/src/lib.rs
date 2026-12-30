//! What Speaknib does with the words after hearing them, on every system: names, own spellings, snippets, style, and what
//! it remembers. The ideas and the rules are Rabeeh T A's, from his Speaknib for Android.

pub mod hearing;
pub mod memory;
mod names;

use serde::{Deserialize, Serialize};

pub use names::{Names, confirm};

/// `write` is what to type. `heard` is what the engine writes instead, or for a snippet, what the person says.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Entry {
    pub write: String,
    pub heard: String,
    pub snippet: bool,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Style {
    /// Capitals and punctuation.
    #[default]
    Formal,
    /// No full stop at the end.
    Casual,
    /// No capitals either.
    Low,
}

impl Style {
    pub fn apply(self, text: &str) -> String {
        let open = &text[..text.len() - self.stop(text).len()];
        if self == Style::Low { open.to_lowercase() } else { open.into() }
    }

    /// The full stop that it leaves out at the end. Between two sentences it belongs there again.
    pub fn stop(self, text: &str) -> &str {
        let open = match text.strip_suffix(['.', '。', '।']) {
            Some(t) if self != Style::Formal && !t.ends_with('.') => t,
            _ => text,
        };
        &text[open.len()..]
    }
}

/// The kind of app that the words go to.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Kind {
    Chat,
    Work,
    Mail,
    Other,
}

impl Kind {
    /// By the app's package name on Android.
    pub fn of(app: &str) -> Kind {
        let is = |parts: &[&str]| parts.iter().any(|p| app.contains(p));
        if is(&["whatsapp", "telegram", "messag", "messenger", "facebook.orca", "instagram", "signal", "snapchat", "discord", ".mms"]) {
            Kind::Chat
        } else if is(&["slack", ".teams", "notion", "linear", "atlassian", "asana"]) {
            Kind::Work
        } else if is(&["android.gm", "outlook", "mail"]) {
            Kind::Mail
        } else {
            Kind::Other
        }
    }
}

/// The style, and then the person's own spellings and snippets, which stay as they were written.
pub fn finish(text: &str, style: Style, entries: &[Entry]) -> String {
    let mut own: Vec<(Vec<String>, &str)> = entries.iter().map(|e| (parts(&e.heard), e.write.as_str())).filter(|(heard, _)| !heard.is_empty()).collect();
    own.sort_by_key(|(heard, _)| std::cmp::Reverse(heard.iter().map(|w| w.chars().count()).sum::<usize>()));
    let styled = style.apply(text);
    replace(&styled, &own)
}

/// Lower case, without the punctuation at the ends.
fn plain(word: &str) -> String {
    word.trim_matches(|c: char| !c.is_alphanumeric()).to_lowercase()
}

fn parts(text: &str) -> Vec<String> {
    text.split_whitespace().map(plain).filter(|w| !w.is_empty()).collect()
}

/// However the engine punctuates between the words. What was put in is not searched again.
fn replace(text: &str, own: &[(Vec<String>, &str)]) -> String {
    let words: Vec<&str> = text.split_inclusive(char::is_whitespace).collect();
    let mut out = String::new();
    let mut i = 0;
    'words: while i < words.len() {
        for (heard, write) in own {
            let Some(span) = words.get(i..i + heard.len()) else { continue };
            if !span.iter().zip(heard).all(|(w, h)| plain(w) == *h) {
                continue;
            }
            let (first, last) = (span[0], span[span.len() - 1]);
            out.push_str(&first[..first.len() - first.trim_start_matches(|c: char| !c.is_alphanumeric()).len()]);
            out.push_str(write);
            let tail = &last[last.trim_end_matches(|c: char| !c.is_alphanumeric()).len()..];
            // "12 Rose Street." has its own end
            let whole = write.chars().last().is_some_and(|c| !c.is_alphanumeric());
            out.push_str(if whole { &tail[tail.len() - tail.trim_start_matches(|c: char| !c.is_whitespace()).len()..] } else { tail });
            i += heard.len();
            continue 'words;
        }
        out.push_str(words[i]);
        i += 1;
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry(heard: &str, write: &str) -> Entry {
        Entry { write: write.into(), heard: heard.into(), snippet: false }
    }

    #[test]
    fn styles() {
        let t = "Hey, are you free? Let's do 12.";
        assert_eq!(Style::Formal.apply(t), t);
        assert_eq!(Style::Casual.apply(t), "Hey, are you free? Let's do 12");
        assert_eq!(Style::Low.apply(t), "hey, are you free? let's do 12");
        assert_eq!(Style::Casual.apply("Well..."), "Well...");
        assert_eq!((Style::Casual.stop(t), Style::Formal.stop(t), Style::Low.stop("Well...")), (".", "", ""));
        assert_eq!(Style::Casual.apply("मैं आता हूँ।"), "मैं आता हूँ");
    }

    #[test]
    fn puts_in_own_words() {
        let own = [entry("my address", "12 Rose Street, Kochi"), entry("speak nib", "Speaknib"), entry("my", "MY"), entry("", "Zameel")];
        assert_eq!(finish("Send it to my address, please.", Style::Formal, &own), "Send it to 12 Rose Street, Kochi, please.");
        assert_eq!(finish("(My, address)", Style::Formal, &own), "(12 Rose Street, Kochi)");
        assert_eq!(finish("I use Speak nib.", Style::Low, &own), "i use Speaknib");
        // whole words only
        assert_eq!(finish("mythical addresses", Style::Formal, &own), "mythical addresses");
        assert_eq!(finish("", Style::Formal, &own), "");
    }

    #[test]
    fn ends_once() {
        assert_eq!(finish("My sign off.", Style::Formal, &[entry("my sign off", "Thanks!\nZameel.")]), "Thanks!\nZameel.");
    }

    #[test]
    fn knows_apps() {
        assert_eq!(Kind::of("com.whatsapp"), Kind::Chat);
        assert_eq!(Kind::of("com.google.android.apps.messaging"), Kind::Chat);
        assert_eq!(Kind::of("com.Slack".to_lowercase().as_str()), Kind::Work);
        assert_eq!(Kind::of("com.google.android.gm"), Kind::Mail);
        assert_eq!(Kind::of(""), Kind::Other);
    }
}
