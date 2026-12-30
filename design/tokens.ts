/** Every color, letter and measure of Speaknib, once. 70% white and ink, 20% sky, 10% amber. */
export const light = {
  /** Behind everything. */
  ground: "#edf3fb",
  /** The page. */
  paper: "#ffffff",
  /** Fields, and cards that stand out. */
  card: "#ffffff",
  /** Quiet cards and buttons, and their pressed state. */
  sand: "#f0f3f7",
  press: "#dfe6ef",
  line: "#dbe1ea",
  ink: "#1d2433",
  soft: "#565d6b",
  /** The main button is sky with an edge of ink, and goes down when pressed. */
  main: "#d3e3f6",
  onMain: "#1d2433",
  edge: "#1d2433",
  /** What is chosen. */
  key: "#d3e3f6",
  onKey: "#1d2433",
  /** The same sky over a large area. */
  stage: "#d3e3f6",
  accent: "#2f5f9e",
  /** Only for small things that should be seen first. */
  amber: "#ffb627",
  alert: "#b52a18",
  onAlert: "#ffffff",
  /** The three layers of the wave, from the outside in. */
  wave1: "#e3edf9",
  wave2: "#a9c8ec",
  wave3: "#2f5f9e",
};
export type Color = keyof typeof light;
export const dark: Record<Color, string> = {
  ground: "#0c0d0f", paper: "#121212", card: "#1c1c1c", sand: "#1e2126", press: "#2f353e", line: "#2e3137",
  ink: "#f2f2f2", soft: "#a8acb3", main: "#d3e3f6", onMain: "#1d2433", edge: "#000000", key: "#22354d", onKey: "#e3edf9", stage: "#22354d", accent: "#7fb0ea",
  amber: "#ffb627", alert: "#ff8f7d", onAlert: "#2a0f07", wave1: "#22354d", wave2: "#4a76ab", wave3: "#b9d6f7",
};
/** On a picture, in both modes. */
export const onPicture = "#ffffff";
export const night = "#101b2b";

/** A color for each of six speakers: light, dark. */
export const speakers = [["#2f5f9e", "#b9d6f7"], ["#925800", "#ffc45a"], ["#1c6e4c", "#7ad3a8"], ["#a3305f", "#ff9fc3"], ["#13677a", "#7fd0de"], ["#a2401f", "#ffac8c"]] as const;

export const font = { serif: "Newsreader", sans: "Atkinson Hyperlegible Next" };
export const weight = { normal: 400, medium: 500, strong: 600 } as const;
/** Size and line height: on a computer, and on a phone, which is read at arm's length and touched. */
export const type = {
  display: { desk: [44, 47], phone: [38, 42] },
  title: { desk: [25, 31], phone: [30, 35] },
  heading: { desk: [29, 33], phone: [27, 31] },
  body: { desk: [15, 22], phone: [17, 24] },
  small: { desk: [14, 20], phone: [16, 22] },
  label: { desk: [12, 18], phone: [13, 18] },
} as const;
export type Size = keyof typeof type;

export const space = { xs: 4, s: 8, m: 14, l: 22, xl: 36 } as const;
export type Space = keyof typeof space;
export const radius = { control: 9, field: 11, card: 18, sheet: 22, round: 999 } as const;
/** The least height of what is pressed. */
export const touch = { desk: 36, phone: 48 } as const;
