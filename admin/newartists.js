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
  const LATER = ["ministry_no", "bank_holder", "bank_name", "rib", "iban", "bic"];
  // suivi : lien ouvert → intéressé → formulaire envoyé → formulaire rempli (la suite viendra)
  const back = (j, msgs) => j.contract?.sent_at ? (msgs || []).filter((m) => m.author_kind === "artist" && (m.attachments || []).length && m.created_at > j.contract.sent_at) : [];
  const steps = (j, inv, msgs) => [
    ...(j.added_by ? [{ t: "Added by hand", done: true, d: `${when(j.created_at)} · ${j.added_by}` }] : [
    { t: "Opened the invitation", done: !!(inv?.opens), d: inv ? (inv.opens ? `${inv.opens}× · last ${when(inv.last_open)}` : "not yet") : "no invitation link" },
    { t: "Interested", done: true, d: when(j.created_at) }]),
    { t: "Form opened", done: !!j.form_opened_at, d: j.form_opened_at ? when(j.form_opened_at) : "" },
    { t: "Form filled in", done: !!j.form_submitted_at, d: j.form_submitted_at ? when(j.form_submitted_at) : "" },
    { t: "Contract sent", done: !!j.contract?.sent_at, d: j.contract?.sent_at ? `${when(j.contract.sent_at)} · signed by Floriqa` : "" },
    { t: "Signed contract back", done: !!back(j, msgs).length || !!j.artist_id, d: back(j, msgs).length ? `file received ${when(back(j, msgs).at(-1).created_at)} — check it` : j.artist_id ? "done" : "" },
  ];
  const missing = (j) => { const f = j.form || {}; return FIELDS.filter((x) => !LATER.includes(x[0]) && applies(x, f) && !String(f[x[0]] ?? "").trim()).concat(j.kind === "group" ? mateMissing(j) : []); };
  // groupe : nom, nationalité et pièce d'identité de chaque membre (le premier est le référent, dans les champs du formulaire)
  const MK = [["legal_name", "Real name (as on the ID)"], ["nationalities", "Nationality / nationalities"], ["id_number", "CIN / passport n°"], ["id_date", "Issued on"]];
  const mates = (j) => Array.isArray(j.form?.members) ? j.form.members : [];
  // nombre de membres annoncé par le groupe : autant de fiches à remplir ici
  const sizeOf = (j) => Math.max(2, Math.min(15, +j.form?.group_size || 0), mates(j).length + 1);
  const mateMissing = (j) => { const M = Array.from({ length: sizeOf(j) - 1 }, (_, i) => mates(j)[i] || {});
    if (M.every((m) => !MK.some(([k]) => String(m[k] || "").trim()))) return [["members", `Other members (${M.length})`, "Pour chaque autre membre du groupe : nom complet, nationalité, numéro et date de délivrance de la pièce d'identité ?", "For each other member of the group: full name, nationality, ID number and issue date?"]];
    return M.flatMap((m, i) => { const n = MK.filter(([k]) => !String(m[k] || "").trim()); return n.length ? [["member" + i, `Member ${i + 2}`, `Membre ${i + 2}${m.legal_name ? ` (${m.legal_name})` : ""} : nom complet, nationalité, numéro et date de délivrance de sa pièce d'identité ?`, `Member ${i + 2}${m.legal_name ? ` (${m.legal_name})` : ""}: full name, nationality, ID number and issue date?`]] : []; }); };

  // ---------- liste ----------
  async function load(openId) {
    const { data, error } = await sb.from("floriqa_join_requests").select("*, floriqa_join_messages(author_kind, created_at)").order("updated_at", { ascending: false });
    if (error) { $("#naList").innerHTML = `<p class="muted">Error: ${esc(error.message)}</p>`; return; }
    list = data || [];
    const live = list.filter((j) => !["signed", "declined"].includes(j.status)), waiting = live.filter(unread).length, fresh = live.filter((j) => j.status === "new" && !unread(j)).length;
    $("#nNa").textContent = waiting + fresh ? String(waiting + fresh) : "";
    paintList();
    if (openId) open(openId); else if (cur) open(cur.id, true);
  }
  const unread = (j) => { const ms = (j.floriqa_join_messages || []).slice().sort((a, b) => a.created_at.localeCompare(b.created_at)); const last = ms.at(-1); return last && last.author_kind === "artist"; };
  function paintList() {
    const shown = list.filter((j) => (filter === "all" || (filter === "open" ? !["signed", "declined"].includes(j.status) : j.status === filter))
      && (!q || `${j.name} ${j.email || ""} ${j.contact || ""}`.toLowerCase().includes(q)));
    $("#naList").innerHTML = shown.map((j) => { const st = ST[j.status] || ST.new; return `<div class="ar-item na-item ${cur?.id === j.id ? "active" : ""}" data-j="${j.id}">
      <div class="grow"><b>${esc(j.name)}</b>${j.kind === "group" ? ` <span title="Group of ${sizeOf(j)}">👥 ${sizeOf(j)}</span>` : ""}${unread(j) ? ` <span class="na-dot" title="New reply">●</span>` : ""}<div class="muted" style="font-size:.8rem">${esc(j.email || j.phone || j.contact || "")}</div>
        <div class="muted" style="font-size:.75rem">${when(j.created_at)}</div></div><span class="badge ${st[0]}">${st[1]}</span></div>`; }).join("") || `<p class="muted" style="padding:1rem">No artist here yet. Artists who click “I'm interested” on their invitation page appear in this list. You can also add one by hand with “+ New artist”.</p>`;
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
        <div class="muted" style="font-size:.8rem">${j.added_by ? "Added by hand" : "Interested"} on ${when(j.created_at)} · ${j.added_by ? "form" : "page"} in ${j.lang === "en" ? "English" : "French"}</div></div>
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
            <div class="bl-card"><div class="bl-subh">🎤 Project</div><div class="na-kind"><label><input type="radio" name="_kind" value="solo" ${j.kind === "group" ? "" : "checked"}> 👤 Solo</label><label><input type="radio" name="_kind" value="group" ${j.kind === "group" ? "checked" : ""}> 👥 Group (duo, trio, band)</label></div>
              <p class="muted" style="font-size:.82rem;margin:.4rem 0 0">It decides the form the artist sees and the contract.</p></div>
            <div class="bl-card"><div class="bl-subh">💳 Paid as</div>
              <div class="na-kind"><label><input type="radio" name="payee_kind" value="individual" ${f.payee_kind === "individual" ? "checked" : ""}> 👤 In their own name</label><label><input type="radio" name="payee_kind" value="company" ${f.payee_kind === "company" ? "checked" : ""}> 🏢 Through their company</label></div>
              <div data-co ${f.payee_kind === "company" ? "" : "hidden"} class="row2">${inp("company_name")}${inp("company_tax_id")}${inp("company_address")}</div></div>
            <div class="bl-card"><div class="bl-subh">🎧 Artist</div><div class="row2">${inp("stage_name", f.stage_name ?? j.name)}${inp("legal_name")}
              <div class="field ${!(f.perf_types || "").trim() ? "na-miss" : ""}" style="grid-column:1/-1"><span>Types of performance</span><div class="na-kind">${["DJ Set", "Live Act", "Hybrid (DJ + Live)"].map((t) => `<label><input type="checkbox" name="perf_types" value="${esc(t)}" ${(f.perf_types || "").split(",").includes(t) ? "checked" : ""}> ${esc(t)}</label>`).join("")}</div></div>
              <label class="field"><span>E-mail (for the conversation)</span><input type="email" name="_email" value="${esc(j.email || "")}"></label><label class="field"><span>Phone / WhatsApp</span><input type="text" name="_phone" value="${esc(j.phone || "")}"></label>
              ${inp("instagram")}${inp("soundcloud")}</div></div>
            <div class="bl-card"><div class="bl-subh">🏠 Residence</div><div class="row2">
              <label class="field"><span>Country of residence</span><select name="residence_code"><option value="">—</option>${CTRY().map((x) => `<option value="${x.c}" ${f.residence_code === x.c ? "selected" : ""}>${esc(x.en)}</option>`).join("")}</select></label>
              ${inp("residence_city")}${inp("nationalities", (f.nationalities || "").split(",").filter(Boolean).map((c) => cName(c)).join(", "), "Tunisia, France")}${inp("id_number")}${inp("id_date", null, "jj-mm-aaaa")}</div>
              <p class="muted" style="font-size:.82rem;margin:.2rem 0 0">${(f.nationalities || "").split(",").includes("TN") ? "Tunisian: CIN number and issue date." : "Not Tunisian: passport number and issue date."}</p></div>
            <div class="bl-card" data-group ${j.kind === "group" ? "" : "hidden"}><div class="bl-subh">👥 Other members</div><label class="field" style="max-width:220px"><span>People in the group (total)</span><input type="number" name="group_size" min="2" max="15" value="${sizeOf(j)}"></label><p class="muted" style="font-size:.82rem;margin:-.2rem 0 .6rem">The person above is the lead member (approvals${f.payee_kind === "company" ? "" : " and payments"}). Everyone appears in the contract and signs it.</p>
              <div data-mates></div><button class="btn small" type="button" data-madd>＋ Add a member</button></div>
            <button class="btn primary" type="submit">Save the form</button>
          </form>
          <h3 style="margin-top:1.2rem">✍️ Contract Artist ↔ Agency</h3>
          <div class="bl-card"><p class="muted" style="margin:0">${j.kind === "group" ? `👥 Group of ${sizeOf(j)}: every member is named and signs. ` : ""}${f.payee_kind === "company" ? "🏢 Contract with the artist's company (artist paid through their company)." : f.payee_kind === "individual" ? "👤 Contract with the artist in their own name." : "Choose first how the artist is paid (own name or company): it decides which contract is used."}</p>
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
    const mbox = $("[data-mates]", form), addMate = (m = {}, focus) => { const d = document.createElement("div"); d.className = "bl-sub"; d.dataset.mate = ""; d.style.marginBottom = ".7rem";
      d.innerHTML = `<div class="bl-subh bl-mh"><span data-hn></span><button type="button" class="btn small danger" data-mdel>Remove</button></div><div class="row2">${MK.map(([k, l]) => { const v = k === "nationalities" ? String(m[k] || "").split(",").filter(Boolean).map((c) => cName(c)).join(", ") : m[k] || ""; return `<label class="field ${v ? "" : "na-miss"}"><span>${l}</span><input type="text" data-k="${k}" value="${esc(v)}" ${k === "id_date" ? 'placeholder="jj-mm-aaaa" inputmode="numeric" maxlength="10"' : k === "nationalities" ? 'placeholder="Tunisia, France"' : ""}></label>`; }).join("")}</div>`;
      const dt = $('[data-k="id_date"]', d); dt.oninput = () => Floriqa.dateType(dt); $("[data-mdel]", d).onclick = () => { d.remove(); num(true); }; mbox.appendChild(d); num(); if (focus) $("input", d).focus(); },
      num = (sync) => { const L = $$("[data-mate] [data-hn]", mbox); L.forEach((x, i) => { x.textContent = `Member ${i + 2}`; }); if (sync) form.group_size.value = Math.max(2, L.length + 1); };
    for (let i = 0; i < sizeOf(j) - 1; i++) addMate(mates(j)[i] || {}); $("[data-madd]", form).onclick = () => { addMate({}, true); num(true); };
    // changer le nombre ajoute des fiches vides, ou retire les dernières si elles sont vides
    form.group_size.onchange = () => { const n = Math.max(2, Math.min(15, +form.group_size.value || 2)); while ($$("[data-mate]", mbox).length < n - 1) addMate();
      for (const d of $$("[data-mate]", mbox).reverse()) { if ($$("[data-mate]", mbox).length <= n - 1) break; if ($$("input", d).some((i) => i.value.trim())) { toast("Remove the member's card first: it is filled in.", "err"); break; } d.remove(); } num(true); };
    $$("[name=_kind]", form).forEach((r) => r.onchange = () => { $("[data-group]", form).hidden = r.value !== "group"; });
    if (form.id_date) { form.id_date.inputMode = "numeric"; form.id_date.maxLength = 10; form.id_date.oninput = () => Floriqa.dateType(form.id_date); }
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form), nf = { ...f };
      FIELDS.forEach(([k]) => { if (fd.has(k)) nf[k] = String(fd.get(k) || "").trim(); });
      nf.perf_types = fd.getAll("perf_types").join(",");
      nf.payee_kind = fd.get("payee_kind") || f.payee_kind || "";
      nf.residence_code = fd.get("residence_code") || "";
      nf.nationalities = String(fd.get("nationalities") || "").split(",").map((s) => s.trim()).filter(Boolean).map((s) => (typeof codeOf === "function" ? codeOf(s) : null) || s.toUpperCase().slice(0, 2)).join(",");
      nf.residence_country = cName(nf.residence_code, "fr");
      nf.id_kind = nf.nationalities.split(",").includes("TN") ? "cin" : "passport";
      { const er = nf.id_date ? Floriqa.dateErr(nf.id_date) : ""; if (er) { form.id_date.classList.add("bad"); form.id_date.focus(); return toast({ format: "Dates must be written jj-mm-aaaa (e.g. 23-10-2024).", invalid: "This date does not exist — check the day and the month (jj-mm-aaaa).", future: "This date is in the future — please check it.", old: "Please check the year of this date." }[er], "err"); } }
      const email = String(fd.get("_email") || "").trim().toLowerCase(), phoneV = String(fd.get("_phone") || "").trim();
      if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast("This e-mail address doesn't look right.", "err");
      const kind = fd.get("_kind") === "group" ? "group" : "solo";
      if (kind === "group") { nf.members = []; nf.group_size = $$("[data-mate]", mbox).length + 1;
        for (const d of $$("[data-mate]", mbox)) { const m = {}; MK.forEach(([k]) => { m[k] = $(`[data-k="${k}"]`, d).value.trim(); }); if (!Object.values(m).some(Boolean)) continue;
          const er = m.id_date ? Floriqa.dateErr(m.id_date) : ""; if (er) { const i = $('[data-k="id_date"]', d); i.classList.add("bad"); i.focus(); return toast(`${$("[data-hn]", d).textContent}: check the date (jj-mm-aaaa).`, "err"); }
          m.nationalities = m.nationalities.split(",").map((s) => s.trim()).filter(Boolean).map((s) => (typeof codeOf === "function" ? codeOf(s) : null) || s.toUpperCase().slice(0, 2)).join(","); m.id_kind = m.nationalities.split(",").includes("TN") ? "cin" : "passport"; nf.members.push(m); } }
      const { error } = await sb.from("floriqa_join_requests").update({ form: nf, kind, email: email || null, phone: phoneV || null, updated_at: new Date().toISOString() }).eq("id", j.id);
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
      // contrat signé : même vérification que pour les promoteurs, puis rangé dans la fiche de l'artiste
      let res = null;
      if (j.contract?.path) {
        res = await agreementVerify(j.contract, back(j, msgs).flatMap((m) => (m.attachments || []).map((x) => ({ ...x, created_at: m.created_at }))), j.name);
        if (!res) return;
      } else if (!confirm("No contract was sent to this artist from New Artists, so there is no signed agreement to check and save. Move to Artists anyway?")) return;
      const { data: aid, error } = await sb.rpc("floriqa_join_convert", { p_id: j.id });
      if (error) return toast("Error: " + error.message, "err");
      if (res) { try { await agreementSave(aid, j.contract, res); } catch (e) { toast("Artist created, but the signed agreement was not saved: " + (e?.message || e) + " — add it from Artists → Billing & contract.", "err"); } }
      toast(`${j.name} is now in Artists${res ? ", with the signed agreement" : ""}.`);
      if (typeof loadArtists === "function") await loadArtists();
      load();
    };
  }

  // ---------- onglet ----------
  // ---------- contrat Artiste ↔ Agence : aperçu, puis envoi par e-mail en PDF déjà signé par Floriqa ----------
  function contractDialog(j) {
    const f = { ...(j.form || {}) }; if (!f.stage_name) f.stage_name = j.name;
    const group = j.kind === "group"; f.members = group ? mates(j).filter((m) => String(m.legal_name || "").trim()) : [];
    const v = (j.contract?.version || 0) + 1;
    const number = `ART-${new Date().getFullYear()}-${j.id.slice(0, 4).toUpperCase()}${v > 1 ? `-v${v}` : ""}`;
    const meX = (typeof me !== "undefined" && me) || {};
    const signer = meX.display_name || "Hamed Khalil Maaref";
    let lang = j.contract?.lang || (j.lang === "fr" ? "fr" : "en"), imgs = null;
    const date0 = new Date().toISOString(); let code = "";
    const opts = () => ({ lang, number, date: date0, signedBy: signer, images: imgs || {}, code });
    // code de contrôle (empreinte du texte) : en bas de chaque page, vérifié au retour du contrat signé
    const recode = async () => { code = await FloriqaArtistContract.code(f, { lang, number, date: date0, signedBy: signer }); };
    const w = document.createElement("div");
    w.className = "confirm-overlay"; w.style.alignItems = "flex-start"; w.style.overflow = "auto"; w.style.zIndex = "500";
    w.innerHTML = `<div style="width:min(860px,100%);margin:2rem auto">
      <div class="toolbar" style="justify-content:flex-end;margin-bottom:.6rem;gap:.5rem;display:flex;flex-wrap:wrap;align-items:center">
        <span class="grow" style="color:#fff"><b>${f.payee_kind === "company" ? "🏢 Artist through their company" : "👤 Artist in their own name"}${group ? ` · 👥 group of ${f.members.length + 1}` : ""}</b> · n° ${esc(number)}</span>
        <select data-lg><option value="en">English</option><option value="fr">Français</option></select>
        <button class="btn" data-close>Close</button><button class="btn" data-pdf>Download PDF</button>
        <button class="btn primary" data-send ${j.email ? "" : "disabled title=\"No e-mail address for this artist\""}>✍️ Send it signed by Floriqa</button></div>
      <div class="ct-paper" data-paper></div></div>`;
    document.body.appendChild(w);
    FloriqaContract.preload();
    const paint = () => { w.querySelector("[data-paper]").innerHTML = FloriqaContract.html({}, FloriqaArtistContract.blocks(f, opts())); };
    recode().then(paint);
    w.querySelector("[data-lg]").value = lang;
    w.querySelector("[data-lg]").onchange = async (e) => { lang = e.target.value; await recode(); paint(); };
    paint();
    // notre signature et notre cachet (les mêmes que sur les contrats de booking)
    (async () => { try { if (typeof agencyImages === "function" && typeof sealFor === "function") { imgs = sealFor(await agencyImages(), number) || {}; paint(); } } catch {} })();
    const close = () => w.remove();
    w.querySelector("[data-close]").onclick = close;
    w.addEventListener("click", (e) => { if (e.target === w) close(); });
    const make = async () => { if (!code) await recode(); return FloriqaContract.pdf({ lang, number, code, initials: true, artist: f.stage_name, data: {} }, { blob: true, blocks: FloriqaArtistContract.blocks(f, opts()),
      name: `${lang === "fr" ? "Contrat" : "Agreement"}-Floriqa-${String(f.stage_name || "Artist").replace(/[^A-Za-z0-9]+/g, "_")}-${number}.pdf` }); };
    w.querySelector("[data-pdf]").onclick = async (e) => { const bt = e.currentTarget; bt.disabled = true;
      try { const { blob, name } = await make(); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); } catch (err) { toast("PDF failed: " + (err?.message || err), "err"); }
      bt.disabled = false; };
    w.querySelector("[data-send]").onclick = async (e) => {
      const bt = e.currentTarget;
      if (!String(f.id_number || "").trim() || !String(f.id_date || "").trim()) return toast("The contract needs the artist's ID document: fill in the CIN / passport number and its issue date in the form first.", "err");
      if (group) { const mm = mateMissing(j); if (mm.length) return toast(`The contract needs every member's details: ${mm.map((x) => x[1]).join(", ")}.`, "err"); }
      if (!confirm(`Send this contract to ${j.email}, already signed by Floriqa?`)) return;
      bt.disabled = true; bt.textContent = "Sending…";
      try {
        const { blob, name } = await make();
        const path = `join/${j.id}/${number}-${Date.now()}.pdf`;
        const up = await sb.storage.from("floriqa-contracts").upload(path, blob, { contentType: "application/pdf" });
        if (up.error) throw up.error;
        const fr = lang === "fr", who = f.legal_name ? f.legal_name.split(" ")[0] : j.name;
        const body = group ? (fr
          ? `Bonjour ${who},\n\nVoici le contrat de représentation de ${f.stage_name} avec Floriqa (n° ${number}), déjà signé de notre côté.\n\nPour le valider :\n1. Lisez-le attentivement, tous ensemble ;\n2. Le membre référent paraphe chaque page (en bas, à côté de « Paraphe ») ;\n3. Chaque membre signe dans sa case à la fin, avec la mention « Lu et approuvé » et la date ;\n4. Renvoyez-le-nous en répondant à cet e-mail (PDF signé, scan ou photo bien lisible de chaque page).\n\nSi vous avez une question sur un point du contrat, répondez simplement à cet e-mail.\n\nÀ très vite,`
          : `Hello ${who},\n\nHere is the representation agreement of ${f.stage_name} with Floriqa (no. ${number}), already signed on our side.\n\nTo validate it:\n1. Read it carefully, all together;\n2. The lead member initials every page (at the bottom, next to "Initials");\n3. Each member signs in their own box at the end, with "Read and approved" and the date;\n4. Send it back by replying to this e-mail (signed PDF, scan or clear photo of every page).\n\nIf you have a question about any point of the agreement, just reply to this e-mail.\n\nTalk soon,`) : fr
          ? `Bonjour ${who},\n\nVoici ton contrat de représentation avec Floriqa (n° ${number}), déjà signé de notre côté.\n\nPour le valider :\n1. Lis-le attentivement ;\n2. Paraphe chaque page (en bas, à côté de « Paraphe ») et signe la dernière, avec la mention « Lu et approuvé » et la date ;\n3. Renvoie-le-nous en répondant à cet e-mail (PDF signé, scan ou photo bien lisible de chaque page).\n\nSi tu as une question sur un point du contrat, réponds simplement à cet e-mail.\n\nÀ très vite,`
          : `Hello ${who},\n\nHere is your representation agreement with Floriqa (no. ${number}), already signed on our side.\n\nTo validate it:\n1. Read it carefully;\n2. Initial every page (at the bottom, next to "Initials") and sign the last one, with "Read and approved" and the date;\n3. Send it back by replying to this e-mail (signed PDF, scan or clear photo of every page).\n\nIf you have a question about any point of the agreement, just reply to this e-mail.\n\nTalk soon,`;
        const { data: { user: u } } = await sb.auth.getUser();
        const { data: m, error } = await sb.from("floriqa_join_messages").insert({ join_id: j.id, author_kind: "agency", author: u.id, author_name: meX.display_name || "Floriqa", body, email_status: "pending", attachments: [{ path, name }] }).select().single();
        if (error) throw error;
        const r = await sb.functions.invoke("floriqa-mail", { body: { type: "join_message", id: m.id } });
        if (!r.data?.ok) throw new Error(r.data?.error || r.error?.message || "e-mail not sent");
        const now = new Date().toISOString();
        await sb.from("floriqa_join_requests").update({ status: "contract_sent", updated_at: now,
          contract: { number, code, date: date0, version: v, lang, kind: f.payee_kind, people: f.members.length + 1, path, name, sent_at: now, sent_by: signer, previous: j.contract ? [...(j.contract.previous || []), { number: j.contract.number, path: j.contract.path, sent_at: j.contract.sent_at }] : [] } }).eq("id", j.id);
        toast(`Contract sent to ${j.email}.`); close(); load(j.id);
      } catch (err) { toast("Not sent: " + (err?.message || err), "err"); bt.disabled = false; bt.textContent = "✍️ Send it signed by Floriqa"; }
    };
  }

  // ---------- ajout à la main, sans invitation ----------
  function addDialog() {
    const w = document.createElement("div"), meX = (typeof me !== "undefined" && me) || {}; w.className = "confirm-overlay";
    w.innerHTML = `<form class="card confirm-box" role="dialog" aria-modal="true" aria-label="New artist" novalidate>
      <h3>New artist</h3><p class="muted" style="margin:.4rem 0 1rem">No invitation is sent. Only the name is needed now: you can complete the rest afterwards, or send them the form.</p>
      <label class="field"><span>Artist name *</span><input type="text" name="name" maxlength="120" autocomplete="off"></label>
      <div class="row2"><label class="field"><span>E-mail</span><input type="email" name="email" maxlength="200" autocomplete="off"></label><label class="field"><span>Phone / WhatsApp</span><input type="text" name="phone" maxlength="60" autocomplete="off"></label>
        <label class="field"><span>Instagram</span><input type="text" name="instagram" maxlength="300" autocomplete="off"></label><label class="field"><span>Project</span><select name="kind"><option value="solo">Solo</option><option value="group">Group (duo, trio, band)</option></select></label><label class="field"><span>Language of the form</span><select name="lang"><option value="en">English</option><option value="fr">French</option></select></label></div>
      <p class="na-dup" role="alert" hidden style="margin:.2rem 0 0;color:#b5651d"></p>
      <div class="toolbar" style="justify-content:flex-end;margin-top:1rem"><button type="button" class="btn" data-no>Cancel</button><button class="btn primary" data-yes>Add the artist</button></div></form>`;
    const F = $("form", w), dup = $(".na-dup", w), key = (e) => { if (e.key === "Escape") close(); }, close = () => { w.remove(); document.removeEventListener("keydown", key); }; let sure = "";
    $("[data-no]", w).onclick = close; document.addEventListener("keydown", key); document.body.appendChild(w); F.elements.name.focus();
    const g = (k) => F.elements[k].value.trim(); F.oninput = () => { dup.hidden = true; $("[data-yes]", w).textContent = "Add the artist"; sure = ""; };
    F.onsubmit = async (e) => {
      e.preventDefault(); const name = g("name"), email = g("email").toLowerCase(), phone = g("phone"), b = $("[data-yes]", w);
      if (!name) { F.elements.name.focus(); return toast("Write the artist's name.", "err"); }
      if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { F.elements.email.focus(); return toast("This e-mail address doesn't look right.", "err"); }
      // déjà dans New Artists ou dans Artists ? on prévient, un deuxième clic confirme
      const low = (s) => String(s || "").trim().toLowerCase(), here = list.find((j) => low(j.name) === low(name) || (email && low(j.email) === email)), there = (typeof artists !== "undefined" ? artists : []).find((a) => low(a.name) === low(name));
      if ((here || there) && sure !== name + email) { sure = name + email; dup.textContent = here ? `${here.name} is already in New Artists (${(ST[here.status] || ST.new)[1]}).` : `${there.name} is already in Artists.`; dup.hidden = false; b.textContent = "Add anyway"; return; }
      b.disabled = true; const now = new Date().toISOString(), form = { stage_name: name, ...(g("instagram") ? { instagram: g("instagram") } : {}) };
      const { data, error } = await sb.from("floriqa_join_requests").insert({ name, contact: email || (phone.length > 2 ? phone : "Added by hand"), email: email || null, phone: phone || null, lang: g("lang"), kind: g("kind"), form, status: "talking", notified_at: now, added_by: meX.display_name || "Floriqa" }).select("id").single();
      if (error) { b.disabled = false; return toast("Error: " + error.message, "err"); }
      close(); toast(`${name} added.`); if (!["open", "talking", "all"].includes(filter)) { filter = "open"; $("#naFilter").value = "open"; } q = ""; $("#naSearch").value = ""; load(data.id);
    };
  }

  window.mountNewArtists = (openId) => {
    const pane = document.querySelector('[data-pane="newartists"]'); if (!pane) return;
    if (!pane.dataset.ready) {
      pane.dataset.ready = "1";
      $("#naSearch").oninput = (e) => { q = e.target.value.trim().toLowerCase(); paintList(); };
      $("#naFilter").onchange = (e) => { filter = e.target.value; paintList(); };
      $("#naRefresh").onclick = () => load();
      $("#naNew").onclick = addDialog;
    }
    load(openId);
  };
  window.newArtistsBadge = async () => {
    const { data } = await sb.from("floriqa_join_requests").select("id, status, floriqa_join_messages(author_kind, created_at)");
    const n = (data || []).filter((j) => !["signed", "declined"].includes(j.status) && (j.status === "new" || unread(j))).length; const b = $("#nNa"); if (b) b.textContent = n ? String(n) : "";
  };
})();

