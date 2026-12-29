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
    const vids = d.videos || [], tracks = d.tracks || [], sets = d.sets || [], gallery = d.gallery || [];
    const video = (v, cls) => `<div class="${cls}"><video controls ${v.cover ? `preload="none" poster="${esc(media(v.cover))}"` : `preload="metadata"`} playsinline src="${esc(media(v.video_url))}"></video></div>`;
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
        <div class="${c("tracks")}">${tracks.length ? `<div class="tracks glass">${tracks.map((t) => `<div class="t"><strong>${esc(t.title)}${t.card ? " · on the card" : ""}</strong><audio controls preload="none" src="${esc(media(t.audio_url))}"></audio></div>`).join("")}</div>` : ""}</div>
        <div class="${c("sets")}">${sets.length ? `<div class="tracks glass">${sets.map((t) => `<div class="t"><strong>${esc(t.title)}${t.note ? " · " + esc(t.note) : ""}</strong><audio controls preload="none" src="${esc(media(t.audio_url))}"></audio></div>`).join("")}</div>` : ""}</div>
        <div class="${c("gallery")}">${gallery.length ? `<div class="glass" style="padding:1rem;margin-top:1rem;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:.6rem">${gallery.map((u) => `<div style="aspect-ratio:1;border-radius:8px;overflow:hidden"><img loading="lazy" src="${esc(media(u))}" style="width:100%;height:100%;object-fit:cover" alt=""></div>`).join("")}</div>` : ""}</div>
      </section>
    </div>`;
  }
  // date jj-mm-aaaa : renvoie "" si elle est réelle et passée, sinon la raison (format, invalid, future, old)
  const dateErr = (v, past = true) => { const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(String(v || "").trim()); if (!m) return "format";
    const d = new Date(+m[3], +m[2] - 1, +m[1]); if (d.getFullYear() !== +m[3] || d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[1]) return "invalid";
    if (+m[3] < 1900) return "old"; if (past && d > new Date()) return "future"; return ""; };
  // en tapant : ajoute les tirets et met la case en rouge dès qu'un jour (> 31) ou un mois (> 12) est impossible
  const dateType = (i) => { const d = i.value.replace(/\D/g, "").slice(0, 8); i.value = [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join("-");
    const dd = d.slice(0, 2), mm = d.slice(2, 4);
    const bad = (dd.length === 2 && (+dd < 1 || +dd > 31)) || (mm.length === 2 && (+mm < 1 || +mm > 12)) || (d.length === 8 && !!dateErr(i.value));
    i.classList.toggle("bad", bad); i.title = bad ? "Impossible date" : ""; };
  window.Floriqa = { sb, esc, media, BASE, cfg, buildChrome, toast, fmtSize, fmtDate, mail, pagePreview, dateErr, dateType };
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

// fenêtre du site avec un champ à remplir (à la place de la fenêtre du navigateur) ; null si annulé
window.Floriqa.promptBox = ({ title, text = "", label = "", value = "", placeholder = "", ok = "OK", cancel = "Cancel", required = false }) => new Promise((resolve) => {
  const esc = window.Floriqa.esc;
  const wrap = document.createElement("div");
  wrap.className = "confirm-overlay";
  wrap.innerHTML = `<div class="card confirm-box" role="dialog" aria-modal="true">
    <h3>${title}</h3>${text ? `<p style="margin:.7rem 0">${text}</p>` : ""}
    <label class="field" style="margin:.8rem 0 0">${label ? `<span>${esc(label)}</span>` : ""}<input type="text" value="${esc(value)}" placeholder="${esc(placeholder)}"></label>
    <div class="toolbar" style="justify-content:flex-end;margin-top:1rem"><button class="btn" data-no>${esc(cancel)}</button><button class="btn primary" data-yes>${esc(ok)}</button></div></div>`;
  const inp = wrap.querySelector("input");
  const done = (v) => { wrap.remove(); document.removeEventListener("keydown", key); resolve(v); };
  const yes = () => { if (required && !inp.value.trim()) { inp.focus(); return; } done(inp.value); };
  const key = (e) => { if (e.key === "Escape") done(null); if (e.key === "Enter" && document.activeElement === inp) { e.preventDefault(); yes(); } };
  wrap.querySelector("[data-no]").onclick = () => done(null);
  wrap.querySelector("[data-yes]").onclick = yes;
  wrap.onclick = (e) => { if (e.target === wrap) done(null); };
  document.addEventListener("keydown", key);
  document.body.appendChild(wrap);
  inp.focus(); inp.select();
});

// ---------- devise d'un booking ----------
// règle : tout en TND seulement si tout le monde est en Tunisie (événement en Tunisie ET artiste résidant en Tunisie) ;
// dès qu'un autre pays est impliqué, tout est en euros (cachet, avance, commission de l'agence).
(() => {
  const EUR = ["AT","BE","CY","DE","EE","ES","FI","FR","GR","HR","IE","IT","LT","LU","LV","MT","NL","PT","SI","SK","MC","SM","VA","AD","ME","XK"];
  const CUR = { TN: "TND", MA: "MAD", DZ: "DZD", LY: "LYD", EG: "EGP", GB: "GBP", US: "USD", CA: "CAD", CH: "CHF", AE: "AED", SA: "SAR", QA: "QAR", KW: "KWD", BH: "BHD", OM: "OMR", JO: "JOD", LB: "LBP",
    TR: "TRY", SE: "SEK", NO: "NOK", DK: "DKK", PL: "PLN", CZ: "CZK", HU: "HUF", RO: "RON", BG: "BGN", RS: "RSD", AL: "ALL", MK: "MKD", BA: "BAM", IS: "ISK", UA: "UAH", GE: "GEL", AM: "AMD",
    IL: "ILS", ZA: "ZAR", NG: "NGN", KE: "KES", SN: "XOF", CI: "XOF", CM: "XAF", JP: "JPY", CN: "CNY", KR: "KRW", IN: "INR", TH: "THB", SG: "SGD", ID: "IDR", AU: "AUD", NZ: "NZD",
    BR: "BRL", MX: "MXN", AR: "ARS", CL: "CLP", CO: "COP", PE: "PEN" };
  EUR.forEach((c) => CUR[c] = "€");
  const up = (c) => String(c || "").toUpperCase();
  window.Floriqa.currencyOf = (code) => CUR[up(code)] || "€";
  window.Floriqa.dealCurrency = (eventCode, residenceCode) => up(eventCode) === "TN" && up(residenceCode) === "TN" ? "TND" : "€";
  window.Floriqa.agencyCurrency = (eventCode, residenceCode) => window.Floriqa.dealCurrency(eventCode, residenceCode);
})();

// ---------- conversation d'un booking : à gauche les échanges avec le promoteur, à droite les notes internes ----------
// une note peut porter sur un message du promoteur / de l'agent, ou sur une autre note (réponse en dessous).
window.Floriqa.convo = (msgs, o) => {
  const esc = window.Floriqa.esc, fmt = window.Floriqa.fmtDate;
  const all = msgs || [], byId = Object.fromEntries(all.map((m) => [m.id, m]));
  const isExt = (m) => m.author_kind === "promoter" || m.author_kind === "manager";
  const ext = all.filter(isExt), int = all.filter((m) => !isExt(m));
  const kids = {}; int.forEach((m) => { const p = byId[m.about]; if (p && !isExt(p)) (kids[p.id] ||= []).push(m); });
  const roots = int.filter((m) => !(byId[m.about] && !isExt(byId[m.about])));
  const onMsg = {}; int.forEach((m) => { const p = byId[m.about]; if (p && isExt(p)) onMsg[p.id] = (onMsg[p.id] || 0) + 1; });
  const saved = o.savedPaths || new Set();
  const att = (m) => (m.attachments || []).length ? `<div class="cv-atts">${m.attachments.map((x, i) => `<span class="cv-att-wrap"><a href="#" class="cv-att" data-path="${esc(x.path)}" data-name="${esc(x.name)}">📎 ${esc(x.name)}${x.size ? ` <span class="muted">(${window.Floriqa.fmtSize ? window.Floriqa.fmtSize(x.size) : ""})</span>` : ""}</a>${o.attSave ? (saved.has(x.path) ? `<span class="cv-att-save saved" title="Already in the booking files">✓ In files</span>` : `<button type="button" class="cv-att-save" data-mid="${m.id}" data-i="${i}" title="Save it in this booking's files with a title">＋ Save to files</button>`) : ""}</span>`).join("")}</div>` : "";
  const cut = (t, n = 80) => (t || "").length > n ? t.slice(0, n) + "…" : t || "";
  const note = (m, depth) => `<div class="cv-note cv-pick ${depth ? "cv-reply" : ""}" data-mid="${m.id}" data-t="${esc(m.created_at || "")}" tabindex="0" style="${o.style ? o.style(m) : ""}">
      ${!depth && byId[m.about] ? `<a href="#" class="cv-on" data-go="${m.about}">↳ on “${esc(cut(byId[m.about].body, 60))}”</a>` : ""}
      <div class="meta"><span><b>${esc(m.author_name || "")}</b> · ${o.label(m)}</span><span>${fmt(m.created_at)}</span></div>
      <div class="body">${esc(m.body)}</div>${att(m)}${o.noteExtra ? o.noteExtra(m) : ""}
      ${(kids[m.id] || []).map((k) => note(k, depth + 1)).join("")}
    </div>`;
  return `<div class="cv-split">
    <section class="cv-ext"><h3>${esc((o.titles || [])[0] || "Conversation with the promoter")}</h3>
      ${ext.map((m) => `<div class="comment cv-pick" data-mid="${m.id}" data-t="${esc(m.created_at || "")}" tabindex="0" style="${o.style ? o.style(m) : ""}">
        <div class="meta"><span><b>${esc(m.author_name || "")}</b> · ${o.label(m)}</span><span>${o.meta ? o.meta(m) : fmt(m.created_at)}</span></div>
        <div class="body">${esc(m.body)}</div>${att(m)}${o.extra ? o.extra(m) : ""}
        ${onMsg[m.id] ? `<div class="cv-count">📝 ${onMsg[m.id]} note${onMsg[m.id] > 1 ? "s" : ""}</div>` : ""}</div>`).join("") || `<p class="muted">${esc(o.empty || "No messages with the promoter yet.")}</p>`}
      ${o.leftForm || ""}
    </section>
    <section class="cv-int"><h3>${esc((o.titles || [])[1] || "Internal notes")}</h3>
      <div class="cv-notes">${roots.map((m) => note(m, 0)).join("") || `<p class="muted">No notes yet.</p>`}</div>
      <div class="cv-form">
        <div class="msg-about muted" id="noteAbout" hidden></div>
        <textarea name="note" placeholder="${esc(o.notePlaceholder ?? "Artist, team and Floriqa Agents only…")}"></textarea>
        <button class="btn" type="button" id="noteSend">${esc(o.noteButton || "Send note")}</button>
      </div>
      ${o.rightExtra || ""}
    </section>
  </div>`;
};
// rend les messages / notes cliquables pour écrire une note dessus ; root.dataset.about = message visé
window.Floriqa.convoWire = (root, msgs) => {
  const esc = window.Floriqa.esc, byId = Object.fromEntries((msgs || []).map((m) => [m.id, m]));
  const about = root.querySelector("#noteAbout"), ta = root.querySelector(".cv-form textarea");
  const set = (id) => {
    root.dataset.about = id || "";
    root.querySelectorAll(".cv-pick").forEach((x) => x.classList.toggle("picked", !!id && x.dataset.mid === id));
    const m = id && byId[id];
    about.hidden = !m;
    about.innerHTML = m ? `Note on <b>${esc(m.author_name || "")}</b>: <i>“${esc(m.body.slice(0, 90))}${m.body.length > 90 ? "…" : ""}”</i> <a href="#" data-x>× cancel</a>` : "";
    if (m) { about.querySelector("[data-x]").onclick = (e) => { e.preventDefault(); set(null); }; ta.focus({ preventScroll: true }); if (innerWidth <= 760) ta.scrollIntoView({ behavior: "smooth", block: "center" }); }
  };
  root.querySelectorAll(".cv-pick").forEach((el) => el.onclick = (e) => {
    if (e.target.closest("a,button,textarea,input")) return;
    e.stopPropagation();
    set(root.dataset.about === el.dataset.mid ? null : el.dataset.mid);
  });
  // pièces jointes (contrat envoyé, contrat signé et preuves de paiement reçus par e-mail)
  root.querySelectorAll(".cv-att").forEach((a) => a.onclick = async (e) => {
    e.preventDefault(); e.stopPropagation();
    // ouvert d'abord dans un nouvel onglet (on peut l'enregistrer depuis l'onglet)
    const tab = window.open("about:blank", "_blank");
    const { data, error } = await window.Floriqa.sb.storage.from("floriqa-contracts").createSignedUrl(a.dataset.path, 600);
    if (error || !data?.signedUrl) { tab?.close(); return window.Floriqa.toast("This file can't be opened from here.", "err"); }
    const url = await window.Floriqa.viewUrl(data.signedUrl); if (tab) tab.location.href = url; else window.open(url, "_blank");
  });
  root.querySelectorAll("[data-go]").forEach((a) => a.onclick = (e) => {
    e.preventDefault(); e.stopPropagation();
    const t = root.querySelector(`.cv-ext [data-mid="${a.dataset.go}"]`); if (!t) return;
    t.scrollIntoView({ behavior: "smooth", block: "center" }); t.classList.add("flash"); setTimeout(() => t.classList.remove("flash"), 1400);
  });
  set(null);
  window.Floriqa.convoLayout(root);
};
// ordre chronologique entre les deux colonnes : un élément commence au plus tôt à mi-hauteur de l'élément précédent (l'autre colonne)
window.Floriqa.convoLayout = (root) => {
  const run = () => {
    const L = [...root.querySelectorAll(".cv-ext > .comment[data-t]")], R = [...root.querySelectorAll(".cv-notes > .cv-note[data-t]")];
    const fL = root.querySelector(".cv-ext > .cv-form"), fR = root.querySelector(".cv-int > .cv-form");
    [...L, ...R, fL, fR].forEach((el) => { if (el) el.style.marginTop = ""; });
    const ext = root.querySelector(".cv-ext"), int = root.querySelector(".cv-int");
    if (!ext || !int || innerWidth <= 760 || Math.abs(ext.getBoundingClientRect().top - int.getBoundingClientRect().top) > 4) return; // colonnes empilées (mobile)
    const items = [...L, ...R].sort((a, b) => String(a.dataset.t).localeCompare(String(b.dataset.t)));
    let prev = null;
    items.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (prev && prev.parentElement !== el.parentElement) {
        // au plus tôt à mi-hauteur du précédent, et son milieu au plus tôt au bas du précédent
        const p = prev.getBoundingClientRect(), need = Math.max(p.top + p.height / 2, p.bottom - r.height / 2);
        if (r.top < need) el.style.marginTop = `${(parseFloat(getComputedStyle(el).marginTop) || 0) + (need - r.top)}px`;
      }
      prev = el;
    });
    // les deux zones de texte (message au promoteur / note) toujours au même niveau
    const tL = fL && fL.querySelector("textarea"), tR = fR && fR.querySelector("textarea");
    if (tL && tR) {
      const d = tL.getBoundingClientRect().top - tR.getBoundingClientRect().top, mt = (el) => parseFloat(getComputedStyle(el).marginTop) || 0;
      if (d > 0.5) fR.style.marginTop = `${mt(fR) + d}px`; else if (d < -0.5) fL.style.marginTop = `${mt(fL) - d}px`;
    }
  };
  requestAnimationFrame(run);
  if (!root._cvResize) { root._cvResize = true; let t; addEventListener("resize", () => { clearTimeout(t); t = setTimeout(run, 150); }); }
};

// ---------- liste déroulante avec recherche : remplace l'affichage d'un <select> (le select reste la source de la valeur) ----------
window.Floriqa.searchSelect = (sel) => {
  if (!sel || sel._ss || sel._fq) return; sel._ss = true;
  const esc = window.Floriqa.esc, norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const w = document.createElement("div"); w.className = "ss";
  w.style.cssText = sel.getAttribute("style") || "";
  sel.parentNode.insertBefore(w, sel); w.appendChild(sel);
  sel.classList.add("ss-native"); sel.tabIndex = -1; sel.setAttribute("aria-hidden", "true");
  const btn = document.createElement("button"); btn.type = "button"; btn.className = "ss-btn"; w.appendChild(btn);
  const label = () => { const o = sel.options[sel.selectedIndex]; btn.textContent = o ? o.textContent : ""; btn.title = btn.textContent; };
  const desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  Object.defineProperty(sel, "value", { configurable: true, get() { return desc.get.call(this); }, set(v) { desc.set.call(this, v); label(); } });
  sel.addEventListener("change", label);
  new MutationObserver(label).observe(sel, { childList: true, subtree: true, attributes: true });
  new MutationObserver(() => { w.style.display = sel.style.display; }).observe(sel, { attributes: true, attributeFilter: ["style"] });
  let pop = null;
  const out = (e) => { if (!w.contains(e.target)) close(); };
  const close = () => { if (!pop) return; pop.remove(); pop = null; w.classList.remove("open"); document.removeEventListener("mousedown", out, true); };
  btn.onclick = () => {
    if (pop) return close();
    pop = document.createElement("div"); pop.className = "ss-pop"; w.classList.add("open");
    pop.innerHTML = `<input type="text" class="ss-q" placeholder="Search…" autocomplete="off"><div class="ss-list"></div>`;
    w.appendChild(pop);
    const q = pop.querySelector("input"), list = pop.querySelector(".ss-list");
    // liste courte : pas besoin de la zone de recherche (elle reste là, invisible, pour le clavier)
    if (sel.options.length <= 12) q.classList.add("ss-q-hide");
    let act = 0, shown = [];
    const mark = () => { list.querySelectorAll(".ss-opt").forEach((d, i) => d.classList.toggle("act", i === act)); list.querySelector(".act")?.scrollIntoView({ block: "nearest" }); };
    const draw = () => {
      const t = norm(q.value.trim());
      shown = [...sel.options].filter((o) => !o.disabled && (!t || norm(o.textContent).includes(t)));
      act = t ? 0 : Math.max(0, shown.findIndex((o) => o.value === sel.value));
      list.innerHTML = shown.map((o, i) => `<div class="ss-opt ${o.value === sel.value ? "cur" : ""}" data-i="${i}">${esc(o.textContent)}</div>`).join("") || `<div class="ss-none">No result</div>`;
      mark();
    };
    const pick = (o) => { if (!o) return; const ch = sel.value !== o.value; desc.set.call(sel, o.value); label(); close(); btn.focus(); if (ch) sel.dispatchEvent(new Event("change", { bubbles: true })); };
    list.onmousedown = (e) => { const d = e.target.closest(".ss-opt"); if (d) { e.preventDefault(); pick(shown[+d.dataset.i]); } };
    list.onmousemove = (e) => { const d = e.target.closest(".ss-opt"); if (d && +d.dataset.i !== act) { act = +d.dataset.i; mark(); } };
    q.oninput = draw;
    q.onkeydown = (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); act = Math.max(0, Math.min(shown.length - 1, act + (e.key === "ArrowDown" ? 1 : -1))); mark(); }
      else if (e.key === "Enter") { e.preventDefault(); pick(shown[act]); }
      else if (e.key === "Escape" || e.key === "Tab") { close(); if (e.key === "Escape") btn.focus(); }
    };
    draw(); q.focus();
    document.addEventListener("mousedown", out, true);
  };
  btn.onkeydown = (e) => { if (!pop && (e.key === "ArrowDown" || (e.key.length === 1 && /\S/.test(e.key)))) { e.preventDefault(); btn.click(); if (e.key.length === 1) { const q = w.querySelector(".ss-q"); q.value = e.key; q.dispatchEvent(new Event("input")); } } };
  label();
};
window.Floriqa.searchSelects = (root, selector = ".toolbar select") => (root || document).querySelectorAll(selector).forEach(window.Floriqa.searchSelect);

// ---------- performances d'une demande (un set par entrée de perf_time) ----------
window.Floriqa.parsePerformances = (b) => {
  const split = (v) => String(v || "").split(/;\s*/).filter(Boolean);
  const times = split(b.perf_time), durs = split(b.duration), b2bs = split(b.b2b), types = split(b.perf_type);
  const clean = (x) => (x === "—" || x === "-" ? "" : x);
  if (times.length <= 1) return [{ date: b.dates || "", time: b.perf_time || "", duration: b.duration || "", b2b: clean(b.b2b || ""), type: clean(b.perf_type || "") }];
  const cut = (t) => { const i = t.indexOf(": "); return i > 0 ? [t.slice(0, i), t.slice(i + 2).trim()] : ["", t.trim()]; };
  // même nombre d'entrées que de sets : dans l'ordre ; sinon (anciennes demandes) par jour, chaque entrée servant une seule fois
  const byPos = (list) => list.length === times.length ? list.map((x) => cut(x)[1]) : null;
  const byDay = (list) => { const used = new Set(); return times.map((t) => { const day = cut(t)[0], j = list.findIndex((x, k) => !used.has(k) && cut(x)[0] === day); if (j < 0) return ""; used.add(j); return cut(list[j])[1]; }); };
  const D = byPos(durs) || byDay(durs), B = byPos(b2bs) || byDay(b2bs), P = byPos(types) || byDay(types);
  return times.map((t, i) => { const [day, time] = cut(t); return { date: day, time, duration: D[i] || "", b2b: clean(B[i] || ""), type: clean(P[i] || "") }; });
};
// détails d'une demande : une carte par performance
window.Floriqa.perfsHtml = (b) => {
  const esc = window.Floriqa.esc, list = window.Floriqa.parsePerformances(b).filter((p) => p.date || p.time);
  if (!list.length) return "—";
  const dur = (d) => /^[0-9.,]+$/.test(d || "") ? d + " h" : d;
  return `<div class="pf-list">${list.map((p, i) => `<div class="pf">
    ${list.length > 1 ? `<div class="pf-h">Performance ${i + 1}</div>` : ""}
    <div><b>${esc(p.date || "—")}</b>${p.time ? ` · ${esc(p.time)}` : ""}</div>
    <div class="muted">${p.type ? `${esc(p.type)} · ` : ""}${p.duration ? `${esc(dur(p.duration))} · ` : ""}${p.b2b ? `B2B with ${esc(p.b2b)}` : "No B2B"}</div></div>`).join("")}</div>`;
};

// ---------- dossier d'un booking : documents enregistrés (contrat signé, preuves de paiement, billets, voucher…) ----------
window.Floriqa.DOC_CATS = [["contract", "Contracts"], ["payment", "Payment proofs"], ["commission", "Agency commission (artist)"], ["travel", "Travel tickets"], ["accommodation", "Accommodation"], ["other", "Other documents"]];
// petite fenêtre : titre + catégorie
// où se trouve l'artiste un jour donné (même logique que le calendrier) et son prochain événement ; gardé 1 min en mémoire
window.Floriqa.artistPlaces = async (artistId) => {
  const F = window.Floriqa, sb = F.sb; F._places ||= {};
  const hit = F._places[artistId]; if (hit && Date.now() - hit.t < 60000) return hit.v;
  const [{ data: art }, { data: bks }, { data: trips }] = await Promise.all([
    sb.from("floriqa_artists").select("residence_code, residence_city").eq("id", artistId).single(),
    sb.from("floriqa_bookings").select("id, event, city, country, country_code, event_days, status").eq("artist_id", artistId).is("deleted_at", null),
    sb.from("floriqa_artist_trips").select("*").eq("artist_id", artistId)]);
  const live = (bks || []).filter((b) => !["cancelled", "unsuccessful"].includes(b.status));
  const { data: legs0 } = await sb.from("floriqa_travel_legs").select("*").eq("artist_id", artistId);
  const legs = (legs0 || []).filter((x) => (bks || []).some((b) => b.id === x.booking_id)); // pas les trajets des bookings mis à la corbeille
  const home = art?.residence_code || "TN", code = (n) => (window.FloriqaCountries.find((x) => x.en.toLowerCase() === String(n || "").toLowerCase()) || {}).c || null;
  const moves = (legs || []).filter((x) => x.arr || x.dep).map((x) => ({ to: x.to_country, to_city: x.to_city, to_airport: x.to_place, a: String(x.arr || x.dep).slice(0, 10) })).sort((p, q) => p.a.localeCompare(q.a));
  const v = { home, homeCity: art?.residence_city || "",
    where: (day) => { const tr = (trips || []).find((t) => t.start_date <= day && t.end_date >= day); if (tr) return { c: tr.country, city: tr.city || "", why: "trip" };
      const last = moves.filter((x) => x.a <= day).at(-1); return last ? { c: last.to, city: last.to_city || "", airport: last.to_airport || "", why: "tickets" } : { c: home, city: art?.residence_city || "", why: "home" }; },
    next: (day, except) => live.filter((b) => b.id !== except).flatMap((b) => (b.event_days || []).map((x) => ({ b, d: String(x).slice(0, 10) }))).filter((x) => x.d >= day).sort((p, q) => p.d.localeCompare(q.d))
      .map(({ b, d }) => ({ c: b.country_code || code(b.country), city: b.city || "", event: b.event || "Event", day: d }))[0] || null };
  F._places[artistId] = { t: Date.now(), v }; return v;
};
// billet : liste de mouvements (de A à B, départ et arrivée), aller et/ou retour ; un billet aller-retour couvre toutes ses lignes ;
// anciens billets (trajet + 2 dates) convertis
window.Floriqa.travelSegs = (t) => {
  if (!t) return [];
  if (Array.isArray(t.segs)) return t.segs.filter((x) => x.from && x.to);
  const r = t.route || []; if (r.length < 2) return [];
  return r.slice(1).map((to, i) => ({ dir: t.dir === "back" ? "back" : "out", from: r[i], to, dep: i === 0 ? t.dep || "" : "", arr: i === r.length - 2 ? t.arr || "" : "" }));
};
window.Floriqa.dur = (a, b) => { if (!a || !b) return ""; const m = Math.round((new Date(b) - new Date(a)) / 60000); if (isNaN(m)) return "";
  if (m < 0) return "⚠️ leaves before the previous arrival"; const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mn = m % 60;
  return [d ? `${d} d` : "", h ? `${h} h` : "", mn && !d ? `${String(mn).padStart(2, "0")} min` : ""].filter(Boolean).join(" ") || "0 min"; };
window.Floriqa.docDialog = ({ title = "", category = "other", heading: headingIn, lock = false, legs = null } = {}) => new Promise((resolve) => {
  const esc = window.Floriqa.esc, w = document.createElement("div"), heading = headingIn || "Save to the booking files", F = window.Floriqa;
  // billet enregistré depuis la conversation : à quel trajet il sert de preuve
  const L = (legs || []).filter((x) => !x.own_means);
  w.className = "confirm-overlay";
  w.innerHTML = `<div class="card confirm-box" role="dialog" aria-modal="true"><h3>${esc(heading)}</h3>
    <label class="field" style="margin-top:.8rem"><span>Title (to recognise it at a glance)</span><input type="text" name="t" value="${esc(title)}" maxlength="150" placeholder="e.g. Signed contract, Deposit proof, Flight Tunis → Paris"></label>
    <label class="field" ${lock ? "hidden" : ""}><span>Folder</span><select name="c">${F.DOC_CATS.filter(([k]) => !lock || k === category).map(([k, l]) => `<option value="${k}" ${k === category ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    ${L.length ? `<label class="field dd-leg" hidden><span>Proof for the trajet</span><select name="leg"><option value="">— Not linked to a trajet —</option>${L.map((x) => `<option value="${x.id}" ${!x.doc_id ? "" : ""}>${esc(F.legLabel(x))}${x.doc_id ? " (replace the proof)" : ""}</option>`).join("")}</select></label>` : ""}
    <div class="toolbar" style="justify-content:flex-end;margin-top:1rem"><button class="btn" data-no>Cancel</button><button class="btn primary" data-yes>Save</button></div></div>`;
  document.body.appendChild(w);
  const t = w.querySelector("[name=t]"), c = w.querySelector("[name=c]"), lg = w.querySelector(".dd-leg");
  if (lg) { const show = () => { lg.hidden = c.value !== "travel"; }; c.onchange = show; show(); }
  const done = (v) => { w.remove(); resolve(v); };
  w.querySelector("[data-no]").onclick = () => done(null);
  w.onclick = (e) => { if (e.target === w) done(null); };
  w.querySelector("[data-yes]").onclick = () => {
    if (!t.value.trim()) return t.focus();
    const leg = lg && !lg.hidden ? w.querySelector("[name=leg]").value : "";
    done({ title: t.value.trim(), category: c.value, ...(leg ? { _leg: leg } : {}) });
  };
  t.onkeydown = (e) => { if (e.key === "Enter") w.querySelector("[data-yes]").click(); };
  setTimeout(() => { t.focus(); t.select(); }, 30);
});


