import { useState } from "react";
import { icons, type IconName } from "./icons";
import type { Kit, Picture } from "./kit";

const BARS = [0.1, 0.2, 0.42, 0.3, 0.6, 0.85, 0.55, 0.95, 0.7, 0.4, 0.62, 0.3, 0.5, 0.24, 0.34, 0.16, 0.1];

/** Every component on one page. */
export function Gallery({ kit: K, picture }: { kit: Kit; picture: Picture }) {
  const [on, setOn] = useState(true);
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState(["English"]);
  const [open, setOpen] = useState(false);
  const nothing = () => {};
  return (
    <K.Stack gap="xl">
      <K.Logo />
      <K.Stack gap="s">
        <K.Text size="display">Say it once</K.Text>
        <K.Text size="title">A page's title</K.Text>
        <K.Text size="heading">A heading</K.Text>
        <K.Text>Body text, for what people read.</K.Text>
        <K.Text size="small" color="soft">Small and soft, for what they may skip.</K.Text>
        <K.Text size="label">A label</K.Text>
      </K.Stack>
      <K.Stack across wrap gap="s">
        <K.Button label="Main" kind="main" onPress={nothing} />
        <K.Button label="Quiet" onPress={nothing} />
        <K.Button label="Copy" icon="copy" onPress={nothing} />
        <K.Button label="Delete" kind="danger" onPress={nothing} />
        <K.Button label="Disabled" disabled onPress={nothing} />
        <K.IconButton label="Close" icon="close" onPress={nothing} />
        <K.Link label="A link" onPress={nothing} />
      </K.Stack>
      <K.Button label="The big one" kind="main" big onPress={() => setOpen(true)} />
      <K.Stack across wrap gap="s">
        {["English", "Hindi", "Malayalam"].map((l) => <K.Chip key={l} label={l} on={chosen.includes(l)} onPress={() => setChosen(chosen.includes(l) ? chosen.filter((x) => x !== l) : [...chosen, l])} />)}
        <K.Tag label="Tamil" onRemove={nothing} />
        <K.Tag label="On" />
      </K.Stack>
      <K.Field label="Write it like this" placeholder="A name or a word" value={text} onChange={setText} />
      <K.Field label="Find" quiet icon="search" placeholder="Find a language" value={text} onChange={setText} />
      <K.Group title="Group">
        <K.Row title="A switch" about="What it does."><K.Switch label="A switch" on={on} onChange={setOn} /></K.Row>
        <K.Row title="With a badge" about="And a button." warn="Something is wrong here." icon="mic"><K.Button label="Change" onPress={nothing} /></K.Row>
        <K.Row title="With chips" below={<><K.Chip label="English" on onPress={nothing} /><K.Chip label="Hindi" on={false} onPress={nothing} /></>} />
        <K.Row title="Downloading"><K.Progress label="Downloading" done={0.6} /></K.Row>
      </K.Group>
      <K.List title="List">
        <K.Item lead="10:24" title="Call, design review" about="Let's go through the onboarding first." onPress={nothing} />
        <K.Item lead="09:10" title="Interview" about="So how did you start?" onPress={nothing} />
      </K.List>
      <K.Card><K.Text strong>A card</K.Text><K.Wave bars={BARS} alive /></K.Card>
      <K.Note action={<K.Button label="Download" onPress={nothing} />}>English needs a one-time download.</K.Note>
      <K.Note tone="alert">The microphone gave only silence.</K.Note>
      <K.Banner title="Hold the keys and" italic="speak" about="Let go, and it's typed." picture={picture}><K.Button label="Change" onPress={nothing} /></K.Banner>
      <K.Steps all={["Languages", "Microphone", "Try it"]} at={1} />
      <K.Empty title="Nothing here yet" about="Recordings are kept on this device only." picture={{ light: picture, dark: picture }} />
      <K.Stack across wrap>{(Object.keys(icons) as IconName[]).map((n) => <K.Icon key={n} name={n} />)}</K.Stack>
      {open && <K.Dialog title="A dialog" onClose={() => setOpen(false)}><K.Field label="When I say" value={text} onChange={setText} focus /><K.Stack across gap="s"><K.Button label="Save" kind="main" onPress={() => setOpen(false)} /><K.Button label="Cancel" onPress={() => setOpen(false)} /></K.Stack></K.Dialog>}
    </K.Stack>
  );
}
