import { useEffect, useRef, useState } from "react";
import type { IconName } from "../design/icons";
import { Button, Card, Empty, Group, Note, Row, Stack, Tag, Text, Wave } from "../design/web";
import { Download, Page } from "./App";
import type { Source, Status, Transcript } from "./api";
import { meet } from "./art";
import type { useRecording } from "./jobs";
import { mb } from "./parts";
import { clock } from "./transcript";
import { Lines } from "./Transcripts";

const MODES: { name: string; about: string; icon: IconName; sources: Source[] }[] = [
  { name: "Call", about: "You and the others, kept apart", icon: "people", sources: ["mic", "system"] },
  { name: "Microphone", about: "You, or a room", icon: "mic", sources: ["mic"] },
  { name: "Computer sound", about: "A video or a webinar", icon: "speaker", sources: ["system"] },
];

type Props = { rec: ReturnType<typeof useRecording>; ready: boolean; show: (id: string) => void; status: Status; progress?: number; getVoices: () => void };

export function Record({ rec, ready, show, status, progress, getVoices }: Props) {
  if (rec.on) return <Recording rec={rec} status={status} />;
  return (
    <Page>
      <Text size="title">Record and transcribe</Text>
      {rec.saved && <Note action={<Button label="Open saved transcript" onPress={() => show(rec.saved!)} />}>Your last recording is saved.</Note>}
      <Group title="What to listen to">
        {MODES.map((m, i) => (
          <Row key={m.name} title={m.name} about={m.about} icon={m.icon}>
            <Button label={rec.starting === m.name ? "Starting" : "Record"} hint={`Record: ${m.name}`} kind={i ? "quiet" : "main"} disabled={!ready || !!rec.starting} onPress={() => rec.start(m.name, m.sources)} />
          </Row>
        ))}
      </Group>
      <Text size="small" color="soft">On a call, use headphones, or the microphone hears the others too. Tell people you are recording.</Text>
      <Group>
        <Row title="Who said what" about={status.voices ? "When you stop, Speaknib tells the voices apart and labels each speaker. You can then name them." : "Label each speaker in calls, recordings and files. Works offline after one download."}>
          {status.voices ? <Tag label="On" /> : <Download progress={progress} label={`Download, ${mb(status.voices_size)}`} onPress={getVoices} />}
        </Row>
      </Group>
      <Empty picture={meet} title="The words appear while people talk" about="Works with any calling app, and nobody sees a bot join." />
    </Page>
  );
}

const BARS = 36;

function Recording({ rec, status }: { rec: Props["rec"]; status: Status }) {
  const [now, setNow] = useState(Date.now());
  const [bars, setBars] = useState<Record<Source, number[]>>({ mic: Array(BARS).fill(0), system: Array(BARS).fill(0) });
  const tracks = useRef(rec.tracks);
  tracks.current = rec.tracks;
  useEffect(() => {
    if (rec.stopping) return;
    const t = setInterval(() => {
      setNow(Date.now());
      const next = (s: Source, b: number[]) => [...b.slice(1), Math.min(1, Math.sqrt(tracks.current[s].level) * 1.4)];
      setBars((b) => ({ mic: next("mic", b.mic), system: next("system", b.system) }));
    }, 90);
    return () => clearInterval(t);
  }, [rec.stopping]);

  const t: Transcript = {
    id: "", title: "", created: 0, lang: "", speakers: [],
    words: [...rec.tracks.mic.words, ...rec.tracks.mic.partial],
    system: [...rec.tracks.system.words, ...rec.tracks.system.partial],
  };
  const end = useRef<HTMLDivElement>(null);
  const count = t.words.length + t.system.length;
  // newer browsers return a promise here, which an effect must not
  useEffect(() => void end.current?.scrollIntoView({ block: "end" }), [count]);

  return (
    <Page>
      <div className="onair">
        <Card>
          <Stack across between>
            <Stack across gap="s"><i className="dot" /><Text strong>{rec.stopping ? (status.voices ? "Finding speakers" : "Finishing") : "Recording"}</Text><time>{clock(Math.max(0, now - rec.since) / 1000)}</time></Stack>
            <Button label="Stop" kind="danger" disabled={rec.stopping} onPress={rec.stop} />
          </Stack>
          <div className="tracks">
            {rec.sources.map((s) => <Stack key={s} gap="xs"><Text size="small" color="soft">{s === "mic" ? "Microphone" : "Computer sound"}</Text><Wave bars={bars[s]} /></Stack>)}
          </div>
        </Card>
      </div>
      {count === 0 && <Text color="soft">The words appear here while people talk.</Text>}
      <Lines t={t} />
      <div ref={end} />
    </Page>
  );
}
