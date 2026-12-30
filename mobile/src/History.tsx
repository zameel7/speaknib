import { useState } from "react";
import { Pressable, View } from "react-native";
import Speaknib from "../modules/speaknib";
import { useMemory } from "./memory";
import { sized } from "./size";
import { Body, Card, Label, s, SmallKey, Title, useColors } from "./ui";

const DAY = 86_400_000;

/** What was dictated, and how much. Only for people who turned it on. */
export function History() {
  const [settings] = useMemory("settings");
  const [said, , refresh] = useMemory("said");
  const [stats] = useMemory("stats");
  const [open, setOpen] = useState<number | null>(null);
  if (!settings.keep) return null;
  // the time to type as many words, at 36 a minute, less the time it took to say them
  const saved = Math.round(stats.words / 36 - stats.seconds / 60);
  return (
    <>
      {stats.words > 0 && (
        <>
          <View style={t.stats}>
            <Stat n={stats.words.toLocaleString()} what="words" />
            <Stat n={String(Math.round((stats.words * 60) / Math.max(1, stats.seconds)))} what="a minute" />
            <Stat n={String(stats.streak)} what={stats.streak === 1 ? "day" : "days in a row"} />
          </View>
          <Card>
            <View style={s.row}>
              <Label style={s.fill}>your week</Label>
              {saved > 0 && <Label>{saved < 60 ? `${saved} min saved` : `${(saved / 60).toFixed(1)} hours saved`}</Label>}
            </View>
            <Week days={stats.days} />
          </Card>
        </>
      )}
      <Label style={t.head}>{said.length ? "what you said, only on this device" : "What you dictate will be listed here, only on this device."}</Label>
      {said.map((x) => (
        <Pressable key={x.at} accessibilityRole="button" accessibilityState={{ expanded: open === x.at }} onPress={() => setOpen(open === x.at ? null : x.at)}>
          <Card>
            <Label>{when(x.at)}</Label>
            <Body lines={open === x.at ? undefined : 3} style={s.smallText}>{x.text}</Body>
            {open === x.at && (
              <View style={[s.chips, t.keys]}>
                <SmallKey label="Copy" onPress={() => { Speaknib.copy(x.text); setOpen(null); }} />
                <SmallKey label="Delete" onPress={() => { Speaknib.forget(x.at); refresh(); }} />
              </View>
            )}
          </Card>
        </Pressable>
      ))}
    </>
  );
}

function when(at: number) {
  const then = new Date(at);
  const today = new Date().toDateString() === then.toDateString();
  return then.toLocaleString([], today ? { hour: "numeric", minute: "2-digit" } : { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

function Stat({ n, what }: { n: string; what: string }) {
  const c = useColors();
  return (
    <View accessible style={[t.stat, { backgroundColor: c.sand }]}>
      <Title size={28} lines={1}>{n}</Title>
      <Label>{what}</Label>
    </View>
  );
}

/** Words a day, up to today. */
function Week({ days }: { days: Record<string, number> }) {
  const c = useColors();
  const [now] = useState(() => Date.now());
  const today = Math.floor((now - new Date(now).getTimezoneOffset() * 60_000) / DAY);
  const week = Array.from({ length: 7 }, (_, i) => today - 6 + i);
  const most = Math.max(1, ...week.map((d) => days[d] ?? 0));
  return (
    <View style={t.week}>
      {week.map((d) => {
        const n = days[d] ?? 0;
        const name = (weekday: "short" | "long") => new Date(d * DAY).toLocaleDateString([], { weekday, timeZone: "UTC" });
        return (
          <View key={d} style={t.day} accessible accessibilityLabel={`${name("long")}, ${n} words`}>
            <View style={t.column}><View style={[t.bar, { height: `${n ? Math.max(18, (n / most) * 100) : 9}%`, backgroundColor: !n ? c.line : d === today ? c.tones[2] : c.tones[1] }]} /></View>
            <Label color={d === today ? c.ink : c.soft} style={t.name}>{name("short")}</Label>
          </View>
        );
      })}
    </View>
  );
}

const t = sized({
  stats: { flexDirection: "row", gap: 10 },
  stat: { flex: 1, borderRadius: 20, padding: 14 },
  week: { flexDirection: "row", marginTop: 14 },
  day: { flex: 1, alignItems: "center", gap: 6 },
  column: { height: 64, justifyContent: "flex-end" },
  bar: { width: 14, borderRadius: 7 },
  name: { fontSize: 11 },
  head: { marginTop: 10 },
  keys: { marginTop: 12 },
});
