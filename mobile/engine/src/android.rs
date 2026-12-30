//! What Engine.kt calls. Handles are pointers from `Box::into_raw`; Engine.kt frees each once and uses a dictation from
//! one thread at a time. An engine may be used from any thread.

use std::sync::Arc;

use jni::JNIEnv;
use jni::objects::{JClass, JFloatArray, JString};
use jni::sys::{jint, jlong, jstring};

use crate::{Dictation, Engine};

fn or_throw<T>(env: &mut JNIEnv, r: Result<T, String>, other: T) -> T {
    r.unwrap_or_else(|e| {
        // fails only when another exception is already on its way
        let _ = env.throw_new("java/lang/IllegalStateException", e);
        other
    })
}

fn get(env: &mut JNIEnv, s: &JString) -> Result<String, String> {
    env.get_string(s).map(String::from).map_err(|e| e.to_string())
}

fn give(env: &mut JNIEnv, r: Result<String, String>) -> jstring {
    let r = r.and_then(|t| env.new_string(t).map(|s| s.into_raw()).map_err(|e| e.to_string()));
    or_throw(env, r, std::ptr::null_mut())
}

fn engine(handle: jlong) -> &'static Arc<Engine> {
    unsafe { &*(handle as *const Arc<Engine>) }
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_dev_zameel_speaknib_voice_Engine_open(mut env: JNIEnv, _: JClass, dir: JString) -> jlong {
    let r = get(&mut env, &dir).map(|d| Box::into_raw(Box::new(Arc::new(Engine::new(d)))) as jlong);
    or_throw(&mut env, r, 0)
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_dev_zameel_speaknib_voice_Engine_rest(_: JNIEnv, _: JClass, handle: jlong) {
    engine(handle).rest();
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_dev_zameel_speaknib_voice_Engine_read(mut env: JNIEnv, _: JClass, handle: jlong, name: JString) -> jstring {
    let r = get(&mut env, &name).map(|n| engine(handle).memory().read(&n));
    give(&mut env, r)
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_dev_zameel_speaknib_voice_Engine_write(mut env: JNIEnv, _: JClass, handle: jlong, name: JString, json: JString) {
    let r = get(&mut env, &name).and_then(|n| get(&mut env, &json).and_then(|j| engine(handle).memory().write(&n, &j)));
    or_throw(&mut env, r, ());
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_dev_zameel_speaknib_voice_Engine_forget(mut env: JNIEnv, _: JClass, handle: jlong, at: jlong) {
    let r = engine(handle).memory().forget(at.max(0) as u64);
    or_throw(&mut env, r, ());
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_dev_zameel_speaknib_voice_Engine_start(mut env: JNIEnv, _: JClass, handle: jlong, among: JString) -> jlong {
    let r = get(&mut env, &among).and_then(|j| Dictation::start(engine(handle), &j));
    or_throw(&mut env, r.map(|d| Box::into_raw(Box::new(d)) as jlong), 0)
}

/// Takes the first `n` samples and returns the text so far.
#[unsafe(no_mangle)]
pub extern "system" fn Java_dev_zameel_speaknib_voice_Engine_push(mut env: JNIEnv, _: JClass, dictation: jlong, pcm: JFloatArray, n: jint) -> jstring {
    let d = unsafe { &mut *(dictation as *mut Dictation) };
    let mut buf = vec![0f32; n.max(0) as usize];
    let r = env.get_float_array_region(&pcm, 0, &mut buf).map_err(|e| e.to_string());
    let r = r.map(|()| {
        d.push(&buf);
        d.text()
    });
    give(&mut env, r)
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_dev_zameel_speaknib_voice_Engine_finish(mut env: JNIEnv, _: JClass, dictation: jlong, end: JString) -> jstring {
    let d = unsafe { &mut *(dictation as *mut Dictation) };
    let r = get(&mut env, &end).map(|e| d.end(&e));
    give(&mut env, r)
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_dev_zameel_speaknib_voice_Engine_free(_: JNIEnv, _: JClass, dictation: jlong) {
    drop(unsafe { Box::from_raw(dictation as *mut Dictation) });
}
