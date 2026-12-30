import { useCallback, useEffect, useState } from "react";
import { AppState, PermissionsAndroid, Platform } from "react-native";
import Speaknib from "../modules/speaknib";
import catalog from "./generated/catalog.json";
import type { Choice } from "./Languages";

export const IOS = Platform.OS === "ios";
const microphone = PermissionsAndroid.PERMISSIONS?.RECORD_AUDIO;

/** What is set up, and the ways to set up the rest. */
export function useSetup() {
  const [state, setState] = useState(() => Speaknib.state());
  const [allowed, setAllowed] = useState(false);
  const [progress, setProgress] = useState<{ name: string; done: number; more: number } | null>(null);
  const [error, setError] = useState("");

  const refresh = useCallback(() => {
    const now = Speaknib.state();
    setState(now);
    if (IOS) setAllowed(now.microphone === true);
    else PermissionsAndroid.check(microphone).then(setAllowed);
  }, []);

  useEffect(() => {
    // what the phone allows is only known by asking it
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
    // permissions change in Android's settings, while this app is behind them
    const app = AppState.addEventListener("change", (s) => s === "active" && refresh());
    const download = Speaknib.addListener("onProgress", (e) => setProgress((now) => now && { ...now, done: e.done }));
    const session = IOS ? Speaknib.addListener("onSession", refresh) : null;
    return () => {
      session?.remove();
      app.remove();
      download.remove();
    };
  }, [refresh]);

  // Android starts the voice button a moment after the app when it was updated or its services were restarted
  const waiting = !IOS && !state.button;
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(() => AppState.currentState === "active" && refresh(), 2000);
    return () => clearInterval(id);
  }, [waiting, refresh]);

  /** One after another, so that the first is ready soonest. Gives what went wrong, if anything did. */
  const download = async (choices: Choice[]) => {
    let wrong = "";
    const have = Speaknib.state().downloaded;
    const files = [...new Set(choices.map((l) => l.model.file))].filter((f) => !have.includes(f));
    for (const [i, file] of files.entries()) {
      const mine = choices.filter((l) => l.model.file === file);
      const { model } = mine[0];
      setProgress({ name: mine.map((l) => l.name).join(", "), done: 0, more: files.length - i - 1 });
      try {
        const url = `https://huggingface.co/TelegramMessenger/TinyASR/resolve/${catalog.revision}/models/${file}.gz`;
        await Speaknib.download(file, url, model.size, model.sha256);
      } catch (e) {
        wrong ||= e instanceof Error ? e.message : String(e);
      }
      refresh();
    }
    setProgress(null);
    return wrong;
  };

  /** Goes on with the old language until the new one is here. */
  const choose = async (choice: Choice) => {
    setError("");
    const wrong = await download([choice]);
    if (wrong) setError(wrong);
    else Speaknib.choose(choice.model.file, choice.lang);
    refresh();
  };

  const detect = () => {
    Speaknib.detect();
    refresh();
  };

  /** Makes these the person's languages, starting with the first. */
  const speak = async (choices: Choice[]) => {
    setError("");
    const { auto, languages } = Speaknib.state();
    Speaknib.setLanguages(choices.map((l) => ({ model: l.model.file, lang: l.lang })));
    Speaknib.choose(choices[0].model.file, choices[0].lang);
    // with a second language it starts detecting, until the person chooses one
    if (auto || languages.length < 2) Speaknib.detect();
    refresh();
    setError(await download(choices));
  };

  const allow = async () => {
    if (IOS) {
      // iOS asks once: after a no, only its settings can change it
      if (!(await Speaknib.requestMicrophone())) Speaknib.openAppInfo();
      return refresh();
    }
    const answer = await PermissionsAndroid.request(microphone);
    if (answer === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) Speaknib.openAppInfo();
    refresh();
  };

  /** iOS only. */
  const session = async (on: boolean) => {
    setError("");
    try {
      await (on ? Speaknib.startSession() : Speaknib.endSession());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    refresh();
  };

  const setWelcomed = (done: boolean) => {
    Speaknib.setWelcomed(done);
    refresh();
  };

  const language = state.lang !== null && state.model !== null && state.downloaded.includes(state.model);
  return { ...state, language, allowed, progress, error, refresh, detect, choose, speak, allow, setWelcomed, listening: typeof state.session === "number", setListening: session };
}

export type Setup = ReturnType<typeof useSetup>;
