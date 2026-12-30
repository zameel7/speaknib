import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { IOS } from "./setup";
import { sized, z } from "./size";
import { AMBER, Body, INK, Label, Nib, SKY, Tick, useStill } from "./ui";
import { Wave } from "./Wave";

const SAY = ["Running", "ten", "minutes", "late,", "save", "me", "a", "seat!"];
const TONES = ["#b4cfee", "#6f9dd3", INK];

/** A chat in which the voice button plays itself: hold, talk, let go. It floats on Android, and is part of the keyboard on iPhone. */
export function Demo() {
  const still = useStill();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (still) return;
    const id = setInterval(() => setTick((n) => (n + 1) % 30), 280);
    return () => clearInterval(id);
  }, [still]);
  const at = still ? 12 : tick;
  const talking = at >= 5 && at < 17;
  const typed = at >= 18;
  const words = SAY.slice(0, Math.max(0, at - 6)).join(" ");
  const level = useRef(0);
  useEffect(() => {
    level.current = at >= 6 && at < 15 ? 0.35 + 0.6 * Math.abs(Math.sin(at * 2.3)) : 0;
  }, [at]);

  const button = (
    <View style={d.row}>
      <Label color="#b9d6f7" style={d.hint}>{at < 4 ? "hold the button" : talking ? "talk" : typed ? "it's typed" : ""}</Label>
      {talking && (
        <View style={[d.slab, d.pill]}>
          <Wave bars={11} tones={TONES} level={level} style={d.wave} />
        </View>
      )}
      <View style={[d.slab, d.nib, (at === 4 || talking) && d.held]}>{typed && at < 21 ? <Tick color={INK} size={22} /> : <Nib size={28} on={AMBER} />}</View>
    </View>
  );
  return (
    <View style={d.phone} accessible accessibilityLabel="Hold the button, talk, and let go. Your words are typed.">
      <View style={d.theirs}><Body color="#f2f2f2" style={d.text}>Are you on your way?</Body></View>
      <View style={d.space} />
      <View style={d.above}>{talking && words !== "" && !IOS && <View style={d.live}><Body color={INK} style={d.text}>{words}</Body></View>}</View>
      {!IOS && button}
      <View style={d.box}><Body color={typed || (IOS && words !== "") ? "#f2f2f2" : "#a8a8a8"} style={d.text}>{typed ? SAY.join(" ") : "Message"}</Body></View>
      <View style={d.keys}>
        {IOS && button}
        {[10, 9, 7].map((n) => (
          <View key={n} style={[d.keyRow, { paddingHorizontal: z((10 - n) * 13) }]}>{Array.from({ length: n }, (_, i) => <View key={i} style={d.key} />)}</View>
        ))}
      </View>
    </View>
  );
}

const d = sized({
  phone: { flex: 1, minHeight: 330, borderRadius: 30, backgroundColor: INK, padding: 18, overflow: "hidden" },
  theirs: { alignSelf: "flex-start", backgroundColor: "#343e54", borderRadius: 18, paddingHorizontal: 16, paddingVertical: 10 },
  text: { fontSize: 16, lineHeight: 22 },
  space: { flex: 1 },
  above: { minHeight: 62, justifyContent: "flex-end", alignItems: "flex-end", marginBottom: 8 },
  live: { maxWidth: 270, backgroundColor: "#ffffff", borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 56, marginBottom: 10 },
  hint: { flex: 1 },
  slab: { height: 50, borderWidth: 1.5, borderColor: "#0b0e15", borderBottomWidth: 4, alignItems: "center", justifyContent: "center" },
  pill: { width: 116, borderRadius: 25, backgroundColor: SKY },
  wave: { width: 88, height: 34 },
  nib: { width: 52, borderRadius: 17, backgroundColor: AMBER },
  held: { transform: [{ scale: 0.92 }], backgroundColor: "#e09a0c" },
  box: { minHeight: 50, borderRadius: 25, backgroundColor: "#343e54", justifyContent: "center", paddingHorizontal: 18, paddingVertical: 11 },
  keys: { marginTop: 12, gap: 6 },
  keyRow: { flexDirection: "row", gap: 5 },
  key: { flex: 1, height: 28, borderRadius: 6, backgroundColor: "#2b3448" },
});
