pub mod audio;
mod chord;
mod contacts;
mod dictation;
pub mod files;
mod history;
mod inject;
pub mod language;
pub mod live;
pub mod models;
pub mod own;
mod record;
pub mod speakers;
mod updates;

use std::cell::RefCell;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

use serde::{Deserialize, Serialize};
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

use audio::Source;
use language::{Choice, Language};
use history::{History, Summary, Transcript};
use models::Store;
use speakers::Listener;
use speaknib_words::memory::{Memory, Place};
use speaknib_words::{Entry, Style};

#[derive(Clone, Serialize, Deserialize)]
#[serde(default)]
struct Settings {
    model: String,
    lang: String,
    shortcut: String,
    /// Goes to the next of the user's languages.
    language_shortcut: String,
    /// The languages the user has chosen, in that order.
    languages: Vec<Language>,
    /// Listen for whichever of them is spoken.
    auto: bool,
    /// The welcome steps are done.
    onboarded: bool,
    /// macOS: without it the app is only in the menu bar.
    dock: bool,
    /// Ask GitHub once a day for a newer version.
    check_updates: bool,
    look: Look,
}

/// Light or dark, whatever the computer is set to.
#[derive(Clone, Copy, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Look {
    #[default]
    System,
    Light,
    Dark,
}

impl Look {
    fn theme(self) -> Option<tauri::Theme> {
        match self {
            Look::System => None,
            Look::Light => Some(tauri::Theme::Light),
            Look::Dark => Some(tauri::Theme::Dark),
        }
    }
}

impl Default for Settings {
    fn default() -> Settings {
        Settings { model: "en-ru-uk.tzf".into(), lang: "en".into(), shortcut: "Ctrl+Shift+Space".into(), language_shortcut: "Ctrl+Shift+KeyL".into(), languages: Vec::new(), auto: false, onboarded: false, dock: true, check_updates: true, look: Look::System }
    }
}

struct App {
    dir: PathBuf,
    settings: Mutex<Settings>,
    store: Store,
    history: History,
    /// Own words, snippets and names. What is dictated is not kept in it.
    memory: Memory,
    dictation: dictation::Dictation,
    recorder: record::Recorder,
    /// The running file transcription.
    file_job: Mutex<Option<Arc<AtomicBool>>>,
    /// The running microphone check.
    mic_check: Mutex<Option<Arc<AtomicBool>>>,
    ids: AtomicU64,
    updates: updates::Updates,
}

impl App {
    fn next_id(&self) -> u64 {
        self.ids.fetch_add(1, Ordering::Relaxed)
    }
    /// What to listen for: the chosen language first, and when detecting, the user's others that are downloaded.
    fn languages(&self) -> Vec<Language> {
        let s = self.settings.lock().unwrap();
        let mut all = vec![Language { model: s.model.clone(), lang: s.lang.clone() }];
        if s.auto {
            all.extend(s.languages.iter().filter(|l| self.store.has(&l.model) && **l != all[0]).cloned().collect::<Vec<_>>());
        }
        all
    }

    fn pick<'a>(&'a self, among: &'a [Language]) -> impl live::Pick + 'a {
        move |audio: &[f32], last: bool| {
            let Some(i) = language::detect(audio, last, among) else { return Ok(None) };
            Ok(Some(Choice { models: self.store.live(&among[i].model)?, lang: among[i].lang.clone() }))
        }
    }

    fn save_settings(&self, s: &Settings) -> Result<(), String> {
        models::write_atomic(&self.dir.join("settings.json"), &serde_json::to_vec_pretty(s).map_err(|e| e.to_string())?)
    }
}

#[derive(Serialize)]
struct Model {
    #[serde(flatten)]
    entry: models::Entry,
    ready: bool,
}

#[derive(Serialize)]
struct Status {
    settings: Settings,
    platform: &'static str,
    can_type: bool,
    shortcut_ok: bool,
    language_shortcut_ok: bool,
    /// Whether speakers can be told apart, and the size of the download for it.
    voices: bool,
    voices_size: u64,
    /// A newer version of the app.
    newer: Option<String>,
    models: Vec<Model>,
}

