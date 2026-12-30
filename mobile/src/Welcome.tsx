import { useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, BackHandler, Keyboard, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Speaknib from "../modules/speaknib";
import { Demo } from "./Demo";
import { Downloads } from "./Downloads";
import { Languages, likely, spoken, type Choice } from "./Languages";
import { IOS, type Setup } from "./setup";
import { sized } from "./size";
import { BigKey, Body, Field, IconKey, Label, Link, Point, Progress, s, SmallKey, Title, useColors, useStill } from "./ui";
import { Wave } from "./Wave";

const STEPS = ["hello", "how", "language", "microphone", "button", "try"] as const;
type Step = (typeof STEPS)[number];

/** First run: what it does, the languages, the microphone, the voice button, and one real sentence. */
export function Welcome(p: Setup & { /** Asked for in the settings. */ again: boolean }) {
  const c = useColors();
  const still = useStill();
  const inset = useSafeAreaInsets();
  // Android may close the app while the person is in its settings: go on with the first step not done yet
  const [step, setStep] = useState<Step>(() => (p.language && !p.again ? (p.button ? "try" : "microphone") : "hello"));
  const [chosen, setChosen] = useState<Choice[]>(() => {
    const mine = spoken(p);
    return mine.length ? mine : [likely()[0]];
  });
  const [written, setWritten] = useState("");
  const [typing, setTyping] = useState(false);
  const at = STEPS.indexOf(step);
  const go = (to: number) => setStep(STEPS[Math.max(0, Math.min(STEPS.length - 1, to))]);
  const next = () => go(at + 1);

  const [enter] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (still) return;
    enter.setValue(0);
    Animated.spring(enter, { toValue: 1, speed: 14, bounciness: 3, useNativeDriver: true }).start();
  }, [step, written, still, enter]);

  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (at > 0) setStep(STEPS[at - 1]);
      return at > 0;
    });
    const up = Keyboard.addListener("keyboardDidShow", () => setTyping(true));
    const down = Keyboard.addListener("keyboardDidHide", () => setTyping(false));
    return () => {
      back.remove();
      up.remove();
      down.remove();
    };
  }, [at]);

  // coming back from the settings with the button on: nothing left to do here
  const wasOn = useRef(p.button);
  useEffect(() => {
    if (p.button && !wasOn.current) setStep((now) => (now === "button" ? "try" : now));
    wasOn.current = p.button;
  }, [p.button]);

  const finish = (text: string) => {
    setWritten(text);
    Keyboard.dismiss();
    AccessibilityInfo.announceForAccessibility("Your first sentence is typed.");
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={[s.fill, { backgroundColor: c.page }]}>
      <View style={[w.page, { paddingTop: inset.top + 8, paddingBottom: typing ? 8 : inset.bottom + 10 }]}>
        <View style={w.top}>
          {at > 0 && <View style={w.back}><IconKey icon="back" label="Back" onPress={() => go(at - 1)} /></View>}
          <View style={w.steps} accessible accessibilityLabel={`Step ${at + 1} of ${STEPS.length}`}>
            {STEPS.map((x, i) => <Progress key={x} done={i <= at ? 1 : 0} style={s.fill} />)}
          </View>
        </View>
        {at > STEPS.indexOf("language") && !typing && (p.progress || p.error) ? <View style={w.loading}><Downloads setup={p} /></View> : null}
        <Animated.View style={[s.fill, { opacity: enter, transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [36, 0] }) }] }]}>
          {step === "hello" && <Hello next={next} />}
          {step === "how" && <How next={next} />}
          {step === "language" && (
            <>
              <Title>What will you speak?</Title>
              <Body color={c.soft} style={w.lead}>Choose every language you speak, and Speaknib hears which one it is. They download once, then work without internet.</Body>
              <Languages
                chosen={chosen}
                downloaded={p.downloaded}
                busy={p.progress !== null}
                onChange={setChosen}
                next="Next"
                onNext={() => {
                  p.speak(chosen);
                  next();
                }}
              />
            </>
          )}
          {step === "microphone" && <Microphone allowed={p.allowed} allow={p.allow} next={next} />}
          {step === "button" && (IOS ? <KeyboardStep on={p.button} next={next} /> : <VoiceButton on={p.button} next={next} />)}
          {step === "try" && <Try setup={p} written={written} onWritten={finish} />}
        </Animated.View>
      </View>
    </KeyboardAvoidingView>
  );
}

