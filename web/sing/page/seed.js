// The seed page's strip of the stage under the cover and the pitch: two tabs, the words and the video, folded until
// the song plays, which opens the video (the words without it), unless the visitor folded the strip while it played.
// A tab opens its own and folds the other; pressed again, it folds itself. The song's player is the one clock: the video's soundtrack is the song
// itself, so the video plays silent, kept to the player's time, playing, paused and seeking with it, and the tabs
// switch between pictures of the same moment. A press on the video plays or pauses the song; its button in the
// corner shows it on the whole screen. The words, as the file sings them: playing, they show the line being sung (each
// syllable filled as it is sung, as on the singing page) and the next under it, dimmed, at the same size; the next
// scrolls up into the first's place when its turn comes. Paused, they are a taller window to read and scroll. The
// words and their times are the render's own (tools/sing_site.py seed_words: /seed/words.json). And the song's
// name, who it's by and its cover for the phone's lock screen and the browser's media controls. And the steps to
// run the file as tabs, one for each kind of computer, opening on the visitor's own.

const HOLD = 0.1; // seconds a line stays once sung, before the next takes its place

const audio = document.getElementById("player");
const box = document.getElementById("words");
const film = document.querySelector("#video video");
const strip = document.getElementById("strip");
const tabs = strip ? [...strip.querySelectorAll(".striptabs button")] : [];
const panel = tab => document.getElementById(tab.getAttribute("aria-controls"));
const isOpen = el => tabs.some(t => panel(t) === el && t.getAttribute("aria-expanded") === "true");
let opened = () => {}; // the words' own response to being opened or folded (follow sets it)
let folded = false; // the visitor folded the strip while the song played

const DRIFT = 0.15; // seconds the video may stray from the song before it is set back to the song's time

// one panel shown, or none
function show(el) {
  for (const t of tabs) {
    const on = panel(t) === el;
    t.setAttribute("aria-expanded", String(on));
    panel(t).hidden = !on;
  }
  keep();
  opened(el === box);
}

// the video at the song's time, playing if the song is; still and unloaded while its tab is folded
const watching = () => film && audio && isOpen(film.parentElement);
function keep() {
  if (!watching()) { if (film) film.pause(); return; }
  if (Math.abs(film.currentTime - audio.currentTime) > DRIFT) film.currentTime = audio.currentTime;
  if (audio.paused || audio.ended) film.pause();
  else if (film.paused) film.play().catch(() => {});
}

if (strip && tabs.length) {
  for (const t of tabs) {
    t.addEventListener("click", () => {
      const open = !isOpen(panel(t));
      if (!open && audio && !audio.paused) folded = true;
      if (open) folded = false;
      show(open ? panel(t) : null);
    });
  }
  if (audio) {
    audio.addEventListener("play", () => {
      if (folded || tabs.some(t => t.getAttribute("aria-expanded") === "true")) return;
      const first = tabs.find(t => !t.hidden && (!film || panel(t) === film.parentElement)) || tabs.find(t => !t.hidden);
      if (first) show(panel(first));
    });
  }
  if (film && audio) {
    film.controls = false; // the song's player is the video's too
    film.muted = true;
    film.addEventListener("click", () => (audio.paused ? audio.play().catch(() => {}) : audio.pause()));
    for (const ev of ["play", "pause", "seeked", "ratechange"]) audio.addEventListener(ev, keep);
    audio.addEventListener("ratechange", () => { film.playbackRate = audio.playbackRate; });
    audio.addEventListener("timeupdate", () => { if (watching() && !film.seeking) keep(); }); // about 4 times a second
    film.addEventListener("waiting", () => { if (!audio.paused) film.addEventListener("playing", keep, { once: true }); });
    const whole = document.createElement("button");
    whole.type = "button";
    whole.className = "whole";
    whole.setAttribute("aria-label", "Full screen");
    whole.innerHTML = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M1 6V1h5M10 1h5v5M15 10v5h-5M6 15H1v-5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
    const pane = film.parentElement;
    whole.addEventListener("click", () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (pane.requestFullscreen) pane.requestFullscreen().catch(() => {});
      else if (film.webkitEnterFullscreen) film.webkitEnterFullscreen(); // an iPhone: the video alone
    });
    pane.append(whole);
  }
  strip.querySelector(".striptabs").hidden = false;
  show(null);
}

if (audio && box && box.dataset.words) {
  fetch(box.dataset.words)
    .then(r => (r.ok ? r.json() : null))
    .then(words => { if (words && Array.isArray(words.lines) && words.lines.length) follow(words.lines); })
    .catch(() => {}); // no words: the strip has the video alone
}

if (audio && "mediaSession" in navigator && typeof MediaMetadata === "function") {
  audio.addEventListener("play", () => {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: document.querySelector(".masthead h1").textContent.trim(),
      artist: document.querySelector(".masthead .kicker").textContent.trim(),
      artwork: [{ src: "/cover.jpg", sizes: "800x800", type: "image/jpeg" }],
    });
  });
}

