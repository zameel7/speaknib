#!/bin/sh
# Builds the speech engine for the web page in the iPhone's keyboard (targets/keyboard/Hearing.swift).
# Needs: rustup target add wasm32-unknown-unknown
set -e
cd "$(dirname "$0")/../engine"
# no relaxed SIMD: Safari doesn't have it
RUSTFLAGS="-C target-feature=+simd128 -C strip=symbols" CARGO_PROFILE_RELEASE_PANIC=abort \
  cargo rustc --release --lib --crate-type cdylib --target wasm32-unknown-unknown
cp "${CARGO_TARGET_DIR:-target}/wasm32-unknown-unknown/release/speaknib.wasm" ../targets/keyboard/assets/engine.wasm
ls -l ../targets/keyboard/assets/engine.wasm
