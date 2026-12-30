/** Line icons on a 24 by 24 grid. `f`: filled, not drawn. */
type Shape = { d: string; f?: true };
const ring = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const box = (x: number, y: number, w: number, h: number, r: number) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
const is = <const T extends Record<string, Shape[]>>(all: T): Record<keyof T, Shape[]> => all;
export const icons = is({
  home: [{ d: box(3.5, 3.5, 7, 7, 1.5) + box(13.5, 3.5, 7, 7, 1.5) + box(3.5, 13.5, 7, 7, 1.5) + box(13.5, 13.5, 7, 7, 1.5) }],
  record: [{ d: ring(12, 12, 8.8) }, { d: ring(12, 12, 3.8), f: true }],
  file: [{ d: "M4 10v4M8 6v12M12 9v6M16 4v16M20 10v4" }],
  transcripts: [{ d: "M6 3.5h8.5L19 8v12.5H6zM9 12h7M9 16h5M14 3.5V8.5h5" }],
  dictionary: [{ d: "M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8.5 8.5h7M8.5 13h4.5" }],
  snippets: [{ d: "M5 3l10.5 13M19 3L8.5 16" + ring(6, 18.2, 2.7) + ring(18, 18.2, 2.7) }],
  languages: [{ d: ring(12, 12, 8.8) + "M3.2 12h17.6M12 3.2c5 5 5 12.6 0 17.6M12 3.2c-5 5-5 12.6 0 17.6" }],
  settings: [{ d: "M4 7h8.8M17.2 7H20M4 17h2.8M11.2 17H20" + ring(15, 7, 2.2) + ring(9, 17, 2.2) }],
  system: [{ d: box(4.5, 5, 15, 10.5, 1.5) + "M2.5 19h19" }],
  search: [{ d: ring(10.8, 10.8, 6.3) + "M15.5 15.5L20 20" }],
  mic: [{ d: box(9, 3, 6, 11, 3) + "M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" }],
  speaker: [{ d: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.7 7.7 0 0 1 0 11" }],
  people: [{ d: ring(8.5, 8.5, 3.5) + "M2.5 19.5c.4-3.5 2.7-5.5 6-5.5s5.6 2 6 5.5M15.5 5.3a3.5 3.5 0 0 1 0 6.4M17.5 14.5c2.3.6 3.7 2.3 4 5" }],
  plus: [{ d: "M12 5v14M5 12h14" }],
  close: [{ d: "M6 6l12 12M18 6L6 18" }],
  check: [{ d: "M5 12.5l4.5 4.5L19 7.5" }],
  back: [{ d: "M14.5 5.5L8 12l6.5 6.5" }],
  copy: [{ d: box(8.5, 8.5, 11.5, 11.5, 2) + "M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5" }],
  bin: [{ d: "M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 13h9.4l.8-13M10 11v5.5M14 11v5.5" }],
  down: [{ d: "M12 4v11M7.5 10.8L12 15.3l4.5-4.5M5 19.5h14" }],
});
export type IconName = keyof typeof icons;
