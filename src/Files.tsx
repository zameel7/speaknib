import { open } from "@tauri-apps/plugin-dialog";
import { Art, Button, Note, Progress, Stack, Text } from "../design/web";
import { Page } from "./App";
import { api } from "./api";
import { walk } from "./art";
import type { useFileJob } from "./jobs";
import { clock } from "./transcript";
import { Lines } from "./Transcripts";

const MEDIA = ["mp3", "m4a", "wav", "flac", "ogg", "opus", "aac", "aiff", "caf", "mp4", "mov", "mkv", "webm"];

export function Files({ job, ready, show }: { job: ReturnType<typeof useFileJob>; ready: boolean; show: (id: string) => void }) {
  const choose = async () => {
    const path = await open({ filters: [{ name: "Audio and video", extensions: MEDIA }] });
    if (path) job.start(path);
  };
  return (
    <Page>
      <Text size="title">Transcribe a file</Text>
      {job.saved && <Note action={<Button label="Open saved transcript" onPress={() => show(job.saved!)} />}>Done. It's in your transcripts.</Note>}
      {job.name ? (
        <Note action={<Stack across><Progress label="Transcribing" /><Button label="Cancel" onPress={() => api.cancelFile()} /></Stack>}>
          <b>{job.name}</b><br />{clock(job.position)} done
        </Note>
      ) : (
        <div className="drop">
          <Art picture={walk} />
          <Text size="heading">Drop audio or video <em>here</em></Text>
          <Text color="soft">You get text, or subtitles. Dropping works on every page.</Text>
          <Button label="Choose file" kind="main" big disabled={!ready} onPress={choose} />
        </div>
      )}
      <Lines t={{ id: "", title: "", created: 0, lang: "", words: job.words, system: [], speakers: [] }} />
    </Page>
  );
}