#[tauri::command]
fn status(app: AppHandle, state: State<App>) -> Status {
    let settings = state.settings.lock().unwrap().clone();
    Status {
        platform: std::env::consts::OS,
        can_type: inject::allowed(),
        shortcut_ok: registered(&app, false, &settings.shortcut),
        language_shortcut_ok: registered(&app, true, &settings.language_shortcut),
        voices: state.store.has(models::VOICES),
        voices_size: models::VOICES_SIZE,
        newer: state.updates.newer(),
        settings,
        models: models::catalog().iter().map(|e| Model { entry: e.clone(), ready: state.store.has(&e.file) }).collect(),
    }
}

#[tauri::command]
fn set_language(app: AppHandle, state: State<App>, model: String, lang: String) -> Result<(), String> {
    if !models::catalog().iter().any(|e| e.file == model && e.langs.contains(&lang)) {
        return Err("Unknown language".into());
    }
    choose(&app, &state, Some(Language { model, lang }))
}

/// Switches to a language, or to detecting (None), and tells the window and the menu.
fn choose(app: &AppHandle, state: &App, to: Option<Language>) -> Result<(), String> {
    {
        let mut s = state.settings.lock().unwrap();
        s.auto = to.is_none();
        if let Some(l) = to {
            if !s.languages.contains(&l) {
                s.languages.push(l.clone());
            }
            (s.model, s.lang) = (l.model, l.lang);
        }
        state.save_settings(&s)?;
    }
    changed(app);
    Ok(())
}

fn changed(app: &AppHandle) {
    language_key(app);
    let _ = app.emit("settings", ());
    refresh_menu(app);
}

/// Call it without holding a lock of the app (see menu).
fn refresh_menu(app: &AppHandle) {
    if let Err(e) = menu(app).and_then(|m| app.tray_by_id("tray").map_or(Ok(()), |t| t.set_menu(Some(m)))) {
        eprintln!("menu: {e}");
    }
}

#[tauri::command]
fn detect_language(app: AppHandle, state: State<App>) -> Result<(), String> {
    choose(&app, &state, None)
}

#[tauri::command]
fn forget_language(app: AppHandle, state: State<App>, model: String, lang: String) -> Result<(), String> {
    {
        let mut s = state.settings.lock().unwrap();
        let gone = Language { model, lang };
        s.languages.retain(|l| *l != gone);
        s.auto &= s.languages.len() > 1;
        state.save_settings(&s)?;
    }
    changed(&app);
    Ok(())
}

/// The user's languages that are downloaded.
fn mine(state: &App) -> Vec<Language> {
    state.settings.lock().unwrap().languages.iter().filter(|l| state.store.has(&l.model)).cloned().collect()
}

/// The next language, and after the last one, detecting.
fn next_language(app: &AppHandle) {
    let state = app.state::<App>();
    let all = mine(&state);
    let (now, auto) = {
        let s = state.settings.lock().unwrap();
        (Language { model: s.model.clone(), lang: s.lang.clone() }, s.auto)
    };
    let to = if all.len() < 2 {
        all.first().cloned().or(Some(now))
    } else if auto {
        Some(all[0].clone())
    } else {
        all.iter().position(|l| *l == now).map_or(Some(all[0].clone()), |i| all.get(i + 1).cloned())
    };
    let name = to.as_ref().map_or("auto".to_string(), |l| l.lang.clone());
    if choose(app, &state, to).is_ok() {
        dictation::announce(app, &name);
    }
}

/// What Record in the menu offers.
const RECORDINGS: [(&str, &[Source]); 3] = [("Call: You and the Others", &[Source::Mic, Source::System]), ("Microphone", &[Source::Mic]), ("Computer's Sound", &[Source::System])];

