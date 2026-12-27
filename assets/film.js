// Floriqa — version légère (720p) de chaque vidéo du press kit, créée dans l'admin (accélérée par l'ordinateur) ; l'original n'est jamais touché.
// Une page artiste qui montrait l'original passe toute seule à la version légère.
(() => {
  const F = window.Floriqa, LIB = "https://cdn.jsdelivr.net/npm/mediabunny@1.66.8/dist/bundles/mediabunny.min.mjs", SIDE = 1280;
  let lib = null;
  F.lightFilm = async (blob, onProgress) => {
    lib ||= import(F.FILM_LIB || LIB).catch((e) => { lib = null; throw e; }); const M = await lib;
    const input = new M.Input({ formats: M.ALL_FORMATS, source: new M.BlobSource(blob) });
    try {
      const v = await input.getPrimaryVideoTrack(); if (!v) throw new Error("no picture");
      const W = v.displayWidth, H = v.displayHeight, k = Math.min(1, SIDE / Math.max(W, H)), even = (n) => Math.max(2, Math.round(n / 2) * 2), w = even(W * k), h = even(H * k), first = await input.getPrimaryAudioTrack();
      const output = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: "in-memory" }), target: new M.BufferTarget() });
      const c = await M.Conversion.init({ input, output, tags: {},
        video: (t) => t.id !== v.id ? { discard: true } : { codec: "avc", width: w, height: h, fit: "fill", bitrate: 1.7e6, keyFrameInterval: 2, frameRate: 30, forceTranscode: true },
        audio: (t) => !first || t.id !== first.id ? { discard: true } : { codec: "aac" } });
      // sans image ou sans son lisible par ce navigateur : on n'enregistre pas une version incomplète
      if (c.discardedTracks.some((d) => (d.track.id === v.id || d.track.id === first?.id) && d.reason !== "discarded_by_user")) throw new Error("this browser cannot read it: " + c.discardedTracks.map((d) => d.reason).join(", "));
      c.onProgress = onProgress; await c.execute();
      return new Blob([output.target.buffer], { type: "video/mp4" });
    } finally { input.dispose?.(); }
  };
  // une vidéo arrivée pendant le travail sera faite juste après
  F.filmAll = async (client) => {
    if (F._filmBusy) return (F._filmAgain = true); F._filmBusy = true; F._filmAgain = false; let w = null, done = 0; const bad = F._filmBad ||= new Set();
    try {
      const [{ data: fs }, { data: vs }] = await Promise.all([client.from("floriqa_presskit_files").select("id, artist_id, name, storage_path, size_bytes").is("preview_path", null).like("storage_path", "ovh/%").or("name.ilike.%.mp4,name.ilike.%.mov,name.ilike.%.m4v"), client.from("floriqa_videos").select("id, video_url")]);
      const on = (f) => (vs || []).filter((v) => F.pkPathOf(v.video_url) === f.storage_path), todo = (fs || []).filter((f) => !bad.has(f.id) && !(f.size_bytes > 2e9)).sort((a, b) => !!on(b).length - !!on(a).length || a.size_bytes - b.size_bytes);
      if (!todo.length) return;
      const store = F.pkStore(client), $ = (s) => w.querySelector(s);
      w = document.createElement("div"); w.className = "up-panel"; w.innerHTML = `<div class="up-h"><b>Making light videos</b><span class="up-pct"></span></div><div class="up-bar"><i></i></div><div class="up-line muted"></div><p class="up-warn">So the artist pages open fast. The originals are kept. You can keep working: just leave this tab open.</p>`; F.dock(w, "films");
      for (const [i, f] of todo.entries()) {
        const step = (t, p) => { $(".up-pct").textContent = `${i + 1} / ${todo.length}`; $(".up-bar i").style.width = Math.round(p * 100) + "%"; $(".up-line").textContent = `${f.name} · ${t}`; };
        try {
          step("reading", .02); const src = (await store.createSignedUrl(f.storage_path, 7200)).data?.signedUrl, raw = await F.politeBlob(src, (n, wait) => step(wait ? "paused while you work" : `reading ${Math.round(n / 1e6)} of ${Math.round(f.size_bytes / 1e6)} MB`, .02 + n / f.size_bytes * .5));
          const out = await F.lightFilm(raw, (p) => step(`converting ${Math.round(p * 100)} %`, .52 + p * .4));
          step("saving", .92); const path = `ovh/${f.artist_id}/previews/${f.id}.mp4`, up = await store.upload(path, out, { contentType: "video/mp4" }); if (up.error) throw up.error;
          const { data: ok, error } = await client.from("floriqa_presskit_files").update({ preview_path: path }).eq("id", f.id).select("id"); if (error || !ok?.length) throw error || new Error("not saved");
          const { data: now } = await client.from("floriqa_videos").select("id, video_url").eq("artist_id", f.artist_id); // la page a pu changer entre-temps
          dispatchEvent(new CustomEvent("floriqa-film-ready", { detail: { id: f.id, preview_path: path } }));
          for (const v of (now || []).filter((x) => F.pkPathOf(x.video_url) === f.storage_path)) await client.from("floriqa_videos").update({ video_url: F.pkPublic(path) }).eq("id", v.id);
          done++;
        } catch (e) { bad.add(f.id); console.warn("light video", f.name, e); }
      }
    } finally { w?.remove(); F._filmBusy = false; if (w) { const n = bad.size; F.toast(n ? `${done} light video${done === 1 ? "" : "s"} ready. ${n} could not be made on this browser.` : `✓ ${done} light video${done === 1 ? "" : "s"} ready.`, n ? "err" : "ok"); } }
    if (F._filmAgain) return done + ((await F.filmAll(client)) || 0);
    return done;
  };
})();
