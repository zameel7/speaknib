import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef, useState } from "react";
import { api, langName, type Language as Spoken, type Status } from "./api";
import icon from "./icon.svg";
import { Keys, mb } from "./parts";

type Step = "language" | "microphone" | "typing" | "try";
type Props = {
  status: Status;
  error: string;
  /** From 0 to 1, for each file being downloaded or waiting for it. */
  downloads: Record<string, number>;
  refresh: () => void;
  speak: (all: Spoken[], not: Spoken[]) => Promise<unknown>;
  download: (files: string[]) => void;
  done: () => void;
};

/** First run: choose languages, allow the microphone and typing, then dictate one sentence. */
export function Welcome(p: Props) {
  const steps: Step[] = p.status.platform === "macos" ? ["language", "microphone", "typing", "try"] : ["language", "microphone", "try"];
  const [at, setAt] = useState(0);
  const step = steps[at];
  const next = () => (at + 1 < steps.length ? setAt(at + 1) : p.done());
  const heading = useRef<HTMLDivElement>(null);
  useEffect(() => heading.current?.focus(), [at]);

  const { settings } = p.status;
  const [file, ...waiting] = Object.keys(p.downloads).filter((f) => p.status.models.some((m) => m.file === f));
  const model = p.status.models.find((m) => m.file === file);
  const names = settings.languages.filter((l) => l.model === file).map((l) => langName(l.lang)).join(", ");
  return (
    <div className="welcome">
      <aside data-tauri-drag-region>
        <svg viewBox="235 232 557 557" aria-hidden="true"><path d="M247 777L557.4 742.5A250 250 0 1 0 281.5 466.6Z" /><path d="M226 798L530 494" stroke="#ffb627" strokeWidth="30" /><circle cx="530" cy="494" r="66" fill="#ffb627" /></svg>
      </aside>
      <div className="card" ref={heading} tabIndex={-1} aria-label={`Step ${at + 1} of ${steps.length}`}>
        <div className="steps" aria-hidden="true">{steps.map((s, i) => <i key={s} className={i <= at ? "past" : ""} />)}</div>
        {p.error && <p className="warn" role="alert">{p.error}</p>}
        {step === "language" && <Language {...p} next={next} />}
        {step === "microphone" && <Microphone mac={p.status.platform === "macos"} next={next} />}
        {step === "typing" && <Typing allowed={p.status.can_type} refresh={p.refresh} next={next} />}
        {step === "try" && <Try {...p} />}
        <div className="foot">
          {at > 0 ? <button className="link" onClick={() => setAt(at - 1)}>Back</button> : <button className="link" onClick={p.done}>Skip setup</button>}
          {step !== "language" && model && (
            <label className="bar">{names || model.name}, {Math.round(p.downloads[file] * 100)}% of {mb(model.size)}{waiting.length > 0 && `, then ${waiting.length} more`}<progress value={p.downloads[file]} /></label>
          )}
        </div>
      </div>
    </div>
  );
}

function Language({ status, speak, download, downloads, next }: Props & { next: () => void }) {
  const { settings, models } = status;
  const [find, setFind] = useState("");
  const same = (a: Spoken, b: Spoken) => a.model === b.model && a.lang === b.lang;
  const now = { model: settings.model, lang: settings.lang };
  const [chosen, setChosen] = useState<Spoken[]>(() => [now, ...settings.languages.filter((l) => !same(l, now))]);
  const toggle = (it: Spoken) => setChosen((all) => (all.some((l) => same(l, it)) ? all.filter((l) => !same(l, it)) : [...all, it]));
  const missing = models.filter((m) => !m.ready && downloads[m.file] === undefined && chosen.some((l) => l.model === m.file));
  const count = (all: Spoken[]) => (all.length === 1 ? langName(all[0].lang) : `${all.length} languages`);
  // likely ones first: the current choice, then the languages this computer is set to. The order stays put while choosing.
  const [first] = useState(() => [settings.lang, ...navigator.languages.map((l) => l.split("-")[0])]);
  const rank = (l: string) => (first.indexOf(l) + first.length + 1) % (first.length + 1);
  const all = models
    .flatMap((m) => m.langs.map((l) => ({ m, l, name: langName(l) })))
    .sort((a, b) => rank(a.l) - rank(b.l) || a.name.localeCompare(b.name));
  const shown = all.filter((x) => `${x.name} ${x.m.name}`.toLowerCase().includes(find.toLowerCase()));
  return (
    <>
      <h1>Talk, and Speaknib types</h1>
      <p>Choose every language you speak. After the download it works offline, and your voice stays on this computer.</p>
      <input type="search" placeholder="Find a language" aria-label="Find a language" value={find} onChange={(e) => setFind(e.target.value)} />
      <div className="choices">
        {shown.map(({ m, l, name }) => (
          <button key={m.file + l} aria-pressed={chosen.some((c) => same(c, { model: m.file, lang: l }))} onClick={() => toggle({ model: m.file, lang: l })}>{name}</button>
        ))}
        {!shown.length && <p className="hint">No language matches that.</p>}
      </div>
      {chosen.length > 1 && <p className="hint" aria-live="polite">You speak {chosen.map((l) => langName(l.lang)).join(", ")}.</p>}
      <button
        className="primary big"
        disabled={!chosen.length}
        onClick={async () => {
          await speak(chosen, settings.languages.filter((l) => !chosen.some((c) => same(c, l))));
          // in the order they were chosen
          const files = [...new Set(chosen.map((l) => l.model))].filter((f) => missing.some((m) => m.file === f));
          if (files.length) download(files);
          next();
        }}
      >
        {!chosen.length ? "Choose a language" : missing.length ? `Download ${count(chosen.filter((l) => missing.some((m) => m.file === l.model)))}, ${mb(missing.reduce((sum, m) => sum + m.size, 0))}` : `Continue with ${count(chosen)}`}
      </button>
    </>
  );
}