function Foot({ children }: { children: ReactNode }) {
  return <View style={w.foot}>{children}</View>;
}

function Hello({ next }: { next: () => void }) {
  const c = useColors();
  return (
    <>
      <ScrollView style={[w.hero, { backgroundColor: c.hero }]} contentContainerStyle={w.heroPage}>
        <Title size={40} color={c.onHero}>{"Talk, and\nSpeaknib types\nin every app"}</Title>
        <Wave bars={13} tones={c.tones} style={w.heroWave} />
        <Label color={c.onHero}>no login, no servers</Label>
        <Body color={c.onHero} style={w.heroText}>{`Your voice becomes text on this ${Platform.OS === "ios" ? (Platform.isPad ? "iPad" : "iPhone") : "phone"}. Nothing you say leaves it.`}</Body>
      </ScrollView>
      <Foot><BigKey label="Next" onPress={next} /></Foot>
    </>
  );
}

function How({ next }: { next: () => void }) {
  const c = useColors();
  return (
    <>
      <ScrollView contentContainerStyle={w.grow} showsVerticalScrollIndicator={false}>
        <Title style={s.center}>How it works</Title>
        <Body color={c.soft} style={[w.lead, s.center]}>{IOS ? "Use it in any app, with the Speaknib keyboard" : "Use it in any app, with the button above your keyboard"}</Body>
        <Demo />
      </ScrollView>
      <Foot><BigKey label="Set it up" onPress={next} /></Foot>
    </>
  );
}

function Microphone({ allowed, allow, next }: { allowed: boolean; allow: () => void; next: () => void }) {
  const c = useColors();
  const level = useRef(0);
  const [heard, setHeard] = useState(false);
  useEffect(() => {
    if (!allowed) return;
    let loud = 0;
    const on = Speaknib.addListener("onLevel", (e) => {
      level.current = Math.min(1, e.level * 3.5);
      // about a third of a second of voice, so that a knock on the table does not count
      if (e.level > 0.06 && ++loud === 8) setHeard(true);
    });
    Speaknib.listen();
    return () => {
      Speaknib.stopListening();
      on.remove();
    };
  }, [allowed]);
  return (
    <>
      <Title>{!allowed ? "Let Speaknib hear you" : heard ? "Speaknib can hear you" : "Say something"}</Title>
      <Body color={c.soft} style={w.lead}>
        {!allowed
          ? IOS ? "It writes down only what you say while you use its yellow button." : "It listens only while you hold the voice button, or between two taps on it."
          : heard ? "Your microphone works. Nothing is recorded here." : "Watch the wave: it follows your voice."}
      </Body>
      <View style={w.middle}><Wave key={String(allowed)} bars={13} tones={c.pageTones} level={allowed ? level : undefined} style={w.bigWave} /></View>
      <Foot>
        {allowed ? <BigKey label={heard ? "Next" : "Continue anyway"} onPress={next} /> : (
          <>
            <BigKey label={IOS ? "Continue" : "Allow the microphone"} onPress={allow} />
            {!IOS && <Link label="Not now" onPress={next} />}
          </>
        )}
      </Foot>
    </>
  );
}

function On({ title, text, next }: { title: string; text: string; next: () => void }) {
  const c = useColors();
  return (
    <>
      <Title>{title}</Title>
      <Body color={c.soft} style={w.lead}>{text}</Body>
      <View style={w.middle}><Wave bars={13} tones={c.pageTones} style={w.bigWave} /></View>
      <Foot><BigKey label="Next" onPress={next} /></Foot>
    </>
  );
}

