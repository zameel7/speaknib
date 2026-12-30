import type { ReactNode } from "react";
import type { IconName } from "./icons";
import type { Color, Size, Space } from "./tokens";

/** What `import picture from "x.jpg"` gives in a browser, or `require("x.jpg")` on a phone. */
export type Picture = string | number;
/** A drawing with nothing behind it: dark lines for the light look, light lines for the dark one. */
export type Drawing = { light: Picture; dark: Picture };
type With = { children?: ReactNode };
type Press = { label: string; disabled?: boolean; onPress: () => void };

/** The props of each component. */
export type Props = {
  /** Things under each other, or `across`. `fill` takes the room that is left. */
  Stack: With & { gap?: Space; across?: boolean; wrap?: boolean; between?: boolean; fill?: boolean };
  /** `display`, `title` and `heading` are headings to screen readers. `heading` and `display` are in Gabarito. */
  Text: With & { size?: Size; color?: Color; strong?: boolean; lines?: number; select?: boolean };
  Icon: { name: IconName; size?: number; color?: Color };
  /** The nib, with the name beside it unless `mark`. */
  Logo: { size?: number; mark?: boolean };
  /** `main`: the one thing to do here. `danger`: can't be undone. `hint` is what a screen reader says instead of the label. */
  Button: Press & { kind?: "main" | "quiet" | "danger"; big?: boolean; icon?: IconName; hint?: string };
  IconButton: Press & { icon: IconName };
  /** The least of the things to do here. */
  Link: Press & { icon?: IconName; hint?: string };
  /** One of several to choose from. */
  Chip: Press & { on: boolean };
  /** Something in a set that can be taken out of it. */
  Tag: { label: string; onRemove?: () => void; removeLabel?: string };
  Switch: { label: string; on: boolean; onChange: (on: boolean) => void };
  /** `label` is above the field, or only read out if `quiet`. */
  Field: { label: string; quiet?: boolean; value: string; onChange: (to: string) => void; placeholder?: string; rows?: number; icon?: IconName; focus?: boolean; onSubmit?: () => void };
  Card: With & { tone?: "sand" | "card" | "key"; gap?: Space };
  /** A card of `Row`s with lines between them. */
  Group: With & { title?: string };
  Row: With & { title: string; about?: string; /** Under the text, such as a few `Chip`s. */ below?: ReactNode; warn?: string; icon?: IconName };
  /** A box of `Item`s under a small title. */
  List: With & { title?: string };
  Item: { title: string; about?: string; lead?: string; onPress: () => void; hint?: string };
  /** Something to know or to do, before the rest. */
  Note: With & { action?: ReactNode; tone?: "key" | "alert" };
  /** What a page is about, beside a drawing. */
  /** `italic` is the end of the title, in italics. */
  Banner: With & { title: string; italic?: string; about?: string; picture: Drawing };
  Empty: With & { title: string; about?: string; picture?: Drawing };
  /** 0 to 1, or nothing when it can't be known. */
  Progress: { label: string; done?: number };
  /** The voice: `bars` from 0 to 1, each in three layers. */
  Wave: { bars: number[]; height?: number; /** Ripples by itself; `bars` say how high. Still for people who asked for less motion. */ alive?: boolean };
  /** The steps of a setup. */
  Steps: { all: string[]; at: number };
  /** Over the page: a box on a computer, a sheet from below on a phone. */
  Dialog: With & { title: string; onClose: () => void };
};
export type Kit = { [K in keyof Props]: (props: Props[K]) => ReactNode };
