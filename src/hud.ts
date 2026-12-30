import { listen } from "@tauri-apps/api/event";
import names from "../src-tauri/names.json";

type Hud =
  | { type: "listening" | "handsfree" | "finishing" | "typed" | "cancelled" }
  | { type: "level"; value: number }
  | { type: "text" | "note" | "language" | "switched"; value: string };

const el = (id: string) => document.getElementById(id)!;
const hud = el("hud"), label = el("label"), language = el("language"), eye = el("eye"), text = el("text").firstElementChild!;
const canvas = el("wave") as HTMLCanvasElement, ctx = canvas.getContext("2d")!;

const BARS = 22;
let bars: number[] = [], level = 0, since = 0, mode = "idle", frame = 0, last = 0;

function set(next: string) {
  // restarts the entrance only when the pill comes back, not between its states
  mode = next;
  hud.className = next;
}

function draw(now: number) {
  frame = requestAnimationFrame(draw);
  const working = mode === "finishing";
  if (now - last > 55) {
    last = now;
    bars.push(level);
    if (bars.length > BARS) bars.shift();
    level *= 0.6;
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#d3e3f6";
  for (let i = 0; i < BARS; i++) {
    const v = working ? 0.12 + 0.2 * Math.max(0, Math.sin(now / 130 - i * 0.55)) : (bars[i] ?? 0);
    const h = 6 + 48 * v;
    ctx.globalAlpha = working ? 0.75 : 0.35 + (0.65 * (i + 1)) / BARS;
    ctx.beginPath();
    ctx.roundRect(i * 12 + 2, (canvas.height - h) / 2, 6, h, 3);
    ctx.fill();
  }
  if (mode === "listening") label.textContent = time(now);
}

const time = (now: number) => {
  const s = Math.max(0, Math.floor((now - since) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const named = (code: string) => (names as Record<string, string>)[code] ?? code;

function run(on: boolean) {
  cancelAnimationFrame(frame);
  if (on) frame = requestAnimationFrame(draw);
}

function begin(next: "listening" | "handsfree") {
  if (mode !== "listening" && mode !== "handsfree") {
    bars = Array(BARS).fill(0);
    text.textContent = "";
    since = performance.now();
    run(true);
  }
  set(next);
  if (next === "handsfree") label.textContent = "Tap to finish, Esc to cancel";
}

listen<Hud>("hud", ({ payload: h }) => {
  switch (h.type) {
    case "listening":
    case "handsfree":
      begin(h.type);
      break;
    case "language":
      language.textContent = h.value === "auto" ? "Detecting" : named(h.value);
      break;
    case "switched":
      set("switched");
      label.textContent = h.value === "auto" ? "Detect language" : named(h.value);
      run(false);
      break;
    case "level":
      // speech sits around 0.05 to 0.3 of full scale: the root spreads that over the height
      level = Math.max(level, Math.min(1, Math.sqrt(h.value) * 1.35));
      eye.setAttribute("r", String(50 + 60 * level));
      break;
    case "text":
      if (mode === "listening" || mode === "handsfree" || mode === "finishing") text.textContent = h.value;
      break;
    case "finishing":
      set("finishing");
      label.textContent = "Writing";
      break;
    case "typed":
    case "cancelled":
      set(h.type);
      label.textContent = h.type === "typed" ? "Typed" : "Cancelled";
      run(false);
      break;
    case "note":
      set("note");
      label.textContent = h.value;
      run(false);
  }
});