function KeyboardStep({ on, next }: { on: boolean; next: () => void }) {
  if (on) return <On title="The keyboard is on" text="In any app, hold the globe key and choose Speaknib." next={next} />;
  return (
    <>
      <ScrollView style={s.fill} showsVerticalScrollIndicator={false}>
        <Title>Add the keyboard</Title>
        <View style={w.list}>
          <Body>1. In the settings that open, tap this</Body><Mock text="Keyboards" />
          <Body>2. Turn it on</Body><Mock text="Speaknib" on />
        </View>
        <Label style={w.why}>what it can and can’t do</Label>
        <View style={w.points}>
          <Point>It types the words that Speaknib heard.</Point>
          <Point>It doesn’t need Full Access, so leave that off.</Point>
          <Point>What you type with it isn’t saved or sent anywhere.</Point>
        </View>
      </ScrollView>
      <Foot>
        <BigKey label="Open settings" onPress={() => Speaknib.openButtonSettings()} />
        <Link label="Not now" onPress={next} />
      </Foot>
    </>
  );
}

function VoiceButton({ on, next }: { on: boolean; next: () => void }) {
  const c = useColors();
  const [help, setHelp] = useState(false);
  const newer = Number(Platform.Version) >= 33;
  if (on) return <On title="The voice button is on" text="It shows up whenever you type, and stays away from password boxes." next={next} />;
  return (
    <>
      <ScrollView style={s.fill} showsVerticalScrollIndicator={false}>
        <Title>Let Speaknib type in your other apps</Title>
        <View style={w.list}>
          <Body>1. Open this. Some phones call it Installed apps</Body><Mock text="Downloaded apps" />
          <Body>2. Tap this one</Body><Mock text="Speaknib voice button" />
          <Body>3. Turn it on, and allow it</Body><Mock text="On" on />
        </View>
        <Label style={w.why}>what this access is for</Label>
        <View style={w.points}>
          <Point>Speaknib uses Android’s accessibility access to see when a keyboard is open, so that the button can stand above it.</Point>
          <Point>It reads the text next to your cursor, only to put your words there, and which app you are in, only to write in the style you chose for it.</Point>
          <Point>It isn’t used in password boxes. Nothing it sees is saved or sent anywhere.</Point>
        </View>
        {newer && !help && <Link label="Android says it's restricted?" onPress={() => setHelp(true)} />}
        {newer && help && (
          <View style={w.help}>
            <Body color={c.soft} style={s.smallText}>Android does this with apps from outside the Play Store. Open App info, tap the three dots at the top, choose Allow restricted settings, then come back and try again.</Body>
            <SmallKey label="Open App info" onPress={() => Speaknib.openAppInfo()} />
          </View>
        )}
      </ScrollView>
      <Foot>
        <BigKey label="Agree and open settings" onPress={() => Speaknib.openButtonSettings()} />
        <Link label="Not now" onPress={next} />
      </Foot>
    </>
  );
}

