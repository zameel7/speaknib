//! Recording: the microphone, the computer's sound, or both side by side (a call: you and the others).

use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, OnceLock};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

use crate::App;
use crate::audio::Source;
use crate::history::{Transcript, now};
use crate::live::{self, Update, Word};
use crate::speakers::Listener;

#[derive(Default)]
pub struct Recorder(Mutex<Option<Arc<AtomicBool>>>);

impl Recorder {
    pub fn on(&self) -> bool {
        self.0.lock().unwrap().is_some()
    }
}

#[derive(Clone, Serialize)]
#[serde(tag = "type", rename_all = "lowercase")]
enum Msg {
    Started { sources: Vec<Source> },
    Commit { source: Source, words: Vec<Word> },
    Partial { source: Source, words: Vec<Word> },
    Level { source: Source, value: f32 },
    Error { source: Source, message: String },
    Done { id: Option<String> },
}

pub fn start(app: &AppHandle, sources: Vec<Source>) -> Result<(), String> {
    let state = app.state::<App>();
    let mut slot = state.recorder.0.lock().unwrap();
    if slot.is_some() {
        return Err("Already recording.".into());
    }
    let languages = state.languages();
    // before anything starts: a missing model is an error now, not in the middle of a meeting
    state.store.live(&languages[0].model)?;
    let voices = state.store.voices()?;
    let stop = Arc::new(AtomicBool::new(false));
    *slot = Some(stop.clone());
    drop(slot);
    // it can also be started from the menu, with the window closed
    let _ = app.emit("record", Msg::Started { sources: sources.clone() });
    show(app, true);

    let app = app.clone();
    std::thread::spawn(move || {
        let started = now();
        let tracks: Mutex<BTreeMap<u8, Vec<Word>>> = Mutex::default();
        let (lang, count) = (OnceLock::new(), AtomicUsize::new(0));
        std::thread::scope(|scope| {
            for &source in &sources {
                let (app, stop, tracks, languages, lang, count) = (&app, &stop, &tracks, &languages, &lang, &count);
                // in a call the microphone is you; everywhere else there may be several people
                let mine = source == Source::Mic && sources.len() > 1;
                let mut listener = voices.clone().filter(|_| !mine).map(Listener::new);
                scope.spawn(move || {
                    let r = live::run(source, app.state::<App>().pick(languages), stop, |u| {
                        let msg = match u {
                            Update::Heard(pcm) => return listener.iter_mut().for_each(|l| l.hear(pcm)),
                            Update::Language(l) => return drop(lang.set(l.to_string())),
                            Update::Commit(words) => {
                                listener.iter_mut().for_each(|l| l.said(&words));
                                tracks.lock().unwrap().entry(source as u8).or_default().extend(words.clone());
                                Msg::Commit { source, words }
                            }
                            Update::Partial(words) => Msg::Partial { source, words },
                            Update::Level(value) => Msg::Level { source, value },
                        };
                        let _ = app.emit("record", msg);
                    });
                    if let Some(l) = listener
                        && let Some(words) = tracks.lock().unwrap().get_mut(&(source as u8))
                    {
                        count.store(l.mark(words), Ordering::Relaxed);
                    }
                    if let Err(message) = r {
                        let _ = app.emit("record", Msg::Error { source, message });
                    }
                });
            }
        });
        let state = app.state::<App>();
        let speakers = count.into_inner();
        let mut tracks = tracks.into_inner().unwrap();
        let mut take = |s: Source| tracks.remove(&(s as u8)).unwrap_or_default();
        let (mic, system) = (take(Source::Mic), take(Source::System));
        let id = (!mic.is_empty() || !system.is_empty()).then(|| {
            let title = if sources.len() > 1 { "Call" } else { "Recording" };
            let t = Transcript::new(title.into(), started, lang.into_inner().unwrap_or_else(|| languages[0].lang.clone()), mic, system, if speakers > 1 { speakers } else { 0 });
            let id = t.id.clone();
            state.history.save(&t).map(|()| id).map_err(|e| eprintln!("history: {e}")).ok()
        });
        *state.recorder.0.lock().unwrap() = None;
        show(&app, false);
        let _ = app.emit("record", Msg::Done { id: id.flatten() });
    });
    Ok(())
}

/// In the menu, and next to its icon where the system can.
fn show(app: &AppHandle, on: bool) {
    crate::refresh_menu(app);
    if let Some(t) = app.tray_by_id("tray") {
        let _ = t.set_title(on.then_some("Recording"));
        let _ = t.set_tooltip(Some(if on { "Speaknib is recording" } else { "Speaknib" }));
    }
}

pub fn stop(app: &AppHandle) {
    if let Some(s) = &*app.state::<App>().recorder.0.lock().unwrap() {
        s.store(true, Ordering::Relaxed);
    }
}
