const wait = (ms) => new Promise((r) => setTimeout(r, ms));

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
const buttons = document.querySelectorAll("[data-os]"), mains = document.querySelectorAll("[data-download]"), thanks = document.getElementById("thanks");
if (mains.length || thanks) {
  const ends = { mac: ".dmg", win: "-setup.exe", deb: ".deb", appimage: ".AppImage" };
  const ua = navigator.userAgent;
  // an iPad says it is a Mac, but a Mac has no touch screen
  const phone = /iPhone|iPad|Android/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1);
  const os = phone ? "" : /Mac/.test(ua) ? "mac" : /Windows/.test(ua) ? "win" : /Linux|X11/.test(ua) && !/CrOS/.test(ua) ? "deb" : "";
  const you = phone ? ["See the phone app", "Coming soon to phones. Ready now for Mac, Windows and Linux."] : {
    mac: ["Download for Mac", "Free and open source. macOS 14.6 or later, Apple silicon."],
    win: ["Download for Windows", "Free and open source."],
    deb: ["Download for Linux", "Free and open source. A .deb package, or choose AppImage below."],
  }[os];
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
    if (you) {
      // the one in the header stays short
      for (const a of mains) {
        if (!a.classList.contains("small")) a.textContent = you[0];
        if (phone) a.href = "/#phones";
      }
      const note = document.querySelector("[data-note]");
      if (note) note.textContent = you[1];
      document.querySelector(`[data-card="${phone ? "phone" : os}"]`)?.classList.add("yours");
      if (os === "mac") navigator.userAgentData?.getHighEntropyValues?.(["architecture"]).then(({ architecture }) => {
        if (architecture === "x86" && note) note.textContent = "This looks like an Intel Mac. Speaknib needs Apple silicon for now.";
      }).catch(() => {});
    }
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
      if (os) mains.forEach((a) => lead(a, os));
    });
  }
}
