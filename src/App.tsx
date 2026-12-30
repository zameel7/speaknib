import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open } from "@tauri-apps/plugin-dialog";
import { useCallback, useEffect, useRef, useState } from "react";
import { VOICES, api, langName, type Language, type RecordMsg, type Source, type Status, type Summary, type Transcript, type Word } from "./api";
import icon from "./icon.svg";
import { Icon, Keys, mb } from "./parts";
import { clock, toSrt, toText, toVtt, transcriptLines } from "./transcript";
import { Welcome } from "./Welcome";
import { Words } from "./Words";

type Page = "dictate" | "words" | "record" | "file" | "history" | "languages";
const PAGES: [Page, string][] = [
  ["dictate", "Dictate"],
  ["words", "Your words"],
  ["record", "Record"],
  ["file", "Transcribe file"],
  ["history", "History"],
  ["languages", "Languages"],
];
const MEDIA = ["mp3", "m4a", "wav", "flac", "ogg", "opus", "aac", "aiff", "caf", "mp4", "mov", "mkv", "webm"];

export function App() {
  const [page, setPage] = useState<Page>("dictate");
  const [status, setStatus] = useState<Status>();
  const [error, setError] = useState("");
  const [welcome, setWelcome] = useState(false);
  const [viewing, setViewing] = useState<string>();
  const [downloads, setDownloads] = useState<Record<string, number>>({});
  const record = useRecording(setError);
  const file = useFileJob(setError);

  const refresh = useCallback(() => api.status().then(setStatus, (e) => setError(String(e))), []);
  useEffect(() => {
    refresh();
    // permissions are granted in System Settings: look again when the user comes back
    window.addEventListener("focus", refresh);
    const off = listen<{ file: string; done: number; total: number }>("download", ({ payload: d }) =>
      setDownloads((all) => ({ ...all, [d.file]: d.done / d.total })),
    );
    // the menu bar and the shortcut change settings too
    const changed = listen("settings", refresh);
    // from the menu bar
    const go = listen<{ page: Page; transcript: string | null; error: string | null }>("go", ({ payload: to }) => {
      setPage(to.page);
      if (to.page === "history") setViewing(to.transcript ?? undefined);
      setError(to.error ?? "");
    });
    return () => {
      window.removeEventListener("focus", refresh);
      off.then((f) => f());
      changed.then((f) => f());
      go.then((f) => f());
    };
  }, [refresh]);

  const run = (p: Promise<unknown>) => {
    setError("");
    return p.then(refresh, (e) => setError(String(e)));
  };
  const download = (f: string) => {
    setDownloads((all) => ({ ...all, [f]: 0 }));
    return run(api.download(f)).finally(() => setDownloads(({ [f]: _, ...rest }) => rest));
  };
  /** One after another, so that the first is ready soonest. */
  const downloadAll = async (files: string[]) => {
    setError("");
    setDownloads((all) => ({ ...all, ...Object.fromEntries(files.map((f) => [f, 0])) }));
    const failed: unknown[] = [];
    for (const f of files) {
      await api.download(f).catch((e) => failed.push(e));
      setDownloads(({ [f]: _, ...rest }) => rest);
      await refresh();
    }
    if (failed.length) setError(String(failed[0]));
  };
  const show = (id: string) => {
    setViewing(id);
    setPage("history");
  };

  const startFile = file.start;
  const ready = status?.models.find((m) => m.file === status.settings.model)?.ready ?? false;
  useEffect(() => {
    const off = getCurrentWebview().onDragDropEvent(({ payload: p }) => {
      if (p.type === "drop" && p.paths[0]) {
        setPage("file");
        startFile(p.paths[0]);
      }
    });
    return () => void off.then((f) => f());
  }, [startFile]);

  if (!status) return <p className="loading">{error || "Starting"}</p>;
  const { settings } = status;
  const model = status.models.find((m) => m.file === settings.model)!;

  if (welcome || !settings.onboarded)
    return (
      <Welcome
        status={status}
        error={error}
        downloads={downloads}
        refresh={refresh}
        speak={(all, not) => run(speak(all, not))}
        download={downloadAll}
        done={() => run(api.finishOnboarding()).then(() => setWelcome(false))}
      />
    );

  return (
    <div className="app">
      <nav data-tauri-drag-region>
        <div className="brand" role="img" aria-label="Speaknib"><img src={icon} alt="" /><i /></div>
        {PAGES.map(([id, name]) => (
          <button key={id} aria-current={page === id ? "page" : undefined} onClick={() => setPage(id)}>
            <Icon name={id} />
            {name}
            {id === "record" && record.on && <span className="dot" role="img" aria-label="recording" />}
          </button>
        ))}
        {status.newer && <button className="update" onClick={() => api.openUpdate()}>Update to {status.newer}</button>}
        <Switcher status={status} run={run} more={() => setPage("languages")} />
      </nav>
      <main>
        {error && (
          <div className="error" role="alert">
            <span>{error}</span>
            <button onClick={() => setError("")}>Dismiss</button>
          </div>
        )}
        {!ready && page !== "languages" && page !== "history" && page !== "words" && (
          <div className="setup">
            <p>{langName(settings.lang)} needs a one-time download of {mb(model.size)}. After that everything runs offline.</p>
            <DownloadButton progress={downloads[model.file]} onClick={() => download(model.file)} />
          </div>
        )}
        {page === "dictate" && <Dictate status={status} run={run} setup={() => setWelcome(true)} />}
        {page === "words" && <Words onError={setError} />}
        {page === "record" && <Record rec={record} ready={ready} show={show} status={status} progress={downloads[VOICES]} getVoices={() => download(VOICES)} />}
        {page === "file" && <FilePage job={file} ready={ready} show={show} />}
        {page === "history" && <History id={viewing} open={setViewing} onError={setError} />}
        {page === "languages" && (
          <Languages status={status} downloads={downloads} download={download} remove={(f) => run(api.removeModel(f))} use={(m, l) => run(api.setLanguage(m, l))} forget={(l) => run(api.forgetLanguage(l.model, l.lang))} />
        )}
      </main>
    </div>
  );
}

