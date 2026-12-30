//! The user's names (contacts and own words), and which of them may have just been said. By Rabeeh T A.
//!
//! The engine can lean towards a few dozen phrases, and people have hundreds of contacts: only the names that sound like
//! the words heard are passed on. Leaning towards all of them would also turn ordinary words into names.

/// The engine takes 64 at most.
const MOST: usize = 24;
/// Less alike than this is another word.
const ALIKE: f32 = 0.7;

pub struct Names(Vec<(String, Vec<char>)>);

impl Names {
    /// Full names are cut into their parts: people say either.
    pub fn new<S: AsRef<str>>(names: impl IntoIterator<Item = S>) -> Names {
        let mut all: Vec<(String, Vec<char>)> = Vec::new();
        for name in names {
            for part in name.as_ref().split(|c: char| !c.is_alphabetic() && !matches!(c, '\'' | '’' | '-')) {
                let part = part.trim_matches(|c: char| !c.is_alphabetic());
                if part.chars().count() >= 3 {
                    all.push((part.into(), sound(part)));
                }
            }
        }
        all.sort();
        all.dedup_by(|a, b| a.0 == b.0);
        Names(all)
    }

    /// Those that sound like something in `text`, the most alike first.
    pub fn near(&self, text: &str) -> Vec<&str> {
        if self.0.is_empty() {
            return Vec::new();
        }
        let words: Vec<Vec<char>> = text.split_whitespace().map(sound).filter(|w| !w.is_empty()).collect();
        // an unknown name is often written as two or three short words
        let heard: Vec<Vec<char>> = (1..=3).flat_map(|n| words.windows(n).map(|w| w.concat())).collect();
        // written right already: nothing to look for
        let there: Vec<String> = text.split_whitespace().map(|w| bare(w).to_lowercase()).collect();
        let mut near: Vec<(f32, &str)> = self
            .0
            .iter()
            .filter(|(name, _)| !there.contains(&name.to_lowercase()))
            .filter_map(|(name, s)| {
                let best = heard.iter().map(|h| alike(h, s)).fold(0.0, f32::max);
                (best >= ALIKE).then_some((best, name.as_str()))
            })
            .collect();
        near.sort_by(|a, b| b.0.total_cmp(&a.0).then(a.1.cmp(b.1)));
        near.into_iter().take(MOST).map(|(_, n)| n).collect()
    }
}

/// Without the punctuation around it.
fn bare(word: &str) -> &str {
    word.trim_matches(|c: char| !c.is_alphanumeric())
}

/// `text` with those `names` in it that a second hearing, which leaned towards them, wrote in place of words that sound
/// like them. Everything else in the second hearing is ignored: leaning can lose or change other words.
pub fn confirm(text: &str, second: &str, names: &[&str]) -> String {
    let mut words: Vec<String> = text.split_whitespace().map(String::from).collect();
    let after: Vec<&str> = second.split_whitespace().collect();
    // where in the second hearing the search for the next name's place starts, so that two names keep their order
    let mut from = 0;
    for (i, w) in after.iter().enumerate() {
        let w = bare(w);
        let Some(name) = names.iter().find(|n| w == **n || w.strip_prefix(**n).is_some_and(|rest| matches!(rest, "'s" | "’s"))) else { continue };
        let s = sound(name);
        // the same place in the sentence, give or take a few words
        let near = i * words.len() / after.len().max(1);
        let mut best: Option<(f32, usize, usize)> = None;
        for n in 1..=3 {
            for at in from.max(near.saturating_sub(4))..(near + 5).min((words.len() + 1).saturating_sub(n)) {
                let a = alike(&sound(&words[at..at + n].concat()), &s);
                if a >= ALIKE && best.is_none_or(|(b, ..)| a > b) {
                    best = Some((a, at, n));
                }
            }
        }
        let Some((_, at, n)) = best else { continue };
        let last = &words[at + n - 1];
        let head = &words[at][..words[at].len() - words[at].trim_start_matches(|c: char| !c.is_alphanumeric()).len()];
        let tail = &last[last.trim_end_matches(|c: char| !c.is_alphanumeric()).len()..];
        let new = format!("{head}{w}{tail}");
        words.splice(at..at + n, [new]);
        from = at + 1;
    }
    words.join(" ")
}

