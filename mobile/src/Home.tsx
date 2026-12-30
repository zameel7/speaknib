import { useEffect, useState } from "react";
import { BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import app from "../app.json";
import Speaknib from "../modules/speaknib";
import { Downloads } from "./Downloads";
import { History } from "./History";
import { Languages, megabytes, spoken } from "./Languages";
import { useMemory } from "./memory";
import { IOS, type Setup } from "./setup";
import { sized } from "./size";
import { Styles } from "./Styles";
import { BigKey, Body, Card, Field, Icon, IconKey, INK, Label, s, SKY, SmallKey, Title, Toggle, useColors } from "./ui";
import { Wave } from "./Wave";
import { Words } from "./Words";

const TABS = [["home", "Home"], ["words", "Dictionary"], ["style", "Style"], ["snippets", "Snippets"]] as const;
type Page = (typeof TABS)[number][0] | "settings" | "languages";

export function Home(p: Setup) {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const [page, setPage] = useState<Page>("home");
  const [from, setFrom] = useState<Page>("home");
  const back = () => setPage(page === "languages" ? from : "home");
  useEffect(() => {
    const on = BackHandler.addEventListener("hardwareBackPress", () => {
      if (page === "home") return false;
      setPage(page === "languages" ? from : "home");
      return true;
    });
    return () => on.remove();
  }, [page, from]);
  const choose = () => {
    setFrom(page);
    setPage("languages");
  };

  if (page === "languages") return <Choosing setup={p} back={back} />;
  return (
    <KeyboardAvoidingView behavior="padding" style={[s.fill, { backgroundColor: c.page }]}>
      <ScrollView key={page} style={s.fill} contentContainerStyle={[h.page, { paddingTop: inset.top + 22, paddingBottom: page === "settings" ? inset.bottom + 40 : 24 }]} keyboardShouldPersistTaps="handled">
        {page === "home" && <Main setup={p} settings={() => setPage("settings")} choose={choose} />}
        {(page === "words" || page === "snippets") && <Words snippets={page === "snippets"} />}
        {page === "style" && <Styles />}
        {page === "settings" && <Settings setup={p} back={back} choose={choose} />}
      </ScrollView>
      {page !== "settings" && (
        <View style={[h.tabs, { borderColor: c.line, paddingBottom: inset.bottom + 6 }]}>
          {TABS.map(([id, name]) => (
            <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: id === page }} onPress={() => setPage(id)} style={h.tab}>
              <View style={[h.pill, { backgroundColor: id === page ? SKY : "transparent" }]}><Icon name={id} size={20} color={id === page ? INK : c.soft} /></View>
              <Label color={id === page ? c.ink : c.soft} style={h.name}>{name}</Label>
            </Pressable>
          ))}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

function Main({ setup: p, settings, choose }: { setup: Setup; settings: () => void; choose: () => void }) {
  const c = useColors();
  const mine = spoken(p).filter((l) => p.downloaded.includes(l.model.file)).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <View style={h.head}>
        <Title size={36} style={s.fill}>{"Talk anywhere\nyou can type"}</Title>
        <IconKey icon="settings" label="Settings" onPress={settings} />
      </View>
      <Downloads setup={p} />
      {!p.allowed ? (
        <Notice title="The microphone is off" text={IOS ? "Speaknib uses it only while you have listening turned on." : "Speaknib uses it only while you hold the voice button, or between two taps on it."} action={IOS ? "Continue" : "Allow it"} onPress={p.allow} />
      ) : !p.button ? (
        <ButtonOff />
      ) : p.resting ? (
        <Notice title="The voice button is hidden" text="It comes back by itself after 10 minutes." action="Bring it back" onPress={() => { Speaknib.rest(false); p.refresh(); }} />
      ) : !p.language ? (
        p.progress === null && <Notice title="No language yet" text="Choose the languages you speak. Each is a download of 30 to 40 MB, once. Then it works offline." action="Choose" onPress={choose} />
      ) : (
        <View style={[h.hero, { backgroundColor: c.hero }]}>
          <Wave bars={21} tones={c.tones} style={h.wave} />
          <Body bold color={c.onHero}>{!IOS ? "Ready, even offline" : p.listening ? "Listening is on" : "Start before you dictate"}</Body>
          <Body color={c.onHero}>
            {!IOS
              ? "Open any app and tap a text box. Then hold the yellow button while you talk, or tap it to start and stop."
              : p.listening
                ? "Go to any app, hold the globe key and choose Speaknib, then hold its yellow button while you talk. Listening ends 10 minutes after the last time you dictate."
                : "iPhone and iPad give keyboards no microphone, so this app listens for the Speaknib keyboard. Until you use its yellow button, what it hears is thrown away at once."}
          </Body>
          {IOS && <View style={h.start}><BigKey label={p.listening ? "Stop listening" : "Start listening"} onPress={() => p.setListening(!p.listening)} /></View>}
        </View>
      )}
      {mine.length > 1 && (
        <Card>
          <Label>speaking now</Label>
          <View style={[s.chips, h.under]}>
            <SmallKey label="Any of them" on={p.auto} onPress={p.detect} />
            {mine.map((l) => <SmallKey key={l.lang} label={l.name} on={!p.auto && l.lang === p.lang} onPress={() => p.choose(l)} />)}
          </View>
          <Body color={c.soft} style={[s.smallText, h.under]}>{p.auto ? "Speaknib hears which one you speak. If it gets short sentences wrong, choose one." : "The letters next to the yellow button switch language too."}</Body>
        </Card>
      )}
      <Card>
        <Label>try it here</Label>
        <Field multiline placeholder={IOS ? "Tap here, then choose the Speaknib keyboard" : "Tap here, then hold the yellow button"} style={h.try} />
      </Card>
      <History />
    </>
  );
}

function Notice(p: { title: string; text: string; action: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Card quiet style={h.notice}>
      <Body bold>{p.title}</Body>
      <Body color={c.soft} style={s.smallText}>{p.text}</Body>
      <View style={h.start}><BigKey label={p.action} onPress={p.onPress} /></View>
    </Card>
  );
}

function ButtonOff() {
  const c = useColors();
  if (IOS) return <Notice title="The keyboard is off" text="In the settings that open, tap Keyboards and turn on Speaknib. It doesn't need Full Access." action="Open settings" onPress={() => Speaknib.openButtonSettings()} />;
  return (
    <>
      <Notice
        title="The voice button is off"
        text="Speaknib uses Android's accessibility access to see when a keyboard is open, to read the text next to your cursor, to type your words there, and to see which app you are in, so that it writes in the style you chose for it. It is not used in password boxes. Nothing it sees is saved or sent anywhere."
        action="Agree and open settings"
        onPress={() => Speaknib.openButtonSettings()}
      />
      <View style={h.help}>
        <Body color={c.soft} style={s.smallText}>
          In the settings, open Speaknib voice button (on some phones under Installed apps or Downloaded apps) and turn it on.
          {Number(Platform.Version) >= 33 && " If Android says the setting is restricted: open App info, tap the three dots at the top, choose Allow restricted settings, then try again."}
        </Body>
        {Number(Platform.Version) >= 33 && <SmallKey label="Open App info" onPress={() => Speaknib.openAppInfo()} />}
      </View>
    </>
  );
}

function Settings({ setup: p, back, choose }: { setup: Setup; back: () => void; choose: () => void }) {
  const c = useColors();
  const [settings, change] = useMemory("settings");
  const button = (size: number, opacity: number) => {
    Speaknib.setButton(size, opacity);
    p.refresh();
  };
  const near = (a: number | undefined, b: number) => Math.abs((a ?? 1) - b) < 0.01;
  return (
    <>
      <View style={[s.row, h.settings]}>
        <IconKey icon="back" label="Back" onPress={back} />
        <Title>Settings</Title>
      </View>
      <Card>
        <Label>languages</Label>
        {spoken(p).map((l) => (
          <View key={l.lang} style={h.line}>
            <Body style={s.fill}>{l.name}</Body>
            <Label>{p.downloaded.includes(l.model.file) ? `downloaded, ${megabytes(l.model.size)}` : "not downloaded"}</Label>
          </View>
        ))}
        <View style={[s.chips, h.under]}><SmallKey label="Change" onPress={choose} /></View>
      </Card>
      <Card>
        <Label>{IOS ? "keyboard and microphone" : "voice button and microphone"}</Label>
        <View style={h.line}><Body style={s.fill}>{IOS ? "Keyboard" : "Voice button"}</Body><Label>{p.button ? "on" : "off"}</Label></View>
        <View style={h.line}><Body style={s.fill}>Microphone</Body><Label>{p.allowed ? "allowed" : "off"}</Label></View>
        <View style={[s.chips, h.under]}>
          <SmallKey label="Open settings" onPress={() => Speaknib.openButtonSettings()} />
          {!IOS && <SmallKey label="App info" onPress={() => Speaknib.openAppInfo()} />}
        </View>
      </Card>
      {!IOS && (
        <Card>
          <Label>size of the button</Label>
          <View style={[s.chips, h.under]}>{([["Small", 0.78], ["Medium", 0.9], ["Large", 1], ["Larger", 1.2]] as const).map(([name, v]) => <SmallKey key={name} label={name} on={near(p.size, v)} onPress={() => button(v, p.opacity ?? 1)} />)}</View>
          <Label style={h.next}>see-through while you type</Label>
          <View style={[s.chips, h.under]}>{([["No", 1], ["A little", 0.7], ["A lot", 0.4]] as const).map(([name, v]) => <SmallKey key={name} label={name} on={near(p.opacity, v)} onPress={() => button(p.size ?? 1, v)} />)}</View>
          <Body color={c.soft} style={[s.smallText, h.under]}>Drag the button to move it, or to the top of the screen to hide it for 10 minutes.</Body>
          <View style={[s.chips, h.under]}><SmallKey label={p.resting ? "Bring it back" : "Hide it for 10 minutes"} onPress={() => { Speaknib.rest(!p.resting); p.refresh(); }} /></View>
        </Card>
      )}
      <Card>
        <Toggle label="Keep a history" hint="What you dictate and how much, on the home page. Only on this device. Turning it off deletes it." on={settings.keep} onChange={(keep) => change({ ...settings, keep })} />
      </Card>
      <Card>
        <Label>privacy</Label>
        <Body style={[s.smallText, h.under]}>Your voice, your words and your names stay on this device. There is no login and there are no servers. Speaknib goes online only to download a language from Hugging Face.</Body>
      </Card>
      <View style={s.chips}><SmallKey label="Show the welcome again" onPress={() => p.setWelcomed(false)} /></View>
      <Body color={c.soft} style={s.smallText}>{`Speaknib ${app.expo.version}. Free and open source, Apache 2.0. Speech engine: tinyasr. With ideas, design and code by Rabeeh T A.`}</Body>
    </>
  );
}

function Choosing({ setup: p, back }: { setup: Setup; back: () => void }) {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const [chosen, setChosen] = useState(() => spoken(p));
  return (
    <KeyboardAvoidingView behavior="padding" style={[s.fill, { backgroundColor: c.page }]}>
      <View style={[s.fill, h.narrow, { paddingTop: inset.top + 22, paddingBottom: inset.bottom + 12 }]}>
        <View style={[s.row, h.settings]}>
          <IconKey icon="back" label="Back" onPress={back} />
          <Title>Languages</Title>
        </View>
        <Body color={c.soft} style={h.lead}>With several, Speaknib hears which one you speak.</Body>
        <Languages
          chosen={chosen}
          downloaded={p.downloaded}
          busy={p.progress !== null}
          onChange={setChosen}
          next="Done"
          onNext={() => {
            p.speak(chosen);
            back();
          }}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const h = sized({
  page: { paddingHorizontal: 22, gap: 12, width: "100%", maxWidth: 560, alignSelf: "center" },
  narrow: { paddingHorizontal: 22, width: "100%", maxWidth: 560, alignSelf: "center" },
  head: { flexDirection: "row", alignItems: "flex-start", marginBottom: 8 },
  settings: { marginLeft: -14, marginBottom: 6 },
  lead: { marginBottom: 14 },
  hero: { borderRadius: 26, padding: 20, gap: 4 },
  wave: { height: 84, marginBottom: 10 },
  start: { marginTop: 14 },
  notice: { gap: 4 },
  help: { gap: 12, alignItems: "flex-start", paddingHorizontal: 4, paddingBottom: 4 },
  under: { marginTop: 10 },
  next: { marginTop: 16 },
  tabs: { flexDirection: "row", borderTopWidth: 1, paddingTop: 8, width: "100%", maxWidth: 560, alignSelf: "center" },
  tab: { flex: 1, alignItems: "center", gap: 2, minHeight: 50 },
  pill: { borderRadius: 16, overflow: "hidden", paddingHorizontal: 18, paddingVertical: 6 },
  name: { fontSize: 12, lineHeight: 17 },
  line: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 10 },
  try: { minHeight: 104, borderWidth: 0, paddingHorizontal: 0, paddingBottom: 0, textAlignVertical: "top", lineHeight: 24 },
});
