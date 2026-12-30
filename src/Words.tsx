import { open } from "@tauri-apps/plugin-dialog";
import { useEffect, useState } from "react";
import { Button, Dialog, Empty, Field, Group, Item, Link, List, Row, Stack, Text } from "../design/web";
import { Page } from "./App";
import { api, type Entry } from "./api";
import { ride, walk } from "./art";

/** The dictionary, or the snippets. */
export function Words({ snippets, platform, onError }: { snippets: boolean; platform: string; onError: (e: string) => void }) {
  const [all, setAll] = useState<Entry[]>();
  const [editing, setEditing] = useState<Entry | "new">();
  const fail = (e: unknown) => onError(String(e));
  useEffect(() => void api.words().then(setAll, (e) => onError(String(e))), [onError]);
  if (!all) return null;
  const mine = all.filter((e) => e.snippet === snippets);
  const add = () => setEditing("new");
  const keep = (e?: Entry) => {
    const rest = all.filter((o) => o !== editing && !(e && o.snippet === snippets && o.write === e.write && o.heard === e.heard));
    const next = e ? [e, ...rest] : rest;
    api.setWords(next).then(() => setAll(next), fail);
    setEditing(undefined);
  };
  return (
    <Page>
      <Stack across between>
        <Stack gap="xs">
          <Text size="title">{snippets ? "Snippets" : "Dictionary"}</Text>
          <Text color="soft">{snippets ? "Say a few words, and Speaknib types something longer." : "Names and words that Speaknib should spell your way when you dictate."}</Text>
        </Stack>
        {mine.length > 0 && <Button label={snippets ? "New snippet" : "New word"} kind="main" icon="plus" onPress={add} />}
      </Stack>
      {mine.length > 0 ? (
        <List>
          {mine.map((e) => <Item key={`${e.write}\n${e.heard}`} title={snippets ? `“${e.heard}”` : e.write} about={snippets ? e.write : e.heard && `instead of ${e.heard}`} hint="Change or delete" onPress={() => setEditing(e)} />)}
        </List>
      ) : (
        <Empty
          picture={snippets ? ride : walk}
          title={snippets ? "No snippets yet" : "No words yet"}
          about={snippets ? "Say “my address” and get your whole address, or “sign off” for the end of your mails." : "Add names of people, places and products. When you say something that sounds like one, Speaknib writes it your way."}
        >
          <Button label={snippets ? "New snippet" : "New word"} kind="main" icon="plus" onPress={add} />
        </Empty>
      )}
      {!snippets && <Contacts mac={platform === "macos"} onError={onError} />}
      {editing && <Editor old={editing === "new" ? undefined : editing} snippets={snippets} save={keep} close={() => setEditing(undefined)} />}
    </Page>
  );
}

function Contacts({ mac, onError }: { mac: boolean; onError: (e: string) => void }) {
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => void api.contactCount().then(setCount, () => {}), []);
  const go = (p: Promise<number>) => {
    onError("");
    setBusy(true);
    p.then(setCount, (e) => onError(String(e))).finally(() => setBusy(false));
  };
  const file = async () => {
    const path = await open({ filters: [{ name: "Contacts", extensions: ["vcf"] }] });
    if (path) go(api.importContacts(path));
  };
  const about = count ? `${count} ${count === 1 ? "name" : "names"}, kept on this computer.` : "Speaknib reads the names, and nothing else, so that it can spell them right. They stay on this computer.";
  return (
    <Group>
      <Row title="Names from your contacts" about={about} icon="people">
        {count > 0 && <Link label="Forget them" onPress={() => api.forgetContacts().then(() => setCount(0), (e) => onError(String(e)))} />}
        <Button label="Choose a file" hint="Choose a contacts file (.vcf)" disabled={busy} onPress={file} />
        {mac && <Button label={busy ? "Reading" : count ? "Read again" : "Use contacts"} disabled={busy} onPress={() => go(api.readContacts())} />}
      </Row>
    </Group>
  );
}

function Editor({ old, snippets, save, close }: { old?: Entry; snippets: boolean; save: (e?: Entry) => void; close: () => void }) {
  const [write, setWrite] = useState(old?.write ?? "");
  const [heard, setHeard] = useState(old?.heard ?? "");
  const ready = !!write.trim() && (!snippets || !!heard.trim());
  const done = () => ready && save({ write: write.trim(), heard: heard.trim(), snippet: snippets });
  return (
    <Dialog title={old ? (snippets ? "Change snippet" : "Change word") : snippets ? "New snippet" : "New word"} onClose={close}>
      {snippets ? (
        <>
          <Field label="When I say" placeholder="my address" value={heard} onChange={setHeard} onSubmit={done} focus />
          <Field label="Type this" placeholder="12 Rose Street, Kochi" rows={4} value={write} onChange={setWrite} />
        </>
      ) : (
        <>
          <Field label="Write it like this" placeholder="Speaknib" value={write} onChange={setWrite} onSubmit={done} focus />
          <Field label="Instead of (optional)" placeholder="speak nib" value={heard} onChange={setHeard} onSubmit={done} />
        </>
      )}
      <Stack across between>
        {old ? <Link label="Delete" icon="bin" onPress={() => save()} /> : <span />}
        <Stack across gap="s"><Button label="Cancel" onPress={close} /><Button label="Save" kind="main" disabled={!ready} onPress={done} /></Stack>
      </Stack>
    </Dialog>
  );
}
