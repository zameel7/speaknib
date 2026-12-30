import { useState } from "react";
import { Card, Chip, Field, Group, Link, Row, Stack, Tag, Text } from "../design/web";
import { Download, Page } from "./App";
import { langName, type Language, type Status } from "./api";
import { mb } from "./parts";

type Props = { status: Status; downloads: Record<string, number>; download: (f: string) => void; remove: (f: string) => void; use: (m: string, l: string) => void; forget: (l: Language) => void };

export function Languages(p: Props) {
  const { settings, models } = p.status;
  const [find, setFind] = useState("");
  const q = find.trim().toLowerCase();
  const shown = models.filter((m) => `${m.name} ${m.langs.map(langName).join(" ")}`.toLowerCase().includes(q));
  const here = shown.filter((m) => m.ready), more = shown.filter((m) => !m.ready);
  const has = (model: string, lang: string) => settings.languages.some((x) => x.model === model && x.lang === lang);
  return (
    <Page>
      <Stack across between>
        <Text size="title">Languages</Text>
        <Field label="Find a language" quiet icon="search" placeholder="Find a language" value={find} onChange={setFind} />
      </Stack>
      {settings.languages.length > 0 && (
        <Card>
          <Text strong>You speak</Text>
          <Stack across wrap gap="s">
            {settings.languages.map((l) => <Tag key={l.model + l.lang} label={langName(l.lang)} removeLabel={`Take ${langName(l.lang)} off your languages`} onRemove={settings.languages.length > 1 ? () => p.forget(l) : undefined} />)}
          </Stack>
          <Text size="small" color="soft">The sidebar, the menu bar and the shortcut go through these.</Text>
        </Card>
      )}
      {here.length > 0 && (
        <Group title="On this computer">
          {here.map((m) => (
            <Row key={m.file} title={m.name} below={m.langs.map((l) => <Chip key={l} label={langName(l)} on={has(m.file, l)} onPress={() => p.use(m.file, l)} />)}>
              <Link label="Remove" hint={`Remove ${m.name}`} onPress={() => p.remove(m.file)} />
            </Row>
          ))}
        </Group>
      )}
      {more.length > 0 && (
        <Group title="Ready to download">
          {more.map((m) => <Row key={m.file} title={m.name} about={mb(m.size)}><Download progress={p.downloads[m.file]} onPress={() => p.download(m.file)} /></Row>)}
        </Group>
      )}
      {!shown.length && <Text color="soft">No language matches that.</Text>}
    </Page>
  );
}
