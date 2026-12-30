//! Which language to listen for: the chosen one, or whichever of the user's languages is being spoken.

use std::sync::Arc;

use serde::{Deserialize, Serialize};
use tinyasr::Models;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Language {
    pub model: String,
    pub lang: String,
}

/// The model to recognize with, and the language to tell it.
pub struct Choice {
    pub models: Arc<Models>,
    pub lang: String,
}

/// Decides from the audio so far (16 kHz). None: more is needed. When `last`, no more will come.
pub fn detect(audio: &[f32], last: bool, among: &[Language]) -> Option<usize> {
    let codes: Vec<&str> = among.iter().map(|l| l.lang.as_str()).collect();
    speaknib_words::hearing::spoken(audio, last, &codes)
}

/// In English, as the window shows it (src/api.ts reads the same file).
pub fn name(code: &str) -> &str {
    static NAMES: std::sync::LazyLock<std::collections::HashMap<&str, &str>> = std::sync::LazyLock::new(|| serde_json::from_str(include_str!("../names.json")).expect("names.json"));
    NAMES.get(code).copied().unwrap_or(code)
}
