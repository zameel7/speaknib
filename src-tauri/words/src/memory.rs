//! What the app remembers, as small JSON files in a folder of its own that no backup takes. The screens read and write
//! the same files through `read` and `write`.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};

use crate::{Entry, Kind, Names, Style, finish};

const FILES: [&str; 5] = ["words", "names", "settings", "said", "stats"];
/// Dictations kept for the list.
const KEPT: usize = 300;

/// One change at a time: the voice button and the screens may both be at it.
static ONE: Mutex<()> = Mutex::new(());

fn one() -> MutexGuard<'static, ()> {
    ONE.lock().unwrap_or_else(|e| e.into_inner())
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Settings {
    /// Keep what is dictated, for the list, and count it. Off until the person turns it on.
    pub keep: bool,
    pub chat: Style,
    pub work: Style,
    pub mail: Style,
    pub other: Style,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Said {
    /// Milliseconds since 1970.
    pub at: u64,
    pub text: String,
}

/// Numbers only, never words.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Stats {
    pub words: u64,
    pub seconds: f64,
    /// Days in a row, up to `day`.
    pub streak: u32,
    /// Days since 1970, where the person is.
    pub day: i64,
    /// Words by day, for the last week.
    pub days: BTreeMap<i64, u64>,
}

/// Where the words go.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Place {
    pub app: String,
    /// A search box: nobody searches with a full stop.
    pub search: bool,
    /// The box asked keyboards to remember nothing.
    pub private: bool,
}

#[derive(Clone, Debug)]
pub struct Memory(PathBuf, BTreeMap<String, serde_json::Value>);

impl Memory {
    pub fn new(dir: impl Into<PathBuf>) -> Memory {
        Memory(dir.into(), BTreeMap::new())
    }

    /// For a place without files, such as a web page: what the files hold, by name. Nothing is saved.
    pub fn held(files: BTreeMap<String, serde_json::Value>) -> Memory {
        Memory(PathBuf::new(), files)
    }

    fn load<T: DeserializeOwned + Default>(&self, name: &str) -> T {
        if let Some(it) = self.1.get(name) {
            return serde_json::from_value(it.clone()).unwrap_or_default();
        }
        fs::read(self.0.join(format!("{name}.json"))).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
    }

    /// Writes beside the old file first, so that a crash leaves one of the two.
    fn save(&self, name: &str, it: &impl Serialize) -> Result<(), String> {
        let go = |dir: &Path| {
            fs::create_dir_all(dir)?;
            let part = dir.join(format!("{name}.part"));
            fs::write(&part, serde_json::to_vec(it)?)?;
            fs::rename(part, dir.join(format!("{name}.json")))
        };
        go(&self.0).map_err(|e: std::io::Error| e.to_string())
    }

    /// One of the files, or "null".
    pub fn read(&self, name: &str) -> String {
        let _one = one();
        if !FILES.contains(&name) {
            return "null".into();
        }
        self.load::<serde_json::Value>(name).to_string()
    }

    pub fn write(&self, name: &str, json: &str) -> Result<(), String> {
        let _one = one();
        if !FILES.contains(&name) {
            return Err(format!("Unknown file: {name}"));
        }
        let it: serde_json::Value = serde_json::from_str(json).map_err(|e| e.to_string())?;
        self.save(name, &it)?;
        // turning it off forgets what was kept
        if name == "settings" && !self.load::<Settings>("settings").keep {
            self.save("said", &Vec::<Said>::new())?;
            self.save("stats", &Stats::default())?;
        }
        Ok(())
    }

    /// Deletes one dictation from the list.
    pub fn forget(&self, at: u64) -> Result<(), String> {
        let _one = one();
        let mut said: Vec<Said> = self.load("said");
        said.retain(|s| s.at != at);
        self.save("said", &said)
    }

    /// Own words and contacts, to listen for.
    pub fn names(&self) -> Names {
        let _one = one();
        let words: Vec<Entry> = self.load("words");
        let names: Vec<String> = self.load("names");
        Names::new(words.into_iter().filter(|e| !e.snippet).map(|e| e.write).chain(names))
    }

    /// How to write there.
    pub fn style(&self, to: &Place) -> Style {
        let _one = one();
        self.style_there(to)
    }

    fn style_there(&self, to: &Place) -> Style {
        let s: Settings = self.load("settings");
        let style = match Kind::of(&to.app.to_lowercase()) {
            Kind::Chat => s.chat,
            Kind::Work => s.work,
            Kind::Mail => s.mail,
            Kind::Other => s.other,
        };
        if to.search && style == Style::Formal { Style::Casual } else { style }
    }

    /// `text` as it should be typed there.
    pub fn finish(&self, text: &str, to: &Place) -> String {
        let _one = one();
        finish(text, self.style_there(to), &self.load::<Vec<Entry>>("words"))
    }

