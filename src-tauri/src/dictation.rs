//! The hotkey: speak, and the words are typed into the focused app.
//!
//! Hold it to talk until release, or tap it to start and tap again to stop. Escape throws the words away.

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;
use speaknib_words::hearing;
use speaknib_words::memory::Place;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

use crate::App;
use crate::audio::{RATE, Source};
use crate::inject::{self, Typist};
use crate::language::Language;
use crate::live::{self, Update, Word, text};

/// A press shorter than this is a tap.
const TAP: Duration = Duration::from_millis(400);

struct Active {
    id: u64,
    since: Instant,
    held: Arc<AtomicBool>,
    stop: Arc<AtomicBool>,
    cancel: Arc<AtomicBool>,
}

#[derive(Default)]
pub struct Dictation {
    active: Mutex<Option<Active>>,
    /// Sessions type one after another: a new one waits for the last words of the one before.
    typing: Mutex<()>,
    /// The latest announcement.
    announced: AtomicU64,
}

#[derive(Clone, Serialize)]
#[serde(tag = "type", rename_all = "lowercase")]
enum Hud {
    Listening,
    /// Tapped: the key is up and it still listens.
    Handsfree,
    /// What it listens for: a language code, or "auto".
    Language { value: String },
    Level { value: f32 },
    Text { value: String },
    Finishing,
    Typed,
    Switched { value: String },
    Cancelled,
    Note { value: String },
}

fn hud(app: &AppHandle, h: Hud) {
    let _ = app.emit_to("hud", "hud", h);
}

impl Dictation {
    pub fn on(&self) -> bool {
        self.active.lock().unwrap().is_some()
    }
}

pub fn pressed(app: &AppHandle) {
    pressed_at(app, Instant::now());
}

pub fn pressed_at(app: &AppHandle, since: Instant) {
    let state = app.state::<App>();
    let mut active = state.dictation.active.lock().unwrap();
    match &*active {
        // key repeat
        Some(a) if a.held.load(Ordering::Relaxed) => {}
        Some(_) => finish(app, active.take()),
        None => {
            let a = Active { id: state.next_id(), since, held: Arc::new(AtomicBool::new(true)), stop: Arc::default(), cancel: Arc::default() };
            let (id, held, stop, cancel, app) = (a.id, a.held.clone(), a.stop.clone(), a.cancel.clone(), app.clone());
            *active = Some(a);
            std::thread::spawn(move || session(&app, id, &held, &stop, &cancel));
        }
    }
}

pub fn released(app: &AppHandle) {
    let state = app.state::<App>();
    let mut active = state.dictation.active.lock().unwrap();
    let Some(a) = &*active else { return };
    if !a.held.load(Ordering::Relaxed) {
        return;
    }
    if a.since.elapsed() < TAP {
        a.held.store(false, Ordering::Relaxed);
        hud(app, Hud::Handsfree);
    } else {
        finish(app, active.take());
    }
}

/// Shows the language just switched to, unless someone is dictating.
pub fn announce(app: &AppHandle, language: &str) {
    let state = app.state::<App>();
    if state.dictation.active.lock().unwrap().is_some() {
        return;
    }
    show(app);
    hud(app, Hud::Switched { value: language.into() });
    let shown = state.next_id();
    state.dictation.announced.store(shown, Ordering::Relaxed);
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(1300));
        let d = &app.state::<App>().dictation;
        // a later switch or a dictation has the window now
        if d.announced.load(Ordering::Relaxed) == shown && d.active.lock().unwrap().is_none() {
            hide(&app);
        }
    });
}

fn hide(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("hud") {
        let _ = w.hide();
    }
}

/// From the menu bar: a tap.
pub fn toggle(app: &AppHandle) {
    pressed(app);
    released(app);
}

pub fn cancel(app: &AppHandle) {
    if let Some(a) = app.state::<App>().dictation.active.lock().unwrap().take() {
        a.cancel.store(true, Ordering::Relaxed);
        a.stop.store(true, Ordering::Relaxed);
        hud(app, Hud::Cancelled);
    }
}

