//! Shortcuts made of modifiers alone, such as Ctrl+Shift. Systems don't offer these as hotkeys, so this looks at
//! the keyboard instead. It sees which modifiers are down and that some other key was pressed, not which one.

use std::sync::Once;
use std::sync::atomic::{AtomicU8, Ordering};
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager};

use crate::{App, dictation, next_language};

/// Long enough to tell Ctrl+Shift from the start of Ctrl+Shift+T.
const SETTLE: Duration = Duration::from_millis(180);
const LOOK: Duration = Duration::from_millis(25);
const NAMES: [&str; 4] = ["Ctrl", "Shift", "Alt", "Super"];

/// The modifiers to wait for, as bits in the order of NAMES: for dictation, and for the next language. 0 is none.
static WANTED: [AtomicU8; 2] = [AtomicU8::new(0), AtomicU8::new(0)];

/// The modifiers of a shortcut that has nothing else. A single one would be pressed by accident all the time.
pub fn parse(shortcut: &str) -> Option<u8> {
    let bits: u8 = shortcut.split('+').try_fold(0, |all, name| Some(all | 1 << NAMES.iter().position(|n| *n == name)?))?;
    (bits.count_ones() > 1).then_some(bits)
}

/// For the menu: "⌃⇧" on a Mac, "Ctrl+Shift" elsewhere.
pub fn label(shortcut: &str) -> String {
    if !cfg!(target_os = "macos") {
        return shortcut.into();
    }
    NAMES.iter().zip(["⌃", "⇧", "⌥", "⌘"]).fold(shortcut.replace('+', ""), |s, (name, sign)| s.replace(name, sign))
}

pub fn is_on(language: bool, chord: u8) -> bool {
    WANTED[language as usize].load(Ordering::Relaxed) == chord
}

pub fn off(language: bool) {
    WANTED[language as usize].store(0, Ordering::Relaxed);
}

pub fn on(app: &AppHandle, language: bool, chord: u8) -> Result<(), String> {
    if !cfg!(any(target_os = "macos", windows)) {
        return Err("on Linux a shortcut needs one more key, such as Space.".into());
    }
    WANTED[language as usize].store(chord, Ordering::Relaxed);
    static START: Once = Once::new();
    START.call_once(|| {
        let app = app.clone();
        std::thread::spawn(move || watch(&app));
    });
    Ok(())
}

fn watch(app: &AppHandle) {
    let mut chords = [Chord::default(), Chord::default()];
    loop {
        let wanted = [0, 1].map(|i| WANTED[i].load(Ordering::Relaxed));
        if wanted == [0, 0] || app.try_state::<App>().is_none() {
            std::thread::sleep(Duration::from_millis(300));
            continue;
        }
        std::thread::sleep(LOOK);
        let (down, others) = (keyboard::modifiers(), keyboard::others());
        for (i, chord) in chords.iter_mut().enumerate() {
            let Some(event) = chord.look(wanted[i], down, others, Instant::now()) else { continue };
            match (i, event) {
                (0, Event::Held(since)) => dictation::pressed_at(app, since),
                (0, Event::Released) => dictation::released(app),
                (0, Event::Tapped) => dictation::toggle(app),
                (0, Event::Spoiled) => dictation::cancel(app),
                (_, Event::Released | Event::Tapped) => next_language(app),
                _ => {}
            }
        }
    }
}

#[derive(Debug, PartialEq)]
enum Event {
    Held(Instant),
    Released,
    /// Released before it counted as held.
    Tapped,
    /// Held, but it became part of another shortcut.
    Spoiled,
}

#[derive(Default)]
struct Chord {
    since: Option<Instant>,
    others: u32,
    held: bool,
    /// Something else was pressed: wait until every modifier is up.
    spoiled: bool,
}

impl Chord {
    fn look(&mut self, wanted: u8, down: u8, others: u32, now: Instant) -> Option<Event> {
        if wanted == 0 {
            *self = Chord::default();
            return None;
        }
        if down == 0 {
            self.spoiled = false;
        }
        let Some(since) = self.since else {
            if down & !wanted != 0 {
                self.spoiled = true;
            } else if down == wanted && !self.spoiled {
                *self = Chord { since: Some(now), others, held: false, spoiled: false };
            }
            return None;
        };
        if down & !wanted != 0 || others != self.others {
            self.since = None;
            self.spoiled = down != 0;
            return self.held.then_some(Event::Spoiled);
        }
        if down != wanted {
            self.since = None;
            self.spoiled = down != 0;
            return Some(if self.held { Event::Released } else { Event::Tapped });
        }
        if !self.held && now - since >= SETTLE {
            self.held = true;
            return Some(Event::Held(since));
        }
        None
    }
}

