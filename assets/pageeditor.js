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
  const fileTitle = (n) => n.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
  const isVerticalVideo = (file) => new Promise((res) => {
    const v = document.createElement("video"); v.preload = "metadata";
    v.onloadedmetadata = () => { res(v.videoHeight > v.videoWidth); URL.revokeObjectURL(v.src); };
    v.onerror = () => res(false); v.src = URL.createObjectURL(file);
  });
  const pick = (accept, multiple = false) => new Promise((res) => {
    const i = document.createElement("input"); i.type = "file"; i.accept = accept; i.multiple = multiple;
    i.onchange = () => res([...i.files]); i.click();
  });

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
    const busy = (on, msg) => { bar.send.disabled = on; if (on) toast(msg || "Uploading…"); };
    const links = () => [
      ...LINK_TYPES.filter(([k]) => draft[k]).map(([k, l]) => ({ key: k, label: l, url: draft[k] })),
      ...(draft.extra_links || []).map((x, i) => ({ extra: i, label: x.label, url: x.url })),
    ];
    const videoBox = (v, cls) => `<div class="${cls} pg-del-wrap"><video controls preload="metadata" playsinline src="${esc(media(v.video_url))}"></video>
        <button class="pg-x" data-vdel="${v.i}" title="Remove this video">Remove</button></div>`;

    const render = () => {
      const d = draft, ch = changes(), same = JSON.stringify(draft) === JSON.stringify(start);
      const vids = d.videos.map((v, i) => ({ ...v, i }));
      bar.state.innerHTML = ch.length
        ? `${ch.length} change${ch.length > 1 ? "s" : ""} not live yet: ${ch.map((k) => LABELS[k]).join(", ")}${o.pendingIncluded ? " · includes the waiting request" : ""}`
        : (o.idleText || "No change yet. Edit anything below — this preview shows the result.");
      const waiting = o.pendingIncluded && same;
      bar.send.disabled = !ch.length || waiting;
      bar.send.textContent = waiting ? (o.waitingLabel || "Waiting for approval") : (o.sendLabel || "Send for approval");
      pv.innerHTML = `
        <div class="artist-layout pg-edit">
          <aside class="artist-side">
            <div class="artist-photo pg-photo">${d.photo_url ? `<img src="${esc(media(d.photo_url))}" alt="">` : `<div class="pg-empty">No photo yet</div>`}
              <button class="pg-pen" data-pen title="Change the page photo">✎</button></div>
            <div class="btn-glass" style="cursor:default">Book ${esc(d.name)} now</div>
            <div class="pg-links">${links().map((l) => `<button class="pg-chip" ${l.key ? `data-lk="${l.key}"` : `data-lx="${l.extra}"`} title="Edit or remove">${esc(l.label)}</button>`).join("")}
              <button class="pg-chip pg-plus" data-addlink title="Add a link">+</button></div>
            ${vids.filter((v) => v.vertical).map((v) => videoBox(v, "video-v")).join("")}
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
            ${vids.filter((v) => !v.vertical).map((v) => videoBox(v, "video-h")).join("")}
            <div class="tracks glass">
              ${d.tracks.map((t, i) => `<div class="t"><div class="pg-row" style="justify-content:space-between;margin-bottom:.4rem"><strong style="margin:0">${esc(t.title)}</strong>
                <span><button class="pg-x inline" data-tren="${i}">Rename</button><button class="pg-x inline" data-tdel="${i}">Remove</button></span></div>
                <audio controls preload="none" src="${esc(media(t.audio_url))}"></audio></div>`).join("") || `<p class="muted">No tracks yet.</p>`}
              <div class="pg-row" style="margin-top:1rem"><button class="btn small" data-addtrack>+ Add a track</button><button class="btn small" data-addvideo>+ Add a video</button>
                <span class="muted" style="font-size:.82rem">MP3 or WAV, MP4 video · 50 MB max</span></div>
            </div>
            <div class="glass pg-gallery">
              ${d.gallery.map((u, i) => `<div class="pg-del-wrap"><a href="${esc(media(u))}" target="_blank"><img loading="lazy" src="${esc(media(u))}" alt=""></a><button class="pg-x" data-gdel="${i}" title="Remove">×</button></div>`).join("")}
              <button class="pg-addph" data-addphoto>+<span>Add photos</span></button>
            </div>
          </section>
        </div>`;
      wire();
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
    const wire = () => {
      on("[data-pen]", async () => {
        let [f] = await pick("image/*"); if (!f) return;
        f = await Floriqa.cropImage(f, { aspect: 1, title: "Crop — page photo" }); if (!f) return;
        busy(true); const u = await o.upload(f); busy(false); if (u) { draft.photo_url = u; render(); }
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
      on("[data-tren]", (b) => { const t = draft.tracks[+b.dataset.tren], n = prompt("Track title:", t.title); if (n && n.trim()) { t.title = n.trim().slice(0, 120); render(); } });
      on("[data-vdel]", (b) => { if (confirm("Remove this video from the page?")) { draft.videos.splice(+b.dataset.vdel, 1); render(); } });
      on("[data-gdel]", (b) => { draft.gallery.splice(+b.dataset.gdel, 1); render(); });
      on("[data-addtrack]", async () => {
        const files = await pick("audio/*", true); if (!files.length) return;
        busy(true, `Uploading ${files.length} track${files.length > 1 ? "s" : ""}…`);
        for (const f of files) { const u = await o.upload(f); if (u) draft.tracks.push({ title: fileTitle(f.name), audio_url: u }); }
        busy(false); render();
      });
      on("[data-addvideo]", async () => {
        const files = await pick("video/*", true); if (!files.length) return;
        busy(true, "Uploading video…");
        for (const f of files) { const vert = await isVerticalVideo(f); const u = await o.upload(f); if (u) draft.videos.push({ title: fileTitle(f.name), video_url: u, vertical: vert }); }
        busy(false); render();
      });
      on("[data-addphoto]", async () => {
        const files = await pick("image/*", true); if (!files.length) return;
        busy(true);
        for (const f of files) { const u = await o.upload(f); if (u) draft.gallery.push(u); }
        busy(false); render();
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
