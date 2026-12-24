// Floriqa — même volume ressenti pour toutes les musiques et vidéos des pages publiques (admin, en arrière-plan)
// Chaque fichier est mesuré (LUFS). S'il s'écarte de la cible, une copie réglée est créée pour l'écoute ; l'original n'est jamais modifié.
(() => {
  const F = window.Floriqa, TARGET = -12, NEAR = 1, MAXUP = 30, CORE = F.FF_CORE || "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/";
  // moteur audio (ffmpeg) dans un processus à part : la page reste fluide
  const engine = async (tick) => {
    F._ffwasm ||= fetch(CORE + "ffmpeg-core.wasm").then((r) => { if (!r.ok) throw new Error("engine"); return r.blob(); }).then((b) => URL.createObjectURL(b)).catch((e) => { F._ffwasm = null; throw e; });
    const wasm = await F._ffwasm, js = `importScripts(${JSON.stringify(CORE + "ffmpeg-core.js")});
      let core, log = "";
      onmessage = async ({ data: m }) => { try {
        if (!core) { core = await createFFmpegCore({ mainScriptUrlOrBlob: ${JSON.stringify(CORE + "ffmpeg-core.js")} + "#" + btoa(JSON.stringify({ wasmURL: ${JSON.stringify(wasm)}, workerURL: "" })) }); core.setLogger((x) => { log += x.message + "\\n"; }); core.setProgress((x) => postMessage({ at: x.time / 1e6 })); core.FS.mkdir("/in"); }
        if (m.put) { core.FS.mount(core.FS.filesystems.WORKERFS, { blobs: [{ name: m.put, data: m.blob }] }, "/in"); return postMessage({ ok: 1 }); }
        if (m.get) { const b = core.FS.readFile(m.get); return postMessage({ ok: 1, buf: b.buffer }, [b.buffer]); }
        log = ""; core.setTimeout(-1); core.exec(...m.run); const ret = core.ret; core.reset(); postMessage({ ok: 1, ret, log });
      } catch (e) { postMessage({ err: String(e?.message || e) }); } };`;
    const u = URL.createObjectURL(new Blob([js], { type: "text/javascript" })), w = new Worker(u);
    const ask = (m, tr) => new Promise((ok, no) => { w.onmessage = ({ data }) => "at" in data ? tick(data.at) : data.err ? no(new Error(data.err)) : ok(data); w.onerror = (e) => no(new Error(e.message || "engine")); w.postMessage(m, tr || []); });
    return { put: (n, blob) => ask({ put: n, blob }), get: async (n) => (await ask({ get: n })).buf, run: (...a) => ask({ run: ["-nostdin", "-hide_banner", "-y", ...a] }), end: () => { w.terminate(); URL.revokeObjectURL(u); } };
  };
  const read = (log) => { const s = log.slice(log.lastIndexOf("Summary:")), i = /I:\s+(-?[\d.]+) LUFS/.exec(s), p = /Peak:\s+(-?[\d.]+) dBFS/.exec(s); return i && log.includes("Summary:") ? { i: +i[1], p: p ? +p[1] : 0 } : null; };
  // renvoie { lufs, blob } ; blob = null si le fichier est déjà au bon niveau ou n'a pas de son
  F.levelSound = async (blob, ext, film, set, onTime = () => {}) => {
    const keep = !film && (set || /^(wav|aiff?|flac)$/.test(ext)); // trop lourd pour une page : toujours une copie MP3
    let base = 0, last = 0; const e = await engine((t) => { if (t > 0) { last = Math.max(last, t); onTime(base + t); } });
    try {
      const src = "/in/in." + ext, out = film ? "out.mp4" : "out.mp3"; await e.put("in." + ext, blob);
      const m = read((await e.run("-i", src, "-vn", "-af", "ebur128=peak=sample:framelog=verbose", "-f", "null", "-")).log);
      if (!m || m.i < -60) return { lufs: null, blob: null };
      if (!keep && Math.abs(m.i - TARGET) <= NEAR) return { lufs: m.i, blob: null };
      let g = Math.min(MAXUP, TARGET - m.i), after = null;
      // le limiteur garde les crêtes sous -1 dB ; s'il retient trop, on corrige le niveau une fois ou deux
      for (let k = 0; k < (set ? 2 : 3); k++) {
        base += last; last = 0;
        const af = `volume=${g.toFixed(2)}dB,alimiter=limit=0.84:level=disabled:attack=5:release=60,ebur128=peak=sample:framelog=verbose`;
        const r = await e.run("-i", src, ...(film ? ["-map", "0:v:0", "-map", "0:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart"] : ["-map", "0:a:0", "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", set ? "192k" : "256k", "-ar", "44100"]), "-af", af, out);
        after = read(r.log); if (r.ret || !after) throw new Error("render");
        const d = TARGET - after.i; if (Math.abs(d) <= (set ? 1.5 : .5) || g + d > MAXUP) break; g += d;
      }
      return { lufs: m.i, after: after.i, blob: new Blob([await e.get(out)], { type: film ? "video/mp4" : "audio/mpeg" }) };
    } finally { e.end(); }
  };
  // toutes les musiques et vidéos publiées : règle celles qui ne l'ont pas encore été, retire les copies qui ne servent plus
  F.soundAll = async (client) => {
    if (F._soundBusy) return void (F._soundAgain = true); F._soundBusy = true; let w = null; const stay = (ev) => { ev.preventDefault(); ev.returnValue = ""; };
    try {
      const [{ data: ar }, { data: so }] = await Promise.all([client.from("floriqa_artists").select("id, name, published, floriqa_tracks(title, audio_url, is_set), floriqa_videos(video_url)"), client.from("floriqa_sound").select("key, url")]);
      if (!ar?.length || !so) return;
      const all = (a) => [...a.floriqa_tracks.map((t) => ({ u: t.audio_url, a, n: t.title, set: t.is_set })), ...a.floriqa_videos.map((v) => ({ u: v.video_url, a, film: true, n: `${a.name}, video` }))].filter((x) => x.u);
      const used = new Set(ar.flatMap(all).map((x) => F.lightKey(x.u))), has = new Set(so.map((x) => x.key)), store = F.pkStore(client);
      for (const x of so.filter((y) => !used.has(y.key))) { if (!(await client.from("floriqa_sound").delete().eq("key", x.key)).error && x.url) await store.remove([F.pkPathOf(x.url)]); }
      const todo = []; for (const x of ar.filter((a) => a.published).flatMap(all)) { x.k = F.lightKey(x.u); if (!has.has(x.k)) { has.add(x.k); todo.push(x); } }
      todo.sort((x, y) => !!x.film - !!y.film); // la musique et les sets d'abord
      if (!todo.length) return;
      w = document.createElement("div"); w.className = "up-panel"; w.innerHTML = `<div class="up-h"><b>Levelling the sound</b><span class="up-pct"></span></div><div class="up-bar"><i></i></div><div class="up-line muted"></div><p class="up-warn">Same loudness for every track and video. You can keep working: just leave this tab open.</p>`; F.dock(w, "sound");
      addEventListener("beforeunload", stay); let bad = 0;
      for (const [i, x] of todo.entries()) {
        w.querySelector(".up-pct").textContent = `${i + 1} / ${todo.length}`; w.querySelector(".up-bar i").style.width = i / todo.length * 100 + "%"; w.querySelector(".up-line").textContent = x.n || "";
        try {
          const pk = F.pkPathOf(x.u), src = pk ? (await store.createSignedUrl(pk, 7200)).data?.signedUrl : F.media(x.u), raw = await F.politeBlob(src, (n, wait) => { w.querySelector(".up-line").textContent = `${x.n || ""} · ${wait ? "paused while you work" : `reading ${Math.round(n / 1e6)} MB`}`; });
          const res = await F.levelSound(raw, (x.u.split("?p=").pop().split(/[?#]/)[0].match(/\.(\w{2,4})$/) || [0, x.film ? "mp4" : "mp3"])[1].toLowerCase(), x.film, x.set, (s) => { if (s > 60) w.querySelector(".up-line").textContent = `${x.n || ""} · ${Math.floor(s / 60)} min processed`; }); let url = null;
          if (res.blob) { const path = `ovh/${x.a.id}/site/${x.k.normalize("NFD").replace(/[^A-Za-z0-9._-]+/g, "_").slice(-90)}.${x.film ? "mp4" : "mp3"}`; const { error } = await store.upload(path, res.blob, { contentType: res.blob.type }); if (error) throw error; url = F.pkPublic(path); }
          const { error } = await client.from("floriqa_sound").upsert({ key: x.k, url, lufs: res.lufs, after: res.after ?? res.lufs }); if (error) throw error;
        } catch (err) { bad++; console.warn("sound", x.n, err); if (!F._ffwasm) break; }
      }
      w.querySelector(".up-bar i").style.width = "100%"; w.querySelector(".up-h b").textContent = bad ? `${bad} file${bad > 1 ? "s" : ""} could not be levelled` : "✓ Sound levelled"; w.querySelector(".up-pct").textContent = ""; w.querySelector(".up-line").textContent = bad ? "It will be tried again the next time you open the admin." : ""; w.querySelector(".up-warn").remove(); const p = w; w = null; setTimeout(() => p.remove(), 7000);
    } finally { removeEventListener("beforeunload", stay); w?.remove(); F._soundBusy = false; if (F._soundAgain) { F._soundAgain = false; F.soundAll(client); } }
  };
})();
