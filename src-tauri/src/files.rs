//! Transcribing a recording.

use std::cell::OnceCell;
use std::fs::File;
use std::io::Read;
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};

use symphonia::core::codecs::audio::AudioDecoderOptions;
use symphonia::core::errors::Error;
use symphonia::core::formats::probe::Hint;
use symphonia::core::formats::{FormatOptions, TrackType};
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::MetadataOptions;
use tinyasr::Transcription;

use crate::audio::{RATE, Resampler, downmix};
use crate::language::Choice;
use crate::live::{BEAM, Pick, Word};

/// `hear` gets the audio, 16 kHz mono, before the words in it come; `on(new words, seconds transcribed)`. Returns whether it ran to the end (false: cancelled).
pub fn transcribe(path: &Path, mut pick: impl Pick, cancel: &AtomicBool, mut hear: impl FnMut(&[f32]), mut on: impl FnMut(Vec<Word>, f32)) -> Result<bool, String> {
    let choice = OnceCell::new();
    let mut open = |audio: &[f32], last: bool| -> Result<Option<Transcription>, String> {
        let Some(c) = pick(audio, last)? else { return Ok(None) };
        let c: &Choice = choice.get_or_init(|| c);
        Transcription::new(&c.models, &c.lang, BEAM).map(Some)
    };
    let mut job = open(&[], false)?;
    // audio that waits for the language to be known
    let mut waiting: Vec<f32> = Vec::new();
    let mut failed = None;
    let mut heard = false;
    let mut sink = |pcm: &[f32]| {
        heard |= !pcm.is_empty();
        hear(pcm);
        if job.is_none() {
            waiting.extend_from_slice(pcm);
            // half a minute says more than the first word
            if waiting.len() < 30 * RATE as usize {
                return !cancel.load(Ordering::Relaxed);
            }
            match open(&waiting, true) {
                Ok(t) => job = t,
                Err(e) => failed = Some(e),
            }
        }
        let Some(t) = &mut job else { return false };
        if waiting.is_empty() { t.push(pcm) } else { t.push(&std::mem::take(&mut waiting)) }
        while !cancel.load(Ordering::Relaxed) {
            let Some(words) = t.next() else { break };
            on(words.into_iter().map(Word::from).collect(), (*t).position());
        }
        !cancel.load(Ordering::Relaxed)
    };
    // nothing is recognized before the decoder is known to work, so falling back never repeats text
    let done = match decode(path, &mut sink) {
        Err(Unsupported(why)) => decode_ffmpeg(path, &why, &mut sink)?,
        Ok(done) => done,
    };
    if let Some(e) = failed {
        return Err(e);
    }
    if !done {
        return Ok(false);
    }
    if !heard {
        return Err("No audio found in this file.".into());
    }
    if job.is_none() {
        job = open(&waiting, true)?;
        job.iter_mut().for_each(|t| t.push(&waiting));
    }
    let Some(mut t) = job else { return Ok(false) };
    t.finish();
    while let Some(words) = t.next() {
        on(words.into_iter().map(Word::from).collect(), t.position());
        if cancel.load(Ordering::Relaxed) {
            return Ok(false);
        }
    }
    Ok(true)
}

struct Unsupported(String);

fn decode(path: &Path, sink: &mut impl FnMut(&[f32]) -> bool) -> Result<bool, Unsupported> {
    let no = |e: &dyn std::fmt::Display| Unsupported(e.to_string());
    let src = File::open(path).map_err(|e| no(&e))?;
    let mut hint = Hint::new();
    if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
        hint.with_extension(ext);
    }
    let mss = MediaSourceStream::new(Box::new(src), Default::default());
    let mut format = symphonia::default::get_probe()
        .probe(&hint, mss, FormatOptions::default(), MetadataOptions::default())
        .map_err(|e| no(&e))?;
    let track = format.default_track(TrackType::Audio).ok_or_else(|| no(&"no audio track"))?;
    let id = track.id;
    let params = track.codec_params.as_ref().and_then(|p| p.audio()).ok_or_else(|| no(&"unknown codec"))?;
    let mut decoder = symphonia::default::get_codecs().make_audio_decoder(params, &AudioDecoderOptions::default()).map_err(|e| no(&e))?;

    let mut resampler: Option<(u32, Resampler)> = None;
    let mut samples: Vec<f32> = Vec::new();
    // a read error in the middle (a cut-off file) ends the audio: keep what there is
    while let Ok(Some(packet)) = format.next_packet() {
        if packet.track_id != id {
            continue;
        }
        let buf = match decoder.decode(&packet) {
            Ok(b) => b,
            Err(Error::DecodeError(_) | Error::IoError(_)) => continue,
            Err(_) => break,
        };
        let (rate, channels) = (buf.spec().rate(), buf.spec().channels().count());
        samples.resize(buf.samples_interleaved(), 0.0);
        buf.copy_to_slice_interleaved(&mut samples);
        if resampler.as_ref().is_none_or(|(r, _)| *r != rate) {
            resampler = Some((rate, Resampler::new(rate)));
        }
        let mono = downmix(samples.iter().copied(), channels.max(1));
        if !sink(&resampler.as_mut().unwrap().1.push(&mono)) {
            return Ok(false);
        }
    }
    match resampler {
        Some((_, mut r)) => Ok(sink(&r.finish())),
        None => Err(no(&"no audio could be decoded")),
    }
}

/// For what symphonia can't read (Opus voice notes, for one), if the user has ffmpeg.
fn decode_ffmpeg(path: &Path, why: &str, sink: &mut impl FnMut(&[f32]) -> bool) -> Result<bool, String> {
    // apps started from Finder don't get the shell's PATH
    let bin = ["/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg"].into_iter().find(|p| Path::new(p).exists()).unwrap_or("ffmpeg");
    let mut child = Command::new(bin)
        .args(["-v", "error", "-nostdin", "-i"])
        .arg(path)
        .args(["-vn", "-f", "f32le", "-ac", "1", "-ar", &RATE.to_string(), "-"])
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| format!("Can't read this file ({why}). Installing ffmpeg adds support for more formats."))?;
    let mut out = child.stdout.take().unwrap();
    let mut buf = Vec::new();
    loop {
        buf.clear();
        let n = out.by_ref().take(4 * RATE as u64).read_to_end(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        let pcm: Vec<f32> = buf.chunks_exact(4).map(|b| f32::from_le_bytes(b.try_into().unwrap())).collect();
        if !sink(&pcm) {
            let _ = child.kill();
            let _ = child.wait();
            return Ok(false);
        }
    }
    match child.wait() {
        Ok(s) if s.success() => Ok(true),
        _ => Err(format!("Can't read this file ({why}).")),
    }
}