/// Letters that sound alike in Latin spelling become one, and doubled ones single. Other scripts stay as they are.
fn sound(word: &str) -> Vec<char> {
    let w = word.to_lowercase();
    let w = [("ph", "f"), ("ck", "k"), ("sh", "s"), ("th", "t"), ("ee", "i"), ("oo", "u"), ("kh", "k"), ("gh", "g"), ("dh", "d"), ("zh", "s"), ("ou", "u"), ("ea", "i")]
        .iter()
        .fold(w, |w, (a, b)| w.replace(a, b));
    let mut out: Vec<char> = Vec::new();
    for c in w.chars().filter(|c| c.is_alphabetic()) {
        let c = match c {
            'c' | 'q' => 'k',
            'z' => 's',
            'y' => 'i',
            'w' => 'v',
            'á' | 'à' | 'â' | 'ä' | 'ã' | 'å' => 'a',
            'é' | 'è' | 'ê' | 'ë' => 'e',
            'í' | 'ì' | 'î' | 'ï' => 'i',
            'ó' | 'ò' | 'ô' | 'ö' | 'õ' | 'ø' => 'o',
            'ú' | 'ù' | 'û' | 'ü' => 'u',
            c => c,
        };
        if out.last() != Some(&c) {
            out.push(c);
        }
    }
    out
}

/// 1 for the same, 0 for nothing in common: edits, where swapping a vowel for another costs half.
fn alike(a: &[char], b: &[char]) -> f32 {
    let most = a.len().max(b.len());
    if most == 0 || a.len().abs_diff(b.len()) * 2 > most {
        return 0.0;
    }
    let vowel = |c: char| matches!(c, 'a' | 'e' | 'i' | 'o' | 'u');
    let mut row: Vec<f32> = (0..=b.len()).map(|j| j as f32).collect();
    for (i, &x) in a.iter().enumerate() {
        let mut before = row[0];
        row[0] = i as f32 + 1.0;
        for (j, &y) in b.iter().enumerate() {
            let swap = if x == y { 0.0 } else if vowel(x) && vowel(y) { 0.5 } else { 1.0 };
            let best = (before + swap).min(row[j] + 1.0).min(row[j + 1] + 1.0);
            before = std::mem::replace(&mut row[j + 1], best);
        }
    }
    1.0 - row[b.len()] / most as f32
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_names_by_sound() {
        let n = Names::new(["Zameel Hassan", "Rabeeh", "Priya Nair", "Caroline", "Bob 2 (work)"]);
        assert_eq!(n.near("message to Zamil")[0], "Zameel");
        assert_eq!(n.near("ask Rabbi about it").first(), Some(&"Rabeeh"));
        assert!(n.near("tell Pria").contains(&"Priya"));
        assert!(n.near("the weather is quite good today").is_empty());
        assert!(n.near("").is_empty());
        assert!(n.near("Priya, are you there?").is_empty());
    }

    #[test]
    fn takes_only_the_names() {
        assert_eq!(confirm("Send a message to Zamil, about Friday.", "Send message to Zameel about Friday", &["Zameel"]), "Send a message to Zameel, about Friday.");
        assert_eq!(confirm("Is it Zamil's?", "Is it Zameel's?", &["Zameel"]), "Is it Zameel's?");
        assert_eq!(confirm("ask Ravi to call Pria after launch", "ask Rabeeh to call Priya after lunch", &["Rabeeh", "Priya"]), "ask Ravi to call Priya after launch");
        // two words that were one name
        assert_eq!(confirm("tell Za meel now", "tell Zameel now", &["Zameel"]), "tell Zameel now");
        // a second hearing gone wrong changes nothing
        assert_eq!(confirm("the rose grows here", "Mark Tom Priya", &["Mark", "Tom", "Priya"]), "the rose grows here");
        assert_eq!(confirm("hello", "", &["Zameel"]), "hello");
        assert_eq!(confirm("", "Zameel", &["Zameel"]), "");
    }

    #[test]
    fn takes_any_text() {
        let n = Names::new(["", "  ", "李雷", "محمد علي", "🙂🙂🙂", "O'Brien"]);
        n.near("محمد 🙂 o'brien");
        assert_eq!(n.near("obrien"), ["O'Brien"]);
    }
}
