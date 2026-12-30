//! Asks GitHub once a day whether there is a newer version. Nothing about the user is sent, and it can be turned off.

use std::io::Read;
use std::sync::Mutex;
use std::time::Duration;

use serde::Deserialize;
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};

use crate::{App, changed};

const RELEASES: &str = "https://api.github.com/repos/zameel7/speaknib/releases?per_page=20";
const NOW: &str = env!("CARGO_PKG_VERSION");
const DAY: Duration = Duration::from_secs(24 * 60 * 60);

/// The newer version, once one was found.
#[derive(Default)]
pub struct Updates(Mutex<Option<String>>);

impl Updates {
    pub fn newer(&self) -> Option<String> {
        self.0.lock().unwrap().clone()
    }
}

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    draft: bool,
    assets: Vec<Asset>,
}

#[derive(Deserialize)]
struct Asset {
    name: String,
}

type Version = (u32, u32, u32);

fn version(tag: &str) -> Option<Version> {
    let mut parts = tag.strip_prefix('v').unwrap_or(tag).split('.').map(|n| n.parse().ok());
    let v = (parts.next()??, parts.next()??, parts.next()??);
    parts.next().is_none().then_some(v)
}

/// The newest release that is newer than this version and has a file for this system.
fn newest(releases: &[Release], now: &str, files: &[&str]) -> Option<String> {
    releases
        .iter()
        .filter(|r| !r.draft && r.assets.iter().any(|a| files.iter().any(|end| a.name.ends_with(end))))
        .filter_map(|r| version(&r.tag_name))
        .max()
        .filter(|v| Some(*v) > version(now))
        .map(|(a, b, c)| format!("{a}.{b}.{c}"))
}

fn ask() -> Result<Option<String>, String> {
    let files: &[&str] = if cfg!(target_os = "macos") { &[".dmg"] } else if cfg!(windows) { &[".exe", ".msi"] } else { &[".deb", ".AppImage"] };
    let body = ureq::get(RELEASES)
        .config()
        .timeout_global(Some(Duration::from_secs(20)))
        .build()
        // GitHub refuses requests without a name
        .header("User-Agent", "Speaknib")
        .call()
        .map_err(|e| e.to_string())?
        .into_body()
        .into_reader()
        .take(4 << 20);
    let releases: Vec<Release> = serde_json::from_reader(body).map_err(|e| e.to_string())?;
    Ok(newest(&releases, NOW, files))
}

fn check(app: &AppHandle) -> Result<Option<String>, String> {
    let found = ask()?;
    let state = app.state::<App>();
    let new = std::mem::replace(&mut *state.updates.0.lock().unwrap(), found.clone()) != found;
    if new {
        changed(app);
    }
    Ok(found)
}

/// Looks now and then, for as long as the app runs and the user has not turned it off.
pub fn watch(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        // the start of the app has better things to do
        std::thread::sleep(Duration::from_secs(10));
        loop {
            if app.state::<App>().settings.lock().unwrap().check_updates {
                // offline is normal here
                let _ = check(&app);
            }
            std::thread::sleep(DAY);
        }
    });
}

/// From the menu: says what it found.
pub fn check_and_tell(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        let (text, new) = match check(&app) {
            Ok(Some(v)) => (format!("Speaknib {v} is available. You have {NOW}."), true),
            Ok(None) => (format!("You have the latest version, {NOW}."), false),
            Err(_) => ("Couldn't check for updates. Are you connected to the internet?".into(), false),
        };
        let dialog = app.dialog().message(text).title("Speaknib");
        if new {
            if dialog.buttons(MessageDialogButtons::OkCancelCustom("See What's New".into(), "Later".into())).blocking_show() {
                open(&app);
            }
        } else {
            dialog.blocking_show();
        }
    });
}

/// Opens the page of the newer version, which has the downloads.
pub fn open(app: &AppHandle) {
    let Some(v) = app.state::<App>().updates.newer() else { return };
    let page = format!("https://github.com/zameel7/speaknib/releases/tag/v{v}");
    let mut cmd = if cfg!(target_os = "macos") {
        std::process::Command::new("/usr/bin/open")
    } else if cfg!(windows) {
        let mut c = std::process::Command::new("rundll32");
        c.arg("url.dll,FileProtocolHandler");
        c
    } else {
        std::process::Command::new("xdg-open")
    };
    let _ = cmd.arg(page).spawn();
}

#[cfg(test)]
mod tests {
    use super::*;

    fn release(tag: &str, draft: bool, file: &str) -> Release {
        Release { tag_name: tag.into(), draft, assets: vec![Asset { name: file.into() }] }
    }

    /// Needs the internet: cargo test asks_github -- --ignored
    #[test]
    #[ignore]
    fn asks_github() {
        // this version may itself be out or not, but the answer must be readable
        assert!(ask().unwrap().is_none_or(|v| version(&v) > version(NOW)));
    }

    #[test]
    fn finds_only_newer_versions_for_this_system() {
        let all = [release("v0.10.0", false, "a.dmg"), release("v0.9.0", false, "a.dmg"), release("v0.11.0", false, "a.exe"), release("v0.12.0", true, "a.dmg"), release("nightly", false, "a.dmg"), release("v1.0.0-beta", false, "a.dmg")];
        assert_eq!(newest(&all, "0.9.0", &[".dmg"]), Some("0.10.0".into()));
        assert_eq!(newest(&all, "0.10.0", &[".dmg"]), None);
        assert_eq!(newest(&all, "0.10.0", &[".exe", ".msi"]), Some("0.11.0".into()));
        assert_eq!(newest(&[], "0.1.0", &[".dmg"]), None);
    }
}