// lines: [[start, end, [[text, start, end, wordEnd], ...]], ...], in seconds
// Every line is set once, one under another at one size, in a window that scrolls. Playing, the window is two lines
// tall, the line being sung at its top, lit, and the next under it, dimmed; when a line is done the window scrolls
// down by it, so the next rises into its place: always in order, and never changing size, paused or not. Opened
// by hand while the song isn't playing, the window is taller, to read through. A visitor who scrolls the words
// themselves is left to read for a few seconds before they follow the song again.
function follow(lines) {
  const view = document.createElement("div"), reel = document.createElement("div");
  view.className = "view";
  view.tabIndex = 0; // scrolled with the keys too
  view.setAttribute("aria-label", "The words, as they are sung");
  reel.className = "roll";
  const rows = lines.map(([, , syllables]) => {
    const p = document.createElement("p");
    p.className = "line";
    for (const [text, , , wordEnd] of syllables) {
      const s = document.createElement("span");
      s.className = "syl";
      s.textContent = text;
      p.append(s);
      if (wordEnd) p.append(" ");
    }
    reel.append(p);
    return p;
  });
  view.append(reel);
  box.append(view);
  let shown = -1, frame = 0, reading = -Infinity, browsing = false;
  const READ = 4000; // ms a visitor's own scrolling holds the words still
  const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;

  // the line being sung, or the next to be (through the intro and between verses); the last once all are sung
  const at = t => {
    let i = 0;
    while (i < lines.length - 1 && lines[i][1] + HOLD < t) i++;
    return i;
  };

  // the window's height: two lines (line i and the one after), or more to read when opened by hand while the song
  // isn't playing
  const size = i => {
    if (browsing) return Math.min(reel.offsetHeight, Math.max(160, Math.round(innerHeight * 0.4)));
    const row = rows[i], after = rows[i + 1] || row;
    return after.offsetTop === row.offsetTop ? 2 * row.offsetHeight : after.offsetTop + after.offsetHeight - row.offsetTop;
  };

  // line i lit, the window sized, and scrolled to it unless the visitor is reading on their own
  const place = (i, jump) => {
    rows.forEach((r, k) => r.classList.toggle("on", k === i));
    if (!isOpen(box)) return;
    view.style.height = `${size(i)}px`;
    if (performance.now() - reading > READ) view.scrollTo({ top: rows[i].offsetTop, behavior: smooth && !jump ? "smooth" : "auto" });
  };

  const draw = () => {
    const t = audio.currentTime, i = at(t);
    if (i !== shown) {
      shown = i;
      place(i);
    }
    const spans = rows[i].children;
    lines[i][2].forEach(([, a, b], k) => {
      const p = Math.max(0, Math.min(1, (t - a) / Math.max(b - a, 0.05)));
      spans[k].style.setProperty("--p", `${(p * 100).toFixed(1)}%`);
    });
  };

  const run = () => {
    draw();
    frame = audio.paused ? 0 : requestAnimationFrame(run);
  };
  for (const ev of ["wheel", "touchmove", "keydown"]) view.addEventListener(ev, () => { reading = performance.now(); }, { passive: true });
  opened = open => {
    if (open) { browsing = audio.paused; reading = -Infinity; place(shown, true); }
  };
  audio.addEventListener("play", () => {
    browsing = false;
    reading = -Infinity;
    place(shown);
    if (!frame) frame = requestAnimationFrame(run);
  });
  audio.addEventListener("pause", () => place(shown));
  for (const ev of ["seeked", "ended", "loadedmetadata"]) audio.addEventListener(ev, () => { reading = -Infinity; draw(); place(shown, true); });
  addEventListener("resize", () => { if (shown >= 0) place(shown, true); }); // the lines wrap anew at another width

  tabs.find(t => panel(t) === box).hidden = false;
  draw();
}

// Running the file: the steps for Windows and for a Mac or Linux as tabs (the page has both, one after the other,
// for a browser without this script). It opens on the kind of computer the visitor is on; the arrow keys move
// between the tabs, as tabs do.
const os = document.getElementById("os");
if (os) {
  const tabs = [...os.querySelectorAll('[role="tab"]')];
  const show = (tab, focus) => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
    }
    if (focus) tab.focus();
  };
  for (const [i, t] of tabs.entries()) {
    t.addEventListener("click", () => show(t));
    t.addEventListener("keydown", e => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      show(tabs[(i + step + tabs.length) % tabs.length], true);
    });
  }
  const platform = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "";
  os.querySelector('[role="tablist"]').hidden = false;
  os.classList.add("tabbed");
  show(document.getElementById(/win/i.test(platform) ? "tab-windows" : "tab-unix"));
}

// The command to type, copied at a press: a button beside it where the browser can copy (shown only then), which
// says so for a moment once it has.
for (const cmd of document.querySelectorAll(".cmd")) {
  const button = cmd.querySelector(".copy"), text = cmd.querySelector("pre");
  if (!button || !text || !navigator.clipboard || !navigator.clipboard.writeText) continue;
  button.hidden = false;
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text.textContent.trim());
      button.textContent = "Copied";
    } catch (e) {
      button.textContent = "Couldn't copy";
    }
    clearTimeout(button.timer);
    button.timer = setTimeout(() => { button.textContent = "Copy"; }, 2000);
  });
}
