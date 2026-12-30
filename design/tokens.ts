/** Every color, letter and measure of Speaknib, once. White and ink, with amber for what matters. No blue. */
export const light = {
  /** Behind everything. */
  ground: "#f4f4f2",
  /** The page. */
  paper: "#ffffff",
  /** Fields, and cards that stand out. */
  card: "#ffffff",
  /** Quiet cards and buttons, and their pressed state. */
  sand: "#f4f4f2",
  press: "#e4e4e0",
  line: "#dcdcd8",
  ink: "#1a1a1a",
  soft: "#595959",
  /** The main button. */
  main: "#1a1a1a",
  onMain: "#ffffff",
  /** What is chosen. */
  key: "#ffe6b3",
  onKey: "#1a1a1a",
  /** Amber over a large area. */
  stage: "#ffb627",
  onStage: "#1a1a1a",
  /** Switches, progress and the field in use. */
  accent: "#1a1a1a",
  amber: "#ffb627",
  alert: "#b52a18",
  onAlert: "#ffffff",
  /** The three layers of the wave, from the outside in. */
  wave1: "#ecece8",
  wave2: "#ffb627",
  wave3: "#1a1a1a",
};
export type Color = keyof typeof light;
export const dark: Record<Color, string> = {
  ground: "#0d0d0d", paper: "#141414", card: "#1c1c1c", sand: "#1f1f1f", press: "#333333", line: "#303030",
  ink: "#f2f2f2", soft: "#adadad", main: "#f2f2f2", onMain: "#1a1a1a", key: "#45350f", onKey: "#ffe6b3", stage: "#2b2417", onStage: "#fff3d9", accent: "#ffb627",
  amber: "#ffb627", alert: "#ff8f7d", onAlert: "#2a0f07", wave1: "#2c2c2c", wave2: "#ffb627", wave3: "#f2f2f2",
};

/** A color for each of six speakers: light, dark. */
export const speakers = [["#925800", "#ffc45a"], ["#1c6e4c", "#7ad3a8"], ["#a3305f", "#ff9fc3"], ["#13677a", "#7fd0de"], ["#a2401f", "#ffac8c"], ["#66650f", "#d3cf6e"]] as const;

export const font = { head: "Gabarito", sans: "Atkinson Hyperlegible Next" };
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
