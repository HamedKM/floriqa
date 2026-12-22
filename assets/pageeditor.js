// Floriqa — éditeur de page artiste en aperçu direct (panel artistes + onglet Pages de l'admin)
(() => {
  const { esc, media, toast } = Floriqa;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const LINK_TYPES = [["instagram", "Instagram"], ["spotify", "Spotify"], ["soundcloud", "SoundCloud"], ["youtube", "YouTube"], ["website", "Website"]];
  const LABELS = { tagline: "Tagline", bio: "Biography", instagram: "Instagram", spotify: "Spotify", soundcloud: "SoundCloud", youtube: "YouTube", website: "Website",
    extra_links: "Other links", photo_url: "Page photo", gallery: "Gallery", tracks: "Tracks", videos: "Videos" };
  const KEYS = Object.keys(LABELS);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const fileTitle = (n) => n.replace(/\.[^.]+$/, "").replace(/_+/g, " ").replace(/(\S)-(?=\S)/g, "$1 ").replace(/\s+/g, " ").trim();
  const isVerticalVideo = (file) => new Promise((res) => {
    const v = document.createElement("video"); v.preload = "metadata";
    v.onloadedmetadata = () => { res(v.videoHeight > v.videoWidth); URL.revokeObjectURL(v.src); };
    v.onerror = () => res(false); v.src = URL.createObjectURL(file);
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
  const pickPressKit = (pk, kind, multiple, refs = false) => new Promise(async (res) => {
    const K = KINDS[kind];
    const w = document.createElement("div"); w.className = "confirm-overlay"; w.style.alignItems = "flex-start"; w.style.overflow = "auto";
    w.innerHTML = `<div class="card confirm-box pg-pkpick"><p class="muted">Loading the press kit…</p></div>`;
    document.body.appendChild(w);
    const box = $(".pg-pkpick", w), done = (v) => { w.remove(); res(v); };
    w.onclick = (e) => { if (e.target === w) done(null); };
    let data; try { data = await pk.load(); } catch { data = null; }
    if (!data) { toast("Could not load the press kit.", "err"); return done(null); }
    const files = (data.files || []).filter(K.test), sel = new Set();
    let cur = null;
    const draw = () => {
      const folders = [...(data.folders || []), { id: "", name: "Not in a folder" }].map((f) => ({ ...f, n: files.filter((x) => (x.folder_id || "") === f.id).length })).filter((f) => f.n);
      const list = cur === null ? [] : files.filter((x) => (x.folder_id || "") === cur), fo = (data.folders || []).find((f) => f.id === cur);
      box.innerHTML = `<div class="toolbar" style="margin:0 0 .6rem"><h3 class="grow" style="margin:0">Choose ${multiple ? K.label : K.label.replace(/s$/, "")} from the press kit</h3>
          <button class="btn" type="button" data-no>Cancel</button><button class="btn primary" type="button" data-ok ${sel.size ? "" : "disabled"}>${sel.size ? `Add ${sel.size}` : "Add"}</button></div>
        ${Floriqa.pkCrumbs(cur === null ? "" : (fo ? `${Floriqa.pkFolderIcon(fo.name)} ${fo.name}` : "🗂️ Not in a folder"))}
        <div class="pks-grid">${cur === null
          ? folders.map((f) => Floriqa.pkFolderTile({ ...f, id: f.id || "none" }, f.n)).join("") || `<p class="muted pks-empty">No ${K.label} in the press kit yet.</p>`
          : list.map((x) => `<div class="pks-item ${sel.has(x.id) ? "on" : ""}" data-id="${x.id}"><div class="pks-prev">${Floriqa.pkPrev(x)}</div><div class="pks-name" title="${esc(x.name)}">${esc(x.name)}</div>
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
      tracks: (a.floriqa_tracks || []).sort(by).map((t) => ({ title: t.title, audio_url: t.audio_url })),
      videos: (a.floriqa_videos || []).sort(by).map((v) => ({ title: v.title, video_url: v.video_url, vertical: v.vertical })),
    };
  }

  function pageEditor(root, o) {
    const cur = o.cur;
    let draft = clone(o.start || cur);
    const start = clone(draft);
    let editingText = false;
    const changes = () => KEYS.filter((k) => JSON.stringify(draft[k] ?? null) !== JSON.stringify(cur[k] ?? null));
    root.innerHTML = `
      <div class="pg-bar card">
        <div class="grow"><b>${o.title || "Your page, as it appears on floriqa.xyz"}</b><div class="muted pg-state"></div></div>
        ${o.publicUrl ? `<a class="btn small" target="_blank" href="${esc(o.publicUrl)}">View public page ↗</a>` : ""}
        ${o.extraButtons || ""}
        <button class="btn primary pg-send">${o.sendLabel || "Send for approval"}</button>
      </div>
      <div class="pg-preview"></div>`;
    const bar = { state: $(".pg-state", root), send: $(".pg-send", root) }, pv = $(".pg-preview", root);
    // envoi avec la fenêtre de progression ; pas de publication tant que des fichiers partent encore
    let sending = 0;
    const sendAll = async (files, what) => {
      const local = files.filter((f) => !f.pkRef); if (!local.length) return new Map();
      sending++; paintBar();
      try { const urls = await Floriqa.uploadMany(`Uploading ${local.length} ${what}${local.length > 1 ? "s" : ""}`, local, (f, p) => o.upload(f, p)); return new Map(local.map((f, i) => [f, urls[i]])); }
      finally { sending--; paintBar(); }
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
    const videoBox = (v, cls) => `<div class="${cls} pg-del-wrap" data-card="${v.i}">${GRIP}<video controls preload="metadata" playsinline src="${esc(disp(v.video_url))}"></video>
        <button class="pg-x" data-vdel="${v.i}" title="Remove this video">Remove</button></div>`;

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
      pv.innerHTML = `
        <div class="artist-layout pg-edit">
          <aside class="artist-side">
            <div class="artist-photo pg-photo">${d.photo_url ? `<img src="${esc(disp(d.photo_url))}" alt="">` : `<div class="pg-empty">No photo yet</div>`}
              <button class="pg-pen" data-pen title="Change the page photo">✎</button></div>
            <div class="btn-glass" style="cursor:default">Book ${esc(d.name)} now</div>
            <div class="pg-links">${links().map((l) => `<button class="pg-chip" ${l.key ? `data-lk="${l.key}"` : `data-lx="${l.extra}"`} title="Edit or remove">${esc(l.label)}</button>`).join("")}
              <button class="pg-chip pg-plus" data-addlink title="Add a link">+</button></div>
            <div data-sort="videos">${vids.filter((v) => v.vertical).map((v) => videoBox(v, "video-v")).join("")}</div>
          </aside>
          <section>
            <div class="artist-head"><h1>${esc(d.name)}</h1>
              ${editingText ? `<input type="text" data-ed="tag" class="pg-in" placeholder="Tagline (e.g. labels, collectives)" value="${esc(d.tagline || "")}">` : `<p class="tag">${esc(d.tagline || "")}</p>`}</div>
            ${editingText
              ? `<div class="artist-bio glass"><textarea data-ed="bio" class="pg-in" style="min-height:260px" placeholder="Biography">${esc(d.bio || "")}</textarea>
                  <div class="pg-row"><button class="btn primary small" data-edok>Done</button><button class="btn small" data-edno>Cancel</button>
                  ${o.nameNote ? `<span class="muted" style="font-size:.85rem">${o.nameNote}</span>` : ""}</div></div>`
              : `${d.bio ? `<div class="artist-bio glass">${esc(d.bio)}</div>` : `<div class="artist-bio glass muted">No biography yet.</div>`}
                 <div class="pg-row" style="margin:-.4rem 0 1rem"><button class="btn small" data-edtext>✎ Edit tagline & bio</button></div>`}
            <div class="pg-vids" data-sort="videos">${vids.filter((v) => !v.vertical).map((v) => videoBox(v, "video-h")).join("")}</div>
            <div class="tracks glass">
              <div data-sort="tracks">${d.tracks.map((t, i) => `<div class="t" data-card="${i}"><div class="pg-row" style="justify-content:space-between;margin-bottom:.4rem">${GRIP}<strong style="margin:0;flex:1">${esc(t.title)}</strong>
                <span><button class="pg-x inline" data-tren="${i}">Rename</button><button class="pg-x inline" data-tdel="${i}">Remove</button></span></div>
                <audio controls preload="none" src="${esc(disp(t.audio_url))}"></audio></div>`).join("") || `<p class="muted">No tracks yet.</p>`}</div>
              <div class="pg-row" style="margin-top:1rem"><button class="btn small" data-addtrack>+ Add a track</button><button class="btn small" data-addvideo>+ Add a video</button>
                <span class="muted" style="font-size:.82rem">MP3 or WAV, MP4 video</span></div>
            </div>
            <div class="glass pg-gallery" data-sort="gallery">
              ${d.gallery.map((u, i) => `<div class="pg-del-wrap" data-card="${i}">${GRIP}<a href="${esc(disp(u))}" target="_blank"><img loading="lazy" src="${esc(disp(u))}" alt=""></a><button class="pg-x" data-gdel="${i}" title="Remove">×</button></div>`).join("")}
              <button class="pg-addph" data-addphoto>+<span>Add photos</span></button>
            </div>
          </section>
        </div>`;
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
    const getFiles = async (btn, kind, accept, multiple, refs = false) => {
      const src = o.pressKit ? await sourceMenu(btn) : "pc";
      if (!src) return [];
      if (src === "pc") return pick(accept, multiple);
      const fl = (await pickPressKit(o.pressKit, kind, multiple, refs)) || [];
      return kind === "image" && !refs ? Promise.all(fl.map((f) => shrink(f))) : fl;
    };
    // un fichier du press kit n'est pas recopié : la page affiche le même fichier
    const refUrl = (x, kind) => Floriqa.pkPublic(kind === "audio" ? x.storage_path : (x.preview_path || x.storage_path));
    const refVertical = async (x) => { const [u] = await o.pressKit.sign([x.storage_path]).catch(() => []); if (!u) return false;
      return new Promise((r) => { const v = document.createElement("video"); v.preload = "metadata"; v.onloadedmetadata = () => r(v.videoHeight > v.videoWidth); v.onerror = () => r(false); v.src = u; }); };
    const wire = () => {
      // nouvel ordre : les cartes sont déjà à leur place, on range la liste et on renumérote sans tout recharger
      $$("[data-sort]", pv).forEach((box) => sortCards(box, (order) => {
        const key = box.dataset.sort, slots = [...order].sort((a, b) => a - b), old = [...draft[key]];
        order.forEach((from, k) => { draft[key][slots[k]] = old[from]; });
        $$(":scope > [data-card]", box).forEach((c, k) => { c.dataset.card = slots[k]; for (const n of ["gdel", "vdel", "tdel", "tren"]) { const b = $(`[data-${n}]`, c); if (b) b.dataset[n] = slots[k]; } });
        paintBar();
      }));
      on("[data-pen]", async (b) => {
        let [f] = await getFiles(b, "image", "image/*", false); if (!f) return;
        f = await Floriqa.cropImage(f, { aspect: 1, maxSize: 2400, title: "Crop — page photo (same shape as on the artist card)" }); if (!f) return;
        const u = (await sendAll([f], "photo")).get(f); if (u) { draft.photo_url = u; render(); }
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
      on("[data-vdel]", (b) => { if (confirm("Remove this video from the page?")) { draft.videos.splice(+b.dataset.vdel, 1); render(); } });
      on("[data-gdel]", (b) => { draft.gallery.splice(+b.dataset.gdel, 1); render(); });
      on("[data-addtrack]", async (b) => {
        const files = await getFiles(b, "audio", "audio/*", true, true); if (!files.length) return;
        const up = await sendAll(files, "track");
        for (const f of files) { if (f.pkRef) { draft.tracks.push({ title: fileTitle(f.pkRef.name), audio_url: refUrl(f.pkRef, "audio") }); continue; } const u = up.get(f); if (u) draft.tracks.push({ title: fileTitle(f.name), audio_url: u }); }
        render();
      });
      on("[data-addvideo]", async (b) => {
        const files = await getFiles(b, "video", "video/*", true, true); if (!files.length) return;
        const up = await sendAll(files, "video");
        for (const f of files) {
          if (f.pkRef) { draft.videos.push({ title: fileTitle(f.pkRef.name), video_url: refUrl(f.pkRef, "video"), vertical: await refVertical(f.pkRef) }); continue; }
          const vert = await isVerticalVideo(f); const u = up.get(f); if (u) draft.videos.push({ title: fileTitle(f.name), video_url: u, vertical: vert });
        }
        render();
      });
      on("[data-addphoto]", async (b) => {
        const files = await getFiles(b, "image", "image/*", true, true); if (!files.length) return;
        const up = await sendAll(files, "photo");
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
    return { get draft() { return draft; }, changes };
  }
  Object.assign(Floriqa, { pageEditor, pageOf, PAGE_LABELS: LABELS });
})();
