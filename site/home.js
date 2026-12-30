// The home page's moving parts. Each one plays only while it is on the screen, and stops playing by itself once it is used.
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const press = (all, b) => all.forEach((x) => x.setAttribute("aria-pressed", x === b));
const letters = (s) => [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s)].map((x) => x.segment);
const onSight = (el, go, threshold = 0.4) => new IntersectionObserver(([e]) => go(e.isIntersecting), { threshold }).observe(el);
const onceSeen = (el, go) => { let done = still; onSight(el, (on) => { if (on && !done) { done = true; go(); } }); };
const pushBars = (bars, loud) => {
  // the sound moves left as it gets older
  for (let i = 0; i < bars.length - 1; i++) bars[i].style.height = bars[i + 1].style.height;
  bars.at(-1).style.height = `${loud ? 4 + Math.random() * 20 : 3}px`;
};

// A voice on the left settles into a line of ink, which the nib is writing. The bars rise under the pointer.
{
  const ink = $("#ink"), canvas = $("canvas", ink), ctx = canvas.getContext("2d"), out = $("#written");
  const SAID = [["Running ten minutes late.", "en"], ["നാളെ രാവിലെ കാണാം.", "ml"], ["The draft looks good, send it.", "en"], ["कल सुबह मिलते हैं।", "hi"], ["Nos vemos mañana.", "es"], ["Rice, lemons, two onions.", "en"]];
  let loud = 0.75, aim = 0.75, near = -999, seen = true;
  addEventListener("pointermove", (e) => {
    const b = ink.getBoundingClientRect();
    near = e.clientY > b.top - 60 && e.clientY < b.bottom + 60 ? e.clientX : -999;
  });
  const draw = (t) => {
    const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(devicePixelRatio, 2), small = w < 640;
    if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
    if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = "round";
    const mid = small ? 80 : h / 2, room = small ? 66 : h * 0.44, end = w * (small ? 0.72 : 0.33), step = small ? 14 : 21;
    ctx.lineWidth = step * 0.56;
    for (let x = step / 2, n = 0; x < end; x += step, n++) {
      const fade = Math.min(1, (end + step - x) / (end * 0.6)) ** 1.2, lift = Math.max(0, 1 - Math.abs(x - near) / 130);
      const voice = 0.3 + 0.7 * Math.abs(Math.sin(n * 0.83 + t / 380) * 0.62 + Math.sin(n * 0.37 - t / 610) * 0.5);
      const size = 3 + room * Math.min(1, fade * loud * voice + lift * 0.55);
      for (const [tone, part] of [["#f0f6fd", 1], ["#8db4e2", 0.72], ["#2f5f9e", 0.42]]) {
        ctx.strokeStyle = tone;
        ctx.beginPath();
        ctx.moveTo(x, mid - size * part);
        ctx.lineTo(x, mid + size * part);
        ctx.stroke();
      }
    }
    // the line, calmer the closer it is to the words
    const from = end + step * 0.6, to = small ? w + 20 : w * 0.47 - 14;
    ctx.strokeStyle = "#2f5f9e";
    ctx.lineWidth = small ? 5 : 7;
    ctx.beginPath();
    for (let x = from; x <= to; x += 3) {
      const p = (x - from) / (to - from);
      ctx.lineTo(x, mid + Math.sin(p * 17 - t / 260) * 32 * loud * Math.sin(Math.PI * p) ** 0.8);
    }
    ctx.stroke();
  };
  draw(900);
  if (still) addEventListener("resize", () => draw(900));
  else {
    const frame = (t) => {
      if (!seen) return;
      loud += (aim - loud) * 0.06;
      draw(t);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    onSight(ink, (on) => {
      const was = seen;
      seen = on;
      if (on && !was) requestAnimationFrame(frame);
    }, 0);
    (async () => {
      await wait(1500);
      for (let i = 0; ; i = (i + 1) % SAID.length) {
        while (!seen) await wait(400);
        const [text, lang] = SAID[i];
        out.textContent = "";
        out.lang = lang;
        aim = 1;
        ink.classList.add("writing");
        await wait(350);
        for (const c of letters(text)) { out.textContent += c; await wait(58); }
        aim = 0.25;
        ink.classList.remove("writing");
        await wait(2100);
      }
    })();
  }
}

// Hold to talk: words gather above the pill while the key is down and land in the window when it is let go, as in the app.
{
  const key = $("#key"), apps = $$(".app"), pill = $("#pill"), said = $("#said"), state = $("#state"), bars = $$("i", pill);
  let timer, next, ticks = 0, heard = 0, auto = !still, held = false;
  const target = () => apps.find((a) => a.getAttribute("aria-pressed") === "true");
  const start = (done) => {
    clearInterval(timer);
    clearTimeout(next);
    const words = target().dataset.say.split(" ");
    heard = ticks = 0;
    said.textContent = $(".field", target()).textContent = "";
    key.classList.add("down");
    pill.classList.add("on");
    timer = setInterval(() => {
      if (++ticks % 3 === 0 && heard < words.length) said.textContent = words.slice(0, ++heard).join(" ");
      state.textContent = `0:${String(Math.floor((ticks * 64) / 1000) % 60).padStart(2, "0")}`;
      pushBars(bars, heard < words.length);
      if (done && ticks > words.length * 3 + 9) done();
    }, 64);
  };
  const stop = () => {
    clearInterval(timer);
    timer = undefined;
    key.classList.remove("down");
    pill.classList.remove("on");
    bars.forEach((b) => (b.style.height = ""));
    const text = target().dataset.say.split(" ").slice(0, heard).join(" ");
    $(".field", target()).textContent = text;
    said.textContent = "";
    state.textContent = text ? "Typed" : "Hold it a little longer";
    return text;
  };
  const play = () => start(() => {
    stop();
    next = setTimeout(() => {
      press(apps, apps[(apps.indexOf(target()) + 1) % apps.length]);
      play();
    }, 2300);
  });
  const quiet = () => { clearTimeout(next); if (timer) stop(); };
  const down = () => { if (held) return; held = true; auto = false; start(); };
  const up = () => { if (!held) return; held = false; const text = stop(); $("#live").textContent = text && `Typed: ${text}`; };
  apps.forEach((a) => a.addEventListener("click", () => { auto = false; quiet(); press(apps, a); }));
  key.addEventListener("pointerdown", (e) => { key.setPointerCapture(e.pointerId); down(); });
  for (const e of ["pointerup", "pointercancel", "blur"]) key.addEventListener(e, up);
  key.addEventListener("contextmenu", (e) => e.preventDefault());
  key.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); down(); } });
  key.addEventListener("keyup", up);
  onSight($(".try .talk"), (on) => { if (!auto) return; if (on) play(); else quiet(); });
}

