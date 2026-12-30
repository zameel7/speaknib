import { invoke } from "@tauri-apps/api/core";
import names from "../src-tauri/names.json";

export type Word = { text: string; start: number; end: number; join: boolean; speaker?: number };
export type Source = "mic" | "system";
export type Model = { file: string; name: string; langs: string[]; size: number; ready: boolean };
export type Language = { model: string; lang: string };
export type Status = {
  settings: Language & { shortcut: string; language_shortcut: string; languages: Language[]; auto: boolean; onboarded: boolean; dock: boolean };
  /** "macos", "windows" or "linux" */
  platform: string;
  can_type: boolean;
  shortcut_ok: boolean;
  language_shortcut_ok: boolean;
  /** Speakers can be told apart. */
  voices: boolean;
  voices_size: number;
  models: Model[];
  /** A newer version of the app. */
  newer: string | null;
};
export type Transcript = { id: string; title: string; created: number; lang: string; words: Word[]; system: Word[]; speakers: string[] };
export type Summary = { id: string; title: string; created: number; preview: string };
export type RecordMsg =
  | { type: "started"; sources: Source[] }
  | { type: "commit" | "partial"; source: Source; words: Word[] }
  | { type: "level"; source: Source; value: number }
  | { type: "error"; source: Source; message: string }
  | { type: "done"; id: string | null };

/** What to write. `heard` is what the engine writes instead, or for a snippet, what the person says. */
export type Entry = { write: string; heard: string; snippet: boolean };
export type Style = "formal" | "casual" | "low";

/** The download that tells speakers apart. */
export const VOICES = "voices.onnx";

export const api = {
  status: () => invoke<Status>("status"),
  setLanguage: (model: string, lang: string) => invoke("set_language", { model, lang }),
  detectLanguage: () => invoke("detect_language"),
  forgetLanguage: (model: string, lang: string) => invoke("forget_language", { model, lang }),
  setShortcut: (language: boolean, shortcut: string) => invoke("set_shortcut", { language, shortcut }),
  renameSpeaker: (id: string, speaker: number, name: string) => invoke("rename_speaker", { id, speaker, name }),
  finishOnboarding: () => invoke("finish_onboarding"),
  startMicCheck: () => invoke("start_mic_check"),
  stopMicCheck: () => invoke("stop_mic_check"),
  openPrivacy: (pane: "microphone" | "accessibility") => invoke("open_privacy_settings", { pane }),
  setDock: (on: boolean) => invoke("set_dock", { on }),
  openUpdate: () => invoke("open_update"),
  askTyping: () => invoke("ask_typing_permission"),
  download: (file: string) => invoke("download_model", { file }),
  removeModel: (file: string) => invoke("remove_model", { file }),
  startRecording: (sources: Source[]) => invoke("start_recording", { sources }),
  stopRecording: () => invoke("stop_recording"),
  transcribeFile: (path: string) => invoke<string | null>("transcribe_file", { path }),
  cancelFile: () => invoke("cancel_file"),
  list: () => invoke<Summary[]>("list_transcripts"),
  get: (id: string) => invoke<Transcript>("get_transcript", { id }),
  remove: (id: string) => invoke("delete_transcript", { id }),
  copy: (text: string) => invoke("copy_text", { text }),
  /** Null until something is saved. Computers don't say which kind of app the words go to, so there is one style. */
  words: () => invoke<string>("read_memory", { name: "words" }).then((s) => (JSON.parse(s) ?? []) as Entry[]),
  setWords: (all: Entry[]) => invoke("write_memory", { name: "words", json: JSON.stringify(all) }),
  style: () => invoke<string>("read_memory", { name: "settings" }).then((s) => ((JSON.parse(s) as { other?: Style } | null)?.other ?? "formal")),
  setStyle: (other: Style) => invoke("write_memory", { name: "settings", json: JSON.stringify({ other }) }),
  export: (name: string, text: string) => invoke<boolean>("export", { name, text }),
};

/** "en" -> "English". */
export const langName = (code: string): string => (names as Record<string, string>)[code] ?? code;