fn finish(app: &AppHandle, a: Option<Active>) {
    if let Some(a) = a {
        a.stop.store(true, Ordering::Relaxed);
        a.held.store(false, Ordering::Relaxed);
        hud(app, Hud::Finishing);
    }
}

fn session(app: &AppHandle, id: u64, held: &AtomicBool, stop: &AtomicBool, cancel: &AtomicBool) {
    let state = app.state::<App>();
    show(app);
    hud(app, if held.load(Ordering::Relaxed) { Hud::Listening } else { Hud::Handsfree });
    crate::refresh_menu(app);
    let languages = state.languages();
    hud(app, Hud::Language { value: if languages.len() > 1 { "auto".into() } else { languages[0].lang.clone() } });

    let mut out = Output { typist: None, waiting: String::new(), all: String::new(), stop: String::new(), failed: None };
    if inject::allowed() {
        match Typist::new() {
            Ok(t) => out.typist = Some(t),
            Err(e) => out.failed = Some(e),
        }
    } else {
        let _ = app.run_on_main_thread(inject::ask);
        out.failed = Some("allow Speaknib in Privacy & Security > Accessibility to type".into());
    }

    // only while listening: Escape belongs to the other apps
    let keys = app.global_shortcut();
    let _ = keys.on_shortcut("Escape", |app, _, e| {
        if e.state == ShortcutState::Pressed {
            self::cancel(app);
        }
    });

    let mut again = Again { app, languages: &languages, names: state.memory.names(), lang: languages[0].lang.clone(), audio: Vec::new(), from: 0 };
    let turn = state.dictation.typing.lock().unwrap();
    let result = live::run(Source::Mic, state.pick(&languages), stop, |u| match u {
        Update::Heard(pcm) => again.audio.extend_from_slice(pcm),
        Update::Language(l) => {
            again.lang = l.into();
            hud(app, Hud::Language { value: l.into() });
        }
        Update::Level(value) => hud(app, Hud::Level { value }),
        _ if cancel.load(Ordering::Relaxed) => {}
        Update::Partial(w) => hud(app, Hud::Text { value: recent(&out.all, &text(&w)) }),
        Update::Commit(w) => {
            let said = again.hear(&w);
            let place = Place::default();
            let stop = state.memory.style(&place).stop(&said).to_string();
            out.add(&state.memory.finish(&said, &place), stop);
            hud(app, Hud::Text { value: recent(&out.all, "") });
            // typing while the hotkey is down would mix its modifiers in
            if !held.load(Ordering::Relaxed) {
                out.flush();
            }
        }
    });
    let cancelled = cancel.load(Ordering::Relaxed);
    if !cancelled {
        out.flush();
    }
    drop(turn);

    // the session can also end by itself, on an error
    {
        let mut active = state.dictation.active.lock().unwrap();
        if active.as_ref().is_some_and(|a| a.id == id) {
            *active = None;
        }
        if active.is_none() {
            drop(active);
            let _ = keys.unregister("Escape");
        }
    }
    crate::refresh_menu(app);
    let typed = !out.all.is_empty();
    let note = match (result, out.failed) {
        _ if cancelled => None,
        (Err(e), _) => Some(e),
        (_, Some(why)) if !out.all.is_empty() => Some(match inject::copy(&out.all) {
            Ok(()) => format!("Copied. To type instead, {why}"),
            Err(e) => e,
        }),
        (_, Some(why)) => Some(format!("Can't type: {why}")),
        _ => None,
    };
    if let Some(value) = note {
        hud(app, Hud::Note { value });
        std::thread::sleep(Duration::from_secs(4));
    } else if cancelled || typed {
        // a newer session's own state must not be painted over
        if !cancelled && state.dictation.active.lock().unwrap().is_none() {
            hud(app, Hud::Typed);
        }
        std::thread::sleep(Duration::from_millis(800));
    }
    // a newer session may be using the window
    if state.dictation.active.lock().unwrap().is_none() {
        hide(app);
    }
}

