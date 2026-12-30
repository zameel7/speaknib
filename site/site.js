const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// The pen writes the headline once, on load.
const h1 = document.getElementById("headline");
if (h1 && !still) {
  const nib = h1.querySelector(".nib"), hole = nib.querySelector("circle"), letters = [...h1.querySelectorAll(".c")];
  document.fonts.ready.then(async () => {
    letters.forEach((c) => (c.style.opacity = 0));
    h1.classList.add("set");
    const home = nib.getBoundingClientRect();
    for (const [i, c] of letters.entries()) {
      const r = c.getBoundingClientRect(), last = h1.querySelector(".last").getBoundingClientRect();
      const line = c.closest(".last") ? 0 : r.top - last.top;
      nib.style.transform = `translate(${r.right - home.left}px, ${line}px) rotate(${i % 2 ? 4 : -3}deg)`;
      hole.setAttribute("r", 50 + ((i * 37) % 40));
      c.style.opacity = 1;
      await wait(62);
    }
    nib.style.transform = "";
    hole.setAttribute("r", 66);
  });
} else h1?.classList.add("set");

// The call: its lines come in as they were said, once, and a typed name goes to every line of that voice.
const lanes = document.getElementById("lanes");
if (lanes && !still) {
  lanes.classList.add("live");
  new IntersectionObserver(async ([e], seen) => {
    if (!e.isIntersecting) return;
    seen.disconnect();
    for (const li of lanes.children) {
      li.classList.add("said");
      await wait(850);
    }
  }, { threshold: 0.3 }).observe(lanes);
}
document.querySelectorAll("[data-voice]").forEach((input) => input.addEventListener("input", () => {
  for (const b of document.querySelectorAll(`[data-name="${input.dataset.voice}"]`)) b.textContent = input.value.trim() || input.placeholder;
}));

// Hold to talk: words gather in the pill while the key is down and land in the window when it is let go, as in the app.
const key = document.getElementById("key");
if (key) {
  const apps = [...document.querySelectorAll(".app")], pill = document.getElementById("pill"), said = document.getElementById("said"), state = document.getElementById("state");
  const bars = [...pill.querySelectorAll("i")];
  let timer, ticks = 0, heard = 0;
  const target = () => apps.find((a) => a.getAttribute("aria-pressed") === "true");
  apps.forEach((a) => a.addEventListener("click", () => apps.forEach((b) => b.setAttribute("aria-pressed", b === a))));
  const start = () => {
    if (timer) return;
    const words = target().dataset.say.split(" ");
    heard = ticks = 0;
    said.textContent = "";
    target().querySelector(".field").textContent = "";
    key.classList.add("down");
    pill.classList.add("on");
    state.textContent = "0:00";
    timer = setInterval(() => {
      if (++ticks % 3 === 0 && heard < words.length) said.textContent = words.slice(0, ++heard).join(" ");
      state.textContent = `0:${String(Math.floor((ticks * 64) / 1000) % 60).padStart(2, "0")}`;
      // the sound moves left as it gets older
      for (let i = 0; i < bars.length - 1; i++) bars[i].style.height = bars[i + 1].style.height;
      bars.at(-1).style.height = `${heard < words.length ? 4 + Math.random() * 20 : 3}px`;
    }, 64);
  };
  const stop = () => {
    if (!timer) return;
    clearInterval(timer);
    timer = undefined;
    key.classList.remove("down");
    pill.classList.remove("on");
    bars.forEach((b) => (b.style.height = ""));
    const text = target().dataset.say.split(" ").slice(0, heard).join(" ");
    target().querySelector(".field").textContent = text;
    document.getElementById("live").textContent = text && `Typed: ${text}`;
    said.textContent = "";
    state.textContent = text ? "Typed" : "Hold it a little longer";
  };
  key.addEventListener("pointerdown", (e) => { key.setPointerCapture(e.pointerId); start(); });
  for (const e of ["pointerup", "pointercancel", "blur"]) key.addEventListener(e, stop);
  key.addEventListener("contextmenu", (e) => e.preventDefault());
  key.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); start(); } });
  key.addEventListener("keyup", stop);
}

document.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", async () => {
  await navigator.clipboard.writeText(b.dataset.copy);
  b.textContent = "Copied";
  await wait(1600);
  b.textContent = "Copy";
}));

const find = document.getElementById("find");
find?.addEventListener("input", () => {
  for (const r of document.querySelectorAll("#langs tbody tr")) r.hidden = !r.cells[0].textContent.toLowerCase().includes(find.value.trim().toLowerCase());
});

// Download buttons lead to the releases page until the newest release's own files are known. Then they open the page with
// the next steps, which starts the download.
const buttons = document.querySelectorAll("[data-os]"), thanks = document.getElementById("thanks");
if (buttons.length || thanks) {
  const ends = { mac: ".dmg", win: "-setup.exe", deb: ".deb", appimage: ".AppImage" };
  const ua = navigator.userAgent, os = /iPhone|iPad|Android/.test(ua) ? "" : /Mac/.test(ua) ? "mac" : /Windows/.test(ua) ? "win" : "";
  const files = fetch("https://api.github.com/repos/zameel7/speaknib/releases?per_page=1").then((r) => r.json()).then(([release]) =>
    (k) => release?.assets.find((a) => a.name.endsWith(ends[k]))?.browser_download_url).catch(() => () => undefined);
  if (thanks) {
    const asked = location.hash.slice(1), kind = ends[asked] ? asked : os || "mac";
    for (const ol of thanks.querySelectorAll("[data-steps]")) ol.hidden = ol.dataset.steps !== kind;
    // a reload, or coming back to this page, should not download it again
    if (ends[asked]) history.replaceState(null, "", location.pathname);
    files.then((url) => {
      if (!url(kind)) return;
      thanks.querySelector("[data-again]").href = url(kind);
      if (ends[asked]) location.href = url(kind);
    });
  } else {
    const main = document.querySelector("[data-download]");
    if (os) main.textContent = os === "mac" ? "Download for Mac" : "Download for Windows";
    files.then((url) => {
      const lead = (link, k) => {
        if (!url(k)) return;
        link.href = url(k);
        link.addEventListener("click", (e) => {
          // with a key held, or from its menu, the link is still the file itself
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          location.href = `/thanks/#${k}`;
        });
      };
      buttons.forEach((b) => lead(b, b.dataset.os));
      if (os) lead(main, os);
    });
  }
}
