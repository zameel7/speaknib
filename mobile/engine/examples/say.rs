//! Tries the engine on recordings: say <folder for what it remembers> <path|lang>... -- <16 kHz mono s16le file>...
use std::sync::Arc;
use std::time::{Duration, Instant};

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let cut = args.iter().position(|a| a == "--").expect("--");
    let engine = Arc::new(speaknib::Engine::new(&args[0]));
    let among: Vec<_> = args[1..cut].iter().map(|a| a.split_once('|').expect("path|lang")).map(|(p, l)| speaknib::Language { path: p.into(), lang: l.into() }).collect();
    for l in &among {
        engine.model(&l.path).expect("model");
    }
    for file in &args[cut + 1..] {
        let pcm: Vec<f32> = std::fs::read(file).expect("file").chunks_exact(2).map(|b| i16::from_le_bytes([b[0], b[1]]) as f32 / 32768.0).collect();
        let mut d = speaknib::Dictation::new(engine.clone(), among.clone()).expect("start");
        let mut worst = Duration::ZERO;
        let mut early = String::new();
        for (i, c) in pcm.chunks(1600).enumerate() {
            let t = Instant::now();
            d.push(c);
            worst = worst.max(t.elapsed());
            if i == 28 {
                early = d.text();
            }
        }
        let t = Instant::now();
        let said = d.finish(&speaknib::End::default());
        let name = file.rsplit('/').next().unwrap_or(file);
        println!("{name}\t{}\t{}\n\tafter 2.9 s: {early}\n\tslowest step {worst:?}, end {:?}", said.lang, said.text, t.elapsed());
    }
}
