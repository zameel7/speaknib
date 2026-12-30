import { Dimensions, StyleSheet } from "react-native";

/** How much larger everything is on a tablet, by the shorter side of the window. Phones, and small windows on a tablet, stay as drawn. */
export function zoom(window = Dimensions.get("window")) {
  const short = Math.min(window.width, window.height);
  return short >= 1000 ? 1.5 : short >= 700 ? 1.3 : 1;
}

/** A length drawn for a phone, as it should be in this window. */
export const z = (length: number) => length * zoom();

const SHARES = ["flex", "flexGrow", "opacity"];

type Drawn = Parameters<typeof StyleSheet.create>[0];

/** StyleSheet.create, with every length as it should be in this window. */
export function sized<const T extends Drawn>(drawn: T): Readonly<T> {
  const made = new Map<number, Readonly<T>>();
  const now = () => {
    const by = zoom();
    const old = made.get(by);
    if (old) return old;
    const larger = Object.entries(drawn).map(([name, style]) => [
      name,
      Object.fromEntries(Object.entries(style as object).map(([k, v]) => [k, typeof v === "number" && !SHARES.includes(k) ? v * by : v])),
    ]);
    const sheet = StyleSheet.create(Object.fromEntries(larger) as T);
    made.set(by, sheet);
    return sheet;
  };
  const styles = {} as Readonly<T>;
  for (const name of Object.keys(drawn)) Object.defineProperty(styles, name, { enumerable: true, get: () => now()[name as keyof T] });
  return styles;
}
