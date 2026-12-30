// The speech engine (mobile/engine/src/web.rs) in a thread of the keyboard's web page: sound in, text out.
// It takes the messages of page.html in the order they come. Sound that comes before the model is kept.
let x, engine = 0, dictation = 0, waiting = null, among = [], samples = 0, shown = "", ending = false;
const names = new Set();

const bytes = (p, n) => new Uint8Array(x.memory.buffer, p, n);
function lend(data, use) {
  const p = x.web_alloc(data.length);
  bytes(p, data.length).set(data);
  try { return use(p, data.length); } finally { x.web_dealloc(p, data.length); }
}
const lendText = (it, use) => lend(new TextEncoder().encode(typeof it === "string" ? it : JSON.stringify(it)), use);
function text(p) {
  const n = new DataView(x.memory.buffer).getUint32(p, true);
  const it = new TextDecoder().decode(bytes(p + 4, n));
  x.web_dealloc(p, n + 4);
  return it;
}

function begin() {
  // all of them, as it goes over to the one that is spoken
  if (!waiting || dictation || !among.length || !among.every((l) => names.has(l.path))) return;
  dictation = lendText(among, (p, n) => x.web_start(engine, p, n));
  if (!dictation) return postMessage({ problem: "This language could not be opened. Download it again in Speaknib." });
  const early = waiting;
  waiting = null;
  early.forEach(push);
  if (ending) does.finish();
}

function push(pcm) {
  if (!dictation) return waiting?.push(pcm);
  samples += pcm.length;
  const now = lend(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength), (p) => text(x.web_push(dictation, p, pcm.length)));
  if (now !== shown) postMessage({ text: (shown = now) });
}

const does = {
  async engine({ wasm, files }) {
    x = (await WebAssembly.instantiate(wasm, {})).instance.exports;
    engine = lendText(files, (p, n) => x.web_open(p, n));
  },
  model({ name, data }) {
    const model = new Uint8Array(data);
    const good = lendText(name, (p, n) => lend(model, (q, size) => x.web_model(engine, p, n, q, size)));
    if (!good) return postMessage({ problem: "This language is damaged. Download it again in Speaknib." });
    names.add(name);
    postMessage({ loaded: name, memory: x.memory.buffer.byteLength });
    begin();
  },
  start(m) {
    does.drop();
    ({ among } = m);
    waiting = [];
    begin();
  },
  pcm: ({ pcm }) => push(pcm),
  finish() {
    // the language is still on its way: what was said is kept until then
    if (!dictation) return void (ending = true);
    const said = JSON.parse(text(x.web_finish(dictation)));
    dictation = 0;
    postMessage({ said: { ...said, seconds: samples / 16000 } });
    does.drop();
  },
  drop() {
    if (dictation) x.web_drop(dictation);
    dictation = samples = 0;
    waiting = null;
    ending = false;
    shown = "";
  },
};

let last = Promise.resolve();
onmessage = ({ data }) => {
  last = last.then(() => does[data.do](data)).catch((e) => postMessage({ problem: "Speaknib stopped: " + (e?.message ?? e) }));
};
