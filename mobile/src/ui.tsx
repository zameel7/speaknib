import { useEffect, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Image, Pressable, Text, TextInput, useColorScheme, View, type ImageStyle, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { sized, z } from "./size";

// The layout is Rabeeh T A's, from his Speaknib for Android. White and ink, with amber for what matters, as on the website.
export const AMBER = "#ffb627";
export const INK = "#1a1a1a";
const light = {
  page: "#ffffff", ink: INK, soft: "#595959", line: "#dcdcd8", card: "#ffffff", sand: "#f4f4f2", alert: "#b52a18",
  /** The main key. */ main: INK, onMain: "#ffffff",
  /** What is chosen. */ key: "#ffe6b3", onKey: INK, edge: INK,
  hero: AMBER, onHero: INK, tones: ["#ecece8", AMBER, INK], tick: INK,
};
const dark: typeof light = {
  page: "#121212", ink: "#f2f2f2", soft: "#a8a8a8", line: "#303030", card: "#1c1c1c", sand: "#262626", alert: "#ff8f7d",
  main: "#f2f2f2", onMain: INK, key: "#45350f", onKey: "#ffe6b3", edge: AMBER,
  hero: "#2b2417", onHero: "#fff3d9", tones: ["#2c2c2c", AMBER, "#f2f2f2"], tick: AMBER,
};
export const useColors = () => (useColorScheme() === "dark" ? dark : light);

const BODY = "Atkinson Hyperlegible Next";
export const font = {
  head: { fontFamily: "Gabarito", fontWeight: "600" } as TextStyle,
  mono: { fontFamily: "Space Mono" } as TextStyle,
  body: { fontFamily: BODY, fontWeight: "400" } as TextStyle,
  bold: { fontFamily: BODY, fontWeight: "600" } as TextStyle,
};

/** Whether the phone is set to remove animations. */
export function useStill() {
  const [still, setStill] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill);
    const on = AccessibilityInfo.addEventListener("reduceMotionChanged", setStill);
    return () => on.remove();
  }, []);
  return still;
}

type Words = { children: ReactNode; color?: string; style?: StyleProp<TextStyle>; lines?: number };

export function Title({ children, color, size = 34, style, lines }: Words & { size?: number }) {
  const c = useColors();
  return <Text accessibilityRole="header" numberOfLines={lines} style={[font.head, { fontSize: z(size), lineHeight: z(size * 1.12), letterSpacing: z(size * -0.015), color: color ?? c.ink }, style]}>{children}</Text>;
}

export function Body({ children, color, style, bold, lines }: Words & { bold?: boolean }) {
  const c = useColors();
  return <Text numberOfLines={lines} style={[bold ? font.bold : font.body, { fontSize: z(17), lineHeight: z(24), color: color ?? c.ink }, style]}>{children}</Text>;
}

export function Label({ children, color, style }: Words) {
  const c = useColors();
  return <Text style={[font.mono, { fontSize: z(13), lineHeight: z(19), color: color ?? c.soft }, style]}>{children}</Text>;
}

/** The main thing to do on a page: a key that gives way a little when pressed. */
export function BigKey(p: { label: string; disabled?: boolean; onPress: () => void }) {
  const c = useColors();
  const [size] = useState(() => new Animated.Value(1));
  const move = (to: number) => Animated.timing(size, { toValue: to, duration: 90, useNativeDriver: true }).start();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: p.disabled }} disabled={p.disabled} onPress={p.onPress} onPressIn={() => move(0.97)} onPressOut={() => move(1)} style={[s.big, p.disabled && s.dim]}>
      <Animated.View style={[s.key, { backgroundColor: c.main, transform: [{ scale: size }] }]}>
        <Body bold color={c.onMain} style={s.center}>{p.label}</Body>
      </Animated.View>
    </Pressable>
  );
}

/** A quieter key. */
export function SmallKey(p: { label: string; on?: boolean; disabled?: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: p.on, disabled: p.disabled }} disabled={p.disabled} onPress={p.onPress} style={({ pressed }) => [s.small, { backgroundColor: p.on ? c.key : c.sand, borderColor: p.on ? c.edge : "transparent" }, (pressed || p.disabled) && s.dim]}>
      <Body color={p.on ? c.onKey : c.ink} style={s.smallText}>{p.label}</Body>
    </Pressable>
  );
}

export function Link(p: { label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" onPress={p.onPress} style={s.link}>
      <Body color={c.soft} style={s.smallText}>{p.label}</Body>
    </Pressable>
  );
}

export function Card({ children, style, quiet }: { children: ReactNode; style?: StyleProp<ViewStyle>; quiet?: boolean }) {
  const c = useColors();
  return <View style={[s.card, { backgroundColor: quiet ? c.sand : c.card, borderColor: c.line }, style]}>{children}</View>;
}

export function Field({ style, ...p }: TextInputProps) {
  const c = useColors();
  return <TextInput placeholderTextColor={c.soft} selectionColor={AMBER} cursorColor={c.tick} {...p} style={[font.body, s.field, { color: c.ink, backgroundColor: c.card, borderColor: c.line }, style]} />;
}

