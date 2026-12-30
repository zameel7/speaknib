import { Fragment, useEffect, useId, useRef, useState } from "react";
import { icons } from "../icons";
import type { Drawing, Kit, Props } from "../kit";
import nib from "../nib.svg";
import { dark, light, radius, space, speakers, type } from "../tokens";
import { ease, LAYERS, rise } from "../wave";
import "./kit.css";

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const px = (name: string, all: Record<string, number>) => Object.entries(all).map(([k, v]) => `--${name}-${k}:${v}px;`).join("");
/** The tokens as CSS variables. Call it once, before drawing. */
export function paint() {
  const css = document.createElement("style");
  css.textContent = `:root{color-scheme:light dark;${Object.entries(light).map(([k, v]) => `--${kebab(k)}:light-dark(${v},${dark[k as keyof typeof dark]});`).join("")}${speakers.map(([a, b], i) => `--speaker-${i}:light-dark(${a},${b});`).join("")}${px("space", space)}${px("radius", radius)}${Object.entries(type).map(([k, { desk: [a, b] }]) => `--${k}:${a}px/${b}px;`).join("")}}`;
  document.head.prepend(css);
}
/** Overrules the computer's own light or dark. */
export function setLook(look: "system" | "light" | "dark") {
  const root = document.documentElement;
  root.style.colorScheme = look === "system" ? "" : look;
  root.dataset.look = look;
}
const cx = (...all: (string | false | undefined)[]) => all.filter(Boolean).join(" ");

export const Stack = ({ gap = "m", across, wrap, between, fill, children }: Props["Stack"]) => (
  <div className={cx("stack", across && "across", wrap && "wrap", between && "between", fill && "fill")} style={{ gap: space[gap] }}>{children}</div>
);

const TAGS = { display: "h1", title: "h1", heading: "h2", body: "p", small: "p", label: "h3" } as const;
export function Text({ size = "body", color, strong, lines, select, children }: Props["Text"]) {
  const Tag = TAGS[size];
  return <Tag dir="auto" className={cx("text", size, strong && "strong", !!lines && "clip", select && "select")} style={{ color: color && `var(--${kebab(color)})`, WebkitLineClamp: lines }}>{children}</Tag>;
}

export const Icon = ({ name, size = 19, color }: Props["Icon"]) => (
  <svg className="icon" viewBox="0 0 24 24" width={size} height={size} style={{ color: color && `var(--${kebab(color)})` }} aria-hidden="true">
    {icons[name].map((s) => <path key={s.d} d={s.d} className={s.f && "full"} />)}
  </svg>
);

export const Logo = ({ size = 29, mark }: Props["Logo"]) => (
  <span className="logo" role="img" aria-label="Speaknib" style={{ fontSize: size * 0.87 }}><img src={nib} alt="" width={size} height={size} />{!mark && "Speaknib"}</span>
);

export const Button = ({ label, kind = "quiet", big, icon, hint, disabled, onPress }: Props["Button"]) => (
  <button type="button" className={cx("button", kind, big && "big")} aria-label={hint} disabled={disabled} onClick={onPress}>{icon && <Icon name={icon} size={17} />}{label}</button>
);
export const IconButton = ({ label, icon, disabled, onPress }: Props["IconButton"]) => (
  <button type="button" className="icon-button" aria-label={label} title={label} disabled={disabled} onClick={onPress}><Icon name={icon} /></button>
);
export const Link = ({ label, icon, hint, disabled, onPress }: Props["Link"]) => (
  <button type="button" className="link" aria-label={hint} disabled={disabled} onClick={onPress}>{icon && <Icon name={icon} size={17} />}{label}</button>
);
export const Chip = ({ label, on, disabled, onPress }: Props["Chip"]) => (
  <button type="button" className="chip" aria-pressed={on} disabled={disabled} onClick={onPress}>{on && <Icon name="check" size={14} />}{label}</button>
);
export const Tag = ({ label, onRemove, removeLabel }: Props["Tag"]) => (
  <span className="tag">{label}{onRemove && <button type="button" aria-label={removeLabel ?? `Remove ${label}`} onClick={onRemove}><Icon name="close" size={14} /></button>}</span>
);
export const Switch = ({ label, on, onChange }: Props["Switch"]) => (
  <button type="button" className="switch" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}><i /></button>
);

export function Field({ label, quiet, value, onChange, placeholder, rows, icon, focus, onSubmit }: Props["Field"]) {
  const id = useId();
  const all = { id, value, placeholder, autoFocus: focus, "data-focus": focus || undefined, "aria-label": quiet ? label : undefined };
  return (
    <div className={cx("field", !!icon && "with-icon")}>
      {!quiet && <label htmlFor={id}>{label}</label>}
      {icon && <Icon name={icon} />}
      {rows ? <textarea {...all} rows={rows} onChange={(e) => onChange(e.target.value)} /> : <input {...all} type="text" onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && onSubmit?.()} />}
    </div>
  );
}

