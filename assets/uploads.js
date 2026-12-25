// Floriqa — file d'envoi des gros fichiers (press kits)
// Tous les fichiers restent affichés avec leur avancement. Chaque fichier part en morceaux gardés par le serveur, et une copie attend dans le
// navigateur (IndexedDB) : si la page est actualisée ou fermée, l'envoi reprend au retour, au morceau près.
(function () {
  const F = window.Floriqa; if (!F) return;
  const esc = F.esc, MB = 1048576, SMALL = 8 * MB, now = () => Date.now(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const size = (n) => n >= 1024 * MB ? (n / 1024 / MB).toFixed(2) + " GB" : n >= 10 * MB ? Math.round(n / MB) + " MB" : (n / MB).toFixed(1) + " MB";
  // ---------- mémoire du navigateur : fiches et fichiers séparés ----------
  let dbp = null;
  const db = () => dbp ||= new Promise((ok, no) => { const r = indexedDB.open("floriqa-uploads", 1); r.onupgradeneeded = () => { r.result.createObjectStore("jobs", { keyPath: "id" }); r.result.createObjectStore("files"); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }).catch((e) => { dbp = null; throw e; });
  const tx = async (st, mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(st, mode), q = fn(t.objectStore(st)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error || new Error("storage")); }); };
  const KEEP = ["id", "user", "kind", "batch", "artist_id", "artist_name", "name", "type", "size", "path", "upload", "part", "meta", "added", "step", "sent", "error", "whole", "off"];
  const save = (j) => tx("jobs", "readwrite", (s) => s.put(Object.fromEntries(KEEP.map((k) => [k, j[k]])))).catch(() => {});
  const forget = async (j) => { mem.delete(j.id); for (const st of ["jobs", "files"]) await tx(st, "readwrite", (s) => s.delete(j.id)).catch(() => {}); };

  const jobs = new Map(), mem = new Map(), waits = new Map(), kinds = {}, bc = "BroadcastChannel" in window ? new BroadcastChannel("floriqa-uploads") : null;
  // étapes : wait (en attente), send, finish, sent (reçu, demande du lot à faire), done, error, file (fichier à rechoisir), other (dans un autre onglet)
  let user = null, box = null, t0 = 0, b0 = 0, hideT = 0;
  const store = () => F.pkStore(F.sb), call = async (body) => { const { data, error } = await F.sb.functions.invoke(body.action.startsWith("mp_") ? "floriqa-pkup" : "floriqa-pk", { body }); if (error) { const e = new Error(error.message || "server"); e.status = error.context?.status; throw e; } return data || {}; };
  const list = () => [...jobs.values()].sort((a, b) => a.added - b.added), live = (j) => !["done", "error", "file"].includes(j.step);
  const tell = (j, type = "at") => bc?.postMessage({ type, id: j.id, user, sent: j.sent, step: j.step });

  // ---------- fenêtre ----------
  const row = (j) => { const e = document.createElement("div"); e.className = "uq-f"; e.dataset.id = j.id; e.innerHTML = `<div class="uq-t"><span class="uq-n" title="${esc(j.name)}">${esc(j.name)}</span><b></b><button type="button" class="uq-x" aria-label="Cancel ${esc(j.name)}" title="Cancel">✕</button></div><div class="uq-b"><i></i></div><div class="uq-s"></div>`;
    e.querySelector(".uq-x").onclick = () => j.step === "done" ? clear(j) : cancel(j); return e; };
  // fichier arrivé : retiré de la liste seulement (il reste dans le press kit et dans le total)
  const clear = (j) => { j.off = true; if (list().some((x) => x.step !== "done")) save(j); show(); };
  function paint() {
    const all = list(); if (!all.length) { box?.remove(); box = null; return; }
    if (!box) { box = document.createElement("div"); box.className = "up-panel uq"; box.setAttribute("role", "status"); box.innerHTML = `<div class="up-h"><b></b><span class="up-pct"></span></div><div class="up-bar"><i></i></div><div class="up-line muted"></div><div class="uq-list"></div><p class="up-warn"></p>`;
      F.dock(box, "uploads"); }
    const $ = (s) => box.querySelector(s), total = all.reduce((t, j) => t + j.size, 0) || 1, got = all.reduce((t, j) => t + Math.min(j.sent || 0, j.size), 0), left = all.filter(live), bad = all.filter((j) => ["error", "file"].includes(j.step)), ok = all.filter((j) => j.step === "done").length, who = [...new Set(all.map((j) => j.artist_name))];
    const pc = left.length ? Math.min(99, Math.floor(got / total * 100)) : bad.length ? Math.floor(got / total * 100) : 100, sec = (now() - t0) / 1000, sp = t0 && sec > 5 ? (got - b0) / sec : 0, eta = sp > 0 && left.length ? Math.round(left.reduce((t, j) => t + j.size - Math.min(j.sent || 0, j.size), 0) / sp / 60) : null;
    $(".up-h b").textContent = left.length ? `Uploading to ${who.length === 1 ? `${who[0]}'s press kit` : `${who.length} press kits`}` : bad.length ? `${bad.length} file${bad.length > 1 ? "s" : ""} to check` : `✓ Done — ${ok} file${ok > 1 ? "s" : ""} uploaded`;
    $(".up-pct").textContent = pc + " %"; $(".up-bar i").style.width = pc + "%";
    $(".up-line").textContent = `${ok} of ${all.length} file${all.length > 1 ? "s" : ""} · ${size(got)} of ${size(total)}${eta != null ? ` · about ${eta < 1 ? "1 min" : eta < 90 ? eta + " min" : Math.round(eta / 60) + " h"} left` : ""}`;
    const L = $(".uq-list"); [...L.children].forEach((e) => (jobs.has(e.dataset.id) && !jobs.get(e.dataset.id).off) || e.remove());
    for (const j of all) { if (j.off) continue;
      const e = [...L.children].find((x) => x.dataset.id === j.id) || L.appendChild(row(j)), p = j.step === "done" ? 100 : Math.min(99, Math.floor(Math.min(j.sent || 0, j.size) / (j.size || 1) * 100));
      e.className = `uq-f ${j.step}`; e.querySelector("b").textContent = j.step === "done" ? "✓" : p + " %"; e.querySelector(".uq-b i").style.width = p + "%"; const x = e.querySelector(".uq-x"), t = j.step === "done" ? "Remove from this list" : "Cancel"; x.hidden = j.step === "finish"; if (x.title !== t) { x.title = t; x.setAttribute("aria-label", `${t}: ${j.name}`); }
      const s = e.querySelector(".uq-s"), txt = { wait: `Waiting · ${size(j.size)}`, send: j.net ? "Connection lost, trying again…" : `${size(j.sent || 0)} of ${size(j.size)}`, finish: "Finishing…", sent: "Received", done: size(j.size), other: `Uploading in another tab · ${size(j.size)}`, error: `Failed: ${j.error || "error"}`, file: "The browser could not keep this file. Choose it again to continue." }[j.step] || "";
      if (s.dataset.k !== j.step + txt) { s.dataset.k = j.step + txt; s.textContent = txt;
        if (j.step === "error") { const b = document.createElement("button"); b.type = "button"; b.textContent = "Try again"; b.onclick = async () => { j.error = null; const only = j.meta?.up && kinds[j.kind]?.batch; j.step = only ? "sent" : "wait"; await save(j); only ? settle(j) : pump(); }; s.append(" ", b); }
        if (j.step === "file") { const l = document.createElement("label"); l.textContent = "Choose the file"; const i = document.createElement("input"); i.type = "file"; i.hidden = true; i.onchange = async () => { const f = i.files[0]; if (!f) return; const g = F.scrub ? await F.scrub(f) : f; if (g.size !== j.size) return F.toast("This is not the same file (different size).", "err"); mem.set(j.id, g); keep(j, g); j.step = "wait"; pump(); }; l.append(i); s.append(" ", l); } }
    }
    const lost = left.some((j) => j.kept === false); $(".up-warn").hidden = !left.length; $(".up-warn").textContent = lost ? "Keep this tab open until the end." : left.some((j) => j.kept === undefined && mem.has(j.id)) ? "Preparing… don't refresh yet." : "You can refresh the page: the upload continues. If you close it, it resumes when you come back.";
  }
  let pt = 0; const show = () => { if (!pt) pt = setTimeout(() => { pt = 0; paint(); }, 120); };
  addEventListener("beforeunload", (e) => { if (list().some((j) => live(j) && mem.has(j.id) && j.kept !== true)) { e.preventDefault(); e.returnValue = ""; } });

  // copie du fichier dans le navigateur ; sans place, l'envoi continue mais l'onglet doit rester ouvert
  async function keep(j, f) {
    try { const q = await navigator.storage?.estimate?.(); if (q?.quota && q.quota - q.usage < f.size * 1.1) throw new Error("space"); await tx("files", "readwrite", (s) => s.put(f, j.id)); j.kept = jobs.has(j.id); if (!j.kept) forget(j); }
    catch { j.kept = false; } show();
  }
  const fileOf = async (j) => mem.get(j.id) || (await tx("files", "readonly", (s) => s.get(j.id)).catch(() => null)) || null;

  // ---------- envoi ----------
  // quelqu'un attend une photo du press kit : le prochain morceau la laisse passer
  const yieldLine = async (j) => { while (F.holdUploads > 0 && !j.stop) await wait(300); if (j.stop) throw Object.assign(new Error("cancelled"), { stop: true }); };
  const put = async (j, url, blob, base, type) => { await yieldLine(j); return send1(j, url, blob, base, type); };
  const send1 = (j, url, blob, base, type) => new Promise((ok, no) => { const x = new XMLHttpRequest(); (j.xhr ||= new Set()).add(x); x.open("PUT", url); if (type) x.setRequestHeader("Content-Type", type); x.timeout = 20 * 60000;
    const end = (fn, v) => { j.xhr.delete(x); base.delete(x); fn(v); }; x.upload.onprogress = (e) => { base.set(x, e.loaded); j.net = false; count(j); };
    x.onload = () => x.status >= 200 && x.status < 300 ? end(ok) : end(no, Object.assign(new Error(`refused (${x.status})`), { status: x.status })); x.onerror = x.ontimeout = () => end(no, Object.assign(new Error("connection lost"), { status: 0 })); x.onabort = () => end(no, Object.assign(new Error("cancelled"), { stop: true })); x.send(blob); });
  let told = 0; const count = (j) => { j.sent = Math.min(j.size, (j.ok || 0) + [...(j.fly?.values() || [])].reduce((t, n) => t + n, 0)); show(); if (now() - told > 700) { told = now(); tell(j); } };
  // on insiste tant que c'est la connexion ; une vraie erreur s'arrête après quelques essais
  async function again(j, fn) { for (let k = 0, hard = 0; ; k++) { if (j.stop) throw Object.assign(new Error("cancelled"), { stop: true }); try { return await fn(); } catch (e) { if (e.stop || j.stop) throw e; const net = !e.status || !navigator.onLine; if (net ? k > 200 : ++hard > 5) throw e; j.net = true; show(); await Promise.race([wait(Math.min(20000, 1000 * 2 ** Math.min(k, 5))), new Promise((r) => addEventListener("online", r, { once: true }))]); } } }
  async function send(j, f) {
    if (f.size > SMALL && !j.whole) { try { return await inParts(j, f); } catch (e) { if (e.stop || j.stop || !e.status || j.ok > 0) throw e; console.warn("upload in parts refused, sending in one go", e); j.xhr?.forEach((x) => x.abort()); j.whole = true; j.upload = null; await save(j); } }
    j.fly = new Map(); { j.ok = 0; await again(j, async () => { const { url } = await call({ action: "put", path: j.path }); if (!url) throw Object.assign(new Error("not allowed"), { status: 403 }); await put(j, url, f, j.fly, j.type); }); }
  }
  async function inParts(j, f) {
    j.fly = new Map();
    for (let turn = 0; turn < 3; turn++) {
      let have = new Map();
      if (j.upload) { const r = await again(j, () => call({ action: "mp_list", path: j.path, upload: j.upload, size: j.size })); if (r.complete) return; if (r.gone) j.upload = null; else have = new Map((r.parts || []).map((x) => [x.n, x.size])); }
      if (!j.upload) { j.part = Math.max(5 * MB, Math.ceil(j.size / 900)); j.upload = (await again(j, () => call({ action: "mp_start", path: j.path, type: j.type }))).upload; await save(j); }
      const n = Math.ceil(j.size / j.part), len = (k) => Math.min(j.part, j.size - (k - 1) * j.part), todo = []; j.ok = 0;
      for (let k = 1; k <= n; k++) have.get(k) === len(k) ? j.ok += len(k) : todo.push(k); count(j); if (!t0) { t0 = now(); b0 = list().reduce((t, x) => t + (x.sent || 0), 0); }
      let urls = {}, at = 0;
      const lane = async () => { while (todo.length) { const k = todo.shift();
        await again(j, async () => { if (!urls[k] || now() - at > 5 * 3600000) { urls = (await call({ action: "mp_urls", path: j.path, upload: j.upload, parts: [k, ...todo.slice(0, 30)] })).urls || {}; at = now(); }
          try { await put(j, urls[k], f.slice((k - 1) * j.part, (k - 1) * j.part + len(k)), j.fly); } catch (e) { if (e.status) delete urls[k]; throw e; } });
        j.ok += len(k); count(j); save(j); } };
      await Promise.all(Array.from({ length: list().filter((x) => x.step === "send").length > 1 ? 1 : 2 }, lane));
      const r = await again(j, () => call({ action: "mp_done", path: j.path, upload: j.upload, size: j.size })); if (r.ok) return; if (r.gone) j.upload = null; // un morceau manque : on recompte et on complète
    }
    throw new Error("the file could not be put back together");
  }
  const locked = (j, fn) => navigator.locks ? navigator.locks.request("floriqa-upload-" + j.id, { ifAvailable: true }, (l) => l ? fn() : (j.step = "other", show())) : fn();
  let busy = 0;
  function pump() {
    show();
    for (const j of list()) { if (busy >= 3) break; if (!["wait", "other"].includes(j.step) || j.run || !kinds[j.kind]) continue; j.run = true; busy++;
      locked(j, async () => { try {
          // un autre onglet l'a peut-être fini entre-temps
          const last = await tx("jobs", "readonly", (s) => s.get(j.id)).catch(() => j); if (!last && !mem.has(j.id)) { jobs.delete(j.id); return; }
          if (last && last !== j) for (const k of ["step", "upload", "part", "meta", "sent"]) if (last[k] !== undefined) j[k] = last[k]; if (["done", "sent"].includes(j.step)) return;
          const f = await fileOf(j); if (!f && !j.meta.up) { j.step = "file"; await save(j); return; }
          if (!mem.has(j.id)) j.kept = true;
          j.step = "send"; j.net = false; if (!t0) { t0 = now(); b0 = list().reduce((t, x) => t + (x.sent || 0), 0); } show();
          if (!j.meta.up) { await send(j, f); j.meta.up = true; } j.sent = j.size; j.step = "finish"; await save(j); tell(j); show();
          if (kinds[j.kind].each) await kinds[j.kind].each(j, f);
          j.step = kinds[j.kind].batch ? "sent" : "done"; await save(j); await tx("files", "readwrite", (s) => s.delete(j.id)).catch(() => {}); mem.delete(j.id); tell(j);
        } catch (e) { if (e.stop) return; j.step = "error"; j.error = e.message || "error"; j.net = false; await save(j); tell(j); } })
      .finally(async () => { j.run = false; busy--; await settle(j); pump(); }); }
  }
  // lot terminé : la demande de l'artiste part en une fois, puis la page affiche les nouveaux fichiers
  async function settle(j) {
    const b = list().filter((x) => x.batch === j.batch); if (b.some((x) => live(x) && x.step !== "sent") || b.some((x) => x.run)) return;
    const got = b.filter((x) => x.step === "sent"); if (got.length && !got[0].asked) { got.forEach((x) => { x.asked = true; }); let err = null; try { await kinds[j.kind].batch(got); } catch (e) { err = e; } for (const x of got) { x.asked = false; x.step = err ? "error" : "done"; x.error = err ? err.message || "error" : null; await save(x); tell(x); } }
    const w = waits.get(j.batch), res = { ok: b.filter((x) => x.step === "done").length, bad: b.filter((x) => ["error", "file"].includes(x.step)).length };
    if (w) { waits.delete(j.batch); w(res); } else if (res.ok) dispatchEvent(new CustomEvent("floriqa-uploaded", { detail: { kind: j.kind, artist_id: j.artist_id } }));
    if (!list().some((x) => x.step !== "done")) { // tout est arrivé : la fenêtre le dit, puis s'efface
      for (const x of list()) await forget(x); t0 = 0; dispatchEvent(new Event("floriqa-uploads-done")); clearTimeout(hideT); show(); hideT = setTimeout(() => { if (list().every((x) => x.step === "done")) { jobs.clear(); show(); } }, 8000); }
  }
  async function cancel(j) {
    if (j.step === "other") return F.toast("This file is uploading in another tab: cancel it there.", "err"); if ((j.sent || 0) > 0 && !confirm(`Cancel the upload of "${j.name}"?`)) return;
    j.stop = true; j.xhr?.forEach((x) => x.abort()); jobs.delete(j.id); tell(j, "gone"); await forget(j);
    if (j.meta?.up) store().remove([j.path]); else if (j.upload) call({ action: "mp_abort", path: j.path, upload: j.upload }).catch(() => {});
    const rest = list().find((x) => x.batch === j.batch); if (rest) settle(rest); else { waits.get(j.batch)?.({ ok: 0, bad: 0 }); waits.delete(j.batch); if (!list().some((x) => x.step !== "done")) { list().forEach(forget); jobs.clear(); } } show();
  }
  if (bc) bc.onmessage = async ({ data: m }) => { if (!user || m.user !== user) return; let j = jobs.get(m.id);
    if (m.type === "gone") { if (j && !j.run) { jobs.delete(m.id); show(); } return; }
    if (!j) { const r = await tx("jobs", "readonly", (s) => s.get(m.id)).catch(() => null); if (!r || jobs.has(m.id)) return; j = { ...r, step: "other" }; jobs.set(j.id, j); }
    if (j.run) return; j.sent = m.sent; j.step = ["done", "error"].includes(m.step) ? m.step : "other"; if (m.step === "done" && list().every((x) => x.step === "done")) { clearTimeout(hideT); hideT = setTimeout(() => { if (list().every((x) => x.step === "done")) { jobs.clear(); show(); } }, 8000); } show(); };
  setInterval(() => { if (list().some((j) => j.step === "other" && !j.run)) pump(); }, 4000); // l'autre onglet s'est fermé : celui-ci prend la suite

  F.uploads = {
    busy: () => list().some(live),
    // items : [{ file, meta }] ; la promesse se termine quand le lot est entièrement traité
    add(kind, artist, items, pathOf) {
      const batch = crypto.randomUUID(), base = now(); clearTimeout(hideT); if (list().every((j) => j.step === "done")) { jobs.clear(); t0 = 0; } navigator.storage?.persist?.().catch(() => {});
      const mine = items.map(({ file, meta }, i) => ({ id: crypto.randomUUID(), user, kind, batch, artist_id: artist.id, artist_name: artist.name, name: file.name, type: file.type || "application/octet-stream", size: file.size, path: pathOf(file), meta: meta || {}, added: base + i / 1000, step: "prep", sent: 0, file }));
      mine.forEach((j) => { jobs.set(j.id, j); mem.set(j.id, j.file); }); show(); const done = new Promise((r) => waits.set(batch, r));
      // informations cachées (GPS…) retirées avant tout, puis copie dans le navigateur pendant que l'envoi commence
      (async () => { for (const j of mine) { const f = F.scrub ? await F.scrub(j.file) : j.file; delete j.file; if (j.stop) continue; mem.set(j.id, f); j.size = f.size; j.step = "wait"; await save(j); tell(j); keep(j, f); pump(); } })();
      return done;
    },
    // au chargement de la page : reprend ce qui n'était pas fini
    async start(uid, handlers) {
      user = uid; Object.assign(kinds, handlers); const rows = await tx("jobs", "readonly", (s) => s.getAll()).catch(() => []);
      for (const r of rows || []) { if (r.user !== uid || !handlers[r.kind] || jobs.has(r.id)) continue; if (["send", "finish", "prep"].includes(r.step)) r.step = "wait"; if (r.step === "file") r.step = "wait"; jobs.set(r.id, r); }
      if (jobs.size && list().every((j) => j.step === "done")) { for (const j of list()) await forget(j); jobs.clear(); }
      const b = new Set(); for (const j of list()) if (j.step === "sent" && !b.has(j.batch)) { b.add(j.batch); settle(j); } pump();
    },
  };
})();