function Microphone({ mac, next }: { mac: boolean; next: () => void }) {
  const [on, setOn] = useState(false);
  const [heard, setHeard] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const [error, setError] = useState("");
  const [bars, setBars] = useState<number[]>(Array(32).fill(0));

  useEffect(() => {
    if (!on) return;
    setError("");
    const offs = [
      listen<number>("mic", ({ payload: v }) => {
        setBars((b) => [...b.slice(1), Math.min(1, Math.sqrt(v) * 1.35)]);
        if (v > 0.03) setHeard(true);
      }),
      listen<string>("mic-error", ({ payload: e }) => {
        setError(e);
        setOn(false);
      }),
    ];
    api.startMicCheck();
    // a refused microphone isn't an error to the app: it only ever hears silence
    const t = setTimeout(() => setQuiet(true), 6000);
    return () => {
      clearTimeout(t);
      api.stopMicCheck();
      offs.forEach((o) => o.then((f) => f()));
    };
  }, [on]);

  return (
    <>
      <h1>{heard ? "Speaknib can hear you" : "Let Speaknib hear you"}</h1>
      <p>{!on ? "Your computer may ask for permission. Speaknib listens only while you dictate or record." : heard ? "Your microphone works." : "Say something, and watch the bars move."}</p>
      <div className="wave" aria-hidden="true">{bars.map((v, i) => <i key={i} style={{ height: `${6 + v * 78}px` }} />)}</div>
      {error && <p className="warn" role="alert">{error}</p>}
      {quiet && !heard && (
        <div className="note">
          <p>Nothing heard yet. {mac ? "Check that Speaknib is on under Microphone, and that the right input is chosen in Sound settings." : "Check that the right input is chosen in your sound settings."}</p>
          {mac && <button onClick={() => api.openPrivacy("microphone")}>Open settings</button>}
        </div>
      )}
      {on || heard ? (
        <button className={heard ? "primary big" : "big"} onClick={next}>{heard ? "Continue" : "Continue anyway"}</button>
      ) : (
        <button className="primary big" onClick={() => { setQuiet(false); setOn(true); }}>Turn on microphone</button>
      )}
    </>
  );
}

function Typing({ allowed, refresh, next }: { allowed: boolean; refresh: () => void; next: () => void }) {
  useEffect(() => {
    if (allowed) return;
    const t = setInterval(refresh, 1000);
    return () => clearInterval(t);
  }, [allowed, refresh]);
  return (
    <>
      <h1>{allowed ? "Speaknib can type for you" : "Let Speaknib type for you"}</h1>
      <p>{allowed ? "Your words will appear wherever your cursor is." : "macOS asks you to allow this once, in Accessibility settings. Turn on the switch next to Speaknib, and this page will notice."}</p>
      <div className="switch panel" aria-hidden="true"><img src={icon} alt="" /><b>Speaknib</b><i className={allowed ? "on" : ""} /></div>
      {allowed ? (
        <button className="primary big" onClick={next}>Continue</button>
      ) : (
        <>
          <button className="primary big" onClick={() => { api.askTyping(); api.openPrivacy("accessibility"); }}>Open Accessibility settings</button>
          <button className="link" onClick={next}>Not now, copy my words to the clipboard instead</button>
        </>
      )}
    </>
  );
}

function Try({ status, downloads, download, done }: Props) {
  const [text, setText] = useState("");
  const model = status.models.find((m) => m.file === status.settings.model)!;
  return (
    <>
      <h1>{text ? "That's all there is to it" : "Say your first sentence"}</h1>
      {model.ready ? (
        <p>Click in the box, hold the keys, talk, then let go. Or tap the keys once to start and once to stop.</p>
      ) : downloads[model.file] !== undefined ? (
        <p>Your language is still downloading. You can try as soon as it finishes.</p>
      ) : (
        <div className="note"><p>{langName(status.settings.lang)} isn't downloaded yet.</p><button onClick={() => download([model.file])}>Download</button></div>
      )}
      <Keys shortcut={status.settings.shortcut} />
      {!status.shortcut_ok && <p className="warn">Another app is using these keys. You can choose others on the Dictate page.</p>}
      <textarea rows={3} autoFocus placeholder="Your words appear here" aria-label="Try dictation" value={text} onChange={(e) => setText(e.target.value)} />
      <button className="primary big" onClick={done}>Start using Speaknib</button>
    </>
  );
}
