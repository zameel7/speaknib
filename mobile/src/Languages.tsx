import { useState } from "react";
import { FlatList, I18nManager, Pressable, View } from "react-native";
import catalog from "./generated/catalog.json";
import names from "./generated/names.json";
import type { Setup } from "./setup";
import { sized } from "./size";
import { BigKey, Body, Field, Label, s, Tick, useColors } from "./ui";

export type Model = (typeof catalog.models)[number];
export type Choice = { model: Model; lang: string; name: string };
export const nameOf = (code: string) => (names as Record<string, string>)[code] ?? code;
export const LANGUAGES: Choice[] = catalog.models
  .flatMap((model) => model.langs.map((lang) => ({ model, lang, name: nameOf(lang) })))
  // Bengali comes in a model of its own and in a shared one: the first is enough
  .filter((l, i, all) => all.findIndex((o) => o.lang === l.lang) === i)
  .sort((a, b) => a.name.localeCompare(b.name));

export const megabytes = (bytes: number) => `${Math.round(bytes / 1e6)} MB`;

/** The person's languages, starting with the one in use. */
export const spoken = (p: Pick<Setup, "languages" | "lang">): Choice[] =>
  [...p.languages].sort((a, b) => Number(b.lang === p.lang) - Number(a.lang === p.lang)).flatMap((l) => LANGUAGES.find((x) => x.lang === l.lang) ?? []);

/** The phone's own language first, then widely spoken ones. */
export function likely(): Choice[] {
  const phone = (I18nManager.getConstants().localeIdentifier ?? "en").split(/[-_]/)[0];
  return [phone, "en", "ml", "hi", "ar", "es", "fr", "pt", "de"]
    .map((code) => LANGUAGES.find((l) => l.lang === code) ?? LANGUAGES.find((l) => l.lang.startsWith(`${code}-`)))
    .filter((l, i, all): l is Choice => l !== undefined && all.indexOf(l) === i)
    .slice(0, 7);
}

/** Every language, to choose one or more from, and the key that downloads them. */
export function Languages(p: { chosen: Choice[]; downloaded: string[]; busy: boolean; onChange: (all: Choice[]) => void; next: string; onNext: () => void }) {
  const c = useColors();
  const [find, setFind] = useState("");
  // what is chosen already comes first, and the order stays while choosing
  const [all] = useState(() => [...new Set([...p.chosen, ...likely(), ...LANGUAGES])]);
  const shown = all.filter((l) => l.name.toLowerCase().includes(find.trim().toLowerCase()));
  const missing = [...new Set(p.chosen.map((l) => l.model))].filter((m) => !p.downloaded.includes(m.file));
  return (
    <>
      <Field accessibilityLabel="Search languages" autoCorrect={false} placeholder="Search languages" value={find} onChangeText={setFind} />
      <FlatList
        data={shown}
        style={l.list}
        contentContainerStyle={l.rows}
        keyExtractor={(x) => x.lang}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={<Body color={c.soft} style={l.none}>No language with that name.</Body>}
        renderItem={({ item }) => {
          const on = p.chosen.includes(item);
          return (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on, disabled: p.busy }}
              disabled={p.busy}
              onPress={() => p.onChange(on ? p.chosen.filter((x) => x !== item) : [...p.chosen, item])}
              style={({ pressed }) => [l.row, { backgroundColor: on ? c.key : c.card, borderColor: on ? c.edge : c.line }, pressed && s.dim]}
            >
              <Body color={on ? c.onKey : c.ink} style={s.fill}>{item.name}</Body>
              <Label color={on ? c.onKey : c.soft}>{p.downloaded.includes(item.model.file) ? "downloaded" : megabytes(item.model.size)}</Label>
              {on && <Tick color={c.onKey} />}
            </Pressable>
          );
        }}
      />
      <View style={l.foot}>
        <BigKey
          label={p.busy ? "Downloading" : !p.chosen.length ? "Choose a language" : missing.length ? `Download, ${megabytes(missing.reduce((sum, m) => sum + m.size, 0))}` : p.next}
          disabled={p.busy || !p.chosen.length}
          onPress={p.onNext}
        />
      </View>
    </>
  );
}

const l = sized({
  list: { flex: 1, marginTop: 12, borderRadius: 18 },
  rows: { gap: 8, paddingBottom: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 54, borderWidth: 1.5, borderRadius: 18, paddingHorizontal: 18, paddingVertical: 11 },
  none: { padding: 18 },
  foot: { paddingTop: 12 },
});
