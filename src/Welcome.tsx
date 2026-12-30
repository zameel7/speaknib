import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef, useState } from "react";
import { api, langName, type Language as Spoken, type Status } from "./api";
import plane from "./art/plane.jpg";
import icon from "./icon.svg";
import { mb } from "./parts";
import { Button, Chip, Field, Icon, Keys, Link, Logo, Note, Progress, Steps, Text, Wave } from "../design/web";

type Step = "language" | "microphone" | "typing" | "try";
const NAMES: Record<Step, string> = { language: "Languages", microphone: "Microphone", typing: "Typing", try: "Try it" };
const STILL = [0.1, 0.2, 0.42, 0.3, 0.6, 0.85, 0.55, 0.95, 0.7, 0.4, 0.62, 0.3, 0.5, 0.24, 0.34, 0.16, 0.1];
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
  const [bars, setBars] = useState(STILL);
  const heading = useRef<HTMLDivElement>(null);
  useEffect(() => heading.current?.focus(), [at]);

  const { settings } = p.status;
  const [file, ...waiting] = Object.keys(p.downloads).filter((f) => p.status.models.some((m) => m.file === f));
  const model = p.status.models.find((m) => m.file === file);
  const names = settings.languages.filter((l) => l.model === file).map((l) => langName(l.lang)).join(", ");
  return (
    <div className="welcome">
      <div className="setup" data-tauri-drag-region ref={heading} tabIndex={-1} aria-label={`Step ${at + 1} of ${steps.length}`}>
        <Logo />
        <Steps all={steps.map((s) => NAMES[s])} at={at} />
        <div className="gap" />
        {p.error && <Note tone="alert">{p.error}</Note>}
        {step === "language" && <Language {...p} next={next} />}
        {step === "microphone" && <Microphone mac={p.status.platform === "macos"} setBars={setBars} next={next} />}
        {step === "typing" && <Typing allowed={p.status.can_type} refresh={p.refresh} next={next} />}
        {step === "try" && <Try {...p} />}
        <div className="foot">
          {at > 0 ? <Link label="Back" icon="back" onPress={() => setAt(at - 1)} /> : <Link label="Skip setup" onPress={p.done} />}
          {step !== "language" && model && (
            <div className="bar">{names || model.name}, {Math.round(p.downloads[file] * 100)}% of {mb(model.size)}{waiting.length > 0 && `, then ${waiting.length} more`}<Progress label="Downloading" done={p.downloads[file]} /></div>
          )}
        </div>
      </div>
      <aside data-tauri-drag-region aria-hidden="true">
        {step === "language" && <><img src={plane} alt="" /><p>Say it once. <em>It's written.</em></p></>}
        {step === "microphone" && <Wave bars={bars} height={170} alive />}
        {step === "typing" && <Guide done={p.status.can_type} />}
        {step === "try" && <><Keys big shortcut={settings.shortcut} /><p>Hold, talk, <em>let go</em></p></>}
      </aside>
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
      <Text size="display">Talk, and Speaknib types</Text>
      <Text color="soft">Choose every language you speak. After the download it works offline, and your voice stays on this computer.</Text>
      <Field label="Find a language" quiet icon="search" placeholder="Find a language" value={find} onChange={setFind} />
      <div className="choices">
        {shown.map(({ m, l, name }) => (
          <Chip key={m.file + l} label={name} on={chosen.some((c) => same(c, { model: m.file, lang: l }))} onPress={() => toggle({ model: m.file, lang: l })} />
        ))}
        {!shown.length && <Text color="soft">No language matches that.</Text>}
      </div>
      {chosen.length > 1 && <div aria-live="polite"><Text size="small" color="soft">You speak {chosen.map((l) => langName(l.lang)).join(", ")}.</Text></div>}
      <Button
        kind="main" big disabled={!chosen.length}
        label={!chosen.length ? "Choose a language" : missing.length ? `Download ${count(chosen.filter((l) => missing.some((m) => m.file === l.model)))}, ${mb(missing.reduce((sum, m) => sum + m.size, 0))}` : `Continue with ${count(chosen)}`}
        onPress={async () => {
          await speak(chosen, settings.languages.filter((l) => !chosen.some((c) => same(c, l))));
          // in the order they were chosen
          const files = [...new Set(chosen.map((l) => l.model))].filter((f) => missing.some((m) => m.file === f));
          if (files.length) download(files);
          next();
        }}
      />
    </>
  );
}

