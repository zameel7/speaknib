import type { ReactNode } from "react";

export const MAC = navigator.userAgent.includes("Mac");
export const mb = (bytes: number) => `${Math.round(bytes / 1e6)} MB`;

function names(shortcut: string): string[] {
  const symbols: Record<string, string> = MAC
    ? { Ctrl: "⌃", Shift: "⇧", Alt: "⌥", Super: "⌘" }
    : { Super: "Win" };
  return shortcut.split("+").map((k) => symbols[k] ?? k.replace(/^(Key|Digit)/, ""));
}

export function Keys({ shortcut }: { shortcut: string }) {
  return <p className="keys" aria-label={shortcut.replaceAll("+", " ")}>{names(shortcut).map((k) => <kbd key={k} className={k === "Space" ? "wide" : ""}>{k}</kbd>)}</p>;
}

const PATHS: Record<string, ReactNode> = {
  dictate: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></>,
  words: <><rect x="4.5" y="3.5" width="15" height="17" rx="2.5" /><path d="M8.5 8.5h7M8.5 12.5h4.5" /></>,
  record: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none" /></>,
  file: <path d="M4 10v4M8 6v12M12 9v6M16 4v16M20 10v4" />,
  history: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5.5l3.5 2" /></>,
  languages: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17" /></>,
};
export const Icon = ({ name }: { name: string }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">{PATHS[name]}</svg>;
