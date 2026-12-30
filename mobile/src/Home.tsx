import { useEffect, useState } from "react";
import { BackHandler, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import app from "../app.json";
import Speaknib from "../modules/speaknib";
import { Downloads } from "./Downloads";
import { Languages, megabytes, spoken } from "./Languages";
import { IOS, type Setup } from "./setup";
import { sized } from "./size";
import { BigKey, Body, Card, Field, IconKey, Label, s, SmallKey, Title, useColors } from "./ui";
import { Wave } from "./Wave";

type Page = "home" | "settings" | "languages";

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
      <ScrollView key={page} contentContainerStyle={[h.page, { paddingTop: inset.top + 22, paddingBottom: inset.bottom + 40 }]} keyboardShouldPersistTaps="handled">
        {page === "home" ? <Main setup={p} settings={() => setPage("settings")} choose={choose} /> : <Settings setup={p} back={back} choose={choose} />}
      </ScrollView>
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
          <View style={[s.chips, h.under]}>{mine.map((l) => <SmallKey key={l.lang} label={l.name} on={l.lang === p.lang} onPress={() => p.choose(l)} />)}</View>
          <Body color={c.soft} style={[s.smallText, h.under]}>{IOS ? "The letters next to the keyboard's yellow button switch language too." : "The letters next to the yellow button switch language too."}</Body>
        </Card>
      )}
      <Card>
        <Label>try it here</Label>
        <Field multiline placeholder={IOS ? "Tap here, then choose the Speaknib keyboard" : "Tap here, then hold the yellow button"} style={h.try} />
      </Card>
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
        text="Speaknib uses Android's accessibility access to see when a keyboard is open, to read the text next to your cursor, and to type your words there. It is not used in password boxes. Nothing it sees is saved or sent anywhere."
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
        {!IOS && <Body color={c.soft} style={[s.smallText, h.under]}>Drag the yellow button to move it.</Body>}
      </Card>
      <Card>
        <Label>privacy</Label>
        <Body style={[s.smallText, h.under]}>Your voice and your words stay on this device. There is no login and there are no servers. Speaknib goes online only to download a language from Hugging Face.</Body>
      </Card>
      <View style={s.chips}><SmallKey label="Show the welcome again" onPress={() => p.setWelcomed(false)} /></View>
      <Body color={c.soft} style={s.smallText}>{`Speaknib ${app.expo.version}. Free and open source, Apache 2.0. Speech engine: tinyasr. Design: Rabeeh T A.`}</Body>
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
        <Body color={c.soft} style={h.lead}>With several, you switch between them with the letters next to the yellow button.</Body>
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
  line: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 10 },
  try: { minHeight: 104, borderWidth: 0, paddingHorizontal: 0, paddingBottom: 0, textAlignVertical: "top", lineHeight: 24 },
});