    /// Counts a dictation and keeps its text, if the person wants that and the box allows it.
    pub fn note(&self, text: &str, seconds: f64, at: u64, day: i64, to: &Place) -> Result<(), String> {
        let _one = one();
        let n = count(text);
        if n == 0 || to.private || !self.load::<Settings>("settings").keep {
            return Ok(());
        }
        let mut s: Stats = self.load("stats");
        s.words += n;
        s.seconds += seconds;
        *s.days.entry(day).or_default() += n;
        s.days.retain(|d, _| *d > day - 7 && *d <= day);
        s.streak = if s.day == day { s.streak.max(1) } else if s.day == day - 1 { s.streak + 1 } else { 1 };
        s.day = day;
        self.save("stats", &s)?;
        let mut said: Vec<Said> = self.load("said");
        said.insert(0, Said { at, text: text.into() });
        said.truncate(KEPT);
        self.save("said", &said)
    }
}

/// Words. Chinese, Japanese and Thai have no spaces: two signs are about one word there.
fn count(text: &str) -> u64 {
    let unspaced = |c: char| matches!(c as u32, 0x0e00..=0x0eff | 0x1000..=0x109f | 0x1780..=0x17ff | 0x3040..=0x30ff | 0x3400..=0x9fff | 0x20000..=0x3ffff);
    let signs = text.chars().filter(|c| unspaced(*c)).count() as u64;
    let words = text.split_whitespace().filter(|w| w.chars().any(|c| c.is_alphanumeric() && !unspaced(c))).count() as u64;
    words + signs.div_ceil(2)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn empty(name: &str) -> Memory {
        let dir = std::env::temp_dir().join(format!("speaknib-words-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        Memory::new(dir)
    }

    #[test]
    fn keeps_nothing_until_asked() {
        let m = empty("keep");
        let to = Place::default();
        m.note("Hello there.", 1.5, 1, 100, &to).unwrap();
        assert_eq!(m.read("said"), "null");
        assert_eq!(m.read("stats"), "null");
        m.write("settings", r#"{"keep":true}"#).unwrap();
        m.note("One.", 1.0, 2, 101, &to).unwrap();
        m.note("Secret.", 1.0, 3, 101, &Place { private: true, ..Place::default() }).unwrap();
        m.note("Two.", 1.0, 4, 101, &to).unwrap();
        assert_eq!(m.load::<Vec<Said>>("said").iter().map(|s| s.at).collect::<Vec<_>>(), [4, 2]);
        m.forget(4).unwrap();
        assert_eq!(m.load::<Vec<Said>>("said").len(), 1);
        m.write("settings", r#"{"keep":false}"#).unwrap();
        assert_eq!(m.read("said"), "[]");
        assert_eq!(m.load::<Stats>("stats"), Stats::default());
        fs::remove_dir_all(&m.0).unwrap();
    }

    #[test]
    fn counts_days() {
        let m = empty("days");
        m.write("settings", r#"{"keep":true}"#).unwrap();
        let to = Place::default();
        for day in [100, 101, 101, 102] {
            m.note("three words here", 2.0, 0, day, &to).unwrap();
        }
        let s: Stats = m.load("stats");
        assert_eq!((s.words, s.streak, s.days[&101]), (12, 3, 6));
        m.note("back", 1.0, 0, 110, &to).unwrap();
        let s: Stats = m.load("stats");
        assert_eq!((s.streak, s.days.len()), (1, 1));
        m.note("...", 1.0, 0, 111, &to).unwrap();
        assert_eq!(m.load::<Stats>("stats").day, 110);
        fs::remove_dir_all(&m.0).unwrap();
    }

    #[test]
    fn types_by_app() {
        let m = empty("apps");
        let at = |app: &str| Place { app: app.into(), ..Place::default() };
        assert_eq!(m.finish("See you.", &at("com.whatsapp")), "See you.");
        m.write("settings", r#"{"chat":"low"}"#).unwrap();
        m.write("words", r#"[{"write":"Zameel","heard":"Zamil"},{"write":"12 Rose Street","heard":"my address","snippet":true}]"#).unwrap();
        m.write("names", r#"["Rabeeh T A"]"#).unwrap();
        assert_eq!(m.finish("Zamil, see my address.", &at("com.whatsapp")), "Zameel, see 12 Rose Street");
        assert_eq!(m.finish("See you.", &at("com.google.android.gm")), "See you.");
        assert_eq!(m.finish("Cheap flights.", &Place { search: true, ..Place::default() }), "Cheap flights");
        assert_eq!(m.names().near("ask Rabbi"), ["Rabeeh"]);
        assert!(m.names().near("the rose garden").is_empty());
        assert!(m.write("../x", "1").is_err());
        assert!(m.write("words", "{").is_err());
        // a damaged file counts as empty
        fs::write(m.0.join("words.json"), "{{").unwrap();
        assert_eq!(m.finish("Zamil", &at("")), "Zamil");
        fs::remove_dir_all(&m.0).unwrap();
    }

    #[test]
    fn counts_words() {
        assert_eq!(count("Hello, my friend - bye"), 4);
        assert_eq!(count("你好吗"), 2);
        assert_eq!(count("സുഖമാണോ friend"), 2);
    }
}
