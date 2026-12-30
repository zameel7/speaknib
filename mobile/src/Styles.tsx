import { useState } from "react";
import { Pressable, View } from "react-native";
import type { Kind, Style } from "../modules/speaknib";
import { useMemory } from "./memory";
import { IOS } from "./setup";
import { sized } from "./size";
import { Body, s, SmallKey, Tick, Title, useColors } from "./ui";

const KINDS: { id: Kind; name: string; apps: string }[] = [
  { id: "chat", name: "Chats", apps: "WhatsApp, Telegram, Messages and other chats" },
  { id: "work", name: "Work", apps: "Slack, Teams, Notion and the like" },
  { id: "mail", name: "Mail", apps: "Gmail, Outlook and other mail" },
  { id: "other", name: "Other", apps: "every other app" },
];

const STYLES: { id: Style; name: string; hint: string; sample: string }[] = [
  { id: "formal", name: "Formal", hint: "Capitals and punctuation", sample: "Hey, are you free for lunch tomorrow? Let's do 12 if that works for you." },
  { id: "casual", name: "Casual", hint: "No full stop at the end", sample: "Hey, are you free for lunch tomorrow? Let's do 12 if that works for you" },
  { id: "low", name: "Very casual", hint: "No capitals either", sample: "hey, are you free for lunch tomorrow? let's do 12 if that works for you" },
];

/** How it writes. Android tells which app the words go to; iOS doesn't, so there is one style there. */
export function Styles() {
  const c = useColors();
  const [settings, change] = useMemory("settings");
  const [kind, setKind] = useState<Kind>(IOS ? "other" : "chat");
  return (
    <>
      <Title size={36}>Your style</Title>
      {IOS ? <Body color={c.soft}>How Speaknib writes what you say, in every app.</Body> : (
        <>
          <View style={s.chips}>{KINDS.map((k) => <SmallKey key={k.id} label={k.name} on={k.id === kind} onPress={() => setKind(k.id)} />)}</View>
          <Body color={c.soft}>{`For ${KINDS.find((k) => k.id === kind)?.apps}.`}</Body>
        </>
      )}
      {STYLES.map((x) => {
        const on = settings[kind] === x.id;
        const ink = on ? c.onKey : c.ink;
        return (
          <Pressable key={x.id} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => change({ ...settings, [kind]: x.id })} style={({ pressed }) => [t.style, { backgroundColor: on ? c.key : c.card, borderColor: on ? c.edge : c.line }, pressed && s.dim]}>
            <View style={s.row}><Body bold color={ink} style={s.fill}>{x.name}</Body>{on && <Tick color={c.onKey} />}</View>
            <Body color={on ? c.onKey : c.soft} style={s.smallText}>{x.hint}</Body>
            <Body color={ink} style={[s.smallText, t.sample]}>{x.sample}</Body>
          </Pressable>
        );
      })}
    </>
  );
}

const t = sized({
  style: { borderWidth: 1.5, borderRadius: 22, padding: 18 },
  sample: { marginTop: 10 },
});
