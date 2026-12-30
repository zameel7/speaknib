import { View } from "react-native";
import { spoken } from "./Languages";
import type { Setup } from "./setup";
import { Body, Card, Label, Progress, SmallKey, useColors } from "./ui";

/** The language on its way, or what stopped it. Nothing when there is neither. */
export function Downloads({ setup: p }: { setup: Setup }) {
  const c = useColors();
  if (p.progress)
    return (
      <Card>
        <Body bold lines={1}>{p.progress.name}</Body>
        <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(p.progress.done * 100) }}>
          <Label style={{ marginTop: 2, marginBottom: 10 }}>{`downloading, ${Math.round(p.progress.done * 100)}%${p.progress.more ? `, then ${p.progress.more} more` : ""}`}</Label>
          <Progress done={p.progress.done} />
        </View>
      </Card>
    );
  if (!p.error) return null;
  const mine = spoken(p);
  const missing = mine.some((l) => !p.downloaded.includes(l.model.file));
  return (
    <Card style={{ gap: 12, alignItems: "flex-start" }}>
      <Body color={c.alert}>{p.error}</Body>
      {missing && <SmallKey label="Try again" onPress={() => p.speak(mine)} />}
    </Card>
  );
}
