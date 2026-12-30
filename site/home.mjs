import { APPS } from "./apps.mjs";
export const nib = `<svg class="nib" viewBox="235 232 557 557" aria-hidden="true"><path d="M247 777L557.4 742.5A250 250 0 1 0 281.5 466.6Z" fill="currentColor" stroke="currentColor" stroke-width="24" stroke-linejoin="round"/><path d="M226 798L530 494" stroke="var(--marigold)" stroke-width="30"/><circle cx="530" cy="494" r="66" fill="var(--marigold)"/></svg>`;
const BREW = "brew install --cask zameel7/tap/speaknib";
const brew = `<div class="brew"><code>${BREW}</code><button type="button" data-copy="${BREW}">Copy</button></div>`;
// Each language in its own script, its code, its English name in the engine's table, and "How are you today?"
const NAMES = [["English", "en", "English", "How are you today?"], ["Español", "es", "Spanish", "¿Cómo estás hoy?"], ["हिन्दी", "hi", "Hindi", "आप आज कैसे हैं?"], ["العربية", "ar", "Arabic", "كيف حالك اليوم؟"], ["മലയാളം", "ml", "Malayalam", "ഇന്ന് സുഖമാണോ?"], ["Français", "fr", "French", "Comment vas-tu aujourd'hui ?"], ["中文", "zh", "Chinese", "你今天好吗？"], ["Português", "pt", "Portuguese", "Como você está hoje?"], ["বাংলা", "bn", "Bengali", "আপনি আজ কেমন আছেন?"], ["Русский", "ru", "Russian", "Как у тебя сегодня дела?"], ["日本語", "ja", "Japanese", "今日はお元気ですか？"], ["Deutsch", "de", "German", "Wie geht es dir heute?"], ["اردو", "ur", "Urdu", "آج آپ کیسے ہیں؟"], ["தமிழ்", "ta", "Tamil", "இன்று எப்படி இருக்கிறீர்கள்?"], ["한국어", "ko", "Korean", "오늘 어떻게 지내세요?"], ["Türkçe", "tr", "Turkish", "Bugün nasılsın?"], ["Tiếng Việt", "vi", "Vietnamese", "Hôm nay bạn thế nào?"], ["తెలుగు", "te", "Telugu", "ఈరోజు మీరు ఎలా ఉన్నారు?"], ["Italiano", "it", "Italian", "Come stai oggi?"], ["فارسی", "fa", "Persian", "امروز حالت چطور است؟"], ["Polski", "pl", "Polish", "Jak się dziś masz?"], ["ไทย", "th", "Thai", "วันนี้คุณเป็นอย่างไรบ้าง"], ["Bahasa Indonesia", "id", "Indonesian", "Apa kabar hari ini?"], ["Українська", "uk", "Ukrainian", "Як ти сьогодні?"], ["Ελληνικά", "el", "Greek", "Πώς είσαι σήμερα;"], ["አማርኛ", "am", "Amharic", "ዛሬ እንዴት ነህ?"], ["עברית", "he", "Hebrew", "מה שלומך היום?"], ["Nederlands", "nl", "Dutch", "Hoe gaat het vandaag?"]];
const RTL = ["ar", "ur", "fa", "he"];
const strip = `<ul>${APPS.map(([name, logo]) => `<li>${logo}${name}</li>`).join("")}</ul>`;
const keys = [10, 9, 7].map((n) => `<p>${"<i></i>".repeat(n)}</p>`).join("");


const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const LAPTOP = icon('<rect x="4" y="5" width="16" height="11" rx="2"/><path d="M2 19.5h20"/>'), WINDOW = icon('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M12 9v11"/>'), SHELL = icon('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 10l3 2.5L7 15M13 15.500h4"/>'), PHONE = icon('<rect x="7" y="2.500" width="10" height="19" rx="2.500"/><path d="M11 18.500h2"/>');
// When the phone apps are in the stores, their links go here, and every "coming soon" on this page turns into them.
const STORES = { ios: "", android: "" };
const devices = [["mac", "Mac", LAPTOP], ["win", "Windows", WINDOW], ["deb", "Linux", SHELL], ["ios", "iPhone and iPad", PHONE], ["android", "Android", PHONE]];
const ready = (os) => os in STORES ? STORES[os] : "#download";
const ASKED = ["Is Speaknib really free?", "Does it work without the internet?", "Does it send my voice anywhere?", "Which devices does it run on?", "Does it fix my grammar or remove \"um\"?", "Who makes it?"];


