//! Speech recognition for the phone apps: 16 kHz audio in, the text so far out, and at the end the text to type.

use std::path::Path;
use std::sync::{Arc, Mutex};

use serde::{Deserialize, Serialize};
use speaknib_words::hearing::{self, AGAIN, RATE, add};
use speaknib_words::memory::{Memory, Place};
use tinyasr::{Event, Files, Models, Options, Session, Word};

#[cfg(target_os = "android")]
mod android;
#[cfg(target_os = "ios")]
mod ios;
#[cfg(target_arch = "wasm32")]
mod web;

const VAD: &[u8] = include_bytes!("../../../src-tauri/resources/silero_vad.onnx");
/// Models kept in memory: a person who speaks two languages goes back and forth between them.
const KEPT: usize = 2;
/// When the language is looked at once more: some start in English and go on in their own.
const LATER: usize = 10 * RATE;

fn load(path: &str) -> Result<Models, String> {
    read(&std::fs::read(path).map_err(|e| e.to_string())?)
}

fn read(model: &[u8]) -> Result<Models, String> {
    let mut m = Models::load(Files { asr: model, vad: VAD })?;
    // the fast cores: steps wait for their slowest task, so slow cores hurt
    m.set_threads(std::thread::available_parallelism().map_or(1, |n| (n.get() / 2).clamp(1, 4)));
    Ok(m)
}

#[derive(Clone, Debug, PartialEq, Deserialize)]
pub struct Language {
    /// Its model's file.
    pub path: String,
    pub lang: String,
}

/// Where and when, for the end of a dictation.
#[derive(Default, Deserialize)]
#[serde(default)]
pub struct End {
    #[serde(flatten)]
    pub place: Place,
    /// Milliseconds since 1970.
    pub at: u64,
    /// Days since 1970, where the person is.
    pub day: i64,
}

#[derive(Debug, Serialize)]
pub struct Said {
    pub text: String,
    pub lang: String,
}

pub struct Engine {
    memory: Memory,
    /// The newest last.
    models: Mutex<Vec<(String, Arc<Models>)>>,
}

impl Engine {
    /// `dir` is for what the app remembers.
    pub fn new(dir: impl AsRef<Path>) -> Engine {
        Engine::with(Memory::new(dir.as_ref()))
    }

    pub fn with(memory: Memory) -> Engine {
        Engine { memory, models: Mutex::default() }
    }

    pub fn memory(&self) -> &Memory {
        &self.memory
    }

    pub fn model(&self, path: &str) -> Result<Arc<Models>, String> {
        let mut all = self.models.lock().unwrap_or_else(|e| e.into_inner());
        let it = match all.iter().position(|(p, _)| p == path) {
            Some(i) => all.remove(i),
            None => {
                // makes room first
                while all.len() >= KEPT {
                    all.remove(0);
                }
                (path.into(), Arc::new(load(path)?))
            }
        };
        all.push(it.clone());
        Ok(it.1)
    }

    /// A model that was read elsewhere, for a place without files. It stays until `rest`.
    pub fn put(&self, path: &str, model: &[u8]) -> Result<(), String> {
        let it = Arc::new(read(model)?);
        self.models.lock().unwrap_or_else(|e| e.into_inner()).push((path.into(), it));
        Ok(())
    }

    /// Counts a dictation that was made elsewhere: {"text", "seconds", "at", "day"}.
    pub fn note(&self, said: &str) -> bool {
        #[derive(Default, Deserialize)]
        #[serde(default)]
        struct Made {
            text: String,
            seconds: f64,
            #[serde(flatten)]
            end: End,
        }
        serde_json::from_str::<Made>(said).is_ok_and(|m| self.memory.note(&m.text, m.seconds, m.end.at, m.end.day, &m.end.place).is_ok())
    }

    /// Frees the memory of the models that no dictation uses.
    pub fn rest(&self) {
        self.models.lock().unwrap_or_else(|e| e.into_inner()).clear();
    }
}

/// One language's hearing of a dictation.
struct Hearing {
    // borrows from `models`: declared first, so dropped first
    session: Session<'static>,
    models: Arc<Models>,
    done: String,
    partial: Vec<Word>,
}

impl Hearing {
    fn new(models: Arc<Models>, lang: &str) -> Result<Hearing, String> {
        // SAFETY: the Arc keeps the models at this address for as long as the session lives, and nothing changes them
        let m: &'static Models = unsafe { &*Arc::as_ptr(&models) };
        // greedy: the wider search can return nothing for long stretches of quick speech
        // (https://github.com/dkaraush/tinyasr/issues/91); low_cpu: a phone has less to spare than a computer
        let options = Options { beam: 1, low_cpu: true, ..Options::default() };
        Ok(Hearing { session: Session::new(m, lang, options)?, models, done: String::new(), partial: Vec::new() })
    }