// ---------- contrat Artiste ↔ Agence signé : vérification (comme pour les promoteurs) puis rangement dans la fiche artiste ----------
// ct = { number, code, lang, path, name } (PDF envoyé) ; cands = fichiers reçus [{ path, name, created_at }]
window.agreementVerify = (ct, cands, artistName) => new Promise((resolve) => {
  const w = document.createElement("div"); w.className = "confirm-overlay"; w.style.zIndex = "500"; document.body.appendChild(w);
  const close = (v) => { w.remove(); resolve(v); };
  const ups = [];
  // étape 1 : quel fichier est le contrat signé ?
  const pick = () => {
    w.innerHTML = `<div class="card confirm-box vf-box"><h3>✍️ Signed agreement — 1 · Which file is the signed contract?</h3>
      ${cands.length ? `<p class="muted">Files ${esc(artistName)} sent after receiving the contract. Tick the one(s) that make up the signed contract (one PDF, or one photo per page, in order).</p>
        ${cands.map((x, i) => `<label class="lg-chk"><input type="checkbox" data-c="${i}" ${cands.length === 1 ? "checked" : ""}> 📎 ${esc(x.name)} <span class="muted">· ${Floriqa.fmtDate ? Floriqa.fmtDate(x.created_at) : ""}</span></label>`).join("")}`
        : `<p class="muted">No file received by e-mail after the contract was sent. Add the signed copy from your computer.</p>`}
      <p style="margin-top:.7rem"><label class="btn small">⬆ Add a file from your computer<input type="file" accept="application/pdf,image/*" multiple hidden data-up></label> <span class="muted" data-upn>${ups.length ? `${ups.length} file(s) added` : ""}</span></p>
      <div class="toolbar" style="justify-content:flex-end;margin-top:.8rem"><button class="btn" data-no>Cancel</button><button class="btn primary" data-go>Compare with the contract sent</button></div></div>`;
    w.querySelector("[data-no]").onclick = () => close(null);
    w.querySelector("[data-up]").onchange = (e) => { ups.push(...e.target.files); w.querySelector("[data-upn]").textContent = `${ups.length} file(s) added`; };
    w.querySelector("[data-go]").onclick = () => {
      const chosen = [...w.querySelectorAll("[data-c]:checked")].map((x) => cands[+x.dataset.c]);
      if (!chosen.length && !ups.length) return toast("Choose the signed contract, or add it from your computer.", "err");
      compare(chosen, [...ups]);
    };
  };
  // étape 2 : comparaison page par page, alertes automatiques, liste à cocher
  const compare = async (chosen, files) => {
    w.innerHTML = `<div class="card confirm-box vf-box"><h3>✍️ Signed agreement — 2 · Check</h3><p class="muted">Reading the files…</p></div>`;
    let ours, theirs; const got = [];
    try {
      const dl = async (path) => { const { data, error } = await sb.storage.from("floriqa-contracts").download(path); if (error || !data) throw new Error("could not open " + path); return data; };
      ours = await flatten(await dl(ct.path), ct.name || "contract.pdf");
      theirs = { pages: [], warn: { text: "", words: 0, annots: 0, fields: 0, files: 0, js: false } };
      for (const x of chosen) got.push({ blob: await dl(x.path), name: x.name });
      for (const f of files) got.push({ blob: f, name: f.name });
      for (const g of got) { const r = await flatten(g.blob, g.name); theirs.pages.push(...r.pages);
        for (const k of ["words", "annots", "fields", "files"]) theirs.warn[k] += r.warn[k]; theirs.warn.text += r.warn.text; theirs.warn.js ||= r.warn.js; }
    } catch (e) { toast("Could not read the files: " + (e?.message || e), "err"); return pick(); }
    const W = theirs.warn, bad = [W.words && `it contains ${W.words} words of digital text — a real scan or photo has none`, W.annots && `${W.annots} note(s) / annotation(s)`, W.fields && `${W.fields} form field(s)`, W.files && `${W.files} attached file(s)`, W.js && "code that runs when opened"].filter(Boolean);
    const n1 = ours.pages.length, n2 = theirs.pages.length, fr = ct.lang === "fr";
    const checks = [["pages", `Same number of pages (sent: ${n1}, received: ${n2})`],
      ...(ct.code ? [["code", `Every page shows agreement n° ${ct.number} and the code ${ct.code}`]] : []),
      ["initials", `Every page is initialled by the ${ct.people > 1 ? "lead member" : "artist"}`], ["sign", `${ct.people > 1 ? `All ${ct.people} members signed at the end, each with the date and` : "The last page is signed, dated,"} with “${fr ? "Lu et approuvé" : "Read and approved"}”`],
      ["clean", "Nothing crossed out, added or covered, on any page (use “Reveal”)"]];
    let i = 0, reveal = false; const ck = {};
    const img = (cv) => cv ? `<img src="${cv.toDataURL("image/jpeg", .8)}" alt="">` : `<div class="vf-none">No page</div>`;
    const draw = () => {
      const sy = [w.scrollTop, w.querySelector(".vf-box")?.scrollTop || 0];
      w.innerHTML = `<div class="card confirm-box vf-box" role="dialog" aria-modal="true"><h3>✍️ Signed agreement — 2 · Check the signed contract</h3>
        ${bad.length ? `<div class="vf-warn">⚠️ <b>This file is not a plain scan:</b> ${esc(bad.join(", "))}. Hidden content can change what is signed: read it before going on.
          ${W.text ? `<details><summary>Show the hidden / digital text</summary><pre>${esc(W.text.slice(0, 6000))}</pre></details>` : ""}</div>` : `<div class="vf-ok">✓ Plain scan: no hidden text, notes, fields, attachments or code.</div>`}
        ${n1 !== n2 ? `<div class="vf-warn">⚠️ Page count differs: the contract sent has ${n1} pages, the file received has ${n2}.</div>` : ""}
        <div class="vf-bar"><button class="btn small" data-p="-1" ${i ? "" : "disabled"}>‹</button><b>Page ${i + 1} / ${Math.max(n1, n2)}</b><button class="btn small" data-p="1" ${i < Math.max(n1, n2) - 1 ? "" : "disabled"}>›</button>
          <span class="grow"></span><label class="lg-chk"><input type="checkbox" data-rev ${reveal ? "checked" : ""}> 🔦 Reveal (strong contrast: shows faint or hidden marks)</label></div>
        <div class="vf-two"><div><div class="muted">Contract sent</div>${img(ours.pages[i])}</div><div><div class="muted">Received from the artist</div><div class="${reveal ? "vf-rev" : ""}">${img(theirs.pages[i])}</div></div></div>
        <div class="vf-checks">${checks.map(([k, l]) => `<label class="lg-chk"><input type="checkbox" data-ck="${k}" ${ck[k] ? "checked" : ""}> ${esc(l)}</label>`).join("")}</div>
        <div class="toolbar" style="justify-content:flex-end;margin-top:.8rem"><button class="btn" data-back>‹ Other file</button><button class="btn" data-no>Cancel</button><button class="btn primary" data-yes ${checks.every(([k]) => ck[k]) ? "" : "disabled"}>I checked every page — save the signed contract</button></div></div>`;
      w.scrollTop = sy[0]; { const bx = w.querySelector(".vf-box"); if (bx) bx.scrollTop = sy[1]; }
      w.querySelectorAll("[data-p]").forEach((x) => x.onclick = () => { i += +x.dataset.p; draw(); });
      w.querySelector("[data-rev]").onchange = (e) => { reveal = e.target.checked; draw(); };
      // une case cochée ne redessine pas la fenêtre (sinon elle remonte en haut)
      w.querySelectorAll("[data-ck]").forEach((x) => x.onchange = () => { ck[x.dataset.ck] = x.checked; w.querySelector("[data-yes]").disabled = !checks.every(([k]) => ck[k]); });
      w.querySelector("[data-back]").onclick = () => pick();
      w.querySelector("[data-no]").onclick = () => close(null);
      w.querySelector("[data-yes]").onclick = () => close({ files: got, verify: { by: (typeof me !== "undefined" && me?.display_name) || "Floriqa", at: new Date().toISOString(), pages: [n1, n2], warnings: bad } });
    };
    draw();
  };
  pick();
});
// range le contrat envoyé + la copie signée vérifiée dans la fiche de l'artiste (dossier privé artist-agreements/<artiste>)
window.agreementSave = async (aid, ct, res) => {
  const dir = `artist-agreements/${aid}`, stamp = Date.now(), safe = (n) => String(n || "file").replace(/[^A-Za-z0-9._-]+/g, "_");
  let sent = null;
  if (ct.path) { const { data } = await sb.storage.from("floriqa-contracts").download(ct.path);
    if (data) { const p = `${dir}/sent-${safe(ct.number)}-${stamp}.pdf`; const u = await sb.storage.from("floriqa-contracts").upload(p, data, { contentType: "application/pdf" }); if (!u.error) sent = { path: p, name: ct.name || `${ct.number}.pdf` }; } }
  const signed = [];
  for (const [k, g] of res.files.entries()) { const p = `${dir}/signed-${safe(ct.number)}-${stamp}-${k + 1}-${safe(g.name)}`;
    const u = await sb.storage.from("floriqa-contracts").upload(p, g.blob, { contentType: g.blob.type || "application/octet-stream" }); if (u.error) throw u.error; signed.push({ path: p, name: g.name }); }
  const rec = { number: ct.number || null, code: ct.code || null, lang: ct.lang || null, sent, signed, verify: res.verify, saved_at: new Date().toISOString() };
  const { data: bl } = await sb.from("floriqa_artist_billing").select("artist_id").eq("artist_id", aid).maybeSingle();
  const q = bl ? sb.from("floriqa_artist_billing").update({ agency_contract: rec }).eq("artist_id", aid) : sb.from("floriqa_artist_billing").insert({ artist_id: aid, agency_contract: rec });
  const { error } = await q; if (error) throw error;
  return rec;
};
// bloc « Contrat Floriqa » dans Artists → Billing & contract
window.mountAgreement = (el, a, b) => {
  if (!el) return;
  const r = b?.agency_contract;
  const open = async (path) => { const { data, error } = await sb.storage.from("floriqa-contracts").createSignedUrl(path, 300); if (error) return toast("Could not open the file.", "err"); window.open(data.signedUrl, "_blank", "noopener"); };
  el.innerHTML = `<section class="bl-card"><h4>📄 Agreement with Floriqa</h4>
    ${r ? `<p style="margin:.2rem 0">✓ Agreement n° <b>${esc(r.number || "—")}</b>${r.code ? ` · code ${esc(r.code)}` : ""} — signed copy checked by ${esc(r.verify?.by || "—")} on ${Floriqa.fmtDate ? Floriqa.fmtDate(r.verify?.at || r.saved_at) : ""}${r.verify?.warnings?.length ? ` <span style="color:#b5651d">(⚠️ ${esc(r.verify.warnings.join(", "))})</span>` : ""}</p>
      <p class="muted" style="margin:.2rem 0">${(r.signed || []).map((x, i) => `<a href="#" data-op="${esc(x.path)}">📎 Signed copy${r.signed.length > 1 ? ` ${i + 1}` : ""}</a>`).join(" · ")}${r.sent ? ` · <a href="#" data-op="${esc(r.sent.path)}">📄 Contract sent</a>` : ""}</p>`
      : `<p class="muted" style="margin:.2rem 0">No signed agreement saved yet.</p>`}
    <p class="muted" style="font-size:.8rem;margin:.3rem 0 0">🔒 Private: never shared with promoters.</p>
    <div class="toolbar" style="margin-top:.5rem"><button class="btn small" type="button" data-agadd>${r ? "Replace the signed copy" : "⬆ Add the signed agreement"}</button></div></section>`;
  el.querySelectorAll("[data-op]").forEach((x) => x.onclick = (e) => { e.preventDefault(); open(x.dataset.op); });
  el.querySelector("[data-agadd]").onclick = async () => {
    // contrat envoyé depuis New Artists (s'il existe) : on compare avec lui ; sinon le fichier est rangé après une simple confirmation
    const { data: jr } = await sb.from("floriqa_join_requests").select("contract").eq("artist_id", a.id).not("contract", "is", null).order("updated_at", { ascending: false }).limit(1);
    const ct = jr?.[0]?.contract || (r?.sent ? { ...r, path: r.sent.path, name: r.sent.name } : null);
    if (ct?.path) {
      const res = await agreementVerify(ct, [], a.name); if (!res) return;
      try { await agreementSave(a.id, ct, res); toast("Signed agreement saved."); } catch (e) { return toast("Not saved: " + (e?.message || e), "err"); }
    } else {
      const inp = document.createElement("input"); inp.type = "file"; inp.accept = "application/pdf,image/*"; inp.multiple = true;
      const files = await new Promise((ok) => { inp.onchange = () => ok([...inp.files]); inp.click(); }); if (!files.length) return;
      if (!confirm("No contract sent from the platform was found for this artist, so there is nothing to compare with. Save this file as the signed agreement?")) return;
      try { await agreementSave(a.id, { number: null }, { files: files.map((f) => ({ blob: f, name: f.name })), verify: { by: (typeof me !== "undefined" && me?.display_name) || "Floriqa", at: new Date().toISOString(), pages: [null, null], warnings: ["no comparison: contract not sent from the platform"] } }); toast("Signed agreement saved."); }
      catch (e) { return toast("Not saved: " + (e?.message || e), "err"); }
    }
    const { data: nb } = await sb.from("floriqa_artist_billing").select("*").eq("artist_id", a.id).maybeSingle();
    mountAgreement(el, a, nb);
  };
};