/** Makes these the user's languages, starting with the first. */
async function speak(all: Language[], not: Language[]) {
  for (const l of [...all, all[0]]) await api.setLanguage(l.model, l.lang);
  for (const l of not) await api.forgetLanguage(l.model, l.lang);
}

/** One click to change language: the ones the user has chosen, and detecting. */
function Switcher({ status, run, more }: { status: Status; run: (p: Promise<unknown>) => void; more: () => void }) {
  const { settings } = status;
  const now = (l: Language) => !settings.auto && l.model === settings.model && l.lang === settings.lang;
  const mine = settings.languages.filter((l) => status.models.some((m) => m.file === l.model && m.ready));
  return (
    <div className="language" role="group" aria-label="Language">
      <span>I'm speaking</span>
      {mine.map((l) => (
        <button key={l.model + l.lang} aria-pressed={now(l)} onClick={() => run(api.setLanguage(l.model, l.lang))}>{langName(l.lang)}</button>
      ))}
      {mine.length > 1 && <button aria-pressed={settings.auto} onClick={() => run(api.detectLanguage())}>Detect for me</button>}
      <button className="link" onClick={more}>Add a language</button>
    </div>
  );
}

function DownloadButton({ progress, onClick }: { progress?: number; onClick: () => void }) {
  if (progress === undefined) return <button onClick={onClick}>Download</button>;
  return <progress value={progress} aria-label="Download progress" />;
}

