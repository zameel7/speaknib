import { useState } from "react";
import { KeyboardAvoidingView, Modal, PermissionsAndroid, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Speaknib, { type Entry } from "../modules/speaknib";
import { useMemory } from "./memory";
import { IOS } from "./setup";
import { sized } from "./size";
import { BigKey, Body, Card, Field, Icon, INK, Label, Link, s, SKY, SmallKey, Title, useColors } from "./ui";

/** Asks for the contacts, reads their names once, and says what went wrong. */
export async function readContacts() {
  if (!IOS) {
    const answer = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.READ_CONTACTS);
    if (answer !== PermissionsAndroid.RESULTS.GRANTED) return "Speaknib may not read your contacts. You can allow it in the phone's settings.";
  }
  const n = await Speaknib.readContacts();
  return n === null ? "Speaknib may not read your contacts. You can allow it in Settings." : n === 0 ? "There are no names in your contacts." : "";
}

/** The dictionary, or the snippets. */
export function Words({ snippets }: { snippets: boolean }) {
  const c = useColors();
  const [all, setAll] = useMemory("words");
  const [editing, setEditing] = useState<Entry | "new" | null>(null);
  const mine = all.filter((e) => e.snippet === snippets);
  return (
    <>
      <Title size={36}>{snippets ? "Snippets" : "Dictionary"}</Title>
      <Body color={c.soft}>{snippets ? "Say a few words, and Speaknib types something longer." : "Names and words that Speaknib should spell your way."}</Body>
      {mine.length > 0 ? (
        <View style={[w.list, { borderColor: c.line, backgroundColor: c.card }]}>
          {mine.map((e, i) => (
            <Pressable key={`${e.write}\n${e.heard}`} accessibilityRole="button" accessibilityHint="Change or delete" onPress={() => setEditing(e)} style={({ pressed }) => [w.line, i > 0 && { borderTopWidth: 1, borderColor: c.line }, pressed && s.dim]}>
              {snippets && <Label>{`“${e.heard}”`}</Label>}
              <Body lines={2}>{e.write}</Body>
              {!snippets && e.heard !== "" && <Label>{`instead of ${e.heard}`}</Label>}
            </Pressable>
          ))}
        </View>
      ) : (
        <Card quiet>
          <Body color={c.soft} style={s.smallText}>{snippets ? "For example, say “my address” and get your whole address, or “sign off” for the end of your mails." : "Add names of people, places and products. When you say something that sounds like one of them, Speaknib writes it your way."}</Body>
        </Card>
      )}
      <Pressable accessibilityRole="button" onPress={() => setEditing("new")} style={({ pressed }) => [w.add, { borderColor: c.edge }, pressed && s.dim]}>
        <Icon name="plus" color={INK} size={20} />
        <Body bold color={INK}>{snippets ? "New snippet" : "New word"}</Body>
      </Pressable>
      {!snippets && <Contacts />}
      {editing && (
        <Editor
          old={editing === "new" ? null : editing}
          snippets={snippets}
          close={() => setEditing(null)}
          save={(e) => {
            const rest = all.filter((o) => o !== editing && !(o.snippet === snippets && o.write === e?.write && o.heard === e?.heard));
            setAll(e ? [e, ...rest] : rest);
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

function Contacts() {
  const c = useColors();
  const [names, setNames, refresh] = useMemory("names");
  const [problem, setProblem] = useState("");
  const read = () => readContacts().catch((e) => String(e.message ?? e)).then((wrong) => {
    setProblem(wrong);
    refresh();
  });
  return (
    <Card>
      <Label>names from your contacts</Label>
      <Body style={[s.smallText, w.under]}>{names.length ? `${names.length} names, kept on this device.` : "Not used. If you want, Speaknib reads the names once, and nothing else, so that it can spell them right. They stay on this device."}</Body>
      {problem !== "" && <Body color={c.alert} style={[s.smallText, w.under]}>{problem}</Body>}
      <View style={[s.chips, w.under]}>
        <SmallKey label={names.length ? "Read again" : "Use them"} onPress={read} />
        {names.length > 0 && <SmallKey label="Forget them" onPress={() => setNames([])} />}
      </View>
    </Card>
  );
}

function Editor(p: { old: Entry | null; snippets: boolean; close: () => void; save: (e: Entry | null) => void }) {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const [write, setWrite] = useState(p.old?.write ?? "");
  const [heard, setHeard] = useState(p.old?.heard ?? "");
  const says = <Field autoFocus={p.snippets} accessibilityLabel={p.snippets ? "When I say" : "Instead of"} placeholder={p.snippets ? "When I say" : "Instead of (optional)"} value={heard} onChangeText={setHeard} />;
  const writes = <Field autoFocus={!p.snippets} multiline={p.snippets} accessibilityLabel={p.snippets ? "Type this" : "Write it like this"} placeholder={p.snippets ? "Type this" : "Write it like this"} value={write} onChangeText={setWrite} style={p.snippets && w.long} />;
  return (
    <Modal transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={p.close}>
      <KeyboardAvoidingView behavior="padding" style={s.fill}>
        <Pressable accessibilityLabel="Close" onPress={p.close} style={[s.fill, w.behind]} />
        <View style={[w.sheet, { backgroundColor: c.page }]}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[w.form, { paddingBottom: inset.bottom + 16 }]}>
            <Title size={28}>{p.old ? "Change it" : p.snippets ? "New snippet" : "New word"}</Title>
            {p.snippets ? <>{says}{writes}</> : <>{writes}{says}</>}
            <BigKey label="Save" disabled={!write.trim() || (p.snippets && !heard.trim())} onPress={() => p.save({ write: write.trim(), heard: heard.trim(), snippet: p.snippets })} />
            <View style={w.last}>
              {p.old && <Link label="Delete" onPress={() => p.save(null)} />}
              <Link label="Cancel" onPress={p.close} />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const w = sized({
  list: { borderWidth: 1, borderRadius: 22, overflow: "hidden" },
  line: { minHeight: 56, justifyContent: "center", paddingHorizontal: 18, paddingVertical: 9 },
  add: { flexDirection: "row", gap: 10, alignItems: "center", justifyContent: "center", minHeight: 52, borderRadius: 26, borderWidth: 1.5, backgroundColor: SKY },
  under: { marginTop: 10 },
  behind: { backgroundColor: "#00000066" },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, width: "100%", maxWidth: 560, alignSelf: "center", flexShrink: 1 },
  form: { padding: 22, gap: 12 },
  long: { minHeight: 96, textAlignVertical: "top" },
  last: { flexDirection: "row", justifyContent: "center" },
});