    fn take(&mut self, events: Vec<Event>) {
        for e in events {
            match e {
                Event::Commit(words) => {
                    words.iter().for_each(|w| add(&mut self.done, w));
                    self.partial.clear();
                }
                Event::Partial { open, tail } => self.partial = open.into_iter().chain(tail).collect(),
                // Replace needs the paragraph model, which is not loaded
                Event::Replace(_) | Event::Eou { .. } => {}
            }
        }
    }

    fn push(&mut self, pcm: &[f32]) {
        let e = self.session.push(pcm);
        self.take(e);
    }

    fn finish(&mut self) {
        let e = self.session.finish();
        self.take(e);
        self.partial.clear();
    }
}

pub struct Dictation {
    engine: Arc<Engine>,
    /// The one spoken last comes first.
    among: Vec<Language>,
    now: usize,
    hearing: Hearing,
    /// The sound so far, up to a little more than `AGAIN`.
    audio: Vec<f32>,
    samples: usize,
    /// When to look at the language next.
    look: usize,
    known: bool,
}

impl Dictation {
    /// With several languages it listens for whichever is spoken, and until that is known, for the first.
    pub fn new(engine: Arc<Engine>, among: Vec<Language>) -> Result<Dictation, String> {
        let first = among.first().ok_or("no language")?;
        let hearing = Hearing::new(engine.model(&first.path)?, &first.lang)?;
        Ok(Dictation { engine, among, now: 0, hearing, audio: Vec::new(), samples: 0, look: 2 * RATE, known: false })
    }

    /// `new` for the apps: `among` is a JSON list.
    pub fn start(engine: &Arc<Engine>, among: &str) -> Result<Dictation, String> {
        Dictation::new(engine.clone(), serde_json::from_str(among).map_err(|e| e.to_string())?)
    }

    /// `finish` for the apps, in JSON both ways.
    pub fn end(&mut self, end: &str) -> String {
        let said = self.finish(&serde_json::from_str(end).unwrap_or_default());
        serde_json::to_string(&said).unwrap_or_default()
    }

    pub fn push(&mut self, pcm: &[f32]) {
        self.samples += pcm.len();
        if self.audio.len() <= AGAIN {
            self.audio.extend_from_slice(pcm);
        }
        self.hearing.push(pcm);
        if self.among.len() > 1 && self.samples >= self.look {
            if self.listen(false) {
                self.look = if self.known { usize::MAX } else { LATER.max(self.samples + RATE) };
                self.known = true;
            } else {
                self.look = self.samples + RATE / 2;
            }
        }
    }

    /// Goes over to the language that is spoken. False: more is needed.
    fn listen(&mut self, last: bool) -> bool {
        // without all of the sound, changing over would lose the beginning
        if self.audio.len() < self.samples {
            return true;
        }
        let codes: Vec<&str> = self.among.iter().map(|l| l.lang.as_str()).collect();
        let Some(to) = hearing::spoken(&self.audio, last, &codes) else { return false };
        if to != self.now {
            let l = &self.among[to];
            // a model that can't be opened: the words stay in the language there is
            if let Ok(mut other) = self.engine.model(&l.path).and_then(|m| Hearing::new(m, &l.lang)) {
                other.push(&self.audio);
                (self.hearing, self.now) = (other, to);
            }
        }
        true
    }

    /// The text to type, and its language. It is counted, and kept if the person wants that.
    pub fn finish(&mut self, end: &End) -> Said {
        if self.among.len() > 1 && self.audio.len() <= AGAIN {
            self.listen(true);
        }
        self.hearing.finish();
        let lang = self.among[self.now].lang.clone();
        let mut text = self.hearing.done.trim().to_string();
        if !text.is_empty() {
            let memory = &self.engine.memory;
            if self.audio.len() == self.samples {
                text = hearing::with_names(&text, &self.audio, &self.hearing.models, &lang, &memory.names());
            }
            text = memory.finish(&text, &end.place);
            // the words are worth more than their count
            let _ = memory.note(&text, self.samples as f64 / RATE as f64, end.at, end.day, &end.place);
        }
        Said { text, lang }
    }

    /// Everything said so far, with the words that may still change at the end.
    pub fn text(&self) -> String {
        let mut s = self.hearing.done.clone();
        self.hearing.partial.iter().for_each(|w| add(&mut s, w));
        s
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_what_the_apps_send() {
        let e: End = serde_json::from_str(r#"{"app":"com.whatsapp","private":true,"at":5,"day":20000}"#).unwrap();
        assert_eq!((e.place.app.as_str(), e.place.private, e.place.search, e.at, e.day), ("com.whatsapp", true, false, 5, 20000));
        let all: Vec<Language> = serde_json::from_str(r#"[{"path":"/a/b.tzf","lang":"en"}]"#).unwrap();
        assert_eq!(all[0].lang, "en");
        assert!(Dictation::start(&Arc::new(Engine::new("/nowhere")), "[]").is_err());
        assert!(Engine::new("/nowhere").note(r#"{"text":"Hello.","seconds":1.5,"at":5,"day":20000}"#));
        assert!(!Engine::new("/nowhere").note("[]"));
    }
}
