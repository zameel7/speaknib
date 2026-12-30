import { useEffect, useRef, useState, type RefObject } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useStill } from "./ui";

const REACH = [1, 0.76, 0.46];
const RISE = [26, 13, 7];
const FALL = [11, 5, 2.4];
/** Seconds between two pictures: it runs for as long as a page is open. */
const FRAME = 1 / 32;

/**
 * The voice: bars in three tones around a middle line. The dark ones follow the voice, the paler ones follow later and
 * fall slower, like an echo. Without a level it breathes by itself. Drawn by Rabeeh T A for his Speaknib for Android.
 */
export function Wave({ bars, tones, level, style }: { bars: number; tones: string[]; /** 0 to 1. */ level?: RefObject<number>; style?: StyleProp<ViewStyle> }) {
  const still = useStill();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [, draw] = useState(0);
  const now = useRef({ time: 0, echo: [0, 0, 0] }).current;

  useEffect(() => {
    if (still && !level) return;
    let last = 0;
    let id = requestAnimationFrame(function frame(t) {
      id = requestAnimationFrame(frame);
      const dt = last ? Math.min(0.1, (t - last) / 1000) : FRAME;
      if (dt < FRAME) return;
      last = t;
      if (!still) now.time += dt;
      const to = level?.current ?? 0;
      now.echo = now.echo.map((v, i) => v + (to - v) * (1 - Math.exp(-dt * (to > v ? RISE : FALL)[i])));
      draw((n) => n + 1);
    });
    return () => cancelAnimationFrame(id);
  }, [still, level, now]);

  const step = size.width / bars;
  const width = step * 0.56;
  const middle = size.height / 2;
  return (
    <View style={style} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onLayout={(e) => setSize(e.nativeEvent.layout)}>
      {size.width > 0 && (
        <Svg width={size.width} height={size.height}>
          {tones.map((color, tone) => (
            <Path
              key={tone}
              stroke={color}
              strokeWidth={width}
              strokeLinecap="round"
              d={Array.from({ length: bars }, (_, i) => {
                const swell = Math.sin((Math.PI * (i + 0.5)) / bars);
                const bell = swell * (0.55 + 0.45 * swell);
                const v = level ? bell * (0.12 + 0.98 * now.echo[2 - tone] * (0.72 + 0.28 * Math.sin(now.time * 9 + i * 1.9 + tone))) : bell * (0.62 + 0.2 * Math.sin(now.time * 1.7 + i * 0.9 - tone * 0.5));
                // round ends add half a width; a line of no length would not be drawn
                const h = Math.max(0.1, middle * REACH[tone] * Math.min(1, v) - width / 2);
                const x = ((i + 0.5) * step).toFixed(1);
                return `M${x} ${(middle - h).toFixed(1)}V${(middle + h).toFixed(1)}`;
              }).join("")}
            />
          ))}
        </Svg>
      )}
    </View>
  );
}