function Microphone({ mac, setBars, next }: { mac: boolean; setBars: React.Dispatch<React.SetStateAction<number[]>>; next: () => void }) {
  const [on, setOn] = useState(false);
  const [heard, setHeard] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!on) return;
    setError("");
    // the shape stays, and the voice says how high it stands
    let voice = 0;
    const show = (v: number) => setBars(STILL.map((s) => s * (0.08 + 0.92 * v)));
    show(0);
    const offs = [
      listen<number>("mic", ({ payload: v }) => {
        voice = Math.max(voice * 0.75, Math.min(1, Math.sqrt(v) * 1.5));
        show(voice);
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
      setBars(STILL);
      offs.forEach((o) => o.then((f) => f()));
    };
  }, [on, setBars]);

  return (
    <>
      <Text size="display">{heard ? "Speaknib can hear you" : "Let Speaknib hear you"}</Text>
      <Text color="soft">{!on ? "Your computer may ask for permission. Speaknib listens only while you dictate or record." : heard ? "Your microphone works." : "Say something, and watch the bars move."}</Text>
      {error && <Note tone="alert">{error}</Note>}
      {quiet && !heard && (
        <Note action={mac && <Button label="Open settings" onPress={() => api.openPrivacy("microphone")} />}>Nothing heard yet. {mac ? "Check that Speaknib is on under Microphone, and that the right input is chosen in Sound settings." : "Check that the right input is chosen in your sound settings."}</Note>
      )}
      {on || heard ? (
        <Button label={heard ? "Continue" : "Continue anyway"} kind={heard ? "main" : "quiet"} big onPress={next} />
      ) : (
        <Button label="Turn on microphone" kind="main" big onPress={() => { setQuiet(false); setOn(true); }} />
      )}
    </>
  );
}

/** What macOS shows, and where to click, over and over until it is done. */
function Guide({ done }: { done: boolean }) {
  return (
    <div className={done ? "guide done" : "guide"}>
      <div className="stage">
        <div className="ask">
          <img src={icon} alt="" /><b>Accessibility Access</b>
          <span>“Speaknib” would like to control this computer using accessibility features.</span>
          <i className="open">Open System Settings</i><i>Deny</i>
        </div>
        <div className="system">
          <div className="side"><u /><u /><u className="on" /><u /><u /><u /></div>
          <div className="apps">
            <b><Icon name="back" size={13} />Accessibility</b>
            <span>Allow the applications below to control your computer.</span>
            <div><s /><u /><em /></div>
            <div><s /><u /><em /></div>
            <div className="ours"><img src={icon} alt="" /><strong>Speaknib</strong><em /></div>
          </div>
        </div>
        <svg className="pointer" viewBox="0 0 20 26"><path d="M2 2v18.5l4.6-4.3 3 7 3.4-1.5-3-6.8h6.2z" /></svg>
      </div>
      <p className="say"><span>Open System Settings</span><span>Turn on <em>Speaknib</em></span></p>
    </div>
  );
}

function Typing({ allowed, refresh, next }: { allowed: boolean; refresh: () => void; next: () => void }) {
  useEffect(() => {
    if (allowed) return;
    const t = setInterval(refresh, 1000);
    return () => clearInterval(t);
  }, [allowed, refresh]);
  // macOS ties the permission to one version of an app, and goes on showing the switch as on
  const [asked, setAsked] = useState(false);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    if (!asked) return;
    const t = setTimeout(() => setStuck(true), 15000);
    return () => clearTimeout(t);
  }, [asked]);
  return (
    <>
      <Text size="display">{allowed ? "Speaknib can type for you" : "Let Speaknib type for you"}</Text>
      <Text color="soft">{allowed ? "Your words will appear wherever your cursor is." : "macOS asks you to allow this once, in Accessibility settings. Turn on the switch next to Speaknib, and this page will notice."}</Text>
      {allowed ? (
        <Button label="Continue" kind="main" big onPress={next} />
      ) : (
        <>
          <Button label="Open Accessibility settings" kind="main" big onPress={() => { setAsked(true); api.askTyping(); api.openPrivacy("accessibility"); }} />
          {stuck && <Note>Is the switch on already? Select Speaknib in the list, remove it with the minus button, then open these settings from here again.</Note>}
          <Link label="Not now, copy my words to the clipboard instead" onPress={next} />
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
      <Text size="display">{text ? "That's all there is to it" : "Say your first sentence"}</Text>
      {model.ready ? (
        <Text color="soft">Click in the box, hold the keys, talk, then let go. Or tap the keys once to start and once to stop.</Text>
      ) : downloads[model.file] !== undefined ? (
        <Text color="soft">Your language is still downloading. You can try as soon as it finishes.</Text>
      ) : (
        <Note action={<Button label="Download" onPress={() => download([model.file])} />}>{langName(status.settings.lang)} isn't downloaded yet.</Note>
      )}
      {!status.shortcut_ok && <Text color="alert">Another app is using these keys. You can choose others in Settings.</Text>}
      <Field label="Try dictation" quiet rows={3} focus placeholder="Your words appear here" value={text} onChange={setText} />
      <Button label="Start using Speaknib" kind="main" big onPress={done} />
    </>
  );
}
