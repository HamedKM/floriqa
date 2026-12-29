// Floriqa — éditeur de page artiste en aperçu direct (panel artistes + onglet Pages de l'admin)
(() => {
  const { esc, media, toast } = Floriqa;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const LINK_TYPES = [["instagram", "Instagram"], ["spotify", "Spotify"], ["soundcloud", "SoundCloud"], ["youtube", "YouTube"], ["website", "Website"]];
  const LABELS = { tagline: "Tagline", bio: "Biography", instagram: "Instagram", spotify: "Spotify", soundcloud: "SoundCloud", youtube: "YouTube", website: "Website",
    extra_links: "Other links", photo_url: "Page photo", gallery: "Gallery", tracks: "Tracks", sets: "Sets", videos: "Videos" };
  const KEYS = Object.keys(LABELS);
  // même composition que la page publique (artists.html) ; les tailles suivent la largeur du cadre
  document.head.appendChild(Object.assign(document.createElement("style"), { textContent: String.raw`
.pe { container-type: inline-size; --ease: cubic-bezier(.22,.8,.2,1); --c: #cfd6dc; --ink: #14130f; --soft: rgba(20,19,15,.18); --lit: #fff; --night: #12110f; color: var(--ink); border-radius: 26px; overflow: clip; background: linear-gradient(160deg, #97a5ab, #a9a5ad 60%, #b9a39d); }
.pe h1, .pe h2 { font-weight: 700; margin: 0; } .pe button { font: inherit; color: inherit; } .pe :focus-visible { outline: 3px solid currentColor; outline-offset: 2px; }
.pe-top { padding: 3cqw 3cqw 3.6cqw; --u: .94cqw; }
.pe-card { position: relative; height: 54cqw; border-radius: 24px; overflow: hidden; background: var(--c); color: var(--ink); box-shadow: 0 18px 40px rgba(12,14,22,.3); }
.pe-shot { position: absolute; left: 0; top: 0; bottom: 0; width: 56%; } .pe-shot > img { width: 100%; height: 100%; object-fit: cover; object-position: center 25%; display: block; }
.pe-shot::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent 76%, var(--c) 99%); pointer-events: none; }
.pe-shot .none { height: 100%; display: grid; place-items: center; background: rgba(0,0,0,.12); font-weight: 600; } .pe-shot .pe-ed { position: absolute; z-index: 1; left: 16px; bottom: 16px; }
.pe-info { position: absolute; top: 0; bottom: 0; left: 51.5%; right: 0; display: flex; flex-direction: column; padding: calc(var(--u) * 3.2) calc(var(--u) * 3.4) calc(var(--u) * 3) calc(var(--u) * 1.6); }
.pe-info h1 { font-size: calc(var(--u) * 10.4); line-height: .92; letter-spacing: -.055em; white-space: nowrap; } .pe-lb { margin-top: calc(var(--u) * 1.4); font-weight: 500; font-size: max(.85rem, var(--u) * 1.55); line-height: 1.35; }
.pe-idx { margin: auto 0; display: flex; flex-wrap: wrap; gap: .1rem calc(var(--u) * 1.9); } .pe-idx button { border: 0; background: none; padding: .3rem 0; cursor: pointer; font-weight: 700; letter-spacing: -.035em; font-size: max(1rem, var(--u) * 2.15); } .pe-idx button:hover { text-decoration: underline; text-underline-offset: 5px; } .pe sup { font-size: .6em; font-weight: 600; margin-left: .2em; line-height: 0; }
.pe-play { display: grid; grid-template-columns: auto 1fr; gap: 14px; align-items: center; min-width: 0; } .pe-disc { width: 50px; height: 50px; padding: 0; border: 0; border-radius: 50%; background: var(--ink); color: var(--c) !important; display: grid; place-items: center; cursor: pointer; } .pe-disc svg { width: 38%; fill: currentColor; }
.pe .pa, .pe .playing .pl { display: none; } .pe .playing .pa { display: block; }
.pe-tt { min-width: 0; } .pe-tt b { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: .95rem; } .pe-tt i { display: block; height: 4px; border-radius: 4px; margin: .4rem 0; background: linear-gradient(currentColor, currentColor) 0 / calc(var(--p, 0) * 100%) 100% no-repeat, var(--soft); } .pe-tt button { border: 0; background: none; padding: 0; font-size: .82rem; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.pe-acts { display: flex; gap: .6rem; margin-top: 1rem; }
.pe-b { display: inline-flex; align-items: center; justify-content: center; min-height: 46px; padding: 0 1.3rem; border-radius: 999px; border: 0; background: var(--fg, var(--ink)); color: var(--bg, var(--c)) !important; font-weight: 700; white-space: nowrap; } .pe-b.line { background: none; color: var(--fg, var(--ink)) !important; box-shadow: inset 0 0 0 2px currentColor; } .pe-acts .pe-b:first-child { flex: 1; }
button.pe-b { cursor: pointer; } .pe span.pe-b { cursor: default; }
.pe-ed { display: inline-flex; align-items: center; gap: .4rem; min-height: 38px; padding: 0 1rem; border: 0; border-radius: 999px; background: #fff; color: #14130f !important; font-weight: 700 !important; font-size: .88rem !important; cursor: pointer; box-shadow: 0 2px 12px rgba(0,0,0,.22); } .pe-ed:hover { background: #14130f; color: #fff !important; }
.pe-kit { --bg: var(--c); --fg: var(--ink); --hair: var(--soft); background: var(--bg); color: var(--fg); border-radius: 30px 30px 0 0; overflow: clip; }
.pe-tabs { display: flex; gap: 1.5rem; padding: 1.1rem 3.6cqw .7rem; flex-wrap: wrap; } .pe-tabs button { border: 0; background: none; padding: .3rem 0; font-weight: 700; cursor: pointer; } .pe-tabs button:hover { text-decoration: underline; text-underline-offset: 6px; text-decoration-thickness: 3px; }
.pe section { padding: clamp(2rem, 5cqw, 4.4rem) 3.6cqw; scroll-margin-top: 9.5rem; } .pe section.night { --bg: var(--night); --fg: var(--lit); --hair: rgba(255,255,255,.2); background: var(--bg); color: var(--fg); }
.pe .night + .night { padding-top: 0; }
.pe-head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; margin-bottom: 1.4rem; } .pe h2 { font-size: clamp(2.1rem, 6cqw, 4.2rem); letter-spacing: -.055em; line-height: .95; }
.pe-note { font-size: .88rem; font-weight: 500; line-height: 1.45; opacity: .78; }
.pe-lead { font-size: clamp(1.5rem, 4.3cqw, 3.2rem); line-height: 1.08; letter-spacing: -.04em; font-weight: 700; text-wrap: pretty; } .pe-about { display: grid; grid-template-columns: 1fr 1fr; gap: 1.6rem 5cqw; margin-top: 2rem; align-items: start; } .pe-about p { line-height: 1.6; } .pe-about p + p { margin-top: 1rem; }
.pe-who b { display: block; margin-bottom: .5rem; } .pe-who p.n { font-size: clamp(1.2rem, 2.6cqw, 2rem); line-height: 1.14; letter-spacing: -.035em; font-weight: 700; margin-bottom: 1.6rem; } .pe-logos { display: flex; flex-wrap: wrap; align-items: center; gap: 1.1rem 2rem; margin-bottom: 1rem; } .pe-logos i { height: 52px; aspect-ratio: var(--r, 1.4); background: var(--fg); -webkit-mask: var(--src) center / contain no-repeat; mask: var(--src) center / contain no-repeat; } .pe-logos span { font-size: 1.25rem; font-weight: 700; }
.pe .pe-in { width: 100%; padding: .8rem 1rem; margin: .35rem 0 1rem; border: 2px solid var(--fg); border-radius: 14px; background: #fff; color: #14130f; font: inherit; line-height: 1.55; } .pe textarea.pe-in { min-height: 260px; resize: vertical; }
.pe-row { display: flex; gap: .7rem; align-items: center; flex-wrap: wrap; }
.pe-stage { position: relative; height: 34cqw; margin-bottom: 1.6rem; } .pe-stage .side { position: absolute; top: 17%; height: 66%; width: 36cqw; object-fit: cover; filter: saturate(.55) brightness(.6); -webkit-mask: linear-gradient(90deg, transparent, #000 35%, #000 65%, transparent); mask: linear-gradient(90deg, transparent, #000 35%, #000 65%, transparent); } .pe-stage .side.l { left: -3.6cqw; } .pe-stage .side.r { right: -3.6cqw; }
.pe-stage .main { position: absolute; left: 50%; top: 0; height: 100%; aspect-ratio: 16/9; transform: translateX(-50%); border-radius: 22px; background: #000; object-fit: contain; box-shadow: 0 16px 50px rgba(0,0,0,.5); }
.pe-films { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(190px, 100%), 1fr)); gap: 12px; } .pe-reels { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(170px, 46%), 1fr)); gap: 14px; }
.pe-v { position: relative; border-radius: 14px; overflow: hidden; background: #26241f; } .pe-films .pe-v { aspect-ratio: 16/9; } .pe-films .pe-v video { pointer-events: none; } .pe-reels .pe-v { aspect-ratio: 9/16; border-radius: 20px; } .pe-v video { width: 100%; height: 100%; object-fit: cover; display: block; } .pe-v.on::after { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 4px var(--lit); pointer-events: none; }
.pe-cov { position: absolute; left: .6rem; bottom: .6rem; min-height: 34px; padding: 0 .9rem; border: 0; border-radius: 99px; background: rgba(0,0,0,.66); color: #fff !important; font-size: .82rem !important; font-weight: 700 !important; cursor: pointer; } .pe-cov:hover { background: #fff; color: #14130f !important; } .pe-reels .pe-cov { bottom: 4.6rem; }
.pc-box { display: flex; flex-direction: column; gap: .9rem; } .pc-big { flex: 1; min-height: 0; position: relative; display: grid; place-items: center; border-radius: 12px; background: #14130f; overflow: hidden; } .pc-big video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; } .pc-wait { position: relative; color: #fff; padding: 1rem; text-align: center; }
.pc-strip { position: relative; height: 72px; flex: none; border-radius: 10px; background: #26241f; touch-action: none; } .pc-frames { display: flex; height: 100%; overflow: hidden; border-radius: inherit; } .pc-frames canvas { flex: 1 1 0; min-width: 0; height: 100%; object-fit: cover; opacity: 0; transition: opacity .3s; } .pc-frames canvas.in { opacity: 1; }
.pc-cur { position: absolute; top: -6px; bottom: -6px; width: 6px; margin-left: -3px; border-radius: 6px; background: #fff; box-shadow: 0 0 0 2px #14130f, 0 2px 10px rgba(0,0,0,.4); pointer-events: none; } .pc-strip input { position: absolute; inset: -8px; width: calc(100% + 16px); height: calc(100% + 16px); margin: 0; opacity: 0; cursor: ew-resize; touch-action: none; } .pc-strip:focus-within { outline: 2px solid currentColor; outline-offset: 8px; }
.pe-n { position: absolute; left: 2.9rem; top: .72rem; padding: .1rem .55rem; border-radius: 99px; background: rgba(0,0,0,.6); color: #fff; font-size: .78rem; font-weight: 700; pointer-events: none; }
.pe-add { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .3rem; padding: .6rem; border: 2px dashed currentColor; border-radius: 14px; background: none; cursor: pointer; font-weight: 700 !important; font-size: .92rem !important; line-height: 1.2; } .pe-add b { font-size: 1.9rem; line-height: 1; font-weight: 500; } .pe-add:hover { background: var(--fg); color: var(--bg) !important; } .pe-films .pe-add { aspect-ratio: 16/9; } .pe-reels .pe-add { aspect-ratio: 9/16; border-radius: 20px; } .pe-wide { flex-direction: row; width: 100%; min-height: 62px; margin-top: 1rem; gap: .7rem; }
.pe-src { display: flex; gap: .5rem; flex-wrap: wrap; } .pe-src > * { display: inline-flex; align-items: center; min-height: 42px; padding: 0 1.1rem; border: 0; border-radius: 999px; background: none; box-shadow: inset 0 0 0 2px var(--fg); font-weight: 700 !important; font-size: .93rem; } .pe-src button { cursor: pointer; } .pe-src button:hover, .pe-src .on { background: var(--fg); color: var(--bg) !important; } .pe-src .plus { box-shadow: none; border: 2px dashed currentColor; }
.pe-tr { position: relative; display: grid; grid-template-columns: auto 34px minmax(0, 1fr) auto auto; gap: .5rem; align-items: center; min-height: 60px; border-bottom: 1px solid var(--hair); font-weight: 600; background: var(--bg); } .pe-tr .go { width: 34px; height: 44px; border: 0; background: none; padding: 0; cursor: pointer; display: grid; place-items: center; } .pe-tr .go svg { width: 15px; fill: currentColor; } .pe-tr .t { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pe-tr.now::after { content: ""; position: absolute; left: 0; bottom: -1px; height: 3px; width: calc(100% * var(--p, 0)); background: currentColor; pointer-events: none; }
.pe-pick { display: inline-flex; align-items: center; gap: .5rem; padding: .45rem .8rem .45rem .6rem; border-radius: 99px; cursor: pointer; font-size: .88rem; white-space: nowrap; box-shadow: inset 0 0 0 1.5px var(--hair); } .pe .pe-pick input { appearance: none; -webkit-appearance: none; width: 20px; height: 20px; margin: 0; padding: 0; background: none !important; color: inherit !important; border: 2px solid currentColor !important; border-radius: 6px; display: grid; place-items: center; cursor: pointer; } .pe-pick input:checked::after { content: "✓"; font-size: .85rem; font-weight: 800; line-height: 1; } .pe-pick:has(:checked) { background: var(--fg); color: var(--bg); box-shadow: none; }
.pe-mini { display: flex; gap: .3rem; white-space: nowrap; } .pe-mini button { border: 0; background: none; padding: .45rem .5rem; border-radius: 8px; font-size: .85rem; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; } .pe-mini button:hover { background: var(--hair); }
.pe-wall { display: flex; flex-wrap: wrap; gap: 12px; --rh: 210px; } .pe-ph { position: relative; flex: var(--r, 1) 1 calc(var(--r, 1) * var(--rh)); max-width: calc(var(--r, 1) * var(--rh) * 1.6); aspect-ratio: var(--r, 1); border-radius: 14px; overflow: hidden; background: var(--hair); } .pe-ph img { width: 100%; height: 100%; object-fit: cover; display: block; } .pe-wall .pe-add { flex: 1 1 190px; max-width: 320px; min-height: var(--rh); }
/* envoi en cours : la vignette du fichier, assombrie, avec le pourcentage et une barre */
.pe-up { position: relative; overflow: hidden; border-radius: 14px; background: #26241f; color: #fff; display: grid; place-items: center; } .pe-films .pe-up { aspect-ratio: 16/9; } .pe-reels .pe-up { aspect-ratio: 9/16; border-radius: 20px; } .pe-wall .pe-up { flex: 0 1 210px; min-height: var(--rh); }
.pe-up img, .pe-up video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: .38; } .pe-up > div { position: relative; width: 82%; text-align: center; display: grid; gap: .45rem; justify-items: center; } .pe-up b { font-size: 1.35rem; font-variant-numeric: tabular-nums; } .pe-up small { font-size: .8rem; font-weight: 600; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pe-up u { display: block; width: 100%; height: 6px; border-radius: 6px; background: linear-gradient(#fff, #fff) 0 / calc(var(--w, 0) * 100%) 100% no-repeat, rgba(255,255,255,.3); transition: background-size .25s; }
.pe-spin { width: 26px; height: 26px; border: 3px solid rgba(255,255,255,.3); border-top-color: #fff; border-radius: 50%; animation: pe-turn .8s linear infinite; } @keyframes pe-turn { to { rotate: 1turn; } }
.pe-up.row { min-height: 60px; margin-top: 8px; border-radius: 12px; place-items: stretch; } .pe-up.row > div { width: auto; padding: 0 1rem; grid-template-columns: auto minmax(0, 1fr) minmax(80px, 30%) 4rem; align-items: center; gap: .9rem; text-align: left; } .pe-up.row small { justify-self: start; font-size: .95rem; } .pe-up.row b { font-size: 1rem; text-align: right; }
.pe-shot .pe-up { position: absolute; inset: 0; border-radius: 0; background: rgba(20,19,15,.45); z-index: 2; }
/* fichier ajouté, en attente de son image */
.pe .busy::before { content: ""; position: absolute; z-index: 1; left: 50%; top: 50%; width: 28px; height: 28px; margin: -14px; border: 3px solid rgba(255,255,255,.35); border-top-color: #fff; border-radius: 50%; animation: pe-turn .8s linear infinite; pointer-events: none; } .pe .busy.pe-ph { background: #26241f; }
.pe-end { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 1.5rem; }
.pe .pg-grip { position: absolute; color: #fff; } .pe-tr .pg-grip { position: static; background: none; color: inherit; } .pe [data-card] { cursor: grab; } .pe .pg-x { z-index: 2; color: #fff; font-size: .78rem; font-weight: 600; } .pe .pg-drag { z-index: 30; box-shadow: 0 18px 44px rgba(0,0,0,.45); } .pe-tr.pg-drag { border-radius: 12px; }
.pg-bar.card.pe-bar, body.app .pg-stage .pg-bar.card.pe-bar { position: sticky; top: 5rem; z-index: 40; margin-bottom: 1rem; } body.app .pg-stage .pg-bar.card.pe-bar { background: rgba(38,45,58,.94); }
@container (max-width: 640px) {
  .pe-card { height: auto; } .pe-shot { position: relative; width: 100%; height: 92cqw; } .pe-shot::after { background: linear-gradient(transparent 76%, var(--c) 99%); } .pe-info { position: relative; left: 0; padding: 0 1.2rem 1.3rem; } .pe-info h1 { font-size: 17cqw; } .pe-idx { margin: 1rem 0; }
  .pe section, .pe-tabs { padding-inline: 1.2rem; } .pe-about { grid-template-columns: 1fr; } .pe-stage { height: 52cqw; } .pe-stage .side { display: none; } .pe-wall { --rh: 130px; }
  .pe-tr { grid-template-columns: auto 34px minmax(0, 1fr); padding: .5rem 0; } .pe-tr .pe-pick { grid-column: 2 / -1; justify-self: start; } .pe-tr .pe-mini { grid-column: 2 / -1; } .pe-tr .pg-grip { width: 44px; height: 44px; }
}
` }));
  const PL = `<svg class="pl" viewBox="0 0 20 20"><path d="M5 2l13 8-13 8z"/></svg><svg class="pa" viewBox="0 0 20 20"><path d="M4 2h4v16H4zM12 2h4v16h-4z"/></svg>`;
  // couleur de la page : le fond de la photo, et l'encre la plus lisible dessus (même calcul que la page publique)
  const dress = (el, src) => new Promise((res) => { const im = new Image(); im.crossOrigin = "anonymous"; im.onerror = () => res(null); im.src = src; im.onload = () => { try {
    const n = 48, c = document.createElement("canvas"); c.width = c.height = n; const x = c.getContext("2d"); x.drawImage(im, 0, 0, n, n); const d = x.getImageData(0, 0, n, n).data, bins = {};
    for (let j = 0; j < n * .7; j++) for (let i = n - 9; i < n; i++) { const k = (j * n + i) * 4, b = bins[[d[k] >> 5, d[k + 1] >> 5, d[k + 2] >> 5]] ||= [0, 0, 0, 0]; b[0]++; b[1] += d[k]; b[2] += d[k + 1]; b[3] += d[k + 2]; }
    const b = Object.values(bins).sort((p, q) => q[0] - p[0])[0], rgb = b.slice(1).map((v) => Math.round(v / b[0]));
    const L = rgb.map((v) => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0), light = L > .19;
    for (const [k, v] of [["--c", `rgb(${rgb})`], ["--ink", light ? "#14130f" : "#fff"], ["--soft", light ? "rgba(20,19,15,.2)" : "rgba(255,255,255,.28)"], ["--lit", L > .3 ? `rgb(${rgb})` : "#fff"]]) el.style.setProperty(k, v);
  } catch {} res(); }; });
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const fileTitle = (n) => n.replace(/\.[^.]+$/, "").replace(/_+/g, " ").replace(/(\S)-(?=\S)/g, "$1 ").replace(/\s+/g, " ").trim();
  const isVerticalVideo = (file) => new Promise((res) => {
    const v = document.createElement("video"); v.preload = "metadata";
    v.onloadedmetadata = () => { res(v.videoHeight > v.videoWidth); URL.revokeObjectURL(v.src); };
    v.onerror = () => res(null); v.src = URL.createObjectURL(file);
  });
  const pick = (accept, multiple = false) => new Promise((res) => {
    const i = document.createElement("input"); i.type = "file"; i.accept = accept; i.multiple = multiple;
    i.onchange = () => res([...i.files]); i.click();
  });

  // ---------- source des fichiers : ordinateur ou press kit ----------
  const KINDS = {
    image: { test: (x) => x.category === "photo" || /\.(jpe?g|png|webp|gif|heic)$/i.test(x.name), label: "photos" },
    audio: { test: (x) => x.category === "audio" || /\.(mp3|wav|aiff?|flac|m4a)$/i.test(x.name), label: "tracks" },
    video: { test: (x) => x.category === "video" || /\.(mp4|mov|m4v|webm)$/i.test(x.name), label: "videos" },
  };
  // petit menu « From my computer / From the press kit » sous le bouton cliqué
  const sourceMenu = (btn) => new Promise((res) => {
    const m = document.createElement("div"); m.className = "pg-src";
    m.innerHTML = `<button type="button" data-s="pc">💻 From my computer</button><button type="button" data-s="pk">🗂️ From the press kit</button>`;
    document.body.appendChild(m);
    const r = btn.getBoundingClientRect();
    m.style.top = `${r.bottom + window.scrollY + 6}px`; m.style.left = `${Math.max(8, Math.min(r.left + window.scrollX, window.scrollX + innerWidth - m.offsetWidth - 8))}px`;
    const done = (v) => { m.remove(); document.removeEventListener("mousedown", out, true); res(v); };
    const out = (e) => { if (!m.contains(e.target)) done(null); };
    setTimeout(() => document.addEventListener("mousedown", out, true));
    $$("[data-s]", m).forEach((b) => b.onclick = () => done(b.dataset.s));
  });
  // fenêtre de choix dans le press kit : dossiers en vignettes, puis fichiers à cocher
  const pickPressKit = (pk, kind, multiple, refs = false, onPage = [], start = null) => new Promise(async (res) => {
    const K = KINDS[kind];
    const w = document.createElement("div"); w.className = "confirm-overlay"; w.style.alignItems = "flex-start"; w.style.overflow = "auto";
    w.innerHTML = `<div class="card confirm-box pg-pkpick"><p class="muted">Loading the press kit…</p></div>`;
    document.body.appendChild(w);
    const box = $(".pg-pkpick", w), done = (v) => { w.remove(); res(v); };
    w.onclick = (e) => { if (e.target === w) done(null); };
    let data; try { data = await pk.load(); } catch { data = null; }
    if (!data) { toast("Could not load the press kit.", "err"); return done(null); }
    const files = (data.files || []).filter(K.test), sel = new Set();
    // déjà sur la page (brouillon compris) : marqués et non sélectionnables, pour ne pas les ajouter deux fois
    const paths = new Set(onPage.map((u) => Floriqa.pkPathOf(u)).filter(Boolean)), used = new Set(files.filter((x) => paths.has(x.preview_path) || paths.has(x.storage_path)).map((x) => x.id));
    let cur = start && (data.folders || []).find((f) => start.test(f.name) && files.some((x) => x.folder_id === f.id))?.id || null; // ouvre directement le bon dossier
    const draw = () => {
      const folders = [...(data.folders || []), { id: "", name: "Not in a folder" }].map((f) => ({ ...f, n: files.filter((x) => (x.folder_id || "") === f.id).length, k: files.filter((x) => (x.folder_id || "") === f.id && used.has(x.id)).length })).filter((f) => f.n);
      const list = cur === null ? [] : files.filter((x) => (x.folder_id || "") === cur), fo = (data.folders || []).find((f) => f.id === cur);
      box.innerHTML = `<div class="toolbar" style="margin:0 0 .6rem"><h3 class="grow" style="margin:0">Choose ${multiple ? K.label : K.label.replace(/s$/, "")} from the press kit</h3>
          <button class="btn" type="button" data-no>Cancel</button><button class="btn primary" type="button" data-ok ${sel.size ? "" : "disabled"}>${sel.size ? `Add ${sel.size}` : "Add"}</button></div>
        ${Floriqa.pkCrumbs(cur === null ? "" : (fo ? `${Floriqa.pkFolderIcon(fo.name)} ${fo.name}` : "🗂️ Not in a folder"))}
        <div class="pks-grid">${cur === null
          ? folders.map((f) => Floriqa.pkFolderTile({ ...f, id: f.id || "none" }, f.n, f.k ? { extra: ` · ${f.k} on the page` } : {})).join("") || `<p class="muted pks-empty">No ${K.label} in the press kit yet.</p>`
          : list.map((x) => `<div class="pks-item ${sel.has(x.id) ? "on" : ""} ${used.has(x.id) ? "used" : ""}" data-id="${x.id}" ${used.has(x.id) ? 'title="Already on the page"' : ""}><div class="pks-prev">${Floriqa.pkPrev(x)}</div>${used.has(x.id) ? `<span class="pks-used">✓ On the page</span>` : ""}<div class="pks-name" title="${esc(x.name)}">${esc(x.name)}</div>
            ${kind === "image" ? "" : `<button type="button" class="btn small pks-watch" data-watch>${kind === "video" ? "▶ Watch" : "▶ Listen"}</button>`}</div>`).join("")}</div>`;
      if (kind === "video") Floriqa.pkVideos(box, (p) => pk.sign(p));
      const imgs = $$("img[data-sign]", box); if (imgs.length) pk.sign(imgs.map((i) => i.dataset.sign)).then((u) => u.forEach((x, k) => { if (x) imgs[k].src = x; }));
      $("[data-no]", box).onclick = () => done(null);
      $("[data-crumb]", box).onclick = () => { cur = null; draw(); };
      $$(".pks-folder", box).forEach((el) => el.onclick = () => { cur = el.dataset.folder === "none" ? "" : el.dataset.folder; draw(); });
      $$(".pks-item", box).forEach((el) => el.onclick = (e) => {
        const id = el.dataset.id;
        // « Watch » / « Listen » ouvre le fichier en grand (précédent / suivant), un clic ailleurs le sélectionne
        if (e.target.closest("[data-watch]")) return Floriqa.previewList(list, list.findIndex((x) => x.id === id), async (f) => ({ url: (await pk.sign([f.preview_path || f.storage_path]))[0] }));
        if (used.has(id)) return toast("Already on the page.");
        const had = sel.has(id); if (!multiple) sel.clear(); had ? sel.delete(id) : sel.add(id);
        $$(".pks-item", box).forEach((y) => y.classList.toggle("on", sel.has(y.dataset.id)));
        const ok = $("[data-ok]", box); ok.disabled = !sel.size; ok.textContent = sel.size ? `Add ${sel.size}` : "Add";
      });
      $("[data-ok]", box).onclick = async () => {
        const b = $("[data-ok]", box); b.disabled = true; b.textContent = "Loading…";
        const out = [];
        for (const x of files.filter((y) => sel.has(y.id))) { if (refs) { out.push({ pkRef: x }); continue; } const f = await pk.file(x); if (f) out.push(f); }
        done(out);
      };
    };
    draw();
  });
  // cartes à reclasser en les glissant : la carte suit la souris (ou le doigt, par sa poignée ⠿), les autres s'écartent
  const GRIP = `<button type="button" class="pg-grip" data-grip title="Drag to reorder" aria-label="Drag to reorder, or use the arrow keys">⠿</button>`;
  function sortCards(box, onDone) {
    const cards = () => [...box.querySelectorAll(":scope > [data-card]")];
    // déplace la carte dans la page, et fait glisser les autres jusqu'à leur nouvelle place
    const move = (el, ref) => {
      const cs = cards().filter((c) => c !== el), was = cs.map((c) => c.getBoundingClientRect());
      box.insertBefore(el, ref);
      cs.forEach((c, k) => { const n = c.getBoundingClientRect(), dx = was[k].left - n.left, dy = was[k].top - n.top;
        if (dx || dy) c.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: "none" }], { duration: 180, easing: "ease-out" }); });
    };
    const finish = (before) => { const now = cards(); if (now.some((c, k) => c !== before[k])) onDone(now.map((c) => +c.dataset.card)); };
    box.addEventListener("dragstart", (e) => e.preventDefault());
    box.addEventListener("keydown", (e) => {
      const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (!d || !e.target.closest("[data-grip]")) return;
      const el = e.target.closest("[data-card]"), cs = cards(), k = cs.indexOf(el), to = cs[k + d]; e.preventDefault(); if (!to) return;
      const g = e.target; move(el, d < 0 ? to : to.nextSibling); g.focus(); finish(cs);
    });
    box.addEventListener("pointerdown", (e) => {
      const el = e.target.closest("[data-card]"), grip = e.target.closest("[data-grip]"); if (!el || e.button) return;
      if (!grip && (e.pointerType !== "mouse" || e.target.closest("button, audio, input"))) return;
      // en bas d'une vidéo : la barre de lecture reste utilisable
      if (!grip && e.target.tagName === "VIDEO" && e.clientY > e.target.getBoundingClientRect().bottom - 80) return;
      if (grip) e.preventDefault();
      const before = cards(), r0 = el.getBoundingClientRect(), gx = e.clientX - r0.left, gy = e.clientY - r0.top;
      let on = false, x = e.clientX, y = e.clientY, last = 0, raf = 0;
      let sc = box.parentElement; while (sc && sc !== document.body && !(sc.scrollHeight > sc.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
      const page = !sc || sc === document.body; if (page) sc = document.scrollingElement;
      const place = () => { el.style.transform = "none"; const r = el.getBoundingClientRect(); el.style.transform = `translate(${x - gx - r.left}px,${y - gy - r.top}px) rotate(1.5deg) scale(1.02)`; };
      const tick = () => {
        const v = page ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect(), z = 90;
        const k = y < v.top + z ? (y - v.top - z) / z : y > v.bottom - z ? (y - v.bottom + z) / z : 0;
        if (k) sc.scrollBy({ top: Math.max(-1, Math.min(1, k)) * 16, behavior: "instant" });
        if (Date.now() - last > 200) {
          const cs = cards(), over = cs.find((c) => { if (c === el) return false; const r = c.getBoundingClientRect(); return x > r.left && x < r.right && y > r.top && y < r.bottom; });
          if (over) { last = Date.now(); move(el, cs.indexOf(over) > cs.indexOf(el) ? over.nextSibling : over); }
        }
        place(); raf = requestAnimationFrame(tick);
      };
      const mv = (ev) => { if (ev.pointerId !== e.pointerId) return; x = ev.clientX; y = ev.clientY;
        if (!on && Math.hypot(x - e.clientX, y - e.clientY) > 6) { on = true; el.classList.add("pg-drag"); document.body.classList.add("pg-dragging"); getSelection()?.removeAllRanges(); tick(); } };
      const up = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
        if (!on) return;
        cancelAnimationFrame(raf);
        // le relâchement n'ouvre pas la photo et ne lance pas la vidéo
        const stop = (c) => { c.preventDefault(); c.stopPropagation(); }; addEventListener("click", stop, { capture: true, once: true }); setTimeout(() => removeEventListener("click", stop, true), 60);
        const from = el.style.transform; el.style.transform = ""; document.body.classList.remove("pg-dragging");
        const a = el.animate([{ transform: from }, { transform: "none" }], { duration: 200, easing: "ease-out" }); a.onfinish = a.oncancel = () => el.classList.remove("pg-drag");
        finish(before);
      };
      addEventListener("pointermove", mv); addEventListener("pointerup", up); addEventListener("pointercancel", up);
    });
  }
  // photo HD du press kit -> taille raisonnable pour le site
  const shrink = async (file, max = 2200) => {
    try {
      const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
      if (k === 1 && file.size < 1.5e6) return file;
      const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.88));
      return blob ? new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
    } catch { return file; }
  };

  // données d'un artiste (ligne floriqa_artists + relations) -> objet page
  function pageOf(a) {
    const by = (x, y) => x.sort - y.sort;
    return {
      name: a.name, tagline: a.tagline, bio: a.bio, instagram: a.instagram, spotify: a.spotify, soundcloud: a.soundcloud, youtube: a.youtube, website: a.website,
      extra_links: a.extra_links || [], photo_url: a.photo_url || a.card_url || null, card_url: a.card_url,
      gallery: (a.floriqa_artist_photos || []).sort(by).map((p) => p.url),
      tracks: (a.floriqa_tracks || []).filter((t) => !t.is_set).sort(by).map((t) => ({ ...(t.on_card ? { card: true } : {}), title: t.title, audio_url: t.audio_url })),
      sets: (a.floriqa_tracks || []).filter((t) => t.is_set).sort(by).map((t) => ({ title: t.title, audio_url: t.audio_url, note: t.note || "" })),
      videos: (a.floriqa_videos || []).sort(by).map((v) => ({ title: v.title, video_url: v.video_url, vertical: v.vertical, ...(v.cover_url ? { cover: v.cover_url } : {}) })),
    };
  }

  // la pellicule d'une vidéo : on glisse dessus, l'image choisie s'affiche en grand -> { file, t }, { reset } ou null
  function pickCover(url, { from = NaN, has = false } = {}) {
    return new Promise((resolve) => {
      const box = document.createElement("div"); box.className = "card modal pc-box"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Choose the cover");
      const vid = (c) => `<video class="${c}" crossorigin="anonymous" muted playsinline preload="auto"></video>`;
      box.innerHTML = `<h3 style="margin:0">Choose the cover</h3><div class="pc-big">${vid("pc-main")}<span class="pc-wait">Loading…</span></div>
        <div class="pc-strip"><div class="pc-frames"></div><i class="pc-cur"></i><input type="range" min="0" max="1" step="0.04" value="0" disabled aria-label="Moment in the video"></div>
        <div class="toolbar" style="margin:0"><span class="muted pc-t"></span><span class="grow"></span>${has ? `<button type="button" class="btn" data-reset>Automatic cover</button>` : ""}<button type="button" class="btn" data-cancel>Cancel</button><button type="button" class="btn primary" data-ok disabled>Use this image</button></div>`;
      document.body.appendChild(box);
      const main = $(".pc-main", box), rng = $("input", box), cur = $(".pc-cur", box), wait = $(".pc-wait", box), ok = $("[data-ok]", box), row = $(".pc-frames", box); let open = true, want = 0;
      const tiny = Object.assign(document.createElement("video"), { crossOrigin: "anonymous", muted: true, playsInline: true, preload: "auto" });
      const done = (x) => { if (!open) return; open = false; removeEventListener("keydown", esc_, true); [main, tiny].forEach((v) => { v.pause(); v.removeAttribute("src"); v.load(); }); box.remove(); resolve(x); };
      const esc_ = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(null); } }; addEventListener("keydown", esc_, true);
      const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
      const paint = () => { cur.style.left = `${want / (main.duration || 1) * 100}%`; $(".pc-t", box).textContent = `${clock(want)} / ${clock(main.duration || 0)}`; };
      const seek = () => { if (!main.seeking && Math.abs(main.currentTime - want) > .02) { ok.disabled = true; main.currentTime = want; } };
      const snap = (v, w, h, q) => new Promise((r, no) => { try { const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(v, 0, 0, w, h); c.toBlob((b) => b ? r(b) : no(new Error("no image")), "image/jpeg", q); } catch (e) { no(e); } });
      main.onloadeddata = () => {
        const d = main.duration; if (!isFinite(d) || !main.videoWidth) return main.onerror(); wait.hidden = true; rng.max = Math.max(.04, d - .05); rng.disabled = false;
        want = Math.min(isFinite(from) ? from : Math.min(1, d / 2), +rng.max); rng.value = want; paint(); if (Math.abs(main.currentTime - want) < .02) ok.disabled = false; else seek(); rng.focus({ preventScroll: true });
      };
      main.onseeked = () => { if (Math.abs(main.currentTime - want) > .06) seek(); else ok.disabled = false; };
      main.onerror = () => { if (!open) return; wait.hidden = false; wait.textContent = "This browser cannot open this video."; };
      rng.oninput = () => { want = +rng.value; paint(); seek(); };
      // les images de la pellicule arrivent une par une
      tiny.onloadeddata = async () => {
        const r = tiny.videoWidth / tiny.videoHeight, H = 72, n = Math.max(4, Math.min(24, Math.ceil(row.clientWidth / (H * r)))), d = tiny.duration; if (!isFinite(d)) return;
        row.innerHTML = "<canvas></canvas>".repeat(n);
        for (const [i, c] of [...row.children].entries()) {
          if (!open) return; await new Promise((k) => { const t = setTimeout(k, 12000); tiny.onseeked = () => { clearTimeout(t); k(); }; tiny.currentTime = Math.min(d - .05, d * (i + .5) / n); });
          if (!open) return; c.height = H * 2; c.width = Math.round(H * 2 * r); c.getContext("2d").drawImage(tiny, 0, 0, c.width, c.height); c.className = "in";
        }
      };
      main.src = url; tiny.src = url;
      $("[data-cancel]", box).onclick = () => done(null); $("[data-reset]", box)?.addEventListener("click", () => done({ reset: true }));
      ok.onclick = async () => { ok.disabled = true; const k = Math.min(1, 1280 / Math.max(main.videoWidth, main.videoHeight)), t = main.currentTime;
        try { done({ file: new File([await snap(main, Math.round(main.videoWidth * k), Math.round(main.videoHeight * k), .84)], "cover.jpg", { type: "image/jpeg" }), t }); } catch { ok.disabled = false; toast("The image could not be saved. Try again.", "err"); } };
    });
  }

  function pageEditor(root, o) {
    const cur = o.cur;
    let draft = clone(o.start || cur); draft.sets ||= [];
    const start = clone(draft);
    let editingText = false;
    const changes = () => KEYS.filter((k) => JSON.stringify(draft[k] ?? null) !== JSON.stringify(cur[k] ?? null));
    root.innerHTML = `
      <div class="pg-bar card pe-bar">
        <div class="grow"><b>${o.title || "Your page, as it appears on floriqa.xyz"}</b><div class="muted pg-state"></div></div>
        ${o.publicUrl ? `<a class="btn small" target="_blank" href="${esc(o.publicUrl)}">View public page ↗</a>` : ""}
        ${o.extraButtons || ""}
        <button class="btn primary pg-send">${o.sendLabel || "Send for approval"}</button>
      </div>
      <div class="pg-preview"></div>`;
    const bar = { state: $(".pg-state", root), send: $(".pg-send", root) }, pv = $(".pg-preview", root);
    // envoi avec la fenêtre de progression ; pas de publication tant que des fichiers partent encore
    let sending = 0;
    // ce qui part en ce moment, affiché à sa place dans la page (zone : films, reels, tracks, photos ou cover)
    const ADD = { films: "[data-addvideo=h]", reels: "[data-addvideo=v]", tracks: "[data-addtrack]", sets: "[data-addset]", photos: "[data-addphoto]", cover: "[data-pen]" };
    let out = [], outN = 0;
    const upTile = (x) => { const t = x.f.type || "", rowy = /^(tracks|sets)$/.test(x.zone), pic = rowy ? "" : /^image/.test(t) ? `<img src="${x.url}" alt="">` : /^video/.test(t) ? `<video muted playsinline preload="metadata" src="${x.url}#t=0.5"></video>` : "", pc = Math.floor(x.p * 100);
      return `<div class="pe-up ${rowy ? "row" : ""}" data-up="${x.id}" role="status" style="--w:${x.p}">${pic}<div><span class="pe-spin"></span>${rowy ? `<small>${esc(x.f.name)}</small><u></u><b>${pc} %</b>` : `<b>${pc} %</b><u></u><small>${esc(x.f.name)}</small>`}</div></div>`; };
    const upTiles = (zone) => out.filter((x) => x.zone === zone).map(upTile).join("");
    const upPaint = (x, n) => { x.p = Math.min(1, n / (x.f.size || 1)); const el = $(`[data-up="${x.id}"]`, pv); if (!el) return; el.style.setProperty("--w", x.p); $("b", el).textContent = x.p >= 1 ? "Finishing…" : Math.floor(x.p * 100) + " %"; };
    const sendAll = async (files, what, zoneOf) => {
      const local = files.filter((f) => !f.pkRef); if (!local.length) return new Map();
      sending++; paintBar();
      const mine = local.map((f) => ({ f, id: ++outN, zone: typeof zoneOf === "function" ? zoneOf(f) : zoneOf, p: 0, url: URL.createObjectURL(f) })); out.push(...mine);
      mine.forEach((x) => $(ADD[x.zone], pv)?.insertAdjacentHTML("beforebegin", upTile(x)));
      try { const urls = await Floriqa.uploadMany(`Uploading ${local.length} ${what}${local.length > 1 ? "s" : ""}`, local, (f, p) => { const x = mine[local.indexOf(f)]; return o.upload(f, (n) => { p(n); upPaint(x, n); }); }); return new Map(local.map((f, i) => [f, urls[i]])); }
      finally { sending--; out = out.filter((x) => !mine.includes(x)); mine.forEach((x) => { URL.revokeObjectURL(x.url); $(`[data-up="${x.id}"]`, pv)?.remove(); }); paintBar(); }
    };
    const links = () => [
      ...LINK_TYPES.filter(([k]) => draft[k]).map(([k, l]) => ({ key: k, label: l, url: draft[k] })),
      ...(draft.extra_links || []).map((x, i) => ({ extra: i, label: x.label, url: x.url })),
    ];
    // fichiers affichés depuis le press kit : lien signé pour l'aperçu (le lien public ne marche qu'une fois la demande envoyée)
    const signed = {}, want = new Set();
    const disp = (u) => { const pth = Floriqa.pkPathOf(u); if (!pth || !o.pressKit?.sign) return media(u); if (signed[pth]) return signed[pth]; want.add(pth); return ""; };
    const fetchSigned = async () => {
      const ps = [...want].filter((x) => !(x in signed)); want.clear(); if (!ps.length) return;
      ps.forEach((x) => (signed[x] = null));
      const urls = await o.pressKit.sign(ps).catch(() => []); let got = false;
      ps.forEach((x, i) => { if (urls[i]) { signed[x] = urls[i]; got = true; } });
      if (got) render();
    };
    // l'écoute : un seul morceau à la fois, sur la carte ou dans la liste
    const au = new Audio(); let playing = null, film = null, about = null;
    const cardAt = () => Math.max(0, draft.tracks.findIndex((t) => t.card));
    const paintPlay = () => { const y = !au.paused, t = draft.tracks[cardAt()];
      $$(".pe-tr", pv).forEach((x) => { const now = draft[x.parentElement.dataset.sort]?.[+x.dataset.card]?.audio_url === playing; x.classList.toggle("now", now); x.classList.toggle("playing", now && y); });
      $(".pe-play", pv)?.classList.toggle("playing", y && t?.audio_url === playing); };
    au.onplay = au.onpause = paintPlay; au.onended = () => { playing = null; pv.style.setProperty("--p", 0); paintPlay(); };
    au.ontimeupdate = () => { if (!pv.isConnected) return au.pause(); pv.style.setProperty("--p", au.currentTime / au.duration || 0); };
    const listen = (t) => { if (!t) return; if (playing === t.audio_url) return au.paused ? au.play().catch(() => {}) : au.pause();
      const u = disp(t.audio_url); if (!u) return toast("Still loading, try again in a second."); playing = t.audio_url; pv.style.setProperty("--p", 0); au.src = u; au.play().catch(() => toast("This track could not be played.", "err")); };
    // carte du haut et cases à cocher, quand le morceau choisi change
    const paintCard = () => { const k = cardAt(), t = draft.tracks[k]; const b = $(".pe-tt b", pv); if (b && t) b.textContent = t.title;
      $$("[data-sort=tracks] .pe-tr", pv).forEach((x) => { $("[data-tcard]", x).checked = +x.dataset.card === k; }); paintPlay(); };
    const at = (u, t) => u && !u.includes("#") ? `${u}#t=${t}` : u; // montre une image de la vidéo au lieu d'un cadre noir
    const videoCard = (v, n) => `<div class="pe-v ${film === v.video_url ? "on" : ""}" data-card="${v.i}">${GRIP}<video ${v.vertical ? "controls" : "muted"} ${v.cover ? `preload="none" poster="${esc(v.cover)}" src="${esc(disp(v.video_url))}"` : `preload="metadata" src="${esc(at(disp(v.video_url), .5))}"`} playsinline></video><span class="pe-n">${n + 1}</span>
        ${o.covers ? `<button type="button" class="pe-cov" data-vcov="${v.i}">Cover</button>` : ""}
        <button type="button" class="pg-x" data-vdel="${v.i}" title="Remove this video">Remove</button></div>`;
    // le film choisi en grand, ses voisins de chaque côté, comme sur la page
    const paintStage = () => { const st = $(".pe-stage", pv), F = draft.videos.filter((v) => !v.vertical); if (!st || !F.length) return; let k = F.findIndex((v) => v.video_url === film); if (k < 0) k = 0; film = F[k].video_url;
      const u = (d) => { const f = F[(k + d + F.length) % F.length], x = disp(f.video_url); return esc(f.cover ? x : at(x, d ? .5 : .1)); }, po = (d) => { const c = F[(k + d + F.length) % F.length].cover; return c ? `poster="${esc(c)}" preload="none"` : `preload="metadata"`; };
      st.innerHTML = `${F.length > 1 ? `<video class="side l" muted ${po(-1)} src="${u(-1)}"></video><video class="side r" muted ${po(1)} src="${u(1)}"></video>` : ""}<video class="main" controls playsinline ${po(0)} src="${u(0)}"></video>`;
      $$(".pe-films [data-card]", pv).forEach((c) => c.classList.toggle("on", draft.videos[+c.dataset.card].video_url === film));
      peek($(".main", st), $(".main", st)); };
    const paintWho = () => { const w = $(".pe-who", pv); if (!w || !about) return; const L = about.labels || [];
      w.innerHTML = `${about.supported_by ? `<b>Supported or collaborated with</b><p class="n">${esc(about.supported_by)}</p>` : ""}${L.length ? `<b>Released on</b><div class="pe-logos">${L.map((l) => l.logo_url ? `<i role="img" aria-label="${esc(l.name)}" data-src="${esc(new URL(media(l.logo_url), location.href).href)}"></i>` : `<span>${esc(l.name)}</span>`).join("")}</div>` : ""}${o.aboutNote ? `<p class="pe-note">${o.aboutNote}</p>` : ""}`;
      $$("i[data-src]", w).forEach((x) => { const im = new Image(); im.onload = () => x.style.setProperty("--r", Math.min(2.8, im.naturalWidth / im.naturalHeight)); im.src = x.dataset.src; x.style.setProperty("--src", `url("${x.dataset.src}")`); });
      if (L.length) $(".pe-lb", pv).textContent = L.map((l) => l.name).join(", "); };
    // souris sur une vidéo qui a une cover : le début de la vidéo ; souris partie et vidéo arrêtée : la cover revient
    // une seule vidéo joue à la fois : la précédente s'arrête et reprend sa cover
    const peek = (v, zone) => {
      if (!v) return; const cover = () => { v.preload = "none"; v.load(); };
      v.addEventListener("play", () => $$(".pe-v video, .pe-stage video", pv).forEach((x) => x !== v && x.rest?.()));
      v.rest = () => { if (v.paused && !v.currentTime) return; v.pause(); if (v.poster) cover(); };
      if (!v.poster) return; let on = false, mouse = false; const start = () => { if (on && v.paused && !v.currentTime) v.currentTime = .01; };
      const back = () => { if (on || !mouse || !v.paused || document.fullscreenElement === v || !v.isConnected) return; if (v.currentTime || v.readyState) cover(); };
      zone.addEventListener("pointerenter", (e) => { if (e.pointerType !== "mouse") return; on = mouse = true; if (!v.paused) return; if (v.readyState) start(); else { v.preload = "auto"; v.load(); } });
      zone.addEventListener("pointerleave", (e) => { if (e.pointerType !== "mouse") return; on = false; back(); });
      v.addEventListener("loadeddata", start); v.addEventListener("pause", () => setTimeout(back, 150));
    };
    let dressed = null;
    const paintColour = () => { const own = Floriqa.look(draft.name); if (own) { for (const [k, v] of [["--c", own.bg], ["--ink", own.ink], ["--soft", `color-mix(in srgb, ${own.ink} 38%, transparent)`], ["--lit", own.ink], ["--night", own.bg]]) pv.style.setProperty(k, v); return; }
      const u = draft.photo_url && disp(draft.photo_url); if (u && u !== dressed) { dressed = u; dress(pv, u).then((x) => x === null && dress(pv, media(draft.photo_url))); } };

    // état de la barre du haut : ce qui a changé, et le bouton d'envoi
    const paintBar = () => {
      const ch = changes(), same = JSON.stringify(draft) === JSON.stringify(start);
      bar.state.innerHTML = ch.length
        ? `${ch.length} change${ch.length > 1 ? "s" : ""} not live yet: ${ch.map((k) => LABELS[k]).join(", ")}${o.pendingIncluded ? " · includes the waiting request" : ""}`
        : (o.idleText || "No change yet. Edit anything below — this preview shows the result.");
      const waiting = o.pendingIncluded && same;
      bar.send.disabled = !ch.length || waiting || sending > 0;
      bar.send.textContent = sending ? "Uploading…" : waiting ? (o.waitingLabel || "Waiting for approval") : (o.sendLabel || "Send for approval");
    };
    const render = () => {
      const d = draft, vids = d.videos.map((v, i) => ({ ...v, i }));
      paintBar();
      const F = vids.filter((v) => !v.vertical), R = vids.filter((v) => v.vertical), ck = cardAt(), sup = (n) => n ? `<sup>${n}</sup>` : "";
      const t = (d.bio || "").trim(), m = t.match(/^[\s\S]*?[.!?](?=\s|$)/), lead = m ? m[0].trim() : t, rest = m ? t.slice(m[0].length).trim() : "";
      const idx = [["films", "Films", F.length], ["reels", "Reels", R.length], ["music", "Music", d.tracks.length], ["sets", "Sets", d.sets.length], ["photos", "Photos", d.gallery.length]];
      const off = `<p class="pe-note">Not shown on the site while it is empty.</p>`;
      const typed = editingText && $("[data-ed=bio]", pv) ? [$("[data-ed=tag]", pv).value, $("[data-ed=bio]", pv).value] : null;
      pv.className = "pg-preview pe pg-edit"; pv.style.minHeight = pv.offsetHeight + "px"; // la page ne saute pas pendant qu'on la redessine
      pv.innerHTML = `
        <div class="pe-top"><div class="pe-card">
          <div class="pe-shot">${d.photo_url ? `<img src="${esc(disp(d.photo_url))}" alt="">` : `<div class="none">No photo yet</div>`}${upTiles("cover")}<button type="button" class="pe-ed" data-pen>✎ Change photo</button></div>
          <div class="pe-info"><h1>${esc(d.name)}</h1><p class="pe-lb">${esc(d.tagline || "")}</p>
            <div class="pe-idx">${idx.map(([k, l, n]) => `<button type="button" data-to="${k}">${l}${sup(n)}</button>`).join("")}</div>
            <div class="pe-play"><button type="button" class="pe-disc" data-cplay aria-label="Play or pause">${PL}</button><div class="pe-tt"><b>${esc(d.tracks[ck]?.title || (d.soundcloud ? "Plays from SoundCloud" : "No track yet"))}</b><i></i><button type="button" data-to="music">${d.tracks.length ? "Choose this track in Music" : "Add a track in Music"}</button></div></div>
            <div class="pe-acts"><span class="pe-b">Book a date</span><span class="pe-b line">Share</span></div></div>
        </div></div>
        <div class="pe-kit">
          <nav class="pe-tabs"><button type="button" data-to="about">About</button>${idx.map(([k, l, n]) => `<button type="button" data-to="${k}">${l}${sup(n)}</button>`).join("")}</nav>
          <section data-sec="about">${editingText
            ? `<label><b>Tagline</b> <span class="pe-note">shown on the card when the artist has no label</span><input type="text" data-ed="tag" class="pe-in" placeholder="e.g. labels, collectives" value="${esc(d.tagline || "")}"></label>
               <label><b>Biography</b> <span class="pe-note">the first sentence is shown in large letters</span><textarea data-ed="bio" class="pe-in" placeholder="Biography">${esc(d.bio || "")}</textarea></label>
               <div class="pe-row"><button type="button" class="pe-b" data-edok>Done</button><button type="button" class="pe-b line" data-edno>Cancel</button>${o.nameNote ? `<span class="pe-note">${o.nameNote}</span>` : ""}</div>`
            : `<p class="pe-lead">${lead ? esc(lead) : "No biography yet."}</p>
               <div class="pe-about"><div>${rest ? rest.split(/\n\s*\n/).map((p) => `<p>${esc(p)}</p>`).join("") : ""}<div style="margin-top:1.2rem"><button type="button" class="pe-ed" data-edtext>✎ Edit tagline and bio</button></div></div><div class="pe-who"></div></div>`}</section>
          <section class="night" data-sec="films"><div class="pe-head"><h2>Films</h2><span class="pe-note">16:9 · the first one opens the page · drag to reorder</span></div>
            ${F.length ? `<div class="pe-stage"></div>` : off}
            <div class="pe-films" data-sort="videos">${F.map(videoCard).join("")}${upTiles("films")}<button type="button" class="pe-add" data-addvideo="h"><b>+</b>Add a film</button></div></section>
          <section class="night" data-sec="reels"><div class="pe-head"><h2>Reels</h2><span class="pe-note">9:16 · drag to reorder</span></div>${R.length ? "" : off}
            <div class="pe-reels" data-sort="videos">${R.map(videoCard).join("")}${upTiles("reels")}<button type="button" class="pe-add" data-addvideo="v"><b>+</b>Add a reel</button></div></section>
          <section data-sec="music"><div class="pe-head"><h2>Music</h2>${d.tracks.length ? `<span class="pe-note">Tick the track that plays on the card at the top</span>` : ""}</div>
            <div data-sort="tracks">${d.tracks.map((x, i) => `<div class="pe-tr" data-card="${i}">${GRIP}<button type="button" class="go" data-tplay="${i}" aria-label="Play or pause">${PL}</button><span class="t" title="${esc(x.title)}">${esc(x.title)}</span>
              <label class="pe-pick"><input type="checkbox" data-tcard="${i}" ${i === ck ? "checked" : ""}>On the card</label>
              <span class="pe-mini"><button type="button" data-tren="${i}">Rename</button><button type="button" data-tdel="${i}">Remove</button></span></div>`).join("")}</div>
            ${upTiles("tracks")}<button type="button" class="pe-add pe-wide" data-addtrack><b>+</b>Add a track</button></section>
          <section data-sec="sets"><div class="pe-head"><h2>Sets</h2><span class="pe-note">Recorded DJ sets and live acts · drag to reorder</span></div>${d.sets.length ? "" : off}
            <div data-sort="sets">${d.sets.map((x, i) => `<div class="pe-tr" data-card="${i}">${GRIP}<button type="button" class="go" data-splay="${i}" aria-label="Play or pause">${PL}</button><span class="t" title="${esc(x.title)}">${esc(x.title)}${x.note ? `<br><span class="pe-note">${esc(x.note)}</span>` : ""}</span><span></span>
              <span class="pe-mini"><button type="button" data-sren="${i}">Rename</button><button type="button" data-snote="${i}">${x.note ? "Edit" : "Add"} event</button><button type="button" data-sdel="${i}">Remove</button></span></div>`).join("")}</div>
            ${upTiles("sets")}<button type="button" class="pe-add pe-wide" data-addset><b>+</b>Add a set</button></section>
          <section data-sec="photos"><div class="pe-head"><h2>Photos</h2><span class="pe-note">${d.gallery.length ? "Drag to reorder · the site adds the flower light over them" : ""}</span></div>${d.gallery.length ? "" : off}
            <div class="pe-wall" data-sort="gallery">${d.gallery.map((u, i) => `<div class="pe-ph" data-card="${i}">${GRIP}<img loading="lazy" src="${esc(disp(u))}" alt=""><button type="button" class="pg-x" data-gdel="${i}">Remove</button></div>`).join("")}${upTiles("photos")}<button type="button" class="pe-add" data-addphoto><b>+</b>Add photos</button></div></section>
          <section class="pe-end"><h2>${esc(d.name)},<br>on your night.</h2><span class="pe-b">Book a date</span></section>
          <section style="padding-top:0"><div class="pe-src">${links().map((l) => `<button type="button" ${l.key ? `data-lk="${l.key}"` : `data-lx="${l.extra}"`} title="Edit or remove">✎ ${esc(l.label)}</button>`).join("")}<button type="button" class="plus" data-addlink>+ Add a link</button></div></section>
        </div>`;
      if (typed && $("[data-ed=bio]", pv)) { $("[data-ed=tag]", pv).value = typed[0]; $("[data-ed=bio]", pv).value = typed[1]; }
      $$(".pe-v video, .pe-ph img", pv).forEach((m) => { const c = m.parentElement, off = () => c.classList.remove("busy"); if (m.tagName === "IMG" ? m.complete && m.naturalWidth : m.readyState > 0 || m.poster) return; c.classList.add("busy"); m.addEventListener(m.tagName === "IMG" ? "load" : "loadedmetadata", off); if (m.getAttribute("src")) m.addEventListener("error", off); });
      $$(".pe-v video", pv).forEach((v) => peek(v, v.parentElement));
      $$(".pe-ph img", pv).forEach((im) => { const f = () => im.naturalWidth && im.parentElement.style.setProperty("--r", (im.naturalWidth / im.naturalHeight).toFixed(3)); im.complete ? f() : im.onload = f; });
      [...d.tracks, ...d.sets].forEach((x) => disp(x.audio_url)); // liens d'écoute préparés d'avance
      paintStage(); paintWho(); paintColour(); paintPlay(); requestAnimationFrame(() => { pv.style.minHeight = ""; });
      wire(); fetchSigned();
    };

    const linkModal = (c0 = {}) => new Promise((res) => {
      const box = document.createElement("div"); box.className = "card modal";
      box.style.cssText = "inset:auto;top:14vh;left:50%;transform:translateX(-50%);width:min(460px,92vw);bottom:auto;overflow:visible";
      const used = LINK_TYPES.filter(([k]) => draft[k] && k !== c0.key).map(([k]) => k);
      box.innerHTML = `<h3 style="margin-bottom:.8rem">${c0.url ? "Edit link" : "Add a link"}</h3>
        <label class="field"><span>Type</span><select data-t ${c0.url ? "disabled" : ""}>
          ${LINK_TYPES.filter(([k]) => !used.includes(k)).map(([k, l]) => `<option value="${k}" ${c0.key === k ? "selected" : ""}>${l}</option>`).join("")}
          <option value="_other" ${c0.extra !== undefined ? "selected" : ""}>Other (Resident Advisor, Bandcamp, Beatport…)</option></select></label>
        <label class="field" data-lf><span>Name shown on the page</span><input type="text" data-l maxlength="30" value="${esc(c0.extra !== undefined ? c0.label : "")}" placeholder="e.g. Resident Advisor"></label>
        <label class="field"><span>Link</span><input type="url" data-u placeholder="https://…" value="${esc(c0.url || "")}"></label>
        <div class="pg-row" style="margin-top:.6rem"><button class="btn primary" data-ok>${c0.url ? "Save" : "Add"}</button>
          ${c0.url ? `<button class="btn danger" data-rm>Remove link</button>` : ""}<button class="btn" data-no>Cancel</button></div>`;
      document.body.appendChild(box);
      const sync = () => $("[data-lf]", box).style.display = $("[data-t]", box).value === "_other" ? "" : "none"; sync();
      $("[data-t]", box).onchange = sync;
      const close = (v) => { box.remove(); res(v); };
      $("[data-no]", box).onclick = () => close(null);
      if ($("[data-rm]", box)) $("[data-rm]", box).onclick = () => close({ remove: true });
      $("[data-ok]", box).onclick = () => {
        const url = $("[data-u]", box).value.trim(), type = $("[data-t]", box).value, label = $("[data-l]", box).value.trim();
        if (!/^https?:\/\/\S+\.\S+/i.test(url)) return toast("Paste a full link starting with https://", "err");
        if (type === "_other" && !label) return toast("Give this link a name.", "err");
        close({ type, url, label });
      };
    });

    const on = (sel, fn) => $$(sel, pv).forEach((b) => b.onclick = () => fn(b));
    // bouton « Add » : depuis l'ordinateur, ou depuis le press kit de l'artiste
    const getFiles = async (btn, kind, accept, multiple, refs = false, start = null) => {
      const src = o.pressKit ? await sourceMenu(btn) : "pc";
      if (!src) return [];
      if (src === "pc") return pick(accept, multiple);
      const fl = (await pickPressKit(o.pressKit, kind, multiple, refs, !refs ? [] : kind === "video" ? draft.videos.map((v) => v.video_url) : kind === "audio" ? [...draft.tracks, ...draft.sets].map((t) => t.audio_url) : draft.gallery, start)) || [];
      return kind === "image" && !refs ? Promise.all(fl.map((f) => shrink(f))) : fl;
    };
    // un fichier du press kit n'est pas recopié : la page affiche le même fichier
    const refUrl = (x, kind) => Floriqa.pkPublic(kind === "audio" ? x.storage_path : (x.preview_path || x.storage_path));
    const refVertical = async (x) => { const [u] = await o.pressKit.sign([x.storage_path]).catch(() => []); if (!u) return null;
      return new Promise((r) => { const v = document.createElement("video"); v.preload = "metadata"; v.onloadedmetadata = () => r(v.videoHeight > v.videoWidth); v.onerror = () => r(null); v.src = u; }); };
    const wire = () => {
      // nouvel ordre : les cartes sont déjà à leur place, on range la liste et on renumérote sans tout recharger
      $$("[data-sort]", pv).forEach((box) => sortCards(box, (order) => {
        const key = box.dataset.sort, slots = [...order].sort((a, b) => a - b), old = [...draft[key]];
        order.forEach((from, k) => { draft[key][slots[k]] = old[from]; });
        $$(":scope > [data-card]", box).forEach((c, k) => { c.dataset.card = slots[k]; for (const n of ["gdel", "vdel", "vcov", "tdel", "tren", "tplay", "tcard", "splay", "sren", "snote", "sdel"]) { const b = $(`[data-${n}]`, c); if (b) b.dataset[n] = slots[k]; } });
        paintBar(); if (key === "tracks") paintCard(); if (key === "videos") { $$("[data-sort=videos]", pv).forEach((b) => $$(":scope > [data-card] .pe-n", b).forEach((x, k) => { x.textContent = k + 1; })); paintStage(); }
      }));
      on("[data-to]", (b) => $(`[data-sec=${b.dataset.to}]`, pv).scrollIntoView({ behavior: "smooth", block: "start" }));
      on("[data-cplay]", () => listen(draft.tracks[cardAt()])); on("[data-tplay]", (b) => listen(draft.tracks[+b.dataset.tplay])); on("[data-splay]", (b) => listen(draft.sets[+b.dataset.splay]));
      // un seul morceau sur la carte : en cocher un décoche l'autre
      on("[data-tcard]", (b) => { const k = +b.dataset.tcard; draft.tracks = draft.tracks.map((t, i) => ({ ...(i === k ? { card: true } : {}), title: t.title, audio_url: t.audio_url })); paintCard(); paintBar(); });
      on(".pe-films [data-card]", (c) => { film = draft.videos[+c.dataset.card].video_url; paintStage(); });
      on("[data-pen]", async (b) => {
        let [f] = await getFiles(b, "image", "image/*", false); if (!f) return;
        f = await Floriqa.cropImage(f, { aspect: 1, maxSize: 2400, title: "Crop — page photo (same shape as on the artist card)" }); if (!f) return;
        const u = (await sendAll([f], "photo", "cover")).get(f); if (u) { draft.photo_url = u; render(); }
      });
      on("[data-addlink]", async () => {
        const r = await linkModal(); if (!r) return;
        if (r.type === "_other") (draft.extra_links ||= []).push({ label: r.label, url: r.url }); else draft[r.type] = r.url;
        render();
      });
      on("[data-lk]", async (b) => { const k = b.dataset.lk, r = await linkModal({ key: k, url: draft[k] }); if (!r) return; draft[k] = r.remove ? null : r.url; render(); });
      on("[data-lx]", async (b) => {
        const i = +b.dataset.lx, x = draft.extra_links[i], r = await linkModal({ extra: i, label: x.label, url: x.url }); if (!r) return;
        if (r.remove) draft.extra_links.splice(i, 1); else draft.extra_links[i] = { label: r.label || x.label, url: r.url };
        render();
      });
      on("[data-edtext]", () => { editingText = true; render(); $("[data-ed=bio]", pv).focus(); });
      on("[data-edok]", () => { draft.tagline = $("[data-ed=tag]", pv).value.trim() || null; draft.bio = $("[data-ed=bio]", pv).value.trim() || null; editingText = false; render(); });
      on("[data-edno]", () => { editingText = false; render(); });
      on("[data-tdel]", (b) => { if (confirm(`Remove "${draft.tracks[+b.dataset.tdel].title}" from the page?`)) { draft.tracks.splice(+b.dataset.tdel, 1); render(); } });
      on("[data-tren]", async (b) => { const t = draft.tracks[+b.dataset.tren], n = await Floriqa.promptBox({ title: "Rename the track", label: "Track title", value: t.title, ok: "Rename", required: true }); if (n && n.trim()) { t.title = n.trim().slice(0, 120); render(); } });
      on("[data-vdel]", (b) => { event?.stopPropagation(); if (confirm("Remove this video from the page?")) { draft.videos.splice(+b.dataset.vdel, 1); render(); } });
      on("[data-vcov]", async (b) => {
        event?.stopPropagation(); const v = draft.videos[+b.dataset.vcov], pth = Floriqa.pkPathOf(v.video_url); b.disabled = true;
        const url = pth ? (await o.pressKit.sign([pth]).catch(() => []))[0] : media(v.video_url); b.disabled = false; if (!url) return toast("This video could not be opened. Try again.", "err");
        const got = await pickCover(url, { from: +(v.cover?.match(/#t=([\d.]+)/)?.[1] ?? NaN), has: !!v.cover }); if (!got) return;
        const was = cur.videos?.find((x) => x.video_url === v.video_url)?.cover;
        if (got.reset) { if (was) v.cover = null; else delete v.cover; return render(); }
        sending++; paintBar();
        try { const u = await o.upload(got.file); if (u) v.cover = `${u}#t=${got.t.toFixed(2)}`; } catch (e) { toast("Error: " + (e?.message || "not saved"), "err"); } finally { sending--; }
        render();
      });
      on("[data-gdel]", (b) => { draft.gallery.splice(+b.dataset.gdel, 1); render(); });
      on("[data-addtrack]", async (b) => {
        const files = await getFiles(b, "audio", "audio/*", true, true); if (!files.length) return;
        const up = await sendAll(files, "track", "tracks");
        for (const f of files) { if (f.pkRef) { draft.tracks.push({ title: fileTitle(f.pkRef.name), audio_url: refUrl(f.pkRef, "audio") }); continue; } const u = up.get(f); if (u) draft.tracks.push({ title: fileTitle(f.name), audio_url: u }); }
        render();
      });
      // sets enregistrés : titre, et une ligne libre (événement, ville, année)
      on("[data-addset]", async (b) => {
        const files = await getFiles(b, "audio", "audio/*", true, true, /\bsets?\b/i); if (!files.length) return;
        const up = await sendAll(files, "set", "sets");
        for (const f of files) { const u = f.pkRef ? refUrl(f.pkRef, "audio") : up.get(f); if (u) draft.sets.push({ title: fileTitle(f.pkRef ? f.pkRef.name : f.name), audio_url: u, note: "" }); }
        render();
      });
      on("[data-sren]", async (b) => { const t = draft.sets[+b.dataset.sren], n = await Floriqa.promptBox({ title: "Rename the set", label: "Set title", value: t.title, ok: "Rename", required: true }); if (n && n.trim()) { t.title = n.trim().slice(0, 120); render(); } });
      on("[data-snote]", async (b) => { const t = draft.sets[+b.dataset.snote], n = await Floriqa.promptBox({ title: "Where was it recorded?", label: "Event, city, year (empty = nothing shown)", value: t.note || "", placeholder: "e.g. Name of the event, Tunis, 2026", ok: "Save" }); if (n != null) { t.note = n.trim().slice(0, 120); render(); } });
      on("[data-sdel]", (b) => { if (confirm(`Remove "${draft.sets[+b.dataset.sdel].title}" from the page?`)) { draft.sets.splice(+b.dataset.sdel, 1); render(); } });
      on("[data-addvideo]", async (b) => {
        const want = b.dataset.addvideo === "v"; let moved = 0;
        const files = await getFiles(b, "video", "video/*", true, true); if (!files.length) return;
        // format lu avant l'envoi : le chargement s'affiche déjà dans la bonne bande
        const prep = files.map((f) => { $(ADD[want ? "reels" : "films"], pv)?.insertAdjacentHTML("beforebegin", `<div class="pe-up"><div><span class="pe-spin"></span><small>${esc(f.pkRef ? f.pkRef.name : f.name)}</small></div></div>`); return $(ADD[want ? "reels" : "films"], pv)?.previousElementSibling; });
        const verts = new Map(await Promise.all(files.map(async (f) => [f, (f.pkRef ? await refVertical(f.pkRef) : await isVerticalVideo(f)) ?? want]))); prep.forEach((x) => x?.remove());
        const up = await sendAll(files, "video", (f) => verts.get(f) ? "reels" : "films");
        for (const f of files) {
          // la vidéo va dans la bande qui correspond à son format, même si l'autre bouton a été cliqué
          const vert = verts.get(f), u = f.pkRef ? refUrl(f.pkRef, "video") : up.get(f); if (!u) continue;
          draft.videos.push({ title: fileTitle(f.pkRef ? f.pkRef.name : f.name), video_url: u, vertical: vert }); if (vert !== want) moved++;
        }
        if (moved) toast(want ? `${moved > 1 ? moved + " videos are" : "This video is"} horizontal: added to Films.` : `${moved > 1 ? moved + " videos are" : "This video is"} vertical: added to Reels.`);
        render();
      });
      on("[data-addphoto]", async (b) => {
        const files = await getFiles(b, "image", "image/*", true, true); if (!files.length) return;
        const up = await sendAll(files, "photo", "photos");
        for (const f of files) { if (f.pkRef) { draft.gallery.push(refUrl(f.pkRef, "image")); continue; } const u = up.get(f); if (u) draft.gallery.push(u); }
        render();
      });
    };
    bar.send.onclick = async () => {
      if (editingText) $("[data-edok]", pv).click();
      const changed = {}; changes().forEach((k) => changed[k] = draft[k]);
      if (!Object.keys(changed).length) return toast("Nothing has changed.", "err");
      bar.send.disabled = true;
      const ok = await o.onSend(changed, clone(draft));
      if (!ok) bar.send.disabled = false;
    };
    render();
    // soutiens et labels : affichés comme sur la page, réglés ailleurs
    Promise.resolve(o.about?.()).then((x) => { about = x || null; paintWho(); }).catch(() => {});
    return { get draft() { return draft; }, changes };
  }
  Object.assign(Floriqa, { pageEditor, pageOf, sortCards, GRIP, PAGE_LABELS: LABELS });
})();
