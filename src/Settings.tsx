import { useRef, useEffect, useState } from "react";
import type { IconName } from "../design/icons";
import { Button, Chip, Group, Icon, IconButton, Keys, Note, Over, Row, Stack, Switch, Tag, Text } from "../design/web";
import { api, langName, type Look, type Status, type Style } from "./api";

export type Section = "general" | "system";
const SECTIONS: [Section, string, IconName][] = [["general", "General", "settings"], ["system", "System", "system"]];
const LOOKS: [Look, string][] = [["system", "System"], ["light", "Light"], ["dark", "Dark"]];
const STYLES: [Style, string, string][] = [["formal", "Formal", "Hey, are you free? Let's do 12."], ["casual", "Casual", "Hey, are you free? Let's do 12"], ["low", "Very casual", "hey, are you free? let's do 12"]];
type Props = {
  status: Status; at: Section; go: (to: Section) => void; run: (p: Promise<unknown>) => void; error: string;
  languages: () => void; setup: () => void; close: () => void;
};

export function Settings({ status, at, go, run, error, languages, setup, close }: Props) {
  const { settings } = status;
  // while new keys are pressed, Escape is for them
  const busy = useRef(false);
  const shortcut = { run, busy };
  return (
    <Over label="Settings" className="settings" onClose={() => busy.current || close()}>
      <div className="pane">
        <Text size="label">Settings</Text>
        {SECTIONS.map(([id, name, icon]) => <button key={id} aria-current={at === id ? "page" : undefined} onClick={() => go(id)}><Icon name={icon} /><span>{name}</span></button>)}
      </div>
      <div className="body">
        <Stack gap="l">
          <Stack across between><Text size="heading">{SECTIONS.find(([id]) => id === at)![1]}</Text><IconButton icon="close" label="Close settings" onPress={close} /></Stack>
          {error && <Note tone="alert">{error}</Note>}
          {at === "general" ? (
            <>
              <Group title="Shortcuts">
                <Shortcut title="Dictate" about="Hold to talk, or tap to talk hands-free." shortcut={settings.shortcut} ok={status.shortcut_ok} language={false} {...shortcut} />
                {settings.languages.length > 1 && <Shortcut title="Switch language" about="Each press goes to your next one." shortcut={settings.language_shortcut} ok={status.language_shortcut_ok} language {...shortcut} />}
              </Group>
              <Group><Row title="Languages" about={settings.languages.map((l) => langName(l.lang)).join(", ") || langName(settings.lang)}><Button label="Change" hint="Change languages" onPress={languages} /></Row></Group>
              <WritingStyle run={run} />
              <Group><Row title="Appearance" about="System follows your computer."><Stack gap="xs" across>{LOOKS.map(([id, name]) => <Chip key={id} label={name} on={settings.look === id} onPress={() => run(api.setLook(id))} />)}</Stack></Row></Group>
            </>
          ) : (
            <Group>
              {status.platform === "macos" && (
                <Row title="Show in the Dock" about={settings.dock ? "Speaknib is in the Dock and the menu bar." : "Open this window from the Speaknib icon at the top of your screen."}><Switch on={settings.dock} label="Show in the Dock" onChange={(on) => run(api.setDock(on))} /></Row>
              )}
              {status.platform === "macos" && (
                <Row title="Typing into other apps" about={status.can_type ? "macOS allows Speaknib to type for you." : "Not allowed yet, so dictated text is copied to the clipboard."}>
                  {status.can_type ? <Tag label="On" /> : <Button label="Allow typing" onPress={() => api.askTyping()} />}
                </Row>
              )}
              {status.newer && <Row title="Update" about={`Speaknib ${status.newer} is out.`}><Button label="Update" kind="main" onPress={() => api.openUpdate()} /></Row>}
              <Row title="Setup" about="Choose languages, test the microphone and try a sentence."><Button label="Go through setup again" onPress={setup} /></Row>
            </Group>
          )}
        </Stack>
      </div>
    </Over>
  );
}

function WritingStyle({ run }: { run: Props["run"] }) {
  const [style, setStyle] = useState<Style>();
  useEffect(() => void api.style().then(setStyle, () => {}), []);
  if (!style) return null;
  return (
    <Group>
      <Row title="Writing style" about={`${STYLES.find(([id]) => id === style)![2]}`}>
        <Stack gap="xs" across>{STYLES.map(([id, name]) => <Chip key={id} label={name} on={style === id} onPress={() => run(api.setStyle(id).then(() => setStyle(id)))} />)}</Stack>
      </Row>
    </Group>
  );
}

function Shortcut({ title, about, shortcut, ok, language, run, busy }: { title: string; about: string; shortcut: string; ok: boolean; language: boolean; run: Props["run"]; busy: React.RefObject<boolean> }) {
  const [recording, setRecording] = useState(false);

  useEffect(() => {
    busy.current = recording;
    if (!recording) return;
    // modifiers alone count too, once one of them is let go
    let chord: string[] = [];
    const down = (e: KeyboardEvent) => {
      e.preventDefault();
      // Escape is for this, not for the window around it
      e.stopPropagation();
      if (e.key === "Escape") return void setTimeout(() => setRecording(false));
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
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up);
    };
  }, [recording, language, run, busy]);

  return (
    <Row title={title} about={about} warn={ok ? undefined : "Another app is using this shortcut. Choose a different one."}>
      {recording ? <Tag label="Press the new keys, or Esc" /> : <Keys shortcut={shortcut} />}
      <Button label={recording ? "Cancel" : "Change"} hint={recording ? undefined : `Change the shortcut: ${title}`} onPress={() => setRecording(!recording)} />
    </Row>
  );
}