/// The sound of the last sentences, to look for the person's names in once more.
struct Again<'a> {
    app: &'a AppHandle,
    languages: &'a [Language],
    names: speaknib_words::Names,
    lang: String,
    audio: Vec<f32>,
    /// Where `audio` starts in the dictation, in samples.
    from: usize,
}

impl Again<'_> {
    /// The words as text, with names spelled the person's way.
    fn hear(&mut self, words: &[Word]) -> String {
        let said = text(words);
        let (Some(first), Some(last)) = (words.first(), words.last()) else { return said };
        let at = |s: f32| ((s.max(0.0) * RATE as f32) as usize).saturating_sub(self.from).min(self.audio.len());
        let (start, end) = (at(first.start - 0.4), at(last.end + 0.4));
        let model = self.languages.iter().find(|l| l.lang == self.lang).and_then(|l| self.app.state::<App>().store.live(&l.model).ok());
        let better = match model {
            Some(m) => hearing::with_names(&said, &self.audio[start..end], &m, &self.lang, &self.names),
            None => said,
        };
        // the next words come after these
        let done = at(last.end - 0.4);
        self.audio.drain(..done);
        self.from += done;
        better
    }
}

struct Output {
    typist: Option<Typist>,
    waiting: String,
    all: String,
    /// The full stop that the style left out. It is written only when another sentence follows.
    stop: String,
    failed: Option<String>,
}

impl Output {
    fn add(&mut self, t: &str, stop: String) {
        if t.is_empty() {
            return;
        }
        let before = std::mem::take(&mut self.stop);
        self.waiting += &before;
        self.all += &before;
        // a snippet may have its own end
        if t.ends_with(char::is_alphanumeric) {
            self.stop = stop;
        }
        // sentences come one by one, without the space between them
        let gap = if self.all.is_empty() || !spaced(&self.all) { "" } else { " " };
        self.waiting += gap;
        self.waiting += t;
        self.all += gap;
        self.all += t;
    }

    fn flush(&mut self) {
        let t = std::mem::take(&mut self.waiting);
        if let Some(k) = &mut self.typist
            && !t.is_empty()
            && let Err(e) = k.type_text(&t)
        {
            self.typist = None;
            self.failed = Some(e);
        }
    }
}

/// The end of what was said: the window has room for about two lines.
fn recent(done: &str, partial: &str) -> String {
    let gap = if done.is_empty() || partial.is_empty() || !spaced(done) { "" } else { " " };
    let all = format!("{done}{gap}{partial}");
    let skip = all.chars().count().saturating_sub(180);
    all.chars().skip(skip).collect()
}

/// Whether text ending like this takes a space before the next sentence (Chinese and Japanese don't).
fn spaced(s: &str) -> bool {
    !s.ends_with(['。', '！', '？', '…', '，', '、'])
}

/// Bottom centre of the screen the pointer is on. The window never takes the focus (see tauri.conf.json).
fn show(app: &AppHandle) {
    let Some(w) = app.get_webview_window("hud") else { return };
    let monitor = app
        .cursor_position()
        .ok()
        .and_then(|p| app.monitor_from_point(p.x, p.y).ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten());
    if let (Some(m), Ok(size)) = (monitor, w.outer_size()) {
        let area = m.work_area();
        let x = area.position.x + (area.size.width as i32 - size.width as i32) / 2;
        let y = area.position.y + area.size.height as i32 - size.height as i32 - (24.0 * m.scale_factor()) as i32;
        let _ = w.set_position(PhysicalPosition::new(x, y));
    }
    let _ = w.show();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn full_stops_come_back_between_sentences() {
        let mut out = Output { typist: None, waiting: String::new(), all: String::new(), stop: String::new(), failed: None };
        out.add("See you", ".".into());
        out.add("bye", ".".into());
        assert_eq!(out.all, "See you. bye");
        assert_eq!(out.waiting, out.all);
        out.add("Thanks!", ".".into());
        out.add("Zameel", String::new());
        assert_eq!(out.all, "See you. bye. Thanks! Zameel");
    }
}
