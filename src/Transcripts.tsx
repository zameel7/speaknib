import { useCallback, useEffect, useState } from "react";
import { Button, Card, Empty, Item, Link, List, Stack, Text } from "../design/web";
import { Page } from "./App";
import { api, langName, type Summary, type Transcript } from "./api";
import { clock, toSrt, toText, toVtt, transcriptLines } from "./transcript";

export function Lines({ t }: { t: Transcript }) {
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

function dayName(at: number): string {
  const day = new Date(at).toDateString(), before = new Date();
  if (day === before.toDateString()) return "Today";
  before.setDate(before.getDate() - 1);
  return day === before.toDateString() ? "Yesterday" : new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
}

/** Transcripts under the day they were made. They come newest first. */
export function Days({ all, open }: { all: Summary[]; open: (id: string) => void }) {
  const days: [string, Summary[]][] = [];
  for (const s of all) {
    const day = dayName(s.created), last = days.at(-1);
    if (last?.[0] === day) last[1].push(s);
    else days.push([day, [s]]);
  }
  return days.map(([day, some]) => (
    <List key={day} title={day}>
      {some.map((s) => <Item key={s.id} lead={new Date(s.created).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} title={s.title} about={s.preview} onPress={() => open(s.id)} />)}
    </List>
  ));
}

export function Transcripts({ id, open, onError }: { id?: string; open: (id?: string) => void; onError: (e: string) => void }) {
  const [all, setAll] = useState<Summary[]>();
  const [t, setT] = useState<Transcript>();
  const [sure, setSure] = useState(false);
  const [copied, setCopied] = useState(false);
  const fail = useCallback((e: unknown) => onError(String(e)), [onError]);

  useEffect(() => {
    setT(undefined);
    setSure(false);
    if (id) api.get(id).then(setT, fail);
    else api.list().then(setAll, fail);
  }, [id, fail]);

  if (!id)
    return (
      <Page>
        <Text size="title">Transcripts</Text>
        {all?.length === 0 && <Empty title="Nothing here yet" about="Recordings and files you transcribe are kept here, on this computer only." />}
        {all && <Days all={all} open={open} />}
      </Page>
    );

  const back = <Link label="All transcripts" icon="back" onPress={() => open()} />;
  if (!t) return <Page>{back}</Page>;
  const name = t.title.replace(/\.[^.]+$/, "");
  const save = (ext: string, text: string) => api.export(`${name}.${ext}`, text).catch(fail);
  const copy = () => api.copy(toText(t)).then(() => {
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }, fail);
  return (
    <Page>
      {back}
      <Stack gap="xs">
        <Text size="heading">{t.title}</Text>
        <Text size="small" color="soft">{new Date(t.created).toLocaleString()}, {langName(t.lang)}</Text>
      </Stack>
      <Stack across wrap gap="s">
        <Button label={copied ? "Copied" : "Copy"} icon={copied ? "check" : "copy"} kind="main" onPress={copy} />
        <Button label="Text" hint="Save as text" icon="down" onPress={() => save("txt", toText(t))} />
        <Button label="SRT" hint="Save as SRT subtitles" icon="down" onPress={() => save("srt", toSrt(t))} />
        <Button label="VTT" hint="Save as VTT subtitles" icon="down" onPress={() => save("vtt", toVtt(t))} />
        <Button label={sure ? "Delete for good" : "Delete"} icon="bin" kind={sure ? "danger" : "quiet"} onPress={() => (sure ? api.remove(id).then(() => open(), fail) : setSure(true))} />
      </Stack>
      {t.speakers.length > 0 && (
        <Card>
          <Stack gap="xs"><Text strong>Speakers</Text><Text size="small" color="soft">Type a name. Give two the same name to join them.</Text></Stack>
          <Stack across wrap gap="s">
            {t.speakers.map((s, i) => (
              <input
                key={i} className="speaker" data-speaker={i % 6} defaultValue={s} aria-label={`Name of speaker ${i + 1}`} maxLength={60}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                onBlur={(e) => {
                  const name = e.target.value.trim();
                  if (!name) e.target.value = s;
                  else if (name !== s) api.renameSpeaker(id, i, name).then(() => setT({ ...t, speakers: t.speakers.map((x, j) => (j === i ? name : x)) }), fail);
                }}
              />
            ))}
          </Stack>
        </Card>
      )}
      <Lines t={t} />
    </Page>
  );
}
