// Floriqa — sécurité des documents : nettoyage des photos à l'envoi, copies filigranées des documents juridiques,
// zones masquées, double vérification à la connexion.
(function () {
  const F = window.Floriqa, S = window.FloriqaScrub;
  if (!F || !S) return;
  const esc = F.esc;

  // ---------- 1) chaque photo / vidéo envoyée perd ses informations cachées (GPS, téléphone…) ----------
  async function scrubVideo(file) {
    // on parcourt les grandes parties du fichier sans le charger ; seul l'en-tête « moov » (quelques Mo) est lu
    const head = async (o) => new Uint8Array(await file.slice(o, o + 16).arrayBuffer());
    let o = 0, guard = 0;
    while (o + 8 <= file.size && guard++ < 200) {
      const h = await head(o); let len = S.u32(h, 0, false); const type = String.fromCharCode(...h.subarray(4, 8));
      if (len === 1) len = S.u32(h, 8, false) * 4294967296 + S.u32(h, 12, false); else if (len === 0) len = file.size - o;
      if (len < 8) break;
      if (type === "moov") {
        if (len > 96 * 1048576) return file;
        const fixed = S.geoText(new Uint8Array(await file.slice(o, o + len).arrayBuffer()));
        if (!fixed) return file;
        return new File([file.slice(0, o), fixed, file.slice(o + len)], file.name, { type: file.type, lastModified: file.lastModified });
      }
      o += len;
    }
    return file;
  }
  F.scrub = async (file) => {
    try {
      if (!(file instanceof Blob)) return file;
      const name = file.name || "", k = S.kind(name, file.type);
      if (!k) return file;
      if (k === "video") return await scrubVideo(file);
      if (file.size > 80 * 1048576) return file;
      const out = S.bytes(new Uint8Array(await file.arrayBuffer()), name, file.type);
      return out ? new File([out], name || "image", { type: file.type, lastModified: file.lastModified || Date.now() }) : file;
    } catch { return file; }
  };
  // tous les envois de fichiers du site passent par là (stockage Supabase et OVH)
  try {
    const proto = Object.getPrototypeOf(F.sb.storage.from("floriqa-public"));
    if (proto && !proto.__flqScrub) {
      const up = proto.upload, upd = proto.update;
      proto.upload = async function (p, f, o) { return up.call(this, p, await F.scrub(f), o); };
      if (upd) proto.update = async function (p, f, o) { return upd.call(this, p, await F.scrub(f), o); };
      proto.__flqScrub = true;
    }
  } catch {}
  if (F.pkStore && !F.pkStore.__flqScrub) {
    const orig = F.pkStore;
    F.pkStore = (client) => { const s = orig(client), up = s.upload; s.upload = async (p, f, o) => up(p, await F.scrub(f), o); return s; };
    F.pkStore.__flqScrub = true;
  }

  // ---------- outils PDF (chargés seulement si besoin) ----------
  let _pdfjs = null, _pdfLib = null;
  const script = (src) => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("A tool could not load — check your connection")); document.head.appendChild(s); });
  F.loadPdfJs = () => _pdfjs ||= script("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js").then(() => {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js"; return window.pdfjsLib; }).catch((e) => { _pdfjs = null; throw e; });
  F.loadPdfLib = () => _pdfLib ||= (window.PDFLib ? Promise.resolve(window.PDFLib) : script("https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js").then(() => window.PDFLib)).catch((e) => { _pdfLib = null; throw e; });
  const isPdf = (blob, name) => /pdf/i.test(blob?.type || "") || /\.pdf$/i.test(name || "");
  // un document (photo ou PDF) -> ses pages en images
  F.docPages = async (blob, name, max = 2400) => {
    if (!isPdf(blob, name)) {
      const bmp = await createImageBitmap(blob, { imageOrientation: "from-image" }), k = Math.min(1, max / Math.max(bmp.width, bmp.height)), cv = document.createElement("canvas");
      cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k); const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(bmp, 0, 0, cv.width, cv.height);
      return [cv];
    }
    const lib = await F.loadPdfJs(), doc = await lib.getDocument({ data: await blob.arrayBuffer(), isEvalSupported: false, enableXfa: false }).promise, out = [];
    for (let i = 1; i <= Math.min(doc.numPages, 30); i++) {
      const pg = await doc.getPage(i), vp0 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: Math.min(3, (max * .8) / Math.max(vp0.width, vp0.height)) });
      const cv = document.createElement("canvas"); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height);
      await pg.render({ canvasContext: g, viewport: vp, annotationMode: 0 }).promise; out.push(cv);
    }
    return out;
  };
  const originalBlob = async (client, f) => {
    const { data } = await F.pkStore(client).createSignedUrl(f.storage_path, 600);
    if (!data?.signedUrl) throw new Error(`Could not open ${f.name}`);
    const r = await fetch(data.signedUrl); if (!r.ok) throw new Error(`Could not open ${f.name}`); return r.blob();
  };

  // ---------- 2) zones masquées et filigrane ----------
  const drawMasks = (cv, rects) => {
    const g = cv.getContext("2d"), W = cv.width, H = cv.height;
    rects.forEach((r) => {
      g.fillStyle = "#111"; g.fillRect(r.x * W, r.y * H, r.w * W, r.h * H);
      const fs = Math.max(10, Math.min(r.h * H * .45, W / 40)); g.font = `700 ${fs}px sans-serif`; g.fillStyle = "#bbb"; g.textAlign = "center"; g.textBaseline = "middle";
      if (r.w * W > fs * 4) g.fillText("HIDDEN · MASQUÉ", (r.x + r.w / 2) * W, (r.y + r.h / 2) * H, r.w * W * .92);
    });
  };
  const drawMark = (cv, lines) => {
    const g = cv.getContext("2d"), W = cv.width, H = cv.height, d = Math.hypot(W, H), fs = Math.max(14, Math.round(Math.min(W, H) / 24));
    g.save(); g.translate(W / 2, H / 2); g.rotate(-Math.atan2(H, W) * .85);
    g.font = `800 ${fs}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    const txt = lines.mark, step = fs * 3.1;
    for (let y = -d / 2, k = 0; y < d / 2; y += step, k++) {
      const off = (k % 2) * fs * 6;
      for (let x = -d / 2 - off; x < d / 2 + fs * 20; x += g.measureText(txt).width + fs * 3) {
        g.lineWidth = Math.max(1, fs / 14); g.strokeStyle = "rgba(255,255,255,.28)"; g.strokeText(txt, x, y);
        g.fillStyle = "rgba(190,20,20,.24)"; g.fillText(txt, x, y);
      }
    }
    g.restore();
    // bandeau en bas : à qui, pour quoi, quand
    const bs = Math.max(11, Math.round(W / 70)), bh = bs * 3.2;
    g.fillStyle = "rgba(0,0,0,.72)"; g.fillRect(0, H - bh, W, bh);
    g.fillStyle = "#fff"; g.font = `700 ${bs}px sans-serif`; g.textAlign = "left"; g.textBaseline = "middle";
    g.fillText(lines.band1, bs, H - bh * .68, W - bs * 2); g.font = `400 ${Math.round(bs * .85)}px sans-serif`; g.fillText(lines.band2, bs, H - bh * .28, W - bs * 2);
  };
  const toJpeg = (cv, q = .86) => new Promise((r) => cv.toBlob(r, "image/jpeg", q));

  // copies d'un lien « documents juridiques » : une par document, filigranée au nom du promoteur, zones masquées sauf accord
  // -> { done, skipped: [noms] }
  F.pkLegalCopies = async (client, link, { promoter, event, onStep } = {}) => {
    const store = F.pkStore(client), skipped = [];
    const { data: folders } = await client.from("floriqa_presskit_folders").select("id").eq("artist_id", link.artist_id).eq("legal", true);
    const ids = (folders || []).map((x) => x.id);
    let { data: files } = ids.length ? await client.from("floriqa_presskit_files").select("*").in("folder_id", ids).order("sort") : { data: [] };
    // seulement les documents choisis pour ce lien (s'il y a un choix) ; les copies des autres sont retirées plus bas
    let pick = link.legal_files;
    if (pick === undefined) pick = (await client.from("floriqa_presskit_links").select("legal_files").eq("id", link.id).maybeSingle()).data?.legal_files ?? null;
    if (Array.isArray(pick)) files = (files || []).filter((f) => pick.includes(f.id));
    const { data: old } = await client.from("floriqa_pk_copies").select("*").eq("link_id", link.id);
    const day = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }), ref = String(link.id).slice(0, 8).toUpperCase();
    const who = String(promoter || "the promoter").slice(0, 60), ev = String(event || "the event").slice(0, 60);
    const lines = { mark: `COPY · ${who} · ${ev} · ${day}`,
      band1: `Copy issued by Floriqa to ${who} — “${ev}” — ${day} — ref ${ref}`,
      band2: `Booking use only (hotel, travel, visa). Do not share or keep after the event. · Usage réservations uniquement, ne pas diffuser ni conserver.` };
    let done = 0;
    for (const [n, f] of (files || []).entries()) {
      onStep && onStep(n + 1, files.length, f.name);
      try {
        const full = (link.full_files || []).includes(f.id), rects = full ? [] : (Array.isArray(f.mask) ? f.mask : []);
        const pages = await F.docPages(await originalBlob(client, f), f.name);
        pages.forEach((cv, i) => { drawMasks(cv, rects.filter((r) => (r.p || 0) === i)); drawMark(cv, lines); });
        let blob, ext, kind;
        if (pages.length === 1 && !isPdf({}, f.name)) { blob = await toJpeg(pages[0]); ext = "jpg"; kind = "image"; }
        else {
          const PL = await F.loadPdfLib(), doc = await PL.PDFDocument.create();
          for (const cv of pages) { const im = await doc.embedJpg(await (await toJpeg(cv, .82)).arrayBuffer()), w = 595, h = w * cv.height / cv.width; doc.addPage([w, h]).drawImage(im, { x: 0, y: 0, width: w, height: h }); }
          doc.setTitle(f.name); doc.setProducer("Floriqa"); doc.setCreator("Floriqa");
          blob = new Blob([await doc.save()], { type: "application/pdf" }); ext = "pdf"; kind = "pdf";
        }
        const path = `ovh/${link.artist_id}/wm/${link.id}/${f.id}-${Date.now().toString(36)}.${ext}`;
        const { error } = await store.upload(path, blob, { contentType: blob.type }); if (error) throw new Error(error.message);
        const prev = (old || []).find((c) => c.file_id === f.id);
        const base = f.name.replace(/\.[^.]+$/, ""), nm = `${base} — copy for ${who}.${ext}`.replace(/[\\/:*?"<>|]/g, "-");
        const { error: e2 } = await client.from("floriqa_pk_copies").upsert({ link_id: link.id, file_id: f.id, name: nm, path, kind, masked: rects.length > 0, created_at: new Date().toISOString() }, { onConflict: "link_id,file_id" });
        if (e2) throw new Error(e2.message);
        if (prev && prev.path !== path) await store.remove([prev.path]);
        done++;
      } catch (e) { skipped.push(`${f.name} (${e.message || "could not be read"})`); }
    }
    // documents retirés du dossier : leur copie disparaît aussi
    const gone = (old || []).filter((c) => !(files || []).some((f) => f.id === c.file_id));
    if (gone.length) { await store.remove(gone.map((c) => c.path)); await client.from("floriqa_pk_copies").delete().in("id", gone.map((c) => c.id)); }
    return { done, skipped, total: (files || []).length };
  };
  // fenêtre d'attente pendant la préparation
  F.pkLegalPrepare = async (client, link, info) => {
    const w = document.createElement("div"); w.className = "up-panel"; w.innerHTML = `<div class="up-h"><b>🔒 Preparing the legal documents</b></div><div class="up-line muted" data-l>Watermarking the copies for ${esc(info.promoter || "the promoter")}…</div>`;
    document.body.appendChild(w);
    try { return await F.pkLegalCopies(client, link, { ...info, onStep: (i, n, name) => { w.querySelector("[data-l]").textContent = `Copy ${i} / ${n} · ${name}`; } }); }
    finally { w.remove(); }
  };

  // ---------- éditeur des zones masquées ----------
  F.maskEditor = (client, f) => new Promise(async (resolve) => {
    const w = document.createElement("div"); w.className = "confirm-overlay"; w.style.alignItems = "flex-start"; w.style.overflow = "auto";
    w.innerHTML = `<div class="card confirm-box mk-box"><h3>▦ Hidden zones — ${esc(f.name)}</h3>
      <p class="muted" style="margin:.3rem 0 .7rem">Draw a box over each detail the promoter does not need (document number, date of birth, signature, the coded lines at the bottom of a passport…). Click a box to remove it. The promoter receives the copy with these zones blacked out, and can ask for the full version — you decide.</p>
      <div class="mk-nav" hidden><button class="btn small" data-prev>‹</button><span data-pg></span><button class="btn small" data-next>›</button></div>
      <div class="mk-stage"><p class="muted" data-wait>Opening the document…</p></div>
      <div class="toolbar" style="justify-content:space-between;margin-top:.8rem"><button class="btn small" data-clear>Remove all boxes</button><span><button class="btn" data-no>Cancel</button> <button class="btn primary" data-ok>Save</button></span></div></div>`;
    document.body.appendChild(w);
    const close = (v) => { w.remove(); resolve(v); };
    w.querySelector("[data-no]").onclick = () => close(null);
    let rects = (Array.isArray(f.mask) ? f.mask : []).map((r) => ({ ...r, p: r.p || 0 })), page = 0, pages = [];
    try { pages = await F.docPages(await originalBlob(client, f), f.name, 1600); }
    catch (e) { w.querySelector("[data-wait]").textContent = "This document could not be opened here (" + (e.message || "unknown format") + ")."; return; }
    const stage = w.querySelector(".mk-stage");
    const draw = () => {
      const cv = pages[page]; stage.innerHTML = ""; const wrap = document.createElement("div"); wrap.className = "mk-wrap";
      const img = document.createElement("img"); img.src = cv.toDataURL("image/jpeg", .85); img.draggable = false; wrap.appendChild(img);
      rects.forEach((r, i) => { if (r.p !== page) return; const b = document.createElement("div"); b.className = "mk-rect"; b.title = "Click to remove";
        Object.assign(b.style, { left: r.x * 100 + "%", top: r.y * 100 + "%", width: r.w * 100 + "%", height: r.h * 100 + "%" }); b.onclick = (e) => { e.stopPropagation(); rects.splice(i, 1); draw(); }; wrap.appendChild(b); });
      stage.appendChild(wrap);
      const nav = w.querySelector(".mk-nav"); nav.hidden = pages.length < 2; w.querySelector("[data-pg]").textContent = `Page ${page + 1} / ${pages.length}`;
      let st = null, ghost = null;
      const pos = (e) => { const r = wrap.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }; };
      wrap.onpointerdown = (e) => { if (e.target.closest(".mk-rect")) return; st = pos(e); ghost = document.createElement("div"); ghost.className = "mk-rect ghost"; wrap.appendChild(ghost); wrap.setPointerCapture(e.pointerId); };
      wrap.onpointermove = (e) => { if (!st) return; const p = pos(e); Object.assign(ghost.style, { left: Math.min(st.x, p.x) * 100 + "%", top: Math.min(st.y, p.y) * 100 + "%", width: Math.abs(p.x - st.x) * 100 + "%", height: Math.abs(p.y - st.y) * 100 + "%" }); };
      wrap.onpointerup = (e) => { if (!st) return; const p = pos(e), r = { p: page, x: Math.min(st.x, p.x), y: Math.min(st.y, p.y), w: Math.abs(p.x - st.x), h: Math.abs(p.y - st.y) }; st = null;
        if (r.w > .01 && r.h > .006) rects.push(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, k === "p" ? v : Math.round(v * 10000) / 10000]))); draw(); };
    };
    w.querySelector("[data-prev]").onclick = () => { page = (page + pages.length - 1) % pages.length; draw(); };
    w.querySelector("[data-next]").onclick = () => { page = (page + 1) % pages.length; draw(); };
    w.querySelector("[data-clear]").onclick = () => { rects = []; draw(); };
    w.querySelector("[data-ok]").onclick = async () => {
      const { error } = await client.from("floriqa_presskit_files").update({ mask: rects }).eq("id", f.id);
      if (error) return F.toast("Error: " + error.message, "err");
      f.mask = rects; F.toast(rects.length ? `${rects.length} zone(s) will be hidden on the promoters' copies.` : "No hidden zone: promoters get the full document."); close(rects);
    };
    draw();
  });

  // ---------- 3) dates d'expiration des pièces d'identité ----------
  F.expiryState = (d, ref = new Date()) => {
    if (!d) return null;
    const t = new Date(d + "T12:00:00"), days = Math.round((t - ref) / 86400000);
    return days < 0 ? { cls: "exp-bad", txt: "Expired", days } : days < 183 ? { cls: "exp-warn", txt: `Expires in ${days < 62 ? days + " days" : Math.round(days / 30.4) + " months"}`, days } : { cls: "exp-ok", txt: "Valid", days };
  };
  F.fmtDay = (d) => d ? new Date(d + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";
  // documents d'un artiste qui expirent avant (ou moins de 6 mois après) une date d'événement
  F.legalExpiryIssues = async (client, artistId, eventDay) => {
    const { data } = await client.from("floriqa_presskit_files").select("name, expires_on, floriqa_presskit_folders!inner(legal)").eq("artist_id", artistId).eq("floriqa_presskit_folders.legal", true).not("expires_on", "is", null);
    const ev = eventDay ? new Date(eventDay + "T12:00:00") : new Date();
    return (data || []).map((f) => ({ ...f, left: Math.round((new Date(f.expires_on + "T12:00:00") - ev) / 86400000) })).filter((f) => f.left < 183);
  };

  // ---------- 4) double vérification (application d'authentification : Google Authenticator, Authy, 1Password…) ----------
  const mfa = () => F.sb.auth.mfa;
  F.mfaNeeded = async () => { try { const { data } = await mfa().getAuthenticatorAssuranceLevel(); return data && data.nextLevel === "aal2" && data.currentLevel !== "aal2"; } catch { return false; } };
  F.mfaStep = (box, { title = "Sign in", onDone, onCancel } = {}) => {
    box.innerHTML = `<h2 style="margin-bottom:1rem">${esc(title)}</h2>
      <p class="muted" style="margin-bottom:.8rem">🔐 Two-step verification: open your authenticator app and type the 6-digit code shown for <b>Floriqa</b>.</p>
      <form id="fMfa"><label class="field"><span>Code</span><input type="text" name="code" required inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" style="letter-spacing:.4em;font-size:1.3rem"></label>
        <button class="btn primary" type="submit">Verify</button>
        <p style="margin-top:.8rem"><a href="#" id="mfaOut" class="muted">Sign out</a></p></form>`;
    const f = box.querySelector("#fMfa"); f.code.focus();
    box.querySelector("#mfaOut").onclick = async (e) => { e.preventDefault(); await F.sb.auth.signOut(); onCancel ? onCancel() : location.reload(); };
    f.onsubmit = async (e) => {
      e.preventDefault(); const btn = f.querySelector("button"); btn.disabled = true;
      const { data: fl } = await mfa().listFactors(); const fac = (fl?.totp || []).find((x) => x.status === "verified");
      if (!fac) { btn.disabled = false; return F.toast("No authenticator found on this account.", "err"); }
      const { error } = await mfa().challengeAndVerify({ factorId: fac.id, code: f.code.value.trim() });
      btn.disabled = false;
      if (error) { f.code.value = ""; return F.toast("Wrong or expired code.", "err"); }
      onDone && onDone();
    };
  };
  // carte des réglages : activer / désactiver
  F.mfaCard = async (box, { required = false } = {}) => {
    const card = document.createElement("div"); card.className = "card"; box.appendChild(card);
    const paint = async () => {
      const { data } = await mfa().listFactors(); const on = (data?.totp || []).find((x) => x.status === "verified");
      card.innerHTML = `<h3 style="margin-bottom:.4rem">🔐 Two-step verification ${on ? `<span class="badge accepted">On</span>` : `<span class="badge declined">Off</span>`}</h3>
        <p class="muted" style="margin-bottom:.8rem">${on ? "Each sign-in asks for your password <b>and</b> a 6-digit code from your authenticator app. Someone who steals your password still cannot get in."
          : `Protects your account even if your password leaks: at each sign-in you also type a code from an app on your phone (Google Authenticator, Microsoft Authenticator, Authy, 1Password…).${required ? " <b>Required by Floriqa for your account.</b>" : ""}`}</p>
        ${on ? `<button class="btn small danger" data-off>Turn off</button>` : `<button class="btn primary" data-on>Turn on</button>`}<div data-zone></div>`;
      if (card.querySelector("[data-off]")) card.querySelector("[data-off]").onclick = async () => {
        if (required) return F.toast("Two-step verification is required for your account.", "err");
        if (!confirm("Turn off two-step verification? Your account will only be protected by your password.")) return;
        const { error } = await mfa().unenroll({ factorId: on.id }); if (error) return F.toast("Error: " + error.message, "err"); F.toast("Two-step verification turned off."); paint();
      };
      if (card.querySelector("[data-on]")) card.querySelector("[data-on]").onclick = async () => {
        const { data: fl } = await mfa().listFactors(); for (const x of (fl?.all || []).filter((x) => x.status !== "verified")) await mfa().unenroll({ factorId: x.id });
        const { data: en, error } = await mfa().enroll({ factorType: "totp", friendlyName: "Floriqa " + new Date().toISOString().slice(0, 10), issuer: "Floriqa" });
        if (error) return F.toast("Error: " + error.message, "err");
        card.querySelector("[data-zone]").innerHTML = `<div class="mfa-setup">
          <div class="mfa-qr"><img src="${en.totp.qr_code}" alt="QR code"></div>
          <div><ol style="margin:0 0 .7rem 1.1rem;line-height:1.55"><li>Open your authenticator app on your phone and add an account (＋).</li><li>Scan this QR code. <span class="muted">Can't scan? Type this key: <code style="user-select:all">${esc(en.totp.secret)}</code></span></li><li>Type the 6-digit code the app shows:</li></ol>
          <form class="toolbar" data-v><input type="text" name="code" required inputmode="numeric" maxlength="6" pattern="[0-9]{6}" autocomplete="one-time-code" style="max-width:150px;letter-spacing:.3em"><button class="btn primary" type="submit">Confirm</button></form></div></div>`;
        const fv = card.querySelector("[data-v]"); fv.code.focus();
        fv.onsubmit = async (e) => { e.preventDefault();
          const { error: e2 } = await mfa().challengeAndVerify({ factorId: en.id, code: fv.code.value.trim() });
          if (e2) return F.toast("Wrong code — wait for a new one and try again.", "err");
          F.toast("Two-step verification is on."); paint(); card.dispatchEvent(new CustomEvent("mfa-on", { bubbles: true })); };
      };
    };
    await paint(); return card;
  };
})();
