import { requireNativeModule, type NativeModule } from "expo";

export type Spoken = { model: string; lang: string };
/** What to write. `heard` is what the engine writes instead, or for a snippet, what the person says. */
export type Entry = { write: string; heard: string; snippet: boolean };
export type Style = "formal" | "casual" | "low";
export type Kind = "chat" | "work" | "mail" | "other";
/** What the app remembers, in files of the Rust engine (src-tauri/words). A file that isn't there yet is null. */
export type Memory = {
  words: Entry[] | null;
  names: string[] | null;
  settings: ({ keep: boolean } & Record<Kind, Style>) | null;
  /** Newest first. */
  said: { at: number; text: string }[] | null;
  /** Days are counted from 1970, where the person is. */
  stats: { words: number; seconds: number; streak: number; day: number; days: Record<string, number> } | null;
};
export type State = { /** Listens for whichever of several languages is spoken. */ auto: boolean; /** Android only: how large the voice button is, how solid, and whether it is hidden for now. */ size?: number; opacity?: number; resting?: boolean; /** Every language the person speaks, downloaded or not. */ languages: Spoken[]; button: boolean; model: string | null; lang: string | null; downloaded: string[]; welcomed: boolean; /** iOS only. */ microphone?: boolean; /** iOS only: when the listening session ends by itself, in ms since 1970. */ session?: number | null };

declare class Speaknib extends NativeModule<{ onProgress(e: { file: string; done: number }): void; onLevel(e: { level: number }): void; onSession(): void }> {
  state(): State;
  download(file: string, url: string, size: number, sha256: string): Promise<void>;
  /** The language to listen for. Adds it to the languages if it is new. */
  choose(model: string, lang: string): void;
  /** Listen for whichever of the languages is spoken. */
  detect(): void;
  read(name: keyof Memory): string;
  write(name: keyof Memory, json: string): void;
  /** Deletes the dictation of that time from the list. */
  forget(at: number): void;
  /** Reads the names once. Gives how many, or null when iOS was told no. Android needs the permission first. */
  readContacts(): Promise<number | null>;
  copy(text: string): void;
  /** Android only. */
  setButton(size: number, opacity: number): void;
  /** Android only: hides the button for 10 minutes, or brings it back. */
  rest(on: boolean): void;
  setLanguages(all: Spoken[]): void;
  setWelcomed(done: boolean): void;
  /** Reports how loud it is, in onLevel, until stopListening. Does nothing without the microphone permission. */
  listen(): void;
  stopListening(): void;
  /** iOS only. */
  requestMicrophone(): Promise<boolean>;
  /** iOS only: the app keeps the microphone, so that the keyboard can ask it to listen. */
  startSession(): Promise<void>;
  endSession(): Promise<void>;
  openButtonSettings(): void;
  openAppInfo(): void;
}

export default requireNativeModule<Speaknib>("Speaknib");
