//! What Swift calls (declared in speaknib.h). Handles are pointers from `Box::into_raw`; Swift frees each once and uses a
//! dictation from one thread at a time. An engine may be used from any thread. Returned strings are freed with
//! `speaknib_free_text`.

use std::ffi::{CStr, CString, c_char};
use std::ptr::null_mut;
use std::slice;
use std::sync::Arc;

use crate::{Dictation, Engine};

unsafe fn get(s: *const c_char) -> String {
    unsafe { CStr::from_ptr(s) }.to_string_lossy().into_owned()
}

fn give(s: &str) -> *mut c_char {
    CString::new(s.replace('\0', "")).unwrap_or_default().into_raw()
}

/// Never null, and never freed: the app has one.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn speaknib_open(dir: *const c_char) -> *mut Arc<Engine> {
    Box::into_raw(Box::new(Arc::new(Engine::new(unsafe { get(dir) }))))
}

/// Opens a model, so that the next dictation starts at once. False: the file is missing or damaged.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn speaknib_warm(engine: *const Arc<Engine>, path: *const c_char) -> bool {
    unsafe { (*engine).model(&get(path)).is_ok() }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn speaknib_read(engine: *const Arc<Engine>, name: *const c_char) -> *mut c_char {
    give(&unsafe { (*engine).memory().read(&get(name)) })
}

/// False: it could not be saved.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn speaknib_write(engine: *const Arc<Engine>, name: *const c_char, json: *const c_char) -> bool {
    unsafe { (*engine).memory().write(&get(name), &get(json)).is_ok() }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn speaknib_forget(engine: *const Arc<Engine>, at: u64) -> bool {
    unsafe { (*engine).memory().forget(at).is_ok() }
}

/// Counts a dictation that the keyboard made, and keeps it if the person wants that.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn speaknib_note(engine: *const Arc<Engine>, said: *const c_char) -> bool {
    unsafe { (*engine).note(&get(said)) }
}

/// Null: a model is missing or damaged, or does not know its language.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn speaknib_start(engine: *const Arc<Engine>, among: *const c_char) -> *mut Dictation {
    Dictation::start(unsafe { &*engine }, &unsafe { get(among) }).map_or(null_mut(), |d| Box::into_raw(Box::new(d)))
}

/// Takes 16 kHz audio and returns the text so far.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn speaknib_push(dictation: *mut Dictation, pcm: *const f32, n: usize) -> *mut c_char {
    let d = unsafe { &mut *dictation };
    d.push(unsafe { slice::from_raw_parts(pcm, n) });
    give(&d.text())
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn speaknib_finish(dictation: *mut Dictation, end: *const c_char) -> *mut c_char {
    give(&unsafe { (*dictation).end(&get(end)) })
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn speaknib_free(dictation: *mut Dictation) {
    drop(unsafe { Box::from_raw(dictation) });
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn speaknib_free_text(text: *mut c_char) {
    drop(unsafe { CString::from_raw(text) });
}
