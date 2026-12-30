import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import Speaknib, { type Memory } from "../modules/speaknib";

const EMPTY: { [K in keyof Memory]: NonNullable<Memory[K]> } = {
  words: [],
  names: [],
  settings: { keep: false, chat: "formal", work: "formal", mail: "formal", other: "formal" },
  said: [],
  stats: { words: 0, seconds: 0, streak: 0, day: 0, days: {} },
};

const read = <K extends keyof Memory>(name: K): (typeof EMPTY)[K] => {
  const it = JSON.parse(Speaknib.read(name)) as Memory[K];
  // settings written by an older version may lack some
  return (Array.isArray(it) || !it ? it ?? EMPTY[name] : { ...EMPTY[name], ...it }) as (typeof EMPTY)[K];
};

/** One of the files the app remembers things in, and the way to change it. */
export function useMemory<K extends keyof Memory>(name: K) {
  const [it, setIt] = useState(() => read(name));
  const refresh = useCallback(() => setIt(read(name)), [name]);
  useEffect(() => {
    // the voice button writes too, while other apps are open
    const on = AppState.addEventListener("change", (s) => s === "active" && refresh());
    return () => on.remove();
  }, [refresh]);
  const change = (to: (typeof EMPTY)[K]) => {
    Speaknib.write(name, JSON.stringify(to));
    setIt(to);
  };
  return [it, change, refresh] as const;
}
