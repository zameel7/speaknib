/** How the `Wave` moves, on every platform. Its three tones follow each other, so it ripples like ink in water. */
export const LAYERS = ["wave1", "wave2", "wave3"] as const;
const PART = [1, 0.7, 0.4];

/** How high tone `n` of bar `i` stands, from 0 to 1. `t` is in seconds; without it the wave is still. */
export function rise(v: number, i: number, n: number, t?: number) {
  if (t === undefined) return v * PART[n];
  const at = t - n * 0.14;
  const ripple = Math.sin(at * 3.1 - i * 0.62) * 0.55 + Math.sin(at * 5.3 + i * 1.7) * 0.3;
  // swells and rests, as speech does
  const breath = 0.8 + 0.2 * Math.sin(at * 1.3);
  return Math.min(1, v * PART[n] * breath * (1 + ripple * 0.62));
}

/** One step from what is shown to what is heard: up at once, down slowly. `dt` is in seconds. */
export const ease = (from: number, to: number, dt: number) => from + (to - from) * (1 - Math.exp(-dt * (to > from ? 18 : 6)));