export const home = ({ ROOT, REPO, faq, langs, esc }) => `
<section class="hero"><div class="wrap">
<h1>Free dictation that <br>stays on your device.</h1>
<div class="intro">
<p>Talk, and Speaknib types it in any app. No account, no subscription, and your voice is never uploaded.</p>
<div>
<p class="row"><a class="btn" data-download href="#download">Download Speaknib</a><a class="btn line" href="${REPO}">View the source</a></p>
<p class="fine" data-note>Free and open source.</p>
</div>
</div>
<img class="walk" src="${ROOT}/art-walk.webp" width="774" height="622" alt="Someone talking as they walk, while a giant pen writes down what they say">
</div>
<div class="ink" id="ink" aria-hidden="true"><canvas></canvas><p><span id="written">Your voice turns into ink.</span>${nib}</p></div>
<div class="wrap"><ul class="devices" aria-label="Where it runs">${devices.map(([os, name, svg]) => `<li><a href="${ready(os) || "#phones"}">${svg}<b>${name}</b><span>${ready(os) ? "Ready" : "Coming soon"}</span></a></li>`).join("")}</ul>
</div></section>

<section class="see" id="see"><div class="wrap">
<h2>See it in 30 seconds</h2>
<p class="lead">Hold the key, talk, let go, and your words are typed where the cursor is. Everything said is written on the video, so it makes sense with the sound off.</p>
<video class="clip" controls playsinline preload="none" poster="${ROOT}/video/dictation-30s-poster.jpg" width="1920" height="1080">
<source src="${ROOT}/video/dictation-30s.mp4" type="video/mp4">
Your browser can't play this video. <a href="${ROOT}/video/dictation-30s.mp4">Download it instead</a>.
</video>
</div></section>