function Shortcut({ shortcut, language, run }: { shortcut: string; language: boolean; run: (p: Promise<unknown>) => void }) {
  const [recording, setRecording] = useState(false);

  useEffect(() => {
    if (!recording) return;
    // modifiers alone count too, once one of them is let go
    let chord: string[] = [];
    const down = (e: KeyboardEvent) => {
      e.preventDefault();
      if (e.key === "Escape") return setRecording(false);
      const mods = [e.ctrlKey && "Ctrl", e.shiftKey && "Shift", e.altKey && "Alt", e.metaKey && "Super"].filter((m) => m !== false);
      if (["Control", "Shift", "Alt", "Meta"].includes(e.key)) return void (chord = mods);
      chord = [];
      // a bare key would be taken from every app; function keys are free
      if (!mods.length && !/^F\d+$/.test(e.code)) return;
      setRecording(false);
      run(api.setShortcut(language, [...mods, e.code].join("+")));
    };
    const up = () => {
      if (chord.length > 1) {
        setRecording(false);
        run(api.setShortcut(language, chord.join("+")));
      }
      chord = [];
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [recording, language, run]);

  return (
    <div className="shortcut">
      {recording ? <p className="keys">Press the new shortcut, or Esc to keep this one</p> : <Keys shortcut={shortcut} />}
      <button onClick={() => setRecording(!recording)}>{recording ? "Cancel" : "Change"}</button>
    </div>
  );
}

function Dictate({ status, run, setup }: { status: Status; run: (p: Promise<unknown>) => void; setup: () => void }) {
  const { shortcut, language_shortcut } = status.settings;
  const several = status.settings.languages.length > 1;

  return (
    <section>
      <h1>Speak into any app</h1>
      <div className="hero panel">
        <Shortcut shortcut={shortcut} language={false} run={run} />
        <dl>
          <dt>Hold</dt>
          <dd>Talk, then let go. The text is typed where your cursor is.</dd>
          <dt>Tap</dt>
          <dd>Talk hands-free. Sentences are typed as you finish them. Tap again to stop, or press Esc to cancel.</dd>
        </dl>
        {!status.shortcut_ok && <p className="warn">Another app is using this shortcut. Choose a different one.</p>}
      </div>
      {several && (
        <div className="hero panel small">
          <p>Switch language from any app. Each press goes to your next one.</p>
          <Shortcut shortcut={language_shortcut} language run={run} />
          {!status.language_shortcut_ok && <p className="warn">Another app is using this shortcut. Choose a different one.</p>}
        </div>
      )}
      {!status.can_type && (
        <div className="setup">
          <p>macOS must allow Speaknib to type into other apps. Turn it on under Privacy &amp; Security, Accessibility. Until then, dictated text is copied to the clipboard.</p>
          <button onClick={() => api.askTyping()}>Allow typing</button>
        </div>
      )}
      <textarea rows={4} placeholder="Click here and try the shortcut" aria-label="Try dictation" />
      {status.platform === "macos" && (
        <div className="voices panel">
          <p><b>{status.settings.dock ? "In the Dock and the menu bar" : "Only in the menu bar"}</b>{status.settings.dock ? "Hide the Dock icon if the one in the menu bar is enough." : "Open this window from the Speaknib icon at the top of your screen."}</p>
          <button onClick={() => run(api.setDock(!status.settings.dock))}>{status.settings.dock ? "Hide from Dock" : "Show in Dock"}</button>
        </div>
      )}
      <button className="link" onClick={setup}>Go through setup again</button>
    </section>
  );
}

type Track = { words: Word[]; partial: Word[]; level: number };
const EMPTY: Track = { words: [], partial: [], level: 0 };

function useRecording(onError: (e: string) => void) {
  const [on, setOn] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [sources, setSources] = useState<Source[]>([]);
  const [tracks, setTracks] = useState<Record<Source, Track>>({ mic: EMPTY, system: EMPTY });
  const [saved, setSaved] = useState<string>();

  useEffect(() => {
    const off = listen<RecordMsg>("record", ({ payload: m }) => {
      if (m.type === "started") {
        setSources(m.sources);
        setTracks({ mic: EMPTY, system: EMPTY });
        setSaved(undefined);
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

  const start = (s: Source[]) => {
    onError("");
    api.startRecording(s).catch((e) => {
      setOn(false);
      onError(String(e));
    });
  };
  const stop = () => {
    setStopping(true);
    api.stopRecording();
  };
  return { on, stopping, sources, tracks, saved, start, stop };
}

const MODES: { name: string; about: string; sources: Source[] }[] = [
  { name: "Microphone", about: "You, or a room", sources: ["mic"] },
  { name: "Computer sound", about: "A video or a webinar", sources: ["system"] },
  { name: "Call", about: "You and the others, kept apart", sources: ["mic", "system"] },
];

type RecordProps = { rec: ReturnType<typeof useRecording>; ready: boolean; show: (id: string) => void; status: Status; progress?: number; getVoices: () => void };

function Record({ rec, ready, show, status, progress, getVoices }: RecordProps) {
  const [mode, setMode] = useState(0);
  const t: Transcript = {
    id: "", title: "", created: 0, lang: "", speakers: [],
    words: [...rec.tracks.mic.words, ...rec.tracks.mic.partial],
    system: [...rec.tracks.system.words, ...rec.tracks.system.partial],
  };
  const end = useRef<HTMLDivElement>(null);
  const count = t.words.length + t.system.length;
  useEffect(() => end.current?.scrollIntoView({ block: "end" }), [count]);
  // speakers are told apart at the end: the finished transcript has them
  const saved = rec.saved, was = useRef(saved);
  useEffect(() => {
    if (saved && saved !== was.current) show(saved);
    was.current = saved;
  }, [saved, show]);

  return (
    <section>
      <h1>Record and transcribe</h1>
      <fieldset disabled={rec.on} className="modes">
        <legend>What to listen to</legend>
        {MODES.map((m, i) => (
          <label key={m.name}>
            <input type="radio" name="mode" checked={mode === i} onChange={() => setMode(i)} />
            <span><b>{m.name}</b><small>{m.about}</small></span>
          </label>
        ))}
      </fieldset>
      {mode === 2 && !rec.on && <p className="hint">Use headphones, or the microphone hears the others too. Tell people you are recording.</p>}
      {!rec.on && (
        <div className="voices panel">
          <p><b>Who said what</b>{status.voices ? "When you stop, Speaknib tells the voices apart and labels each speaker. You can then name them." : "Label each speaker in calls, recordings and files. Works offline after one download."}</p>
          {status.voices ? <span className="hint">On</span> : progress === undefined ? <button onClick={getVoices}>Download, {mb(status.voices_size)}</button> : <progress value={progress} aria-label="Download progress" />}
        </div>
      )}
      <div className="row">
        {rec.on ? (
          <button className="stop" disabled={rec.stopping} onClick={rec.stop}>{!rec.stopping ? "Stop" : status.voices ? "Finding speakers" : "Finishing"}</button>
        ) : (
          <button className="primary big" disabled={!ready} onClick={() => rec.start(MODES[mode].sources)}>Record</button>
        )}
        {rec.on && rec.sources.map((s) => (
          <label key={s} className="level">
            {s === "mic" ? "Mic" : "Computer"}
            <meter max={1} value={Math.min(1, Math.sqrt(rec.tracks[s].level) * 1.4)} />
          </label>
        ))}
        {rec.saved && <button onClick={() => show(rec.saved!)}>Open saved transcript</button>}
      </div>
      <Lines t={t} />
      <div ref={end} />
    </section>
  );
}

function useFileJob(onError: (e: string) => void) {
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

function FilePage({ job, ready, show }: { job: ReturnType<typeof useFileJob>; ready: boolean; show: (id: string) => void }) {
  const choose = async () => {
    const path = await open({ filters: [{ name: "Audio and video", extensions: MEDIA }] });
    if (path) job.start(path);
  };
  return (
    <section>
      <h1>Transcribe a file</h1>
      {job.name ? (
        <div className="row">
          <span>{job.name}, {clock(job.position)} done</span>
          <button onClick={() => api.cancelFile()}>Cancel</button>
        </div>
      ) : (
        <div className="drop panel">
          <Icon name="file" />
          <p>Drop audio or video anywhere in this window</p>
          <button className="primary" disabled={!ready} onClick={choose}>Choose file</button>
        </div>
      )}
      {job.saved && <div className="row"><button onClick={() => show(job.saved!)}>Open saved transcript</button></div>}
      <Lines t={{ id: "", title: "", created: 0, lang: "", words: job.words, system: [], speakers: [] }} />
    </section>
  );
}

function Lines({ t }: { t: Transcript }) {
  return (
    <ol className="lines">
      {transcriptLines(t).map((l, i) => (
        <li key={i}>
          <time>{clock(l.start)}</time>
          <p dir="auto">{l.who && <b data-speaker={l.speaker === undefined ? undefined : l.speaker % 6}>{l.who}</b>}{l.text}</p>
        </li>
      ))}
    </ol>
  );
}

function History({ id, open, onError }: { id?: string; open: (id?: string) => void; onError: (e: string) => void }) {
  const [all, setAll] = useState<Summary[]>();
  const [t, setT] = useState<Transcript>();
  const [sure, setSure] = useState(false);
  const fail = useCallback((e: unknown) => onError(String(e)), [onError]);

  useEffect(() => {
    setT(undefined);
    setSure(false);
    if (id) api.get(id).then(setT, fail);
    else api.list().then(setAll, fail);
  }, [id, fail]);

  if (id) {
    if (!t) return <button onClick={() => open()}>All transcripts</button>;
    const name = t.title.replace(/\.[^.]+$/, "");
    const save = (ext: string, text: string) => api.export(`${name}.${ext}`, text).catch(fail);
    return (
      <section>
        <button className="link" onClick={() => open()}>All transcripts</button>
        <h1>{t.title}</h1>
        <p className="hint">{new Date(t.created).toLocaleString()}, {langName(t.lang)}</p>
        <div className="row">
          <button onClick={() => api.copy(toText(t)).catch(fail)}>Copy</button>
          <button onClick={() => save("txt", toText(t))}>Save text</button>
          <button onClick={() => save("srt", toSrt(t))}>Save SRT</button>
          <button onClick={() => save("vtt", toVtt(t))}>Save VTT</button>
          <button className={sure ? "stop" : ""} onClick={() => (sure ? api.remove(id).then(() => open(), fail) : setSure(true))}>
            {sure ? "Delete for good" : "Delete"}
          </button>
        </div>
        {t.speakers.length > 0 && (
          <fieldset className="names">
            <legend>Speakers. Type a name; give two the same name to join them.</legend>
            {t.speakers.map((s, i) => (
              <input
                key={i} data-speaker={i % 6} defaultValue={s} aria-label={`Name of speaker ${i + 1}`} maxLength={60}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                onBlur={(e) => {
                  const name = e.target.value.trim();
                  if (!name) e.target.value = s;
                  else if (name !== s) api.renameSpeaker(id, i, name).then(() => setT({ ...t, speakers: t.speakers.map((x, j) => (j === i ? name : x)) }), fail);
                }}
              />
            ))}
          </fieldset>
        )}
        <Lines t={t} />
      </section>
    );
  }
  return (
    <section>
      <h1>History</h1>
      {all?.length === 0 && <p className="hint">Recordings and files you transcribe are kept here, on this computer only.</p>}
      <ul className="list panel" hidden={!all?.length}>
        {all?.map((s) => (
          <li key={s.id}>
            <button onClick={() => open(s.id)}>
              <span><b>{s.title}</b><time>{new Date(s.created).toLocaleString()}</time></span>
              <small dir="auto">{s.preview}</small>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Languages(p: { status: Status; downloads: Record<string, number>; download: (f: string) => void; remove: (f: string) => void; use: (m: string, l: string) => void; forget: (l: Language) => void }) {
  const { settings, models } = p.status;
  const [find, setFind] = useState("");
  const q = find.toLowerCase();
  const shown = models.filter((m) => `${m.name} ${m.langs.map(langName).join(" ")}`.toLowerCase().includes(q));
  return (
    <section>
      <h1>Languages</h1>
      {settings.languages.length > 0 && (
        <div className="mine">
          <p className="hint">Your languages. The switcher, the menu bar and the shortcut go through these.</p>
          <ul>
            {settings.languages.map((l) => (
              <li key={l.model + l.lang}>
                {langName(l.lang)}
                {settings.languages.length > 1 && <button className="link" aria-label={`Take ${langName(l.lang)} off your languages`} onClick={() => p.forget(l)}>Remove</button>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <input type="search" placeholder="Find a language" aria-label="Find a language" value={find} onChange={(e) => setFind(e.target.value)} />
      <ul className="models panel">
        {shown.map((m) => (
          <li key={m.file}>
            <div>
              <b>{m.name}</b>
              {m.ready ? (
                <div className="row">
                  {m.langs.map((l) => (
                    <button key={l} aria-pressed={settings.languages.some((x) => x.model === m.file && x.lang === l)} onClick={() => p.use(m.file, l)}>{langName(l)}</button>
                  ))}
                </div>
              ) : (
                <small>{mb(m.size)}</small>
              )}
            </div>
            {m.ready ? <button className="link" onClick={() => p.remove(m.file)}>Remove</button> : <DownloadButton progress={p.downloads[m.file]} onClick={() => p.download(m.file)} />}
          </li>
        ))}
      </ul>
    </section>
  );
}