// The phone: the button is held, words gather, land in the box and are sent, in the style that is chosen.
{
  const chat = $("#chat"), box = $("#box"), heard = $("#heard"), button = $("#nibkey"), styles = $$("[data-style]");
  const TALK = [["Are you on your way?", "Yes, ten minutes away. Save me a seat."], ["Lunch tomorrow?", "Sounds good. Let's do 12 if that works for you."], ["Did you book the train?", "Not yet. I'll do it tonight and send you the times."]];
  const wear = (text, style) => (style === "formal" ? text : style === "casual" ? text.replace(/\.$/, "") : text.replace(/\.$/, "").toLowerCase());
  let run = 0, at = 0, seen = false;
  const bubble = (text, mine) => {
    const p = document.createElement("p");
    p.textContent = text;
    if (mine) p.className = "me";
    chat.append(p);
    while (chat.children.length > 4) chat.firstChild.remove();
  };
  const empty = () => { box.textContent = "Message"; box.classList.remove("full"); };
  const play = async () => {
    const me = ++run, over = () => me !== run || !seen;
    chat.textContent = heard.textContent = "";
    empty();
    button.classList.remove("down");
    do {
      const [ask, say] = TALK[at++ % TALK.length], words = say.split(" ");
      bubble(ask);
      await wait(900);
      if (over()) return;
      button.classList.add("down");
      await wait(350);
      for (let i = 1; i <= words.length; i++) {
        if (over()) return;
        heard.textContent = words.slice(0, i).join(" ");
        await wait(190);
      }
      await wait(350);
      if (over()) return;
      button.classList.remove("down");
      heard.textContent = "";
      const text = wear(say, styles.find((b) => b.getAttribute("aria-pressed") === "true").dataset.style);
      box.textContent = text;
      box.classList.add("full");
      await wait(1300);
      if (over()) return;
      empty();
      bubble(text, true);
      await wait(1500);
    } while (!still && !over());
  };
  const now = () => { seen = true; play(); };
  styles.forEach((b) => b.addEventListener("click", () => { press(styles, b); at = 1; now(); }));
  button.addEventListener("click", now);
  onSight($("#mobile"), (on) => { seen = on; if (on && !still) play(); });
}

// The race, at the speeds the study measured.
{
  const TEXT = "I'm leaving the office now, so start without me. Order the fish if they still have it, and tell Sam I found the keys.".split(" ");
  const tracks = $$(".tracks > div");
  let run = 0;
  const show = (now) => tracks.map((d) => {
    const line = $(".line", d), each = 60 / line.dataset.speed, all = TEXT.length * each, text = TEXT.slice(0, Math.floor(now / each)).join(" ");
    if (line.textContent !== text) line.textContent = text;
    $(".time b", d).textContent = Math.min(now, all).toFixed(1);
    return now < all;
  }).some(Boolean);
  const race = () => {
    const me = ++run, t0 = performance.now();
    const tick = () => { if (me === run && show((performance.now() - t0) / 1000)) setTimeout(tick, 50); };
    tick();
  };
  if (still) show(999);
  onceSeen($(".tracks"), race);
  $("#again").addEventListener("click", race);
}

