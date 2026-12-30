import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type RecordMsg, type Source, type Word } from "./api";

type Track = { words: Word[]; partial: Word[]; level: number };
const EMPTY: Track = { words: [], partial: [], level: 0 };

export function useRecording(onError: (e: string) => void) {
  const [on, setOn] = useState(false);
  const [starting, setStarting] = useState("");
  const [stopping, setStopping] = useState(false);
  const [since, setSince] = useState(0);
  const [sources, setSources] = useState<Source[]>([]);
  const [tracks, setTracks] = useState<Record<Source, Track>>({ mic: EMPTY, system: EMPTY });
  const [saved, setSaved] = useState<string>();

  useEffect(() => {
    const off = listen<RecordMsg>("record", ({ payload: m }) => {
      if (m.type === "started") {
        setSources(m.sources);
        setTracks({ mic: EMPTY, system: EMPTY });
        setSaved(undefined);
        setSince(Date.now());
        setOn(true);
      } else if (m.type === "done") {
        setOn(false);
        setStopping(false);
        setSaved(m.id ?? undefined);
      } else if (m.type === "error") onError(m.message);
      else
        setTracks((all) => {
          const t = all[m.source];
          const next: Track =
            m.type === "level" ? { ...t, level: m.value }
            : m.type === "partial" ? { ...t, partial: m.words }
            : { ...t, words: [...t.words, ...m.words], partial: [] };
          return { ...all, [m.source]: next };
        });
    });
    return () => void off.then((f) => f());
  }, [onError]);

  const start = (name: string, s: Source[]) => {
    onError("");
    setStarting(name);
    api.startRecording(s).catch((e) => {
      setOn(false);
      onError(String(e));
    }).finally(() => setStarting(""));
  };
  const stop = () => {
    setStopping(true);
    api.stopRecording();
  };
  return { on, starting, stopping, since, sources, tracks, saved, start, stop };
}

export function useFileJob(onError: (e: string) => void) {
  const [name, setName] = useState<string>();
  const [words, setWords] = useState<Word[]>([]);
  const [position, setPosition] = useState(0);
  const [saved, setSaved] = useState<string>();
  const busy = useRef(false);

  useEffect(() => {
    const off = listen<{ words: Word[]; position: number }>("file", ({ payload: p }) => {
      setWords((w) => [...w, ...p.words]);
      setPosition(p.position);
    });
    return () => void off.then((f) => f());
  }, []);

  const start = useCallback(
    async (path: string) => {
      if (busy.current) return;
      busy.current = true;
      onError("");
      setWords([]);
      setPosition(0);
      setSaved(undefined);
      setName(path.split(/[\\/]/).pop());
      try {
        setSaved((await api.transcribeFile(path)) ?? undefined);
      } catch (e) {
        onError(String(e));
      }
      busy.current = false;
      setName(undefined);
    },
    [onError],
  );
  return { name, words, position, saved, start };
}
