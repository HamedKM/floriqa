// Floriqa — éléments communs à toutes les pages (menu, vidéo, connexion base)
(function () {
  const cfg = window.FLORIQA_CONFIG;
  const BASE = window.FLQ_BASE || "";
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);

  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const media = (u) => (!u ? "" : /^https?:\/\//.test(u) ? u : BASE + u);

  const NAV = [
    ["Garden", "index.html"],
    ["Artists", "artists.html"],
    ["Affair", "affair.html"],
  ];

  function buildChrome(opts = {}) {
    const here = opts.active || "";
    if (opts.video !== false) {
      const wrap = document.createElement("div");
      wrap.className = "video-bg" + (opts.negative ? " negative" : "") + (opts.light ? " light" : "");
      const mobile = window.matchMedia("(max-width: 767px)").matches;
      const src = BASE + (mobile ? "videos/garden-mobile-light.mp4" : "videos/garden-desktop-light.mp4");
      wrap.innerHTML = `<video autoplay loop muted playsinline poster="${BASE}videos/garden-poster.jpg"><source src="${src}" type="video/mp4"></video><div class="video-shade"></div>`;
      document.body.prepend(wrap);
    }
    const links = NAV.map(([t, h]) => `<a href="${BASE}${h}" class="${t === here ? "active" : ""}">${t}</a>`).join("");
    const nav = document.createElement("header");
    nav.className = "navbar";
    nav.innerHTML = `
      <a class="logo-phrase" href="${BASE}index.html" aria-label="Floriqa — accueil"></a>
      <nav class="nav-links">${links}</nav>
      <button class="burger" aria-label="Menu"><span></span><span></span><span></span></button>`;
    document.body.prepend(nav);
    const menu = document.createElement("div");
    menu.className = "mobile-menu";
    menu.innerHTML = links;
    const overlay = document.createElement("div");
    overlay.className = "overlay";
    document.body.append(overlay, menu);

    const logo = nav.querySelector(".logo-phrase");
    (cfg.logoLines || ["FLORIQA"]).forEach((line) => {
      const l = document.createElement("div");
      [...line].forEach((ch) => {
        const s = document.createElement("span");
        s.textContent = ch;
        s.style.animationDelay = `${Math.random() * 2}s`;
        l.appendChild(s);
      });
      logo.appendChild(l);
    });

    const burger = nav.querySelector(".burger");
    const close = () => { menu.classList.remove("show"); overlay.classList.remove("show"); burger.classList.remove("hidden"); };
    burger.addEventListener("click", () => { burger.classList.add("hidden"); menu.classList.add("show"); overlay.classList.add("show"); });
    overlay.addEventListener("click", close);
    menu.addEventListener("click", close);
  }

  function toast(msg, type = "ok") {
    const t = document.createElement("div");
    t.className = `toast ${type}`;
    t.textContent = msg;
    document.body.appendChild(t);
    requestAnimationFrame(() => t.classList.add("show"));
    setTimeout(() => { t.classList.remove("show"); setTimeout(() => t.remove(), 400); }, 3500);
  }

  const fmtSize = (b) => (b == null ? "" : b > 1048576 ? (b / 1048576).toFixed(1) + " Mo" : Math.max(1, Math.round(b / 1024)) + " Ko");
  const fmtDate = (d) => new Date(d).toLocaleString("fr-FR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

  // envoi des e-mails des conversations (service "floriqa-mail")
  async function mail(payload) {
    try {
      const { data, error } = await sb.functions.invoke("floriqa-mail", { body: payload });
      if (error) {
        // message d'erreur précis renvoyé par la fonction (ex. limite d'envoi atteinte)
        let msg = error.message;
        try { const j = await error.context?.json(); if (j?.error) msg = j.error; } catch {}
        return { ok: false, error: msg };
      }
      return data;
    } catch (e) { return { ok: false, error: String(e) }; }
  }

  // aperçu d'une page artiste (même mise en page que artist.html), pour comparer deux versions
  // d = { name, tagline, bio, photo_url, card_url, instagram…, extra_links, gallery[], tracks[{title,audio_url}], videos[{title,video_url,vertical}] }
  function pagePreview(d, changed = new Set()) {
    const c = (k) => (Array.isArray(k) ? k : [k]).some((x) => changed.has(x)) ? " pv-changed" : "";
    const links = [["Instagram", d.instagram], ["Spotify", d.spotify], ["SoundCloud", d.soundcloud], ["YouTube", d.youtube], ["Website", d.website], ...(d.extra_links || []).map((x) => [x.label, x.url])].filter((l) => l[1]);
    const vids = d.videos || [], tracks = d.tracks || [], gallery = d.gallery || [];
    const video = (v, cls) => `<div class="${cls}"><video controls preload="metadata" playsinline src="${esc(media(v.video_url))}"></video></div>`;
    const photo = d.photo_url || d.card_url;
    return `<div class="artist-layout">
      <aside class="artist-side">
        <div class="${c(["photo_url", "card_url"])}">${photo ? `<div class="artist-photo"><img src="${esc(media(photo))}" alt=""></div>` : `<div class="artist-photo" style="display:grid;place-items:center;background:rgba(0,0,0,.3)">No photo</div>`}</div>
        <div class="btn-glass">Book ${esc(d.name || "")} now</div>
        <div class="${c(["instagram", "spotify", "soundcloud", "youtube", "website", "extra_links"])}" style="display:flex;gap:.5rem;flex-wrap:wrap;margin:-.2rem 0 1rem;min-height:1px">${links.map(([l]) => `<span style="padding:.35rem .8rem;border-radius:999px;background:rgba(255,255,255,.15);font-size:.85rem;font-weight:600">${esc(l)}</span>`).join("")}</div>
        <div class="${c("videos")}">${vids.filter((v) => v.vertical).map((v) => video(v, "video-v")).join("")}</div>
      </aside>
      <section>
        <div class="artist-head${c("tagline")}"><h1>${esc(d.name || "")}</h1><p class="tag">${esc(d.tagline || "")}</p></div>
        <div class="${c("bio")}">${d.bio ? `<div class="artist-bio glass">${esc(d.bio)}</div>` : ""}</div>
        <div class="${c("videos")}">${vids.filter((v) => !v.vertical).map((v) => video(v, "video-h")).join("")}</div>
        <div class="${c("tracks")}">${tracks.length ? `<div class="tracks glass">${tracks.map((t) => `<div class="t"><strong>${esc(t.title)}</strong><audio controls preload="none" src="${esc(media(t.audio_url))}"></audio></div>`).join("")}</div>` : ""}</div>
        <div class="${c("gallery")}">${gallery.length ? `<div class="glass" style="padding:1rem;margin-top:1rem;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:.6rem">${gallery.map((u) => `<div style="aspect-ratio:1;border-radius:8px;overflow:hidden"><img loading="lazy" src="${esc(media(u))}" style="width:100%;height:100%;object-fit:cover" alt=""></div>`).join("")}</div>` : ""}</div>
      </section>
    </div>`;
  }
  window.Floriqa = { sb, esc, media, BASE, cfg, buildChrome, toast, fmtSize, fmtDate, mail, pagePreview };
})();

// Lien vers le formulaire de booking avec l'artiste pré-rempli
// avec le slug : /book/<slug>/ (l'aperçu du lien montre la photo de l'artiste, puis ouvre le formulaire)
window.Floriqa.bookingUrl = (name, slug) => new URL(slug ? `book/${slug}/` : `affair.html?artist=${encodeURIComponent(name)}`, new URL(window.Floriqa.BASE || "./", location.href)).href;
window.Floriqa.copyText = async (t) => { try { await navigator.clipboard.writeText(t); window.Floriqa.toast("Link copied."); } catch { prompt("Copy this link:", t); } };

// Fenêtre de confirmation (verre noir) — renvoie true / false
window.Floriqa.confirmBox = ({ title, text, ok = "Confirm", cancel = "Cancel" }, preview) => new Promise((resolve) => {
  const esc = window.Floriqa.esc;
  const wrap = document.createElement("div");
  wrap.className = "confirm-overlay";
  wrap.innerHTML = `<div class="card confirm-box" role="dialog" aria-modal="true">
    <h3>${title}</h3><p style="margin:.7rem 0">${text}</p>
    ${preview ? `<div class="confirm-preview">${esc(preview)}</div>` : ""}
    <div class="toolbar" style="justify-content:flex-end;margin-top:1rem"><button class="btn" data-no>${esc(cancel)}</button><button class="btn primary" data-yes>${esc(ok)}</button></div></div>`;
  const done = (v) => { wrap.remove(); document.removeEventListener("keydown", key); resolve(v); };
  const key = (e) => { if (e.key === "Escape") done(false); };
  wrap.querySelector("[data-no]").onclick = () => done(false);
  wrap.querySelector("[data-yes]").onclick = () => done(true);
  wrap.onclick = (e) => { if (e.target === wrap) done(false); };
  document.addEventListener("keydown", key);
  document.body.appendChild(wrap);
  wrap.querySelector("[data-yes]").focus();
});

// ---------- devise d'un booking ----------
// règle : si l'événement a lieu dans le pays de résidence de l'artiste, tout se négocie dans la devise de ce pays ; sinon en euros.
// la commission de l'agence est en euros, sauf pour un événement en Tunisie (en TND).
(() => {
  const EUR = ["AT","BE","CY","DE","EE","ES","FI","FR","GR","HR","IE","IT","LT","LU","LV","MT","NL","PT","SI","SK","MC","SM","VA","AD","ME","XK"];
  const CUR = { TN: "TND", MA: "MAD", DZ: "DZD", LY: "LYD", EG: "EGP", GB: "GBP", US: "USD", CA: "CAD", CH: "CHF", AE: "AED", SA: "SAR", QA: "QAR", KW: "KWD", BH: "BHD", OM: "OMR", JO: "JOD", LB: "LBP",
    TR: "TRY", SE: "SEK", NO: "NOK", DK: "DKK", PL: "PLN", CZ: "CZK", HU: "HUF", RO: "RON", BG: "BGN", RS: "RSD", AL: "ALL", MK: "MKD", BA: "BAM", IS: "ISK", UA: "UAH", GE: "GEL", AM: "AMD",
    IL: "ILS", ZA: "ZAR", NG: "NGN", KE: "KES", SN: "XOF", CI: "XOF", CM: "XAF", JP: "JPY", CN: "CNY", KR: "KRW", IN: "INR", TH: "THB", SG: "SGD", ID: "IDR", AU: "AUD", NZ: "NZD",
    BR: "BRL", MX: "MXN", AR: "ARS", CL: "CLP", CO: "COP", PE: "PEN" };
  EUR.forEach((c) => CUR[c] = "€");
  const up = (c) => String(c || "").toUpperCase();
  window.Floriqa.currencyOf = (code) => CUR[up(code)] || "€";
  window.Floriqa.dealCurrency = (eventCode, residenceCode) => eventCode && up(eventCode) === up(residenceCode || "TN") ? window.Floriqa.currencyOf(eventCode) : "€";
  window.Floriqa.agencyCurrency = (eventCode) => up(eventCode) === "TN" ? "TND" : "€";
})();
