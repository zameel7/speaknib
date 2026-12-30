//! Live recognition: one capture through one session, on the calling thread.

use std::cell::OnceCell;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tinyasr::{Event, Options, Session};

use crate::audio::{RATE, Resampler, Source, capture};
use crate::language::Choice;

/// Greedy. The engine's wider search can return nothing for long stretches of quick speech, and a recording then
/// loses whole sentences: https://github.com/dkaraush/tinyasr/issues/91
pub const BEAM: usize = 1;

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Word {
    pub text: String,
    pub start: f32,
    pub end: f32,
    /// Written without a space before it.
    pub join: bool,
    /// Index into the transcript's speakers, when their voices were told apart.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub speaker: Option<u16>,
}

impl From<tinyasr::Word> for Word {
    fn from(w: tinyasr::Word) -> Word {
        Word { text: w.text, start: w.start, end: w.end, join: w.join, speaker: None }
    }
}

pub fn text(words: &[Word]) -> String {
    let mut s = String::new();
    for w in words {
        if !w.join && !s.is_empty() && !s.ends_with('\n') {
            s.push(' ');
        }
        s.push_str(&w.text);
    }
    s
}

pub enum Update<'a> {
    /// 16 kHz mono audio, before the words in it come.
    Heard(&'a [f32]),
    /// The language is known.
    Language(&'a str),
    /// Final words, after all earlier ones.
    Commit(Vec<Word>),
    /// The words not final yet; replaces the previous partial.
    Partial(Vec<Word>),
    /// Loudness, 0..1.
    Level(f32),
}

/// Audio kept after the stop request: people let go of the key on their last syllable.
const TAIL: Duration = Duration::from_millis(250);

/// Picks the language from the audio so far. None: it needs more. The flag says that no more will come.
pub trait Pick: FnMut(&[f32], bool) -> Result<Option<Choice>, String> {}
impl<F: FnMut(&[f32], bool) -> Result<Option<Choice>, String>> Pick for F {}

/// Captures `source` until `stop`. The device opens before the model loads, so the first words are not lost.
pub fn run(source: Source, pick: impl Pick, stop: &AtomicBool, on: impl FnMut(Update)) -> Result<(), String> {
    let cap = capture(source)?;
    let peak = feed(&cap.rx, cap.rate, pick, stop, on)?;
    // a mic always has some noise; exact zeros mean the system withheld it
    if peak == 0.0 && source == Source::Mic {
        return Err("The microphone gave only silence. Allow Speaknib in Privacy & Security > Microphone.".into());
    }
    Ok(())
}

/// Recognizes chunks from `rx` until `stop` or the sender goes. Returns the loudest sample.
pub fn feed(rx: &Receiver<Vec<f32>>, rate: u32, mut pick: impl Pick, stop: &AtomicBool, mut on: impl FnMut(Update)) -> Result<f32, String> {
    let choice = OnceCell::new();
    let mut session: Option<Session> = None;
    // audio that waits for the language to be known
    let mut waiting: Vec<f32> = Vec::new();
    let mut asked = 0;
    let mut take = |pcm: &[f32], last: bool, on: &mut dyn FnMut(Update)| -> Result<(), String> {
        on(Update::Heard(pcm));
        if session.is_none() {
            waiting.extend_from_slice(pcm);
            // asking costs a little: every half second is often enough
            if asked == 0 || last || waiting.len() >= asked + RATE as usize / 2 {
                asked = waiting.len().max(1);
                if let Some(c) = pick(&waiting, last)? {
                    let c: &Choice = choice.get_or_init(|| c);
                    on(Update::Language(&c.lang));
                    let mut s = Session::new(&c.models, &c.lang, Options { beam: BEAM, low_cpu: true, ..Options::default() })?;
                    s.push(&std::mem::take(&mut waiting)).into_iter().for_each(|e| send(e, on));
                    session = Some(s);
                }
            }
        } else if let Some(s) = &mut session {
            s.push(pcm).into_iter().for_each(|e| send(e, on));
        }
        if last && let Some(s) = &mut session {
            s.finish().into_iter().for_each(|e| send(e, on));
        }
        Ok(())
    };
    take(&[], false, &mut on)?;

    let mut resampler = Resampler::new(rate);
    let (mut peak, mut deadline) = (0f32, None);
    loop {
        if deadline.is_none() && stop.load(Ordering::Relaxed) {
            deadline = Some(Instant::now() + TAIL);
        }
        let mut chunk = match rx.recv_timeout(Duration::from_millis(50)) {
            Ok(c) => c,
            Err(RecvTimeoutError::Timeout) => Vec::new(),
            Err(RecvTimeoutError::Disconnected) => break,
        };
        // when recognition is behind, take everything that has piled up
        while let Ok(c) = rx.try_recv() {
            chunk.extend(c);
        }
        if !chunk.is_empty() {
            let loud = chunk.iter().fold(0f32, |a, b| a.max(b.abs()));
            peak = peak.max(loud);
            on(Update::Level(loud.min(1.0)));
            // in pieces: after a slow moment the words still come one by one, not when all of it is done
            for piece in resampler.push(&chunk).chunks(RATE as usize / 2) {
                take(piece, false, &mut on)?;
            }
        }
        if deadline.is_some_and(|d| Instant::now() >= d) {
            break;
        }
    }
    take(&resampler.finish(), true, &mut on)?;
    Ok(peak)
}

fn send(e: Event, on: &mut dyn FnMut(Update)) {
    match e {
        Event::Commit(w) => on(Update::Commit(w.into_iter().map(Word::from).collect())),
        Event::Partial { open, tail } => on(Update::Partial(open.into_iter().chain(tail).map(Word::from).collect())),
        // Replace needs the paragraph model, which live models are loaded without
        Event::Replace(_) | Event::Eou { .. } => {}
    }
}
