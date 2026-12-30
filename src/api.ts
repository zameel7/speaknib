import { invoke } from "@tauri-apps/api/core";
import names from "../src-tauri/names.json";

export type Word = { text: string; start: number; end: number; join: boolean; speaker?: number };
export type Source = "mic" | "system";
export type Model = { file: string; name: string; langs: string[]; size: number; ready: boolean };
export type Language = { model: string; lang: string };
export type Look = "system" | "light" | "dark";
export type Status = {
  settings: Language & { shortcut: string; language_shortcut: string; languages: Language[]; auto: boolean; onboarded: boolean; dock: boolean; look: Look };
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
/** What to type. `heard` is what gets written instead, or for a snippet, what is said. As on the phones. */
export type Entry = { write: string; heard: string; snippet: boolean };
export type Summary = { id: string; title: string; created: number; preview: string };
export type RecordMsg =
  | { type: "started"; sources: Source[] }
  | { type: "commit" | "partial"; source: Source; words: Word[] }
  | { type: "level"; source: Source; value: number }
  | { type: "error"; source: Source; message: string }
  | { type: "done"; id: string | null };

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
  setLook: (look: Look) => invoke("set_look", { look }),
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
  words: () => invoke<Entry[]>("get_words"),
  setWords: (words: Entry[]) => invoke("set_words", { words }),
  style: () => invoke<Style>("get_style"),
  setStyle: (style: Style) => invoke("set_style", { style }),
  contactCount: () => invoke<number>("contact_count"),
  readContacts: () => invoke<number>("read_contacts"),
  importContacts: (path: string) => invoke<number>("import_contacts", { path }),
  forgetContacts: () => invoke("forget_contacts"),
  copy: (text: string) => invoke("copy_text", { text }),
  export: (name: string, text: string) => invoke<boolean>("export", { name, text }),
};

/** "en" -> "English". */
export const langName = (code: string): string => (names as Record<string, string>)[code] ?? code;
