import { useEffect, useState, type FormEvent } from "react";
import { api, type Entry, type Style } from "./api";

const STYLES: { id: Style; name: string; hint: string; sample: string }[] = [
  { id: "formal", name: "Formal", hint: "Capitals and punctuation", sample: "Hey, are you free tomorrow? Let's do 12." },
  { id: "casual", name: "Casual", hint: "No full stop at the end", sample: "Hey, are you free tomorrow? Let's do 12" },
  { id: "low", name: "Very casual", hint: "No capitals either", sample: "hey, are you free tomorrow? let's do 12" },
];

/** How dictation spells and writes: the dictionary, the snippets and the style. */
export function Words({ onError }: { onError: (e: string) => void }) {
  const [all, setAll] = useState<Entry[]>();
  const [style, setStyle] = useState<Style>();
  useEffect(() => {
    api.words().then(setAll, (e) => onError(String(e)));
    api.style().then(setStyle, (e) => onError(String(e)));
  }, [onError]);
  if (!all || !style) return null;
  const save = (to: Entry[]) => api.setWords(to).then(() => setAll(to), (e) => onError(String(e)));
  return (
    <section>
      <h1>Your words</h1>
      <List title="Dictionary" about="Names and words that Speaknib should spell your way. Say something that sounds like one of them, and it is written like this." all={all} snippets={false} save={save} />
      <List title="Snippets" about="Say a few words, and Speaknib types something longer." all={all} snippets save={save} />
      <fieldset className="modes">
        <legend><h2>Style</h2></legend>
        {STYLES.map((s) => (
          <label key={s.id}>
            <input type="radio" name="style" checked={style === s.id} onChange={() => api.setStyle(s.id).then(() => setStyle(s.id), (e) => onError(String(e)))} />
            <span><b>{s.name}</b><small>{s.hint}</small><small className="sample">{s.sample}</small></span>
          </label>
        ))}
      </fieldset>
      <p className="hint">These are used when you dictate, and kept on this computer only. Recordings and files stay word for word.</p>
    </section>
  );
}

function List({ title, about, all, snippets, save }: { title: string; about: string; all: Entry[]; snippets: boolean; save: (all: Entry[]) => void }) {
  const [write, setWrite] = useState("");
  const [heard, setHeard] = useState("");
  const mine = all.filter((e) => e.snippet === snippets);
  const add = (e: FormEvent) => {
    e.preventDefault();
    const it = { write: write.trim(), heard: heard.trim(), snippet: snippets };
    if (!it.write || (snippets && !it.heard)) return;
    save([it, ...all.filter((o) => !(o.snippet === snippets && o.write === it.write && o.heard === it.heard))]);
    setWrite("");
    setHeard("");
  };
  const says = <input value={heard} onChange={(e) => setHeard(e.target.value)} placeholder={snippets ? "When I say" : "Instead of (optional)"} aria-label={snippets ? "When I say" : "Instead of"} />;
  const writes = snippets
    ? <textarea rows={1} value={write} onChange={(e) => setWrite(e.target.value)} placeholder="Type this" aria-label="Type this" />
    : <input value={write} onChange={(e) => setWrite(e.target.value)} placeholder="Write it like this" aria-label="Write it like this" />;
  return (
    <div className="words">
      <h2>{title}</h2>
      <p className="hint">{about}</p>
      <form onSubmit={add}>
        {snippets ? <>{says}{writes}</> : <>{writes}{says}</>}
        <button disabled={!write.trim() || (snippets && !heard.trim())}>Add</button>
      </form>
      {mine.length > 0 && (
        <ul className="models panel">
          {mine.map((e) => (
            <li key={`${e.heard}|${e.write}`}>
              <div>
                {snippets && <small>{`\u201c${e.heard}\u201d`}</small>}
                <b>{e.write}</b>
                {!snippets && e.heard && <small>instead of {e.heard}</small>}
              </div>
              <button className="link" aria-label={`Remove ${e.write}`} onClick={() => save(all.filter((o) => o !== e))}>Remove</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