// pays (anglais) pour les trajets des billets
window.FloriqaCountries = window.FloriqaCountries || (() => { try { const n = new Intl.DisplayNames(["en"], { type: "region" });
  return "AF AX AL DZ AS AD AO AI AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BA BW BR BN BG BF BI CV KH CM CA KY CF TD CL CN CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FO FJ FI FR GF PF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI XK KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG MK NO OM PK PW PS PA PG PY PE PH PL PT PR QA RE RO RU RW BL KN LC MF PM VC WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA KR SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM TC TV UG UA AE GB US UY UZ VU VA VE VN VG VI YE ZM ZW".split(" ").map((c) => ({ c, en: n.of(c) })).sort((a, b) => a.en.localeCompare(b.en)); } catch { return []; } })();
// ---------- calendrier d'un artiste : où il est chaque jour (pays de résidence par défaut, billets, voyages perso / travail) ----------
window.Floriqa.flag = (c) => /^[A-Z]{2}$/.test(c || "") ? String.fromCodePoint(...[...c].map((x) => 127397 + x.charCodeAt(0))) : "🌍";
window.Floriqa.mountArtistCalendar = async (box, { artists, canEdit = true }) => {
  const { sb, esc, toast } = window.Floriqa, F = window.Floriqa, cn = (x) => F.countryEN(x);
  const C = window.FloriqaCountries || [];
  const st = box._cal || (box._cal = { id: artists[0]?.id, m: (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })() });
  if (!artists.some((a) => a.id === st.id)) st.id = artists[0]?.id;
  const a = artists.find((x) => x.id === st.id);
  if (!a) { box.innerHTML = `<p class="muted">No artist.</p>`; return; }
  st.cache ||= {};
  if (!st.cache[a.id]) {
    box.innerHTML = `<p class="muted">Loading…</p>`;
    try {
      const [{ data: art }, { data: bks }, { data: trips }] = await Promise.all([
        sb.from("floriqa_artists").select("id, name, residence_code, residence_city, photo_url").eq("id", a.id).single(),
        sb.from("floriqa_bookings").select("id, event, venue, city, country, country_code, event_days, perf_time, status").eq("artist_id", a.id).is("deleted_at", null),
        sb.from("floriqa_artist_trips").select("*").eq("artist_id", a.id).order("start_date")]);
      const liveIds = (bks || []).filter((b) => !["cancelled", "unsuccessful"].includes(b.status)).map((b) => b.id);
      const [{ data: docs }, { data: cs }] = await Promise.all([
        sb.from("floriqa_travel_legs").select("*").eq("artist_id", a.id),
        sb.from("floriqa_contracts").select("booking_id, roadmap, data").eq("artist_id", a.id).eq("status", "signed")]);
      const ids = (docs || []).map((x) => x.doc_id).filter(Boolean);
      const { data: pf } = ids.length ? await sb.from("floriqa_booking_docs").select("id, title, path").in("id", ids) : { data: [] };
      (docs || []).forEach((x) => { const p = (pf || []).find((y) => y.id === x.doc_id); x._proof = p || null; });
      const rms = {}, cds = {}; (cs || []).forEach((x) => { rms[x.booking_id] = x.roadmap || {}; cds[x.booking_id] = x.data || {}; });
      if (!Object.keys(rms).length) { const { data: mr } = await sb.rpc("floriqa_my_roadmaps", { p_artist: a.id }); (mr || []).forEach((x) => { rms[x.booking_id] = x.roadmap || {}; cds[x.booking_id] = x.data || {}; }); }
      st.cache[a.id] = { art, bks, trips, docs: (docs || []).filter((x) => (bks || []).some((b) => b.id === x.booking_id)), rms, cds };
    } catch (e) { box.innerHTML = `<p class="muted">Could not load the calendar.</p>`; return; }
  }
  const { art, bks, trips, docs, rms, cds = {} } = st.cache[a.id];
  const home = art?.residence_code || "TN", homeCity = art?.residence_city || "";
  const live = (bks || []).filter((b) => !["cancelled", "unsuccessful"].includes(b.status));
  const tickets = (docs || []).map((x) => ({ ...x, from: x.from_country, to: x.to_country, from_airport: x.from_place, to_airport: x.to_place, dep: x.dep ? String(x.dep).slice(0, 16) : "", arr: x.arr ? String(x.arr).slice(0, 16) : "",
    title: x._proof?.title || "", path: x._proof?.path || "", ok: F.legOk(x) }));
  const RMK = [["arrival", "Arrival"], ["pickup", "Pick-up"], ["hotel", "Hotel"], ["soundcheck", "Soundcheck"], ["set", "Set"], ["loge", "Dressing room"], ["liaison", "Liaison"]];
  const rmOf = (id) => { const r = rms[id] || {}; return { ...(r.promoter || {}), ...(r.manager || {}) }; };
  const nightIn = (x) => { const st = (rms[x.booking_id] || {}).stops || {};
    return Object.entries(st).some(([k, v]) => k.endsWith("-" + x.to) && v.layover === "night") ? [x.to] : []; };
  const dated = tickets.filter((x) => x.arr || x.dep).map((x) => ({ ...x, d0: x.dep || x.arr, d1: x.arr || x.dep })).map((x) => ({ ...x, dep: x.d0, arr: x.d1, rdep: x.dep, rarr: x.arr })).sort((p, q) => p.arr.localeCompare(q.arr));
  const todo = {};
  (bks || []).filter((b) => cds[b.id] && !["cancelled", "unsuccessful"].includes(b.status)).forEach((b) => { try {
    const T = F.travelPlan({ data: cds[b.id], roadmap: rms[b.id] || {}, booking: b, legs: (docs || []).filter((x) => x.booking_id === b.id), homeCity: art?.residence_city || "" });
    const ds = (b.event_days || []).map((x) => String(x).slice(0, 10)).sort();
    const add = (day, label) => { if (day) (todo[day] ||= []).push({ label, event: b.event || "Event" }); };
    const nm = (n) => n.end ? n.label : n.place || (n.site ? n.label : "") || n.city || F.countryEN(n.c);
    const lab = (g) => `${g.step ? g.step + " — " : ""}${nm(g.a)} → ${nm(g.b)}`;
    [[T.out, ds[0]], [T.site, null], [T.back, ds.at(-1)]].forEach(([ch, dflt]) => (ch?.gaps || []).forEach((g) => add(g.day || String(g.prev?.arr || g.next?.dep || "").slice(0, 10) || dflt || ds[0], lab(g))));
    [...T.sOut, ...T.sBack].filter((x) => x.needHotel).forEach((x) => { const d0 = String(x.from.arr || x.from.dep || "").slice(0, 10);
      if (!x.toHotel) add(d0, `Stopover airport → hotel (${F.countryEN(x.x)})`); if (!x.fromHotel) add(String(x.next.dep || "").slice(0, 10) || d0, `Stopover hotel → airport (${F.countryEN(x.x)})`); });
  } catch (e) { /* transport non calculable : rien à signaler */ } });
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const hm = (s) => String(s || "").slice(11, 16);
  // positions connues dans le temps : arrivées des billets, performances confirmées (on est sur place), voyages perso / travail
  const codeOf = (n) => (C.find((x) => x.en.toLowerCase() === String(n || "").toLowerCase()) || {}).c || null;
  const perfList = (b, day) => String(b.perf_time || "").split(";").map((x) => x.trim()).filter((x) => { const d = new Date(x.split(": ")[0]); return !isNaN(d) && ymd(d) === day; }).map((x) => x.split(": ").slice(1).join(": "));
  const t24 = (s) => { const m = /(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(s || ""); if (!m) return ""; let h = +m[1]; if (m[3]) { h %= 12; if (/pm/i.test(m[3])) h += 12; } return `${String(h).padStart(2, "0")}:${m[2]}`; };
  const confirmed = live.filter((b) => !["new", "negotiating"].includes(b.status));
  const facts = [];
  // départ d'un trajet : l'artiste doit déjà y être (sinon ⚠️) ; arrivée : il y est
  dated.forEach((x) => { const term = F.TERM.has(x.mode);
    if (x.rdep && x.from) facts.push({ t: x.rdep, c: x.from, city: x.from_city || "", place: x.from_airport || "", term, why: "trajet", gap: true });
    facts.push({ t: x.arr.length > 10 ? x.arr : x.arr + "T23:59", c: x.to, city: x.to_city || "", place: x.to_airport || "", term, why: "ticket" }); });
  confirmed.forEach((b) => (b.event_days || []).forEach((dd) => { const day = String(dd).slice(0, 10), p = perfList(b, day)[0];
    facts.push({ t: `${day}T${t24(p) || "20:00"}`, c: b.country_code || codeOf(b.country), city: b.city || "", why: "performance", gap: true, end: true, ev: b.event }); }));
  (trips || []).forEach((t) => { facts.push({ t: t.start_date + "T00:00", c: t.country, city: t.city || "", end: true, why: t.kind === "work" ? "work trip" : "personal trip" });
    const e = new Date(t.end_date + "T12:00"); e.setDate(e.getDate() + 1); facts.push({ t: ymd(e) + "T00:00", c: home, city: homeCity, end: true, why: "home" }); });
  facts.sort((p, q) => p.t.localeCompare(q.t));
  // connexion : chaque départ de trajet et chaque performance doivent partir d'où était l'artiste (même pays, même ville, même aéroport / gare)
  { let prev = { c: home, city: homeCity, end: true };
    facts.forEach((f) => { if (f.gap && !F.legConn(prev, f)) { f.nojump = true;
        f.msg = f.term && f.place && !prev.term ? `How does the artist get to ${f.place}?` : prev.term && prev.place ? `How does the artist get from ${prev.place}${f.ev ? ` to ${f.ev}` : ""}?` : "No trajet shows how the artist got here"; }
      prev = f; }); }
  const locAt = (T) => facts.filter((f) => f.c && f.t <= T).at(-1) || { c: home, city: homeCity, why: "home" };
  // pays (et villes) où passe l'artiste dans la journée, dans l'ordre
  const daySeq = (day) => {
    // changement de pays qu'aucun trajet n'explique (ex. performance à l'étranger sans trajet pour y aller)
    const seq = [], push = (x) => { const l = seq.at(-1); if (!l || l.c !== x.c || (x.city && !F.sameCity(l.city, x.city))) seq.push({ ...x, nojump: !!x.nojump });
      else { if (x.city && !l.city) l.city = x.city; if (x.nojump) { l.nojump = true; l.msg ||= x.msg; } } };
    const night = dated.find((x) => x.dep < day + "T00:00" && x.arr > day + "T00:00");
    push(night ? { c: null } : { ...locAt(day + "T00:00"), nojump: false, msg: "" });
    facts.filter((f) => f.c && f.t > day + "T00:00" && f.t <= day + "T23:59").forEach(push);
    return seq;
  };
  const where = (day) => daySeq(day).at(-1);
  const place = (x) => x.c ? `${x.nojump ? `<span class="ac-warn" title="${esc(x.msg || "No trajet shows how the artist got here")}">⚠️</span>` : ""}${F.flag(x.c)} ${esc(x.city || cn(x.c))}` : "✈️";
  // le jour d'avant aussi : si l'artiste n'est pas au bon endroit à minuit, le saut apparaît au jour de la performance
  const jumps = (seq) => seq.filter((x) => x.nojump);
  const m0 = st.m, first = new Date(m0), start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  const today = ymd(new Date());
  const cell = (d) => {
    const day = ymd(d), seq = daySeq(day), inM = d.getMonth() === m0.getMonth(), abroad = seq.some((x) => x.c && x.c !== home) || seq.some((x) => !x.c);
    // bulles : vert = performances, orange = transports internationaux, bleu = transports dans un même pays, violet = voyage perso / travail
    const perf = live.filter((b) => (b.event_days || []).some((x) => String(x).slice(0, 10) === day));
    const nP = (b) => Math.max(1, perfList(b, day).length);
    const tent = perf.filter((b) => ["new", "negotiating"].includes(b.status)).reduce((n, b) => n + nP(b), 0), conf = perf.filter((b) => !["new", "negotiating"].includes(b.status)).reduce((n, b) => n + nP(b), 0);
    const mv = dated.filter((x) => x.dep.slice(0, 10) === day).sort((p, q) => p.dep.localeCompare(q.dep));
    const dots = mv.map((x) => `<span class="ac-t ${x.from !== x.to ? "o" : "b"} ${F.legOk(x) ? "" : "miss"}" title="${esc(`${(F.MODES[x.mode] || [""])[0]} ${x.from_city || cn(x.from)} → ${x.to_city || cn(x.to)}${F.legNeed(x) ? " — " + F.legNeed(x) : ""}`)}">${(F.MODES[x.mode] || ["•"])[0]}</span>`).join("")
      + (todo[day] || []).map((t) => `<span class="ac-t r" title="${esc(`To do: ${t.label} (${t.event})`)}">?</span>`).join("");
    const tr = (trips || []).filter((t) => t.start_date === day).length;
    const bub = (n, cls, tip) => n ? `<span class="ac-b ${cls}" title="${esc(tip)}">${n}</span>` : "";
    const nj = jumps(seq).length;
    const items = [bub(conf, "g", "Performance(s)"), bub(tent, "g tent", "Not confirmed yet"), bub(tr, "v", "Personal / work trip")].join("") + dots;
    return `<div class="ac-d ${inM ? "" : "out"} ${abroad ? "abroad" : ""} ${day === today ? "today" : ""}" data-day="${day}" title="Open the day">
      <div class="ac-h"><span class="ac-n">${d.getDate()}${nj ? `<span class="ac-nj" title="Connection not established: a trajet is missing (other country, other city, or to / from an airport or station)">!</span>` : ""}</span></div><div class="ac-loc">${seq.map(place).join(" → ")}</div><div class="ac-bs">${items}</div></div>`;
  };
  const mName = m0.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const undated = [...new Set(tickets.filter((x) => !x.arr && !x.dep).map((x) => x.doc))];
  box.innerHTML = `<div class="ac">
    <div class="toolbar ac-bar">${art?.photo_url ? `<img class="ac-ph" src="${esc(art.photo_url)}" alt="">` : `<span class="ac-ph ac-ph0">${esc((a.name || "?")[0])}</span>`}${artists.length > 1 ? `<select data-ac-artist>${artists.map((x) => `<option value="${x.id}" ${x.id === a.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>` : `<h3 style="margin:0">${esc(a.name)}</h3>`}
      <span class="muted">Lives in ${F.flag(home)} ${homeCity ? `${esc(homeCity)}, ` : ""}${esc(cn(home))}</span><span class="grow"></span>
      <button class="btn small" data-ac-m="-1">‹</button><b class="ac-month">${esc(mName)}</b><button class="btn small" data-ac-m="1">›</button><button class="btn small" data-ac-m="0">Today</button></div>
    ${undated.length ? `<p class="muted" style="font-size:.85rem">⚠️ ${undated.length} ticket${undated.length > 1 ? "s have" : " has"} no date yet (${undated.map((x) => esc(x.title)).join(", ")}): add the departure and arrival dates in the booking files so the calendar can place them.</p>` : ""}
    <div class="ac-grid">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((x) => `<div class="ac-wd">${x}</div>`).join("")}${days.map(cell).join("")}</div>
    <div class="ac-key"><span><i class="ac-b g">1</i> Performance</span><span><i class="ac-b g tent">1</i> Not confirmed</span><span><i class="ac-t o">✈️</i> Trajet between countries</span><span><i class="ac-t b">🚕</i> Trajet in a country</span><span><i class="ac-t r">?</i> Trajet still to plan</span><span><i class="ac-b v">1</i> Personal / work trip</span><span><i class="ac-b r">!</i> Connection not established (a trajet is missing: other country, city, airport or station)</span><span class="muted">Click a day for the details.</span></div>
    <div class="ac-legend muted">Each day shows where the artist is, in order: country of residence by default, then the places reached with the tickets, the confirmed performances and the trips. Pink = outside the country of residence.</div>
    <h4 style="margin:1.2rem 0 .5rem">Personal and work trips</h4>
    <div class="ac-trips">${(trips || []).map((t) => `<div class="ac-trip-row">${t.kind === "work" ? "💼" : "🏝"} <b>${F.flag(t.country)} ${esc(cn(t.country))}${t.city ? `, ${esc(t.city)}` : ""}</b>
      <span class="muted">${esc(t.start_date)} → ${esc(t.end_date)}${t.note ? ` · ${esc(t.note)}` : ""}</span>${canEdit ? `<button class="btn small" data-ac-del="${t.id}">Remove</button>` : ""}</div>`).join("") || `<p class="muted">None.</p>`}</div>
    ${canEdit ? `<form class="ac-form"><select name="kind"><option value="personal">🏝 Personal trip</option><option value="work">💼 Work trip</option></select>
      <select name="country" required>${`<option value="">— Country —</option>` + C.map((x) => `<option value="${x.c}">${esc(x.en)}</option>`).join("")}</select>
      <input name="city" placeholder="City (optional)"><input type="date" name="start_date" required><input type="date" name="end_date" required>
      <input name="note" placeholder="Note (optional)"><button class="btn small primary">Add the trip</button></form>` : ""}
  </div>`;
  const again = (fresh) => { if (fresh) delete st.cache[a.id]; F.mountArtistCalendar(box, { artists, canEdit }); };
  // détails d'un jour, dans l'ordre chronologique : voyage, performance, voyage…
  const dayBox = (day) => {
    const d = new Date(day + "T12:00"), seq = daySeq(day), ev = [];
    const fmt = (s) => s ? new Date(s).toLocaleString("en-GB", { weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";
    const pl = (c, city, ap) => `${F.flag(c)} ${esc(city || cn(c))}${city ? `, ${esc(cn(c))}` : ""}${ap ? ` <small class="muted">(${esc(ap)})</small>` : ""}`;
    dated.filter((x) => x.dep.slice(0, 10) === day || x.arr.slice(0, 10) === day || (x.dep.slice(0, 10) < day && x.arr.slice(0, 10) > day)).forEach((x) => { const n = nightIn(x);
      const k = x.dep.slice(0, 10) === day ? x.dep.slice(11, 16) || "00:00" : "00:00";
      const M = F.MODES[x.mode] || ["🧳", "Trajet"], dt = x.details || {}, need = F.legNeed(x);
      ev.push([k, `<div class="ac-x ac-fly"><div class="ac-tm">${esc(x.dep.slice(0, 10) === day ? x.rdep?.slice(11, 16) || "" : "")}</div><div><b>${M[0]} ${esc(M[1])} — ${pl(x.from, x.from_city, x.from_airport)} → ${pl(x.to, x.to_city, x.to_airport)}</b>
        ${x.organised_by ? `<div>${{ promoter: "🎪 Organised by the promoter", floriqa: "🌸 Organised by Floriqa", artist: "🎧 Organised by the artist" }[x.organised_by] || ""}</div>` : ""}
        ${[dt.number && `🎫 ${dt.number}`, dt.ref && `Ref. ${dt.ref}`, dt.driver && `👤 ${dt.driver}`, dt.phone && `📞 ${dt.phone}`, dt.vehicle && `🚘 ${dt.vehicle}`, dt.meet && `📍 ${dt.meet}`].filter(Boolean).map((y) => `<div>${esc(y)}</div>`).join("")}
        <div>Departure: ${esc(fmt(x.rdep))} · Arrival: ${esc(fmt(x.rarr))}</div>${n.length ? `<div>🌙 Night in ${n.map((c) => esc(cn(c))).join(", ")}</div>` : ""}
        <div>${x.own_means ? "🚗 Own means of transport" : x.path ? `<a href="#" data-acdoc="${esc(x.path)}">📄 ${esc(x.title || "Proof")}</a>` : ""}${need ? ` <span class="lg-alert">⚠️ ${esc(need)}</span>` : ""}</div></div></div>`]); });
    (todo[day] || []).forEach((t) => ev.push(["23:58", `<div class="ac-x ac-todo"><div class="ac-tm">?</div><div><b class="lg-alert">⚠️ Trajet to plan: ${esc(t.label)}</b><div class="muted">${esc(t.event)} — add it in the booking's Transport.</div></div></div>`]));
    live.filter((b) => (b.event_days || []).some((x) => String(x).slice(0, 10) === day)).forEach((b) => { const rm = rmOf(b.id), ps = perfList(b, day), tent = ["new", "negotiating"].includes(b.status);
      ev.push([t24(ps[0]) || "20:00", `<div class="ac-x ac-ev ${tent ? "tent" : ""}"><div class="ac-tm">${esc(t24(ps[0]))}</div><div><b>🎧 ${esc(b.event || "Event")}</b>${tent ? ` <small>(not confirmed)</small>` : ""}
        <div>${esc([b.venue, b.city, b.country].filter(Boolean).join(", "))}</div>${ps.map((x, k, all) => `<div>🎚️ Performance${all.length > 1 ? ` ${k + 1}` : ""}: ${esc(x)}</div>`).join("")}
        ${RMK.concat([["guests", "Guest list"], ["notes", "Notes"]]).filter(([k]) => rm[k]).map(([k, l]) => `<div>${l}: ${esc(rm[k])}</div>`).join("")}</div></div>`]); });
    (trips || []).filter((t) => t.start_date <= day && t.end_date >= day).forEach((t) => ev.push(["00:00", `<div class="ac-x ac-trip"><div class="ac-tm"></div><div><b>${t.kind === "work" ? "💼 Work trip" : "🏝 Personal trip"} — ${pl(t.country, t.city)}</b>
      <div>${esc(t.start_date)} → ${esc(t.end_date)}</div>${t.note ? `<div>${esc(t.note)}</div>` : ""}</div></div>`]));
    ev.sort((p, q) => p[0].localeCompare(q[0]));
    const o = document.createElement("div"); o.className = "confirm-overlay";
    o.innerHTML = `<div class="card confirm-box ac-day" role="dialog" aria-modal="true">
      <h3>${esc(d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }))}</h3>
      ${jumps(seq).map((x) => `<p class="lg-gap" style="margin:.3rem 0">⚠️ ${x.msg && !/^No trajet/.test(x.msg) ? esc(x.msg) : `No trajet shows how the artist gets to ${esc(x.city || cn(x.c))}, ${esc(cn(x.c))}`} — add the trajet in the booking's Transport.</p>`).join("")}
      <p class="ac-where">${seq.map((x) => x.c ? `${x.nojump ? `<span title="${esc(x.msg || "")}">⚠️</span> ` : ""}${F.flag(x.c)} <b>${esc(x.city || cn(x.c))}</b>${x.city ? ` <span class="muted">${esc(cn(x.c))}</span>` : ""}` : "✈️ <b>Travelling</b>").join(" → ")}</p>
      ${ev.map((x) => x[1]).join("") || `<p class="muted">Nothing planned this day.</p>`}
      <div class="toolbar" style="justify-content:flex-end;margin-top:1rem"><button class="btn" data-x>Close</button></div></div>`;
    const close = () => { o.remove(); document.removeEventListener("keydown", key); }, key = (e) => { if (e.key === "Escape") close(); };
    o.onclick = (e) => { if (e.target === o) close(); }; o.querySelector("[data-x]").onclick = close; document.addEventListener("keydown", key);
    o.querySelectorAll("[data-acdoc]").forEach((x) => x.onclick = (e) => { e.preventDefault(); F.docOpen(x.dataset.acdoc); });
    document.body.appendChild(o);
  };
  box.querySelectorAll(".ac-d[data-day]").forEach((x) => x.onclick = () => dayBox(x.dataset.day));
  box.querySelectorAll("[data-ac-m]").forEach((b) => b.onclick = () => { const k = +b.dataset.acM; st.m = k ? new Date(st.m.getFullYear(), st.m.getMonth() + k, 1) : (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })(); again(); });
  const sel = box.querySelector("[data-ac-artist]"); if (sel) sel.onchange = () => { st.id = sel.value; again(); };
  box.querySelectorAll("[data-ac-del]").forEach((b) => b.onclick = async () => { if (!(await F.confirmBox({ title: "Remove this trip?", text: "It will no longer appear on the calendar.", ok: "Remove" }))) return;
    const { error } = await sb.from("floriqa_artist_trips").delete().eq("id", b.dataset.acDel); if (error) return toast("Error: " + error.message, "err"); again(true); });
  const f = box.querySelector(".ac-form");
  if (f) f.onsubmit = async (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(f));
    if (v.end_date < v.start_date) return toast("The end date is before the start date.", "err");
    const { error } = await sb.from("floriqa_artist_trips").insert({ artist_id: a.id, kind: v.kind, country: v.country, city: v.city.trim() || null, start_date: v.start_date, end_date: v.end_date, note: v.note.trim() || null });
    if (error) return toast("Error: " + error.message, "err"); toast("Trip added."); again(true); };
};
// ---------- trajets d'un booking : de A à B, moyen de transport, horaires, preuve (billet / voucher) ou « mon propre moyen » ----------
window.Floriqa.MODES = { plane: ["✈️", "Plane", "Airport"], train: ["🚆", "Train", "Station"], bus: ["🚌", "Bus", "Bus station"], boat: ["⛴️", "Boat", "Port"], car: ["🚗", "Car", "Address"],
  taxi: ["🚕", "Taxi", "Address"], shuttle: ["🚐", "Shuttle / driver", "Address"], metro: ["🚇", "Metro / tram", "Address"] };
// avion, train, bus, bateau : on part d'un aéroport / d'une gare / d'un port, il faut s'y rendre (et en repartir) ; le reste : d'adresse à adresse
window.Floriqa.TERM = new Set(["plane", "train", "bus", "boat"]);
{ const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const core = (s) => norm(s).replace(/\b(airport|aeroport|international|intl|station|gare|port|terminal|de|du|the|of)\b/g, " ").replace(/\s+/g, " ").trim();
  window.Floriqa.sameCity = (a, b) => !a || !b || norm(a) === norm(b);
  window.Floriqa.samePlace = (a, b) => { const x = core(a), y = core(b); return !!x && !!y && (x === y || x.includes(y) || y.includes(x)); };
  window.Floriqa.legStart = (x) => ({ c: x.from_country, city: x.from_city || "", place: x.from_place || "", term: window.Floriqa.TERM.has(x.mode) });
  window.Floriqa.legEnd = (x) => ({ c: x.to_country, city: x.to_city || "", place: x.to_place || "", term: window.Floriqa.TERM.has(x.mode) });
  // a = où est l'artiste, b = d'où part la suite : même pays, même ville, et le même aéroport / gare / port quand il y en a un
  window.Floriqa.legConn = (a, b) => { const F = window.Floriqa;
    if (!a?.c || !b?.c || a.c !== b.c || !F.sameCity(a.city, b.city)) return false;
    if (a.any || b.any) return true;
    if (a.term && b.term) return !a.place || !b.place || F.samePlace(a.place, b.place);
    if (a.term) return !b.end && (!b.place || F.samePlace(a.place, b.place)); // arrivé à l'aéroport : il faut un trajet pour en sortir
    if (b.term) return !a.end && (!a.place || F.samePlace(a.place, b.place)); // chez lui / à l'événement : il faut un trajet pour aller à l'aéroport
    return true; }; }
window.Floriqa.legLabel = (x) => { const F = window.Floriqa, d = x.dep ? new Date(x.dep).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) + " · " : "";
  return `${d}${(F.MODES[x.mode] || ["", ""])[0]} ${x.from_city || F.countryEN(x.from_country || "")} → ${x.to_city || F.countryEN(x.to_country || "")}`; };
// ce que le contrat du promoteur prévoit pour un trajet : voyage (entre pays), transport sur place (aéroport ↔ hôtel ↔ lieu), sinon rien
window.Floriqa.legRight = (ctx, y) => {
  const F = window.Floriqa, tr = ctx.travel || {}, lo = ctx.local || {}, M = (m) => (F.MODES[m] || ["", m])[0] + " " + (F.MODES[m] || ["", m])[1];
  const home = ctx.depart, ev = ctx.arrival, intl = !!(home && ev && home !== ev), term = F.TERM.has(y.mode);
  const cross = y.from_country && y.to_country && y.from_country !== y.to_country, inEv = y.from_country === ev && y.to_country === ev, inHome = y.from_country === home && y.to_country === home;
  if (!tr.by && !lo.by) return { by: "artist", text: "" };
  if (intl && (cross || (term && !inHome && !inEv))) {
    if (tr.by !== "promoter") return { by: "artist", text: "Travel is not paid by the promoter: the artist travels by their own means." };
    if (tr.mode === "budget") return { by: "artist", text: `The promoter pays a transport budget${tr.budget ? ` (${tr.budget}${tr.cur ? " " + tr.cur : ""})` : ""}: the artist books and pays this trajet.` };
    const ok = !(tr.means || []).length || tr.means.includes(y.mode);
    return ok ? { by: "promoter", text: `The promoter books and pays this trajet and sends the ticket${tr.class && ["plane", "train"].includes(y.mode) ? ` — ${tr.class} class` : ""}${tr.baggage && y.mode === "plane" ? `, baggage: ${tr.baggage}` : ""}${+tr.travelers > 1 ? `, for ${+tr.travelers} travellers` : ""}.` }
      : { by: "artist", warn: true, text: `The promoter only books ${(tr.means || []).map(M).join(", ")}: ${M(y.mode)} is not covered by the contract.` };
  }
  // escale (pays ni de départ ni de l'événement) : ce qui a été réglé pour l'escale
  if (intl && !cross && y.from_country && y.from_country !== home && y.from_country !== ev) {
    const st = Object.entries(ctx.stops || {}).find(([k]) => k.endsWith("-" + y.from_country))?.[1] || {};
    return st.transport === "promoter" ? { by: "promoter", text: "Stopover: the transfer is paid by the promoter (stopover settings)." }
      : st.transport ? { by: "artist", text: `Stopover: ${st.transport === "artist" ? "the transfer is paid by the artist" : st.transport === "free" ? "free transfer (shuttle…)" : "no transfer needed"} (stopover settings).` }
      : { by: "artist", text: "Stopover: settle who pays the transfer in the stopover settings." };
  }
  if (!intl || inEv || y.from_country === ev || y.to_country === ev) {
    if (lo.by === "promoter") return { by: "promoter", text: `Local transport is on the promoter (airport / station ↔ hotel ↔ venue)${lo.details ? ` — ${lo.details}` : ""}. He confirms who picks the artist up: a name and a phone number are enough.` };
    return { by: "artist", text: "Local transport is not covered by the promoter: the artist (or Floriqa) organises it." };
  }
  return { by: "artist", text: "Not covered by the contract (in the artist's country, before leaving / after coming back): the artist or Floriqa organises it." };
};
// ce qui manque à un trajet : billet (avion, train, bus, bateau) ; chauffeur (nom + téléphone) quand quelqu'un d'autre conduit l'artiste
window.Floriqa.DRIVEN = new Set(["car", "shuttle", "taxi"]);
window.Floriqa.legNeed = (x) => { const F = window.Floriqa, d = x.details || {}; if (x.own_means) return "";
  if (F.TERM.has(x.mode)) return x.doc_id ? "" : "Missing ticket";
  if (F.DRIVEN.has(x.mode) && ["promoter", "floriqa"].includes(x.organised_by) && !(d.driver && d.phone)) return "Driver's name and phone missing";
  return ""; };
window.Floriqa.legOk = (x) => !window.Floriqa.legNeed(x);
// fenêtre d'un trajet ; null = annulé ; { del: true } = supprimer
window.Floriqa.legDialog = ({ leg = null, ctx = {}, preset = null } = {}) => new Promise((resolve) => {
  const F = window.Floriqa, esc = F.esc, C = window.FloriqaCountries || [], x = { mode: "plane", own_means: false, ...(preset || {}), ...(leg || {}) };
  const opt = (v) => `<option value="">— Country —</option>${C.map((c) => `<option value="${c.c}" ${c.c === v ? "selected" : ""}>${esc(c.en)}</option>`).join("")}`;
  const dt = (v) => v ? String(v).slice(0, 16) : "";
  const w = document.createElement("div"); w.className = "confirm-overlay";
  // rappel de ce que le contrat prévoit pour le transport
  const tr = ctx.travel || {}, means = tr.by === "promoter" && tr.mode !== "budget" ? (tr.means || []) : [];
  const who = !tr.by ? "" : tr.by !== "promoter" ? "The artist travels by their own means (not paid by the promoter)." : tr.mode === "budget" ? `The promoter gives a transport budget${tr.budget ? ` of ${tr.budget}${tr.cur ? " " + tr.cur : ""}` : ""}: the artist books and pays the trajets himself.` : "The promoter provides the tickets: he books and pays every trajet and sends the tickets.";
  // par défaut : avion / train / bus / bateau selon le contrat ; trajets jusqu'à l'aéroport ou la gare : l'artiste (modifiable : ça peut rester à notre charge)
  const cur = (m) => ({ mode: m, from_country: w.querySelector("[name=from_country]")?.value || x.from_country, to_country: w.querySelector("[name=to_country]")?.value || x.to_country });
  const defBy = (m) => F.legRight(ctx, cur(m)).by;
  const lo = ctx.local || {}, stay = ctx.stay || {};
  const who2 = [lo.by ? (lo.by === "promoter" ? `Local transport on site: the promoter${lo.details ? ` (${lo.details})` : ""}.` : "Local transport on site: not covered by the promoter.") : "",
    stay.by ? (stay.by === "promoter" ? `Hotel: the promoter${stay.details ? ` (${stay.details})` : ""}.` : "Hotel: not covered by the promoter.") : ""].filter(Boolean).join(" ");
  const rem = who || who2 ? `<div class="lg-rem"><b>📜 Contract</b> — ${esc(who)}${means.length ? ` Accepted: ${means.map((m) => (F.MODES[m] || ["", m])[0] + " " + (F.MODES[m] || ["", m])[1]).join(", ")}.` : ""}${tr.class && means.some((m) => ["plane", "train"].includes(m)) ? ` Class: ${esc(tr.class)}.` : ""}${tr.baggage && means.includes("plane") ? ` Baggage: ${esc(tr.baggage)}.` : ""}${+tr.travelers > 1 ? ` For ${+tr.travelers} travellers.` : ""}${who2 ? ` ${esc(who2)}` : ""}</div>` : "";
  w.innerHTML = `<div class="card confirm-box dd-box" role="dialog" aria-modal="true"><h3>${leg ? "Trajet" : "Add a trajet"}</h3>${rem}
    <div class="field" style="margin:.7rem 0 0"><span>Means of transport for this trajet</span></div>
    <div class="lg-modes">${Object.entries(F.MODES).map(([k, [ic, l]]) => `<label class="lg-mode ${means.length && F.TERM.has(k) && !means.includes(k) ? "off" : ""}" title="${means.length && F.TERM.has(k) && !means.includes(k) ? "Not in the contract" : ""}"><input type="radio" name="mode" value="${k}" ${x.mode === k ? "checked" : ""}><span>${ic} ${l}${means.includes(k) ? " ✓" : ""}</span></label>`).join("")}</div>
    <div class="lg-modewarn" hidden>⚠️ This means of transport is not in the contract.</div>
    <div class="field" style="margin:.7rem 0 0"><span>Who organises and pays this trajet</span></div>
    <div class="lg-modes">${[["promoter", "🎪 Promoter"], ["floriqa", "🌸 Floriqa"], ["artist", "🎧 Artist"]].map(([k, l]) => `<label class="lg-mode"><input type="radio" name="by" value="${k}" ${(x.organised_by || defBy(x.mode)) === k ? "checked" : ""}><span>${l}</span></label>`).join("")}</div>
    <div class="lg-right" data-right="main"></div>
    <div class="lg-bywarn muted" style="font-size:.85rem" hidden></div>
    <div class="lg-side"><div class="lg-k">From</div>
      <div class="lg-g"><label class="field"><span>Date and time</span><input type="datetime-local" name="dep" value="${esc(dt(x.dep))}"></label>
        <label class="field"><span>Country</span><select name="from_country" data-auto="${x.from_country ? 0 : 1}">${opt(x.from_country)}</select></label>
        <label class="field"><span>City</span><input type="text" name="from_city" value="${esc(x.from_city || "")}"></label>
        <label class="field"><span class="lg-pl" data-pl="from"></span><input type="text" name="from_place" value="${esc(x.from_place || "")}"></label></div>
      <div class="dd-hint muted" data-h="from"></div></div>
    <div class="lg-side"><div class="lg-k">To</div>
      <div class="lg-g"><label class="field"><span>Date and time</span><input type="datetime-local" name="arr" value="${esc(dt(x.arr))}"></label>
        <label class="field"><span>Country</span><select name="to_country" data-auto="${x.to_country ? 0 : 1}">${opt(x.to_country)}</select></label>
        <label class="field"><span>City</span><input type="text" name="to_city" value="${esc(x.to_city || "")}"></label>
        <label class="field"><span class="lg-pl" data-pl="to"></span><input type="text" name="to_place" value="${esc(x.to_place || "")}"></label></div>
      <div class="dd-hint muted" data-h="to"></div></div>
    <div class="lg-g" data-det="term"><label class="field"><span data-numl>Flight number</span><input type="text" name="d_number" value="${esc(x.details?.number || "")}"></label>
      <label class="field"><span>Booking reference (optional)</span><input type="text" name="d_ref" value="${esc(x.details?.ref || "")}"></label></div>
    <div data-det="drv"><p class="muted lg-drvh" style="margin:.7rem 0 .2rem;font-size:.85rem"></p><div class="lg-g"><label class="field"><span>Driver's name</span><input type="text" name="d_driver" value="${esc(x.details?.driver || "")}"></label>
      <label class="field"><span>Driver's phone</span><input type="text" inputmode="tel" name="d_phone" value="${esc(x.details?.phone || "")}"></label>
      <label class="field"><span>Vehicle / plate (optional)</span><input type="text" name="d_vehicle" value="${esc(x.details?.vehicle || "")}"></label>
      <label class="field"><span>Meeting point (optional)</span><input type="text" name="d_meet" value="${esc(x.details?.meet || "")}"></label></div></div>
    ${leg ? "" : ["pre", "post"].map((S) => `<div class="lg-x" data-x="${S}" hidden><div class="lg-x-h">🚖 <b data-xt="${S}"></b></div>
      <div class="lg-modes"><label class="lg-mode"><input type="radio" name="${S}_m" value="" checked><span>Later</span></label>${["own", ...Object.keys(F.MODES).filter((k) => !F.TERM.has(k)), "bus", "train"].map((k) => `<label class="lg-mode"><input type="radio" name="${S}_m" value="${k}"><span>${k === "own" ? "🙋 Own means" : F.MODES[k][0] + " " + F.MODES[k][1]}</span></label>`).join("")}</div>
      <div class="lg-g" data-xf="${S}" hidden><label class="field"><span>${S === "pre" ? "From (city)" : "To (city)"}</span><input type="text" name="${S}_city"></label>
        <label class="field"><span>${S === "pre" ? "Address / place (optional)" : `Hotel, venue or address (optional)${stay.by === "promoter" ? " — hotel provided by the promoter" : ""}`}</span><input type="text" name="${S}_place"></label>
        <label class="field"><span>${S === "pre" ? "Leaves at" : "Arrives at"}</span><input type="datetime-local" name="${S}_t"></label>
        <label class="field"><span>Organised and paid by</span><select name="${S}_by" data-auto="1">${[["promoter", "🎪 Promoter"], ["floriqa", "🌸 Floriqa"], ["artist", "🎧 Artist"]].map(([k, l]) => `<option value="${k}" ${k === "artist" ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        <label class="field" data-xd="${S}"><span>Driver's name</span><input type="text" name="${S}_driver"></label><label class="field" data-xd="${S}"><span>Driver's phone</span><input type="text" inputmode="tel" name="${S}_phone"></label></div>
      <div class="lg-right" data-right="${S}"></div></div>`).join("")}
    <label class="lg-own"><input type="checkbox" name="own_means" ${x.own_means ? "checked" : ""}> <b>My own means of transport</b> <span class="muted">— no ticket from a transport company</span></label>
    <div class="lg-proof"><label class="field"><span data-fl>Ticket / voucher (photo or PDF)</span><input type="file" name="f" accept="image/*,application/pdf"></label>
      ${x.doc_id ? `<p class="muted" style="margin:.2rem 0 0;font-size:.85rem">A proof is already attached; a new file replaces it.</p>` : ""}</div>
    <div class="toolbar" style="margin-top:1rem">${leg ? `<button class="btn danger" data-del>Delete the trajet</button>` : ""}<span class="grow"></span><button class="btn" data-no>Cancel</button><button class="btn primary" data-yes>Save</button></div></div>`;
  document.body.appendChild(w);
  const q = (s) => w.querySelector(s), val = (n) => (q(`[name=${n}]`)?.value || "").trim();
  const sync = () => { const m = w.querySelector("[name=mode]:checked")?.value || "plane", pl = F.MODES[m][2];
    q("[data-pl=from]").textContent = m === "car" ? "Departure address" : pl; q("[data-pl=to]").textContent = m === "car" ? "Arrival address" : pl;
    q(".lg-proof").hidden = q("[name=own_means]").checked; q(".lg-modewarn").hidden = !(means.length && F.TERM.has(m) && !means.includes(m));
    // départ d'un aéroport / d'une gare / d'un port : comment l'artiste s'y rend ; arrivée : comment il en repart (sauf si un trajet le fait déjà)
    const term = F.TERM.has(m), L = ctx.legs || [];
    const fp = val("from_place"), tp = val("to_place");
    const d0 = val("dep"), d1 = val("arr"), gnd = (y) => !F.TERM.has(y.mode);
    const hasPre = L.some((y) => gnd(y) && y.to_country === val("from_country") && F.samePlace(y.to_place, fp) && (!d0 || !y.arr || String(y.arr).slice(0, 10) === d0.slice(0, 10))),
      hasPost = L.some((y) => gnd(y) && y.from_country === val("to_country") && F.samePlace(y.from_place, tp) && (!d1 || !y.dep || String(y.dep).slice(0, 10) === d1.slice(0, 10)));
    const px = q("[data-x=pre]"), po = q("[data-x=post]");
    if (px) { px.hidden = !(term && fp && !hasPre); q("[data-xt=pre]").textContent = `How does the artist get to ${fp}?`; }
    if (po) { po.hidden = !(term && tp && !hasPost); q("[data-xt=post]").textContent = `How does the artist get from ${tp}${ctx.eventCity && val("to_country") === ctx.arrival ? ` to the event (${ctx.eventCity})` : ""}?`; }
    const rl = (el, R) => { if (!el) return; el.hidden = !R.text; el.className = `lg-right ${R.warn ? "warn" : ""}`; el.innerHTML = R.text ? `📜 <b>Contract</b> — ${esc(R.text)}` : ""; };
    const own = q("[name=own_means]").checked, by0 = w.querySelector("[name=by]:checked")?.value;
    rl(q("[data-right=main]"), F.legRight(ctx, cur(m)));
    q("[data-det=term]").hidden = !term || own; q("[data-numl]").textContent = { plane: "Flight number", train: "Train number", bus: "Bus / line", boat: "Ship / crossing" }[m] || "Number";
    const drv = !own && F.DRIVEN.has(m) && ["promoter", "floriqa"].includes(by0);
    q("[data-det=drv]").hidden = !drv; q(".lg-drvh").textContent = by0 === "promoter" ? "👤 Who picks the artist up — the promoter confirms it (by e-mail is enough)." : "👤 Who picks the artist up.";
    q("[data-fl]").textContent = term ? "Ticket / boarding pass (photo or PDF) — the trajet shows “missing ticket” until it is added" : "Confirmation (e-mail screenshot, voucher…) — optional";
    ["pre", "post"].forEach((S) => { const f = q(`[data-xf=${S}]`); if (!f) return; const v = w.querySelector(`[name=${S}_m]:checked`)?.value; f.hidden = !v;
      const md = v === "own" ? "car" : v || "taxi", c0 = S === "pre" ? val("from_country") : val("to_country"), R = F.legRight(ctx, { mode: md, from_country: c0, to_country: c0 });
      const sel = q(`[name=${S}_by]`); if (sel.dataset.auto === "1") sel.value = v === "own" ? "artist" : R.by;
      rl(q(`[data-right=${S}]`), v === "own" || !v ? { text: v ? "" : R.text } : R);
      w.querySelectorAll(`[data-xd=${S}]`).forEach((y) => { y.hidden = !(v && v !== "own" && F.DRIVEN.has(md) && ["promoter", "floriqa"].includes(sel.value)); }); });
    const by = w.querySelector("[name=by]:checked")?.value, bw = q(".lg-bywarn"), ctr = defBy(m);
    bw.hidden = !(tr.by || lo.by) || by === ctr; bw.textContent = by === "floriqa" ? "🌸 Outside the contract: Floriqa organises this trajet (at our cost)." : by === "artist" && ctr === "promoter" ? "🎧 Outside the contract: the artist organises this trajet himself." : by === "promoter" && ctr !== "promoter" ? "🎪 The promoter takes care of this trajet (beyond what the contract says)." : ""; };
  w.querySelectorAll("[name=mode]").forEach((r) => r.addEventListener("change", () => { const b = w.querySelector(`[name=by][value=${defBy(r.value)}]`); if (!leg && b && !w._byTouched) b.checked = true; sync(); }));
  w.querySelectorAll("[name=by]").forEach((r) => r.addEventListener("change", () => { w._byTouched = true; sync(); }));
  w.querySelectorAll("[name=pre_by], [name=post_by]").forEach((r) => r.addEventListener("change", () => { r.dataset.auto = "0"; sync(); }));
  w.querySelectorAll("[name=mode], [name=own_means], [name=pre_m], [name=post_m]").forEach((r) => r.onchange = sync);
  w.querySelectorAll("[name=from_place], [name=to_place], [name=from_country], [name=to_country], [name=dep], [name=arr]").forEach((r) => { r.addEventListener("input", sync); r.addEventListener("change", sync); });
  if (q("[name=pre_city]")) { q("[name=pre_city]").value = ctx.homeCity || ""; q("[name=post_city]").value = ctx.eventCity || ""; }
  sync();
  w.querySelectorAll("select[name$=_country]").forEach((s) => s.addEventListener("change", () => { s.dataset.auto = "0"; }));
  w.querySelectorAll("[name=pre_city], [name=post_city]").forEach((s) => s.addEventListener("input", () => { s.dataset.touched = "1"; }));
  // la date d'abord : départ = là où le calendrier place l'artiste ; arrivée = l'événement, ou après lui le prochain événement / chez lui — modifiables
  if (ctx.artistId && F._places) delete F._places[ctx.artistId];
  const places = ctx.artistId ? F.artistPlaces(ctx.artistId).catch(() => null) : Promise.resolve(null);
  q("[name=dep]").addEventListener("change", async () => {
    const day = val("dep").slice(0, 10), P = await places; if (!day || !P) return;
    const fr = q("[name=from_country]"), to = q("[name=to_country]"), at = P.where(day);
    if (fr.dataset.auto === "1") { fr.value = at.c || ""; if (!val("from_city")) q("[name=from_city]").value = at.city || ""; }
    if (q("[name=pre_city]") && !q("[name=pre_city]").dataset.touched) q("[name=pre_city]").value = at.city || P.homeCity || "";
    q("[data-h=from]").textContent = at.c ? `📍 According to the calendar, the artist is in ${F.countryEN(at.c)}${at.city ? ` (${at.city})` : ""} that day — you can change it.` : "";
    let tgt = null, why = "";
    if (ctx.eventFirst && day <= ctx.eventFirst && ctx.arrival) { tgt = { c: ctx.arrival, city: ctx.eventCity || "" }; why = `🎧 The event is in ${F.countryEN(ctx.arrival)}${ctx.eventCity ? ` (${ctx.eventCity})` : ""}`; }
    else { const n = P.next(day, ctx.bookingId); if (n?.c && n.c !== at.c) { tgt = { c: n.c, city: n.city }; why = `🎧 Next performance: ${n.event} in ${F.countryEN(n.c)}${n.city ? ` (${n.city})` : ""} on ${n.day}`; }
      else { tgt = { c: P.home, city: P.homeCity }; why = `🏠 Back home (${P.homeCity ? `${P.homeCity}, ` : ""}${F.countryEN(P.home)})`; } }
    if (tgt && q("[name=post_city]") && !q("[name=post_city]").dataset.touched) q("[name=post_city]").value = tgt.city || "";
    if (tgt && to.dataset.auto === "1") { to.value = tgt.c; if (!val("to_city")) q("[name=to_city]").value = tgt.city || ""; }
    q("[data-h=to]").textContent = why ? `${why} — you can change it.` : "";
  });
  const done = (v) => { w.remove(); resolve(v); };
  q("[data-no]").onclick = () => done(null);
  w.onclick = (e) => { if (e.target === w) done(null); };
  if (q("[data-del]")) q("[data-del]").onclick = async () => { if (await F.confirmBox({ title: "Delete this trajet?", text: "Its proof stays in the booking files.", ok: "Delete" })) done({ del: true }); };
  q("[data-yes]").onclick = () => {
    const r = { mode: w.querySelector("[name=mode]:checked").value, own_means: q("[name=own_means]").checked, organised_by: w.querySelector("[name=by]:checked")?.value || null,
      from_country: val("from_country"), from_city: val("from_city") || null, from_place: val("from_place") || null, dep: val("dep") || null,
      to_country: val("to_country"), to_city: val("to_city") || null, to_place: val("to_place") || null, arr: val("arr") || null,
      details: Object.fromEntries(["number", "ref", "driver", "phone", "vehicle", "meet"].map((k) => [k, q(`[data-det] [name=d_${k}]`)?.closest("[hidden]") ? "" : val(`d_${k}`)]).filter(([, v]) => v)) };
    if (!r.from_country || !r.to_country) return F.toast("Choose the departure and arrival country.", "err");
    if (r.dep && r.arr && r.arr < r.dep) return F.toast("The arrival is before the departure.", "err");
    const xf = (S) => { const v = w.querySelector(`[name=${S}_m]:checked`)?.value; const px = q(`[data-x=${S}]`); if (!v || !px || px.hidden) return null;
      return { mode: v === "own" ? "car" : v, own_means: v === "own", by: v === "own" ? "artist" : val(`${S}_by`) || "artist", driver: val(`${S}_driver`), phone: val(`${S}_phone`), city: val(`${S}_city`) || null, place: val(`${S}_place`) || null, t: val(`${S}_t`) || null }; };
    const fi = q("[name=f]"); done({ ...r, file: !r.own_means && fi.files.length ? fi.files[0] : null, _pre: xf("pre"), _post: xf("post") });
  };
});
// enregistre un trajet (et sa preuve : copiée dans les fichiers du booking, dossier « Travel tickets »)
window.Floriqa.saveLeg = async ({ bookingId, artistId, leg = null, r }) => {
  const F = window.Floriqa, sb = F.sb;
  if (r.del) { const { error } = await sb.from("floriqa_travel_legs").delete().eq("id", leg.id); if (error) return F.toast("Error: " + error.message, "err"), false; F.toast("Trajet deleted."); }
  else {
    const { file, _pre, _post, ...data } = r;
    if (file) {
      const path = `docs/${bookingId}/${Date.now()}-${file.name.replace(/[^A-Za-z0-9._-]+/g, "_")}`;
      const { error: e1 } = await sb.storage.from("floriqa-contracts").upload(path, file, { contentType: file.type || "application/octet-stream" });
      if (e1) return F.toast("Upload failed: " + e1.message, "err"), false;
      const { data: d, error: e2 } = await sb.from("floriqa_booking_docs").insert({ booking_id: bookingId, title: `Ticket — ${F.legLabel(data)}`, category: "travel", path, name: file.name, size: file.size, type: file.type || null }).select().single();
      if (e2) return F.toast("Error: " + e2.message, "err"), false;
      data.doc_id = d.id;
    }
    const q = leg ? sb.from("floriqa_travel_legs").update(data).eq("id", leg.id) : sb.from("floriqa_travel_legs").insert({ booking_id: bookingId, artist_id: artistId, ...data });
    const { error } = await q; if (error) return F.toast("Error: " + error.message, "err"), false;
    const dd = (y) => Object.fromEntries([["driver", y.driver], ["phone", y.phone]].filter(([, v]) => v));
    const extra = [_pre && { mode: _pre.mode, own_means: _pre.own_means, organised_by: _pre.by, details: dd(_pre), from_country: data.from_country, from_city: _pre.city, from_place: _pre.place, dep: _pre.t, to_country: data.from_country, to_city: data.from_city, to_place: data.from_place, arr: data.dep || null },
      _post && { mode: _post.mode, own_means: _post.own_means, organised_by: _post.by, details: dd(_post), from_country: data.to_country, from_city: data.to_city, from_place: data.to_place, dep: data.arr || null, to_country: data.to_country, to_city: _post.city, to_place: _post.place, arr: _post.t }].filter(Boolean);
    if (extra.length) { const { error: e3 } = await sb.from("floriqa_travel_legs").insert(extra.map((y) => ({ booking_id: bookingId, artist_id: artistId, ...y }))); if (e3) F.toast("Transfer not saved: " + e3.message, "err"); }
    F.toast(leg ? "Trajet updated." : extra.length ? `Trajet added, with ${extra.length} transfer${extra.length > 1 ? "s" : ""}.` : "Trajet added.");
  }
  window.dispatchEvent(new CustomEvent("floriqa-docs", { detail: bookingId }));
  return true;
};
// cartes des trajets, de porte à porte : aller, l'événement, retour ; une carte « connexion manquante » là où il manque un trajet (cliquer = l'ajouter, prérempli)
window.Floriqa.legCards = (T, { stop, doc, canEdit = () => true, canAdd = true, ctx = {}, ask = false, siteEdit = false }) => {
  const F = window.Floriqa, esc = F.esc, cn = F.countryEN;
  const t = (s) => s ? new Date(s).toLocaleString("en-GB", { weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "time ?";
  const side = (c, city, pl, when) => `<div class="lg-pt"><b>${F.flag(c)} ${esc(city || cn(c))}</b>${city ? ` <span class="muted">${esc(cn(c))}</span>` : ""}${pl ? `<div class="muted">${esc(pl)}</div>` : ""}<div class="lg-when">${esc(t(when))}</div></div>`;
  const fd = (s) => s ? new Date(s.length > 10 ? s : s + "T12:00").toLocaleString("en-GB", { weekday: "short", day: "2-digit", month: "short", ...(s.length > 10 ? { hour: "2-digit", minute: "2-digit" } : {}) }) : "";
  const pt = (n) => `<div class="lg-pt"><b>${n.end ? esc(n.label) : `${F.flag(n.c)} ${esc(n.city || cn(n.c))}`}</b>${!n.end && n.city ? ` <span class="muted">${esc(cn(n.c))}</span>` : ""}${n.place ? `<div class="muted">${esc(n.place)}</div>` : ""}</div>`;
  const legCard = (x) => { const m = F.MODES[x.mode] || F.MODES.plane, ok = F.legOk(x);
    return `<div class="lg-card ${ok ? "" : "miss"} ${canEdit(x) ? "edit" : ""}" data-leg="${esc(x.id)}">
      <div class="lg-ic" title="${esc(m[1])}">${m[0]}</div>${side(x.from_country, x.from_city, x.from_place, x.dep)}<div class="lg-arrow">→</div>${side(x.to_country, x.to_city, x.to_place, x.arr)}
      ${(() => { const d = x.details || {}, bits = [d.number && `🎫 ${d.number}`, d.ref && `Ref. ${d.ref}`, d.driver && `👤 ${d.driver}`, d.phone && `📞 ${d.phone}`, d.vehicle && `🚘 ${d.vehicle}`, d.meet && `📍 ${d.meet}`].filter(Boolean);
        return bits.length ? `<div class="lg-det-l muted">${bits.map(esc).join(" · ")}</div>` : ""; })()}
      <div class="lg-pf">${x.organised_by ? `<div class="muted" style="font-size:.8rem">${{ promoter: "🎪 Promoter", floriqa: "🌸 Floriqa", artist: "🎧 Artist" }[x.organised_by] || ""}</div>` : ""}${x.own_means ? `<span class="badge accepted">Own means</span>` : F.legNeed(x) ? `<span class="lg-alert">⚠️ ${esc(F.legNeed(x))}</span>${x.organised_by === "promoter" ? `<div class="lg-acts">${askBtn({ k: F.TERM.has(x.mode) ? "ticket" : "driver", a: x.from_place || x.from_city || cn(x.from_country), b: x.to_place || x.to_city || cn(x.to_country), when: t(x.dep || x.arr) })}</div>` : ""}` : x.doc_id ? doc(x) : `<span class="muted">${esc(m[1])}</span>`}</div></div>`; };
  const askBtn = (o) => ask ? `<button class="btn small" type="button" data-ask="${esc(JSON.stringify(o))}" title="Adds a question for the promoter to your reply">✉️ Ask the promoter</button>` : "";
  const gapCard = (g, dir) => {
    const q = g.step ? `${g.step}: how does the artist get there?` : g.b.term && g.b.place ? `How does the artist get to ${g.b.place}?` : g.a.term && g.a.place ? `How does the artist get from ${g.a.place}${g.b.end ? ` to ${g.b.label.replace(/^\S+ /, "")}` : ""}?` : g.a.c !== g.b.c ? "Missing trajet" : "Missing connection";
    const when = g.day ? `on ${fd(g.day)}` : g.next?.dep ? `before ${fd(String(g.next.dep).slice(0, 16))}` : g.prev?.arr ? `after ${fd(String(g.prev.arr).slice(0, 16))}` : dir === "out" ? (ctx.eventFirst ? `before ${fd(ctx.eventFirst)}` : "") : (ctx.eventLast ? `after ${fd(ctx.eventLast)}` : "");
    const pre = { from_country: g.a.c, from_city: g.a.city || null, from_place: g.a.term || g.a.site || g.a.stop ? g.a.place || null : null, to_country: g.b.c, to_city: g.b.city || null, to_place: g.b.term || g.b.site || g.b.stop ? g.b.place || null : null,
      mode: g.a.c !== g.b.c ? "plane" : F.legRight(ctx, { mode: "shuttle", from_country: g.a.c, to_country: g.b.c }).by === "promoter" ? "shuttle" : "taxi", ...(g.prev?.arr ? { dep: String(g.prev.arr).slice(0, 16) } : {}), ...(g.next?.dep ? { arr: String(g.next.dep).slice(0, 16) } : {}) };
    return `<div class="lg-card gap ${canAdd ? "edit" : ""}" data-leg-gap="${esc(JSON.stringify(pre))}" title="${canAdd ? "Add this trajet" : ""}">
      <div class="lg-ic">❔</div>${pt(g.a)}<div class="lg-arrow">→</div>${pt(g.b)}
      <div class="lg-pf"><span class="lg-alert">⚠️ ${esc(q)}</span>${(() => { const R = F.legRight(ctx, { mode: pre.mode, from_country: g.a.c, to_country: g.b.c }); return R.text ? `<div class="muted" style="font-size:.78rem" title="${esc(R.text)}">📜 Contract: ${R.by === "promoter" ? "the promoter" : "not covered — artist or Floriqa"}</div>` : ""; })()}${when ? `<div class="muted" style="font-size:.8rem">${esc(when)}</div>` : ""}<div class="lg-acts">${canAdd ? `<span class="btn small">+ Add</span>` : ""}${askBtn({ k: "gap", a: g.a.label || g.a.place || g.a.city || cn(g.a.c), b: g.b.label || g.b.place || g.b.city || cn(g.b.c), when, by: F.legRight(ctx, { mode: pre.mode, from_country: g.a.c, to_country: g.b.c }).by })}</div></div></div>`; };
  const part = (ch) => { const rows = []; ch.items.forEach((y, k) => {
    if (y.gap) return rows.push(gapCard(y.gap, ch.dir));
    rows.push(legCard(y.leg)); const nx = ch.items[k + 1];
    if (nx?.leg) { const x = y.leg, st = T.stopAt[x.id], w = F.dur(x.arr, nx.leg.dep);
      if (st) { rows.push(stop({ ...st, wait: w }));
        if (st.needHotel) { const hp = st.s.hotel || "", ap = x.to_place || "", np = nx.leg.from_place || ap, nd = { c: st.x, city: st.city, stop: true };
          if (!st.toHotel) rows.push(gapCard({ a: { ...nd, place: ap, label: ap || "Stopover airport" }, b: { ...nd, place: hp, label: hp || "Stopover hotel" }, step: "Stopover airport → hotel", prev: x }, ch.dir));
          if (!st.fromHotel) rows.push(gapCard({ a: { ...nd, place: hp, label: hp || "Stopover hotel" }, b: { ...nd, place: np, label: np || "Stopover airport" }, step: "Stopover hotel → airport", next: nx.leg }, ch.dir)); }
        return; }
      rows.push(st ? stop({ ...st, wait: w }) : `<div class="rt-wait muted">⏱ ${esc(w || "time unknown")}${x.to_place ? ` at ${esc(x.to_place)}` : x.to_country ? ` in ${esc(x.to_city || cn(x.to_country))}` : ""}</div>`); } });
    return rows.join(""); };
  const ends = (n) => `<div class="lg-end">${esc(n.label)}</div>`;
  const S = T.site || { items: [] };
  const siteHead = `<div class="lg-site"><div class="lg-site-h">${esc(T.eventN.label)}</div>
    ${siteEdit ? `<div class="lg-site-cfg"><label class="field"><span>🏨 Hotel at the event</span><input type="text" data-site="hotel" value="${esc(S.hotel || "")}" placeholder="${esc(S.rmHotel || "Name and address of the hotel")}" ${S.none ? "disabled" : ""}></label>
      <label class="lg-chk"><input type="checkbox" data-site="same" ${S.same ? "checked" : ""} ${S.none ? "disabled" : ""}> Hotel and venue are the same place</label>
      <label class="lg-chk"><input type="checkbox" data-site="none" ${S.none ? "checked" : ""}> No hotel</label></div>`
      : `<div class="muted" style="font-size:.85rem">${S.none ? "No hotel" : S.hasHotel ? `🏨 ${esc(S.hotel || "Hotel to confirm")}${S.same ? " — same place as the venue" : ""}` : ""}</div>`}
    ${S.venue ? `<div class="muted" style="font-size:.85rem">🎧 Venue: ${esc(S.venue)}</div>` : ""}</div>`;
  const siteRows = S.items.map((y) => y.gap ? gapCard(y.gap, "site") : `${y.step ? `<div class="lg-step muted">${esc(y.step)}</div>` : ""}${legCard(y.leg)}`).join("");
  return `<div class="lg-list">${ends(T.startN)}${part(T.out)}${siteHead}${siteRows}${part(T.back)}${ends(T.retN)}</div>
    ${canAdd ? `<button class="btn small primary" type="button" data-leg-add style="margin-top:.6rem">+ Add a trajet</button>` : ""}`;
};
window.Floriqa.legsWire = (el, { booking, legs, ctx, canEdit = () => true, onDone }) => {
  const F = window.Floriqa;
  const go = async (leg, preset) => { const r = await F.legDialog({ leg, ctx, preset }); if (!r) return; if (await F.saveLeg({ bookingId: booking.id, artistId: booking.artist_id, leg, r })) onDone && onDone(); };
  el.querySelectorAll("[data-leg]").forEach((c) => c.onclick = (e) => { if (e.target.closest("a, button")) return; const x = legs.find((l) => l.id === c.dataset.leg); if (x && canEdit(x)) go(x); });
  const add = el.querySelector("[data-leg-add]"); if (add) add.onclick = () => go(null);
  el.querySelectorAll("[data-leg-gap]").forEach((c) => c.onclick = () => { if (!c.classList.contains("edit")) return; let p = {}; try { p = JSON.parse(c.dataset.legGap); } catch {} go(null, p); });
};
// clics sur les lignes du voyage : billet manquant -> choisir le fichier + horaires (et escales) ; billet -> modifier ses mouvements
window.Floriqa.travelWire = (el, { bookingId, docs, canEdit, onDone, lock = false }) => {
  const F = window.Floriqa;
  el.querySelectorAll("[data-mv-add]").forEach((row) => row.onclick = async () => {
    const r = await F.docDialog({ title: `Ticket ${F.countryEN(row.dataset.from)} → ${F.countryEN(row.dataset.to)}`, category: "travel", lock: true, askFile: true, heading: "Add a ticket",
      travel: { segs: [{ dir: row.dataset.mvAdd, from: row.dataset.from, to: row.dataset.to }] } });
    if (!r) return;
    const f = r.file, path = `docs/${bookingId}/${Date.now()}-${f.name.replace(/[^A-Za-z0-9._-]+/g, "_")}`;
    const { error: e1 } = await F.sb.storage.from("floriqa-contracts").upload(path, f, { contentType: f.type || "application/octet-stream" });
    if (e1) return F.toast("Upload failed: " + e1.message, "err");
    const { error } = await F.sb.from("floriqa_booking_docs").insert({ booking_id: bookingId, title: r.title, category: "travel", travel: r.travel, path, name: f.name, size: f.size, type: f.type || null });
    if (error) return F.toast("Error: " + error.message, "err");
    F.toast("Ticket added."); window.dispatchEvent(new CustomEvent("floriqa-docs", { detail: bookingId })); onDone && onDone();
  });
  el.querySelectorAll("[data-mv-doc]").forEach((row) => row.onclick = async (e) => {
    if (e.target.closest("a, button")) return;
    const d = docs.find((x) => x.id === row.dataset.mvDoc); if (!d || !canEdit(d)) return;
    const r = await F.docDialog({ title: d.title, category: "travel", lock: true, travel: d.travel, heading: "Ticket — movements and times" }); if (!r) return;
    const { error } = await F.sb.from("floriqa_booking_docs").update({ title: r.title, travel: r.travel }).eq("id", d.id);
    if (error) return F.toast("Error: " + error.message, "err");
    F.toast("Ticket updated."); window.dispatchEvent(new CustomEvent("floriqa-docs", { detail: bookingId })); onDone && onDone();
  });
};
// lignes d'un sens du voyage : chaque mouvement (A -> B, départ -> arrivée, preuve), le temps jusqu'au suivant, l'escale
window.Floriqa.travelLines = (ch, sts, { stop, doc }) => {
  const F = window.Floriqa, esc = F.esc, cn = F.countryEN;
  const t = (s) => s ? new Date(s).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "time ?";
  const rows = [];
  ch.moves.forEach((m, k) => {
    const pl = (c, city, ap) => `${F.flag(c)} ${esc(city || cn(c))}${ap ? ` <small class="muted">${esc(ap)}</small>` : ""}`;
    rows.push(`<div class="rt-mv" data-mv-doc="${esc(m.doc.id)}" title="Open to edit the times or the ticket"><span class="rt-mv-r">${pl(m.from, m.from_city, m.from_airport)} → ${pl(m.to, m.to_city, m.to_airport)}</span><span class="rt-mv-t">${esc(t(m.dep))} → ${esc(t(m.arr))}</span><span class="rt-mv-d">${doc(m.doc)}</span></div>`);
    if (k < ch.moves.length - 1) { const st = sts[k];
      rows.push(st ? stop(st) : `<div class="rt-wait muted">⏱ ${esc(F.dur(m.arr, ch.moves[k + 1].dep) || "time unknown")} in ${esc(cn(m.to))}</div>`); }
  });
  if (!ch.ok) rows.push(`<div class="rt-mv rt-mv-miss" data-mv-add="${esc(ch.dir)}" data-from="${esc(ch.cur)}" data-to="${esc(ch.to)}" title="Add the ticket for this movement"><span class="rt-mv-r">${F.flag(ch.cur)} ${esc(cn(ch.cur))} → ${F.flag(ch.to)} ${esc(cn(ch.to))}</span><span class="rt-miss">missing — click to add the ticket</span><span class="rt-mv-d"><span class="btn small">+ Ticket</span></span></div>`);
  if (ch.other.length) rows.push(`<div class="muted rt-t">Not connected to the route: ${ch.other.map((x) => `${esc(cn(x.from))} → ${esc(cn(x.to))} (${doc(x.doc)})`).join(", ")}</div>`);
  return rows.join("");
};
// ---------- transport d'un booking, de porte à porte : départ de chez l'artiste -> l'événement -> retour chez lui (ou prochain gig) ----------
// chaque point est un pays + une ville (+ un aéroport / une gare / un port pour avion, train, bus, bateau) ; il faut un trajet pour passer d'un point à l'autre
// owner : qui fournit les billets (promoteur / artiste) ; step : payment -> tickets -> stops -> validate -> done
window.Floriqa.travelPlan = ({ data = {}, roadmap = {}, booking = {}, docs = [], legs = [], homeCity = "", next = null }) => {
  const F = window.Floriqa, home = data.depart_code || "TN";
  const dest = booking.country_code || data.country_code || (window.FloriqaCountries.find((x) => x.en.toLowerCase() === String(data.country || "").toLowerCase()) || {}).c || null;
  const intl = !!(data.international || (home && dest && home !== dest));
  const tr = (intl ? data.travel : data.transport?.by ? { by: data.transport.by } : data.travel) || {};
  const mode = tr.by !== "promoter" ? "own" : tr.mode === "budget" ? "budget" : "tickets", owner = mode === "tickets" ? "promoter" : "artist";
  const evCity = booking.city || data.city || "", stops = roadmap.stops || {};
  const days = (booking.event_days || []).map((x) => String(x).slice(0, 10)).sort(), first = days[0] || "", last = days.at(-1) || "";
  const startN = { c: home, city: homeCity, end: true, label: `🏠 ${homeCity || F.countryEN(home)}` };
  const eventN = { c: dest, city: evCity, end: true, label: `🎧 ${booking.event || "Event"}${evCity ? ` — ${evCity}` : ""}` };
  const retN = roadmap.return_to && roadmap.return_to !== home ? { c: roadmap.return_to, city: "", end: true, label: `${F.countryEN(roadmap.return_to)}` }
    : next ? { c: next.c, city: next.city || "", end: true, label: `🎧 Next gig: ${next.event}${next.city ? ` — ${next.city}` : ""}`, gig: true } : { ...startN };
  const all = [...legs].sort((p, q) => String(p.dep || p.arr || "9").localeCompare(String(q.dep || q.arr || "9")));
  const S = F.legStart, E = F.legEnd, conn = F.legConn;
  // aller / retour : selon la date et le sens (vers l'événement ou depuis l'événement)
  const atEv = (n) => n.c === dest && F.sameCity(n.city, evCity);
  const outL = [], backL = [], localL = []; let outCur = startN;
  const evAny = { ...eventN, any: true };
  for (const x of all) {
    if (!F.TERM.has(x.mode) && atEv(S(x)) && atEv(E(x))) { localL.push(x); continue; }
    const d = String(x.dep || x.arr || "").slice(0, 10), fe = atEv(S(x)), te = atEv(E(x));
    let o;
    if (!d) o = !(fe && !te);
    else if (first && d < first) o = true; else if (last && d > last) o = false;
    else if (te && !fe) o = true; else if (fe && !te) o = false;
    else o = !conn(outCur, evAny) && !backL.length;
    if (o) { outL.push(x); outCur = E(x); } else backL.push(x);
  }
  const walk = (dir, a, b, list) => { const items = []; let cur = a;
    list.forEach((x) => { if (!conn(cur, S(x))) items.push({ gap: { a: cur, b: S(x), next: x } }); items.push({ leg: x }); cur = E(x); });
    if (!conn(cur, b)) items.push({ gap: { a: cur, b, prev: list.at(-1) } });
    return { dir, items, moves: list, gaps: items.filter((y) => y.gap).map((y) => y.gap), ok: !items.some((y) => y.gap), from: a, to: b, cur, other: [] }; };
  const out = walk("out", startN, evAny, outL), back = walk("back", evAny, retN, backL);
  // ---- sur place : arrivée (aéroport / gare) -> hôtel -> lieu de l'événement -> hôtel -> départ ; l'hôtel peut être le lieu même, ou absent ----
  const site = roadmap.site || {}, rmHotel = (roadmap.manager || {}).hotel || (roadmap.promoter || {}).hotel || "";
  const venue = booking.venue || "", stayBy = (data.accommodation || {}).by;
  const hasHotel = !site.none && !!(site.hotel || rmHotel || stayBy === "promoter" || intl), hotel = site.hotel || rmHotel || "", same = !!site.same;
  const A = outL.length ? E(outL.at(-1)) : null, D = backL.length ? S(backL[0]) : null;
  const isTermPl = (t) => (A && A.term && F.samePlace(t, A.place)) || (D && D.term && F.samePlace(t, D.place)) || /airport|a[eé]roport|\bgare\b|station|\bport\b|terminal/i.test(t || "");
  const isHotel = (t) => !!t && (hotel ? F.samePlace(t, hotel) : /h[oô]tel|riad|r[eé]sidence|airbnb|apartment|appart/i.test(t) || (!!venue && !F.samePlace(t, venue) && !isTermPl(t)));
  const isVenue = (t) => !!t && (venue ? F.samePlace(t, venue) : !isHotel(t));
  const kind = { A: (t) => !t || (A && (F.samePlace(t, A.place) || (!A.place && !isHotel(t) && !isVenue(t)))), H: isHotel, V: isVenue, D: (t) => !t || (D && (F.samePlace(t, D.place) || (!D.place && !isHotel(t) && !isVenue(t)))) };
  const P = { A: A ? { c: dest, city: evCity, place: A.place, label: A.place || "Arrival point" } : null, H: { c: dest, city: evCity, place: hotel, label: hotel || "Hotel (name to confirm)" },
    V: { c: dest, city: evCity, place: venue, label: venue || "Venue" }, D: D ? { c: dest, city: evCity, place: D.place, label: D.place || "Departure point" } : null };
  const steps = [];
  const H = hasHotel && !same;
  if (hasHotel) { if (A && !isHotel(A.place) && !(same && isVenue(A.place))) steps.push(["A", "H", "Arrival → hotel"]); if (H) steps.push(["H", "V", "Hotel → venue"], ["V", "H", "Venue → hotel (after the show)"]); if (D && !isHotel(D.place) && !(same && isVenue(D.place))) steps.push(["H", "D", "Hotel → departure"]); }
  else { if (A && !isVenue(A.place)) steps.push(["A", "V", "Arrival → venue"]); if (D && !isVenue(D.place)) steps.push(["V", "D", "Venue → departure"]); }
  const used = new Set(), siteItems = [];
  steps.forEach(([f, t, label]) => {
    const x = localL.find((y) => !used.has(y.id) && kind[t](y.to_place) && (!y.from_place || kind[f](y.from_place)));
    if (x) { used.add(x.id); siteItems.push({ leg: x, step: label }); }
    else siteItems.push({ gap: { a: { ...P[f], site: true }, b: { ...P[t], site: true }, step: label, prev: f === "A" ? outL.at(-1) : null, next: t === "D" ? backL[0] : null,
      day: f === "A" ? null : t === "D" ? null : f === "H" ? first : last } });
  });
  localL.filter((y) => !used.has(y.id)).forEach((y) => siteItems.push({ leg: y }));
  const siteN = { dir: "site", items: siteItems, gaps: siteItems.filter((y) => y.gap).map((y) => y.gap), ok: !siteItems.some((y) => y.gap), hotel, hasHotel, same, venue, none: !!site.none, rmHotel };
  const stopDone = (s) => !!(s && s.layover && s.transport && s.visa && s.visa !== "check" && (s.layover !== "night" || s.stay));
  const stopAt = {};
  // escale : entre deux trajets (avion, train…) dans un pays qui n'est ni le départ ni l'arrivée
  const stopList = (ch) => { let i = 0; const res = [], tl = ch.moves.map((m, k) => [m, k]).filter(([m]) => F.TERM.has(m.mode));
    for (let j = 0; j < tl.length - 1; j++) { const [m, k] = tl[j], [n, k2] = tl[j + 1];
      if ([ch.from.c, ch.to.c].includes(m.to_country) || n.from_country !== m.to_country) continue;
      i++; const key = `${ch.dir}-${i}-${m.to_country}`, st = { dir: ch.dir, i, x: m.to_country, city: m.to_city || "", key, s: stops[key] || {}, from: m, next: n };
      const mid = ch.moves.slice(k + 1, k2).filter((y) => !F.TERM.has(y.mode));
      st.needHotel = st.s.layover === "night" && !!st.s.stay && st.s.stay !== "airport";
      st.toHotel = mid.find((y) => y.to_place && !F.samePlace(y.to_place, m.to_place)) || null;
      st.fromHotel = mid.find((y) => y !== st.toHotel && (!y.to_place || F.samePlace(y.to_place, n.from_place) || F.samePlace(y.to_place, m.to_place))) || null;
      st.hotelOk = !st.needHotel || !!(st.toHotel && st.fromHotel);
      st.done = stopDone(st.s) && st.hotelOk; stopAt[m.id] = st; res.push(st); }
    return res; };
  const sOut = stopList(out), sBack = stopList(back);
  const tp = roadmap.travel_paid, paidDoc = tp && docs.find((x) => x.id === tp.doc);
  const paid = mode !== "budget" || !!paidDoc;
  const proofsOk = all.every((x) => F.legOk(x));
  const routeOk = out.ok && back.ok && siteN.ok && proofsOk, stopsOk = [...sOut, ...sBack].every((x) => x.done);
  const sig = all.map((x) => `${x.id}:${x.doc_id || (x.own_means ? "own" : "")}:${x.dep || ""}:${x.arr || ""}`).sort().join(",") + "|" + retN.c + retN.city;
  const validated = !!(roadmap.travel_ok && roadmap.travel_ok.sig === sig && routeOk && stopsOk);
  const who = owner === "promoter" ? "the promoter" : "the artist";
  const step = !paid ? "payment" : !routeOk ? "tickets" : !stopsOk ? "stops" : !validated ? "validate" : "done";
  const nGap = out.gaps.length + back.gaps.length + siteN.gaps.length + [...sOut, ...sBack].reduce((n, x) => n + (x.needHotel ? !x.toHotel + !x.fromHotel : 0), 0);
  const label = { payment: "Waiting for the payment proof (transport budget)", tickets: nGap ? `${nGap} connection${nGap > 1 ? "s" : ""} missing` : "Tickets missing", stops: "Stopovers to settle", validate: "Trajets complete — to validate by Floriqa", done: "Validated ✓" }[step];
  return { intl, mode, owner, home, dest, ret: retN.c, startN, eventN, retN, out, back, site: siteN, sOut, sBack, stopAt, legs: all, paid, paidDoc, routeOk, stopsOk, sig, validated, step, label, who, means: tr.means || [], travelers: +tr.travelers || 1 };
};
window.Floriqa.countryEN = (c) => { try { return new Intl.DisplayNames(["en"], { type: "region" }).of(c) || c; } catch { return c; } };
// devine le dossier d'après le nom du fichier
window.Floriqa.docGuess = (name) => {
  const n = String(name || "").toLowerCase();
  if (/contra|contract|sign/.test(n)) return "contract";
  if (/virement|transfer|paiement|payment|receipt|re[cç]u|proof|preuve|bank|banque/.test(n)) return "payment";
  if (/ticket|billet|flight|vol|boarding|e-?ticket|train|itinerar/.test(n)) return "travel";
  if (/hotel|h[oô]tel|voucher|booking|reservation|airbnb|accommodation|h[eé]bergement/.test(n)) return "accommodation";
  return "other";
};
window.Floriqa.docOpen = async (path) => {
  const tab = window.open("about:blank", "_blank");
  const { data, error } = await window.Floriqa.sb.storage.from("floriqa-contracts").createSignedUrl(path, 600);
  if (error || !data?.signedUrl) { tab?.close(); return window.Floriqa.toast("This file can't be opened.", "err"); }
  const url = await window.Floriqa.viewUrl(data.signedUrl); if (tab) tab.location.href = url; else window.open(url, "_blank");
};
// carte « Booking files » : admin (edit) ou panel de l'artiste (lecture)
window.Floriqa.mountDocs = async (box, bookingId, { edit = false, onChange } = {}) => {
  if (!box) return;
  const { sb, esc, toast, fmtSize } = window.Floriqa;
  const { data: docs, error } = await sb.from("floriqa_booking_docs").select("*").eq("booking_id", bookingId).order("created_at", { ascending: false });
  if (error) { box.innerHTML = ""; return; }
  const by = {}; (docs || []).forEach((d) => (by[d.category] ||= []).push(d));
  const day = (x) => new Date(x).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
  box.innerHTML = `<div class="docs">
    <div class="toolbar" style="margin-bottom:.4rem"><h3 class="grow" style="margin:0">📁 Booking files</h3>
      ${edit ? `<label class="btn small">+ Add a document<input type="file" hidden data-up multiple></label>` : ""}</div>
    ${(docs || []).length ? window.Floriqa.DOC_CATS.filter(([k]) => by[k]).map(([k, l]) => `<div class="doc-cat"><div class="doc-cat-h">${l}</div>
      ${by[k].map((d) => { const ext = (String(d.name || d.path || "").match(/\.([a-z0-9]{2,4})$/i) || [, "file"])[1].toUpperCase();
        return `<div class="doc-row" data-id="${d.id}">
        <a href="#" class="doc-ico doc-open ${/PDF/.test(ext) ? "pdf" : /JPE?G|PNG|HEIC|WEBP|GIF/.test(ext) ? "img" : ""}" data-path="${esc(d.path)}" title="Open">${esc(ext.slice(0, 4))}</a>
        <div class="doc-main"><a href="#" class="doc-open doc-title" data-path="${esc(d.path)}">${esc(d.title)}</a>
          <div class="doc-meta" title="${esc(d.name || "")}">${[d.name ? esc(d.name) : "", d.size ? fmtSize(d.size) : "", day(d.created_at)].filter(Boolean).join(" · ")}</div></div>
        ${edit ? `<span class="doc-act"><button class="doc-btn" data-ren title="Rename / move">✎</button><button class="doc-btn del" data-del title="Remove from the files">✕</button></span>` : ""}</div>`; }).join("")}</div>`).join("")
      : `<p class="muted" style="margin:.2rem 0">${edit ? "No document yet. Save the attachments received in the conversation (signed contract, payment proofs, tickets, hotel voucher…) or add one here." : "No document yet."}</p>`}
  </div>`;
  const reload = () => { window.Floriqa.mountDocs(box, bookingId, { edit, onChange }); onChange && onChange(); window.dispatchEvent(new CustomEvent("floriqa-docs", { detail: bookingId })); };
  box.querySelectorAll(".doc-open").forEach((a) => a.onclick = (e) => { e.preventDefault(); window.Floriqa.docOpen(a.dataset.path); });
  if (!edit) return;
  box.querySelectorAll("[data-ren]").forEach((b) => b.onclick = async () => {
    const d = docs.find((x) => x.id === b.closest(".doc-row").dataset.id);
    const r = await window.Floriqa.docDialog({ title: d.title, category: d.category, heading: "Rename or move" }); if (!r) return; delete r._leg;
    const { error } = await sb.from("floriqa_booking_docs").update(r).eq("id", d.id);
    if (error) return toast("Error: " + error.message, "err"); reload();
  });
  box.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => {
    const d = docs.find((x) => x.id === b.closest(".doc-row").dataset.id);
    if (!confirm(`Remove “${d.title}” from the booking files?`)) return;
    const { error } = await sb.from("floriqa_booking_docs").delete().eq("id", d.id);
    if (error) return toast("Error: " + error.message, "err");
    if (d.path.startsWith("docs/")) await sb.storage.from("floriqa-contracts").remove([d.path]);
    reload();
  });
  const up = box.querySelector("[data-up]");
  if (up) up.onchange = async () => { await window.Floriqa.uploadDocs(bookingId, [...up.files]); reload(); };
};
// fichiers de l'ordinateur -> dossier du booking (titre, dossier, trajet pour un billet)
window.Floriqa.uploadDocs = async (bookingId, files, { category, lock = false, travel = null } = {}) => {
  const { sb, toast } = window.Floriqa; let n = 0; const added = []; window.Floriqa.uploadDocs.last = added;
  for (const f of files) {
    const ctx = window.Floriqa.travelCtx || {};
    const r = await window.Floriqa.docDialog({ title: f.name.replace(/\.[^.]+$/, ""), category: category || window.Floriqa.docGuess(f.name), lock, legs: ctx.bookingId === bookingId ? ctx.legs : null }); if (!r) continue;
    const { _leg, ...row } = r;
    const path = `docs/${bookingId}/${Date.now()}-${f.name.replace(/[^A-Za-z0-9._-]+/g, "_")}`;
    const { error: e1 } = await sb.storage.from("floriqa-contracts").upload(path, f, { contentType: f.type || "application/octet-stream" });
    if (e1) { toast("Upload failed: " + e1.message, "err"); continue; }
    const { data: d, error: e2 } = await sb.from("floriqa_booking_docs").insert({ booking_id: bookingId, ...row, path, name: f.name, size: f.size, type: f.type || null }).select().single();
    if (e2) toast("Error: " + e2.message, "err"); else { n++; added.push(d); if (_leg) await sb.from("floriqa_travel_legs").update({ doc_id: d.id, own_means: false }).eq("id", _leg); }
  }
  if (n) { toast("Saved in the booking files."); window.dispatchEvent(new CustomEvent("floriqa-docs", { detail: bookingId })); }
  return n;
};
// pièce jointe d'un message -> dossier du booking (même fichier, pas de copie)
window.Floriqa.saveAttachment = async (bookingId, att, messageId) => {
  const ctx = window.Floriqa.travelCtx || {}, legs = ctx.bookingId === bookingId ? ctx.legs : null;
  const r = await window.Floriqa.docDialog({ title: String(att.name || "").replace(/\.[^.]+$/, ""), category: window.Floriqa.docGuess(att.name), legs });
  if (!r) return false;
  const { _leg, ...row } = r;
  const { data: d, error } = await window.Floriqa.sb.from("floriqa_booking_docs").insert({ booking_id: bookingId, ...row, path: att.path, name: att.name, size: att.size || null, type: att.type || null, message_id: messageId || null }).select().single();
  if (error) { window.Floriqa.toast("Error: " + error.message, "err"); return false; }
  if (_leg) await window.Floriqa.sb.from("floriqa_travel_legs").update({ doc_id: d.id, own_means: false }).eq("id", _leg);
  window.Floriqa.toast("Saved in the booking files."); window.dispatchEvent(new CustomEvent("floriqa-docs", { detail: bookingId })); return true;
};

// ---------- press kit « studio » : dossiers en vignettes, fil d'Ariane ----------
window.Floriqa.pkFolderIcon = (name) => {
  const n = String(name || "").toLowerCase();
  return /legal|juridi/.test(n) ? "⚖️" : /9:16|vertical/.test(n) ? "📱" : /video|vidéo/.test(n) ? "🎬" : /recorded|set/.test(n) ? "🎧" : /music|musique|track/.test(n) ? "🎵"
    : /designer/.test(n) ? "🎨" : /photo/.test(n) ? "📸" : /presentation|bio/.test(n) ? "📝" : "📁";
};
window.Floriqa.pkFolderTile = (f, count, { acts = false, extra = "" } = {}) => {
  const esc = window.Floriqa.esc;
  return `<div class="pks-folder" data-folder="${esc(f.id)}" ${f.id && f.id !== "none" ? `data-drop="${esc(f.id)}"` : ""} title="Open the folder">
    <div class="pks-ico">${f.id === "none" ? "🗂️" : window.Floriqa.pkFolderIcon(f.name)}</div><div class="pks-fname">${esc(f.name)}</div>
    <div class="muted pks-count">${count} file${count === 1 ? "" : "s"}${extra}</div>
    ${acts ? `<div class="pks-acts"><button type="button" data-fren title="Rename">✎</button><button type="button" data-fdel title="Delete the folder">🗑</button></div>` : ""}</div>`;
};
window.Floriqa.pkCrumbs = (folderName, tools = "") => `<div class="pks-nav"><div class="pks-crumbs"><button type="button" class="pks-crumb ${folderName ? "" : "cur"}" data-crumb>🏠 Press kit</button>${folderName ? `<span class="sep">›</span><span class="pks-crumb cur">${window.Floriqa.esc(folderName)}</span>` : ""}</div><div class="pks-tools">${tools}${folderName ? `<div class="pks-view" role="group" aria-label="Display"><button type="button" data-pkview="grid" title="Grid" aria-label="Grid"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2h5v5H2zM9 2h5v5H9zM2 9h5v5H2zM9 9h5v5H9z"/></svg></button><button type="button" data-pkview="list" title="List (full names)" aria-label="List, full names"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 2.5h3v2H1zM6 2.5h9v2H6zM1 7h3v2H1zM6 7h9v2H6zM1 11.5h3v2H1zM6 11.5h9v2H6z"/></svg></button></div>` : ""}</div></div>`;
// vignettes ou liste (noms complets) : le choix est gardé dans ce navigateur, pour tous les press kits
(() => {
  const root = document.documentElement; try { root.classList.toggle("pk-list", localStorage.getItem("flq-pkview") === "list"); } catch {}
  document.addEventListener("click", (e) => { const b = e.target.closest?.("[data-pkview]"); if (!b) return; e.preventDefault(); root.classList.toggle("pk-list", b.dataset.pkview === "list"); try { localStorage.setItem("flq-pkview", b.dataset.pkview); } catch {} });
})();
window.Floriqa.pkPrev = (x) => {
  const esc = window.Floriqa.esc, img = x.category === "photo" || /\.(jpe?g|png|webp|heic|gif)$/i.test(x.name || ""), vid = x.category === "video" || /\.(mp4|mov|m4v|webm)$/i.test(x.name || "");
  return x.preview ? `<img src="${x.preview}" alt="">` : img ? `<img loading="lazy" data-sign="${esc(x.thumb_path || x.storage_path)}" alt="">`
    : vid && !x.preview_path && x.size_bytes > 40e6 ? `<span title="The light version is being prepared">🎬</span>` // l'original est trop lourd pour une vignette
    : vid && x.storage_path ? `<video muted loop playsinline preload="metadata" data-vsign="${esc(x.preview_path || x.storage_path)}"></video><i class="pkv-play">▶</i>`
    : `<span>${vid ? "🎬" : x.category === "audio" || /\.(mp3|wav|aiff?|flac|m4a)$/i.test(x.name || "") ? "🎵" : /\.pdf$/i.test(x.name || "") ? "📄" : "📎"}</span>`;
};

// vignettes vidéo : une image de la vidéo, et lecture sans le son quand la souris passe dessus
const pkVidUrls = new Map();
window.Floriqa.pkVideos = async (box, sign) => {
  const vs = [...box.querySelectorAll("video[data-vsign]")]; if (!vs.length) return;
  const need = [...new Set(vs.map((v) => v.dataset.vsign))].filter((p) => !(pkVidUrls.get(p)?.t > Date.now() - 45 * 60e3));
  if (need.length) { const u = await Promise.resolve(sign(need)).catch(() => []); need.forEach((p, i) => u?.[i] && pkVidUrls.set(p, { u: u[i], t: Date.now() })); }
  vs.forEach((v) => {
    const u = pkVidUrls.get(v.dataset.vsign)?.u, tile = v.closest(".pks-item"); if (!u) return;
    v.src = u + "#t=1";
    if (tile && matchMedia("(hover: hover)").matches) { tile.addEventListener("mouseenter", () => v.play().catch(() => {})); tile.addEventListener("mouseleave", () => v.pause()); }
  });
};

// ---------- fichiers des press kits : OVH Object Storage (chemins « ovh/… ») ou ancien stockage ----------
// même façon de s'en servir que sb.storage.from(...) ; les nouveaux fichiers vont chez OVH (pas de limite de 50 Mo)
// photos du press kit : petite vignette (600 px) + version d'aperçu (2000 px), faites dans le navigateur ; l'original reste pour le téléchargement
window.Floriqa.pkMakeLight = async (client, rec, source = null) => {
  if (!/\.(jpe?g|png|webp)$/i.test(rec.name || "") || !String(rec.storage_path).startsWith("ovh/")) return false;
  const store = window.Floriqa.pkStore(client);
  try {
    let blob = source;
    if (!blob) { const { data } = await store.createSignedUrl(rec.storage_path, 3600); if (!data?.signedUrl) return false; blob = await (await fetch(data.signedUrl)).blob(); }
    const bmp = await createImageBitmap(blob, { imageOrientation: "from-image" });
    const make = (max, q) => { const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
      return new Promise((r) => c.toBlob(r, "image/jpeg", q)); };
    const artist = rec.storage_path.split("/")[1], t = `ovh/${artist}/thumbs/${rec.id}.jpg`, p = `ovh/${artist}/previews/${rec.id}.jpg`;
    const [tb, pb] = [await make(600, .8), await make(2000, .85)];
    const e1 = (await store.upload(t, tb, { contentType: "image/jpeg" })).error, e2 = (await store.upload(p, pb, { contentType: "image/jpeg" })).error;
    if (e1 || e2) return false;
    const { error } = await client.from("floriqa_presskit_files").update({ thumb_path: t, preview_path: p }).eq("id", rec.id);
    if (!error) { rec.thumb_path = t; rec.preview_path = p; }
    return !error;
  } catch { return false; }
};
// en arrière-plan : les photos qui n'ont pas encore leurs versions légères (2 à la fois)
// téléchargement de fond : par petits morceaux, et jamais pendant que la personne travaille (clic, clavier, défilement, aperçu ouvert)
(() => {
  const F = window.Floriqa, CH = 4 * 1024 * 1024; let last = 0, cur = null;
  const touch = () => { last = Date.now(); cur?.abort(); cur = null; };
  ["pointerdown", "keydown", "wheel", "touchstart"].forEach((t) => addEventListener(t, touch, { capture: true, passive: true }));
  F.resting = () => Date.now() - last > 8000 && !document.querySelector(".pv-overlay") && ![...document.querySelectorAll("video, audio")].some((m) => !m.paused && !m.muted);
  F.politeBlob = async (url, onPart = () => {}) => {
    const parts = []; let at = 0, fails = 0;
    for (;;) {
      if (!F.resting()) { onPart(at, true); await new Promise((r) => setTimeout(r, 1000)); continue; }
      const c = cur = new AbortController();
      try {
        const r = await fetch(url, { headers: { Range: `bytes=${at}-${at + CH - 1}` }, signal: c.signal, priority: "low" });
        if (r.status === 416) break; if (!r.ok) throw Object.assign(new Error("read " + r.status), { stop: r.status < 500 });
        const b = await r.blob(); if (r.status === 200) return b; // serveur sans lecture par morceaux : tout est là
        parts.push(b); at += b.size; fails = 0; onPart(at, false); if (b.size < CH) break;
      } catch (e) { if (c.signal.aborted) continue; if (e.stop || ++fails > 5) throw e; await new Promise((r) => setTimeout(r, 2000 * fails)); }
    }
    cur = null; return new Blob(parts);
  };
})();
window.Floriqa.pkLightAll = async (client, files, onDone) => {
  const q = files.filter((f) => !f.thumb_path && /\.(jpe?g|png|webp)$/i.test(f.name || "") && String(f.storage_path).startsWith("ovh/") && !window.Floriqa._pkLightBusy?.has(f.id));
  window.Floriqa._pkLightBusy ||= new Set(); q.forEach((f) => window.Floriqa._pkLightBusy.add(f.id));
  const w = async () => { while (q.length) { const f = q.shift(); if (await window.Floriqa.pkMakeLight(client, f)) onDone && onDone(f); } };
  await Promise.all([w(), w()]);
};
// ---------- images légères des pages artistes (table floriqa_light) ----------
// chaque photo et chaque vidéo publiée a une petite image, montrée tout de suite ; la clé est le nom du fichier sans extension
window.Floriqa.lightKey = (u) => { let f = String(u || "").split("#")[0]; f = f.includes("?p=") ? f.split("?p=")[1] : f.split("?")[0]; try { f = decodeURIComponent(f); } catch {} return f.split("/").pop().replace(/\.[^.]+$/, ""); };
// couleur du fond d'une photo (bord droit, la plus présente) ; null si l'appareil n'a pas pu lire l'image
window.Floriqa.photoTone = (im) => {
  try {
    const n = 48, c = document.createElement("canvas"); c.width = c.height = n; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(im, 0, 0, n, n);
    const d = x.getImageData(0, 0, n, n).data, bins = {}; if (d[3] < 250 || d[d.length - 1] < 250) return null;
    for (let j = 0; j < n * .7; j++) for (let i = n - 9; i < n; i++) { const k = (j * n + i) * 4, b = bins[[d[k] >> 5, d[k + 1] >> 5, d[k + 2] >> 5]] ||= [0, 0, 0, 0]; b[0]++; b[1] += d[k]; b[2] += d[k + 1]; b[3] += d[k + 2]; }
    const b = Object.values(bins).sort((p, q) => q[0] - p[0])[0], o = b.slice(1).map((v) => Math.round(v / b[0]));
    return o.some((v) => v) ? o : null; // noir absolu partout : lecture vide
  } catch { return null; }
};
// crée celles qui manquent, retire celles qui ne servent plus (super admin, en arrière-plan)
window.Floriqa.lightAll = async (client) => {
  const F = window.Floriqa; if (F._lightBusy) return (F._lightAgain = true); F._lightBusy = true;
  try {
    const [{ data: ar }, { data: lt }] = await Promise.all([client.from("floriqa_artists").select("published, photo_url, card_url, floriqa_artist_photos(url), floriqa_videos(video_url)"), client.from("floriqa_light").select("key, url, rgb")]);
    if (!ar?.length || !lt) return;
    const want = (a) => [...[a.photo_url || a.card_url].filter(Boolean).map((u) => [u, 1400]), ...a.floriqa_artist_photos.map((x) => [x.url, 1200]), ...a.floriqa_videos.map((x) => [x.video_url, 960, true])];
    const has = new Set(lt.map((x) => x.key)), used = new Set(ar.flatMap(want).map(([u]) => F.lightKey(u))), pub = client.storage.from("floriqa-public"), store = F.pkStore(client);
    for (const x of lt.filter((y) => !used.has(y.key))) { if (!(await client.from("floriqa_light").delete().eq("key", x.key)).error && x.url.includes("/floriqa-public/light/")) await pub.remove([decodeURIComponent(x.url.split("/floriqa-public/")[1])]); }
    // la couleur de chaque artiste est gardée avec sa photo : la même sur tous les appareils
    for (const a of ar) { const k = F.lightKey(a.photo_url || a.card_url), l = lt.find((x) => x.key === k); if (!l || l.rgb) continue;
      try { const rgb = F.photoTone(await createImageBitmap(await (await fetch(l.url)).blob())); if (rgb) await client.from("floriqa_light").update({ rgb }).eq("key", k); } catch {} }
    for (const [u, max, film] of ar.filter((a) => a.published).flatMap(want)) {
      const key = F.lightKey(u); if (!key || has.has(key)) continue; has.add(key);
      try {
        const pk = F.pkPathOf(u), src = pk ? (await store.createSignedUrl(pk, 3600)).data?.signedUrl : F.media(u); if (!src) continue;
        let im, w, h;
        if (film) { im = Object.assign(document.createElement("video"), { crossOrigin: "anonymous", muted: true, playsInline: true, preload: "auto" });
          await new Promise((ok, no) => { const t = setTimeout(() => no(new Error("timeout")), 40000); im.onerror = no; im.onloadeddata = () => { im.currentTime = Math.min(1, (im.duration || 2) / 2); }; im.onseeked = () => { clearTimeout(t); ok(); }; im.src = src; im.load(); });
          w = im.videoWidth; h = im.videoHeight; }
        else { im = await createImageBitmap(await (await fetch(src)).blob(), { imageOrientation: "from-image" }); w = im.width; h = im.height; }
        const k = Math.min(1, max / Math.max(w, h)), c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
        const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); if (film) { im.removeAttribute("src"); im.load(); }
        const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", film ? .74 : .8)); if (!blob) continue;
        const path = `light/${key.replace(/[^A-Za-z0-9._-]+/g, "_")}.jpg`;
        const sent = await pub.upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" }); if (sent.error && !/exists|duplicate/i.test(sent.error.message || "")) { console.warn("light image", path, sent.error); continue; }
        await client.from("floriqa_light").upsert({ key, url: pub.getPublicUrl(path).data.publicUrl, w: c.width, h: c.height, ...(film ? {} : { rgb: F.photoTone(c) }) });
      } catch {} // la page montre alors le fichier d'origine
    }
  } finally { F._lightBusy = false; if (F._lightAgain) { F._lightAgain = false; F.lightAll(client); } }
};
// lien public d'un fichier du press kit, pour l'afficher sur une page artiste sans le recopier :
// la fonction floriqa-pk redirige vers le fichier chez OVH tant qu'il est utilisé sur une page publiée ou une demande en attente
window.Floriqa.pkPublic = (path) => `${window.FLORIQA_CONFIG.supabaseUrl}/functions/v1/floriqa-pk?p=${encodeURI(path)}`;
window.Floriqa.pkPathOf = (u) => { const m = /\/functions\/v1\/floriqa-pk\?p=(.+)$/.exec(String(u || "")); try { return m ? decodeURI(m[1]) : null; } catch { return null; } };
// gros fichier d'une page artiste (plus de 45 Mo) : envoyé chez OVH, sans limite de taille, puis affiché par lien public
// envoi vers le stockage public avec suivi de la progression : renvoie { url } ou { error }
window.Floriqa.putPublic = async (client, bucket, path, file, onProgress) => {
  const cfg = window.FLORIQA_CONFIG, { data } = await client.auth.getSession();
  return new Promise((res) => {
    const x = new XMLHttpRequest();
    x.open("POST", `${cfg.supabaseUrl}/storage/v1/object/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`);
    x.setRequestHeader("apikey", cfg.supabaseKey); x.setRequestHeader("Authorization", `Bearer ${data?.session?.access_token || cfg.supabaseKey}`);
    x.setRequestHeader("x-upsert", "false");
    x.upload.onprogress = (e) => onProgress && onProgress(e.loaded);
    x.onerror = () => res({ error: "connection lost" });
    x.onload = () => { if (x.status < 300) return res({ url: client.storage.from(bucket).getPublicUrl(path).data.publicUrl });
      let m = `error ${x.status}`; try { m = JSON.parse(x.responseText).message || m; } catch {} res({ error: m }); };
    const fd = new FormData(); fd.append("cacheControl", "3600"); fd.append("", file); x.send(fd); // même envoi que supabase-js
  });
};
// fenêtre de progression (la même que dans le press kit) : envoie les fichiers 3 par 3, renvoie les liens dans l'ordre des fichiers (null si échec)
// send(file, onProgress) -> lien, ou lève une erreur
window.Floriqa.uploadMany = async (title, files, send) => {
  const esc = window.Floriqa.esc, $ = (s) => w.querySelector(s), mb = (n) => n >= 1073741824 ? (n / 1073741824).toFixed(2) + " GB" : n >= 10485760 ? Math.round(n / 1048576) + " MB" : (n / 1048576).toFixed(1) + " MB";
  const total = files.reduce((t, f) => t + f.size, 0) || 1, sent = files.map(() => 0), out = files.map(() => null), failed = [], state = [], current = new Set(), t0 = Date.now();
  const w = document.createElement("div"); w.className = "up-panel uq";
  w.innerHTML = `<div class="up-h"><b>${esc(title)}</b><span class="up-pct">0 %</span></div><div class="up-bar"><i></i></div><div class="up-line muted"></div><div class="uq-list">${files.map((f, i) => `<div class="uq-f wait" data-i="${i}"><div class="uq-t"><span class="uq-n" title="${esc(f.name)}">${esc(f.name)}</span><b>0 %</b></div><div class="uq-b"><i></i></div><div class="uq-s">Waiting · ${mb(f.size)}</div></div>`).join("")}</div><p class="up-warn">Keep this tab open until the end.</p>`;
  window.Floriqa.dock(w, "page");
  const stay = (e) => { e.preventDefault(); e.returnValue = ""; }; addEventListener("beforeunload", stay);
  let done = 0, next = 0;
  const paint = () => {
    const b = Math.min(total, sent.reduce((t, x) => t + x, 0)), p = Math.floor(b / total * 100), secs = (Date.now() - t0) / 1000, eta = b > 0 && secs > 5 && b < total ? Math.round((total - b) / (b / secs) / 60) : null;
    $(".up-pct").textContent = p + " %"; $(".up-bar i").style.width = p + "%";
    $(".up-line").textContent = `${done} of ${files.length} file${files.length > 1 ? "s" : ""} · ${mb(b)} of ${mb(total)}${eta != null ? ` · about ${eta < 1 ? "1 min" : eta + " min"} left` : ""}`;
    w.querySelectorAll(".uq-f").forEach((e, i) => { const f = files[i], on = current.has(i), st = state[i] || (on ? "send" : "wait"), q = st === "done" ? 100 : Math.min(99, Math.floor(sent[i] / (f.size || 1) * 100)); e.className = `uq-f ${st}`; e.querySelector("b").textContent = st === "done" ? "✓" : q + " %"; e.querySelector("i").style.width = q + "%"; e.querySelector(".uq-s").textContent = st === "done" ? mb(f.size) : st === "error" ? "Failed" : on ? (q >= 99 ? "Finishing…" : `${mb(sent[i])} of ${mb(f.size)}`) : `Waiting · ${mb(f.size)}`; });
  };
  paint();
  const worker = async () => { while (next < files.length) {
    const i = next++, f = files[i]; current.add(i); paint();
    try { out[i] = await send(f, (n) => { sent[i] = Math.min(n, f.size); paint(); }); if (!out[i]) throw new Error("not sent"); state[i] = "done"; } catch (e) { state[i] = "error"; failed.push(`${f.name} (${e.message || e})`); }
    current.delete(i); done++; sent[i] = f.size; paint();
  } };
  await Promise.all([worker(), worker(), worker()]);
  removeEventListener("beforeunload", stay); $(".up-warn").remove();
  const ok = files.length - failed.length;
  $(".up-h b").textContent = failed.length ? `Done — ${ok} of ${files.length} files uploaded` : `✓ Done — ${ok} file${ok > 1 ? "s" : ""} uploaded`;
  if (failed.length) $(".up-line").textContent = `Failed (${failed.length}): ${failed.join(", ")}`;
  const c = document.createElement("button"); c.type = "button"; c.className = "btn small"; c.textContent = "Close"; c.onclick = () => w.remove(); w.appendChild(c);
  if (!failed.length) setTimeout(() => w.remove(), 6000);
  return out;
};
window.Floriqa.pageUploadBig = async (client, artistId, file, dir, onProgress) => {
  const safe = file.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_").slice(-80);
  const path = `ovh/${artistId}/${dir}/page-${Date.now()}-${safe}`, mb = (n) => Math.round(n / 1048576);
  let last = 0;
  const { error } = await window.Floriqa.pkStore(client).upload(path, file, { contentType: file.type || undefined,
    onProgress: (n) => { if (onProgress) return onProgress(n); const p = Math.floor((n / file.size) * 10); if (p > last) { last = p; window.Floriqa.toast(`Uploading "${file.name}"… ${mb(n)} / ${mb(file.size)} MB`); } } });
  if (error) { if (onProgress) throw error; window.Floriqa.toast("Upload failed: " + error.message, "err"); return null; }
  return window.Floriqa.pkPublic(path);
};
window.Floriqa.pkStore = (client) => {
  const sup = () => client.storage.from("floriqa-presskit"), isO = (p) => String(p || "").startsWith("ovh/");
  const fn = async (body) => { const { data, error } = await client.functions.invoke("floriqa-pk", { body }); if (error) throw error; return data || {}; };
  const nameOf = (p) => String(p).split("/").pop().replace(/^[0-9a-f-]{36}-/, "");
  return {
    async createSignedUrls(paths, exp = 3600) {
      const out = paths.map(() => null), oi = [], si = [];
      paths.forEach((p, i) => (isO(p) ? oi : si).push(i));
      if (si.length) { const { data } = await sup().createSignedUrls(si.map((i) => paths[i]), exp); (data || []).forEach((d, k) => { out[si[k]] = d?.signedUrl || null; }); }
      // liens OVH valables au moins 12 h : une page ou une vidéo laissée ouverte continue de marcher
      if (oi.length) try { const r = await fn({ action: "sign", items: oi.map((i) => ({ path: paths[i], expires: Math.max(exp, 43200) })) }); (r.urls || []).forEach((u, k) => { out[oi[k]] = u; }); } catch {}
      return { data: out.map((u) => ({ signedUrl: u })), error: null };
    },
    async createSignedUrl(path, exp = 600, opts = {}) {
      if (!isO(path)) return sup().createSignedUrl(path, exp, opts);
      try {
        const r = await fn({ action: "sign", items: [{ path, expires: Math.max(exp, 43200), download: opts.download ? (opts.download === true ? nameOf(path) : opts.download) : null }] });
        return r.urls?.[0] ? { data: { signedUrl: r.urls[0] }, error: null } : { data: null, error: { message: "Not allowed" } };
      } catch (e) { return { data: null, error: e }; }
    },
    // envoi direct du navigateur vers OVH ; onProgress(octets envoyés) pour les grosses vidéos
    async upload(path, file, opts = {}) {
      if (!isO(path)) return sup().upload(path, file, opts);
      let url; try { url = (await fn({ action: "put", path })).url; } catch (e) { return { error: { message: e?.message || "Not allowed" } }; }
      if (!url) return { error: { message: "Not allowed" } };
      return new Promise((res) => {
        const x = new XMLHttpRequest(); x.open("PUT", url);
        if (opts.contentType) x.setRequestHeader("Content-Type", opts.contentType);
        x.upload.onprogress = (e) => opts.onProgress && opts.onProgress(e.loaded);
        x.onload = () => res(x.status >= 200 && x.status < 300 ? { error: null } : { error: { message: `Upload refused (${x.status})` } });
        x.onerror = () => res({ error: { message: "Network error during upload" } });
        x.send(file);
      });
    },
    async remove(paths) {
      const o = paths.filter(isO), s = paths.filter((p) => !isO(p));
      if (s.length) await sup().remove(s);
      if (o.length) try { await fn({ action: "del", paths: o }); } catch {}
      return { error: null };
    },
    // par morceaux : une coupure ne fait reprendre que le morceau en cours, et les envois laissent passer
    async download(path, { onPart = () => {}, limit = 0 } = {}) {
      if (!isO(path)) return sup().download(path);
      const F = window.Floriqa, CH = 2 * 1024 * 1024, end = limit ? Date.now() + limit : Infinity, parts = []; let url = null, at = 0, fails = 0, type = "";
      F.holdUploads = (F.holdUploads || 0) + 1;
      try {
        for (;;) {
          const left = end - Date.now(); if (left <= 0) return { data: null, error: { message: "slow" } };
          const c = new AbortController(), t = setTimeout(() => c.abort(), Math.min(left, 30000));
          try {
            if (!url) { const { data, error } = await this.createSignedUrl(path, 600); if (error || !data) throw error || new Error("Not allowed"); url = data.signedUrl; }
            const r = await fetch(url, { headers: { Range: `bytes=${at}-${at + CH - 1}` }, signal: c.signal });
            if (r.status === 416) break; if (!r.ok) { url = null; throw new Error(String(r.status)); }
            type = r.headers.get("Content-Type") || type; const b = await r.blob(); if (r.status === 200) return { data: b, error: null };
            parts.push(b); at += b.size; fails = 0; onPart(at); if (b.size < CH) break;
          } catch (e) { if (++fails > 5) return { data: null, error: e }; await new Promise((r) => setTimeout(r, Math.min(600 * fails, Math.max(0, end - Date.now())))); }
          finally { clearTimeout(t); }
        }
        return at ? { data: new Blob(parts, { type }), error: null } : { data: null, error: { message: "empty" } };
      } finally { F.holdUploads--; }
    },
  };
};
// un fichier du press kit, pour le recadrer ou le mettre sur la page. Photo trop lente à venir : sa version de 2000 px prend le relais
window.Floriqa.pkGet = async (store, x) => {
  const F = window.Floriqa, img = /\.(jpe?g|png|webp)$/i.test(x.name || ""), spare = img && x.preview_path; let told = 0;
  const onPart = (n) => { if (x.size_bytes > 3e6 && Date.now() - told > 900 && n < x.size_bytes) { told = Date.now(); F.toast(`Loading "${x.name}"… ${Math.round(n / x.size_bytes * 100)} %`); } };
  let { data } = await store.download(x.storage_path, { onPart, limit: spare ? 25000 : 0 });
  if (!data && spare) ({ data } = await store.download(x.preview_path, { limit: 60000 }));
  if (!data) { F.toast(`Could not load "${x.name}". Check your connection and try again.`, "err"); return null; }
  return new File([data], x.name, { type: data.type || (img ? "image/jpeg" : "") });
};
window.Floriqa.PK_MAX = 5 * 1024 * 1024 * 1024; // 5 Go par fichier

// ---------- aperçu d'un fichier dans la page (photo, vidéo, musique, PDF) ----------
// Floriqa.preview(url, name, { download }) pour un seul fichier, ou
// Floriqa.previewList(items, index, getUrls) pour naviguer : ‹ › précédent / suivant, ⤓ télécharger, ✕ / Échap pour fermer
window.Floriqa.preview = (url, name = "", { download = null } = {}) =>
  window.Floriqa.previewList([{ name }], 0, async () => ({ url, download }));
window.Floriqa.previewList = (items, index, getUrls) => {
  const esc = window.Floriqa.esc;
  const kindOf = (n) => (n = String(n).toLowerCase(), /\.(jpe?g|png|webp|gif|heic)$/.test(n) ? "img" : /\.(mp4|mov|m4v|webm)$/.test(n) ? "video" : /\.(mp3|wav|aiff?|flac|m4a)$/.test(n) ? "audio" : /\.pdf$/.test(n) ? "pdf" : "other");
  const w = document.createElement("div"); w.className = "pv-overlay";
  // les flèches sont juste à côté du fichier affiché
  w.innerHTML = `<div class="pv-body"><button class="pv-nav pv-prev" type="button" title="Previous (←)">‹</button><div class="pv-media"></div><button class="pv-nav pv-next" type="button" title="Next (→)">›</button></div>
    <div class="pv-bar"><span class="pv-name"></span><span class="pv-count"></span><span class="pv-grow"></span>
      <a class="btn small pv-dl" download>⤓ Download</a><button class="btn small pv-close" type="button" title="Close (Esc)">✕ Close</button></div>`;
  const body = w.querySelector(".pv-media"), many = items.length > 1;
  w.querySelectorAll(".pv-nav").forEach((b) => (b.hidden = !many));
  let i = index, token = 0;
  // liens et lecteurs gardés en mémoire : les 2 fichiers suivants (et le précédent) se préchargent pour éviter l'attente
  const urls = new Map(), els = new Map(), heavy = (x) => !x.preview_path && x.size_bytes > 40e6;
  const urlOf = (j) => { if (!urls.has(j)) urls.set(j, Promise.resolve(getUrls(items[j])).catch(() => null)); return urls.get(j); };
  const make = (k, url) => {
    if (k === "img") { const e = new Image(); window.Floriqa.viewUrl(url).then((x) => { e.src = x; }); return e; }
    const e = document.createElement(k); e.src = url; e.controls = true; e.preload = "auto"; if (k === "video") e.playsInline = true; e.load(); return e;
  };
  const elOf = async (j) => {
    if (els.has(j)) return els.get(j);
    const u = await urlOf(j), k = kindOf(items[j].name);
    if (!u?.url || !["img", "video", "audio"].includes(k)) return null;
    if (!els.has(j)) els.set(j, make(k, u.url));
    return els.get(j);
  };
  const keep = (j) => { const n = items.length; return [0, 1, 2, -1].some((d) => (i + d + n) % n === j); };
  // attend qu'un fichier soit assez chargé pour être lu sans coupure (ou 25 s max)
  const ready = (e, my) => new Promise((res) => {
    if (!e || (e.tagName === "IMG" ? e.complete : e.readyState >= 4)) return res();
    const done = () => { clearTimeout(t); e.removeEventListener("canplaythrough", done); e.removeEventListener("load", done); e.removeEventListener("error", done); res(); };
    const t = setTimeout(done, 25000);
    e.addEventListener(e.tagName === "IMG" ? "load" : "canplaythrough", done); e.addEventListener("error", done);
  });
  // préchargement un par un, seulement quand le fichier regardé est prêt : il garde toute la connexion
  const prefetch = async (my) => {
    for (const [j, e] of els) if (!keep(j)) { e.pause?.(); e.removeAttribute("src"); e.load?.(); els.delete(j); }
    if (!many) return;
    for (const d of [1, 2]) {
      if (my !== token) return;
      if (heavy(items[(i + d) % items.length])) continue;
      const e = await elOf((i + d) % items.length);
      if (my !== token) return;
      await ready(e);
    }
  };
  const show = async () => {
    const it = items[i], my = ++token, k = kindOf(it.name);
    w.querySelector(".pv-name").textContent = it.name || "";
    w.querySelector(".pv-count").textContent = [many ? `${i + 1} / ${items.length}` : "", heavy(it) ? `original, ${Math.round(it.size_bytes / 1e6)} MB: slow to start` : ""].filter(Boolean).join(" · ");
    body.querySelectorAll("video,audio").forEach((m) => { m.pause(); });
    if (!els.has(i)) body.innerHTML = `<p class="muted">Loading…</p>`;
    const u = await urlOf(i); if (my !== token) return;
    const dl = w.querySelector(".pv-dl"); dl.hidden = !u?.download; if (u?.download) dl.href = u.download;
    if (!u?.url) { body.innerHTML = `<p>Could not open this file.</p>`; return; }
    const e = await elOf(i); if (my !== token) return;
    body.innerHTML = "";
    if (e) { body.appendChild(e); if (k !== "img") { try { e.currentTime = 0; } catch {} e.play?.().catch(() => {}); } }
    else body.innerHTML = k === "pdf" ? `<iframe src="${esc(u.url)}"></iframe>` : `<p>No preview for this file.<br><a class="btn" href="${esc(u.download || u.url)}">⤓ Download</a></p>`;
    await ready(e); if (my !== token || (e && e.tagName !== "IMG" && e.readyState < 4)) return; // encore en chargement : il garde toute la connexion
    prefetch(my);
  };
  const go = (d) => { if (!many) return; i = (i + d + items.length) % items.length; show(); };
  const close = () => { token++; for (const e of els.values()) { e.pause?.(); e.removeAttribute("src"); e.load?.(); } els.clear(); w.remove(); document.removeEventListener("keydown", key); };
  const key = (e) => { if (e.key === "Escape") close(); else if (e.key === "ArrowLeft") go(-1); else if (e.key === "ArrowRight") go(1); };
  w.querySelector(".pv-prev").onclick = () => go(-1); w.querySelector(".pv-next").onclick = () => go(1);
  w.querySelector(".pv-close").onclick = close;
  w.addEventListener("click", (e) => { if (e.target === w || e.target === body || e.target.classList.contains("pv-body")) close(); });
  document.addEventListener("keydown", key);
  document.body.appendChild(w); show();
};

// ---------- listes de pays et de villes : partout la même liste, avec zone de recherche et drapeaux ----------
// Toute <select> de pays (codes ISO ou noms de pays) ou de ville, et tout champ avec une liste de suggestions (pays / ville),
// est remplacé à l'écran par le même sélecteur ; la <select> d'origine reste la valeur (formulaires et code inchangés).
(() => {
  const F = window.Floriqa, esc = F.esc;
  const ISO = "AF AX AL DZ AS AD AO AI AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BA BW BR BN BG BF BI CV KH CM CA KY CF TD CL CN CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FO FJ FI FR GF PF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI XK KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG MK NO OM PK PW PS PA PG PY PE PH PL PT PR QA RE RO RU RW BL KN LC MF PM VC WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA KR SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM TC TV UG UA AE GB US UY UZ VU VA VE VN VG VI YE ZM ZW".split(" ");
  const norm = (x) => String(x || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  // nom de pays (anglais ou français) ou code -> code
  const byName = new Map();
  try { const en = new Intl.DisplayNames(["en"], { type: "region" }), fr = new Intl.DisplayNames(["fr"], { type: "region" });
    ISO.forEach((c) => { byName.set(norm(c), c); byName.set(norm(en.of(c)), c); byName.set(norm(fr.of(c)), c); });
    [["usa", "US"], ["uk", "GB"], ["england", "GB"], ["angleterre", "GB"], ["etats-unis", "US"], ["pays-bas", "NL"], ["holland", "NL"], ["emirats arabes unis", "AE"], ["uae", "AE"]].forEach(([k, c]) => byName.set(k, c));
  } catch {}
  const codeOf = (v) => { const s = String(v || "").trim(); return /^[A-Z]{2}$/.test(s) && ISO.includes(s) ? s : byName.get(norm(s)) || ""; };
  F.countryCode = codeOf;
  const isCountrySel = (sel) => { const o = [...sel.options].filter((x) => x.value); if (o.length < 5) return false;
    return o.filter((x) => codeOf(x.value) || codeOf(x.textContent)).length / o.length > .8; };
  const isCitySel = (sel) => /city|ville/i.test(`${sel.name} ${sel.id}`) || /all cities|toutes les villes/i.test(sel.options[0]?.textContent || "");
  let pop = null;
  const closePop = () => { if (pop) { pop.remove(); pop = null; } };
  document.addEventListener("mousedown", (e) => { if (pop && !e.target.closest(".fq-pop, .fq-pick")) closePop(); }, true);
  document.addEventListener("keydown", (e) => { if (pop && e.key === "Escape") { e.stopPropagation(); closePop(); } }, true);
  window.addEventListener("resize", closePop);
  // la liste (popup) : zone de recherche en haut, puis les choix (drapeau pour les pays)
  const openList = (anchor, items, { country, current, onPick, placeholder, free }) => {
    closePop();
    pop = document.createElement("div"); pop.className = "fq-pop";
    pop.innerHTML = `<input type="text" class="fq-q" placeholder="${esc(placeholder)}" autocomplete="off"><div class="fq-list"></div>`;
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect(), H = Math.min(340, window.innerHeight - 24);
    pop.style.minWidth = Math.max(240, r.width) + "px"; pop.style.left = Math.min(r.left, window.innerWidth - Math.max(240, r.width) - 8) + "px";
    const below = window.innerHeight - r.bottom > H || r.top < H;
    pop.style.top = (below ? r.bottom + 4 : Math.max(8, r.top - H - 4)) + "px";
    const q = pop.querySelector(".fq-q"), box = pop.querySelector(".fq-list");
    const render = () => { const t = norm(q.value);
      const hits = items.filter((x) => !t || norm(x.label).includes(t) || (x.code && norm(x.code) === t) || (x.alt && norm(x.alt).includes(t)));
      const extra = free && q.value.trim() && !items.some((x) => norm(x.label) === t) ? `<button type="button" data-free>＋ “${esc(q.value.trim())}”</button>` : "";
      box.innerHTML = hits.slice(0, 400).map((x, i) => !x.label ? "" : `<button type="button" data-i="${items.indexOf(x)}" class="${x.value === current ? "on" : ""}">${country ? `<span class="fq-flag">${x.code ? F.flag(x.code) : "🌍"}</span>` : ""}<span>${esc(x.label)}</span></button>`).join("") + extra
        || `<p class="fq-none">${country ? "No country found" : "No city found"}</p>`; };
    render();
    q.addEventListener("input", render);
    q.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); box.querySelector("button")?.click(); } });
    box.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return;
      const v = b.hasAttribute("data-free") ? { value: q.value.trim(), label: q.value.trim() } : items[+b.dataset.i]; closePop(); onPick(v); });
    setTimeout(() => { q.focus(); box.querySelector(".on")?.scrollIntoView({ block: "center" }); }, 0);
  };
  // 1) <select> de pays ou de ville
  const enhanceSelect = (sel) => {
    if (sel._fq || sel.multiple) return; const generic = sel.dataset.fq === "list";
    const country = !generic && isCountrySel(sel), city = !country && !generic && isCitySel(sel); if (!country && !city && !generic) return;
    // déjà habillée par l'ancienne liste (searchSelect) : on la retire pour ne garder qu'un seul champ, celui de la plateforme
    if (sel._ss && sel.parentNode?.classList.contains("ss")) { const w = sel.parentNode; w.parentNode.insertBefore(sel, w); w.remove(); sel.classList.remove("ss-native"); sel.removeAttribute("aria-hidden"); sel.tabIndex = 0; }
    sel._fq = true; sel.classList.add("fq-native");
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "fq-pick"; sel.after(btn);
    if (sel.style.maxWidth) btn.style.maxWidth = sel.style.maxWidth; if (sel.style.width) btn.style.width = sel.style.width;
    const enName = (c) => { try { return new Intl.DisplayNames(["en"], { type: "region" }).of(c); } catch { return c; } };
    const items = () => [...sel.options].map((o) => { const code = country ? codeOf(o.value) || codeOf(o.textContent) : "";
      let label = o.textContent.replace(/^\s*[\u{1F1E6}-\u{1F1FF}]{2}\s*/u, "").trim();
      if (country && code && (/^[A-Z]{2}$/.test(label) || !label)) label = enName(code);
      if (!o.value && /^[—–-]*$/.test(label)) label = "";
      return { value: o.value, label, code, alt: code ? enName(code) : "" }; });
    const paint = () => { const o = sel.options[sel.selectedIndex], it = o ? items()[sel.selectedIndex] : null;
      btn.disabled = sel.disabled; btn.title = sel.title || "";
      btn.innerHTML = `${country && it?.code ? `<span class="fq-flag">${F.flag(it.code)}</span>` : country ? `<span class="fq-flag">🌍</span>` : ""}<span class="fq-lbl ${it && it.value ? "" : "fq-ph"}">${esc(it?.label || sel.dataset.fqPh || (country ? "Country" : "City"))}</span><span class="fq-caret">▾</span>`; sel._fqv = sel.value; };
    paint(); sel._fqPaint = paint;
    sel.addEventListener("change", paint);
    new MutationObserver(paint).observe(sel, { childList: true, attributes: true, attributeFilter: ["disabled"] });
    btn.onclick = () => openList(btn, items().filter((x) => x.value || !country || sel.options.length < 3 || true), { country, current: sel.value, placeholder: sel.dataset.fqSearch || (country ? "Search a country…" : "Search a city…"),
      onPick: (v) => { if (sel.value === v.value) return; sel.value = v.value; paint(); sel.dispatchEvent(new Event("input", { bubbles: true })); sel.dispatchEvent(new Event("change", { bubbles: true })); } });
  };
  // 2) champ texte avec une liste de suggestions (datalist) de pays ou de villes ; plusieurs pays séparés par des virgules possibles
  const enhanceInput = (inp) => {
    if (inp._fq) return; const dl = inp.list || document.getElementById(inp.getAttribute("list") || ""); if (!dl) return;
    const opts = () => [...dl.options].map((o) => o.value).filter(Boolean);
    const sample = opts(), country = sample.length >= 5 && sample.filter((v) => codeOf(v)).length / sample.length > .8;
    const city = !country && (/city|ville|rtc-/i.test(`${inp.name} ${inp.id} ${dl.id} ${inp.dataset.endcity !== undefined ? "city" : ""}`) || inp.hasAttribute("data-endcity"));
    if (!country && !city) return;
    inp._fq = true; const listId = dl.id; inp.removeAttribute("list"); inp.classList.add("fq-input"); inp.setAttribute("autocomplete", "off");
    const multi = country && /nat|,/i.test(`${inp.name} ${inp.placeholder} ${inp.closest("label")?.textContent || ""}`) && /comma|virgule|nationalit/i.test(inp.closest("label")?.textContent || inp.placeholder || "");
    const show = (e) => { if (inp.disabled || inp.readOnly) return;
      const src = document.getElementById(listId) || dl, list = [...src.options].map((o) => o.value).filter(Boolean);
      const items = list.map((v) => ({ value: v, label: v, code: country ? codeOf(v) : "" }));
      openList(inp, items, { country, current: multi ? "" : inp.value, free: !country, placeholder: country ? "Search a country…" : "Search a city…",
        onPick: (v) => { if (multi) { const parts = inp.value.split(",").map((x) => x.trim()).filter(Boolean); if (!parts.includes(v.value)) parts.push(v.value); inp.value = parts.join(", "); }
          else inp.value = v.value;
          inp.dispatchEvent(new Event("input", { bubbles: true })); inp.dispatchEvent(new Event("change", { bubbles: true })); } }); };
    inp.addEventListener("click", show);
    inp.addEventListener("keydown", (e) => { if (e.key === "ArrowDown") { e.preventDefault(); show(); } });
    // petit bouton de liste à droite du champ
    const b = document.createElement("button"); b.type = "button"; b.className = "fq-open"; b.title = country ? "Choose from the list" : "Choose a city from the list"; b.textContent = "▾"; b.onclick = show; inp.after(b);
  };
  // 3) heures : grille d'heures puis de minutes (un clic chacune), ou saisie directe « 2230 » -> 22:30 ; la valeur reste « HH:MM »
  const enhanceTime = (inp) => {
    if (inp._fq) return; inp._fq = true;
    inp.type = "text"; inp.inputMode = "numeric"; inp.placeholder = inp.placeholder || "--:--"; inp.setAttribute("autocomplete", "off"); inp.maxLength = 5; inp.classList.add("fq-time");
    const fix = () => { const d = inp.value.replace(/\D/g, "").slice(0, 4); if (!d) { inp.value = ""; return; }
      const h = d.length <= 2 ? +d : +d.slice(0, d.length - 2), m = d.length <= 2 ? 0 : +d.slice(-2);
      inp.value = h < 24 && m < 60 ? `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}` : ""; };
    inp.addEventListener("blur", () => { const v = inp.value; fix(); if (v !== inp.value) inp.dispatchEvent(new Event("change", { bubbles: true })); });
    const open = () => { if (inp.disabled || inp.readOnly) return; closePop();
      pop = document.createElement("div"); pop.className = "fq-pop fq-tpop"; document.body.appendChild(pop);
      const r = inp.getBoundingClientRect(); pop.style.left = Math.min(r.left, window.innerWidth - 330) + "px";
      const H = 300, below = window.innerHeight - r.bottom > H || r.top < H; pop.style.top = (below ? r.bottom + 4 : r.top - H - 4) + "px";
      let [h, m] = (inp.value.match(/^(\d{2}):(\d{2})$/) || [, "", ""]).slice(1);
      // data-min="HH:MM" : seules les heures après celle-ci sont possibles (ex. arrivée le même jour après le départ)
      // data-min (strictement après, ou à partir de si data-min-incl="1") et data-max (au plus tard) : heures hors limites grisées
      const mn = /^(\d{2}):(\d{2})$/.exec(inp.dataset.min || ""), minH = mn ? +mn[1] : -1, minM = mn ? +mn[2] : -1, incl = inp.dataset.minIncl === "1";
      const mx = /^(\d{2}):(\d{2})$/.exec(inp.dataset.max || ""), maxH = mx ? +mx[1] : 99, maxM = mx ? +mx[2] : 99;
      // data-mark="HH:MM" : l'heure à laquelle il faut être arrivé (entourée)
      const mk = /^(\d{2}):(\d{2})$/.exec(inp.dataset.mark || "");
      // data-tight="HH:MM" (ou "24:00" : toute la journée) : avant cette heure c'est trop serré (orange), mais possible
      const tg = /^(\d{2}):(\d{2})$/.exec(inp.dataset.tight || ""), tgM = tg ? +tg[1] * 60 + +tg[2] : -1;
      const mBad = (hh, mm) => (mn && (hh < minH || (hh === minH && (incl ? mm < minM : mm <= minM)))) || (mx && (hh > maxH || (hh === maxH && mm > maxM)));
      const hOff = (x) => [...Array(12).keys()].every((k) => mBad(x, k * 5)), mOff = (x) => h !== "" && mBad(+h, x * 5);
      if (mn && h !== "" && hOff(+h)) { h = ""; m = ""; }
      const draw = () => { pop.innerHTML = `<div class="fq-tl">Hour${mn || mx ? ` <span class="fq-tmin">${[mn ? `${incl ? "from" : "after"} ${esc(inp.dataset.min)}` : "", mx && !mk ? `until ${esc(inp.dataset.max)}` : "", mk ? `arrive by ${esc(inp.dataset.mark)}` : "", tg ? `<span class="fq-ttight">${tgM >= 1440 ? "tight all day" : `tight before ${esc(inp.dataset.tight)}`}</span>` : ""].filter(Boolean).join(" · ")}</span>` : ""}</div><div class="fq-tg fq-th">${[...Array(24).keys()].map((x) => { const v = String(x).padStart(2, "0"); return `<button type="button" data-h="${v}" class="${v === h ? "on" : ""} ${mk && v === mk[1] ? "mk" : ""} ${tg && x * 60 + 55 < tgM ? "tight" : ""}" ${hOff(x) ? "disabled" : ""}>${v}</button>`; }).join("")}</div>
        <div class="fq-tl">Minutes</div><div class="fq-tg fq-tm">${[...Array(12).keys()].map((x) => { const v = String(x * 5).padStart(2, "0"); return `<button type="button" data-m="${v}" class="${v === m ? "on" : ""} ${mk && v === mk[2] && (h === "" || h === mk[1]) ? "mk" : ""} ${tg && h !== "" && +h * 60 + x * 5 < tgM ? "tight" : ""}" ${mOff(x) ? "disabled" : ""}>:${v}</button>`; }).join("")}</div>
        <div class="fq-tf"><button type="button" data-clear>Clear</button><button type="button" data-ok class="ok">OK</button></div>`; };
      const set = () => { if (!h) return; if (m === "" || mOff(+m / 5)) { const k = [...Array(12).keys()].find((x) => !mOff(x)); m = String((k ?? 0) * 5).padStart(2, "0"); } inp.value = `${h}:${m}`; inp.dispatchEvent(new Event("input", { bubbles: true })); inp.dispatchEvent(new Event("change", { bubbles: true })); };
      draw();
      pop.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b || b.disabled) return;
        if (b.dataset.h) { h = b.dataset.h; set(); draw(); }
        else if (b.dataset.m) { m = b.dataset.m; if (!h) h = "00"; set(); closePop(); }
        else if (b.hasAttribute("data-clear")) { inp.value = ""; inp.dispatchEvent(new Event("change", { bubbles: true })); closePop(); }
        else closePop(); });
    };
    inp.addEventListener("click", open);
  };
  // 4) dates : un calendrier (mois, flèches ‹ ›, clic sur le titre pour changer d'année vite), le même partout
  const MO = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const fmtLong = (v) => { const d = new Date(v + "T12:00"); return isNaN(d) ? v : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }); };
  // openCal(anchor, { value: "YYYY-MM-DD", min, max, onPick(iso), clear })
  const openCal = (anchor, o) => { closePop();
    pop = document.createElement("div"); pop.className = "fq-pop fq-cal"; document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect(), W = 300, H = 360; pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - W - 8)) + "px";
    pop.style.top = (window.innerHeight - r.bottom > H || r.top < H ? r.bottom + 4 : r.top - H - 4) + "px";
    const today = iso(new Date()), sel = /^\d{4}-\d{2}-\d{2}$/.test(o.value || "") ? o.value : "";
    let view = sel ? new Date(sel + "T12:00") : o.min && o.min > today ? new Date(o.min + "T12:00") : o.max && o.max < today ? new Date(o.max + "T12:00") : new Date(), mode = "days";
    const ok = (v) => (!o.min || v >= o.min) && (!o.max || v <= o.max);
    const draw = () => { const y = view.getFullYear(), m = view.getMonth();
      if (mode === "years") { const y0 = Math.floor(y / 12) * 12;
        pop.innerHTML = `<div class="fq-ch"><button type="button" data-nav="-12">‹</button><b>${y0} – ${y0 + 11}</b><button type="button" data-nav="12">›</button></div>
          <div class="fq-cg3">${[...Array(12).keys()].map((i) => `<button type="button" data-y="${y0 + i}" class="${y0 + i === y ? "on" : ""}">${y0 + i}</button>`).join("")}</div>`; return; }
      if (mode === "months") { pop.innerHTML = `<div class="fq-ch"><button type="button" data-nav="-12">‹</button><button type="button" class="fq-ct" data-mode="years">${y}</button><button type="button" data-nav="12">›</button></div>
          <div class="fq-cg3">${MO.map((n, i) => `<button type="button" data-m="${i}" class="${i === m ? "on" : ""}">${n.slice(0, 3)}</button>`).join("")}</div>`; return; }
      const first = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate();
      pop.innerHTML = `<div class="fq-ch"><button type="button" data-nav="-1">‹</button><button type="button" class="fq-ct" data-mode="months">${MO[m]} ${y}</button><button type="button" data-nav="1">›</button></div>
        <div class="fq-cw">${["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((x) => `<span>${x}</span>`).join("")}</div>
        <div class="fq-cg">${"<span></span>".repeat(first)}${[...Array(n).keys()].map((i) => { const v = iso(new Date(y, m, i + 1));
          const ev = (o.marks || []).includes(v);
          return `<button type="button" data-d="${v}" class="${v === sel ? "on" : ""} ${v === today ? "today" : ""} ${ev ? "ev" : ""}" ${ev ? `title="${esc(o.markLabel || "Event day")}"` : ""} ${ok(v) ? "" : "disabled"}>${i + 1}</button>`; }).join("")}</div>
        ${(o.marks || []).length ? `<div class="fq-leg"><span class="fq-evdot"></span>${esc(o.markLabel || "Event day")}${o.marks.some((x) => x.slice(0, 7) === iso(view).slice(0, 7)) ? "" : ` · ${esc(fmtLong(o.marks[0]))}`}</div>` : ""}
        <div class="fq-tf">${o.clear !== false ? `<button type="button" data-clear>Clear</button>` : "<span></span>"}${ok(today) ? `<button type="button" data-d="${today}">Today</button>` : ""}</div>`; };
    draw();
    pop.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b || b.disabled) return; e.stopPropagation();
      if (b.dataset.nav) { const k = +b.dataset.nav; if (mode === "days") view = new Date(view.getFullYear(), view.getMonth() + k, 1); else view = new Date(view.getFullYear() + (mode === "years" ? k : k / 12), view.getMonth(), 1); draw(); }
      else if (b.dataset.mode) { mode = b.dataset.mode; draw(); }
      else if (b.dataset.y) { view = new Date(+b.dataset.y, view.getMonth(), 1); mode = "months"; draw(); }
      else if (b.dataset.m) { view = new Date(view.getFullYear(), +b.dataset.m, 1); mode = "days"; draw(); }
      else if (b.dataset.d) { closePop(); o.onPick(b.dataset.d); }
      else if (b.hasAttribute("data-clear")) { closePop(); o.onPick(""); } });
  };
  F.openCal = openCal;
  const fire = (i) => { i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true })); };
  // champs date (AAAA-MM-JJ) : un bouton qui affiche la date en clair ; dans le formulaire de booking, la case existante ouvre le calendrier
  const enhanceDate = (inp) => {
    if (inp._fq) return; inp._fq = true; inp.classList.add("fq-native"); inp.tabIndex = -1;
    const box = inp.closest(".date-field");
    let btn = box;
    if (!box) { btn = document.createElement("button"); btn.type = "button"; btn.className = "fq-pick fq-date"; inp.after(btn);
      if (inp.style.maxWidth) btn.style.maxWidth = inp.style.maxWidth; }
    const paint = () => { inp._fqv = inp.value; if (box) return; btn.disabled = inp.disabled;
      btn.innerHTML = `<span class="fq-flag">📅</span><span class="fq-lbl ${inp.value ? "" : "fq-ph"}">${inp.value ? esc(fmtLong(inp.value)) : esc(inp.getAttribute("aria-label") || inp.placeholder || "Choose a date")}</span><span class="fq-caret">▾</span>`; };
    paint(); inp._fqPaint = paint; inp.addEventListener("change", paint);
    btn.addEventListener("click", (e) => { if (e.target.closest(".del")) return; e.preventDefault(); e.stopPropagation(); if (inp.disabled) return;
      // dans la roadmap d'un booking : le(s) jour(s) de l'événement entourés
      const marks = inp.closest(".rt-box, .rt") ? (F.calMarks || []) : [];
      openCal(btn, { value: inp.value, min: inp.min, max: inp.max, marks, markLabel: "Event day", onPick: (v) => { inp.value = v; paint(); fire(inp); } }); });
  };
  // date et heure (datetime-local) : calendrier puis grille des heures
  const enhanceDT = (inp) => {
    if (inp._fq) return; inp._fq = true; inp.classList.add("fq-native"); inp.tabIndex = -1;
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "fq-pick fq-date"; inp.after(btn);
    const paint = () => { inp._fqv = inp.value; const [d, t] = (inp.value || "").split("T");
      btn.innerHTML = `<span class="fq-flag">📅</span><span class="fq-lbl ${inp.value ? "" : "fq-ph"}">${inp.value ? `${esc(fmtLong(d))} · ${esc((t || "").slice(0, 5))}` : "Choose the date and time"}</span><span class="fq-caret">▾</span>`; };
    paint(); inp._fqPaint = paint; inp.addEventListener("change", paint);
    btn.onclick = (e) => { e.stopPropagation(); const [d0, t0] = (inp.value || "").split("T");
      openCal(btn, { value: d0, min: (inp.min || "").slice(0, 10), max: (inp.max || "").slice(0, 10), onPick: (d) => { if (!d) { inp.value = ""; paint(); fire(inp); return; }
        // puis l'heure, avec la même grille que les champs d'heure
        const tmp = document.createElement("input"); tmp.type = "time"; tmp.value = (t0 || "").slice(0, 5); tmp.style.cssText = "position:fixed;opacity:0;pointer-events:none"; btn.after(tmp);
        enhanceTime(tmp); tmp.addEventListener("change", () => { if (/^\d{2}:\d{2}$/.test(tmp.value)) { inp.value = `${d}T${tmp.value}`; paint(); fire(inp); } tmp.remove(); });
        setTimeout(() => { const r = btn.getBoundingClientRect(); Object.assign(tmp.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" }); tmp.click(); }, 0); } }); };
  };
  // dates tapées « jj-mm-aaaa » (dates de délivrance…) : le même calendrier, en plus de la saisie
  const isDMY = (i) => i.tagName === "INPUT" && i.type === "text" && (/^(jj-mm-aaaa|dd-mm-yyyy)$/i.test(i.placeholder || "") || /^(id_date|ministry_date)$/.test(i.name || ""));
  document.addEventListener("click", (e) => { const i = e.target; if (!isDMY(i) || i.disabled || i.readOnly) return;
    const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(i.value.trim());
    openCal(i, { value: m ? `${m[3]}-${m[2]}-${m[1]}` : "", max: /issue|délivr|issued|_date/i.test(`${i.name} ${i.closest("label")?.textContent || ""}`) ? iso(new Date()) : "",
      onPick: (v) => { if (!v) { i.value = ""; } else { const [y, mo, d] = v.split("-"); i.value = `${d}-${mo}-${y}`; } i.classList.remove("bad"); fire(i); } }); });
  document.addEventListener("focusin", (e) => { if (isDMY(e.target)) e.target.classList.add("fq-dmy"); });
  const scan = (root) => { if (!root.querySelectorAll) return;
    root.querySelectorAll('input[type="date"]').forEach(enhanceDate);
    root.querySelectorAll('input[type="datetime-local"]').forEach(enhanceDT);
    root.querySelectorAll("select").forEach(enhanceSelect);
    root.querySelectorAll("input[list]").forEach(enhanceInput);
    root.querySelectorAll('input[type="time"]').forEach(enhanceTime); };
  const start = () => { scan(document);
    new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.tagName === "SELECT") enhanceSelect(n); else if (n.tagName === "INPUT" && n.getAttribute("list")) enhanceInput(n); else if (n.tagName === "INPUT" && n.type === "time") enhanceTime(n); else if (n.tagName === "INPUT" && n.type === "date") enhanceDate(n); else if (n.tagName === "INPUT" && n.type === "datetime-local") enhanceDT(n); else scan(n); }
      // options ajoutées après coup à une <select> pas encore reconnue (ex. filtre de pays rempli par le code)
      for (const m of ms) if (m.target.tagName === "SELECT" && !m.target._fq) enhanceSelect(m.target); })
      .observe(document.body, { childList: true, subtree: true });
    // valeur changée par le code sans événement : on remet le bouton à jour
    setInterval(() => document.querySelectorAll("select.fq-native, input.fq-native").forEach((s) => { if (s._fqv !== s.value && s._fqPaint) s._fqPaint(); }), 700); };
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();

// ---------- villes et aéroports par pays (fichiers data/), distances ----------
(() => {
  const F = window.Floriqa, root = (document.currentScript?.src || "").replace(/assets\/common\.js.*$/, "") || "/";
  const cache = {}, get = (k, url) => cache[k] || (cache[k] = fetch(root + url).then((r) => r.ok ? r.json() : null).catch(() => null));
  const norm = (x) => String(x || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  F.geo = {
    // [[nom, lat, lon], …] (villes GeoNames du pays)
    cities: async (cc) => (/^[A-Z]{2}$/.test(cc || "") && await get("c" + cc, `data/cities/${cc}.json`)) || [],
    // [[IATA, nom, ville, lat, lon], …]
    airports: async (cc) => ((await get("ap", "data/airports.json")) || {})[cc] || [],
    // position d'une ville (ou d'un aéroport de cette ville)
    where: async (cc, city) => { if (!cc || !city) return null; const n = norm(city);
      const c = (await F.geo.cities(cc)).find((x) => norm(x[0]) === n); if (c) return { lat: c[1], lon: c[2] };
      const a = (await F.geo.airports(cc)).find((x) => norm(x[2]) === n); return a ? { lat: a[3], lon: a[4] } : null; },
    // adresse exacte → position (OpenStreetMap, gratuit) ; gardée en mémoire pour ne pas redemander
    address: async (q, cc) => { q = String(q || "").trim(); if (!q) return null; const k = `fq-geo:${cc || ""}:${norm(q)}`;
      try { const v = localStorage.getItem(k); if (v) return JSON.parse(v); } catch {}
      if (cache[k]) return cache[k];
      return cache[k] = fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1${cc ? `&countrycodes=${cc.toLowerCase()}` : ""}&q=${encodeURIComponent(q)}`, { headers: { "Accept-Language": "en" } })
        .then((r) => r.ok ? r.json() : []).then((j) => { const x = j && j[0]; const v = x ? { lat: +x.lat, lon: +x.lon } : null; if (v) try { localStorage.setItem(k, JSON.stringify(v)); } catch {} return v; }).catch(() => null); },
    // durée en voiture par la route entre deux positions, en minutes (OSRM / OpenStreetMap, gratuit)
    drive: async (a, b) => { if (!a || !b) return null; const k = `fq-drv:${a.lat.toFixed(3)},${a.lon.toFixed(3)};${b.lat.toFixed(3)},${b.lon.toFixed(3)}`;
      try { const v = localStorage.getItem(k); if (v) return +v; } catch {}
      if (cache[k]) return cache[k];
      return cache[k] = fetch(`https://router.project-osrm.org/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=false`)
        .then((r) => r.ok ? r.json() : null).then((j) => { const sec = j?.routes?.[0]?.duration; if (sec == null) return null; const m = Math.round(sec / 60); try { localStorage.setItem(k, String(m)); } catch {} return m; }).catch(() => null); },
    km: (a, b) => { const R = 6371, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lon - a.lon) * r;
      const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2; return Math.round(2 * R * Math.asin(Math.sqrt(h))); },
  };
})();

// ---------- barres de recherche : un × pour vider (dès qu'il y a du texte) ----------
(() => {
  const SEL = 'input[type=search], input[id$="Search"], input[placeholder^="Search"]';
  const add = (inp) => { if (inp._clr || inp.closest(".fq-pop") || inp.type === "hidden") return; inp._clr = true;
    const w = document.createElement("span"); w.className = "srch-wrap"; const cs = inp.getAttribute("style") || "";
    if (inp.classList.contains("grow")) w.classList.add("grow"); w.style.cssText = cs.replace(/(^|;)\s*(display\s*:[^;]+)/g, ""); inp.style.maxWidth = "none"; inp.style.width = "100%";
    inp.parentNode.insertBefore(w, inp); w.appendChild(inp);
    const x = document.createElement("button"); x.type = "button"; x.className = "srch-x"; x.title = "Clear"; x.textContent = "×"; w.appendChild(x);
    const sync = () => w.classList.toggle("has", !!inp.value); sync();
    inp.addEventListener("input", sync); inp.addEventListener("change", sync);
    x.onclick = () => { inp.value = ""; sync(); inp.dispatchEvent(new Event("input", { bubbles: true })); inp.dispatchEvent(new Event("change", { bubbles: true })); inp.focus(); };
    setInterval(sync, 800); };
  const scan = (root) => root.querySelectorAll?.(SEL).forEach(add);
  const go = () => { scan(document); new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1) { if (n.matches?.(SEL)) add(n); scan(n); } }))).observe(document.body, { childList: true, subtree: true }); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
})();