/** On or off, with what it means under it. */
export function Toggle(p: { label: string; hint?: string; on: boolean; onChange: (on: boolean) => void }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: p.on }} onPress={() => p.onChange(!p.on)} style={s.toggle}>
      <View style={s.fill}>
        <Body>{p.label}</Body>
        {p.hint && <Body color={c.soft} style={s.smallText}>{p.hint}</Body>}
      </View>
      <View style={[s.switch, { backgroundColor: p.on ? c.tick : c.sand, borderColor: p.on ? c.tick : c.soft, alignItems: p.on ? "flex-end" : "flex-start" }]}>
        <View style={[s.knob, { backgroundColor: p.on ? c.page : c.soft }]} />
      </View>
    </Pressable>
  );
}

/** 0 to 1. */
export function Progress({ done, style }: { done: number; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View style={[s.track, { backgroundColor: c.line }, style]}>
      <View style={[s.bar, { width: `${Math.max(0, Math.min(1, done)) * 100}%` }]} />
    </View>
  );
}

export function Tick({ color, size = 18 }: { color: string; size?: number }) {
  return (
    <Svg width={z(size)} height={z(size)} viewBox="0 0 24 24">
      <Path d="M2 13l7.2 7L22.5 5" stroke={color} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

export function Point({ children }: { children: string }) {
  const c = useColors();
  return (
    <View style={s.point}>
      <View style={s.pointTick}><Tick color={c.tick} /></View>
      <Body style={[s.fill, s.smallText]}>{children}</Body>
    </View>
  );
}

const ICONS = { back: "M15 4l-8 8 8 8", cross: "M6 6l12 12M18 6L6 18", settings: "M3 7.5h10M19 7.5h2M3 16.5h2M11 16.5h10", plus: "M12 4v16M4 12h16", home: "M4 10.5v3M8 7v10M12 3.5v17M16 7v10M20 10.5v3", words: "M6 3h12a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2zM8.5 8.5h7M8.5 13h4.5", style: "M2.5 5h13M9 5v15M14 12h8M18 12v8", snippets: "M5 3l10.5 13M19 3L8.5 16M6 15.5a2.7 2.7 0 100 5.4 2.7 2.7 0 000-5.4M18 15.5a2.7 2.7 0 100 5.4 2.7 2.7 0 000-5.4" };

export function IconKey(p: { icon: keyof typeof ICONS; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={p.label} onPress={p.onPress} style={s.icon}>
      <Icon name={p.icon} color={c.ink} />
    </Pressable>
  );
}

export function Icon({ name, color, size = 24 }: { name: keyof typeof ICONS; color: string; size?: number }) {
  return (
    <Svg width={z(size)} height={z(size)} viewBox="0 0 24 24">
      <Path d={ICONS[name]} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {name === "settings" && <><Circle cx={16} cy={7.5} r={3} fill={color} /><Circle cx={8} cy={16.5} r={3} fill={color} /></>}
    </Svg>
  );
}

const ART = {
  walk: { light: require("../assets/art/walk.png"), dark: require("../assets/art/walk-dark.png") },
  ride: { light: require("../assets/art/ride.png"), dark: require("../assets/art/ride-dark.png") },
  meet: { light: require("../assets/art/meet.png"), dark: require("../assets/art/meet-dark.png") },
} as const;

/** One of Rabeeh T A's drawings of people with a giant pen. Decoration, so screen readers pass over it. */
export function Art({ name, style }: { name: keyof typeof ART; style?: StyleProp<ImageStyle> }) {
  const look = useColorScheme() === "dark" ? "dark" : "light";
  return <Image source={ART[name][look]} resizeMode="contain" accessible={false} accessibilityElementsHidden importantForAccessibility="no" style={style} />;
}

/** The nib of the logo. */
export function Nib({ size, on }: { size: number; on: string }) {
  return (
    <Svg width={z(size)} height={z(size)} viewBox="235 232 557 557">
      <Path d="M247 777L557.4 742.5A250 250 0 1 0 281.5 466.6Z" fill={INK} stroke={INK} strokeWidth={24} strokeLinejoin="round" />
      <Path d="M226 798L530 494" stroke={on} strokeWidth={34} />
      <Circle cx={530} cy={494} r={66} fill={on} />
    </Svg>
  );
}

export const s = sized({
  fill: { flex: 1 },
  center: { textAlign: "center" },
  dim: { opacity: 0.5 },
  big: { alignSelf: "stretch" },
  key: { minHeight: 56, borderRadius: 40, alignItems: "center", justifyContent: "center", paddingHorizontal: 18, paddingVertical: 10 },
  small: { minHeight: 48, borderRadius: 24, borderWidth: 1.5, justifyContent: "center", paddingHorizontal: 16, paddingVertical: 8 },
  smallText: { fontSize: 16, lineHeight: 22 },
  link: { minHeight: 48, justifyContent: "center", alignItems: "center", paddingHorizontal: 12 },
  card: { borderWidth: 1, borderRadius: 22, padding: 18 },
  field: { minHeight: 54, borderWidth: 1.5, borderRadius: 18, paddingHorizontal: 18, paddingVertical: 13, fontSize: 17 },
  toggle: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 48 },
  switch: { width: 50, height: 30, borderRadius: 15, borderWidth: 1.5, padding: 4, justifyContent: "center" },
  knob: { width: 19, height: 19, borderRadius: 10 },
  track: { height: 6, borderRadius: 3, overflow: "hidden" },
  bar: { height: 6, borderRadius: 3, backgroundColor: AMBER },
  point: { flexDirection: "row", gap: 12 },
  pointTick: { paddingTop: 3 },
  icon: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