fn menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    // all of it first: building a menu waits for the main thread, which may want one of these locks
    let state = app.state::<App>();
    let all = mine(&state);
    let s = state.settings.lock().unwrap().clone();
    let (dictating, recording) = (state.dictation.on(), state.recorder.on());
    let (newer, recent) = (state.updates.newer(), state.history.recent(5));

    let item = |id: &str, text: &str| MenuItem::with_id(app, id, text, true, None::<&str>);
    // only shown here: the shortcuts themselves work everywhere. Menus have no place for modifiers alone.
    let with_keys = |id: &str, text: &str, keys: &str| match chord::parse(keys) {
        Some(_) => item(id, &format!("{text} ({})", chord::label(keys))),
        None => MenuItem::with_id(app, id, text, true, Some(keys)).or_else(|_| item(id, text)),
    };
    let line = || PredefinedMenuItem::separator(app);

    let menu = Menu::new(app)?;
    if let Some(v) = &newer {
        menu.append_items(&[&item("update", &format!("Update to Speaknib {v}…"))?, &line()?])?;
    }
    menu.append(&with_keys("dictate", if dictating { "Stop Dictation" } else { "Start Dictation" }, &s.shortcut)?)?;
    if recording {
        menu.append(&item("stop", "Stop Recording")?)?;
    } else {
        let record = Submenu::with_id(app, "record", "Record", true)?;
        for (i, (name, _)) in RECORDINGS.iter().enumerate() {
            record.append(&item(&format!("record:{i}"), name)?)?;
        }
        menu.append(&record)?;
    }
    menu.append(&line()?)?;

    let languages = Submenu::with_id(app, "languages", "Language", true)?;
    for (i, l) in all.iter().enumerate() {
        let on = !s.auto && l.model == s.model && l.lang == s.lang;
        languages.append(&CheckMenuItem::with_id(app, format!("language:{i}"), language::name(&l.lang), true, on, None::<&str>)?)?;
    }
    if all.len() > 1 {
        languages.append(&CheckMenuItem::with_id(app, "detect", "Detect Automatically", true, s.auto, None::<&str>)?)?;
        languages.append_items(&[&line()?, &with_keys("next", "Next Language", &s.language_shortcut)?])?;
    }
    languages.append(&item("go:languages", "Add a Language…")?)?;
    menu.append(&languages)?;
    if !recent.is_empty() {
        let transcripts = Submenu::with_id(app, "recent", "Recent Transcripts", true)?;
        for t in &recent {
            transcripts.append(&item(&format!("transcript:{}", t.id), &t.label())?)?;
        }
        transcripts.append_items(&[&line()?, &item("go:history", "Show All")?])?;
        menu.append(&transcripts)?;
    }
    menu.append_items(&[
        &line()?,
        &item("open", "Open Speaknib")?,
    ])?;
    #[cfg(target_os = "macos")]
    menu.append(&CheckMenuItem::with_id(app, "dock", "Show in Dock", true, s.dock, None::<&str>)?)?;
    menu.append_items(&[
        &item("check", "Check for Updates…")?,
        &CheckMenuItem::with_id(app, "daily", "Check for Updates Daily", true, s.check_updates, None::<&str>)?,
        &line()?,
        &with_keys("quit", "Quit Speaknib", "CmdOrCtrl+Q")?,
    ])?;
    Ok(menu)
}

/// Shows a page of the window, and what went wrong on the way there.
#[derive(Clone, Default, Serialize)]
struct Go {
    page: &'static str,
    transcript: Option<String>,
    error: Option<String>,
}

fn go(app: &AppHandle, to: Go) {
    show_main(app);
    let _ = app.emit_to("main", "go", to);
}

fn chosen(app: &AppHandle, id: &str) {
    let state = app.state::<App>();
    match id {
        "dictate" => dictation::toggle(app),
        "stop" => record::stop(app),
        "detect" => drop(choose(app, &state, None)),
        "next" => next_language(app),
        "go:languages" => go(app, Go { page: "languages", ..Go::default() }),
        "go:history" => go(app, Go { page: "history", ..Go::default() }),
        "open" => show_main(app),
        "update" => updates::open(app),
        "check" => updates::check_and_tell(app),
        "daily" => {
            {
                let mut s = state.settings.lock().unwrap();
                s.check_updates = !s.check_updates;
                if let Err(e) = state.save_settings(&s) {
                    eprintln!("settings: {e}");
                }
            }
            changed(app);
        }
        "dock" => {
            let on = !state.settings.lock().unwrap().dock;
            if let Err(e) = show_in_dock(app, on) {
                eprintln!("dock: {e}");
            }
        }
        "quit" => app.exit(0),
        _ => match id.split_once(':') {
            Some(("language", i)) => {
                if let Some(l) = i.parse::<usize>().ok().and_then(|i| mine(&state).get(i).cloned()) {
                    let _ = choose(app, &state, Some(l));
                }
            }
            Some(("record", i)) => {
                let Some((_, sources)) = i.parse::<usize>().ok().and_then(|i| RECORDINGS.get(i)) else { return };
                let app = app.clone();
                // loading the language takes a moment
                std::thread::spawn(move || {
                    if let Err(e) = record::start(&app, sources.to_vec()) {
                        go(&app, Go { page: "record", error: Some(e), ..Go::default() });
                    }
                });
            }
            Some(("transcript", t)) => go(app, Go { page: "history", transcript: Some(t.into()), ..Go::default() }),
            _ => {}
        },
    }
}

