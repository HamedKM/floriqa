// Discussions avec un artiste signé : bouton « 💬 Contact the artist » de sa fiche.
// Chaque discussion a un sujet ; les messages partent par e-mail (signature ajoutée), les réponses de l'artiste reviennent ici (artist+<jeton>).
// Une discussion close peut être archivée, puis désarchivée ; une réponse de l'artiste la rouvre toute seule.
(() => {
  const { sb, esc, toast } = Floriqa;
  const when = (d) => new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  // non lue : le dernier message vient de l'artiste et la discussion n'a pas été ouverte depuis
  const unread = (t) => { const ms = (t.floriqa_artist_messages || []).slice().sort((a, b) => a.created_at.localeCompare(b.created_at)); const l = ms.at(-1);
    return l?.author_kind === "artist" && (!t.read_at || new Date(t.read_at) < new Date(l.created_at)); };

  window.openArtistChat = async (artist, openThread) => {
    const w = document.createElement("div");
    w.className = "confirm-overlay"; w.style.zIndex = "450";
    w.innerHTML = `<div class="card ac-box"><div class="ac-top"><h3 class="grow">💬 ${esc(artist.name)}</h3><button class="btn small" data-x>Close</button></div>
      <div class="ac-grid"><aside class="ac-side"></aside><section class="ac-main"></section></div></div>`;
    document.body.appendChild(w);
    const side = w.querySelector(".ac-side"), main = w.querySelector(".ac-main");
    const close = () => { w.remove(); if (typeof artistChatBadge === "function") artistChatBadge(artist.id); };
    w.querySelector("[data-x]").onclick = close;
    w.addEventListener("click", (e) => { if (e.target === w) close(); });
    document.addEventListener("keydown", function k(e) { if (e.key === "Escape" && document.body.contains(w)) { close(); document.removeEventListener("keydown", k); } });

    let threads = [], contacts = [], join = null, sel = openThread || null, view = "open";
    const load = async () => {
      const [t, c, j] = await Promise.all([
        sb.from("floriqa_artist_threads").select("*, floriqa_artist_messages(author_kind, created_at)").eq("artist_id", artist.id).order("updated_at", { ascending: false }),
        sb.from("floriqa_contacts").select("email, name, kind").eq("artist_id", artist.id),
        sb.from("floriqa_join_requests").select("id, name, created_at").eq("artist_id", artist.id).maybeSingle(),
      ]);
      if (t.error) { main.innerHTML = `<p class="muted">Error: ${esc(t.error.message)}</p>`; return; }
      threads = t.data || []; contacts = c.data || []; join = j.data || null;
      if (sel && sel !== "join" && !threads.find((x) => x.id === sel)) sel = null;
      const cur = threads.find((x) => x.id === sel);
      if (cur) view = cur.archived_at ? "archived" : "open";
      if (!sel) sel = threads.find((x) => !x.archived_at)?.id || null;
      paintSide(); paintMain();
    };

    function paintSide() {
      const open = threads.filter((t) => !t.archived_at), arch = threads.filter((t) => t.archived_at);
      const list = view === "open" ? open : arch;
      side.innerHTML = `<button class="btn primary ac-new" data-new>＋ New discussion</button>
        <div class="ac-tabs"><button class="btn small ${view === "open" ? "on" : ""}" data-v="open">Open (${open.length})</button><button class="btn small ${view === "archived" ? "on" : ""}" data-v="archived">🗄 Archived (${arch.length})</button></div>
        <div class="ac-list">${list.map((t) => `<div class="ac-item ${sel === t.id ? "active" : ""}" data-t="${t.id}"><b>${esc(t.subject)}</b>${unread(t) ? ` <span class="na-dot" title="New reply">●</span>` : ""}
          <div class="muted">${when(t.updated_at)} · ${(t.floriqa_artist_messages || []).length} message(s)</div></div>`).join("")
          || `<p class="muted" style="padding:.6rem">${view === "open" ? "No open discussion." : "No archived discussion."}</p>`}
          ${join && view === "archived" ? `<div class="ac-item ${sel === "join" ? "active" : ""}" data-t="join"><b>Before signing (New Artists)</b><div class="muted">Read only · ${when(join.created_at)}</div></div>` : ""}</div>`;
      side.querySelector("[data-new]").onclick = () => { sel = "new"; paintSide(); paintMain(); };
      side.querySelectorAll("[data-v]").forEach((b) => b.onclick = () => { view = b.dataset.v; paintSide(); });
      side.querySelectorAll("[data-t]").forEach((el) => el.onclick = () => { sel = el.dataset.t; paintSide(); paintMain(); });
    }

    const recipients = (checked) => contacts.length
      ? `<div class="ac-to"><span class="muted">To:</span> ${contacts.map((c) => `<label class="lg-chk"><input type="checkbox" data-to="${esc(c.email)}" ${checked ? "checked" : ""}> ${esc(c.name ? `${c.name} <${c.email}>` : c.email)}</label>`).join("")}</div>`
      : `<p class="ac-warn">No e-mail address for this artist. Add one in <b>Contacts</b> on the artist page, then come back.</p>`;
    const composer = (ph) => `${recipients(true)}
      <textarea data-body placeholder="${esc(ph)}"></textarea>
      <div class="toolbar"><label class="btn small">📎 Attach<input type="file" data-file multiple hidden></label><span class="muted" data-files></span><span class="grow"></span>
        <button class="btn small" data-note>🔒 Internal note</button><button class="btn primary" data-send ${contacts.length ? "" : "disabled"}>Send</button></div>
      <div class="mail-sign">${esc(typeof mailSign === "function" ? mailSign() : "Floriqa Agency")}</div>`;

    async function paintMain() {
      if (sel === "new") {
        main.innerHTML = `<h3>New discussion with ${esc(artist.name)}</h3>
          <label class="field"><span>Subject</span><input type="text" data-subj maxlength="200" placeholder="e.g. Your press kit, Next summer dates…"></label>${composer(`Write to ${artist.name} (sent by e-mail, your signature is added)…`)}`;
        wire(null); setTimeout(() => main.querySelector("[data-subj]")?.focus(), 30); return;
      }
      if (sel === "join") {
        const { data: ms } = await sb.from("floriqa_join_messages").select("*").eq("join_id", join.id).order("created_at");
        main.innerHTML = `<div class="ac-head"><h3 class="grow">Before signing (New Artists)</h3></div><p class="muted">The conversation from New Artists, kept for the record. Start a new discussion to write to the artist.</p>${msgs(ms || [], "na")}`;
        wireAtt(); return;
      }
      const t = threads.find((x) => x.id === sel);
      if (!t) { main.innerHTML = `<div class="ac-empty"><p class="muted">${threads.length ? "Choose a discussion on the left." : `No discussion with ${esc(artist.name)} yet.`}</p><button class="btn primary" data-new2>＋ New discussion</button></div>`;
        main.querySelector("[data-new2]").onclick = () => { sel = "new"; paintSide(); paintMain(); }; return; }
      const { data: ms } = await sb.from("floriqa_artist_messages").select("*").eq("thread_id", t.id).order("created_at");
      if (unread(t)) { const now = new Date().toISOString(); t.read_at = now; await sb.from("floriqa_artist_threads").update({ read_at: now }).eq("id", t.id); paintSide(); artistChatBadge(artist.id); }
      main.innerHTML = `<div class="ac-head"><h3 class="grow">${esc(t.subject)}</h3>
          ${t.archived_at ? `<button class="btn small" data-arch="0" title="Moves it back to the open discussions">↩ Unarchive</button>` : `<button class="btn small" data-arch="1" title="The discussion is closed: it moves to Archived. If the artist replies, it reopens by itself.">🗄 Archive</button>`}</div>
        ${t.archived_at ? `<p class="muted">Archived on ${when(t.archived_at)}.</p>` : ""}
        ${msgs(ms || [], "ac")}
        ${t.archived_at ? "" : composer(`Reply to ${artist.name}…`)}`;
      const box = main.querySelector(".na-msgs"); if (box) box.scrollTop = box.scrollHeight;
      main.querySelector("[data-arch]").onclick = async (e) => {
        const on = e.currentTarget.dataset.arch === "1";
        const { error } = await sb.from("floriqa_artist_threads").update({ archived_at: on ? new Date().toISOString() : null }).eq("id", t.id);
        if (error) return toast("Error: " + error.message, "err");
        toast(on ? "Discussion archived." : "Discussion moved back to the open ones."); view = on ? "archived" : "open"; load();
      };
      wireAtt(); if (!t.archived_at) wire(t);
    }

    const msgs = (ms) => `<div class="na-msgs ac-msgs">${ms.map((m) => `<div class="na-msg ${m.author_kind === "artist" ? "artist" : m.author_kind === "note" ? "note" : "agency"}">
        <div class="na-meta">${m.author_kind === "note" ? "🔒 Internal note · " : ""}<b>${esc(m.author_name || (m.author_kind === "artist" ? artist.name : "Floriqa"))}</b> · ${when(m.created_at)}${m.author_kind === "agency" ? ` · ${m.email_status === "sent" ? `✓ sent${(m.recipients || []).length ? ` to ${esc(m.recipients.join(", "))}` : ""}` : m.email_status === "failed" ? `<span style="color:#c0392b">not sent (${esc(m.email_error || "")})</span>` : m.email_status === "pending" ? "sending…" : ""}` : ""}</div>
        <div class="na-body">${esc(m.body)}</div>${(m.attachments || []).map((a) => `<a href="#" class="na-att" data-path="${esc(a.path)}">📎 ${esc(a.name)}</a>`).join(" ")}</div>`).join("") || `<p class="muted">No message yet.</p>`}</div>`;
    const wireAtt = () => main.querySelectorAll(".na-att").forEach((a) => a.onclick = async (e) => { e.preventDefault();
      const { data } = await sb.storage.from("floriqa-contracts").createSignedUrl(a.dataset.path, 600);
      if (data?.signedUrl) window.open(data.signedUrl, "_blank"); else toast("This file can't be opened.", "err"); });

    function wire(t) {
      let files = [];
      const fi = main.querySelector("[data-file]"), fl = main.querySelector("[data-files]");
      fi.onchange = () => { files = [...fi.files].filter((f) => f.size <= 20 * 1024 * 1024); fl.textContent = files.map((f) => f.name).join(", "); if (files.length < fi.files.length) toast("Files over 20 MB were left out.", "err"); };
      const post = async (kind, btn) => {
        const body = main.querySelector("[data-body]").value.trim();
        if (!body) return toast("Write a message first.", "err");
        const to = [...main.querySelectorAll("[data-to]:checked")].map((x) => x.dataset.to);
        if (kind === "agency" && !to.length) return toast("Tick at least one recipient.", "err");
        let thread = t;
        if (!thread) {
          const subject = main.querySelector("[data-subj]").value.trim();
          if (!subject) { main.querySelector("[data-subj]").focus(); return toast("Give the discussion a subject.", "err"); }
          const { data, error } = await sb.from("floriqa_artist_threads").insert({ artist_id: artist.id, subject }).select().single();
          if (error) return toast("Error: " + error.message, "err");
          thread = data;
        }
        btn.disabled = true;
        const atts = [];
        for (const f of files) {
          const path = `artist-msg/${artist.id}/${thread.id}/${Date.now()}-${f.name.replace(/[^A-Za-z0-9._-]+/g, "_")}`;
          const up = await sb.storage.from("floriqa-contracts").upload(path, f, { contentType: f.type || "application/octet-stream" });
          if (up.error) { btn.disabled = false; return toast("Upload failed: " + up.error.message, "err"); }
          atts.push({ path, name: f.name, size: f.size, type: f.type });
        }
        const { data: u } = await sb.auth.getUser(); const meX = (typeof me !== "undefined" && me) || {};
        const { data: m, error } = await sb.from("floriqa_artist_messages").insert({ thread_id: thread.id, author_kind: kind, author: u.user.id, author_name: meX.display_name || "Floriqa",
          body, recipients: kind === "agency" ? to : [], attachments: atts, email_status: kind === "agency" ? "pending" : "none" }).select().single();
        if (error) { btn.disabled = false; return toast("Error: " + error.message, "err"); }
        if (kind === "agency") {
          const r = await sb.functions.invoke("floriqa-mail", { body: { type: "artist_message", id: m.id } });
          toast(r.data?.ok ? `Sent to ${to.join(", ")}.` : `Not sent: ${r.data?.error || r.error?.message || "error"}`, r.data?.ok ? "ok" : "err");
        } else {
          await sb.from("floriqa_artist_threads").update({ updated_at: new Date().toISOString() }).eq("id", thread.id);
          toast("Note saved (only the Floriqa team sees it).");
        }
        sel = thread.id; view = "open"; load();
      };
      main.querySelector("[data-send]").onclick = (e) => post("agency", e.currentTarget);
      main.querySelector("[data-note]").onclick = (e) => post("note", e.currentTarget);
    }
    load();
  };

  // ✉️ + nombre de discussions où l'artiste a répondu (liste des artistes et bouton de la fiche)
  window.artistMailBadges = async () => {
    const { data } = await sb.from("floriqa_artist_threads").select("artist_id, read_at, floriqa_artist_messages(author_kind, created_at)").is("archived_at", null);
    const n = {}; (data || []).filter(unread).forEach((t) => { n[t.artist_id] = (n[t.artist_id] || 0) + 1; });
    document.querySelectorAll("[data-mail]").forEach((el) => { const k = n[el.dataset.mail] || 0; el.textContent = k ? `✉️ ${k}` : ""; el.classList.toggle("hidden", !k); });
    return n;
  };
  window.artistChatBadge = async (artistId) => {
    const n = await artistMailBadges();
    const b = document.querySelector("#arChat"); if (!b) return;
    const k = n[artistId] || 0;
    b.querySelector("[data-n]").textContent = k ? ` ✉️ ${k}` : "";
  };
  // lien de l'e-mail d'alerte : /admin/?c=<discussion>
  window.openArtistChatFromLink = async (threadId) => {
    const { data: t } = await sb.from("floriqa_artist_threads").select("id, artist_id, floriqa_artists(id, name)").eq("id", threadId).maybeSingle();
    if (t?.floriqa_artists) openArtistChat(t.floriqa_artists, t.id); else toast("This discussion can't be found.", "err");
  };
})();
