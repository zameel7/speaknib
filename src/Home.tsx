import { useEffect, useState } from "react";
import { Banner, Button, Card, Field, Keys, Link, Note, Stack, Text } from "../design/web";
import { Page, type PageName } from "./App";
import { api, type Status, type Summary } from "./api";
import plane from "./art/plane.jpg";
import type { Section } from "./Settings";
import { Days } from "./Transcripts";

type Props = { status: Status; show: (id: string) => void; visit: (to: PageName) => void; settings: (at: Section) => void; onError: (e: string) => void };

export function Home({ status, show, visit, settings, onError }: Props) {
  const [all, setAll] = useState<Summary[]>();
  const [text, setText] = useState("");
  useEffect(() => void api.list().then(setAll, (e) => onError(String(e))), [onError]);
  const { shortcut, language_shortcut, languages } = status.settings;
  const change = <Button label="Choose another" onPress={() => settings("general")} />;
  return (
    <Page>
      <Text size="title">Speak into any app</Text>
      <Banner picture={plane} title="Hold the keys and" italic="speak" about="Let go, and the text is typed where your cursor is.">
        <Keys shortcut={shortcut} />
        <Button label="Change" hint="Change the dictation shortcut" onPress={() => settings("general")} />
      </Banner>
      {!status.shortcut_ok && <Note action={change}>Another app is using this shortcut, so Speaknib can't hear it.</Note>}
      {!status.can_type && (
        <Note action={<Button label="Allow typing" onPress={() => api.askTyping()} />}>
          macOS must allow Speaknib to type into other apps. Turn it on under Privacy &amp; Security, Accessibility. Until then, dictated text is copied to the clipboard.
        </Note>
      )}
      <div className="ways">
        <div><Text strong>Hold</Text><Text size="small" color="soft">Talk, then let go.</Text></div>
        <div><Text strong>Tap</Text><Text size="small" color="soft">Talk hands-free. Sentences are typed as you finish them. Tap again to stop.</Text></div>
        <div><Text strong>Esc</Text><Text size="small" color="soft">Cancel, and nothing more is typed.</Text></div>
      </div>
      <Field label="Try dictation" quiet rows={3} placeholder="Click here and try it" value={text} onChange={setText} />
      {languages.length > 1 && (
        <Card>
          <Stack across between>
            <Stack gap="xs"><Text strong>Switch language from any app</Text><Text size="small" color="soft">Each press goes to your next one.</Text></Stack>
            <Keys shortcut={language_shortcut} />
          </Stack>
          {!status.language_shortcut_ok && <Text size="small" color="alert">Another app is using this shortcut. Choose a different one in Settings.</Text>}
        </Card>
      )}
      {!!all?.length && <Days all={all.slice(0, 5)} open={show} />}
      {all && all.length > 5 && <Link label={`All ${all.length} transcripts`} onPress={() => visit("history")} />}
    </Page>
  );
}