// A sentence in the language that is picked. Until someone picks, it goes round.
{
  const all = $$(".names button"), hello = $("#hello");
  let run = 0, auto = !still, timer, at = 0;
  const show = async (b) => {
    const me = ++run;
    press(all, b);
    hello.lang = b.lang;
    hello.dir = "rtl" in b.dataset ? "rtl" : "ltr";
    $("#size").textContent = b.dataset.size;
    hello.textContent = still ? b.dataset.say : "";
    if (!still) for (const c of letters(b.dataset.say)) { if (me !== run) return; hello.textContent += c; await wait(45); }
  };
  all.forEach((b) => b.addEventListener("click", () => { auto = false; clearInterval(timer); show(b); }));
  onSight($(".hello"), (on) => {
    clearInterval(timer);
    if (!on || !auto) return;
    show(all[at]);
    timer = setInterval(() => show(all[(at = (at + 1) % all.length)]), 3200);
  });
}

// What a few years of dictation cost, and the two tables.
{
  const years = $("#years"), rows = $$("#bill b[data-year]"), most = 144 * 5;
  const show = () => {
    const n = Number(years.value);
    $("#for").textContent = n === 1 ? "1 year" : `${n} years`;
    for (const b of rows) {
      const cost = Math.min(b.dataset.year * n, b.dataset.once ?? Infinity);
      b.textContent = `$${Math.round(cost)}`;
      b.previousElementSibling.style.setProperty("--w", `${(cost / most) * 100}%`);
    }
  };
  years.addEventListener("input", show);
  show();
  const tables = $$("[data-table]");
  tables.forEach((t) => t.addEventListener("click", () => {
    press(tables, t);
    tables.forEach((x) => ($(`#${x.dataset.table}`).hidden = x !== t));
  }));
}

// The call: while it runs there is you and the others. When it is stopped, each voice gets its own name.
{
  const lanes = $("#lanes"), rec = $("#rec"), state = $("#rec-state"), button = $("#stop"), bars = $$(".bars i", rec), voices = $$("[data-voice]");
  let run = 0, timer;
  const label = () => voices.forEach((v) => $$(`[data-name="${v.dataset.voice}"]`, lanes).forEach((b) => (b.textContent = lanes.classList.contains("others") ? "Others" : v.value.trim() || v.placeholder)));
  const stop = () => {
    run++;
    clearInterval(timer);
    rec.classList.remove("on");
    lanes.classList.remove("others");
    bars.forEach((b) => (b.style.height = ""));
    state.textContent = "Saved on your computer";
    button.textContent = "Play again";
    label();
  };
  const play = async () => {
    const me = ++run;
    let n = 0;
    lanes.classList.add("live", "others");
    for (const li of lanes.children) li.classList.remove("said");
    rec.classList.add("on");
    button.textContent = "Stop";
    state.textContent = "00:00";
    label();
    clearInterval(timer);
    timer = setInterval(() => {
      pushBars(bars, true);
      if (++n % 3 === 0) state.textContent = `00:${String(Math.min(24, n / 3)).padStart(2, "0")}`;
    }, 100);
    for (const li of lanes.children) {
      await wait(1100);
      if (me !== run) return;
      li.classList.add("said");
    }
    await wait(1700);
    if (me === run) stop();
  };
  button.addEventListener("click", () => (rec.classList.contains("on") ? stop() : play()));
  voices.forEach((v) => v.addEventListener("input", () => {
    if (rec.classList.contains("on")) stop();
    for (const li of lanes.children) li.classList.add("said");
    label();
  }));
  onceSeen(rec, play);
}

// A recording is dropped in, and its words come out.
{
  const drop = $("#drop"), chip = $("#chip"), parts = $$("pre span", drop);
  let busy = false;
  const go = async () => {
    if (busy) return;
    busy = true;
    drop.classList.remove("busy");
    parts.forEach((p) => p.classList.remove("on"));
    chip.classList.add("in");
    await wait(650);
    drop.classList.add("busy");
    for (const p of parts) { await wait(1000); p.classList.add("on"); }
    await wait(700);
    chip.classList.remove("in");
    busy = false;
  };
  chip.addEventListener("click", go);
  onceSeen(drop, go);
}

$("#net").addEventListener("click", ({ currentTarget: b }) => {
  const on = b.getAttribute("aria-checked") !== "true";
  b.setAttribute("aria-checked", on);
  $(".stays").classList.toggle("off", !on);
  $$(".works b").forEach((x) => { x.dataset.on ??= x.textContent; x.textContent = on ? x.dataset.on : x.dataset.off; });
});
