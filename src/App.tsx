import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useCallback, useEffect, useState } from "react";
import { VOICES, api, langName, type Language, type Status } from "./api";
import { Files } from "./Files";
import { Home } from "./Home";
import { useFileJob, useRecording } from "./jobs";
import { Languages } from "./Languages";
import { mb } from "./parts";
import { Record as RecordPage } from "./Record";
import { Settings, type Section } from "./Settings";
import { Transcripts } from "./Transcripts";
import { Welcome } from "./Welcome";
import { Words } from "./Words";
import { Button, Icon, Link, Logo, Note, Progress, Stack, setLook } from "../design/web";
import type { IconName } from "../design/icons";

export type PageName = "dictate" | "record" | "file" | "history" | "words" | "snippets" | "languages";
const PAGES: [PageName, string, IconName][] = [
  ["dictate", "Home", "home"],
  ["record", "Record", "record"],
  ["file", "Files", "file"],
  ["history", "Transcripts", "transcripts"],
  ["words", "Dictionary", "dictionary"],
  ["snippets", "Snippets", "snippets"],
  ["languages", "Languages", "languages"],
];

export function App() {
  const [page, setPage] = useState<PageName>("dictate");
  const [status, setStatus] = useState<Status>();
  const [error, setError] = useState("");
  const [welcome, setWelcome] = useState(false);
  const [settingsAt, setSettingsAt] = useState<Section>();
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
    const go = listen<{ page: PageName; transcript: string | null; error: string | null }>("go", ({ payload: to }) => {
      setSettingsAt(undefined);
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

  const run = useCallback((p: Promise<unknown>) => {
    setError("");
    return p.then(refresh, (e) => setError(String(e)));
  }, [refresh]);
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
  const show = useCallback((id: string) => {
    setViewing(id);
    setPage("history");
  }, []);
  const visit = (to: PageName) => {
    if (to === "history") setViewing(undefined);
    setPage(to);
  };

  const look = status?.settings.look ?? "system";
  // the window itself follows too, but not on every Linux desktop
  useEffect(() => setLook(look), [look]);

  // dictated into this very window: it needs no permission to type
  useEffect(() => {
    const off = listen<string>("typed", ({ payload }) => {
      const at = document.activeElement;
      if (!(at instanceof HTMLInputElement || at instanceof HTMLTextAreaElement)) document.querySelector("textarea")?.focus();
      if (!document.execCommand("insertText", false, payload)) api.copy(payload);
    });
    return () => void off.then((f) => f());
  }, []);

  const startFile = file.start;
  const ready = status?.models.find((m) => m.file === status.settings.model)?.ready ?? false;
  useEffect(() => {
    const off = getCurrentWebview().onDragDropEvent(({ payload: p }) => {
      if (p.type === "drop" && p.paths[0]) {
        setSettingsAt(undefined);
        setPage("file");
        startFile(p.paths[0]);
      }
    });
    return () => void off.then((f) => f());
  }, [startFile]);

  // speakers are told apart at the end: the finished transcript has them
  const { saved } = record;
  useEffect(() => {
    if (saved && page === "record") show(saved);
    // only when a recording has just been saved
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved]);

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
    <>
      <div className="app">
        <header data-tauri-drag-region>
          <span data-tauri-drag-region />
          {status.newer && <Button label={`Update to ${status.newer}`} icon="down" onPress={() => api.openUpdate()} />}
        </header>
        <nav data-tauri-drag-region>
          <Logo />
          {PAGES.map(([id, name, icon]) => (
            <button key={id} aria-current={page === id ? "page" : undefined} onClick={() => visit(id)}>
              <Icon name={icon} />
              <span>{name}</span>
              {id === "record" && record.on && <i className="dot" role="img" aria-label="recording" />}
            </button>
          ))}
          <Switcher status={status} run={run} more={() => setPage("languages")} />
          <button className="last" onClick={() => setSettingsAt("general")}><Icon name="settings" /><span>Settings</span></button>
        </nav>
        <main key={page + (viewing ?? "")}>
          {error && <Note tone="alert" action={<Button label="Dismiss" onPress={() => setError("")} />}>{error}</Note>}
          {!ready && (page === "dictate" || page === "record" || page === "file") && (
            <Note action={<Download progress={downloads[model.file]} onPress={() => download(model.file)} />}>
              {langName(settings.lang)} needs a one-time download of {mb(model.size)}. After that everything runs offline.
            </Note>
          )}
          {page === "dictate" && <Home status={status} show={show} visit={visit} settings={setSettingsAt} onError={setError} />}
          {page === "record" && <RecordPage rec={record} ready={ready} show={show} status={status} progress={downloads[VOICES]} getVoices={() => download(VOICES)} />}
          {page === "file" && <Files job={file} ready={ready} show={show} />}
          {page === "history" && <Transcripts id={viewing} open={setViewing} onError={setError} />}
          {(page === "words" || page === "snippets") && <Words snippets={page === "snippets"} platform={status.platform} onError={setError} />}
          {page === "languages" && (
            <Languages status={status} downloads={downloads} download={download} remove={(f) => run(api.removeModel(f))} use={(m, l) => run(api.setLanguage(m, l))} forget={(l) => run(api.forgetLanguage(l.model, l.lang))} />
          )}
        </main>
      </div>
      {settingsAt && (
        <Settings
          status={status} at={settingsAt} go={setSettingsAt} run={run} error={error}
          languages={() => { setSettingsAt(undefined); setPage("languages"); }}
          setup={() => { setSettingsAt(undefined); setWelcome(true); }}
          close={() => { setSettingsAt(undefined); setError(""); }}
        />
      )}
    </>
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
  if (!mine.length) return null;
  return (
    <div className="language" role="group" aria-label="Language">
      <b>I'm speaking</b>
      <div>
        {mine.map((l) => (
          <button key={l.model + l.lang} aria-pressed={now(l)} onClick={() => run(api.setLanguage(l.model, l.lang))}>{langName(l.lang)}</button>
        ))}
        {mine.length > 1 && <button aria-pressed={settings.auto} onClick={() => run(api.detectLanguage())}>Detect for me</button>}
      </div>
      <Link label="Add a language" onPress={more} />
    </div>
  );
}

export const Page = ({ children }: { children: React.ReactNode }) => <section className="page"><Stack gap="l">{children}</Stack></section>;

/** A button that becomes the progress of what it started. */
export function Download({ progress, label = "Download", onPress }: { progress?: number; label?: string; onPress: () => void }) {
  return progress === undefined ? <Button label={label} onPress={onPress} /> : <Progress label="Downloading" done={progress} />;
}