/** A row as it looks in the phone's settings. */
function Mock({ text, on }: { text: string; on?: boolean }) {
  const c = useColors();
  return (
    <View style={[w.mock, { backgroundColor: c.sand }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Body bold style={s.smallText}>{text}</Body>
      {on && <View style={w.switch}><View style={w.knob} /></View>}
    </View>
  );
}

function Try({ setup: p, written, onWritten }: { setup: Setup; written: string; onWritten: (text: string) => void }) {
  const c = useColors();
  const [text, setText] = useState("");
  const able = p.allowed && p.button && p.language;
  const { listening, setListening } = p;
  useEffect(() => {
    if (IOS && able && !listening) setListening(true);
    // once: the person may turn it off
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [able]);
  const missing = !p.allowed ? "the microphone" : !p.button ? (IOS ? "the keyboard" : "the voice button") : !p.language && p.progress === null ? "a language" : null;
  const start = () => p.setWelcomed(true);
  if (written || missing)
    return (
      <>
        <ScrollView contentContainerStyle={w.ready}>
          <Wave bars={13} tones={c.pageTones} style={w.readyWave} />
          <Title size={42} style={s.center}>{written ? "You're all set" : "Almost there"}</Title>
          <Body color={c.soft} style={[s.center, w.narrow]}>
            {missing ? `You skipped ${missing}. You can set it up on the next screen.` : IOS ? "You just wrote this by talking. Before you dictate in other apps, tap Start listening in Speaknib." : "You just wrote this by talking. It works the same in WhatsApp, Gmail, and anywhere else you type."}
          </Body>
          {written !== "" && <Body style={[s.center, w.quote]}>{`“${written}”`}</Body>}
        </ScrollView>
        <Foot><BigKey label="Start using Speaknib" onPress={start} /></Foot>
      </>
    );
  return (
    <>
      <ScrollView style={s.fill} keyboardShouldPersistTaps="handled">
        <Title>Give it a try</Title>
        <Body color={c.soft} style={w.lead}>
          {!p.language ? "You can try it as soon as your language is here." : IOS ? "Tap the box, hold the globe key and choose Speaknib. Then hold its yellow button while you talk." : "Tap the box, then hold the yellow button while you talk. For long talks, tap it once and tap again when you're done."}
        </Body>
        <View style={[w.message, { borderColor: c.line, backgroundColor: c.card }]}>
          <View style={[w.messageTop, { backgroundColor: c.sand }]}><Label>message to a friend</Label></View>
          <Field
            multiline
            editable={p.language}
            value={text}
            placeholder="Tap here"
            onChangeText={(now) => {
              // several words at once: spoken, not typed
              const spokenNow = now.length > text.length && now.slice(text.length).trim().includes(" ");
              setText(now);
              if (spokenNow) onWritten(now.trim());
            }}
            style={w.messageText}
          />
        </View>
      </ScrollView>
      <Foot><Link label="Skip" onPress={start} /></Foot>
    </>
  );
}

const w = sized({
  page: { flex: 1, paddingHorizontal: 22, width: "100%", maxWidth: 560, alignSelf: "center" },
  top: { flexDirection: "row", alignItems: "center", minHeight: 48, marginBottom: 10 },
  back: { marginLeft: -14 },
  steps: { flex: 1, flexDirection: "row", gap: 6 },
  loading: { marginBottom: 18 },
  lead: { marginTop: 8, marginBottom: 16 },
  foot: { paddingTop: 12 },
  grow: { flexGrow: 1 },
  hero: { flex: 1, borderRadius: 30 },
  heroPage: { flexGrow: 1, padding: 26 },
  heroWave: { flex: 1, minHeight: 150, maxHeight: 340, marginVertical: 18 },
  heroText: { marginTop: 6 },
  middle: { flex: 1, alignItems: "center", justifyContent: "center" },
  bigWave: { width: "86%", height: 210 },
  list: { marginTop: 16, gap: 9 },
  mock: { marginLeft: 20, marginRight: 30, minHeight: 50, borderRadius: 14, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  switch: { width: 40, height: 22, borderRadius: 11, backgroundColor: "#3f8f5b", alignItems: "flex-end", justifyContent: "center", paddingHorizontal: 3 },
  knob: { width: 16, height: 16, borderRadius: 8, backgroundColor: "#ffffff" },
  why: { marginTop: 22, marginBottom: 12 },
  points: { gap: 12, paddingBottom: 8 },
  help: { gap: 12, alignItems: "flex-start", paddingVertical: 12 },
  message: { borderWidth: 1.5, borderRadius: 24, overflow: "hidden" },
  messageTop: { paddingHorizontal: 18, paddingVertical: 11 },
  messageText: { minHeight: 118, borderWidth: 0, textAlignVertical: "top", fontSize: 18, lineHeight: 26 },
  ready: { flexGrow: 1, justifyContent: "center", alignItems: "center", gap: 14 },
  readyWave: { width: "80%", height: 170 },
  narrow: { maxWidth: 330 },
  quote: { fontSize: 20, lineHeight: 28, marginTop: 6 },
});