// fenêtres de progression : empilées en bas à droite ; « – » les réduit en pastille, un clic sur la pastille les rouvre (choix retenu)
window.Floriqa.dock = (w, key) => {
  let d = document.getElementById("upDock"); if (!d) { d = document.createElement("div"); d.id = "upDock"; document.body.appendChild(d); }
  const k = "floriqa-mini-" + key, b = document.createElement("button"); b.type = "button"; b.className = "uq-m";
  const set = (on) => { w.classList.toggle("mini", on); b.textContent = on ? "+" : "–"; b.title = on ? "Open" : "Reduce"; b.setAttribute("aria-label", b.title); b.setAttribute("aria-expanded", String(!on)); try { on ? localStorage.setItem(k, "1") : localStorage.removeItem(k); } catch {} };
  w.querySelector(".up-h").appendChild(b); let was = false; try { was = !!localStorage.getItem(k); } catch {}
  set(was); w.addEventListener("click", (e) => { if (w.classList.contains("mini")) set(false); else if (e.target === b) set(true); });
  d.appendChild(w); return w;
};

// ---------- photos HEIC (iPhone) : transformées en JPEG dès qu'elles sont choisies ou déposées, partout sur Floriqa ----------
(() => {
  const F = window.Floriqa, LIB = "https://cdn.jsdelivr.net/npm/libheif-js@1.23.7/libheif-wasm/libheif-bundle.js", RX = /\.hei[cf]s?$/i;
  const isHeic = (f) => !!f && (RX.test(f.name || "") || /^image\/hei[cf]/i.test(f.type || ""));
  // contenu réel (un fichier reçu par e-mail peut avoir un autre nom)
  const looksHeic = async (b) => { const s = new TextDecoder("latin1").decode(await b.slice(0, 32).arrayBuffer()); return s.slice(4, 8) === "ftyp" && /hei[cfsmx]|hev[cx]|mif1|msf1/.test(s.slice(8)); };
  const cib = window.createImageBitmap?.bind(window);
  let worker = null, seq = 0; const waits = new Map();
  const engine = () => {
    if (worker) return worker;
    const js = `importScripts(${JSON.stringify(LIB)}); let lib;
      const p3 = (u) => { const s = new TextDecoder("latin1").decode(u.subarray(0, 200000)); return s.includes("Display P3") || s.includes("D\\0i\\0s\\0p\\0l\\0a\\0y\\0 \\0P\\x003"); };
      onmessage = async ({ data: { id, buf } }) => { try {
        lib ||= await libheif(); const u = new Uint8Array(buf), L = new lib.HeifDecoder().decode(u); if (!L.length) throw new Error("empty");
        const im = L.find((x) => x.is_primary && x.is_primary()) || L[0], w = im.get_width(), h = im.get_height(), px = new Uint8ClampedArray(w * h * 4);
        await new Promise((ok, no) => im.display({ data: px, width: w, height: h }, (r) => r ? ok() : no(new Error("decode"))));
        L.forEach((x) => x.free && x.free());
        let d; try { d = new ImageData(px, w, h, { colorSpace: p3(u) ? "display-p3" : "srgb" }); } catch { d = new ImageData(px, w, h); }
        const cv = new OffscreenCanvas(w, h); cv.getContext("2d").putImageData(d, 0, 0);
        postMessage({ id, blob: await cv.convertToBlob({ type: "image/jpeg", quality: .94 }) });
      } catch (e) { postMessage({ id, error: String((e && e.message) || e) }); } };`;
    worker = new Worker(URL.createObjectURL(new Blob([js], { type: "text/javascript" })));
    worker.onmessage = ({ data }) => { const w = waits.get(data.id); waits.delete(data.id); data.blob ? w?.ok(data.blob) : w?.no(new Error(data.error)); };
    worker.onerror = (e) => { e.preventDefault?.(); worker = null; waits.forEach((w) => w.no(new Error("converter"))); waits.clear(); };
    return worker;
  };
  const toJpeg = async (blob) => {
    // Safari lit le HEIC lui-même
    try { const b = await cib(blob, { imageOrientation: "from-image" }), c = document.createElement("canvas"); c.width = b.width; c.height = b.height; c.getContext("2d").drawImage(b, 0, 0); const j = await new Promise((r) => c.toBlob(r, "image/jpeg", .94)); if (j) return j; } catch {}
    const buf = await blob.arrayBuffer(), id = ++seq;
    return new Promise((ok, no) => { waits.set(id, { ok, no }); engine().postMessage({ id, buf }, [buf]); });
  };
  const asFile = async (f) => { const b = await toJpeg(f), n = (f.name || "photo.heic").replace(RX, "") + ".jpg", o = new File([b], n, { type: "image/jpeg", lastModified: f.lastModified || Date.now() });
    if (f.webkitRelativePath) Object.defineProperty(o, "webkitRelativePath", { value: f.webkitRelativePath.replace(RX, "") + ".jpg" }); return o; };
  // toute la sélection : les HEIC deviennent des JPEG, le reste ne change pas
  const convert = async (files) => {
    const n = files.filter(isHeic).length; let k = 0; const bad = [], out = [];
    const w = document.createElement("div"); w.className = "confirm-overlay"; w.style.zIndex = "9999"; w.innerHTML = `<div class="card confirm-box" role="status"><h3>Preparing the photos…</h3><p class="muted" style="margin:.5rem 0 0">iPhone photos (HEIC) are turned into JPEG so everyone can open them. <b data-n></b></p></div>`;
    document.body.appendChild(w);
    try { for (const f of files) { if (!isHeic(f)) { out.push(f); continue; } w.querySelector("[data-n]").textContent = `${++k} / ${n}`; try { out.push(await asFile(f)); } catch (e) { console.warn("heic", f.name, e); bad.push(f.name); } } } finally { w.remove(); }
    if (bad.length) F.toast(`${bad.length > 1 ? "These photos" : "This photo"} could not be read, so ${bad.length > 1 ? "they were" : "it was"} not added: ${bad.join(", ")}`, "err");
    return out;
  };
  const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
  const fileInput = (e) => e.target instanceof HTMLInputElement && e.target.type === "file" ? e.target : null;
  // laisse choisir les .heic même quand l'ordinateur ne les reconnaît pas comme des images (l'iPhone les convertit déjà tout seul)
  addEventListener("click", (e) => { const i = fileInput(e); if (i && !IOS && /image\/\*/.test(i.accept) && !/\.heic/.test(i.accept)) i.accept += ",.heic,.heif"; }, true);
  addEventListener("change", (e) => {
    const i = fileInput(e); if (!i || e._heicDone) return; delete i.files; // retire une ancienne liste convertie
    const L = [...i.files]; if (!L.some(isHeic)) return;
    e.stopImmediatePropagation();
    convert(L).then((out) => {
      if (!out.length) { i.value = ""; return; }
      let set = false; if (!i.webkitdirectory) try { const d = new DataTransfer(); out.forEach((f) => d.items.add(f)); i.files = d.files; set = i.files.length === out.length; } catch {}
      if (!set) Object.defineProperty(i, "files", { configurable: true, get: () => out });
      const ev = new Event("change", { bubbles: true }); ev._heicDone = true; i.dispatchEvent(ev);
    });
  }, true);
  addEventListener("drop", (e) => {
    const L = [...(e.dataTransfer?.files || [])]; if (e._heicDone || !L.some(isHeic)) return;
    e.preventDefault(); e.stopImmediatePropagation(); const at = e.target;
    convert(L).then((out) => { const ev = new Event("drop", { bubbles: true, cancelable: true }); ev._heicDone = true; Object.defineProperty(ev, "dataTransfer", { value: { files: out, types: ["Files"], items: [] } }); (at.isConnected ? at : document.body).dispatchEvent(ev); });
  }, true);
  // un choix de fichier créé à la volée passe aussi par ici
  const click = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this.type === "file" && !this.isConnected) { this.style.display = "none"; document.body.appendChild(this); const out = () => this.remove(); this.addEventListener("change", out); this.addEventListener("cancel", out); }
    return click.call(this);
  };
  // fichiers HEIC déjà reçus (e-mails…) : lus et ouverts en JPEG
  if (cib) window.createImageBitmap = async (b, ...a) => { try { return await cib(b, ...a); } catch (e) { if (b instanceof Blob && await looksHeic(b)) return cib(await toJpeg(b), ...a); throw e; } };
  const heicUrl = (u) => { try { return RX.test(decodeURIComponent(new URL(u, location.href).pathname)); } catch { return false; } };
  F.viewUrl = async (u) => { if (!heicUrl(u)) return u; try { const r = await fetch(u); if (!r.ok) return u; return URL.createObjectURL(await toJpeg(await r.blob())); } catch { return u; } };
  const open = window.open.bind(window);
  window.open = (u, ...a) => { if (!u || !heicUrl(u)) return open(u, ...a); const t = open("about:blank", "_blank"); F.viewUrl(String(u)).then((x) => { if (t) t.location.href = x; else open(x, "_blank"); }); return t; };
  F.heic = { isHeic, toJpeg };
})();