#[cfg(target_os = "macos")]
mod keyboard {
    #[link(name = "ApplicationServices", kind = "framework")]
    unsafe extern "C" {
        fn CGEventSourceFlagsState(state: i32) -> u64;
        fn CGEventSourceCounterForEventType(state: i32, kind: u32) -> u32;
    }
    /// The keyboard itself, without what apps make up.
    const HARDWARE: i32 = 1;
    const KEY_DOWN: u32 = 10;

    pub fn modifiers() -> u8 {
        // SAFETY: takes a constant, only reads
        let flags = unsafe { CGEventSourceFlagsState(HARDWARE) };
        // control, shift, option, command
        [18, 17, 19, 20].iter().enumerate().fold(0, |all, (i, bit)| all | ((flags >> bit & 1) as u8) << i)
    }

    /// Changes whenever a key other than a modifier goes down.
    pub fn others() -> u32 {
        // SAFETY: as above
        unsafe { CGEventSourceCounterForEventType(HARDWARE, KEY_DOWN) }
    }
}

#[cfg(windows)]
mod keyboard {
    #[link(name = "user32")]
    unsafe extern "system" {
        fn GetAsyncKeyState(key: i32) -> i16;
    }

    fn down(key: i32) -> bool {
        // SAFETY: takes a number, only reads
        unsafe { GetAsyncKeyState(key) < 0 }
    }

    pub fn modifiers() -> u8 {
        down(0x11) as u8 | (down(0x10) as u8) << 1 | (down(0x12) as u8) << 2 | ((down(0x5B) || down(0x5C)) as u8) << 3
    }

    /// Changes when a key other than a modifier goes down.
    pub fn others() -> u32 {
        (0x08..=0xFE).any(|k| !matches!(k, 0x10..=0x12 | 0x5B | 0x5C | 0xA0..=0xA5) && down(k)) as u32
    }
}

#[cfg(not(any(target_os = "macos", windows)))]
mod keyboard {
    pub fn modifiers() -> u8 {
        0
    }
    pub fn others() -> u32 {
        0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const CTRL: u8 = 1;
    const SHIFT: u8 = 2;
    const ALT: u8 = 4;

    /// Looks every 50 ms at (modifiers, other keys pressed so far), waiting for Ctrl+Shift.
    fn events(looks: &[(u8, u32)]) -> Vec<&'static str> {
        let (mut chord, start) = (Chord::default(), Instant::now());
        let name = |e| match e {
            Event::Held(_) => "held",
            Event::Released => "released",
            Event::Tapped => "tapped",
            Event::Spoiled => "spoiled",
        };
        looks.iter().enumerate().filter_map(|(i, &(down, others))| chord.look(CTRL | SHIFT, down, others, start + Duration::from_millis(50) * i as u32)).map(name).collect()
    }

    #[test]
    fn only_modifiers_make_a_chord() {
        assert_eq!(parse("Ctrl+Shift"), Some(CTRL | SHIFT));
        assert_eq!(parse("Ctrl+Shift+Space"), None);
        assert_eq!(parse("Ctrl"), None);
        assert_eq!(parse("F5"), None);
    }

    #[test]
    fn holds_and_taps() {
        const BOTH: (u8, u32) = (CTRL | SHIFT, 0);
        assert_eq!(events(&[(CTRL, 0), BOTH, BOTH, BOTH, BOTH, BOTH, BOTH, (SHIFT, 0), BOTH, (0, 0)]), ["held", "released"]);
        assert_eq!(events(&[(CTRL, 0), BOTH, BOTH, (0, 0), BOTH, (CTRL, 0)]), ["tapped", "tapped"]);
    }

    #[test]
    fn other_shortcuts_are_left_alone() {
        const BOTH: (u8, u32) = (CTRL | SHIFT, 0);
        // Ctrl+Shift+T, quick and slow
        assert_eq!(events(&[BOTH, BOTH, (CTRL | SHIFT, 1), (CTRL | SHIFT, 1), (CTRL, 1), (0, 1)]), [""; 0]);
        assert_eq!(events(&[BOTH, BOTH, BOTH, BOTH, BOTH, (CTRL | SHIFT, 1), (0, 1)]), ["held", "spoiled"]);
        // Ctrl+Shift+Alt, and letting go of Alt first
        assert_eq!(events(&[BOTH, (CTRL | SHIFT | ALT, 0), BOTH, BOTH, BOTH, BOTH, BOTH, (0, 0)]), [""; 0]);
        assert_eq!(events(&[(CTRL | ALT, 0), (CTRL | SHIFT | ALT, 0), BOTH, BOTH, BOTH, BOTH, BOTH, (0, 0)]), [""; 0]);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn the_keyboard_can_be_read() {
        // a computer nobody has typed on, as on GitHub, says 0
        assert!(keyboard::others() > 0 || std::env::var_os("CI").is_some());
        assert!(keyboard::modifiers() < 16);
    }
}