<section class="belt"><h2>Works in the apps you already use</h2><div>${strip}${strip.replace("<ul", '<ul aria-hidden="true"').replace(/id="app/g, 'id="again').replace(/url\(#app/g, "url(#again").replace(/href="#app/g, 'href="#again')}</div></section>

<section class="facts"><div class="wrap"><ul>
<li><h2>Free</h2><p>No paid plan, no word limit, no account and no ads.</p></li>
<li><h2>Fully local</h2><p>Your voice never goes to a server. It works with the internet off.</p></li>
<li><h2>Small</h2><p>Each language download is 30 to 40 MB. Choose from more than 70 languages.</p></li>
<li><h2>Open source</h2><p>The <a href="${REPO}">app</a> and <a href="${ROOT}/guides/telegram-speech-model/">Telegram's speech model</a> inside it are both open, under Apache 2.0.</p></li>
</ul></div></section>

<section class="try" id="dictation"><div class="wrap">
<h2>Hold a key, talk, and it's typed</h2>
<p class="lead">Your words land where your cursor is: mail, chat, notes, your browser, your code editor. Pick a window, then hold the key below.</p>
<div class="apps" id="apps">
<button type="button" class="app" aria-pressed="true" data-say="Running ten minutes late. Order me whatever you're having."><b>Message</b><span class="bubble">Table's ready, where are you?</span><span class="field"></span></button>
<button type="button" class="app" aria-pressed="false" data-say="Hi Sara, the draft looks good. Could you move the launch to the second week of March and send it round again?"><b>Email</b><span class="meta">To: Sara<br>Subject: Launch draft</span><span class="field"></span></button>
<button type="button" class="app" aria-pressed="false" data-say="For Saturday: rice, lemons, two kilos of onions, and candles. Ask Noor about chairs."><b>Notes</b><span class="field"></span></button>
</div>
<div class="talk"><div class="hud"><p id="said"></p><div class="pill" id="pill">${nib}<span class="bars">${"<i></i>".repeat(22)}</span><span id="state">Ready</span></div></div>
<button type="button" class="key" id="key">Hold to talk</button>
<p class="fine">A simulation: this page doesn't use your microphone. In the app the key is Ctrl+Shift+Space, and you can change it.</p></div>
<p class="sr" aria-live="polite" id="live"></p>
</div></section>

<section class="phones" id="phones"><div class="wrap">
<div class="mobile" id="mobile"><div class="screen"><b class="who">Noor</b><div class="chat" id="chat"><p>Are you on your way?</p></div>
<div class="over"><p id="heard"></p><button type="button" class="nibkey" id="nibkey" aria-label="Play the phone demonstration">${nib}</button></div>
<div class="box" id="box">Message</div><div class="keys" aria-hidden="true">${keys}</div></div></div>
<div>
<h2>On your phone too</h2>
<p class="lead">The same offline speech, for iPhone, iPad and Android. Keep your own keyboard on Android and hold the button above it. On iPhone and iPad, Speaknib is a keyboard you switch to.</p>
<div class="styles" role="group" aria-label="Writing style"><button type="button" aria-pressed="true" data-style="formal">Formal</button><button type="button" aria-pressed="false" data-style="casual">Casual</button><button type="button" aria-pressed="false" data-style="low">Very casual</button></div>
<p class="fine">Choose a style, and watch the phone write that way.</p>
<ul class="ticks">
<li>Hears which of your languages you're speaking</li>
<li>Spells your contacts' names right, if you let it read them. They stay on your phone</li>
<li>Snippets: say "my address", and all of it is typed</li>
</ul>
<p class="soon">${STORES.ios && STORES.android ? `<a class="btn" href="${STORES.ios}">App Store</a> <a class="btn" href="${STORES.android}">Google Play</a>` : "Coming soon to the App Store and Google Play. Testers have it now."}</p>
</div>
</div></section>

<section class="race"><div class="wrap">
<h2>Three times faster than thumbs</h2>
<div class="tracks">
<div><h3>Phone keyboard</h3><p class="wpm">52 <small>words a minute</small></p><p class="line" data-speed="52"></p><p class="time"><b>0.0</b> seconds</p></div>
<div class="fast"><h3>Talking</h3><p class="wpm">153 <small>words a minute</small></p><img class="ride" src="${ROOT}/art-ride.webp" width="640" height="275" alt="" loading="lazy"><p class="line" data-speed="153"></p><p class="time"><b>0.0</b> seconds</p></div>
</div>
<p><button type="button" class="btn line" id="again">Race again</button></p>
<p class="fine">English, in <a href="https://arxiv.org/abs/1608.07323">a study by Stanford, the University of Washington and Baidu</a>. On a computer keyboard the gap is smaller, about twice as fast for a quick typist.</p>
</div></section>

<section class="langs"><div class="wrap">
<h2>More than 70 languages, from a model Telegram gave away</h2>
<div class="hello"><p id="hello" lang="en">How are you today?</p><p class="fine" id="size">Pick a language</p></div>
<div class="names" role="group" aria-label="Languages">${NAMES.slice(0, 13).map(([n, l, en, say], i) => {
  const row = langs.find((x) => x.name.startsWith(en));
  if (!row) throw new Error("no such language in the table: " + en);
  return `<button type="button" lang="${l}" aria-pressed="${i === 0}" data-say="${esc(say)}" data-size="${en}, one download of ${row.size} MB"${RTL.includes(l) ? " data-rtl" : ""}>${n}</button>`;
}).join("")}</div>
<p><a href="${ROOT}/guides/telegram-speech-model/">About the model</a> &nbsp; <a href="${ROOT}/languages/">All languages, with accuracy for each</a></p>
</div></section>

<section class="versus" id="compare"><div class="wrap">
<h2>What the others charge</h2>
<div class="bill" id="bill"><label for="years">Dictate for <b id="for">3 years</b></label><input type="range" id="years" min="1" max="5" value="3">
<ul><li><span>Wispr Flow</span><i></i><b data-year="144">$432</b></li><li><span>Superwhisper</span><i></i><b data-year="84.99" data-once="249.99">$250</b></li><li class="us"><span>Speaknib</span><i></i><b data-year="0">$0</b></li></ul>
<p class="fine">Their paid plans at today's prices: Wispr Flow Pro at $12 a month billed yearly, Superwhisper Pro at $84.99 a year, or $249.99 once when that is cheaper. Both have free plans with less in them.</p></div>
<p><a href="${ROOT}/compare/">Compare them feature by feature</a></p>
</div></section>

<section class="call" id="calls"><div class="wrap">
<div class="side"><img src="${ROOT}/art-meet.webp" width="918" height="699" alt="Three people talking at a table while a giant pen takes notes" loading="lazy"><h2>It writes down your calls too</h2>
<p>On your computer, press Record before a Zoom, Meet or Teams call. Speaknib hears your microphone and your computer's sound, and keeps them apart. No bot joins, and nothing is uploaded.</p>
<p>When you stop, it tells the other voices apart, so you can name them. Recordings you already have work too: drop in a file, and take out <a href="${ROOT}/guides/make-srt-subtitles/">text or subtitles</a>.</p>
<div class="names-for"><p id="names-label">Try it: name the voices</p>
<label>Speaker 1 <input data-voice="1" placeholder="Speaker 1" maxlength="24" autocomplete="off"></label>
<label>Speaker 2 <input data-voice="2" placeholder="Speaker 2" maxlength="24" autocomplete="off"></label></div>
<p class="note">It can mix people up. Tell people you're recording. <a href="${ROOT}/guides/record-meetings-without-a-bot/">How to record a call without a bot</a></p></div>
<div><div class="rec" id="rec"><i></i><span id="rec-state">A sample call</span><span class="bars" aria-hidden="true">${"<i></i>".repeat(16)}</span><button type="button" id="stop">Play the call</button></div>
<ol class="lanes" id="lanes">
<li class="you"><b>You</b><time>00:02</time><p>Can everyone see the plan? I'd like to settle the date today.</p></li>
<li><b data-name="1">Speaker 1</b><time>00:07</time><p>Yes. Thursday works for us if the venue confirms by noon.</p></li>
<li class="two"><b data-name="2">Speaker 2</b><time>00:12</time><p>I'll call them right after this and write to you both.</p></li>
<li class="you"><b>You</b><time>00:16</time><p>Good. Then Thursday it is, and I'll send the invitations.</p></li>
<li><b data-name="1">Speaker 1</b><time>00:21</time><p>Perfect. I'll book the train.</p></li>
</ol></div>
</div></section>

<section class="stays" id="privacy"><div class="wrap">
<div class="net"><h2>Go on, turn off the internet</h2><button type="button" role="switch" aria-checked="true" id="net" aria-label="Internet"><i></i></button></div>
<ul class="works"><li>Dictation <b data-off="Still works">Works</b></li><li>Calls and files <b data-off="Still work">Work</b></li><li>Languages you have <b data-off="Still work">Work</b></li><li>A new language <b data-off="Waits for the internet">Downloads once</b></li></ul>
<p>Your voice is turned into text in memory, then forgotten. <a href="${ROOT}/privacy/">What the app saves and connects to</a>, or <a href="${REPO}">read the code</a>.</p>
</div></section>

<section class="ask"><div class="wrap">
<h2>Questions</h2>
<div>${ASKED.map((q) => faq.find((f) => f.q === q)).map((f) => `<details><summary>${esc(f.q)}</summary>${f.a}</details>`).join("")}<p><a href="${ROOT}/faq/">More questions</a></p></div>
</div></section>

<section class="get" id="download"><div class="wrap">
<h2>Get Speaknib</h2>
<div class="systems">
<div data-card="mac">${LAPTOP}<h3>Mac</h3><p>macOS 14.6 or later, Apple silicon. Signed, and notarized by Apple.</p><a class="btn" data-os="mac" href="${REPO}/releases">Download for Mac</a>${brew}</div>
<div data-card="win">${WINDOW}<h3>Windows</h3><p>Not signed yet, so Windows will warn you. Choose More info, then Run anyway.</p><a class="btn" data-os="win" href="${REPO}/releases">Download for Windows</a></div>
<div data-card="deb">${SHELL}<h3>Linux</h3><p>Works best in an X11 session. Wayland limits what it can type into.</p><p class="row"><a class="btn" data-os="deb" href="${REPO}/releases">Download .deb</a><a class="btn line" data-os="appimage" href="${REPO}/releases">AppImage</a></p></div>
<div data-card="phone">${PHONE}<h3>iPhone, iPad and Android</h3><p>${STORES.ios && STORES.android ? "Free, in both stores." : "Testers have it now. Coming soon to the App Store and Google Play."}</p>${STORES.ios ? `<a class="btn" href="${STORES.ios}">App Store</a> ` : ""}${STORES.android ? `<a class="btn" href="${STORES.android}">Google Play</a>` : ""}${STORES.ios || STORES.android ? "" : `<a class="btn line" href="#phones">See the phone app</a>`}</div>
</div>
<p class="fine">This is an early version, and the Windows and Linux builds have had little testing. <a href="${REPO}/issues">Tell us what breaks</a>.</p>
</div></section>`;