// lecture publique qui ne reste jamais bloquée : une réponse perdue en route (4G/5G) est redemandée,
// et la dernière version connue s'affiche si le réseau ne répond toujours pas
(function () {
  const F = window.Floriqa, cfg = window.FLORIQA_CONFIG, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const once = async (path, ms) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
    try { const r = await fetch(`${cfg.supabaseUrl}/rest/v1/${path}`, { headers: { apikey: cfg.supabaseKey }, signal: c.signal, cache: "no-store" }); if (!r.ok) throw new Error("HTTP " + r.status); return await r.json(); } finally { clearTimeout(t); } };
  F.readPublic = async (name, path) => { const k = "flq-pub-" + name; let old = null; try { old = JSON.parse(localStorage.getItem(k)); } catch {}
    const live = (async () => { for (const ms of [5000, 8000, 12000]) { try { const d = await once(path, ms); try { localStorage.setItem(k, JSON.stringify(d)); } catch {} return d; } catch { await wait(400); } } return null; })();
    return old ? Promise.race([live, wait(4000).then(() => old)]).then((d) => d || old) : live; };
})();

// supports : noms d'un champ « Supported by », premier cercle d'abord puis les autres, sans séparation visible
(function () {
  const F = window.Floriqa, key = (t) => String(t).trim().toLowerCase().replace(/\s+/g, " ");
  const MORE = /^(and\s+|et\s+)?(many|lots|more|others?|d'autres|bien d'autres)\b/i;
  const names = (v) => { const seen = new Set(); return String(v || "").split(/,|;|\band\b|&|\n/i).map((t) => t.trim().replace(/[.;]+$/, "")).filter((t) => t && !MORE.test(t) && !seen.has(key(t)) && seen.add(key(t))); };
  const mix = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // first : Set des clés du premier cercle ; random : ordre tiré au hasard à l'intérieur de chaque cercle
  const order = (list, first, random) => { const f = (x) => first.has(key(x)), A = list.filter(f), B = list.filter((x) => !f(x)); return random ? [...mix(A), ...mix(B)] : [...A, ...B]; };
  const text = (v, first, random) => { const n = names(v); if (!n.length) return v || ""; const more = /(?:,|\band\b|\n)\s*((?:and\s+)?(?:many|lots|more|others?)\b[^,]*)$/i.exec(String(v).trim()); return order(n, first, random).join(", ") + (more ? ", and " + more[1].replace(/^and\s+/i, "") : ""); };
  // la page n'attend jamais plus de 2 secondes cette liste
  const first = async () => { const d = await Promise.race([F.readPublic("supfirst", "floriqa_support_first?select=key"), new Promise((r) => setTimeout(r, 2000))]).catch(() => null); return new Set((d || []).map((x) => x.key)); };
  // withCollab : soutiens puis artistes avec qui il a collaboré (séparés par des virgules seulement), sans doublon, « and many more » à la fin
  const withCollab = (sup, collab, random, first) => { const c = String(collab || "").split(/,|\n/).map((t) => t.trim()).filter(Boolean); if (!c.length) return sup || "";
    const m = /,?\s*(and\s+(?:many|lots|more|others?)\b[^,]*)$/i.exec(sup || ""), base = m ? sup.slice(0, m.index) : sup || "", seen = new Set(base.split(",").map(key));
    const add = c.filter((t) => !seen.has(key(t)) && seen.add(key(t))); const all = [...base.split(",").map((t) => t.trim()).filter(Boolean), ...add]; return [...(first ? order(all, first, random) : all), m && m[1]].filter(Boolean).join(", "); };
  // couleurs choisies pour un artiste (fond de son profil, écriture dessus), quelle que soit sa photo ; les parties noires restent noires, écrites dans sa couleur
  const LOOKS = { lerm: { bg: "#ff0505", ink: "#0a0a0a" } }; F.look = (who) => LOOKS[String(who || "").trim().toLowerCase()];
  F.supports = { key, names, order, text, first, withCollab };
})();
