//! The engine inside the web page that the iPhone's keyboard keeps (targets/keyboard/Hearing.swift). An iPhone gives
//! keyboards too little memory for a model, and web pages more. JavaScript writes into memory from `alloc`; texts come
//! back as a pointer to four bytes of length and then UTF-8, freed with `dealloc(p, 4 + length)`.

use std::alloc::{Layout, alloc, dealloc};
use std::slice;
use std::sync::Arc;

use speaknib_words::memory::Memory;

use crate::{Dictation, Engine};

fn layout(n: usize) -> Layout {
    Layout::from_size_align(n.max(1), 16).unwrap()
}

unsafe fn get<'a>(p: *const u8, n: usize) -> &'a str {
    std::str::from_utf8(unsafe { slice::from_raw_parts(p, n) }).unwrap_or_default()
}

fn give(s: &str) -> *mut u8 {
    unsafe {
        let p = alloc(layout(4 + s.len()));
        p.cast::<u32>().write(s.len() as u32);
        p.add(4).copy_from_nonoverlapping(s.as_ptr(), s.len());
        p
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn web_alloc(n: usize) -> *mut u8 {
    unsafe { alloc(layout(n)) }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn web_dealloc(p: *mut u8, n: usize) {
    unsafe { dealloc(p, layout(n)) }
}

/// `files`: what the app remembers, as {"words", "names", "settings"}.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn web_open(files: *const u8, n: usize) -> *mut Arc<Engine> {
    let files = serde_json::from_str(unsafe { get(files, n) }).unwrap_or_default();
    Box::into_raw(Box::new(Arc::new(Engine::with(Memory::held(files)))))
}

/// False: the model is damaged.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn web_model(engine: *const Arc<Engine>, name: *const u8, n: usize, model: *const u8, size: usize) -> bool {
    unsafe { (*engine).put(get(name, n), slice::from_raw_parts(model, size)).is_ok() }
}

/// Null: no model for the first language.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn web_start(engine: *const Arc<Engine>, among: *const u8, n: usize) -> *mut Dictation {
    Dictation::start(unsafe { &*engine }, unsafe { get(among, n) }).map_or(std::ptr::null_mut(), |d| Box::into_raw(Box::new(d)))
}

/// Takes 16 kHz audio and returns the text so far.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn web_push(dictation: *mut Dictation, pcm: *const f32, n: usize) -> *mut u8 {
    let d = unsafe { &mut *dictation };
    d.push(unsafe { slice::from_raw_parts(pcm, n) });
    give(&d.text())
}

/// Gives {"text", "lang"} and frees the dictation.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn web_finish(dictation: *mut Dictation) -> *mut u8 {
    give(&unsafe { Box::from_raw(dictation) }.end("{}"))
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn web_drop(dictation: *mut Dictation) {
    drop(unsafe { Box::from_raw(dictation) });
}
