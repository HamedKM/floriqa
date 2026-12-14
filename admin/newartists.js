// Floriqa — onglet « New Artists » : les artistes qui veulent rejoindre l'agence
// liste à gauche ; à droite : la conversation par e-mail, le formulaire d'intégration, le contrat Artiste ↔ Agence, puis le passage en Artists.
(function () {
  const { sb, esc, toast } = Floriqa;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const ST = { new: ["new", "New"], talking: ["in_progress", "Talking"], contract_sent: ["in_progress", "Contract sent"], signed: ["accepted", "Signed"], declined: ["declined", "Not going ahead"] };
  const when = (d) => new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const CTRY = () => window.FloriqaCountries || [];
  const cName = (c, l = "en") => (CTRY().find((x) => x.c === c) || {})[l] || c || "";
  let list = [], cur = null, filter = "open", q = "", tplLang = "en";

  // ---------- formulaire d'intégration : ce qu'on doit savoir (société ou individuel d'abord) ----------
  // [clé, libellé, question FR, question EN, quand elle s'applique]
  const tn = (f) => (f.residence_code || "TN") === "TN";
  const FIELDS = [
    ["payee_kind", "Paid as", "Préfères-tu être payé(e) en ton nom (personne) ou via ta société ?", "Would you like to be paid in your own name or through your company?"],
    ["stage_name", "Artist name", "Ton nom d'artiste, exactement comme il doit apparaître ?", "Your artist name, exactly as it should appear?"],
    ["legal_name", "Real name (as on the ID)", "Ton nom complet, tel qu'il est écrit sur ta pièce d'identité ?", "Your full name, as written on your ID?"],
    ["company_name", "Company name", "Le nom de ta société ?", "Your company's name?", (f) => f.payee_kind === "company"],
    ["company_tax_id", "Company tax ID", "Le matricule fiscal de ta société ?", "Your company's tax ID?", (f) => f.payee_kind === "company"],
    ["company_address", "Company address", "L'adresse complète de ta société ?", "Your company's full address?", (f) => f.payee_kind === "company"],
    ["residence_code", "Country of residence", "Dans quel pays vis-tu ?", "Which country do you live in?"],
    ["residence_city", "City of residence", "Dans quelle ville vis-tu ? (pour organiser tes trajets)", "Which city do you live in? (to plan your travels)"],
    ["nationalities", "Nationality / nationalities", "Ta (tes) nationalité(s) ? (utile pour les visas)", "Your nationality (or nationalities)? (needed for visas)"],
    ["id_number", "CIN / passport n°", "Le numéro de ta carte d'identité ou de ton passeport ?", "Your ID card or passport number?"],
    ["id_date", "Issued on", "La date de délivrance de cette pièce (jj-mm-aaaa) ?", "The date it was issued (dd-mm-yyyy)?"],
    ["ministry_no", "Ministry of Culture n° (if any)", "As-tu une carte d'artiste professionnel (ministère de la Culture) ? Si oui, son numéro et sa date ?", "Do you have a professional artist card (Ministry of Culture)? If so, its number and date?", () => false],
    ["perf_types", "Types of performance", "Quel(s) type(s) de prestation proposes-tu : DJ Set, Live Act et/ou Hybrid (DJ + Live) ?", "Which type(s) of performance do you offer: DJ Set, Live Act and/or Hybrid (DJ + Live)?"],
    ["bank_holder", "Account holder", "Le titulaire du compte bancaire où tu veux être payé(e) ?", "The holder of the bank account you want to be paid on?"],
    ["bank_name", "Bank", "Le nom de ta banque ?", "Your bank's name?"],
    ["rib", "RIB (payments in TND)", "Ton RIB (20 chiffres) ?", "Your RIB (20 digits)?", (f) => tn(f)],
    ["iban", "IBAN (international payments)", "Ton IBAN (pour les paiements en euros) ?", "Your IBAN (for payments in euros)?", (f) => !tn(f)],
    ["bic", "BIC / SWIFT", "Le code BIC / SWIFT de ta banque ?", "Your bank's BIC / SWIFT code?", (f) => !tn(f)],
    ["instagram", "Instagram", "Ton lien Instagram ?", "Your Instagram link?"],
    ["soundcloud", "SoundCloud (optional)", "", "", () => false],
  ];
  const applies = (x, f) => !x[4] || x[4](f);
  // demandés plus tard (après le contrat) : pas comptés comme manquants pour l'instant
  const LATER = ["id_number", "id_date", "ministry_no", "bank_holder", "bank_name", "rib", "iban", "bic"];
  // suivi : lien ouvert → intéressé → formulaire envoyé → formulaire rempli (la suite viendra)
  const back = (j, msgs) => j.contract?.sent_at ? (msgs || []).filter((m) => m.author_kind === "artist" && (m.attachments || []).length && m.created_at > j.contract.sent_at) : [];
  const steps = (j, inv, msgs) => [
    { t: "Opened the invitation", done: !!(inv?.opens), d: inv ? (inv.opens ? `${inv.opens}× · last ${when(inv.last_open)}` : "not yet") : "no invitation link" },
    { t: "Interested", done: true, d: when(j.created_at) },
    { t: "Form opened", done: !!j.form_opened_at, d: j.form_opened_at ? when(j.form_opened_at) : "" },
    { t: "Form filled in", done: !!j.form_submitted_at, d: j.form_submitted_at ? when(j.form_submitted_at) : "" },
    { t: "Contract sent", done: !!j.contract?.sent_at, d: j.contract?.sent_at ? `${when(j.contract.sent_at)} · signed by Floriqa` : "" },
    { t: "Signed contract back", done: !!back(j, msgs).length || !!j.artist_id, d: back(j, msgs).length ? `file received ${when(back(j, msgs).at(-1).created_at)} — check it` : j.artist_id ? "done" : "" },
  ];
  const missing = (j) => { const f = j.form || {}; return FIELDS.filter((x) => !LATER.includes(x[0]) && applies(x, f) && !String(f[x[0]] ?? "").trim()); };

  // ---------- liste ----------
  async function load(openId) {
    const { data, error } = await sb.from("floriqa_join_requests").select("*, floriqa_join_messages(author_kind, created_at)").order("updated_at", { ascending: false });
    if (error) { $("#naList").innerHTML = `<p class="muted">Error: ${esc(error.message)}</p>`; return; }
    list = data || [];
    const waiting = list.filter(unread).length, fresh = list.filter((j) => j.status === "new").length;
    $("#nNa").textContent = waiting + fresh ? String(waiting + fresh) : "";
    paintList();
    if (openId) open(openId); else if (cur) open(cur.id, true);
  }
  const unread = (j) => { const ms = (j.floriqa_join_messages || []).slice().sort((a, b) => a.created_at.localeCompare(b.created_at)); const last = ms.at(-1); return last && last.author_kind === "artist"; };
  function paintList() {
    const shown = list.filter((j) => (filter === "all" || (filter === "open" ? !["signed", "declined"].includes(j.status) : j.status === filter))
      && (!q || `${j.name} ${j.email || ""} ${j.contact || ""}`.toLowerCase().includes(q)));
    $("#naList").innerHTML = shown.map((j) => { const st = ST[j.status] || ST.new; return `<div class="ar-item na-item ${cur?.id === j.id ? "active" : ""}" data-j="${j.id}">
      <div class="grow"><b>${esc(j.name)}</b>${unread(j) ? ` <span class="na-dot" title="New reply">●</span>` : ""}<div class="muted" style="font-size:.8rem">${esc(j.email || j.phone || j.contact || "")}</div>
        <div class="muted" style="font-size:.75rem">${when(j.created_at)}</div></div><span class="badge ${st[0]}">${st[1]}</span></div>`; }).join("") || `<p class="muted" style="padding:1rem">No artist here yet. Artists who click “I'm interested” on their invitation page appear in this list.</p>`;
    $$("[data-j]", $("#naList")).forEach((el) => el.onclick = () => open(el.dataset.j));
  }

  // ---------- fiche ----------
  async function open(id, keepScroll) {
    cur = list.find((x) => x.id === id) || cur; if (!cur) return;
    paintList();
    const box = $("#naDetail"), j = cur, f = j.form || {}, st = ST[j.status] || ST.new;
    let fr = tplLang === "fr"; // modèles (premier message, questions) en anglais par défaut
    const { data: msgs } = await sb.from("floriqa_join_messages").select("*").eq("join_id", j.id).order("created_at");
    let inv = null; if (j.invite_id) { const { data: iv } = await sb.rpc("floriqa_join_invite_info", { p_ids: [j.invite_id] }); inv = iv?.[0] || null; }
    const miss = missing(j);
    const phone = String(j.phone || "").replace(/[^0-9+]/g, "");
    box.innerHTML = `
      <div class="na-head"><div class="grow"><h2>${esc(j.name)}</h2>
        <div class="muted">${j.email ? `✉️ ${esc(j.email)}` : `<span style="color:#b5651d">No e-mail yet</span>`}${j.phone ? ` · 📱 ${esc(j.phone)}` : ""}${j.links ? ` · 🔗 ${esc(j.links)}` : ""}</div>
        <div class="muted" style="font-size:.8rem">Interested on ${when(j.created_at)} · page in ${j.lang === "en" ? "English" : "French"}</div></div>
        <div class="na-acts"><select data-st>${Object.entries(ST).map(([k, v]) => `<option value="${k}" ${j.status === k ? "selected" : ""}>${v[1]}</option>`).join("")}</select>
          ${phone ? `<a class="btn small" target="_blank" rel="noopener" href="https://wa.me/${esc(phone.replace(/^\+/, ""))}">WhatsApp ↗</a>` : ""}
          ${j.status === "declined" ? `<button class="btn small" data-resume title="Opens the form again and puts the artist back in progress">▶ Resume</button>` : `<button class="btn small" data-stop title="Closes their form and moves them to “Not going ahead”">⏹ Stop</button>`}
          <button class="btn small" data-del style="color:#b3261e" title="Deletes this artist, the conversation and the files">🗑 Delete</button></div></div>
      <div class="na-steps">${steps(j, inv, msgs).map((x) => `<div class="na-st ${x.done ? "done" : ""}"><span class="na-dotx">${x.done ? "✓" : ""}</span><div><b>${esc(x.t)}</b><div class="muted">${esc(x.d || "")}</div></div></div>`).join("")}</div>
      <div class="toolbar" style="margin:-.2rem 0 .9rem"><button class="btn small" data-sendform ${j.email ? "" : "disabled title=\"Add their e-mail in the form first\""}>📨 Send the form link by e-mail</button>
        <a class="btn small" target="_blank" rel="noopener" href="${location.origin}/artist-form.html?k=${esc(j.reply_token)}" title="The page the artist fills in">View the form page ↗</a></div>
      ${j.artist_id ? `<div class="na-done">✅ Signed — now in <b>Artists</b>. <button class="btn small" data-goart>Open the artist</button></div>` : ""}
      <div class="na-grid">
        <section class="na-col">
          <h3>💬 Conversation</h3>
          <div class="na-msgs">${(msgs || []).map((m) => `<div class="na-msg ${m.author_kind}"><div class="na-meta">${m.author_kind === "note" ? "🔒 Internal note · " : ""}<b>${esc(m.author_name || (m.author_kind === "artist" ? j.name : "Floriqa"))}</b> · ${when(m.created_at)}${m.author_kind === "agency" ? ` · ${m.email_status === "sent" ? "✓ sent" : m.email_status === "failed" ? `<span style="color:#c0392b">not sent (${esc(m.email_error || "")})</span>` : "sending…"}` : ""}</div>
            <div class="na-body">${esc(m.body)}</div>${(m.attachments || []).map((a) => `<a href="#" class="na-att" data-path="${esc(a.path)}">📎 ${esc(a.name)}</a>`).join(" ")}</div>`).join("") || ""}</div>
          <div class="na-reply">
            <textarea data-reply placeholder="Write to ${esc(j.name)} (sent by e-mail, your signature is added)…"></textarea>
            <div class="toolbar"><button class="btn small" data-ask title="Adds the questions for the information still missing in the integration form">❓ Ask for missing info${miss.length ? ` (${miss.length})` : ""}</button>
              <button class="btn small" data-hello>👋 First message</button><select data-tl title="Language of the ready-made texts"><option value="en" ${tplLang === "en" ? "selected" : ""}>EN</option><option value="fr" ${tplLang === "fr" ? "selected" : ""}>FR</option></select><span class="grow"></span><button class="btn small" data-note>🔒 Internal note</button><button class="btn primary" data-send ${j.email ? "" : "disabled title=\"Add their e-mail in the form first\""}>Send</button></div>
            <div class="mail-sign">${esc(typeof mailSign === "function" ? mailSign() : "Floriqa Agency")}</div>
          </div>
        </section>
        <section class="na-col">
          <h3>📝 Integration form ${miss.length ? `<span class="badge in_progress">${miss.length} missing</span>` : `<span class="badge accepted">Complete</span>`}</h3>
          <form data-form class="na-form">
            <div class="bl-card"><div class="bl-subh">💳 Paid as</div>
              <div class="na-kind"><label><input type="radio" name="payee_kind" value="individual" ${f.payee_kind === "individual" ? "checked" : ""}> 👤 In their own name</label><label><input type="radio" name="payee_kind" value="company" ${f.payee_kind === "company" ? "checked" : ""}> 🏢 Through their company</label></div>
              <div data-co ${f.payee_kind === "company" ? "" : "hidden"} class="row2">${inp("company_name")}${inp("company_tax_id")}${inp("company_address")}</div></div>
            <div class="bl-card"><div class="bl-subh">🎧 Artist</div><div class="row2">${inp("stage_name", f.stage_name ?? j.name)}${inp("legal_name")}
              <div class="field ${!(f.perf_types || "").trim() ? "na-miss" : ""}" style="grid-column:1/-1"><span>Types of performance</span><div class="na-kind">${["DJ Set", "Live Act", "Hybrid (DJ + Live)"].map((t) => `<label><input type="checkbox" name="perf_types" value="${esc(t)}" ${(f.perf_types || "").split(",").includes(t) ? "checked" : ""}> ${esc(t)}</label>`).join("")}</div></div>
              <label class="field"><span>E-mail (for the conversation)</span><input type="email" name="_email" value="${esc(j.email || "")}"></label><label class="field"><span>Phone / WhatsApp</span><input type="text" name="_phone" value="${esc(j.phone || "")}"></label>
              ${inp("instagram")}${inp("soundcloud")}</div></div>
            <div class="bl-card"><div class="bl-subh">🏠 Residence & identity</div><div class="row2">
              <label class="field"><span>Country of residence</span><select name="residence_code"><option value="">—</option>${CTRY().map((x) => `<option value="${x.c}" ${f.residence_code === x.c ? "selected" : ""}>${esc(x.en)}</option>`).join("")}</select></label>
              ${inp("residence_city")}${inp("nationalities", (f.nationalities || "").split(",").filter(Boolean).map((c) => cName(c)).join(", "), "Tunisia, France")}${inp("id_number")}${inp("id_date", null, "jj-mm-aaaa")}${inp("ministry_no")}
              <label class="field"><span>Ministry registration date</span><input type="text" name="ministry_date" value="${esc(f.ministry_date || "")}" placeholder="jj-mm-aaaa"></label></div></div>
            <div class="bl-card" data-bank><div class="bl-subh">🏦 Bank account${f.payee_kind === "company" ? " (the company's)" : ""}</div><div class="row2">${inp("bank_holder")}${inp("bank_name")}${inp("rib")}${inp("iban")}${inp("bic")}</div></div>
            <button class="btn primary" type="submit">Save the form</button>
          </form>
          <h3 style="margin-top:1.2rem">✍️ Contract Artist ↔ Agency</h3>
          <div class="bl-card"><p class="muted" style="margin:0">${f.payee_kind === "company" ? "🏢 Contract with the artist's company (artist paid through their company)." : f.payee_kind === "individual" ? "👤 Contract with the artist in their own name." : "Choose first how the artist is paid (own name or company): it decides which contract is used."}</p>
            ${j.contract?.sent_at ? `<p style="margin:.5rem 0 0">✓ Sent ${when(j.contract.sent_at)} — n° ${esc(j.contract.number || "")}, ${j.contract.lang === "fr" ? "French" : "English"}, already signed by Floriqa. <a href="#" class="na-att" data-path="${esc(j.contract.path || "")}">📎 Open the PDF sent</a></p>
              <p class="muted" style="margin:.3rem 0 0">The artist sends it back signed by replying to the e-mail: the file appears in the conversation.</p>` : ""}
            <div class="toolbar" style="margin-top:.6rem"><button class="btn small ${j.contract?.sent_at ? "" : "primary"}" data-ctprev ${f.payee_kind ? "" : "disabled"}>👁 Preview${j.contract?.sent_at ? " / send a new version" : " and send the contract"}</button><span class="grow"></span>
            ${j.artist_id ? "" : `<button class="btn ${j.contract?.sent_at ? "primary" : ""}" data-convert title="Creates the artist in Artists (profile, billing, contact) with the information of the form">✓ Signed — move to Artists</button>`}</div></div>
        </section>
      </div>`;
    function inp(k, val, ph) { const x = FIELDS.find((y) => y[0] === k); const v = val !== undefined && val !== null ? val : f[k] ?? ""; const req = x && applies(x, f) && !String(v).trim();
      return `<label class="field ${req && !LATER.includes(k) ? "na-miss" : ""}"><span>${esc(x ? x[1] : k)}${LATER.includes(k) ? ' <i class="muted" style="font-style:normal">· later</i>' : ""}</span><input type="text" name="${k}" value="${esc(v)}" ${ph ? `placeholder="${esc(ph)}"` : ""}></label>`; }
    function area(k) { const x = FIELDS.find((y) => y[0] === k); return `<label class="field ${!String(f[k] || "").trim() ? "na-miss" : ""}"><span>${esc(x[1])}</span><textarea name="${k}" style="min-height:90px">${esc(f[k] || "")}</textarea></label>`; }
    const box2 = $("[data-msgs]", box) || $(".na-msgs", box); box2.scrollTop = box2.scrollHeight;
    $("[data-sendform]", box).onclick = async (e) => { const bt = e.currentTarget; bt.disabled = true;
      const { data: r, error } = await sb.functions.invoke("floriqa-mail", { body: { type: "join_form_send", id: j.id } }); bt.disabled = false;
      if (error || !r?.ok) return toast("Not sent: " + (r?.error || error?.message || "error"), "err"); toast(`Form sent to ${j.email}.`); load(); };
    // contrat Artiste ↔ Agence : aperçu puis envoi déjà signé par Floriqa
    if ($("[data-ctprev]", box)) $("[data-ctprev]", box).onclick = () => contractDialog(j);
    // arrêter / reprendre / supprimer la prise de contact
    const setSt = async (v, msg) => { const { error } = await sb.from("floriqa_join_requests").update({ status: v, updated_at: new Date().toISOString() }).eq("id", j.id); if (error) return toast("Error: " + error.message, "err"); toast(msg); load(j.id); };
    if ($("[data-stop]", box)) $("[data-stop]", box).onclick = () => { if (confirm(`Stop the contact with ${j.name}? Their form closes and they move to “Not going ahead”. You can resume later.`)) setSt("declined", "Contact stopped."); };
    if ($("[data-resume]", box)) $("[data-resume]", box).onclick = () => setSt("talking", "Contact resumed.");
    $("[data-del]", box).onclick = async () => {
      if (!confirm(`Delete ${j.name} for good?\n\nThe conversation, the form, the contract sent and the files received are erased. This cannot be undone.${j.artist_id ? "\n\n(The artist already created in Artists is kept.)" : ""}`)) return;
      const { data: fl } = await sb.storage.from("floriqa-contracts").list(`join/${j.id}`, { limit: 1000 });
      if (fl?.length) { const r = await sb.storage.from("floriqa-contracts").remove(fl.map((x) => `join/${j.id}/${x.name}`)); if (r.error) return toast("Files not deleted: " + r.error.message, "err"); }
      const { error, count } = await sb.from("floriqa_join_requests").delete({ count: "exact" }).eq("id", j.id);
      if (error || !count) return toast("Not deleted: " + (error?.message || "only an administrator can delete"), "err");
      toast(`${j.name} deleted.`); cur = null; $("#naDetail").innerHTML = ""; load();
    };
    // statut
    $("[data-st]", box).onchange = async (e) => { const { error } = await sb.from("floriqa_join_requests").update({ status: e.target.value, updated_at: new Date().toISOString() }).eq("id", j.id); if (error) return toast("Error: " + error.message, "err"); toast("Status updated."); load(); };
    if ($("[data-goart]", box)) $("[data-goart]", box).onclick = async () => { $('.tab[data-tab="artists"]').click(); if (typeof loadArtists === "function") await loadArtists(); if (typeof showArtist === "function") showArtist(j.artist_id); };
    // pièces jointes
    $$(".na-att", box).forEach((a) => a.onclick = async (e) => { e.preventDefault(); const { data } = await sb.storage.from("floriqa-contracts").createSignedUrl(a.dataset.path, 600); if (data?.signedUrl) window.open(data.signedUrl, "_blank"); else toast("This file can't be opened.", "err"); });
    // formulaire
    const form = $("[data-form]", box);
    $$("[name=payee_kind]", form).forEach((r) => r.onchange = () => { const co = r.value === "company"; $("[data-co]", form).hidden = !co; });
    ["id_date", "ministry_date"].forEach((k) => { const i = form[k]; i.inputMode = "numeric"; i.maxLength = 10; i.oninput = () => Floriqa.dateType(i); });
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form), nf = { ...f };
      FIELDS.forEach(([k]) => { if (fd.has(k)) nf[k] = String(fd.get(k) || "").trim(); });
      nf.perf_types = fd.getAll("perf_types").join(",");
      nf.payee_kind = fd.get("payee_kind") || f.payee_kind || "";
      nf.residence_code = fd.get("residence_code") || "";
      nf.nationalities = String(fd.get("nationalities") || "").split(",").map((s) => s.trim()).filter(Boolean).map((s) => (typeof codeOf === "function" ? codeOf(s) : null) || s.toUpperCase().slice(0, 2)).join(",");
      nf.ministry_date = String(fd.get("ministry_date") || "").trim();
      nf.residence_country = cName(nf.residence_code, "fr");
      for (const k of ["id_date", "ministry_date"]) { const er = nf[k] ? Floriqa.dateErr(nf[k]) : ""; if (er) { form[k].classList.add("bad"); form[k].focus(); return toast({ format: "Dates must be written jj-mm-aaaa (e.g. 23-10-2024).", invalid: "This date does not exist — check the day and the month (jj-mm-aaaa).", future: "This date is in the future — please check it.", old: "Please check the year of this date." }[er], "err"); } }
      const email = String(fd.get("_email") || "").trim().toLowerCase(), phoneV = String(fd.get("_phone") || "").trim();
      if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast("This e-mail address doesn't look right.", "err");
      const { error } = await sb.from("floriqa_join_requests").update({ form: nf, email: email || null, phone: phoneV || null, updated_at: new Date().toISOString() }).eq("id", j.id);
      if (error) return toast("Error: " + error.message, "err");
      toast("Form saved."); load();
    };
    // conversation
    const ta = $("[data-reply]", box);
    $("[data-tl]", box).onchange = (e) => { tplLang = e.target.value; fr = tplLang === "fr"; };
    $("[data-hello]", box).onclick = () => {
      ta.value = fr ? `Bonjour ${j.name},\n\nMerci pour ton intérêt pour Floriqa ! On est ravis d'échanger avec toi.\nPour la suite, on te propose un petit échange (appel ou message) pour te présenter comment on travaille, puis on t'enverra le contrat qui nous lierait.\n\nQuand es-tu disponible cette semaine ?`
        : `Hello ${j.name},\n\nThank you for your interest in Floriqa! We're happy to talk with you.\nNext, we'd like a short chat (call or messages) to show you how we work, then we'll send you the contract between us.\n\nWhen are you available this week?`;
      ta.focus();
    };
    $("[data-ask]", box).onclick = () => {
      const m = missing(cur); if (!m.length) return toast("Nothing is missing in the form.");
      const block = (fr ? "Pour préparer ton contrat avec Floriqa, il nous manque quelques informations :\n" : "To prepare your contract with Floriqa, we still need a few details:\n") + m.map((x) => `- ${fr ? x[2] : x[3]}`).join("\n");
      ta.value = ta.value.trim() ? `${ta.value.trim()}\n\n${block}` : (fr ? `Bonjour ${j.name},\n\n` : `Hello ${j.name},\n\n`) + block;
      ta.focus(); toast(`${m.length} question(s) added to your message.`);
    };
    const post = async (kind) => {
      const text = ta.value.trim(); if (!text) return toast("Write a message first.", "err");
      const { data: u } = await sb.auth.getUser(); const meX = (typeof me !== "undefined" && me) || {};
      const { data: m, error } = await sb.from("floriqa_join_messages").insert({ join_id: j.id, author_kind: kind, author: u.user.id, author_name: meX.display_name || "Floriqa", body: text, email_status: "pending" }).select().single();
      if (error) return toast("Error: " + error.message, "err");
      ta.value = "";
      if (kind === "agency") { const r = await Floriqa.sb.functions.invoke("floriqa-mail", { body: { type: "join_message", id: m.id } }); const ok = r.data?.ok; toast(ok ? `Sent to ${j.email}.` : `Not sent: ${r.data?.error || r.error?.message || "error"}`, ok ? "ok" : "err"); }
      else { await sb.from("floriqa_join_requests").update({ updated_at: new Date().toISOString() }).eq("id", j.id); toast("Note saved (only the Floriqa team sees it)."); }
      load();
    };
    $("[data-send]", box).onclick = () => post("agency");
    $("[data-note]", box).onclick = () => post("note");
    // passage en Artists
    if ($("[data-convert]", box)) $("[data-convert]", box).onclick = async () => {
      const m = missing(cur);
      const ok = await Floriqa.confirmBox({ title: "✓ Move to Artists", text: `${esc(j.name)} becomes an artist of the agency: profile (not published), billing and contact are created from the form.${m.length ? `<br><br><b>${m.length} information(s) still missing</b> — you can complete them afterwards in Artists.` : ""}`, ok: "Move to Artists" });
      if (!ok) return;
      const { data: aid, error } = await sb.rpc("floriqa_join_convert", { p_id: j.id });
      if (error) return toast("Error: " + error.message, "err");
      toast(`${j.name} is now in Artists.`);
      if (typeof loadArtists === "function") await loadArtists();
      load();
    };
  }

  // ---------- onglet ----------
  // ---------- contrat Artiste ↔ Agence : aperçu, puis envoi par e-mail en PDF déjà signé par Floriqa ----------
  function contractDialog(j) {
    const f = { ...(j.form || {}) }; if (!f.stage_name) f.stage_name = j.name;
    const v = (j.contract?.version || 0) + 1;
    const number = `ART-${new Date().getFullYear()}-${j.id.slice(0, 4).toUpperCase()}${v > 1 ? `-v${v}` : ""}`;
    const meX = (typeof me !== "undefined" && me) || {};
    const signer = meX.display_name || "Hamed Khalil Maaref";
    let lang = j.contract?.lang || (j.lang === "fr" ? "fr" : "en"), imgs = null;
    const opts = () => ({ lang, number, date: new Date().toISOString(), signedBy: signer, images: imgs || {} });
    const w = document.createElement("div");
    w.className = "confirm-overlay"; w.style.alignItems = "flex-start"; w.style.overflow = "auto"; w.style.zIndex = "500";
    w.innerHTML = `<div style="width:min(860px,100%);margin:2rem auto">
      <div class="toolbar" style="justify-content:flex-end;margin-bottom:.6rem;gap:.5rem;display:flex;flex-wrap:wrap;align-items:center">
        <span class="grow" style="color:#fff"><b>${f.payee_kind === "company" ? "🏢 Artist through their company" : "👤 Artist in their own name"}</b> · n° ${esc(number)}</span>
        <select data-lg><option value="en">English</option><option value="fr">Français</option></select>
        <button class="btn" data-close>Close</button><button class="btn" data-pdf>Download PDF</button>
        <button class="btn primary" data-send ${j.email ? "" : "disabled title=\"No e-mail address for this artist\""}>✍️ Send it signed by Floriqa</button></div>
      <div class="ct-paper" data-paper></div></div>`;
    document.body.appendChild(w);
    FloriqaContract.preload();
    const paint = () => { w.querySelector("[data-paper]").innerHTML = FloriqaContract.html({}, FloriqaArtistContract.blocks(f, opts())); };
    w.querySelector("[data-lg]").value = lang;
    w.querySelector("[data-lg]").onchange = (e) => { lang = e.target.value; paint(); };
    paint();
    // notre signature et notre cachet (les mêmes que sur les contrats de booking)
    (async () => { try { if (typeof agencyImages === "function" && typeof sealFor === "function") { imgs = sealFor(await agencyImages(), number) || {}; paint(); } } catch {} })();
    const close = () => w.remove();
    w.querySelector("[data-close]").onclick = close;
    w.addEventListener("click", (e) => { if (e.target === w) close(); });
    const make = () => FloriqaContract.pdf({ lang, number, artist: f.stage_name, data: {} }, { blob: true, blocks: FloriqaArtistContract.blocks(f, opts()),
      name: `${lang === "fr" ? "Contrat" : "Agreement"}-Floriqa-${String(f.stage_name || "Artist").replace(/[^A-Za-z0-9]+/g, "_")}-${number}.pdf` });
    w.querySelector("[data-pdf]").onclick = async (e) => { const bt = e.currentTarget; bt.disabled = true;
      try { const { blob, name } = await make(); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); } catch (err) { toast("PDF failed: " + (err?.message || err), "err"); }
      bt.disabled = false; };
    w.querySelector("[data-send]").onclick = async (e) => {
      const bt = e.currentTarget;
      if (!confirm(`Send this contract to ${j.email}, already signed by Floriqa?`)) return;
      bt.disabled = true; bt.textContent = "Sending…";
      try {
        const { blob, name } = await make();
        const path = `join/${j.id}/${number}-${Date.now()}.pdf`;
        const up = await sb.storage.from("floriqa-contracts").upload(path, blob, { contentType: "application/pdf" });
        if (up.error) throw up.error;
        const fr = lang === "fr", who = f.legal_name ? f.legal_name.split(" ")[0] : j.name;
        const body = fr
          ? `Bonjour ${who},\n\nVoici ton contrat de représentation avec Floriqa (n° ${number}), déjà signé de notre côté.\n\nPour le valider :\n1. Lis-le attentivement ;\n2. Signe-le à la fin, avec la mention « Lu et approuvé » et la date ;\n3. Renvoie-le-nous en répondant à cet e-mail (PDF signé, scan ou photo bien lisible de chaque page).\n\nSi tu as une question sur un point du contrat, réponds simplement à cet e-mail.\n\nÀ très vite,`
          : `Hello ${who},\n\nHere is your representation agreement with Floriqa (no. ${number}), already signed on our side.\n\nTo validate it:\n1. Read it carefully;\n2. Sign it at the end, with "Read and approved" and the date;\n3. Send it back by replying to this e-mail (signed PDF, scan or clear photo of every page).\n\nIf you have a question about any point of the agreement, just reply to this e-mail.\n\nTalk soon,`;
        const { data: { user: u } } = await sb.auth.getUser();
        const { data: m, error } = await sb.from("floriqa_join_messages").insert({ join_id: j.id, author_kind: "agency", author: u.id, author_name: meX.display_name || "Floriqa", body, email_status: "pending", attachments: [{ path, name }] }).select().single();
        if (error) throw error;
        const r = await sb.functions.invoke("floriqa-mail", { body: { type: "join_message", id: m.id } });
        if (!r.data?.ok) throw new Error(r.data?.error || r.error?.message || "e-mail not sent");
        const now = new Date().toISOString();
        await sb.from("floriqa_join_requests").update({ status: "contract_sent", updated_at: now,
          contract: { number, version: v, lang, kind: f.payee_kind, path, name, sent_at: now, sent_by: signer, previous: j.contract ? [...(j.contract.previous || []), { number: j.contract.number, path: j.contract.path, sent_at: j.contract.sent_at }] : [] } }).eq("id", j.id);
        toast(`Contract sent to ${j.email}.`); close(); load(j.id);
      } catch (err) { toast("Not sent: " + (err?.message || err), "err"); bt.disabled = false; bt.textContent = "✍️ Send it signed by Floriqa"; }
    };
  }

  window.mountNewArtists = (openId) => {
    const pane = document.querySelector('[data-pane="newartists"]'); if (!pane) return;
    if (!pane.dataset.ready) {
      pane.dataset.ready = "1";
      $("#naSearch").oninput = (e) => { q = e.target.value.trim().toLowerCase(); paintList(); };
      $("#naFilter").onchange = (e) => { filter = e.target.value; paintList(); };
      $("#naRefresh").onclick = () => load();
    }
    load(openId);
  };
  window.newArtistsBadge = async () => {
    const { data } = await sb.from("floriqa_join_requests").select("id, status, floriqa_join_messages(author_kind, created_at)");
    const n = (data || []).filter((j) => j.status === "new" || unread(j)).length; const b = $("#nNa"); if (b) b.textContent = n ? String(n) : "";
  };
})();