/// Takes the language shortcut from other apps only while there is something to switch between.
fn language_key(app: &AppHandle) {
    let state = app.state::<App>();
    let keys = state.settings.lock().unwrap().language_shortcut.clone();
    let (want, has) = (mine(&state).len() > 1, registered(app, true, &keys));
    let done = match (want, has) {
        (true, false) => register(app, true, &keys),
        (false, true) => unregister(app, true, &keys),
        _ => Ok(()),
    };
    if let Err(e) = done {
        eprintln!("shortcut: {e}");
    }
}

fn registered(app: &AppHandle, language: bool, shortcut: &str) -> bool {
    match chord::parse(shortcut) {
        Some(c) => chord::is_on(language, c),
        None => app.global_shortcut().is_registered(shortcut),
    }
}

fn unregister(app: &AppHandle, language: bool, shortcut: &str) -> Result<(), String> {
    if chord::parse(shortcut).is_some() {
        chord::off(language);
        return Ok(());
    }
    app.global_shortcut().unregister(shortcut).map_err(|e| e.to_string())
}

/// Each shortcut has its own handler: a common one would also get the Escape of a dictation.
fn register(app: &AppHandle, language: bool, shortcut: &str) -> Result<(), String> {
    if let Some(c) = chord::parse(shortcut) {
        return chord::on(app, language, c);
    }
    app.global_shortcut()
        .on_shortcut(shortcut, move |app, _, e| match (language, e.state) {
            (false, ShortcutState::Pressed) => dictation::pressed(app),
            (false, ShortcutState::Released) => dictation::released(app),
            (true, ShortcutState::Pressed) => next_language(app),
            (true, ShortcutState::Released) => {}
        })
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn set_shortcut(app: AppHandle, state: State<App>, language: bool, shortcut: String) -> Result<(), String> {
    let (old, other) = {
        let s = state.settings.lock().unwrap();
        if language { (s.language_shortcut.clone(), s.shortcut.clone()) } else { (s.shortcut.clone(), s.language_shortcut.clone()) }
    };
    if shortcut == other {
        return Err("That shortcut already does something else here.".into());
    }
    let had = registered(&app, language, &old);
    if had {
        unregister(&app, language, &old)?;
    }
    if let Err(e) = register(&app, language, &shortcut) {
        if had {
            let _ = register(&app, language, &old);
        }
        return Err(format!("Can't use that shortcut: {e}"));
    }
    {
        let mut s = state.settings.lock().unwrap();
        *if language { &mut s.language_shortcut } else { &mut s.shortcut } = shortcut;
        state.save_settings(&s)?;
    }
    refresh_menu(&app);
    Ok(())
}

#[tauri::command]
fn finish_onboarding(state: State<App>) -> Result<(), String> {
    let mut s = state.settings.lock().unwrap();
    s.onboarded = true;
    state.save_settings(&s)
}

/// Sends the microphone's loudness to the page until stopped. The first time, this is what makes the system ask.
#[tauri::command(async)]
fn start_mic_check(app: AppHandle, state: State<App>) {
    let stop = Arc::new(AtomicBool::new(false));
    if let Some(old) = state.mic_check.lock().unwrap().replace(stop.clone()) {
        old.store(true, Ordering::Relaxed);
    }
    std::thread::spawn(move || {
        let cap = match audio::capture(Source::Mic) {
            Ok(c) => c,
            Err(e) => {
                let _ = app.emit("mic-error", e);
                return;
            }
        };
        while !stop.load(Ordering::Relaxed) {
            if let Ok(chunk) = cap.rx.recv_timeout(std::time::Duration::from_millis(100)) {
                let _ = app.emit("mic", chunk.iter().fold(0f32, |a, b| a.max(b.abs())));
            }
        }
    });
}

#[tauri::command]
fn stop_mic_check(state: State<App>) {
    if let Some(s) = state.mic_check.lock().unwrap().take() {
        s.store(true, Ordering::Relaxed);
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Pane {
    Microphone,
    Accessibility,
}

/// macOS only: other systems have no such switches to show.
#[tauri::command]
fn open_privacy_settings(pane: Pane) {
    let name = match pane {
        Pane::Microphone => "Privacy_Microphone",
        Pane::Accessibility => "Privacy_Accessibility",
    };
    if cfg!(target_os = "macos") {
        let _ = std::process::Command::new("/usr/bin/open").arg(format!("x-apple.systempreferences:com.apple.preference.security?{name}")).spawn();
    }
}

/// macOS only: elsewhere a closed window is in no taskbar anyway.
#[tauri::command]
fn set_dock(app: AppHandle, on: bool) -> Result<(), String> {
    show_in_dock(&app, on)
}

fn show_in_dock(app: &AppHandle, on: bool) -> Result<(), String> {
    {
        let state = app.state::<App>();
        let mut s = state.settings.lock().unwrap();
        s.dock = on;
        state.save_settings(&s)?;
    }
    #[cfg(target_os = "macos")]
    {
        app.set_activation_policy(policy(on)).map_err(|e| e.to_string())?;
        // the switch puts the window behind the others
        show_main(app);
    }
    changed(app);
    Ok(())
}

#[tauri::command]
fn set_look(app: AppHandle, look: Look) -> Result<(), String> {
    {
        let state = app.state::<App>();
        let mut s = state.settings.lock().unwrap();
        s.look = look;
        state.save_settings(&s)?;
    }
    app.set_theme(look.theme());
    changed(&app);
    Ok(())
}

#[cfg(target_os = "macos")]
fn policy(dock: bool) -> tauri::ActivationPolicy {
    if dock { tauri::ActivationPolicy::Regular } else { tauri::ActivationPolicy::Accessory }
}

#[tauri::command]
fn open_update(app: AppHandle) {
    updates::open(&app);
}

#[tauri::command]
fn ask_typing_permission() {
    inject::ask();
}

#[derive(Clone, Serialize)]
struct Download {
    file: String,
    done: u64,
    total: u64,
}

#[tauri::command(async)]
fn download_model(app: AppHandle, state: State<App>, file: String) -> Result<(), String> {
    let mut last = 0;
    state.store.download(&file, |done, total| {
        if done == total || done - last > total / 100 {
            last = done;
            let _ = app.emit("download", Download { file: file.clone(), done, total });
        }
    })?;
    // the language in use counts as chosen once it is here, and so does a model's only one
    {
        let mut s = state.settings.lock().unwrap();
        let only = models::catalog().iter().find(|e| e.file == file && e.langs.len() == 1).map(|e| e.langs[0].clone());
        let lang = if s.model == file { Some(s.lang.clone()) } else { only };
        if let Some(l) = lang.map(|lang| Language { model: file, lang })
            && !s.languages.contains(&l)
        {
            s.languages.push(l);
            state.save_settings(&s)?;
        }
    }
    changed(&app);
    Ok(())
}

#[tauri::command(async)]
fn remove_model(app: AppHandle, state: State<App>, file: String) -> Result<(), String> {
    state.store.remove(&file)?;
    changed(&app);
    Ok(())
}

#[tauri::command(async)]
fn start_recording(app: AppHandle, sources: Vec<Source>) -> Result<(), String> {
    record::start(&app, sources)
}

#[tauri::command]
fn stop_recording(app: AppHandle) {
    record::stop(&app);
}

#[derive(Clone, Serialize)]
struct Piece {
    words: Vec<live::Word>,
    position: f32,
}

/// Returns the transcript's id, or nothing if cancelled.
#[tauri::command(async)]
fn transcribe_file(app: AppHandle, state: State<App>, path: PathBuf) -> Result<Option<String>, String> {
    let cancel = Arc::new(AtomicBool::new(false));
    {
        let mut job = state.file_job.lock().unwrap();
        if job.is_some() {
            return Err("Already transcribing a file.".into());
        }
        *job = Some(cancel.clone());
    }
    let run = || {
        let among = state.languages();
        let (mut all, mut lang) = (Vec::new(), among[0].lang.clone());
        let pick = |audio: &[f32], last: bool| {
            let Some(i) = language::detect(audio, last, &among) else { return Ok(None) };
            lang = among[i].lang.clone();
            Ok(Some(Choice { models: Arc::new(state.store.for_files(&among[i].model)?), lang: lang.clone() }))
        };
        let listener = RefCell::new(state.store.voices()?.map(Listener::new));
        let done = files::transcribe(&path, pick, &cancel, |pcm| listener.borrow_mut().iter_mut().for_each(|l| l.hear(pcm)), |words, position| {
            listener.borrow_mut().iter_mut().for_each(|l| l.said(&words));
            all.extend(words.iter().cloned());
            let _ = app.emit("file", Piece { words, position });
        })?;
        if !done {
            return Ok(None);
        }
        if all.is_empty() {
            return Err("No speech found in this file.".into());
        }
        let title = path.file_name().map_or("File".into(), |n| n.to_string_lossy().into_owned());
        let speakers = listener.into_inner().map_or(0, |l| l.mark(&mut all));
        let t = Transcript::new(title, history::now(), lang, all, Vec::new(), if speakers > 1 { speakers } else { 0 });
        state.history.save(&t)?;
        Ok(Some(t.id))
    };
    let result = run();
    *state.file_job.lock().unwrap() = None;
    refresh_menu(&app);
    result
}

#[tauri::command]
fn cancel_file(state: State<App>) {
    if let Some(c) = &*state.file_job.lock().unwrap() {
        c.store(true, Ordering::Relaxed);
    }
}

#[tauri::command(async)]
fn list_transcripts(state: State<App>) -> Vec<Summary> {
    state.history.list()
}

#[tauri::command(async)]
fn get_transcript(state: State<App>, id: String) -> Result<Transcript, String> {
    state.history.get(&id)
}

#[tauri::command(async)]
fn delete_transcript(app: AppHandle, state: State<App>, id: String) -> Result<(), String> {
    state.history.delete(&id)?;
    refresh_menu(&app);
    Ok(())
}

#[tauri::command(async)]
fn rename_speaker(state: State<App>, id: String, speaker: usize, name: String) -> Result<(), String> {
    state.history.rename_speaker(&id, speaker, &name)
}

#[tauri::command(async)]
fn get_words(state: State<App>) -> Vec<Entry> {
    own::entries(&state.memory)
}

#[tauri::command(async)]
fn set_words(state: State<App>, words: Vec<Entry>) -> Result<(), String> {
    state.memory.write("words", &serde_json::to_string(&words).map_err(|e| e.to_string())?)
}

#[tauri::command(async)]
fn get_style(state: State<App>) -> Style {
    state.memory.style(&Place::default())
}

/// Computers don't say which kind of app the words go to, so there is one style.
#[tauri::command(async)]
fn set_style(state: State<App>, style: Style) -> Result<(), String> {
    state.memory.write("settings", &serde_json::json!({ "other": style }).to_string())
}

#[tauri::command(async)]
fn contact_count(state: State<App>) -> usize {
    own::contacts(&state.memory).len()
}

/// macOS only. Gives how many names there are now.
#[tauri::command(async)]
fn read_contacts(state: State<App>) -> Result<usize, String> {
    contacts::add(&state.memory, contacts::read()?)
}

/// From a .vcf file. Gives how many names there are now.
#[tauri::command(async)]
fn import_contacts(state: State<App>, path: PathBuf) -> Result<usize, String> {
    let names = contacts::names(&std::fs::read(path).map_err(|e| format!("Couldn't open this file: {e}"))?);
    if names.is_empty() {
        return Err("There are no names in this file. Choose a contacts file that ends in .vcf.".into());
    }
    contacts::add(&state.memory, names)
}

#[tauri::command(async)]
fn forget_contacts(state: State<App>) -> Result<(), String> {
    state.memory.write("names", "[]")
}

#[tauri::command]
fn copy_text(text: String) -> Result<(), String> {
    inject::copy(&text)
}

/// Asks where to save, then writes. The page never names a path itself.
#[tauri::command(async)]
fn export(app: AppHandle, name: String, text: String) -> Result<bool, String> {
    let Some(path) = app.dialog().file().set_file_name(name).blocking_save_file() else { return Ok(false) };
    let path = path.into_path().map_err(|e| e.to_string())?;
    std::fs::write(path, text).map_err(|e| e.to_string())?;
    Ok(true)
}

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

/// Version 0.1.0 had another identifier, and so another folder. Takes over what is not here yet.
fn move_in(old: &Path, new: &Path) -> std::io::Result<()> {
    if !old.is_dir() {
        return Ok(());
    }
    std::fs::create_dir_all(new)?;
    for f in std::fs::read_dir(old)? {
        let f = f?;
        let to = new.join(f.file_name());
        if !to.exists() {
            std::fs::rename(f.path(), to)?;
        }
    }
    // only if nothing is left in it
    let _ = std::fs::remove_dir(old);
    Ok(())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            if let Err(e) = move_in(&dir.with_file_name("dev.zameel.speaknib"), &dir) {
                eprintln!("old data: {e}");
            }
            let mut settings: Settings = std::fs::read(dir.join("settings.json")).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
            // from before there was a list
            if settings.languages.is_empty() && dir.join("models").join(&settings.model).is_file() {
                settings.languages.push(Language { model: settings.model.clone(), lang: settings.lang.clone() });
            }
            #[cfg(target_os = "macos")]
            app.set_activation_policy(policy(settings.dock));
            app.handle().set_theme(settings.look.theme());
            // taken by another app: the window says so and offers to change it
            if let Err(e) = register(app.handle(), false, &settings.shortcut) {
                eprintln!("shortcut: {e}");
            }
            app.manage(App {
                store: Store::new(dir.join("models")),
                history: History(dir.join("transcripts")),
                memory: Memory::new(dir.join("memory")),
                dir,
                settings: Mutex::new(settings),
                dictation: Default::default(),
                recorder: Default::default(),
                file_job: Mutex::default(),
                mic_check: Mutex::default(),
                ids: AtomicU64::new(0),
                updates: Default::default(),
            });
            language_key(app.handle());

            if let Some(w) = app.get_webview_window("hud") {
                // it only shows things: clicks go to the app behind it
                let _ = w.set_ignore_cursor_events(true);
            }

            TrayIconBuilder::with_id("tray")
                .icon_templated(tauri::include_image!("icons/tray.png"))
                .tooltip("Speaknib")
                .menu(&menu(app.handle())?)
                .on_menu_event(|app, e| chosen(app, e.id().as_ref()))
                .build(app)?;
            updates::watch(app.handle());
            Ok(())
        })
        // closing the window keeps the hotkey working; Quit is in the menus
        .on_window_event(|w, e| {
            if let WindowEvent::CloseRequested { api, .. } = e
                && w.label() == "main"
            {
                api.prevent_close();
                let _ = w.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            status, set_language, set_shortcut, ask_typing_permission, download_model, remove_model,
            start_recording, stop_recording, transcribe_file, cancel_file, list_transcripts, get_transcript,
            delete_transcript, copy_text, export, finish_onboarding, start_mic_check, stop_mic_check, open_privacy_settings,
            detect_language, forget_language, rename_speaker, set_dock, set_look, open_update,
            get_words, set_words, get_style, set_style, contact_count, read_contacts, import_contacts, forget_contacts
        ])
        .build(tauri::generate_context!())
        .expect("could not start")
        .run(|_app, _e| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = _e {
                show_main(_app);
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn takes_over_the_old_folder_without_replacing_anything() {
        let dir = std::env::temp_dir().join(format!("speaknib-test-{}", std::process::id()));
        let (old, new) = (dir.join("old"), dir.join("new"));
        std::fs::create_dir_all(old.join("models")).unwrap();
        std::fs::write(old.join("models/a.tzf"), "model").unwrap();
        std::fs::write(old.join("settings.json"), "old").unwrap();
        move_in(&old, &new).unwrap();
        assert_eq!(std::fs::read_to_string(new.join("models/a.tzf")).unwrap(), "model");
        assert!(!old.exists());

        std::fs::create_dir_all(&old).unwrap();
        std::fs::write(old.join("settings.json"), "older").unwrap();
        move_in(&old, &new).unwrap();
        assert_eq!(std::fs::read_to_string(new.join("settings.json")).unwrap(), "old");
        assert!(old.join("settings.json").exists());
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
