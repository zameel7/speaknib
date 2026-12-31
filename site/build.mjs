// Builds the website into site/dist. SITE_URL is where it will live: node site/build.mjs
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "marked";
import { home, nib } from "./home.mjs";

const SITE = (process.env.SITE_URL ?? "https://speaknib.com").replace(/\/$/, "");
const ROOT = new URL(SITE).pathname.replace(/\/$/, "");
const REPO = "https://github.com/zameel7/speaknib";
const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "dist");
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const date = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const f of ["fonts", "style.css", "site.js", "stats.js", "icon.svg", "wordmark.svg", "og.png", "favicon.ico", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "home.css", "home.js", "art-walk.webp", "art-ride.webp", "art-meet.webp", "video"]) cpSync(join(here, f), join(out, f), { recursive: true });

function load(dir) {
  return readdirSync(join(here, dir)).filter((f) => f.endsWith(".md")).map((f) => {
    const [, head, body] = readFileSync(join(here, dir, f), "utf8").match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
    const meta = Object.fromEntries(head.split("\n").map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1).trim()]));
    return { ...meta, slug: f.slice(0, -3), path: `/${dir}/${f.slice(0, -3)}/`, body };
  }).sort((a, b) => a.order - b.order);
}
const guides = load("guides"), compares = load("compare");