export const Card = ({ tone = "sand", gap = "m", children }: Props["Card"]) => <div className={cx("card", `tone-${tone}`)} style={{ gap: space[gap] }}>{children}</div>;
export const Group = ({ title, children }: Props["Group"]) => <div className="block">{title && <Text size="label">{title}</Text>}<div className="group">{children}</div></div>;
export const Row = ({ title, about, below, warn, icon, children }: Props["Row"]) => (
  <div className="row">
    {icon && <span className="badge"><Icon name={icon} /></span>}
    <div className="what"><b>{title}</b>{about && <p>{about}</p>}{warn && <p className="warn">{warn}</p>}{below && <div className="below">{below}</div>}</div>
    {children && <div className="do">{children}</div>}
  </div>
);
export const List = ({ title, children }: Props["List"]) => <div className="block">{title && <Text size="label">{title}</Text>}<div className="list" role="list">{children}</div></div>;
export const Item = ({ title, about, lead, onPress, hint }: Props["Item"]) => (
  <div role="listitem">
    <button type="button" className="item" title={hint} onClick={onPress}>{lead && <time>{lead}</time>}<span><b dir="auto">{title}</b>{about && <small dir="auto">{about}</small>}</span></button>
  </div>
);
export const Note = ({ tone = "key", action, children }: Props["Note"]) => <div className={cx("note", tone)} role={tone === "alert" ? "alert" : undefined}><div>{children}</div>{action}</div>;
export const Banner = ({ title, italic, about, picture, children }: Props["Banner"]) => (
  <div className="banner" style={{ backgroundImage: `linear-gradient(90deg, rgb(16 27 43 / 0.88), rgb(16 27 43 / 0.55) 55%, rgb(16 27 43 / 0.05)), url(${picture})` }}><h2>{title}{italic && <> <em>{italic}</em></>}</h2>{about && <p>{about}</p>}{children && <div>{children}</div>}</div>
);
/** Both are there, and CSS shows one, so it changes with the look at once. */
export const Art = ({ picture }: { picture: Drawing }) => <><img className="art day" src={String(picture.light)} alt="" /><img className="art night" src={String(picture.dark)} alt="" /></>;
export const Empty = ({ title, about, picture, children }: Props["Empty"]) => (
  <div className="empty">{picture && <Art picture={picture} />}<Text strong>{title}</Text>{about && <Text color="soft">{about}</Text>}{children}</div>
);
export const Progress = ({ label, done }: Props["Progress"]) => <progress aria-label={label} value={done} />;

export function Wave({ bars, height = 54, alive }: Props["Wave"]) {
  const svg = useRef<SVGSVGElement>(null);
  const heard = useRef(bars);
  useEffect(() => void (heard.current = bars), [bars]);
  useEffect(() => {
    if (!alive || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rects = [...svg.current!.querySelectorAll("rect")];
    let shown = heard.current, last = performance.now(), frame = 0;
    const draw = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      shown = heard.current.map((v, i) => ease(shown[i] ?? 0, v, dt));
      rects.forEach((r, k) => {
        const i = Math.floor(k / LAYERS.length);
        const h = 7 + rise(shown[i] ?? 0, i, k % LAYERS.length, now / 1000) * (height - 7);
        r.setAttribute("y", String((height - h) / 2));
        r.setAttribute("height", String(h));
      });
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [alive, height, bars.length]);
  return (
    <svg ref={svg} className={cx("wave", alive && "alive")} viewBox={`0 0 ${bars.length * 13} ${height}`} height={height} aria-hidden="true">
      {bars.map((v, i) => (
        <Fragment key={i}>
          {LAYERS.map((c, n) => {
            const h = 7 + rise(v, i, n) * (height - 7);
            return <rect key={c} x={i * 13 + 3} y={(height - h) / 2} width={7} height={h} rx={3.5} fill="currentColor" style={{ color: `var(--${c})` }} />;
          })}
        </Fragment>
      ))}
    </svg>
  );
}
export const Steps = ({ all, at }: Props["Steps"]) => (
  <ol className="steps">{all.map((s, i) => <li key={s} className={i < at ? "past" : undefined} aria-current={i === at ? "step" : undefined}>{s}</li>)}</ol>
);

/** What every box over the page does: takes the focus, gives it back, and goes on Escape or a click beside it. */
export function Over({ label, onClose, className, children }: { label: string; onClose: () => void; className: string; children: React.ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  // read while drawing: an autofocused field may take it right after
  const [before] = useState(() => document.activeElement as HTMLElement | null);
  useEffect(() => {
    const d = box.current!;
    d.showModal();
    // Safari gives no focus to a field in a dialog that is still closed
    (d.querySelector<HTMLElement>("[data-focus]") ?? d).focus();
    return () => {
      d.close();
      before?.focus();
    };
  }, [before]);
  return (
    <dialog ref={box} tabIndex={-1} aria-label={label} className={className} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="inside">{children}</div>
    </dialog>
  );
}
export const Dialog = ({ title, onClose, children }: Props["Dialog"]) => (
  <Over label={title} onClose={onClose} className="dialog"><Text size="heading">{title}</Text>{children}</Over>
);

const symbols: Record<string, string> = navigator.userAgent.includes("Mac") ? { Ctrl: "⌃", Shift: "⇧", Alt: "⌥", Super: "⌘" } : { Super: "Win" };
/** Computers only: the keys of a shortcut, as Tauri writes it ("Ctrl+Shift+Space"). */
export const Keys = ({ shortcut, big }: { shortcut: string; big?: boolean }) => (
  <span className={cx("keys", big && "big")} role="img" aria-label={shortcut.replaceAll("+", " ")}>{shortcut.split("+").map((k) => <kbd key={k}>{symbols[k] ?? k.replace(/^(Key|Digit)/, "")}</kbd>)}</span>
);

export const kit = { Stack, Text, Icon, Logo, Button, IconButton, Link, Chip, Tag, Switch, Field, Card, Group, Row, List, Item, Note, Banner, Empty, Progress, Wave, Steps, Dialog } satisfies Kit;