// The benchmark table in tinyasr's README, so the numbers here are the engine's own.
function languages() {
  const html = readFileSync(join(here, "../src-tauri/vendor/tinyasr/README.md"), "utf8");
  let size = "";
  return [...html.matchAll(/<tr>(.*?)<\/tr>/g)].flatMap(([, row]) => {
    const td = [...row.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((m) => m[1].replace(/<[^>]+>/g, ""));
    if (td[0]?.endsWith("MiB")) size = td.shift();
    return td.length === 9 ? [{ name: td[0], size: Math.round(parseFloat(size) * 1.048576), fleurs: td[1], cv: td[5] }] : [];
  });
}
const langs = languages();
if (langs.length < 70) throw new Error(`language table: only ${langs.length} rows`);

// PostHog's public project key: it can only send events. Empty: the pages count nothing.
const POSTHOG = "phc_CuQugivEVN5KvHDZBTd4RCowXhjP3WddgHB3mqzCxgym";

const pages = [];
function page(path, { title, description, body, type = "website", ld = [], updated, index = true }) {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${index ? `<link rel="canonical" href="${SITE}${path}">` : '<meta name="robots" content="noindex">'}
<meta property="og:type" content="${type}"><meta property="og:site_name" content="Speaknib">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE}${path}"><meta property="og:image" content="${SITE}/og.png?v=5"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="Speaknib: free dictation that stays on your device"><meta property="og:locale" content="en_US">
<meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#ffffff">
<link rel="icon" href="${ROOT}/favicon.ico" sizes="48x48"><link rel="icon" href="${ROOT}/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${ROOT}/apple-touch-icon.png"><link rel="manifest" href="${ROOT}/site.webmanifest">
<link rel="alternate" type="application/rss+xml" title="Speaknib guides" href="${ROOT}/feed.xml">
<link rel="preload" href="${ROOT}/fonts/gabarito.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${ROOT}/style.css">${path === "/" ? `<link rel="stylesheet" href="${ROOT}/home.css">` : ""}
${ld.map((d) => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", ...d }).replace(/</g, "\\u003c")}</script>`).join("\n")}
</head>
<body${path === "/" ? ' class="home"' : ""}>
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="wrap">
<a class="brand" href="${ROOT}/">${nib}<i role="img" aria-label="Speaknib"></i></a>
<button class="menu" popovertarget="nav">Menu</button>
<nav id="nav" popover aria-label="Main"><a href="${ROOT}/guides/">Guides</a><a href="${ROOT}/compare/">Compare</a><a href="${ROOT}/languages/">Languages</a><a href="${ROOT}/faq/">Questions</a><a href="${REPO}">GitHub</a></nav>
<a class="btn small" data-download href="${ROOT}/#download">Download</a>
</div></header>
<main id="main">
${body}
</main>
<footer><div class="wrap">
<div><b>Guides</b>${guides.slice(0, 6).map((g) => `<a href="${ROOT}${g.path}">${esc(g.short)}</a>`).join("")}<a href="${ROOT}/guides/">All guides</a></div>
<div><b>Compare</b>${compares.map((c) => `<a href="${ROOT}${c.path}">${esc(c.short)}</a>`).join("")}</div>
<div><b>Speaknib</b><a href="${ROOT}/#download">Download</a><a href="${ROOT}/#phones">iPhone and Android</a><a href="${ROOT}/faq/">Questions</a><a href="${ROOT}/languages/">Languages</a><a href="${REPO}">Source code</a><a href="${ROOT}/privacy/">Privacy</a><a href="${REPO}/issues">Report a problem</a></div>
<p>Speaknib is free, open-source software under the Apache 2.0 license. It isn't connected to the other products named on this site; their names and logos belong to their owners.</p>
</div></footer>
<script src="${ROOT}/site.js" defer></script>${path === "/" ? `<script src="${ROOT}/home.js" defer></script>` : ""}${POSTHOG ? `\n<script src="${ROOT}/stats.js" data-key="${POSTHOG}" defer></script>` : ""}
</body>
</html>
`;
  const dir = path.endsWith(".html") ? out : join(out, path);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.endsWith(".html") ? join(out, path) : join(dir, "index.html"), html);
  if (index) pages.push({ path, updated, title, description });
}

const crumbs = (...items) => ({
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITE + path })),
});
const md = (s) => marked.parse(s.replaceAll("](/", `](${ROOT}/`)).replace(/<table>/g, '<div class="scroll" tabindex="0"><table>').replace(/<\/table>/g, "</table></div>");
const cta = `<aside class="cta"><p><b>Speaknib types what you say, in any app.</b> Free, open source, and your voice stays on your device. On a computer it writes down calls too. For Mac, Windows and Linux, with <a href="${ROOT}/#phones">iPhone, iPad and Android</a> coming soon.</p><a class="btn" href="${ROOT}/#download">Download Speaknib</a></aside>`;

function article(a, section, all) {
  const more = all.filter((x) => x !== a);
  const at = all.indexOf(a);
  const next = [0, 1, 2].map((i) => more[(at + i) % more.length]);
  page(a.path, {
    title: a.title, description: a.description, type: "article", updated: a.updated,
    ld: [
      { "@type": "Article", headline: a.title, description: a.description, datePublished: a.published, dateModified: a.updated, image: `${SITE}/og.png`, mainEntityOfPage: SITE + a.path, author: { "@type": "Organization", name: "Speaknib", url: SITE + "/" }, publisher: { "@type": "Organization", name: "Speaknib", url: SITE + "/" } },
      crumbs(["Speaknib", "/"], [section[0], section[1]], [a.short, a.path]),
    ],
    body: `<article class="prose wrap">
<p class="crumb"><a href="${ROOT}${section[1]}">${section[0]}</a></p>
<h1>${esc(a.h1 ?? a.title)}</h1>
<p class="date">Updated <time datetime="${a.updated}">${date(a.updated)}</time></p>
${md(a.body)}
${cta}
<h2>Read next</h2>
<ul>${next.map((n) => `<li><a href="${ROOT}${n.path}">${esc(n.h1 ?? n.title)}</a></li>`).join("")}</ul>
</article>`,
  });
}
guides.forEach((g) => article(g, ["Guides", "/guides/"], guides));
compares.forEach((c) => article(c, ["Compare", "/compare/"], compares));

const list = (items) => `<ul class="index">${items.map((g) => `<li><a href="${ROOT}${g.path}"><b>${esc(g.h1 ?? g.title)}</b><span>${esc(g.description)}</span></a></li>`).join("")}</ul>`;
page("/guides/", {
  title: "Dictation and transcription guides | Speaknib", updated: guides[0].updated,
  description: "Plain guides to dictating in any app, transcribing audio offline, recording calls and making subtitles on Mac, Windows and Linux.",
  ld: [crumbs(["Speaknib", "/"], ["Guides", "/guides/"])],
  body: `<div class="wrap page"><h1>Guides</h1><p class="lead">How to talk instead of type, and how to turn recordings into text, without sending your voice anywhere.</p>${list(guides)}</div>`,
});
page("/compare/", {
  title: "Speaknib compared with other dictation apps", updated: compares[0].updated,
  description: "How Speaknib compares with Wispr Flow, Superwhisper, MacWhisper, Apple Dictation, Windows voice typing and Otter, including where they are better.",
  ld: [crumbs(["Speaknib", "/"], ["Compare", "/compare/"])],
  body: `<div class="wrap page"><h1>Which dictation app fits you?</h1><p class="lead">We make Speaknib, so read these knowing that. Each page says where the other app is the better choice, and links to the maker's own pages for every fact about it.</p>${list(compares)}</div>`,
});
page("/languages/", {
  title: "Languages Speaknib understands, with accuracy figures", updated: "2026-12-30",
  description: `All ${langs.length} languages and variants Speaknib can transcribe offline, with download size and word error rate for each.`,
  ld: [crumbs(["Speaknib", "/"], ["Languages", "/languages/"])],
  body: `<div class="wrap page"><h1>${langs.length} languages and variants</h1>
<p class="lead">Each one works offline after a single download. Related languages share a download, so getting Hindi also gets you Marathi and Urdu.</p>
<p>The figures are the share of words Speaknib's engine gets wrong on two public test sets, so <b>lower is better</b>. Where two numbers are shown, the second counts characters instead of words. A single number for a language written without spaces, such as Chinese or Thai, counts characters. <a href="${ROOT}/guides/word-error-rate/">What word error rate means in practice</a>.</p>
<label class="find">Find a language <input type="search" id="find"></label>
<div class="scroll" tabindex="0"><table id="langs"><thead><tr><th>Language</th><th>Download</th><th>Error, read speech (FLEURS)</th><th>Error, volunteer recordings (Common Voice)</th></tr></thead>
<tbody>${langs.map((l) => `<tr><th scope="row">${l.name}</th><td>${l.size} MB</td><td>${l.fleurs === "—" ? "Not measured" : l.fleurs}</td><td>${l.cv === "—" ? "Not measured" : l.cv}</td></tr>`).join("")}</tbody></table></div>
<p>Source: <a href="https://github.com/dkaraush/tinyasr">the tinyasr project's benchmark</a>. We haven't repeated these measurements. Everyday speech with noise, accents or several speakers gives more errors than test recordings.</p>${cta}</div>`,
});

const faq = readFileSync(join(here, "faq.md"), "utf8").split(/^## /m).slice(1).map((s) => ({ q: s.slice(0, s.indexOf("\n")), a: md(s.slice(s.indexOf("\n"))) }));
page("/faq/", {
  title: "Questions about Speaknib", updated: "2026-12-31",
  description: "Is Speaknib free, is it private, does it work offline, which languages and systems does it support, and what to do when typing doesn't work.",
  ld: [{ "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a.trim() } })) }],
  body: `<div class="wrap page prose"><h1>Questions</h1>${faq.map((f) => `<h2>${esc(f.q)}</h2>${f.a}`).join("")}</div>`,
});
// Where a download button leads. Without scripts the buttons are plain links to the files, and nobody comes here.
const look = {
  open: (file) => `<div class="pic dock" aria-hidden="true"><b>Downloads</b><i></i><i class="file">${file}</i><i></i></div>`,
  drag: `<div class="pic drag" aria-hidden="true"><img src="${ROOT}/icon.svg" alt="" width="84" height="84"><svg viewBox="0 0 90 40" width="90"><path d="M4 10Q45 40 84 14M74 12l11 1-5 10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="folder">Applications</span></div>`,
  row: (above, below) => `<div class="pic rows" aria-hidden="true"><span>${above}</span><span class="on"><img src="${ROOT}/icon.svg" alt="" width="40" height="40">Speaknib</span><span>${below}</span></div>`,
  warn: `<div class="pic warning" aria-hidden="true"><b>Windows protected your PC</b><u>More info</u><span>Run anyway</span></div>`,
  code: (text) => `<pre class="pic" tabindex="0">${text}</pre>`,
};
const step = (pic, title, text) => `<li>${pic}<h2>${title}</h2><p>${text}</p></li>`;
const installs = {
  mac: [
    step(look.open(".dmg"), "Open the download", "It is in your Downloads folder, and its name starts with Speaknib."),
    step(look.drag, "Drag it across", "In the window that opens, drag Speaknib into the Applications folder."),
    step(look.row("Safari", "System Settings"), "Open Speaknib", "Find it in Applications. It shows you the rest, one step at a time."),
  ],
  win: [
    step(look.open(".exe"), "Open the download", "It is in your Downloads folder, and its name starts with Speaknib."),
    step(look.warn, "Get past the warning", "Speaknib isn't signed for Windows yet. Choose More info, then Run anyway."),
    step(look.row("Settings", "Store"), "Open Speaknib", "Find it in the Start menu. It shows you the rest, one step at a time."),
  ],
  deb: [
    step(look.open(".deb"), "Find the download", "It is in your Downloads folder, and its name starts with Speaknib."),
    step(look.code("cd ~/Downloads\nsudo apt install ./Speaknib*.deb"), "Install it", "Run this in a terminal, or open the file with your software installer."),
    step(look.row("Files", "Terminal"), "Open Speaknib", "Find it among your apps. It shows you the rest, one step at a time."),
  ],
  appimage: [
    step(look.open(".AppImage"), "Find the download", "It is in your Downloads folder, and its name starts with Speaknib."),
    step(look.code("cd ~/Downloads\nchmod +x Speaknib*.AppImage"), "Let it run", "Run this in a terminal, or allow it in the file's properties."),
    step(look.row("Documents", "Pictures"), "Open Speaknib", "Double-click the file. It shows you the rest, one step at a time."),
  ],
};
page("/thanks/", {
  title: "Thanks for downloading Speaknib", index: false,
  description: "How to install Speaknib on Mac, Windows and Linux.",
  body: `<section class="thanks" id="thanks"><div class="wrap">
<h1>Thanks for downloading Speaknib</h1>
<p class="lead">Three small steps and you can start talking.</p>
${Object.entries(installs).map(([os, steps]) => `<ol data-steps="${os}"${os === "mac" ? "" : " hidden"}>${steps.join("")}</ol>`).join("\n")}
<p>Didn't start? <a data-again href="${REPO}/releases">Download it again</a>, or write to <a href="mailto:support@speaknib.com">support@speaknib.com</a>. For another computer, see <a href="${ROOT}/#download">all downloads</a>. Apps for <a href="${ROOT}/#phones">iPhone, iPad and Android</a> are coming soon.</p>
</div></section>`,
});

page("/privacy/", {
  title: "Privacy policy | Speaknib", updated: "2026-12-30",
  description: "Speaknib recognizes speech on your device. What the apps and this website save, what they connect to, and how to delete it.",
  ld: [crumbs(["Speaknib", "/"], ["Privacy policy", "/privacy/"])],
  body: `<article class="prose wrap"><h1>Privacy policy</h1><p class="date">In effect from <time datetime="2026-12-30">${date("2026-12-30")}</time></p>${md(readFileSync(join(here, "privacy.md"), "utf8"))}</article>`,
});
page("/", {
  title: "Speaknib: free, offline dictation for any app, open source", updated: "2026-12-30",
  description: "Talk, and Speaknib types it in any app. Free, open source and offline, for Mac, Windows and Linux, with iPhone and Android coming soon. Calls and files too.",
  ld: [
    { "@type": "SoftwareApplication", name: "Speaknib", applicationCategory: "UtilitiesApplication", operatingSystem: "macOS 14.6+, Windows, Linux", offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, url: SITE + "/", image: `${SITE}/og.png`, license: "https://www.apache.org/licenses/LICENSE-2.0", description: "Offline dictation in any app, and transcription of calls and files with speaker names." },
    { "@type": "WebSite", name: "Speaknib", url: SITE + "/" },
    { "@type": "Organization", name: "Speaknib", url: SITE + "/", logo: `${SITE}/icon-512.png`, sameAs: [REPO] },
  ],
  body: home({ ROOT, REPO, faq, langs, esc }),
});
page("/404.html", { title: "Page not found | Speaknib", description: "This page doesn't exist.", index: false, body: `<div class="wrap page"><h1>There's no page here</h1><p class="lead">It may have moved. Try the <a href="${ROOT}/guides/">guides</a> or the <a href="${ROOT}/">home page</a>.</p></div>` });

writeFileSync(join(out, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `<url><loc>${SITE}${p.path}</loc><lastmod>${p.updated}</lastmod></url>`).join("\n")}\n</urlset>\n`);
writeFileSync(join(out, "site.webmanifest"), JSON.stringify({ name: "Speaknib", icons: [192, 512].map((n) => ({ src: `${ROOT}/icon-${n}.png`, sizes: `${n}x${n}`, type: "image/png" })), theme_color: "#d3e3f6", background_color: "#d3e3f6", display: "browser" }));
writeFileSync(join(out, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
writeFileSync(join(out, "feed.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Speaknib guides</title><link>${SITE}/guides/</link><description>Dictation and transcription without the cloud</description>\n${guides.map((g) => `<item><title>${esc(g.title)}</title><link>${SITE}${g.path}</link><guid>${SITE}${g.path}</guid><pubDate>${new Date(g.published).toUTCString()}</pubDate><description>${esc(g.description)}</description></item>`).join("\n")}\n</channel></rss>\n`);
writeFileSync(join(out, "llms.txt"), `# Speaknib\n\n> Free, open-source, offline dictation for macOS, Windows and Linux, with iPhone, iPad and Android apps coming soon. It also transcribes calls and files.\n\n${pages.map((p) => `- [${p.title}](${SITE}${p.path}): ${p.description}`).join("\n")}\n- [Source code](${REPO})\n`);

// Every internal link must lead somewhere.
const known = new Set([...pages.map((p) => ROOT + p.path), `${ROOT}/video/dictation-30s.mp4`]);
let bad = 0;
for (const p of pages) {
  const html = readFileSync(join(out, p.path, "index.html"), "utf8");
  for (const [, href] of html.matchAll(/<a[^>]* href="(\/[^"]*)"/g)) if (!known.has(href.split("#")[0])) console.error(`${p.path}: broken link ${href}`), bad++;
  if (p.title.length > 65 || p.description.length > 170) console.error(`${p.path}: title ${p.title.length}, description ${p.description.length}`);
}
if (bad) process.exit(1);
console.log(`${pages.length} pages, ${langs.length} languages`);
