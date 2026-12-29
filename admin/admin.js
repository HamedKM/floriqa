// Floriqa — admin panel
const { sb, esc, media, buildChrome, toast, fmtDate, fmtSize, mail, authFlow, accountSettings } = Floriqa;
buildChrome({ light: true });

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const show = (id) => ["auth", "denied", "panel"].forEach((x) => $("#" + x).classList.toggle("hidden", x !== id));
const MAX = 50 * 1024 * 1024;
const PUB = "floriqa-public";
const PK = "floriqa-presskit", PKS = Floriqa.pkStore(sb);
const SITE = location.origin + location.pathname.replace(/admin\/.*$/, "");
const STATUS = { new: "New", negotiating: "In negotiation", awaiting_payment: "Awaiting payment", awaiting_docs: "Awaiting press kit & legal docs", confirmed: "Confirmed", completed: "Completed", cancelled: "Cancelled", unsuccessful: "Unsuccessful" };
const SCLASS = { new: "new", negotiating: "in_progress", awaiting_payment: "in_progress", awaiting_docs: "in_progress", confirmed: "accepted", completed: "archived", cancelled: "declined", unsuccessful: "declined" };
const PKCAT = { photo: "HD photos", presentation: "Presentations / riders", video: "Videos", audio: "Audio", admin: "Administrative documents", other: "Other" };
let me = null, user = null, managers = [], links = [];
const MGMT = "management@floriqa.xyz";
const myArtist = (id) => me.is_super || me.artists.includes(id);
// répondre au promoteur : manager assigné ; super admins quand management@ est assigné
const canNegotiate = (artistId) => !!artistId && (me.nego_all || links.some((l) => l.artist_id === artistId &&
  (l.manager_email === me.email || (me.is_super && l.manager_email === MGMT))));
const managersOf = (artistId) => links.filter((l) => l.artist_id === artistId).map((l) => l.manager_email);

$$("[data-logout]").forEach((b) => b.addEventListener("click", async () => { await sb.auth.signOut(); location.reload(); }));

// ---------- page d'invitation d'un artiste (prospection) : un lien personnel par artiste, gardé dans une liste ----------
// guide de l'artiste et presskit (français / anglais) : liens à ouvrir ou à copier
function mountGuideLink(box) {
  const LINKS = [["📖 Artist guide", "guide"], ["📁 Presskit", "guide/presskit"]];
  box.prepend(...LINKS.map(([title, path]) => {
    const url = `${SITE}${path}/`, card = document.createElement("div"); card.className = "card";
    card.innerHTML = `<h3 style="margin-bottom:.6rem">${title}</h3><div class="toolbar" style="margin:0;flex-wrap:wrap"><a href="${url}" target="_blank" rel="noopener" style="font-weight:600;text-decoration:underline">floriqa.xyz/${path}</a><button class="btn small" type="button">Copy link</button></div>`;
    const b = card.querySelector("button"); b.onclick = async () => { try { await navigator.clipboard.writeText(url); b.textContent = "✓ Copied"; } catch { prompt("Copy the link:", url); } setTimeout(() => { b.textContent = "Copy link"; }, 1800); };
    return card;
  }));
}
function mountInviteLink(box) {
  const card = document.createElement("div"); card.className = "card"; box.prepend(card);
  card.innerHTML = `<h3 style="margin-bottom:.3rem">🌸 Artist invitation page</h3>
    <p class="muted" style="margin-bottom:.8rem">The page that presents Floriqa to an artist you want to sign. Create a personal link with the artist's name, and choose <b>Solo</b> or <b>Group</b>: the page, the form and the contract adapt. For a group, one person answers for everyone; you add each member's details later in New Artists. With their e-mail, it is already filled in when they say they are interested, and you can send them the invitation by e-mail from here. A deleted link stops showing the name.</p>
    <form class="toolbar" data-iv-form style="align-items:flex-end;flex-wrap:wrap"><label class="field" style="margin:0;flex:1;min-width:180px"><span>Artist name</span><input type="text" name="n" maxlength="60" required placeholder="e.g. Nova"></label>
      <label class="field" style="margin:0;flex:1;min-width:200px"><span>E-mail (optional)</span><input type="email" name="e" maxlength="200" placeholder="artist@example.com"></label>
      <label class="field" style="margin:0"><span>Project</span><select name="k"><option value="solo" selected>👤 Solo</option><option value="group">👥 Group (duo, trio, band)</option></select></label>
      <label class="field" style="margin:0"><span>Language</span><select name="l"><option value="en" selected>English</option><option value="fr">French</option><option value="">Automatic (their phone / computer)</option></select></label>
      <button class="btn primary" type="submit">Create the link</button></form>
    <div data-iv-list style="margin-top:.8rem"></div>`;
  const list = card.querySelector("[data-iv-list]"), url = (r) => `${SITE}welcome-y1ipazi2m3de.html?i=${r.id}`;
  // e-mail d'invitation : français, anglais, ou les deux quand la langue est automatique
  const inviteText = (r) => {
    const gr = r.kind === "group", fr = `Bonjour ${r.name},

Suite à notre échange, voici le lien pour finaliser notre collaboration :

${url(r)}

Ça prend quelques minutes : une courte présentation de Floriqa, puis un formulaire avec les informations nécessaires pour préparer ${gr ? "votre contrat. Une seule personne le remplit au nom de tout le groupe" : "ton contrat"}.

À très vite,`;
    const en = `Hello ${r.name},

Following our conversation, here is the link to finalise our collaboration:

${url(r)}

It takes a few minutes: a short presentation of Floriqa, then a form with the details we need to prepare your contract.${gr ? " One person fills it in for the whole group." : ""}

Talk soon,`;
    if (r.lang === "fr") return { subject: `${r.name}, pour finaliser notre collaboration`, text: fr };
    if (r.lang === "en") return { subject: `${r.name}, finalising our collaboration`, text: en };
    return { subject: `${r.name}, pour finaliser notre collaboration · finalising our collaboration`, text: `${fr}\n\n— English below —\n\n${en}` };
  };
  const paint = async () => {
    const { data, error } = await sb.from("floriqa_invite_links").select("*").order("created_at", { ascending: false });
    if (error) { list.innerHTML = `<p class="muted">Error: ${esc(error.message)}</p>`; return; }
    list.innerHTML = (data || []).map((r) => `<div class="file-row" data-iv="${esc(r.id)}" style="align-items:center">
      <div class="grow"><b>${esc(r.name)}</b> <span class="muted">· ${r.kind === "group" ? "👥 Group" : "👤 Solo"}</span>${r.email ? ` <span class="muted">· ${esc(r.email)}</span>` : ""} <span class="muted">· ${r.lang ? r.lang.toUpperCase() : "auto"} · created ${new Date(r.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · ${r.sent_at ? `✉️ sent ${new Date(r.sent_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}${r.sent_count > 1 ? ` (${r.sent_count}×)` : ""} · ` : ""}${r.opens ? `opened ${r.opens} time${r.opens > 1 ? "s" : ""}, last ${new Date(r.last_open).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}` : "not opened yet"}</span>
        <div class="iv-link" style="margin-top:.3rem">${esc(url(r))}</div></div>
      <div class="actions"><button class="btn small primary" data-iv-copy>Copy</button>${r.email ? `<button class="btn small" data-iv-mail>✉️ ${r.sent_at ? "Send again" : "Send by e-mail"}</button>` : ""}<a class="btn small" target="_blank" rel="noopener" href="${esc(url(r))}">Open ↗</a><button class="btn small danger" data-iv-del>Delete</button></div></div>`).join("") || `<p class="muted">No link yet.</p>`;
    list.querySelectorAll("[data-iv]").forEach((row) => { const r = data.find((x) => x.id === row.dataset.iv);
      row.querySelector("[data-iv-copy]").onclick = () => Floriqa.copyText(url(r));
      if (row.querySelector("[data-iv-mail]")) row.querySelector("[data-iv-mail]").onclick = async (e) => {
        const bt = e.currentTarget; // gardé avant la fenêtre (après, le navigateur ne le donne plus)
        const sig = typeof mailSign === "function" ? mailSign() : "Floriqa Agency";
        // langue de l'e-mail : au choix au moment d'envoyer (français, anglais ou les deux)
        const pick = await new Promise((resolve) => {
          let lang = r.lang === "fr" ? "fr" : "en"; // anglais par défaut
          const w = document.createElement("div"); w.className = "confirm-overlay"; w.style.alignItems = "flex-start"; w.style.overflow = "auto";
          w.innerHTML = `<div class="card confirm-box" style="width:min(680px,100%);margin:2rem auto"><h3>✉️ Send the invitation to ${esc(r.name)}</h3>
            <p class="muted" style="margin:.4rem 0 .7rem">To <b>${esc(r.email)}</b>, from Floriqa (answers go to management@floriqa.xyz).</p>
            <div class="iv-langs">${[["fr", "🇫🇷 French"], ["en", "🇬🇧 English"], ["both", "🇫🇷 + 🇬🇧 Both"]].map(([v, t]) => `<label><input type="radio" name="ivl" value="${v}" ${lang === v ? "checked" : ""}> ${t}</label>`).join("")}</div>
            <div data-prev class="iv-prev"></div>
            <div class="toolbar" style="justify-content:flex-end;margin-top:1rem"><button class="btn" data-no>Cancel</button><button class="btn primary" data-yes>Send</button></div></div>`;
          const paintPrev = () => { const t = inviteText({ ...r, lang }); w.querySelector("[data-prev]").innerHTML = `<b>${esc(t.subject)}</b><div>${esc(`${t.text}\n\n${sig}`)}</div>`; };
          w.querySelectorAll("[name=ivl]").forEach((x) => x.onchange = () => { lang = x.value; paintPrev(); });
          const done = (v) => { w.remove(); resolve(v); };
          w.querySelector("[data-no]").onclick = () => done(null);
          w.querySelector("[data-yes]").onclick = () => done(inviteText({ ...r, lang }));
          w.onclick = (ev) => { if (ev.target === w) done(null); };
          document.body.appendChild(w); paintPrev();
        });
        if (!pick) return;
        const { subject, text } = pick;
        bt.disabled = true;
        const { data: res, error } = await sb.functions.invoke("floriqa-mail", { body: { type: "invite", id: r.id, subject, text } });
        bt.disabled = false;
        if (error || !res?.ok) return toast("Not sent: " + (res?.error || error?.message || "error"), "err");
        toast(`Invitation sent to ${r.email}.`); paint();
      };
      row.querySelector("[data-iv-del]").onclick = async () => {
        if (!confirm(`Delete the link for ${r.name}? The page will no longer show their name.`)) return;
        const { error } = await sb.from("floriqa_invite_links").delete().eq("id", r.id); if (error) return toast("Error: " + error.message, "err"); toast("Link deleted."); paint(); }; });
  };
  card.querySelector("[data-iv-form]").onsubmit = async (e) => {
    e.preventDefault(); const f = e.target, n = f.n.value.trim(); if (!n) return;
    const em = f.e.value.trim().toLowerCase(); if (em && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return toast("This e-mail address doesn't look right.", "err");
    const { data, error } = await sb.from("floriqa_invite_links").insert({ name: n, kind: f.k.value, lang: f.l.value || null, email: em || null }).select().single();
    if (error) return toast("Error: " + error.message, "err");
    f.reset(); Floriqa.copyText(url(data)); toast(`${data.kind === "group" ? "Group" : "Solo"} link for ${n} created and copied.`); paint();
  };
  paint();
}

async function boot() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session || session.user.is_anonymous) { show("auth"); return authFlow($("#auth"), { title: "Floriqa · Admin", onDone: boot }); }
  // double vérification : code de l'application demandé si le compte l'a activée
  if (await Floriqa.mfaNeeded()) { show("auth"); return Floriqa.mfaStep($("#auth"), { title: "Floriqa · Admin", onDone: boot }); }
  user = session.user;
  await sb.rpc("floriqa_claim_invite");
  const { data: m } = await sb.rpc("floriqa_staff_me");
  if (!m || (!m.is_super && !m.is_manager)) return show("denied");
  // obligatoire pour l'équipe Floriqa : sans double vérification, on la met en place avant d'entrer
  { const { data: fl } = await sb.auth.mfa.listFactors(); if (!(fl?.totp || []).some((x) => x.status === "verified")) {
    show("auth"); const box = $("#auth");
    box.innerHTML = `<h2 style="margin-bottom:.6rem">Floriqa · Admin</h2><p style="margin-bottom:1rem">To protect the artists' documents, <b>two-step verification is required</b> for the Floriqa team. It takes one minute: install an authenticator app on your phone (Google Authenticator, Microsoft Authenticator, Authy…) and follow the steps.</p>`;
    await Floriqa.mfaCard(box, { required: true }); box.addEventListener("mfa-on", () => setTimeout(boot, 600), { once: true });
    const out = document.createElement("p"); out.innerHTML = `<a href="#" class="muted">Sign out</a>`; out.style.marginTop = "1rem"; out.querySelector("a").onclick = async (e) => { e.preventDefault(); await sb.auth.signOut(); location.reload(); }; box.appendChild(out);
    return; } }
  me = { ...m, display_name: m.name, user_id: user.id };
  me.nego_all = !!(await sb.rpc("floriqa_negotiates_all")).data; // négocie pour tous les artistes (réglage negotiators_all)
  $("#who").textContent = `${m.name}${m.is_super ? "" : " · Floriqa Agent"}`;
  $("#adminUrl").textContent = SITE + "admin/";
  document.body.classList.toggle("is-super", m.is_super);
  $$("[data-super]").forEach((el) => el.classList.toggle("hidden", !m.is_super));
  show("panel");
  Floriqa.searchSelects(document); // listes de filtres en haut : avec recherche
  await loadManagers();
  await loadArtists();
  await loadBookings();
  loadRequests();
  loadPkRequests();
  if (m.is_super) loadAdmins();
  mountProspectsTab(); loadProspects();
  accountSettings($("#account"), { name: m.name, email: user.email, redirect: location.origin + location.pathname, fixedEmail: m.is_manager });
  Floriqa.mfaCard($("#account"), { required: true });
  mountInviteLink($("#account"));
  mountGuideLink($("#account"));
  mountSupports($("#account"));
  if (m.is_super) mountAgencySign();
  Floriqa.uploads.start(user.id, { pk: { each: pkUploaded } }); // reprend les envois qui n'étaient pas finis
  addEventListener("floriqa-uploaded", async (e) => { await loadArtists(); if (pkSel === e.detail.artist_id && $('[data-pane="presskit"]:not(.hidden)')) openPresskit(pkSel); });
  loadStorage();
  const qs = new URLSearchParams(location.search);
  if (qs.get("b")) showBooking(qs.get("b"));
  if (typeof newArtistsBadge === "function") newArtistsBadge();
  if (qs.get("n") && typeof mountNewArtists === "function") { $('.tab[data-tab="newartists"]').click(); mountNewArtists(qs.get("n")); }
  if (qs.get("c") && typeof openArtistChatFromLink === "function") { $('.tab[data-tab="artists"]')?.click(); openArtistChatFromLink(qs.get("c")); }
  if (qs.get("p")) { $('.tab[data-tab="database"]').click(); pSel = qs.get("p"); }
}

let roomsUI = null;
$$(".tab").forEach((t) => t.addEventListener("click", () => {
  $$(".tab").forEach((x) => x.classList.toggle("active", x === t));
  $$("[data-pane]").forEach((p) => p.classList.toggle("hidden", p.dataset.pane !== t.dataset.tab));
  if (t.dataset.tab === "newartists" && typeof mountNewArtists === "function") mountNewArtists();
  if (t.dataset.tab === "calendar") Floriqa.mountArtistCalendar($("#acBox"), { artists: artists.map((a) => ({ id: a.id, name: a.name })), canEdit: true });
  if (t.dataset.tab === "rooms") {
    roomsUI ||= Floriqa.mountRooms({
      user, myEmail: () => (user.email || "").toLowerCase(),
      myName: () => `${me.display_name} (Floriqa)`, defaultArtists: () => [],
    });
    roomsUI.load();
  }
}));

// =============== BOOKINGS ===============
let bookings = [], bkSel = null;
async function loadBookings() {
  const { data, error } = await sb.from("floriqa_bookings").select("*, floriqa_messages(count)").order("created_at", { ascending: false });
  if (error) return toast("Could not load bookings.", "err");
  bookings = data;
  const live = data.filter((b) => !b.deleted_at), nDel = data.length - live.length;
  { const o = $("#bkFilter option[value=deleted]"); if (o) o.textContent = `🗑 Bin${nDel ? ` (${nDel})` : ""}`; }
  const c = (s) => live.filter((b) => b.status === s).length;
  $("#nNew").textContent = c("new") || "";
  $("#bkStats").innerHTML = [["new", "New"], ["negotiating", "In negotiation"], ["awaiting_payment", "Awaiting payment"], ["awaiting_docs", "Awaiting press kit & legal docs"], ["confirmed", "Confirmed"], ["completed", "Completed"], ["unsuccessful", "Unsuccessful"]]
    .map(([k, l]) => `<button type="button" class="stat bk-stat st-${k} ${$("#bkFilter").value === k ? "on" : ""}" data-f="${k}" title="Show only: ${l}"><b>${c(k)}</b><span>${l}</span></button>`).join("");
  $$("#bkStats .bk-stat").forEach((x) => x.onclick = () => { const f = $("#bkFilter"); f.value = f.value === x.dataset.f ? "all" : x.dataset.f; f.dispatchEvent(new Event("change")); });
  renderBookings();
}
function renderBookings() {
  const f = $("#bkFilter").value, q = $("#bkSearch").value.trim().toLowerCase();
  const list = bookings.filter((b) => (f === "deleted" ? !!b.deleted_at : !b.deleted_at) &&
    (f === "all" || f === "deleted" || (f === "open" ? ["new", "negotiating"].includes(b.status) : b.status === f)) &&
    (!q || [b.artist_name, b.event, b.organization, b.promoter, b.city, b.country].join(" ").toLowerCase().includes(q)));
  $("#bkList").innerHTML = list.length ? list.map((b) => `
    <div class="list-item ${b.id === bkSel ? "sel" : ""}" data-id="${b.id}">
      <div class="bk-li st-${b.status}">
        <div class="bk-li-top"><b>${esc(b.artist_name)}</b><span class="badge ${SCLASS[b.status]}">${STATUS[b.status]}</span></div>
        <div class="bk-li-ev">${esc(b.event)}</div>
        <div class="muted bk-li-sub"><span>${esc([b.city, b.dates].filter(Boolean).join(" · "))}</span><span title="Messages">✉ ${b.floriqa_messages?.[0]?.count || 0}</span></div>
      </div></div>`).join("") : `<p class="muted bk-empty">No requests.</p>`;
  $$("#bkList .list-item").forEach((el) => el.addEventListener("click", () => showBooking(el.dataset.id)));
}
$("#bkFilter").addEventListener("change", () => { $$("#bkStats .bk-stat").forEach((x) => x.classList.toggle("on", x.dataset.f === $("#bkFilter").value)); renderBookings(); });
$("#bkSearch").addEventListener("input", renderBookings);
$("#bkCal").addEventListener("click", () => { bkSel = null; renderBookings(); renderCalendar($("#bkDetail"), bookings); });
$("#bkCom").addEventListener("click", () => { bkSel = null; renderBookings(); renderCommissions($("#bkDetail"), bookings); });
$("#bkRefresh").addEventListener("click", async () => { await loadBookings(); if (bkSel) showBooking(bkSel); });

const KIND = {
  promoter: ["Promoter", "", ""],
  manager: ["Floriqa Agent", "sent to the promoter", "border-left:3px solid #d3ecf7"],
  artist: ["Artist note", "the promoter never sees it", "border-left:3px solid #f9e6b3;background:rgba(249,230,179,.08)"],
  note: ["Internal note", "artists, team and Floriqa Agents only", "border-left:3px solid #c9b6ff;background:rgba(201,182,255,.08)"],
};
const mailState = (m) => m.author_kind === "promoter" ? "received by e-mail" :
  m.email_status === "sent" ? "e-mail sent ✓" : m.email_status === "failed" ? "e-mail failed" : m.email_status === "pending" ? "e-mail pending" : "";

async function showBooking(id) {
  bkSel = id; renderBookings();
  const b = bookings.find((x) => x.id === id);
  if (!b) return;
  const artist = artists.find((a) => a.id === b.artist_id);
  const yn = (v, d) => (v ? `Yes${d ? " — " + esc(d) : ""}` : "No");
  const addDb = ` <button class="btn small" id="prAddDb" style="margin-left:.5rem">➕ Add to the promoters database</button>`;
  const rows = [
    ["Received", fmtDate(b.created_at)], ["Artist", esc(b.artist_name)],
    ["Floriqa Agents", managersOf(b.artist_id).length ? managersOf(b.artist_id).map(esc).join(", ") : `<span style="color:#ffb3ba">none — assign one in the artist's profile</span>`],
    ...(b.promoter_info?.kind === "person"
      ? [["Promoter (individual)", esc(b.promoter_info.full_name || b.promoter) + addDb], ...(b.promoter_info.id_number ? [["ID", esc(`${b.promoter_info.id_type || ""} ${b.promoter_info.id_number}`.trim())]] : [])]
      : [["Organisation", esc(b.organization) + (b.promoter && b.promoter !== b.organization ? "" : addDb)], ...(b.promoter_info?.address ? [["Registered address", esc(b.promoter_info.address)]] : []), ...(b.promoter_info?.tax_id ? [["Tax ID", esc(b.promoter_info.tax_id)]] : []),
         ...(b.promoter && b.promoter !== b.organization ? [["Promoter", esc(b.promoter) + addDb]] : [])]),
    ["Phone", `<a href="tel:${esc(b.phone)}">${esc(b.phone)}</a>`], ["E-mail", `${esc(b.email)} <button class="btn small" id="prFlag" style="margin-left:.5rem">Notes &amp; blacklist</button>`],
    ["Event", esc(b.event)], ["Capacity", esc(b.capacity || "—")], ["Venue", esc(b.venue)], ["Date(s)", esc(b.dates)], ["Line-up", esc(b.lineup)],
    ["City / Country", `${esc(b.city)}, ${esc(b.country)}`],
    ["Social", b.social_link ? `<a target="_blank" rel="noopener" href="${esc(/^https?:/.test(b.social_link) ? b.social_link : "https://" + b.social_link)}">${esc(b.social_link)}</a>` : "—"],
    ...(b.description ? [["Description", `<span style="white-space:pre-wrap">${esc(b.description)}</span>`]] : []), ["Performance(s)", Floriqa.perfsHtml(b)], ["Net fee", `<b>${esc(b.fee)}${/^[0-9.,\s]+$/.test(b.fee || "") ? " €" : ""}</b>`],
    ["Transport", yn(b.transport, b.transport_details)], ["Accommodation", yn(b.accommodation, b.accommodation_details)], ["Hospitality", yn(b.hospitality, b.hospitality_details)],
  ];
  const [{ data: msgs }, { data: ctr }, { data: docRows }] = await Promise.all([
    sb.from("floriqa_messages").select("*").eq("booking_id", id).order("created_at"),
    sb.from("floriqa_contracts").select("*").eq("booking_id", id).maybeSingle(),
    sb.from("floriqa_booking_docs").select("path").eq("booking_id", id),
  ]);
  // contrat envoyé : « Request details » devient « Contract details » (ce qui a été envoyé au promoteur)
  const sentCt = ctr && ["sent", "completed", "signed"].includes(ctr.status) ? ctr : null;
  const details = sentCt ? contractDetailsHtml(sentCt, b, rows) : `<details open><summary class="muted" style="cursor:pointer;margin-bottom:.6rem">Request details</summary><dl class="kv">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl></details>`;
  const nego = canNegotiate(b.artist_id);

  $("#bkDetail").innerHTML = `
    <div class="toolbar"><h3 class="grow">${esc(b.artist_name)} · ${esc(b.event)}</h3><span class="badge ${SCLASS[b.status]}">${STATUS[b.status]}</span></div>
    ${b.status === "cancelled" && b.cancel_reason ? `<p class="muted" style="margin:-.3rem 0 .8rem">Cancelled — ${esc(b.cancel_reason)}</p>` : ""}
    ${b.deleted_at ? `<div class="vf-warn" style="display:flex;gap:.6rem;align-items:center;flex-wrap:wrap;margin-bottom:.8rem">🗑 <b>In the bin</b> — moved on ${fmtDate(b.deleted_at)}${b.deleted_by ? ` by ${esc(b.deleted_by)}` : ""}. It is hidden everywhere (lists, artist's calendar and panel, promoter links).
      <span class="grow"></span><button class="btn small primary" type="button" id="bkRestore">↩ Reactivate</button>${me.is_super ? `<button class="btn small danger" type="button" id="bkPurge">Delete permanently</button>` : ""}</div>` : ""}
    <div id="alBox"></div>
    ${details}
    <hr class="sep">
    <div id="msgForm">${Floriqa.convo(msgs, {
      label: (m) => `${KIND[m.author_kind][0]}${KIND[m.author_kind][1] && m.author_kind !== "note" ? ` <i>(${KIND[m.author_kind][1]})</i>` : ""}`,
      style: (m) => KIND[m.author_kind][2],
      meta: (m) => `${fmtDate(m.created_at)} · ${mailState(m)}`,
      attSave: true, savedPaths: new Set((docRows || []).map((d) => d.path)),
      extra: (m) => m.email_status === "failed" ? `<div class="muted" style="color:#ffb3ba">${esc(m.email_error || "")}</div>` : "",
      leftForm: `<div class="cv-form cv-reply-promoter">
        ${nego ? `<textarea name="body" placeholder="Message to ${esc(b.promoter || "the promoter")} — sent by e-mail…" data-greet="${esc(replyGreet(b))}" data-sign="">${esc(replyTemplate(b))}</textarea><div class="muted mail-sign" title="Added automatically to every e-mail — it cannot be removed">${esc(mailSign()).replace(/\n/g, "<br>")}</div>
          <div class="rp-cards" id="rpCards" hidden></div>
          <div class="toolbar"><button class="btn primary" type="button" data-send="promoter">Send to the promoter</button>
            ${sentCt ? "" : `<button class="btn" type="button" id="askAll" title="Adds every question of the Deal terms not asked yet (follow-up questions wait for the first answer)">Add all open questions</button>
            <button class="btn" type="button" id="askLegal" title="Adds the questions about the promoter's legal details still missing for the contract (address, tax ID, real name, ID number) — usually when you are about to sign">Ask legal details</button>
            <button class="btn" type="button" id="renegAll" title="Adds one sentence renegotiating transport, accommodation and hospitality marked 'No'">Renegotiate all</button>`}</div>`
        : `<p class="muted msg-off">${b.artist_id ? `Only this artist's Floriqa Agents answer the promoter${me.is_super ? ` (add <b>${MGMT}</b> to the artist to negotiate yourself)` : ""}.` : "Link an artist below to answer the promoter."}</p>`}</div><div id="slotP" class="cv-slot"></div>`,
      rightExtra: `<div id="slotA" class="cv-slot"></div>`
    })}</div>
    <hr class="sep">
    ${b.artist_id && nego ? `<div id="dlBox"></div><hr class="sep">` : ""}
    <div id="ctBox"></div>
    <div id="rmMain"></div>
    <div id="docBox"></div><hr class="sep">
    <div class="bk-foot">
      <label class="field"><span>Status</span>
        <select id="bkStatus">${Object.entries(STATUS).map(([k, l]) => `<option value="${k}" ${k === b.status ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      ${b.artist_id ? `<div class="field"><span>Artist</span><b style="padding:.55rem 0">${esc(artist?.name || b.artist_name)}</b></div>`
        : `<label class="field"><span>Link this request to an artist (not linked yet)</span>
        <select id="bkArtist"><option value="">—</option>${artists.filter((a) => myArtist(a.id)).map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join("")}</select></label>`}
    ${me.is_super && !b.deleted_at ? `<div class="field"><span>&nbsp;</span><button class="btn danger" id="bkDel">🗑 Move to the bin</button></div>` : ""}
    </div>
`;

  $("#slotA")?.appendChild($("#ctBox")); // « After signature » sous les notes internes (côté artiste)
  mountContract($("#ctBox"), b, artist);
  Floriqa.mountDocs($("#docBox"), b.id, { edit: true });
  mountAlerts($("#alBox"), b);
  if ($("#dlBox")) mountDeal($("#dlBox"), b, async () => { await loadBookings(); showBooking(b.id); });
  Floriqa.convoWire($("#msgForm"), msgs);
  // pièce jointe reçue -> dossier du booking (titre + dossier)
  $$("#msgForm .cv-att-save[data-mid]").forEach((bt) => bt.onclick = async (e) => {
    e.preventDefault(); e.stopPropagation();
    const m = (msgs || []).find((x) => x.id === bt.dataset.mid), att = m?.attachments?.[+bt.dataset.i]; if (!att) return;
    if (await Floriqa.saveAttachment(b.id, att, m.id)) { bt.outerHTML = `<span class="cv-att-save saved">✓ In files</span>`; Floriqa.mountDocs($("#docBox"), b.id, { edit: true }); }
  });
  if ($("#renegAll")) $("#renegAll").onclick = () => {
    if (typeof window.dealRenegAll !== "function") return toast("Open the Deal terms first.", "err");
    const t = window.dealRenegAll(); if (!t) return toast("Nothing to renegotiate: transport, accommodation and meals are not set to 'No'.");
    if ($("#msgForm textarea[name=body]")?.value.includes(t)) return toast("Already in your reply.");
    replyInsert(t, { replace: window.dealRenegRe }); toast("Renegotiation added to your reply.");
  };
  if ($("#askLegal")) $("#askLegal").onclick = () => {
    if (typeof window.dealPromoterQuestions !== "function") return toast("Open the Deal terms first.", "err");
    const sent = (msgs || []).filter((m) => m.author_kind === "manager").map((m) => m.body || "").join("\n");
    const ta = $("#msgForm textarea[name=body]"); if (!ta) return;
    const todo = window.dealPromoterQuestions().filter((x) => !x.all.some((t) => sent.includes(t)) && !ta.value.includes(x.q));
    if (!todo.length) return toast("No legal detail left to ask: everything is filled in (or already asked).");
    todo.forEach((x) => replyInsert("- " + x.q));
    toast(`${todo.length} legal question(s) added to your reply.`);
  };
  if ($("#askAll")) $("#askAll").onclick = () => {
    if (typeof window.dealOpenQuestions !== "function") return toast("Open the Deal terms first.", "err");
    const sent = (msgs || []).filter((m) => m.author_kind === "manager").map((m) => m.body || "").join("\n");
    const ta = $("#msgForm textarea[name=body]"); if (!ta) return;
    const todo = window.dealOpenQuestions().filter((x) => !x.all.some((t) => sent.includes(t)) && !ta.value.includes(x.q));
    if (!todo.length) return toast("No open question left to ask.");
    todo.forEach((x) => replyInsert("- " + x.q));
    toast(`${todo.length} question(s) added to your reply.`);
  };
  { const ta = $("#msgForm textarea[name=body]"); // curseur entre « Hello … » et la signature
    if (ta && $("#rpCards")) replyCards(ta, $("#rpCards"));
    if (ta) ta.addEventListener("focus", () => { if (ta.value === replyTemplate(b)) { const at = replyGreet(b).length + 2; setTimeout(() => ta.setSelectionRange(at, at), 0); } }); }
  $("#noteSend").dataset.send = "note";
  $$("#msgForm [data-send]").forEach((btn) => btn.onclick = async () => {
    const toPromoter = btn.dataset.send === "promoter";
    const ta = $(`#msgForm textarea[name=${toPromoter ? "body" : "note"}]`);
    const body = ta.value.trim();
    if (!body || (toPromoter && body === replyTemplate(b).trim())) { ta.focus(); return toast(toPromoter ? "Write a message first." : "Write a note first.", "err"); }
    const ok = await Floriqa.confirmBox(toPromoter ? {
      title: "⚠️ Message to the promoter",
      text: `Warning: this message will be sent by e-mail to the promoter <b>${esc(b.promoter)}</b> (${esc(b.email)}). The artist and their team will also see it in their panel.`,
      ok: "Send to the promoter",
    } : {
      title: "🔒 Private internal note",
      text: "You are sending a private message only to the artist, their team and the Floriqa Agents. <b>The promoter will never see it.</b>",
      ok: "Add internal note",
    }, body);
    if (!ok) return;
    $$("#msgForm [data-send]").forEach((x) => x.disabled = true);
    btn.textContent = "Sending…";
    const { data: m, error } = await sb.from("floriqa_messages").insert({
      booking_id: id, author_kind: toPromoter ? "manager" : "note", visibility: toPromoter ? "external" : "internal",
      about: toPromoter ? null : ($("#msgForm").dataset.about || null),
      author: user.id, author_name: me.display_name, body,
    }).select().single();
    if (error) { toast("Error: " + error.message, "err"); return showBooking(id); }
    const r = await mail({ type: "message", id: m.id });
    if (toPromoter) {
      if (b.status === "new") await sb.from("floriqa_bookings").update({ status: "negotiating" }).eq("id", id);
      // liens press kit / documents légaux envoyés : notés ; les deux envoyés -> booking confirmé
      if (r?.ok && body.includes("presskit.html?k=")) {
        const { data: ls } = await sb.from("floriqa_presskit_links").select("token, kind").eq("booking_id", id);
        const sent = { ...(b.docs_sent || {}) }; (ls || []).forEach((l) => { if (body.includes(l.token)) sent[l.kind] = new Date().toISOString(); });
        const done = sent.presskit && sent.legal && b.status === "awaiting_docs";
        await sb.from("floriqa_bookings").update({ docs_sent: sent, ...(done ? { status: "confirmed" } : {}) }).eq("id", id);
        if (done) toast("Both links sent — the booking is now Confirmed.");
      }
      toast(r?.ok ? "Reply sent to the promoter." : "Reply saved, but the e-mail failed.", r?.ok ? "ok" : "err");
      await loadBookings();
    } else toast("Internal note added.");
    showBooking(id);
  });
  // statut / artiste : enregistrés dès qu'on les change
  const autosave = async () => {
    const { error } = await sb.from("floriqa_bookings").update({ status: $("#bkStatus").value, ...($("#bkArtist") ? { artist_id: $("#bkArtist").value || null } : {}) }).eq("id", id);
    if (error) return toast("Could not save.", "err");
    toast("Saved."); await loadBookings(); showBooking(id);
  };
  $("#bkStatus").onchange = autosave;
  if ($("#bkArtist")) $("#bkArtist").onchange = autosave;
  // corbeille : rien n'est effacé, le booking est mis de côté et peut être réactivé
  if (me.is_super && $("#bkDel")) $("#bkDel").onclick = async () => {
    const b0 = bookings.find((x) => x.id === id) || {};
    const { data: ct } = await sb.from("floriqa_contracts").select("number, status").eq("booking_id", id).maybeSingle();
    const ok = await Floriqa.confirmBox({ title: "🗑 Move this booking to the bin?", ok: "Move to the bin", text: `<b>${esc(b0.event || "")}</b> — ${esc(b0.artist_name || "")}${b0.dates ? ` · ${esc(b0.dates)}` : ""}<br><br>Everything linked to it is put aside at once:
      <ul style="margin:.4rem 0 0 1.1rem;line-height:1.6">
        <li>the booking leaves the lists and the <b>artist's calendar</b> (the dates become free again), with its trajets;</li>
        ${ct ? `<li>contract n° <b>${esc(ct.number)}</b>${ct.status === "signed" ? " (<b>active</b>)" : ""}: the promoter's contract page stops working;</li>` : ""}
        <li>the press-kit and legal-documents links stop working;</li>
        <li>the artist no longer sees it in their panel (roadmap, commission request).</li></ul>
      <p style="margin:.6rem 0 0">Nothing is erased: conversation, files and contract are kept. You can <b>reactivate it</b> from the “🗑 Bin” filter. No e-mail is sent to the promoter or the artist.</p>` });
    if (!ok) return;
    const { error } = await sb.from("floriqa_bookings").update({ deleted_at: new Date().toISOString(), deleted_by: me.display_name || user.email }).eq("id", id);
    if (error) return toast("Could not move to the bin: " + error.message, "err");
    toast("Moved to the bin — you can reactivate it from the “🗑 Bin” filter."); bkSel = null; $("#bkDetail").innerHTML = `<p class="muted">Moved to the bin.</p>`; loadBookings();
  };
  if ($("#bkRestore")) $("#bkRestore").onclick = async () => {
    const { error } = await sb.from("floriqa_bookings").update({ deleted_at: null, deleted_by: null }).eq("id", id);
    if (error) return toast("Error: " + error.message, "err");
    toast("Booking reactivated."); await loadBookings(); showBooking(id);
  };
  if (me.is_super && $("#bkPurge")) $("#bkPurge").onclick = async () => {
    const ok = await Floriqa.confirmBox({ title: "⚠️ Delete permanently?", ok: "Delete permanently", text: "This booking, its <b>whole conversation, files, contract and trajets</b> will be erased for good. <b>This cannot be undone.</b>" });
    if (!ok) return;
    const { error } = await sb.from("floriqa_bookings").delete().eq("id", id);
    if (error) return toast("Could not delete: " + error.message, "err");
    bkSel = null; $("#bkDetail").innerHTML = `<p class="muted">Deleted permanently.</p>`; loadBookings();
  };
}

// Réglages : signature et tampon de l'agence, ajoutés en bas de chaque contrat envoyé (côté Agence)
async function mountAgencySign() {
  let box = $("#agSignBox");
  if (!box) { box = document.createElement("div"); box.id = "agSignBox"; box.className = "card"; $("#account").appendChild(box); }
  const imgs = await agencyImages(true);
  const slot = (k, label, hint) => `<div class="ag-slot"><b>${label}</b><p class="muted" style="margin:.2rem 0 .5rem">${hint}</p>
      <div class="ag-prev">${imgs[k] ? `<img src="${imgs[k]}" alt="">` : `<span class="muted">Not added yet</span>`}</div>
      <div class="toolbar" style="margin-top:.5rem"><label class="btn small">${imgs[k] ? "Replace" : "Upload"}<input type="file" accept="image/png,image/jpeg" data-k="${k}" hidden></label>
      ${imgs[k] ? `<button class="btn small danger" type="button" data-del="${k}">Remove</button>` : ""}</div></div>`;
  box.innerHTML = `<h3 style="margin-bottom:.3rem">Contract signature &amp; stamp</h3>
    <p class="muted" style="margin-bottom:.9rem">Added at the bottom of every contract you send, on the agency's side. Use a PNG with a transparent background if possible. Both are needed to send a contract.</p>
    <div class="row2">${slot("signature", "Signature", "Your handwritten signature, scanned or photographed.")}${slot("stamp", "Stamp", "Société MineBeat's company stamp.")}</div>
    <div class="ag-result"><b>Result on the contract</b>
      <p class="muted" style="margin:.2rem 0 .6rem">Both photos combined: paper removed, signature in pen blue placed over the stamp, as it appears at the bottom of every contract.</p>
      ${imgs.seal ? `<div class="ag-paper"><div class="ag-paper-txt"><b>Pour l'Agence / For the Agency</b><div>Société MineBeat (Floriqa)</div><div>Hamed Khalil Maaref</div></div><img src="${imgs.seal}" alt=""></div>`
        : `<div class="ag-paper ag-empty muted">Add the signature and the stamp to see the result.</div>`}
    </div>`;
  $$("input[type=file]", box).forEach((inp) => inp.onchange = async () => {
    let f = inp.files[0]; if (!f) return;
    // image réduite automatiquement (800 px de large max, PNG : la transparence est gardée)
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(f); });
      const k = Math.min(1, 800 / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const png = await new Promise((res) => c.toBlob(res, "image/png"));
      if (png) f = png;
    } catch (e) { return toast("This image can't be read. Use a PNG or JPG.", "err"); }
    if (f.size > 2 * 1024 * 1024) return toast("Image too large (2 MB max).", "err");
    const { error } = await sb.storage.from("floriqa-contracts").upload(`agency/${inp.dataset.k}`, f, { upsert: true, contentType: f.type || "image/png" });
    if (error) return toast("Upload failed: " + error.message, "err");
    toast("Saved."); mountAgencySign();
  });
  $$("[data-del]", box).forEach((x) => x.onclick = async () => {
    if (!confirm("Remove this image? Contracts can't be sent without it.")) return;
    const { error } = await sb.storage.from("floriqa-contracts").remove([`agency/${x.dataset.del}`]);
    if (error) return toast("Error: " + error.message, "err");
    mountAgencySign();
  });
}

// « Contract details » : contact du promoteur + tous les tableaux du contrat envoyé (sans le texte des articles)
function contractDetailsHtml(c, b, rows) {
  const keep = rows.filter(([k]) => ["Received", "Artist", "Floriqa Agents", "Phone", "E-mail"].includes(k));
  let parts = [], addBtn = 0; // ➕ « ajouter à la base des promoteurs » à côté du nom du promoteur
  try {
    const B = FloriqaContract.build({ ...c, booking: { organization: b.organization, promoter: b.promoter, phone: b.phone, email: b.email }, artist: b.artist_name });
    let head = "", shown = "";
    const seen = new Set(["artist", "artiste"]), seenVal = new Set();
    for (const x of B) {
      if (x.sign) break;
      if (x.h) head = x.h;
      // sans doublons (une info n'apparaît qu'une fois) ni coordonnées bancaires (toujours les mêmes)
      const kv = (x.kv || []).filter(([k, v]) => { const key = String(k).trim().toLowerCase(), val = String(v ?? "").trim();
        if (/^(titulaire|banque|rib|iban|bic|bic \/ swift|account holder|bank|swift|événement|event)$/i.test(key) || /^(titulaire|banque|rib|iban|bic)/i.test(key) || seen.has(key)) return false;
        // même information déjà affichée ailleurs (ex. total = cachet, date de la performance = date de l'événement)
        if (val.length >= 3 && [...seenVal].some((x) => x === val || (val.length >= 6 && x.includes(val)))) return false;
        seen.add(key); if (val) seenVal.add(val); return true; });
      if (kv.length) parts.push(`${head !== shown ? `<h4 class="cd-h">${esc(shown = head)}</h4>` : ""}<dl class="kv">${kv.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(String(v ?? "-")).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")}${/^(promoter|promoteur)$/i.test(String(k).trim()) && !parts.join("").includes("prAddDb") && !addBtn++ ? ` <button class="btn small" id="prAddDb" style="margin-left:.5rem">➕ Add to the promoters database</button>` : ""}</dd>`).join("")}</dl>`);
    }
  } catch (e) { parts = [`<p class="muted">Could not read the contract.</p>`]; }
  const v = c.data?.version || 1;
  return `<details open><summary class="muted" style="cursor:pointer;margin-bottom:.6rem">Contract details — n° ${esc(c.number)}${v > 1 ? ` (version ${v})` : ""}, sent ${c.data?.sent_at ? fmtDate(c.data.sent_at) : ""}</summary>
    <dl class="kv">${keep.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>${parts.join("")}</details>`;
}

// =============== ARTISTS ===============
const PERF_TYPES = ["DJ Set", "Live Act", "Hybrid (DJ + Live)"];
let artists = [], arSel = null;
// sous le nom : les labels affichés sur son profil, comme sur le site ; sans label, sa tagline
const cardLabels = (a) => { const l = (a.floriqa_artist_labels || []).filter((x) => x.shown !== false).sort((x, y) => (x.sort || 0) - (y.sort || 0)); return l.length ? l.map((x) => x.name).join(" - ") : a.tagline || ""; };
async function loadArtists() {
  const { data, error } = await sb.from("floriqa_artists")
    .select("*, floriqa_tracks(*), floriqa_videos(*), floriqa_artist_photos(*), floriqa_presskits(*), floriqa_presskit_files(*), floriqa_presskit_folders(*), floriqa_contacts(*), floriqa_artist_labels(name,sort,shown)").order("sort").order("name");
  if (error) return toast("Could not load artists.", "err");
  artists = data.filter((a) => myArtist(a.id)).map((a) => ({ ...a, floriqa_presskits: Array.isArray(a.floriqa_presskits) ? a.floriqa_presskits[0] : a.floriqa_presskits }));
  $("#nArt").textContent = artists.length || "";
  if (me.is_super) { clearTimeout(loadArtists.light); loadArtists.light = setTimeout(async () => { const free = async () => { while (Floriqa.uploads?.busy()) await new Promise((r) => setTimeout(r, 5000)); }; await free(); await Floriqa.filmAll?.(sb); await Floriqa.lightAll(sb); await free(); Floriqa.soundAll?.(sb); }, 4000); } // images légères des pages publiques
  if (me.is_super && !loadArtists.films) { loadArtists.films = true; addEventListener("floriqa-uploads-done", async () => { await Floriqa.filmAll?.(sb); Floriqa.lightAll(sb); }); } // vidéos qui viennent d'arriver
  if ($("#pkList")) renderPresskitList();
  $("#arList").innerHTML = artists.map((a) => `
    <div class="list-item ${a.id === arSel ? "sel" : ""}" data-id="${a.id}">
      <div style="display:flex;gap:.7rem;align-items:center">
        ${(a.photo_url || a.card_url) ? `<img class="thumb" src="${esc(media(a.photo_url || a.card_url))}" alt="">` : `<div class="thumb"></div>`}
        <div><b>${esc(a.name)}</b> <span class="ac-mail hidden" data-mail="${a.id}" title="The artist replied: open “Contact the artist”"></span><div class="muted"><span data-lbs="${a.id}">${esc(cardLabels(a))}</span>${a.floriqa_contacts?.length ? "" : " · no contact"}${managersOf(a.id).length ? "" : " · no Floriqa Agent"}</div></div>
      </div>
      ${a.published ? "" : `<span class="badge">Hidden</span>`}
    </div>`).join("");
  $$("#arList .list-item").forEach((el) => el.addEventListener("click", () => showArtist(el.dataset.id)));
  if (typeof artistMailBadges === "function") artistMailBadges();
  $("#arSearch").dispatchEvent(new Event("input"));
  if (arSel) showArtist(arSel);
  if (me.is_super) renderManagers();
}
const slugify = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const safeName = (n) => n.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_").slice(-80);
const tooBig = (file) => { if (file.size > MAX) { toast(`"${file.name}" is larger than 50 MB.`, "err"); return true; } return false; };
async function uploadPublic(file, slug, onProgress) {
  if (tooBig(file)) return null;
  const path = `artists/${slug}/${Date.now()}-${safeName(file.name)}`;
  if (onProgress) { const r = await Floriqa.putPublic(sb, PUB, path, file, onProgress); if (r.error) throw new Error(r.error); return r.url; }
  const { error } = await sb.storage.from(PUB).upload(path, file, { contentType: file.type || undefined });
  if (error) { toast("Upload failed: " + error.message, "err"); return null; }
  return sb.storage.from(PUB).getPublicUrl(path).data.publicUrl;
}
// fichiers d'une page qui ne servent plus (ancienne photo remplacée, demande refusée…) : supprimés du stockage
// seulement les copies de la page (stockage public, envois « requests » ou « page » chez OVH), jamais les fichiers du press kit
const pageMediaOf = (p) => [p?.photo_url, p?.card_url, ...(p?.gallery || []), ...(p?.tracks || []).map((t) => t.audio_url), ...(p?.sets || []).map((t) => t.audio_url), ...(p?.videos || []).flatMap((v) => [v.video_url, v.cover?.split("#")[0]])].filter(Boolean);
async function cleanupPageFiles(oldUrls) {
  const cand = [...new Set(oldUrls)].filter((u) => u.includes(`/storage/v1/object/public/${PUB}/`) || /\/(requests|page)\/page-/.test(Floriqa.pkPathOf(u) || ""));
  if (!cand.length) return;
  const [{ data: ar }, { data: ph }, { data: tr }, { data: vi }, { data: lb }, { data: rq }] = await Promise.all([
    sb.from("floriqa_artists").select("photo_url, card_url"), sb.from("floriqa_artist_photos").select("url"), sb.from("floriqa_tracks").select("audio_url"),
    sb.from("floriqa_videos").select("video_url, cover_url"), sb.from("floriqa_artist_labels").select("logo_url"), sb.from("floriqa_profile_requests").select("proposed").in("status", ["pending_admin", "awaiting_artists"])]);
  if (!ar || !ph || !tr || !vi) return; // en cas de doute, on ne supprime rien
  const used = new Set([...(ar || []).flatMap((x) => [x.photo_url, x.card_url]), ...(ph || []).map((x) => x.url), ...(tr || []).map((x) => x.audio_url), ...(vi || []).flatMap((x) => [x.video_url, x.cover_url?.split("#")[0]]), ...(lb || []).map((x) => x.logo_url)]);
  const pend = JSON.stringify((rq || []).map((x) => x.proposed));
  for (const u of cand) {
    if (used.has(u) || pend.includes(u)) continue;
    const p = Floriqa.pkPathOf(u);
    if (p) await PKS.remove([p]).catch(() => {}); else await removePublic(u);
  }
}
async function removePublic(url) {
  const marker = `/storage/v1/object/public/${PUB}/`;
  if (url && url.includes(marker)) await sb.storage.from(PUB).remove([decodeURIComponent(url.split(marker)[1])]);
}
$("#arSearch").addEventListener("input", (e) => { const q = e.target.value.trim().toLowerCase(); $$("#arList .list-item").forEach((el) => { el.style.display = !q || el.textContent.toLowerCase().includes(q) ? "" : "none"; }); });
$("#arNew").addEventListener("click", () => { arSel = null; $$("#arList .list-item").forEach((x) => x.classList.remove("sel")); artistForm(null); });

// ordre des artistes : les mêmes cartes sur toutes les fiches ; il vaut aussi pour la page publique
function mountOrder(box, a) {
  if (!box) return;
  const draw = () => { box.innerHTML = artists.map((x, i) => { const u = x.photo_url || x.card_url; return `<div class="ar-card ${x.id === a.id ? "me" : ""} ${x.published ? "" : "off"}" data-card="${i}">${Floriqa.GRIP}
    <div class="ar-card-i">${u ? `<img src="${esc(media(u))}" alt="" draggable="false">` : `<span>${esc((x.name || "?")[0])}</span>`}</div><b title="${esc(x.name)}">${esc(x.name)}</b>${x.published ? "" : `<small>Hidden</small>`}</div>`; }).join(""); };
  draw();
  Floriqa.sortCards(box, async (order) => {
    const was = artists.map((x) => [x, x.sort]); artists = order.map((i) => artists[i]);
    const ch = artists.map((x, k) => [x, k + 1]).filter(([x, s]) => x.sort !== s); ch.forEach(([x, s]) => { x.sort = s; });
    const res = await Promise.all(ch.map(([x, s]) => sb.from("floriqa_artists").update({ sort: s }).eq("id", x.id).select("id"))), bad = res.some((r) => r.error || !r.data?.length);
    if (bad) { was.forEach(([x, s]) => { x.sort = s; }); artists = was.map(([x]) => x); await Promise.all(was.map(([x, s]) => sb.from("floriqa_artists").update({ sort: s }).eq("id", x.id))); }
    draw(); const L = $("#arList"); artists.forEach((x) => { const li = L.querySelector(`.list-item[data-id="${x.id}"]`); if (li) L.appendChild(li); });
    if ($("#pkList")) renderPresskitList();
    toast(bad ? "The order could not be saved." : "Order saved.", bad ? "err" : "ok");
  });
}

function artistForm(a) {
  const isNew = !a;
  a = a || { name: "", slug: "", tagline: "", bio: "", published: true, sort: (artists.at(-1)?.sort || 0) + 1 };
  const by = (x, y) => x.sort - y.sort;
  const tracks = (a.floriqa_tracks || []).sort(by), vids = (a.floriqa_videos || []).sort(by), photos = (a.floriqa_artist_photos || []).sort(by);
  const contacts = (a.floriqa_contacts || []).sort((x, y) => x.kind.localeCompare(y.kind) || x.email.localeCompare(y.email));
  const pk = a.floriqa_presskits;
  const pkFiles = (a.floriqa_presskit_files || []).sort((x, y) => x.sort - y.sort || x.name.localeCompare(y.name));
  const pkFolders = (a.floriqa_presskit_folders || []).sort((x, y) => x.sort - y.sort || x.name.localeCompare(y.name));
  const pkPhotos = pkFiles.filter(isImg);
  const pkLink = pk ? `${SITE}presskit.html?k=${pk.token}` : "";
  const f = (k, label, type = "text", ph = "") => `<label class="field"><span>${label}</span><input type="${type}" name="${k}" value="${esc(a[k] || "")}" placeholder="${ph}"></label>`;
  const contactRow = (c) => `<div class="file-row" data-cid="${c.id}"><div><b>${esc(c.name || c.email)}</b> <span class="muted">${esc(c.email)}</span></div>
    <div class="actions"><button class="btn small danger" data-cdel>Remove</button></div></div>`;

  $("#arDetail").innerHTML = `
    <div class="toolbar"><h3 class="grow">${isNew ? "New artist" : esc(a.name)}</h3>
      <label class="ar-vis" title="Shows or hides this artist on floriqa.xyz"><span>Visible on the site</span><span class="switch"><input type="checkbox" id="arVis" ${a.published ? "checked" : ""}><span class="slider"></span></span></label>
      ${isNew ? "" : `<a class="btn small" target="_blank" href="../artist.html?a=${esc(a.slug)}">View public page ↗</a>
        <a class="btn small" target="_blank" rel="noopener" href="${esc(Floriqa.bookingUrl(a.name, a.slug))}">Booking form ↗</a>
        <button class="btn small" type="button" id="arBookCopy">Copy booking link</button>
        <button class="btn small primary" type="button" id="arChat" title="Write to the artist by e-mail and see your past discussions">💬 Contact the artist<span data-n></span></button>`}</div>
    ${isNew ? "" : `<div class="ar-photo">
      <div class="ar-photo-img">${a.photo_url || a.card_url ? `<img src="${esc(media(a.photo_url || a.card_url))}" alt="">` : `<span>${esc((a.name || "?")[0])}</span>`}</div>
      <div class="ar-photo-txt"><b>Main photo (artists page and everywhere else)</b><div class="ar-photo-btns"><label class="btn small">${a.photo_url || a.card_url ? "Replace the photo" : "Upload a photo"}<input type="file" accept="image/*" data-up="card_url" hidden></label><button class="btn small" type="button" data-pkpick="card_url">From press kit…</button>${a.photo_url || a.card_url ? `<button class="btn small" type="button" data-recrop>✂ Crop</button>` : ""}</div></div></div>
    ${me.is_super && artists.length > 1 ? `<div class="ar-order"><b>Order on the artists page</b><p class="muted">Drag the cards. The order is saved at once, for the public page and everywhere else.</p><div class="ar-cards" data-order></div></div>` : ""}`}
    <form id="arForm">
      <div class="row2">
        <label class="field"><span>Name (solo, duo, trio, band…)</span><input type="text" name="name" required value="${esc(a.name)}"></label>
        <label class="field"><span>Page address (e.g. kolok)</span><input type="text" name="slug" required pattern="[a-z0-9-]+" value="${esc(a.slug)}"></label>
      </div>
      <div class="row2">
        <label class="field"><span>Country of residence</span><select name="residence_code">${COUNTRIES.map((x) => `<option value="${x.c}" ${(a.residence_code || "TN") === x.c ? "selected" : ""}>${esc(x.en)}</option>`).join("")}</select>
          </label>
        <label class="field"><span>City of residence</span><input type="text" name="residence_city" value="${esc(a.residence_city || "")}" placeholder="e.g. Tunis">
          </label>
        <input type="hidden" name="published" value="${a.published ? "1" : "0"}">
      </div>
      <label class="field"><span>Supported by (well-known artists)</span><input type="text" name="supported_by" value="${esc(a.supported_by || "")}" placeholder="e.g. Solomun, Âme, Tale Of Us"></label>
      <label class="field"><span>Collaborated with (co-releases and remixes)</span><input type="text" name="collab_with" value="${esc(a.collab_with || "")}" placeholder="Names separated by commas"></label>
      <div class="field"><span>Types of performance the artist offers</span>
        <div class="pt-chk">${PERF_TYPES.map((t) => `<label class="pt-opt"><input type="checkbox" name="perf_types" value="${esc(t)}" ${(a.perf_types?.length ? a.perf_types : ["DJ Set"]).includes(t) ? "checked" : ""}> ${esc(t)}</label>`).join("")}</div>
</div>
      <div class="toolbar"><button class="btn primary" type="submit">${isNew ? "Create artist" : "Save"}</button>
        <span class="grow"></span>${isNew || !me.is_super ? "" : `<button class="btn danger" type="button" id="arDel">Delete artist</button>`}</div>
    </form>
    ${isNew ? "" : `
    <hr class="sep">
    <h3>Labels</h3>
    <p class="muted" style="margin:.3rem 0 .8rem">The labels the artist is signed with, one by one, with their logo (PNG).</p>
    <div id="lbBox"></div>
    <hr class="sep">
    <h3>Floriqa Agents</h3>
    <p class="muted" style="margin:.3rem 0 .8rem">They see this artist's bookings, answer the promoter, edit this page, approve page requests and get the e-mail alerts.</p>
    ${me.is_super ? `<div id="mgPick" style="display:flex;flex-wrap:wrap;gap:.4rem 1.2rem">${managers.map((m) => m.is_super
      ? `<label style="display:flex;gap:.4rem;align-items:center" title="Always in charge of every artist — by default"><input type="checkbox" checked disabled data-always>
        <span><b>${esc(m.display_name || m.email)}</b> <span class="muted">${esc(m.email)}</span> <span class="badge accepted">always · default</span></span></label>`
      : `<label style="display:flex;gap:.4rem;align-items:center"><input type="checkbox" value="${esc(m.email)}" ${managersOf(a.id).includes(m.email) ? "checked" : ""}>
        <span>${esc(m.display_name || m.email)} <span class="muted">${esc(m.email)}</span></span></label>`).join("") || `<span class="muted">No Floriqa Agent address yet — create one in the Admins tab.</span>`}</div>
      ${managers.length ? `<button class="btn small" id="mgSave" style="margin-top:.6rem">Save Floriqa Agents</button>` : ""}`
    : `<p>${["Floriqa Agency (always)", ...managersOf(a.id).filter((x) => !managers.some((m) => m.is_super && m.email === x))].map(esc).join(", ")}</p>`}
    <hr class="sep">
    <div id="blBox"></div>
    <hr class="sep">
    <h3>Contacts — Artists panel access</h3>
    <h4 style="margin-bottom:.4rem">Artists / members</h4>
    <div>${contacts.filter((c) => c.kind === "member").map(contactRow).join("") || `<p class="muted">No artist e-mail yet.</p>`}</div>
    <form class="toolbar ct-form" data-kind="member" style="margin-top:.5rem">
      <input type="email" name="email" required placeholder="e-mail" style="max-width:240px">
      <input type="text" name="name" placeholder="Name" style="max-width:170px">
      <button class="btn" type="submit">＋ Add an artist / member</button>
    </form>
    <h4 style="margin:1rem 0 .4rem">Team</h4>
    <div>${contacts.filter((c) => c.kind === "team").map(contactRow).join("") || `<p class="muted">No team member.</p>`}</div>
    <form class="toolbar ct-form" data-kind="team" style="margin-top:.5rem">
      <input type="email" name="email" required placeholder="e-mail" style="max-width:240px">
      <input type="text" name="name" placeholder="Name" style="max-width:170px">
      <button class="btn" type="submit">＋ Add a team member</button>
    </form>
    <p class="muted">Team page changes need approval from: <b>${a.edit_approval === "none" ? "nobody" : a.edit_approval === "selected" ? esc((a.edit_approvers || []).join(", ")) : a.edit_approval === "all" ? "all artists" : "one artist"}</b> (set by the artists in their settings).</p>


    `}`;

  if (!isNew) mountOrder($("#arDetail [data-order]"), a);
  if (!isNew) mountBilling($("#blBox"), a);
  if (!isNew) mountLabels($("#lbBox"), a);
  const form = $("#arForm");
  form.name.addEventListener("input", () => { if (isNew) form.slug.value = slugify(form.name.value); });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const g = (k) => (fd.get(k) || "").toString().trim() || null;
    const row = { name: g("name"), slug: slugify(g("slug") || ""), ...(isNew ? { sort: a.sort } : {}), published: fd.get("published") === "1", residence_code: fd.get("residence_code") || "TN", residence_city: g("residence_city") || null, supported_by: g("supported_by"), collab_with: g("collab_with"), perf_types: PERF_TYPES.filter((t) => fd.getAll("perf_types").includes(t)) };
    if (!row.perf_types.length) return toast("Choose at least one type of performance.", "err");
    const q = isNew ? sb.from("floriqa_artists").insert(row).select().single() : sb.from("floriqa_artists").update(row).eq("id", a.id).select().single();
    const { data, error } = await q;
    if (error) return toast(error.code === "23505" ? "This page address already exists." : "Error: " + error.message, "err");
    // le pays de résidence sert aussi au contrat (fiche de facturation)
    await sb.from("floriqa_artist_billing").update({ residence_code: row.residence_code, residence_country: countryName(row.residence_code, "fr") }).eq("artist_id", data.id);
    toast(isNew ? "Artist created. Now choose the photo for the artists list and add contacts; the page content is in the Pages tab." : "Saved.");
    arSel = data.id; loadArtists();
  });
  // visible / caché : enregistré tout de suite (pour un nouvel artiste : au premier « Save »)
  $("#arVis").onchange = async (e) => {
    const on = e.target.checked; $('#arForm [name="published"]').value = on ? "1" : "0";
    if (isNew) return;
    const { error } = await sb.from("floriqa_artists").update({ published: on }).eq("id", a.id);
    if (error) { e.target.checked = !on; $('#arForm [name="published"]').value = on ? "0" : "1"; return toast("Error: " + error.message, "err"); }
    a.published = on; const x = artists.find((y) => y.id === a.id); if (x) x.published = on;
    toast(on ? `${a.name} is now visible on floriqa.xyz.` : `${a.name} is now hidden from the site.`);
    // seulement la pastille « Hidden » de la liste : le reste de la fiche (modifs non enregistrées) n'est pas touché
    const li = $(`#arList .list-item[data-id="${a.id}"]`);
    if (li) { li.querySelector(":scope > .badge")?.remove(); if (!on) li.insertAdjacentHTML("beforeend", `<span class="badge">Hidden</span>`); }
  };
  if (isNew) return;

  $("#arBookCopy").onclick = () => Floriqa.copyText(Floriqa.bookingUrl(a.name, a.slug));
  if ($("#arChat")) { $("#arChat").onclick = () => openArtistChat(a); artistChatBadge(a.id); }

  if ($("#mgSave")) $("#mgSave").onclick = async () => {
    // l'agence (adresse full access) gère toujours tous les artistes : elle n'est ni ajoutée ni retirée ici
    const sup = managers.filter((m) => m.is_super).map((m) => m.email);
    const want = $$("#mgPick input:checked:not([data-always])").map((x) => x.value), have = managersOf(a.id).filter((x) => !sup.includes(x));
    const add = want.filter((x) => !have.includes(x)), del = have.filter((x) => !want.includes(x));
    if (del.length) { const { error } = await sb.from("floriqa_artist_managers").delete().eq("artist_id", a.id).in("manager_email", del); if (error) return toast("Error: " + error.message, "err"); }
    if (add.length) { const { error } = await sb.from("floriqa_artist_managers").insert(add.map((m) => ({ artist_id: a.id, manager_email: m }))); if (error) return toast("Error: " + error.message, "err"); }
    toast("Floriqa Agents saved."); await loadManagers(); loadArtists();
  };
  $$(".ct-form").forEach((f) => f.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const { error } = await sb.from("floriqa_contacts").insert({ artist_id: a.id, email: fd.get("email").trim().toLowerCase(), name: fd.get("name").trim() || null, kind: f.dataset.kind });
    if (error) return toast(error.code === "23505" ? "This e-mail is already on this artist." : "Error: " + error.message, "err");
    toast("Contact added."); loadArtists();
  });
  $$("[data-cid]").forEach((row) => $("[data-cdel]", row).onclick = async () => {
    if (!confirm("Remove this contact? They will lose access to this artist in the Artists panel.")) return;
    await sb.from("floriqa_contacts").delete().eq("id", row.dataset.cid); loadArtists();
  });
  // photo principale : une seule photo, partout ; on garde la photo entière pour pouvoir la recadrer plus tard
  const setPhoto = async (file, src, title, start = null) => {
    const cropped = await Floriqa.cropImage(file, { aspect: 1, title, start }); if (!cropped) return;
    toast("Uploading…");
    const url = await uploadPublic(cropped, a.slug); if (!url) return;
    let from = src; if (!from) { const full = await uploadPublic(await shrinkImage(file, 3000), a.slug); from = full ? { url: full } : null; }
    const old = a.photo_url || a.card_url, was = a.photo_src?.url;
    const { error } = await sb.from("floriqa_artists").update({ photo_url: url, card_url: url, photo_src: from && { for: url, ...from, crop: cropped.crop } }).eq("id", a.id);
    if (error) return toast("Error: " + error.message, "err");
    if (old && old !== from?.url && !photos.some((p) => p.url === old)) await removePublic(old);
    if (was && was !== from?.url && was !== old) await removePublic(was);
    toast("Photo updated."); loadArtists();
  };
  $$("[data-up]").forEach((inp) => inp.addEventListener("change", async () => { const file = inp.files[0]; inp.value = ""; if (file) setPhoto(file, null, "Crop — photo for the artists page"); }));
  if ($("[data-recrop]")) $("[data-recrop]").onclick = async (e) => {
    const b = e.currentTarget, cur = a.photo_url || a.card_url, own = a.photo_src?.for === cur ? a.photo_src : null; b.disabled = true; b.textContent = "Opening…";
    try {
      // la photo entière : celle notée avec la photo, sinon le fichier du press kit qui porte le même nom, sinon la photo actuelle
      const stem = (n) => safeName(String(n).replace(/\.[^.]+$/, "")), now = safeName(Floriqa.lightKey(cur).replace(/^(\d{10,}|[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})-/, ""));
      const pk = pkPhotos.find((x) => own ? x.id === own.pk : stem(x.name) === now);
      let file = pk ? await pkFile(pk) : null, src = file ? { pk: pk.id } : null;
      if (!file && own?.url) { const r = await fetch(own.url); if (r.ok) { file = new File([await r.blob()], now + ".jpg", { type: "image/jpeg" }); src = { url: own.url }; } }
      if (!file) { const r = await fetch(media(cur)); if (!r.ok) throw new Error("photo"); const bl = await r.blob(); file = new File([bl], now + ".jpg", { type: bl.type || "image/jpeg" }); src = { url: cur }; toast("The full photo was not kept: you can only zoom in on the current one. To widen it, choose the photo again."); }
      // même zoom et même endroit que la photo actuelle : position notée, sinon retrouvée en comparant les deux images
      let start = src.url === cur ? null : own?.crop || null;
      if (!start && src.url !== cur) try { const r = await fetch(media(cur)); if (r.ok) start = await Floriqa.findCrop(file, await r.blob()); } catch {}
      await setPhoto(file, src, "Crop — main photo", start);
    } catch { toast("Could not open the photo. Try again.", "err"); }
    finally { if (b.isConnected) { b.disabled = false; b.textContent = "✂ Crop"; } }
  };
  if ($("#arDel")) $("#arDel").onclick = async () => {
    if (!confirm(`Delete ${a.name} with all tracks, videos, photos, contacts and private files? This cannot be undone.`)) return;
    const paths = pkFiles.map((x) => x.storage_path);
    const { error } = await sb.from("floriqa_artists").delete().eq("id", a.id);
    if (error) return toast("Error: " + error.message, "err");
    for (const u of [a.card_url, a.photo_url, a.photo_src?.url, ...tracks.map((t) => t.audio_url), ...vids.map((v) => v.video_url), ...photos.map((p) => p.url)]) await removePublic(u);
    if (paths.length) await PKS.remove(paths);
    arSel = null; $("#arDetail").innerHTML = `<p class="muted">Artist deleted.</p>`; loadArtists();
  };
  // ----- photos de la page publique : prendre une photo du press kit -----
  $$("[data-pkpick]").forEach((b) => b.onclick = async () => {
    const target = b.dataset.pkpick, multi = target === "gallery";
    const picked = await pickFromPresskit(pkPhotos, pkFolders, { multi, title: multi ? "Add press-kit photos to the gallery" : "Choose a press-kit photo" });
    if (!picked?.length) return;
    toast(`Preparing ${picked.length} photo(s)…`);
    if (multi) {
      let n = photos.at(-1)?.sort || 0, ok = 0;
      for (const x of picked) {
        const file = await pkFile(x); if (!file) continue;
        const url = await uploadPublic(await shrinkImage(file, 2000), a.slug);
        if (url && !(await sb.from("floriqa_artist_photos").insert({ artist_id: a.id, url, sort: ++n })).error) ok++;
      }
      toast(`${ok} photo(s) added to the gallery.`); return loadArtists();
    }
    const file = await pkFile(picked[0]); if (!file) return;
    setPhoto(file, { pk: picked[0].id }, "Crop — photo for the artists page");
  });
}


// =============== PRESSKIT (onglet) ===============
let pkSel = null, pkReqs = [];
async function loadPkRequests() {
  const { data } = await sb.from("floriqa_presskit_requests").select("*").order("created_at", { ascending: false }).limit(200);
  pkReqs = data || [];
  $("#nPk").textContent = pkReqs.filter((r) => r.status === "pending_admin").length || "";
  renderPresskitList();
  if (pkSel && $('[data-pane="presskit"]:not(.hidden)')) openPresskit(pkSel);
}
function renderPresskitList() {
  const q = ($("#pkSearch")?.value || "").trim().toLowerCase();
  $("#pkList").innerHTML = artists.filter((a) => !q || a.name.toLowerCase().includes(q)).map((a) => `
    <div class="list-item ${a.id === pkSel ? "sel" : ""}" data-id="${a.id}">
      <div style="display:flex;gap:.7rem;align-items:center">
        ${(a.photo_url || a.card_url) ? `<img class="thumb" src="${esc(media(a.photo_url || a.card_url))}" alt="">` : `<div class="thumb"></div>`}
        <div><b>${esc(a.name)}</b> <span class="ac-mail hidden" data-mail="${a.id}" title="The artist replied: open “Contact the artist”"></span><div class="muted">${(a.floriqa_presskit_files || []).length} file(s)${a.floriqa_presskits ? (a.floriqa_presskits.enabled === false ? " · off" : "") : " · not activated"}</div></div></div>
      ${pkReqs.filter((r) => r.artist_id === a.id && r.status === "pending_admin").length ? `<span class="badge in_progress">${pkReqs.filter((r) => r.artist_id === a.id && r.status === "pending_admin").length}</span>` : ""}</div>`).join("") || `<p class="muted">No artist.</p>`;
  $$("#pkList .list-item").forEach((el) => el.onclick = () => openPresskit(el.dataset.id));
}
$("#pkSearch").addEventListener("input", renderPresskitList);
function openPresskit(id) {
  pkSel = id; renderPresskitList();
  const a = artists.find((x) => x.id === id); if (!a) return;
  const pk = a.floriqa_presskits;
  const pkFiles = (a.floriqa_presskit_files || []).sort((x, y) => x.sort - y.sort || x.name.localeCompare(y.name));
  const pkFolders = (a.floriqa_presskit_folders || []).sort((x, y) => x.sort - y.sort || x.name.localeCompare(y.name));
  const pkLink = pk ? `${SITE}presskit.html?k=${pk.token}` : "";
  const pkRefresh = async () => { await loadArtists(); openPresskit(id); };
  const wirePkRequests = () => {
    const oks = [];
    signThumbs($("#pkDetail"));
    $$("#pkDetail [data-pkdl]").forEach((b) => b.onclick = async () => { const { data } = await PKS.createSignedUrl(b.dataset.pkdl, 600, { download: b.dataset.name }); if (data) location.href = data.signedUrl; });
    $$("#pkDetail [data-pkr]").forEach((d) => {
      const r = pkReqs.find((x) => x.id === d.dataset.pkr);
      const decide = async (ok, many) => {
        if (!ok && !confirm(r.add_files.length ? "Reject this request? The proposed files will be deleted." : "Reject this request?")) return;
        const bs = $$("[data-pkok], [data-pkno]", d), b0 = $(ok ? "[data-pkok]" : "[data-pkno]", d), t0 = b0.textContent; if (b0.disabled) return; bs.forEach((b) => b.disabled = true); b0.textContent = ok ? "Approving…" : "Rejecting…"; // réponse visible tout de suite
        // nouveaux noms : les fichiers sont renommés d'abord ; si l'un échoue, la demande reste en attente
        let named = 0;
        if (ok) for (const x of r.renames || []) {
          const { data: f } = await sb.from("floriqa_presskit_files").select("id, name, storage_path, custom_name").eq("id", x.id).maybeSingle(); if (!f || f.name === x.name) continue;
          await sb.from("floriqa_presskit_files").update({ custom_name: true }).eq("id", f.id);
          const { data: rn, error: re } = await sb.functions.invoke("floriqa-pkup", { body: { action: "rename", path: f.storage_path, id: f.id, name: x.name } });
          if (re || !rn?.ok) { let m = rn?.error; try { m ||= (await re.context.json()).error; } catch {} await sb.from("floriqa_presskit_files").update({ custom_name: f.custom_name }).eq("id", f.id); bs.forEach((b) => b.disabled = false); b0.textContent = t0; return toast(`Could not rename "${f.name}": ${m || re?.message || "error"}`, "err"); }
          named++;
        }
        const { data, error } = await sb.rpc("floriqa_pk_decide", { p_id: r.id, p_approve: ok, p_note: $("[data-pknote]", d).value.trim() || null });
        if (error) { bs.forEach((b) => b.disabled = false); b0.textContent = t0; if (/not pending/.test(error.message)) { toast("This request was already handled."); return loadPkRequests(); } return toast("Error: " + error.message, "err"); }
        if (data?.length) await PKS.remove(data);
        if (many) { b0.textContent = "✓ Approved"; return true; }
        const n = r.add_files.length; toast(ok ? `✓ Approved${n ? ` — ${n} file${n > 1 ? "s" : ""} added to the folders below` : named ? ` — ${named} file${named > 1 ? "s" : ""} renamed` : " — the press kit is updated"}.` : "Request rejected.");
        await loadArtists(); await loadPkRequests(); openPresskit(id);
      };
      if ($("[data-pkok]", d)) { oks.push(() => decide(true, true)); $("[data-pkok]", d).onclick = () => decide(true); $("[data-pkno]", d).onclick = () => decide(false); }
    });
    // plusieurs demandes : tout approuver, l'une après l'autre ; celles qui échouent restent en attente
    const all = $("[data-pkall]", $("#pkDetail")); if (all) all.onclick = async () => {
      if (!confirm(`Approve the ${oks.length} requests of ${a.name}?`)) return; all.disabled = true; let n = 0;
      for (const [k, go] of oks.entries()) { all.textContent = `Approving ${k + 1} / ${oks.length}…`; if ((await go()) === true) n++; }
      toast(n === oks.length ? `✓ ${n} requests approved.` : `${n} of ${oks.length} approved. The others are still waiting.`, n === oks.length ? "ok" : "err");
      await loadArtists(); await loadPkRequests(); openPresskit(id);
    };
  };
  const myReqs = pkReqs.filter((r) => r.artist_id === id && ["pending_admin", "awaiting_artists"].includes(r.status));
  const reqHtml = !myReqs.length ? "" : `<div class="toolbar" style="margin:0 0 .5rem"><h3 class="grow" style="font-size:1rem">Change request${myReqs.length > 1 ? "s" : ""} waiting</h3>${myReqs.filter((r) => r.status === "pending_admin").length > 1 ? `<button class="btn small primary" type="button" data-pkall>Approve all (${myReqs.filter((r) => r.status === "pending_admin").length})</button>` : ""}</div>
    ${myReqs.map((r) => `<details class="pk-folder" ${r.status === "pending_admin" ? "open" : ""} data-pkr="${r.id}">
      <summary><span class="grow"><b>${r.add_files.length ? `+${r.add_files.length} file(s)` : ""}${r.add_files.length && r.removed.length ? " · " : ""}${r.removed.length ? `−${r.removed.length} file(s)` : ""}${r.renames?.length ? `✎ ${r.renames.length} new name${r.renames.length > 1 ? "s" : ""}` : ""}</b>
        <span class="muted">· ${fmtDate(r.created_at)} · ${esc(r.requested_email || "")}</span></span><span class="badge ${RCLASS[r.status]}">${RSTATUS[r.status]}</span></summary>
      ${r.note ? `<p style="margin:.2rem 0 .6rem">“${esc(r.note)}”</p>` : ""}
      ${r.add_files.length ? `<div class="muted" style="font-size:.85rem">To add${r.add_files.some((x) => x.folder_id) ? "" : ""}:</div><div class="pk-grid">${r.add_files.map((x) => `<div class="pk-tile"><div class="pk-prev">${x.category === "photo" ? `<img loading="lazy" data-sign="${esc(x.storage_path)}" alt="">` : `<span>${isVid(x) ? "🎬" : x.category === "audio" ? "🎵" : "📄"}</span>`}</div>
          <div class="pk-name" title="${esc(x.name)}">${esc(x.name)}</div><div class="muted pk-size">${fmtSize(x.size_bytes)} · ${esc((a.floriqa_presskit_folders || []).find((f) => f.id === x.folder_id)?.name || "no folder")}</div>
          <div class="pk-act"><button class="btn small" type="button" data-pkdl="${esc(x.storage_path)}" data-name="${esc(x.name)}">↓</button></div></div>`).join("")}</div>` : ""}
      ${r.removed.length ? `<div class="muted" style="font-size:.85rem">To remove:</div><div class="pk-grid">${r.removed.map((x) => `<div class="pk-tile" style="outline:2px solid #e57373"><div class="pk-prev">${x.category === "photo" ? `<img loading="lazy" data-sign="${esc(x.storage_path)}" alt="">` : `<span>📄</span>`}</div><div class="pk-name">${esc(x.name)}</div></div>`).join("")}</div>` : ""}
      ${r.renames?.length ? `<div class="pk-renames">${r.renames.map((x) => `<div><span class="muted">${esc(x.old)}</span><br>→ <b>${esc(x.name)}</b></div>`).join("")}</div>` : ""}
      ${r.status === "pending_admin" ? `<div class="toolbar" style="margin:0"><input type="text" data-pknote placeholder="Note to the artist (optional)" class="grow" style="max-width:340px"><button class="btn primary small" data-pkok>Approve</button><button class="btn danger small" data-pkno>Reject</button></div>`
        : r.admin_note ? `<p class="muted">Note: ${esc(r.admin_note)}</p>` : ""}
    </details>`).join("")}
    <hr class="sep">`;
  $("#pkDetail").innerHTML = `
    <div class="toolbar"><h3 class="grow">${esc(a.name)} — Press &amp; Docs</h3></div>
    ${reqHtml}
    <h3 style="font-size:1rem">🔒 Promoters with access</h3>
    ${pk ? `
      <div id="pkLinks" style="margin-bottom:.8rem"><p class="muted">Loading links…</p></div>
      <div class="toolbar"><span class="badge ${pk.enabled ? "accepted" : "declined"}">${pk.enabled ? "Press kit on" : "Press kit off"}</span>
        <button class="btn small" id="pkToggle">${pk.enabled ? "Turn off all links" : "Turn links back on"}</button></div>
      <label class="field"><span>Message at the top of the private page</span><textarea id="pkMsg" style="min-height:150px">${esc(pk.message || pkDefaultMsg(a.name))}</textarea></label>
      <button class="btn small" id="pkMsgSave">Save message</button>
      <div id="pkStudio"></div>
      <div class="progress hidden" id="pkProg"><i></i></div>`
    : `<button class="btn primary" id="pkCreate">Activate the press kit</button>`}
    <div id="pkDocs" style="margin-top:1.2rem"></div>
  `;
  if (typeof mountPressDocs === "function") mountPressDocs($("#pkDocs"), a);
  wirePkRequests();
  const newToken = () => crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  if (!pk) {
    $("#pkCreate").onclick = async () => {
      const { error } = await sb.from("floriqa_presskits").insert({ artist_id: a.id, token: newToken() });
      toast(error ? "Error: " + error.message : "Press kit activated.", error ? "err" : "ok"); pkRefresh();
    };
    return;
  }
  $("#pkToggle").onclick = async () => { await sb.from("floriqa_presskits").update({ enabled: !pk.enabled, updated_at: new Date().toISOString() }).eq("artist_id", a.id); pkRefresh(); };
  (async () => {
    const box = $("#pkLinks"); if (!box) return;
    const { data, error } = await sb.rpc("floriqa_pk_links_of", { p_artist: a.id });
    if (error) { box.innerHTML = `<p class="muted">Error: ${esc(error.message)}</p>`; return; }
    const ST = { active: ["accepted", "Active"], locked: ["new", "Waiting for the active contract"], ended: ["archived", "Event over"], cancelled: ["declined", "Booking cancelled"], revoked: ["declined", "Revoked"], disabled: ["declined", "Press kit off"], no_date: ["new", "No event date"] };
    // journal des accès des promoteurs (ouvertures, téléchargements, demandes de version complète)
    const ids = (data || []).map((l) => l.id);
    const { data: logs } = ids.length ? await sb.from("floriqa_pk_log").select("*").in("link_id", ids).order("at", { ascending: false }).limit(1000) : { data: [] };
    const { data: rows } = ids.length ? await sb.from("floriqa_presskit_links").select("id, full_files").in("id", ids) : { data: [] };
    const { data: cps } = ids.length ? await sb.from("floriqa_pk_copies").select("link_id").in("link_id", ids) : { data: [] };
    const nCopies = (id) => (cps || []).filter((c) => c.link_id === id).length;
    const fullOf = (id) => rows?.find((r) => r.id === id)?.full_files || [];
    const logOf = (id) => (logs || []).filter((g) => g.link_id === id);
    const asks = (l) => logOf(l.id).filter((g) => g.action === "ask_full" && !fullOf(l.id).includes(g.file_id)).filter((g, i, all) => all.findIndex((x) => x.file_id === g.file_id) === i);
    const sum = (l) => { const g = logOf(l.id), o = g.filter((x) => x.action === "open"), d = g.filter((x) => x.action === "download");
      return `<div class="muted" style="font-size:.8rem;margin-top:.2rem">👁 Opened ${o.length} time${o.length === 1 ? "" : "s"}${o[0] ? ` · last ${new Date(o[0].at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}` : ""} · ⤓ ${d.length} download${d.length === 1 ? "" : "s"}${g.some((x) => x.action === "denied") ? ` · <b style="color:#c0392b">refused attempts</b>` : ""}</div>`; };
    const day = (d) => d ? new Date(d + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";
    const act = (data || []).filter((l) => ["active", "locked"].includes(l.info.state));
    box.innerHTML = (act.length ? `<p style="margin:0 0 .5rem"><b>${act.length} promoter${act.length > 1 ? "s" : ""} with an active link</b></p>` : "") + act.map((l) => { const st = ST[l.info.state] || ["", l.info.state]; const url = `${SITE}presskit.html?k=${l.token}`; return `
      <div class="file-row" data-lid="${l.id}" style="align-items:center">
        <div class="grow"><b>${esc(l.organization || l.promoter || "Promoter")}</b> <span class="badge ${l.kind === "legal" ? "in_progress" : "new"}">${l.kind === "legal" ? "⚖️ Legal documents" : "📁 Press kit"}</span> <span class="muted">· ${esc(l.event || "")} · event ends ${day(l.info.ends)}</span>
        ${sum(l)}${l.kind === "legal" && !nCopies(l.id) ? `<div class="ask-full">⚠️ <b>No copy prepared yet</b> — the promoter sees an empty page. Click “↻ Copies”.</div>` : ""}${l.kind === "legal" ? asks(l).map((g) => `<div class="ask-full">🔓 Asks for the <b>full version</b> of “${esc(g.name || "a document")}”${g.note ? ` — <i>${esc(g.note)}</i>` : ""} <button class="btn small primary" data-lfull="${g.file_id}">Allow</button></div>`).join("") : ""}</div>
        <span class="badge ${st[0]}">${st[1]}</span>
        <div class="actions"><button class="btn small" data-llog title="Who opened and downloaded what, and when">Access log</button>${l.kind === "legal" ? `<button class="btn small" data-lprep title="Make the watermarked copies again (after a change in the documents or the hidden zones)">↻ Copies</button>` : ""}${["active", "locked"].includes(l.info.state) ? `<button class="btn small" data-lcopy="${esc(url)}">Copy</button><a class="btn small" target="_blank" href="${esc(url)}">Open ↗</a><button class="btn small danger" data-lrev>Revoke</button>` : ""}
          ${l.info.state === "revoked" ? `<button class="btn small" data-lnew="${l.booking_id}" data-lkind="${l.kind}">New link</button>` : ""}</div></div>`; }).join("");
    $$("[data-lcopy]", box).forEach((b) => b.onclick = () => Floriqa.copyText(b.dataset.lcopy));
    const linkOf = (el) => (data || []).find((l) => l.id === el.closest("[data-lid]").dataset.lid);
    const prep = async (l, full) => { const r = await Floriqa.pkLegalPrepare(sb, { id: l.id, artist_id: a.id, full_files: full ?? fullOf(l.id) }, { promoter: l.organization || l.promoter, event: l.event });
      toast(r.skipped.length ? `${r.done} copies ready — not prepared: ${r.skipped.join(", ")}` : `${r.done} watermarked cop${r.done === 1 ? "y" : "ies"} ready for ${l.organization || l.promoter || "the promoter"}.`, r.skipped.length ? "err" : "ok"); };
    $$("[data-lprep]", box).forEach((b) => b.onclick = async () => { await prep(linkOf(b)); pkRefresh(); });
    $$("[data-lfull]", box).forEach((b) => b.onclick = async () => {
      const l = linkOf(b), full = [...new Set([...fullOf(l.id), b.dataset.lfull])];
      if (!await Floriqa.confirmBox({ title: "🔓 Send the full version", text: `${esc(l.organization || l.promoter || "The promoter")} will get this document <b>without hidden zones</b> (still watermarked in their name).`, ok: "Allow" })) return;
      const { error } = await sb.from("floriqa_presskit_links").update({ full_files: full }).eq("id", l.id); if (error) return toast("Error: " + error.message, "err");
      await prep(l, full); pkRefresh();
    });
    $$("[data-llog]", box).forEach((b) => b.onclick = () => {
      const l = linkOf(b), g = logOf(l.id);
      const A = { open: "👁 Opened the page", open_refused: "⛔ Tried to open (link not active)", view: "👁 Viewed", download: "⤓ Downloaded", denied: "⛔ Refused", ask_full: "🔓 Asked for the full version" };
      const dev = (ua) => !ua ? "" : /iphone|ipad/i.test(ua) ? "iPhone / iPad" : /android/i.test(ua) ? "Android" : /mac os/i.test(ua) ? "Mac" : /windows/i.test(ua) ? "Windows" : /linux/i.test(ua) ? "Linux" : "Other";
      const w = document.createElement("div"); w.className = "confirm-overlay"; w.style.alignItems = "flex-start"; w.style.overflow = "auto";
      w.innerHTML = `<div class="card confirm-box" style="width:min(760px,100%);margin:2rem auto"><h3>Access log — ${esc(l.organization || l.promoter || "Promoter")} <span class="muted">(${l.kind === "legal" ? "legal documents" : "press kit"})</span></h3>
        ${g.length ? `<table class="log-t"><tr><th>When</th><th>What</th><th>Document</th><th>Device</th><th>IP</th></tr>${g.map((x) => `<tr><td>${new Date(x.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</td><td>${A[x.action] || esc(x.action)}${x.note ? `<br><span class="muted">${esc(x.note)}</span>` : ""}</td><td>${esc(x.name || "")}</td><td>${dev(x.ua)}</td><td class="muted">${esc(x.ip || "")}</td></tr>`).join("")}</table>`
          : `<p class="muted" style="margin:.8rem 0">Nobody has opened this link yet.</p>`}
        <div class="toolbar" style="justify-content:flex-end;margin-top:1rem"><button class="btn" data-x>Close</button></div></div>`;
      document.body.appendChild(w); w.querySelector("[data-x]").onclick = () => w.remove(); w.onclick = (e) => { if (e.target === w) w.remove(); };
    });
    $$("[data-lrev]", box).forEach((b) => b.onclick = async () => {
      if (!confirm("Revoke this link? The promoter won't be able to open the press kit anymore.")) return;
      const { error } = await sb.from("floriqa_presskit_links").update({ revoked_at: new Date().toISOString() }).eq("id", b.closest("[data-lid]").dataset.lid);
      if (error) return toast("Error: " + error.message, "err"); toast("Link revoked."); pkRefresh();
    });
    $$("[data-lnew]", box).forEach((b) => b.onclick = async () => {
      const { error } = await sb.rpc("floriqa_pk_link_for_booking", { p_booking: b.dataset.lnew, p_renew: true, p_kind: b.dataset.lkind || "presskit" });
      if (error) return toast("Error: " + error.message, "err"); toast("New link created — the old one no longer works."); pkRefresh();
    });
  })();
  $("#pkMsgSave").onclick = async () => { await sb.from("floriqa_presskits").update({ message: $("#pkMsg").value.trim() || null }).eq("artist_id", a.id); toast("Message saved."); };
  // ----- fichiers privés : espace « studio » (dossiers en vignettes) -----
  if (pk) mountPkStudio(a, pkFolders, pkFiles, pkRefresh);
}
// ----- outils fichiers du press kit -----
// dossier du press kit pour un fichier importé (nom du fichier + dossier de l'ordinateur + format de la vidéo)
const pkVertical = (file) => new Promise((res) => {
  const v = document.createElement("video"); v.preload = "metadata"; const done = (x) => { URL.revokeObjectURL(v.src); res(x); };
  v.onloadedmetadata = () => done(v.videoHeight > v.videoWidth); v.onerror = () => done(null); setTimeout(() => done(null), 8000); v.src = URL.createObjectURL(file);
});
async function pkGuessFolder(f, folders) {
  const path = (f.webkitRelativePath || f.name).toLowerCase(), name = f.name.toLowerCase(), cat = catOf(f);
  const has = (n) => folders.find((x) => x.name.toLowerCase() === n.toLowerCase())?.name || n;
  // un press kit ou une bio rangé par erreur dans « documents juridiques » reste une présentation
  if (/press ?kit|\bbio|presentation|pr[ée]sentation|\bepk\b|rider/.test(name)) return has("Presentation & Biography");
  if (/legal|juridi|contra[ct]|\bcin\b|passport|passeport|identit|registre|ministry|minist[eè]re/.test(path)) return has("Legal Documents");
  if (cat === "video" || /\.(mp4|mov|m4v|webm)$/.test(name)) {
    // « Video 9 16.9 » = vidéo n° 9 en 16:9 : le format 16.9 passe avant, et 9:16 doit être collé (9:16, 9x16, 9_16, 9-16)
    if (/16[._:x]9(?![0-9])|horizontal|landscape|youtube/.test(name)) return has("Videos 16:9");
    if (/reel|story|stories|vertical|(^|[^0-9])9[._:x-]16(?![0-9])|tiktok|short/.test(name)) return has("Videos 9:16");
    return has((await pkVertical(f)) ? "Videos 9:16" : "Videos 16:9");
  }
  if (cat === "audio") return has(/\bset\b|mix|live|recorded|boiler|podcast/.test(path) ? "Recorded Sets" : "Music");
  if (cat === "photo") return has(/edit|design|graphi|cutout|d[ée]tour|transparent|logo|png/.test(path.replace(/\.png$/, "")) ? "Photos for Designers" : "Communication Photos");
  if (/press ?kit|bio|presentation|pr[ée]sentation|epk|rider/.test(path) || /\.(pdf|pptx?|key|docx?)$/.test(name)) return has("Presentation & Biography");
  return has("Other documents");
}
const isImg = (x) => x.category === "photo" || /\.(jpe?g|png|webp|heic|gif)$/i.test(x.name);
const isVid = (x) => x.category === "video" || /\.(mp4|mov|m4v|webm)$/i.test(x.name);
const catOf = (f) => f.type.startsWith("image/") ? "photo" : f.type.startsWith("video/") ? "video" : f.type.startsWith("audio/") ? "audio"
  : /\.(pdf|pptx?|key|docx?)$/i.test(f.name) ? "presentation" : "other";
async function signThumbs(root) {
  Floriqa.pkVideos(root, async (p) => ((await PKS.createSignedUrls(p, 3600)).data || []).map((d) => d.signedUrl));
  const imgs = $$("img[data-sign]", root); if (!imgs.length) return;
  const { data } = await PKS.createSignedUrls(imgs.map((i) => i.dataset.sign), 3600);
  (data || []).forEach((d, k) => { if (d.signedUrl) imgs[k].src = d.signedUrl; });
}
// version légère prête : la vignette du dossier ouvert l'utilise tout de suite
addEventListener("floriqa-film-ready", ({ detail: d }) => {
  const f = artists.flatMap((a) => a.floriqa_presskit_files || []).find((x) => x.id === d.id); if (!f) return; f.preview_path = d.preview_path;
  const pv = $(`.pks-item[data-id="${d.id}"] .pks-prev`); if (pv) { pv.innerHTML = Floriqa.pkPrev(f); signThumbs(pv.parentElement); }
});
async function uploadPk(a, files, folderId) { return uploadPkItems(a, files.map((f) => ({ file: f, folderId }))); }
// envoi vers OVH : la file d'envoi (assets/uploads.js) montre chaque fichier et reprend après une actualisation
async function uploadPkItems(a, items) {
  items = items.filter((x) => x.file.size <= Floriqa.PK_MAX || (toast(`"${x.file.name}" is larger than 5 GB.`, "err"), false));
  if (!items.length) return;
  const { data: last } = await sb.from("floriqa_presskit_files").select("sort").eq("artist_id", a.id).order("sort", { ascending: false }).limit(1); let sort = last?.[0]?.sort || 0;
  const r = await Floriqa.uploads.add("pk", a, items.map((x) => ({ file: x.file, meta: { folder_id: x.folderId || null, category: catOf(x.file), sort: ++sort } })), (f) => `ovh/${a.id}/${crypto.randomUUID()}-${safeName(f.name)}`);
  if (r.ok) toast(`${r.ok} file${r.ok > 1 ? "s" : ""} uploaded.`);
}
// fichier arrivé chez OVH : on l'ajoute au press kit (une seule fois, même si la page a été actualisée à ce moment-là)
async function pkUploaded(j, file) {
  let { data: rec } = await sb.from("floriqa_presskit_files").select("*").eq("storage_path", j.path).maybeSingle();
  if (!rec) { const r = await sb.from("floriqa_presskit_files").insert({ artist_id: j.artist_id, folder_id: j.meta.folder_id, category: j.meta.category, name: j.name, storage_path: j.path, size_bytes: j.size, sort: j.meta.sort }).select().single(); if (r.error) throw new Error(r.error.message); rec = r.data; }
  if (/^image\//.test(j.type)) await Floriqa.pkMakeLight(sb, rec, file);
}
const pkFile = (x) => Floriqa.pkGet(PKS, x);
// réduit une photo HD pour le site (côté le plus long : max px)
async function shrinkImage(file, max) {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (k === 1 && file.size < 1.5e6) return file;
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.88));
    return blob ? new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch { return file; }
}
function pickFromPresskit(list, folders, { multi, title }) {
  return new Promise((resolve) => {
    if (!list.length) { toast("No photos in this artist's press kit yet (Private link → Private files).", "err"); return resolve(null); }
    const box = document.createElement("div");
    box.className = "card modal";
    box.style.cssText = "display:flex;flex-direction:column;gap:.8rem";
    const groups = [...folders.map((f) => [f.name, list.filter((x) => x.folder_id === f.id)]), ["Not in a folder", list.filter((x) => !x.folder_id)]].filter((g) => g[1].length);
    box.innerHTML = `<div class="toolbar" style="margin:0"><h3 class="grow">${esc(title)}</h3><button class="btn" data-cancel>Cancel</button><button class="btn primary" data-ok disabled>${multi ? "Add selected" : "Use this photo"}</button></div>
      <p class="muted" style="margin:0">${multi ? "Click photos to select them." : "Click a photo, then crop it."} They stay in the press kit; a copy goes on the public page.</p>
      <div style="flex:1;overflow:auto">${groups.map(([name, g]) => `<h4 style="margin:.6rem 0 .4rem">📁 ${esc(name)}</h4>
        <div class="pk-pick">${g.map((x) => `<button type="button" data-id="${x.id}"><img loading="lazy" data-sign="${esc(x.thumb_path || x.storage_path)}" alt="${esc(x.name)}"></button>`).join("")}</div>`).join("")}</div>`;
    document.body.appendChild(box);
    signThumbs(box);
    const sel = new Set(), ok = $("[data-ok]", box);
    $$(".pk-pick button", box).forEach((b) => b.onclick = () => {
      if (!multi) { sel.clear(); $$(".pk-pick button.on", box).forEach((x) => x.classList.remove("on")); }
      sel.has(b.dataset.id) ? sel.delete(b.dataset.id) : sel.add(b.dataset.id);
      b.classList.toggle("on", sel.has(b.dataset.id));
      ok.disabled = !sel.size; if (multi) ok.textContent = sel.size ? `Add ${sel.size} photo${sel.size > 1 ? "s" : ""}` : "Add selected";
    });
    const done = (v) => { box.remove(); resolve(v); };
    $("[data-cancel]", box).onclick = () => done(null);
    ok.onclick = () => done(list.filter((x) => sel.has(x.id)));
  });
}
function showArtist(id) {
  arSel = id;
  $$("#arList .list-item").forEach((x) => x.classList.toggle("sel", x.dataset.id === id));
  artistForm(artists.find((a) => a.id === id));
}

// =============== PAGE REQUESTS ===============
const FIELDS = [["name", "Artist name"], ["tagline", "Tagline"], ["bio", "Biography"], ["instagram", "Instagram"], ["spotify", "Spotify"], ["soundcloud", "SoundCloud"], ["youtube", "YouTube"], ["website", "Website"], ["extra_links", "Other links"], ["photo_url", "Page photo"], ["gallery", "Gallery"], ["tracks", "Tracks"], ["sets", "Sets"], ["videos", "Videos"]];
const RSTATUS = { awaiting_artists: "Waiting for artists", pending_admin: "Waiting for you", approved: "Approved", rejected: "Rejected", cancelled: "Cancelled" };
const RCLASS = { awaiting_artists: "new", pending_admin: "in_progress", approved: "accepted", rejected: "declined", cancelled: "archived" };
const showVal = (k, v) => {
  if (k === "tracks" || k === "sets") return (v || []).length ? v.map((t) => `<div style="margin-bottom:.4rem"><b>${esc(t.title)}</b>${t.card ? " · on the card" : ""}${t.note ? ` · ${esc(t.note)}` : ""}<audio controls preload="none" style="width:100%;height:32px" src="${esc(media(t.audio_url))}"></audio></div>`).join("") : "—";
  if (k === "videos") return (v || []).length ? v.map((t) => `<div style="margin-bottom:.4rem"><a href="${esc(media(t.video_url))}" target="_blank">🎬 ${esc(t.title || "Video")}</a>${t.vertical ? " (vertical)" : ""}</div>`).join("") : "—";
  if (k === "extra_links") return (v || []).length ? v.map((t) => `<div>${esc(t.label)} — <a href="${esc(t.url)}" target="_blank" rel="noopener">${esc(t.url)}</a></div>`).join("") : "—";
  if (k === "gallery") return (v || []).length ? `<div class="gal">${v.map((u) => `<img src="${esc(media(u))}">`).join("")}</div>` : "—";
  if (k === "photo_url" || k === "card_url") return v ? `<img src="${esc(media(v))}" style="width:70px;height:70px;object-fit:cover;border-radius:8px">` : "—";
  return v ? `<span style="white-space:pre-wrap">${esc(v)}</span>` : "—";
};
let requests = [];
async function loadRequests() {
  const { data } = await sb.from("floriqa_profile_requests").select("*, floriqa_artists(name)").order("created_at", { ascending: false }).limit(200);
  requests = data || [];
  $("#nReq").textContent = requests.filter((r) => r.status === "pending_admin").length || "";
  renderRequests();
}
let pgSel = null;
function renderRequests() {
  const f = $("#rqFilter").value;
  const n = (id, st) => requests.filter((r) => r.artist_id === id && r.status === st).length;
  const list = artists.filter((a) => f === "all" || n(a.id, "pending_admin")).sort((x, y) => n(y.id, "pending_admin") - n(x.id, "pending_admin"));
  $("#rqList").innerHTML = list.length ? list.map((a) => `
    <div class="list-item ${a.id === pgSel ? "sel" : ""}" data-id="${a.id}">
      <div style="display:flex;gap:.7rem;align-items:center">
        ${(a.photo_url || a.card_url) ? `<img class="thumb" src="${esc(media(a.photo_url || a.card_url))}" alt="">` : `<div class="thumb"></div>`}
        <div><b>${esc(a.name)}</b> <span class="ac-mail hidden" data-mail="${a.id}" title="The artist replied: open “Contact the artist”"></span><div class="muted">${n(a.id, "pending_admin") ? `${n(a.id, "pending_admin")} request(s) waiting for you` : n(a.id, "awaiting_artists") ? "Request waiting for the artists" : "No waiting request"}</div></div></div>
      ${n(a.id, "pending_admin") ? `<span class="badge in_progress">${n(a.id, "pending_admin")}</span>` : ""}</div>`).join("") : `<p class="muted">Nothing here.</p>`;
  $$("#rqList .list-item").forEach((el) => el.onclick = () => openPage(el.dataset.id));
}
$("#rqFilter").onchange = renderRequests;
// page d'un artiste : demandes + édition directe (publiée tout de suite)
function openPage(id, reqId) {
  pgSel = id; renderRequests();
  const a = artists.find((x) => x.id === id); if (!a) return;
  // seulement les demandes en attente (pas l'historique)
  const reqs = requests.filter((r) => r.artist_id === id && (["pending_admin", "awaiting_artists"].includes(r.status) || r.id === reqId));
  const summary = (r) => Object.keys(r.proposed || {}).filter((k) => k !== "card_url" && k !== "name").map((k) => FIELDS.find((f) => f[0] === k)?.[1] || k).join(" · ");
  $("#pgDetail").innerHTML = `
    <div class="toolbar"><h3 class="grow">${esc(a.name)} — page</h3><a class="btn small" target="_blank" href="../artist.html?a=${esc(a.slug)}">View public page ↗</a></div>
    ${reqs.length ? `<h4 style="margin:.4rem 0 .5rem">Change request waiting</h4>
    <div>${reqs.map((r) => `<div class="pg-req-row ${r.id === reqId ? "sel" : ""}" data-rid="${r.id}">
        <span class="grow"><b>${esc(summary(r)) || "—"}</b> <span class="muted">· ${fmtDate(r.created_at)} · ${esc(r.requested_email || "")}</span></span>
        <span class="badge ${RCLASS[r.status]}">${RSTATUS[r.status]}</span></div>`).join("")}</div>
    <div id="rqDetail" style="margin-top:.8rem"></div>
    <hr class="sep">` : ""}
    <h4 style="margin-bottom:.3rem">Edit the page yourself</h4>
    <p class="muted" style="margin-bottom:.8rem">Same page as on floriqa.xyz. Your changes go live when you press <b>Publish</b>. The square photo of the artists list is set in the Artists tab.</p>
    <div class="pg-stage"><div id="pgAdminEditor"></div></div>`;
  $$("#pgDetail [data-rid]").forEach((el) => el.onclick = () => openPage(id, el.dataset.rid));
  if (reqId) showRequest(reqId);
  Floriqa.pageEditor($("#pgAdminEditor"), {
    cur: Floriqa.pageOf(a), upload: (f, onP) => (f.size > 45 * 1024 * 1024 ? Floriqa.pageUploadBig(sb, a.id, f, "page", onP) : uploadPublic(f, a.slug, onP)),
    pressKit: {
      load: async () => ({ folders: a.floriqa_presskit_folders || [], files: a.floriqa_presskit_files || [] }),
      sign: async (paths) => ((await PKS.createSignedUrls(paths, 3600)).data || []).map((d) => d.signedUrl),
      file: pkFile,
    },
    about: async () => ({ supported_by: Floriqa.supports.withCollab(Floriqa.supports.text(a.supported_by, supFirst), a.collab_with, false, supFirst), labels: ((await sb.from("floriqa_artist_labels").select("name,logo_url,sort,shown").eq("artist_id", a.id).order("sort")).data || []).filter((l) => l.shown !== false) }),
    covers: true, // choisir l'image de couverture dans la pellicule de chaque vidéo
    aboutNote: "Supporters and labels are set in the Artists tab.",
    title: `${esc(a.name)}'s page`, sendLabel: "Publish", idleText: "Edit anything below, then press Publish to put it online.",
    onSend: async (changed) => {
      if (!confirm("Publish these changes on floriqa.xyz now?")) return false;
      const { error } = await sb.rpc("floriqa_admin_publish_page", { p_artist: a.id, p_proposed: changed });
      if (error) { toast("Error: " + error.message, "err"); return false; }
      await cleanupPageFiles(pageMediaOf(Floriqa.pageOf(a)));
      toast("Published."); await loadArtists(); openPage(id); return true;
    },
  });
}
function showRequest(id) {
  const r = requests.find((x) => x.id === id);
  const full = { ...r.previous, ...r.proposed };
  $("#rqDetail").innerHTML = `
    <div class="toolbar"><h3 class="grow">Request of ${fmtDate(r.created_at)}</h3><span class="badge ${RCLASS[r.status]}">${RSTATUS[r.status]}</span></div>
    <p class="muted">Requested ${fmtDate(r.created_at)} by ${esc(r.requested_email || "")} (${r.requester_kind === "team" ? "team" : "artist"})${r.approvals?.length ? ` · approved by ${r.approvals.map(esc).join(", ")}` : ""}</p>
    <button class="btn primary" id="rqCompare" style="margin-top:.6rem">⇆ Compare the two pages</button>
    <h4 style="margin:1rem 0 .4rem">What changed</h4>
    <table class="diff" style="width:100%"><tr><th>Field</th><th>Old version</th><th>New version</th></tr>
      ${Object.keys(r.proposed).filter((k) => !(k === "card_url" && "photo_url" in r.proposed)).map((k) => `<tr><td>${FIELDS.find((f) => f[0] === k)?.[1] || k}</td><td>${showVal(k, r.previous[k])}</td><td>${showVal(k, r.proposed[k])}</td></tr>`).join("")}</table>
    ${r.status === "pending_admin" ? `
      <label class="field" style="margin-top:1rem"><span>Note to the artist (optional)</span><input type="text" id="rqNote"></label>
      <div class="toolbar"><button class="btn primary" id="rqOk">Approve & publish</button><button class="btn danger" id="rqNo">Reject</button></div>`
    : r.admin_note ? `<p class="muted" style="margin-top:1rem">Note: ${esc(r.admin_note)}</p>` : ""}`;
  $("#rqCompare").onclick = () => comparePages(r);
  if (r.status !== "pending_admin") return;
  const decide = async (ok, note) => {
    const { error } = await sb.rpc("floriqa_decide_request", { p_id: id, p_approve: ok, p_note: (note ?? $("#rqNote").value).trim() || null });
    if (error) return toast("Error: " + error.message, "err");
    await cleanupPageFiles([...pageMediaOf(r.previous), ...pageMediaOf(r.proposed)]);
    toast(ok ? "Approved — the page is updated." : "Request rejected.");
    await loadRequests(); if (ok) await loadArtists(); openPage(r.artist_id, id);
  };
  $("#rqOk").onclick = () => decide(true);
  $("#rqNo").onclick = () => decide(false);
  rqDecide = decide;
}
let rqDecide = null;
// page en ligne actuelle (données de l'admin) vs page après la demande, côte à côte
function comparePages(r) {
  const a = artists.find((x) => x.id === r.artist_id) || {};
  const by = (x, y) => x.sort - y.sort;
  const live = {
    name: a.name, tagline: a.tagline, bio: a.bio, instagram: a.instagram, spotify: a.spotify, soundcloud: a.soundcloud, youtube: a.youtube, website: a.website,
    extra_links: a.extra_links || [], photo_url: a.photo_url, card_url: a.card_url,
    gallery: (a.floriqa_artist_photos || []).sort(by).map((p) => p.url),
    tracks: (a.floriqa_tracks || []).filter((t) => !t.is_set).sort(by).map((t) => ({ ...(t.on_card ? { card: true } : {}), title: t.title, audio_url: t.audio_url })),
    sets: (a.floriqa_tracks || []).filter((t) => t.is_set).sort(by).map((t) => ({ title: t.title, audio_url: t.audio_url, note: t.note || "" })),
    videos: (a.floriqa_videos || []).sort(by).map((v) => ({ title: v.title, video_url: v.video_url, vertical: v.vertical, ...(v.cover_url ? { cover: v.cover_url } : {}) })),
  };
  const pending = r.status === "pending_admin" || r.status === "awaiting_artists";
  const before = pending ? live : { ...live, ...r.previous };
  const after = { ...before, ...r.proposed };
  const changed = new Set(Object.keys(r.proposed).filter((k) => JSON.stringify(r.proposed[k] ?? null) !== JSON.stringify(before[k] ?? null)));
  const box = document.createElement("div");
  box.className = "pv-modal";
  box.innerHTML = `
    <div class="pv-top">
      <b class="grow">${esc(a.name || "")} — compare pages <span class="pv-legend" style="margin-left:.8rem"><i></i>changed</span></b>
      ${r.status === "pending_admin" ? `<input type="text" id="pvNote" placeholder="Note to the artist (optional)"><button class="btn primary" id="pvOk">Approve & publish</button><button class="btn danger" id="pvNo">Reject</button>` : `<span class="badge ${RCLASS[r.status]}">${RSTATUS[r.status]}</span>`}
      <button class="btn" id="pvClose">Close</button>
    </div>
    <div class="pv-cols">
      <div class="pv-col" id="pvA"><h3>${pending ? "Live now on floriqa.xyz" : "Before"}</h3><div class="pv-page">${Floriqa.pagePreview(before)}</div></div>
      <div class="pv-col" id="pvB"><h3>${pending ? "After approval" : "Requested version"}</h3><div class="pv-page">${Floriqa.pagePreview(after, changed)}</div></div>
    </div>`;
  document.body.appendChild(box);
  // défilement synchronisé des deux colonnes
  const A = $("#pvA", box), B = $("#pvB", box); let lock = false;
  const sync = (src, dst) => () => { if (lock) return; lock = true; dst.scrollTop = src.scrollTop / Math.max(1, src.scrollHeight - src.clientHeight) * (dst.scrollHeight - dst.clientHeight); requestAnimationFrame(() => lock = false); };
  A.onscroll = sync(A, B); B.onscroll = sync(B, A);
  box.addEventListener("play", (e) => box.querySelectorAll("audio,video").forEach((m) => m !== e.target && m.pause()), true);
  const close = () => { box.querySelectorAll("audio,video").forEach((m) => m.pause()); box.remove(); };
  $("#pvClose", box).onclick = close;
  if ($("#pvOk", box)) {
    $("#pvOk", box).onclick = async () => { await rqDecide(true, $("#pvNote", box).value); close(); };
    $("#pvNo", box).onclick = async () => { if (!confirm("Reject this request?")) return; await rqDecide(false, $("#pvNote", box).value); close(); };
  }
}

// =============== LABELS D'UN ARTISTE (un par un, avec le logo) ===============
async function mountLabels(box, a) {
  const { data, error } = await sb.from("floriqa_artist_labels").select("*").eq("artist_id", a.id).order("sort").order("created_at");
  // un même logo peut servir à plusieurs artistes : on ne supprime le fichier que s'il n'est plus utilisé
  const dropLogo = async (url) => { if (!url) return; const { count } = await sb.from("floriqa_artist_labels").select("id", { count: "exact", head: true }).eq("logo_url", url); if (!count) await removePublic(url); };
  if (error) { box.innerHTML = `<p class="muted">Error: ${esc(error.message)}</p>`; return; }
  const rows = data || [];
  const card = () => { const x = artists.find((y) => y.id === a.id); if (!x) return; x.floriqa_artist_labels = rows; const el = $(`[data-lbs="${a.id}"]`); if (el) el.textContent = cardLabels(x); }; card(); // la carte à gauche suit
  // la liste des noms sert aussi aux e-mails de prospection (« Signé chez … »)
  const sync = async () => { const { data: l } = await sb.from("floriqa_artist_labels").select("name").eq("artist_id", a.id).order("sort").order("created_at");
    const names = (l || []).map((x) => x.name).join(", ") || null; a.labels = names; await sb.from("floriqa_artists").update({ labels: names }).eq("id", a.id); };
  box.innerHTML = `<div class="lb-list">${rows.map((r, i) => `<div class="lb-row ${r.shown === false ? "off" : ""}" data-id="${r.id}">
      <span class="lb-ord"><button type="button" data-lbmv="-1" ${i ? "" : "disabled"} title="Move up">▲</button><button type="button" data-lbmv="1" ${i < rows.length - 1 ? "" : "disabled"} title="Move down">▼</button></span>
      <label class="lb-logo" title="${r.logo_url ? "Replace the logo" : "Add the logo (PNG)"}">${r.logo_url ? `<img src="${esc(media(r.logo_url))}" alt="">` : `<span>＋ Logo</span>`}<input type="file" accept="image/png,image/*" data-lbup hidden></label>
      <b class="grow">${esc(r.name)}</b>
      <label class="pc-switch lb-show" title="Show this label on the artist's profile"><input type="checkbox" data-lbshow ${r.shown === false ? "" : "checked"}><span class="pc-sw"></span>Profile</label>
      <button class="btn small" type="button" data-lbpick title="Use a logo already uploaded">📚 Uploaded logos</button>
      <button class="btn small danger" type="button" data-lbdel title="Remove this label">×</button></div>`).join("") || `<p class="muted">No label yet.</p>`}</div>
    <form class="lb-add" data-lbadd>
      <label class="lb-logo lb-new" title="Logo (PNG)"><span>＋ Logo</span><input type="file" accept="image/png,image/*" name="logo" hidden></label>
      <input type="text" name="name" required maxlength="80" placeholder="Label name, e.g. Steyoyoke">
      <button class="btn primary" type="submit">Add the label</button></form>`;
  const addLogo = box.querySelector(".lb-new input");
  addLogo.onchange = () => { const f = addLogo.files[0]; const l = addLogo.parentNode; l.querySelector("span, img")?.remove();
    l.insertAdjacentHTML("afterbegin", f ? `<img src="${URL.createObjectURL(f)}" alt="">` : `<span>＋ Logo</span>`); };
  box.querySelector("[data-lbadd]").onsubmit = async (e) => {
    e.preventDefault(); const f = e.target, name = f.name.value.trim(); if (!name) return;
    let logo = null; if (addLogo.files[0]) { toast("Uploading the logo…"); logo = await uploadPublic(addLogo.files[0], `${a.slug}/labels`); if (!logo) return; }
    const { error } = await sb.from("floriqa_artist_labels").insert({ artist_id: a.id, name, logo_url: logo, sort: rows.length + 1 });
    if (error) return toast("Error: " + error.message, "err");
    await sync(); toast("Label added."); mountLabels(box, a);
  };
  box.querySelectorAll("[data-lbup]").forEach((inp) => inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return; const id = inp.closest("[data-id]").dataset.id, r = rows.find((x) => x.id === id);
    toast("Uploading the logo…"); const url = await uploadPublic(f, `${a.slug}/labels`); if (!url) return;
    const { error } = await sb.from("floriqa_artist_labels").update({ logo_url: url }).eq("id", id);
    if (error) return toast("Error: " + error.message, "err");
    if (r?.logo_url) await dropLogo(r.logo_url); toast("Logo updated."); mountLabels(box, a);
  });
  // ordre : ▲ / ▼ échangent avec le voisin, puis on renumérote 1, 2, 3…
  box.querySelectorAll("[data-lbmv]").forEach((b) => b.onclick = async () => {
    const id = b.closest("[data-id]").dataset.id, i = rows.findIndex((x) => x.id === id), j = i + +b.dataset.lbmv;
    if (j < 0 || j >= rows.length) return;
    const list = rows.slice(); [list[i], list[j]] = [list[j], list[i]];
    const res = await Promise.all(list.map((x, k) => sb.from("floriqa_artist_labels").update({ sort: k + 1 }).eq("id", x.id)));
    if (res.some((x) => x.error)) return toast("Error while reordering.", "err");
    await sync(); mountLabels(box, a);
  });
  // affiché ou non sur le profil de l'artiste
  box.querySelectorAll("[data-lbshow]").forEach((c) => c.onchange = async () => {
    const id = c.closest("[data-id]").dataset.id;
    const { error } = await sb.from("floriqa_artist_labels").update({ shown: c.checked }).eq("id", id);
    if (error) { c.checked = !c.checked; return toast("Error: " + error.message, "err"); }
    const o = rows.find((x) => x.id === id); if (o) o.shown = c.checked; card(); c.closest(".lb-row").classList.toggle("off", !c.checked); toast(c.checked ? "Shown on the profile." : "Hidden from the profile.");
  });
  // choisir parmi les logos déjà envoyés (tous les artistes)
  box.querySelectorAll("[data-lbpick]").forEach((b) => b.onclick = async () => {
    const id = b.closest("[data-id]").dataset.id, r = rows.find((x) => x.id === id);
    const { data: all } = await sb.from("floriqa_artist_labels").select("name, logo_url").not("logo_url", "is", null);
    const logos = [...new Map((all || []).map((x) => [x.logo_url, x])).values()].sort((x, y) => (y.name.toLowerCase() === r.name.toLowerCase()) - (x.name.toLowerCase() === r.name.toLowerCase()) || x.name.localeCompare(y.name));
    if (!logos.length) return toast("No logo uploaded yet.", "err");
    const w = document.createElement("div"); w.className = "confirm-overlay";
    w.innerHTML = `<div class="card lb-pick"><div class="toolbar" style="margin:0 0 .8rem"><h3 class="grow">Logo for ${esc(r.name)}</h3><button class="btn small" data-x>Close</button></div>
      <div class="lb-grid">${logos.map((l, i) => `<button type="button" class="lb-opt" data-i="${i}"><span class="lb-logo">${`<img src="${esc(media(l.logo_url))}" alt="">`}</span><span>${esc(l.name)}</span></button>`).join("")}</div></div>`;
    document.body.appendChild(w);
    const close = () => w.remove();
    w.querySelector("[data-x]").onclick = close; w.addEventListener("mousedown", (e) => { if (e.target === w) close(); });
    w.querySelectorAll("[data-i]").forEach((o) => o.onclick = async () => {
      const url = logos[+o.dataset.i].logo_url, old = r.logo_url; close();
      const { error } = await sb.from("floriqa_artist_labels").update({ logo_url: url }).eq("id", id);
      if (error) return toast("Error: " + error.message, "err");
      if (old && old !== url) await dropLogo(old); toast("Logo set."); mountLabels(box, a);
    });
  });
  box.querySelectorAll("[data-lbdel]").forEach((b) => b.onclick = async () => {
    const id = b.closest("[data-id]").dataset.id, r = rows.find((x) => x.id === id);
    if (!(await Floriqa.confirmBox({ title: `Remove ${r.name}?`, text: "The label and its logo are removed from this artist.", ok: "Remove" }))) return;
    const { error } = await sb.from("floriqa_artist_labels").delete().eq("id", id);
    if (error) return toast("Error: " + error.message, "err");
    if (r.logo_url) await dropLogo(r.logo_url); await sync(); toast("Label removed."); mountLabels(box, a);
  });
}

// =============== MANAGER ADDRESSES ===============
async function loadManagers() {
  const [{ data: ms }, { data: ls }] = await Promise.all([
    sb.from("floriqa_managers").select("*").order("is_super", { ascending: false }).order("email"),
    sb.from("floriqa_artist_managers").select("*"),
  ]);
  managers = ms || []; links = ls || [];
  if (me.is_super) renderManagers();
}
const adminCall = async (payload) => {
  const { data, error } = await sb.functions.invoke("floriqa-admin", { body: payload });
  if (error) { let msg = error.message; try { msg = (await error.context.json()).error || msg; } catch {} return { error: msg }; }
  return data;
};
function renderManagers() {
  const nameOf = (id) => artists.find((a) => a.id === id)?.name || "?";
  $("#mgList").innerHTML = managers.map((m) => `
    <div class="file-row" data-mg="${esc(m.email)}" style="flex-wrap:wrap">
      <div><b>${esc(m.email)}</b>${m.is_super ? ` <span class="badge accepted">full access</span>` : ""}
        <div class="muted">${esc(m.display_name || "")} · alerts → ${m.forward_email ? esc(m.forward_email) : `<span style="color:#ffb3ba">no forwarding e-mail</span>`}</div>
        <div class="muted">Artists: ${links.filter((l) => l.manager_email === m.email).map((l) => esc(nameOf(l.artist_id))).join(", ") || "none"}</div></div>
      <div class="actions"><button class="btn small" data-edit>Edit / reassign</button>${m.is_super ? "" : `<button class="btn small danger" data-del>Delete</button>`}</div>
      <form class="hidden" data-form style="flex-basis:100%;margin-top:.6rem">
        <div class="row2">
          <label class="field"><span>Name shown to promoters</span><input type="text" name="display_name" value="${esc(m.display_name || "")}"></label>
          <label class="field"><span>Forwarding e-mail (receives the alerts)</span><input type="email" name="forward_email" value="${esc(m.forward_email || "")}" placeholder="name@gmail.com"></label>
        </div>
        <div class="row2">
          <label class="field"><span>New password (leave empty to keep it)</span><input type="password" name="pw" minlength="8" autocomplete="new-password"></label>
          <label class="field"><span>Confirm new password</span><input type="password" name="pw2" minlength="8" autocomplete="new-password"></label>
        </div>
        <p class="muted" style="margin-bottom:.6rem">Changing the password signs out whoever is using this address. Give the new password to the new Floriqa Agent.</p>
        <button class="btn primary" type="submit">Save</button>
      </form>
    </div>`).join("") || `<p class="muted">No Floriqa Agent address yet.</p>`;
  $$("#mgList [data-mg]").forEach((row) => {
    const email = row.dataset.mg, form = $("[data-form]", row);
    $("[data-edit]", row).onclick = () => form.classList.toggle("hidden");
    const del = $("[data-del]", row);
    if (del) del.onclick = async () => {
      if (!confirm(`Delete ${email}? The account is closed and removed from all its artists.`)) return;
      const r = await adminCall({ action: "delete", email });
      if (r.error) return toast(r.error, "err");
      toast("Address deleted."); await loadManagers(); loadArtists();
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      if (fd.get("pw") !== fd.get("pw2")) return toast("The two passwords don't match.", "err");
      const payload = { action: "update", email, display_name: fd.get("display_name"), forward_email: fd.get("forward_email") || null };
      if (fd.get("pw")) payload.password = fd.get("pw");
      const r = await adminCall(payload);
      if (r.error) return toast(r.error, "err");
      toast(payload.password ? "Saved. The new password is active; old sessions are signed out." : "Saved.");
      loadManagers();
    };
  });
}
$("#mgForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  if (fd.get("pw") !== fd.get("pw2")) return toast("The two passwords don't match.", "err");
  const btn = $("button[type=submit]", e.target); btn.disabled = true;
  const r = await adminCall({ action: "create", local: fd.get("local"), display_name: fd.get("display_name"), password: fd.get("pw"),
    forward_email: fd.get("forward_email") || null, is_super: fd.get("is_super") === "1" });
  btn.disabled = false;
  if (r.error) return toast(r.error, "err");
  e.target.reset(); toast(`${r.email} created. Assign it to artists in the Artists tab.`); loadManagers();
});

// =============== ADMINS ===============
$("#invForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const { error } = await sb.from("floriqa_invites").upsert({ email: f.get("email").trim().toLowerCase(), display_name: f.get("name").trim() || null, role: "admin" });
  if (error) return toast("Error: " + error.message, "err");
  e.target.reset(); toast("Admin added. They can now sign in."); loadAdmins();
});
async function loadAdmins() {
  const [{ data: invs }, { data: mems }] = await Promise.all([
    sb.from("floriqa_invites").select("*").eq("role", "admin").order("created_at"),
    sb.from("floriqa_members").select("*").eq("role", "admin").order("display_name"),
  ]);
  $("#invList").innerHTML = invs?.length ? `<p class="muted" style="margin:.8rem 0 .4rem">Not signed in yet:</p>` + invs.map((i) => `
    <div class="file-row" data-id="${esc(i.email)}"><div><b>${esc(i.display_name || i.email)}</b> <span class="muted">${esc(i.email)}</span></div>
      <div class="actions"><button class="btn small danger" data-del>Cancel</button></div></div>`).join("") : "";
  $$("#invList .file-row").forEach((row) => $("[data-del]", row).onclick = async () => { await sb.from("floriqa_invites").delete().eq("email", row.dataset.id); loadAdmins(); });
  $("#admList").innerHTML = (mems || []).map((m) => `
    <div class="file-row" data-id="${m.user_id}"><div><b>${esc(m.display_name)}</b> <span class="muted">${esc(m.email || "")}</span></div>
      <div class="actions">${m.user_id === me.user_id ? `<span class="muted">you</span>` : `<button class="btn small danger" data-del>Remove admin</button>`}</div></div>`).join("");
  $$("#admList .file-row").forEach((row) => { const d = $("[data-del]", row); if (d) d.onclick = async () => {
    if (!confirm("Remove this admin?")) return;
    await sb.from("floriqa_members").delete().eq("user_id", row.dataset.id); loadAdmins();
  }; });
}

boot();


// =============== STORAGE (Settings) ===============
const BUCKET_LABEL = { "floriqa-public": "Floriqa · artist pages (photos, tracks, videos)", "floriqa-room": "Floriqa · rooms", "floriqa-presskit": "Floriqa · press kits", "floriqa-contracts": "Floriqa · contracts", "egoshot-sounds": "EgoShot · sounds", "theme-thumbnails": "Paradisme · images" };
const mb = (b) => b >= 1073741824 ? (b / 1073741824).toFixed(2) + " GB" : (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + " MB";
async function loadStorage() {
  let box = $("#storageBox");
  if (!box) { box = document.createElement("div"); box.id = "storageBox"; box.className = "card"; box.style.marginTop = "1.2rem"; $("#account").appendChild(box); }
  box.innerHTML = `<h3>Storage</h3><p class="muted">Loading…</p>`;
  const { data: u, error } = await sb.rpc("floriqa_storage_usage");
  if (error || !u) { box.innerHTML = `<h3>Storage</h3><p class="muted">Not available for this account.</p>`; return; }
  const bar = (used, lim) => { const p = Math.min(100, used / lim * 100); return `<div class="st-bar ${p > 90 ? "crit" : p > 70 ? "warn" : ""}"><i style="width:${Math.max(p, 1)}%"></i></div>`; };
  const pct = (a, b) => Math.round(a / b * 100);
  box.innerHTML = `
    <div class="toolbar" style="margin-bottom:.4rem"><h3 class="grow">Storage — Supabase</h3><button class="btn small" id="stRefresh">Refresh</button></div>
    <p class="muted" style="margin-bottom:1rem">Free Supabase plan, shared by Floriqa, EgoShot and Paradisme (contracts, booking files, artist pages, rooms — press kits are on OVH above). Files above 50 MB can't be uploaded here: use SwissTransfer links in rooms.</p>
    <div style="margin-bottom:1rem"><b>Files</b> — ${mb(u.storage_bytes)} of ${mb(u.storage_limit)} (${pct(u.storage_bytes, u.storage_limit)} %) · ${mb(Math.max(0, u.storage_limit - u.storage_bytes))} left${bar(u.storage_bytes, u.storage_limit)}</div>
    <div style="margin-bottom:1.2rem"><b>Database</b> — ${mb(u.db_bytes)} of ${mb(u.db_limit)} (${pct(u.db_bytes, u.db_limit)} %)${bar(u.db_bytes, u.db_limit)}</div>
    <h4 style="margin-bottom:.4rem">By space</h4>
    <table class="st-table"><tr><th>Space</th><th>Files</th><th>Size</th></tr>${(u.buckets || []).map((b) => `<tr><td>${esc(BUCKET_LABEL[b.bucket] || b.bucket)}</td><td>${b.files}</td><td>${mb(b.bytes)}</td></tr>`).join("")}</table>
    ${(u.largest || []).length ? `<h4 style="margin:1.2rem 0 .4rem">Largest Floriqa files</h4>
    <table class="st-table">${u.largest.map((f) => `<tr><td>${esc((f.name || "").split("/").pop().replace(/^[0-9a-f-]{36}-|^\d{10,}-/, ""))} <span class="muted">· ${esc(BUCKET_LABEL[f.bucket] || f.bucket)}</span></td><td>${mb(f.bytes || 0)}</td></tr>`).join("")}</table>` : ""}`;
  $("#stRefresh").onclick = loadStorage;
  loadOvhStorage(box);
}
// stockage des press kits chez OVH (Object Storage, Gravelines) : espace utilisé, coût estimé, crédit prépayé
const OVH_PK = { perGbMonthDT: 0.0071 * 3.38, creditDT: 35, bought: "2026-12-13", expires: "2028-01-13" };
async function loadOvhStorage(box) {
  const el = document.createElement("div"); el.className = "ovh-st"; box.prepend(el);
  el.innerHTML = `<h3>Press kits — OVH storage</h3><p class="muted">Loading…</p>`;
  let u; try { const r = await sb.functions.invoke("floriqa-pk", { body: { action: "usage" } }); if (r.error) throw r.error; u = r.data; } catch { el.innerHTML = `<h3>Press kits — OVH storage</h3><p class="muted">Could not reach the OVH storage.</p>`; return; }
  u = { bytes: 0, files: 0, ...u }; const gb = u.bytes / 1073741824, month = gb * OVH_PK.perGbMonthDT;
  const day = (d) => new Date(d + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const left = Math.max(0, (new Date(OVH_PK.expires) - new Date()) / (30.44 * 86400000)), covers = month > 0 ? OVH_PK.creditDT / month : Infinity;
  const dt = (x) => x < 0.01 ? "< 0.01 DT" : x.toFixed(x < 10 ? 2 : 0) + " DT";
  const rows = Object.entries(u.byArtist || {}).sort((a, b) => b[1] - a[1]).map(([id, n]) => `<tr><td>${esc(artists.find((x) => x.id === id)?.name || (id === "selftest" ? "Test files" : id))}</td><td>${mb(n)}</td></tr>`).join("");
  el.innerHTML = `
    <h3 style="margin-bottom:.3rem">Press kits — OVH storage</h3>
    <p class="muted" style="margin-bottom:.8rem">OVH Object Storage, Gravelines (France), One Zone · container <b>floriqa-presskits</b>. No size limit: you pay only for what is stored (5 GB max per file). Downloads by promoters are free.</p>
    <div class="ovh-kpi">
      <div><b>${mb(u.bytes)}</b><span>used · ${u.files} file${u.files === 1 ? "" : "s"}</span></div>
      <div><b>∞</b><span>space available</span></div>
      <div><b>≈ ${dt(month)}</b><span>per month (excl. VAT)</span></div>
      <div><b>${OVH_PK.creditDT} DT</b><span>prepaid credit · until ${day(OVH_PK.expires)}</span></div>
    </div>
    <p style="margin:.7rem 0 0;font-size:.9rem">${covers >= left ? `✓ At this size, the credit easily covers the period until ${day(OVH_PK.expires)} (unused credit is lost after that date).` : `⚠️ At this size, the credit lasts about <b>${Math.floor(covers)} months</b> — add credit in OVH (Public Cloud → your project → Buy cloud credit) before it runs out.`}</p>
    ${rows ? `<h4 style="margin:1rem 0 .4rem">By artist</h4><table class="st-table"><tr><th>Artist</th><th>Size</th></tr>${rows}</table>` : ""}
    <div id="pvBox"></div>
    <hr class="sep">`;
  drawPreviewsBox($("#pvBox", el));
}

// versions légères des vidéos (720p) : lues dans l'aperçu sans attente ; le bouton Download donne toujours l'original
async function drawPreviewsBox(box) {
  const { data: vids } = await sb.from("floriqa_presskit_files").select("id, artist_id, name, preview_path").like("storage_path", "ovh/%").or("name.ilike.%.mp4,name.ilike.%.mov,name.ilike.%.m4v");
  const all = vids || [], done = all.filter((v) => v.preview_path).length;
  box.innerHTML = `<h4 style="margin:1rem 0 .4rem">Light video previews</h4>
    <p class="muted" style="margin:0 0 .6rem">${done} / ${all.length} videos have a light version (720p) for smooth viewing. Downloads always give the original file.</p>
    <label class="btn small">Add light previews<input type="file" accept="video/mp4" multiple hidden></label> <span class="muted pv-st"></span>`;
  $("input", box).onchange = async (e) => {
    const files = [...e.target.files], st = $(".pv-st", box); let ok = 0, skip = 0;
    for (const [k, f] of files.entries()) {
      const id = f.name.replace(/\.mp4$/i, ""), v = all.find((x) => x.id === id);
      if (!v) { skip++; continue; }
      st.textContent = `Sending ${k + 1} / ${files.length}…`;
      const path = `ovh/${v.artist_id}/previews/${v.id}.mp4`;
      const { error } = await PKS.upload(path, f, { contentType: "video/mp4", onProgress: (n) => (st.textContent = `Sending ${k + 1} / ${files.length} · ${Math.round(n / f.size * 100)}%`) });
      if (!error && !(await sb.from("floriqa_presskit_files").update({ preview_path: path }).eq("id", v.id)).error) ok++;
    }
    toast(`${ok} light preview${ok === 1 ? "" : "s"} added${skip ? ` · ${skip} file(s) ignored` : ""}.`);
    drawPreviewsBox(box);
  };
}

// ---------- réponse au promoteur : « Hello <promoteur>, » … « <agent> / Floriqa » (modifiable) ----------
function replyGreet(b) { return `Hello ${(b.promoter || "").trim() || "there"},`; }
// la signature n'est plus dans le texte : elle est ajoutée à l'envoi, impossible à retirer (agence : « Floriqa Agency » ; agent : son nom puis « Floriqa Agency »)
function replySign() { return ""; }
function mailSign() { return me?.is_super || !me?.display_name ? "Floriqa Agency" : `${me.display_name}\nFloriqa Agency`; }
function replyTemplate(b) { return `${replyGreet(b)}\n\n\n`; }
// la réponse est vue comme : « Hello … », des paragraphes séparés par une ligne vide, la signature
const REPLY_SPLIT = /^(- |Les conditions proposées pour |The conditions offered for |Concernant le cachet|Regarding the fee|Concernant la performance proposée|Regarding the performance proposed|Concernant le B2B|Regarding the B2B|Concernant l'horaire de la performance|Regarding the set time|Concernant la durée de la performance|Regarding the duration)/;
function replyParse(ta) {
  const v = ta.value, g = ta.dataset.greet || "", sg = ta.dataset.sign || "";
  const greet = g && v.trimStart().startsWith(g) ? g : "", rest = greet ? v.trimStart().slice(g.length) : v;
  const t = rest.replace(/\s+$/, ""), sign = sg && t.endsWith(sg) ? sg : "", mid = sign ? t.slice(0, -sg.length) : t;
  const blocks = [];
  mid.split(/\n[ \t]*\n/).forEach((p) => {
    let cur = [];
    p.split("\n").forEach((l) => { if (REPLY_SPLIT.test(l.trim()) && cur.join("").trim()) { blocks.push(cur.join("\n").trim()); cur = []; } cur.push(l); });
    if (cur.join("").trim()) blocks.push(cur.join("\n").trim());
  });
  return { greet, blocks, sign };
}
function replyWrite(ta, { greet, blocks, sign }) {
  const parts = [greet, ...blocks, sign].filter(Boolean);
  ta.value = blocks.length ? parts.join("\n\n") : greet && sign ? `${greet}\n\n\n\n${sign}` : parts.join("\n\n");
  ta.dispatchEvent(new Event("input", { bubbles: true }));
}
// ajoute un paragraphe avant la signature ; o.replace (expression) : remplace le(s) paragraphe(s) déjà là sur le même sujet
function replyInsert(text, o = {}) {
  const ta = $("#msgForm textarea[name=body]"); if (!ta) return false;
  const r = replyParse(ta), hit = o.replace ? r.blocks.map((x, i) => o.replace.test(x) ? i : -1).filter((i) => i >= 0) : [];
  if (hit.length) { r.blocks[hit[0]] = text; r.blocks = r.blocks.filter((x, i) => !hit.slice(1).includes(i)); }
  else r.blocks.push(text);
  replyWrite(ta, r);
  return true;
}
function replyRemove(re) { const ta = $("#msgForm textarea[name=body]"); if (!ta) return false; const r = replyParse(ta), n = r.blocks.length; r.blocks = r.blocks.filter((x) => !re.test(x)); if (r.blocks.length !== n) replyWrite(ta, r); return true; }
window.replyBlocks = () => { const ta = $("#msgForm textarea[name=body]"); return ta ? replyParse(ta).blocks : []; };
// « pancartes » sous la réponse : un paragraphe par carte, on les glisse pour changer l'ordre
function replyCards(ta, box) {
  const draw = () => {
    const r = replyParse(ta);
    box.hidden = r.blocks.length < 2;
    box.innerHTML = r.blocks.length < 2 ? "" : `<div class="rp-hint muted">Drag the cards to reorder your message</div>` + r.blocks.map((x, i) =>
      `<div class="rp-card" data-i="${i}"><span class="rp-grip" title="Drag to move">⠿</span><span class="rp-txt">${esc(x)}</span><button type="button" class="rp-x" title="Remove from the reply">×</button></div>`).join("");
  };
  box.addEventListener("click", (e) => { const x = e.target.closest(".rp-x"); if (!x) return;
    const r = replyParse(ta); r.blocks.splice(+x.parentElement.dataset.i, 1); replyWrite(ta, r); });
  box.addEventListener("pointerdown", (e) => {
    const card = e.target.closest(".rp-card"); if (!card || e.target.closest(".rp-x")) return;
    if (e.pointerType !== "mouse" && !e.target.closest(".rp-grip")) return;
    e.preventDefault(); card.classList.add("drag");
    const sy = e.clientY, t0 = card.offsetTop; let moved = false;
    const mv = (ev) => {
      moved = true;
      const after = [...box.querySelectorAll(".rp-card:not(.drag)")].find((c) => { const r = c.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; });
      if (after) { if (card.nextElementSibling !== after) box.insertBefore(card, after); } else if (box.lastElementChild !== card) box.appendChild(card);
      card.style.transform = `translateY(${ev.clientY - sy - (card.offsetTop - t0)}px)`;
    };
    const up = () => {
      removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
      card.classList.remove("drag"); card.style.transform = "";
      if (!moved) return;
      const r = replyParse(ta), order = [...box.querySelectorAll(".rp-card")].map((c) => +c.dataset.i);
      r.blocks = order.map((i) => r.blocks[i]).filter((x) => x != null); replyWrite(ta, r);
    };
    addEventListener("pointermove", mv); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  });
  ta.addEventListener("input", draw); draw();
}

// glisser-déposer pour changer l'ordre des dossiers (l'ordre est enregistré et vu partout, aussi par les promoteurs)
function pkFolderReorder(box, folders) {
  $$(".pks-grid", box).forEach((grid) => pkGridReorder(grid, folders));
}
function pkGridReorder(grid, folders) {
  grid.querySelectorAll(".pks-folder[data-drop]").forEach((tile) => tile.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest("button")) return;
    const sx = e.clientX, sy = e.clientY; let on = false;
    const mv = (ev) => {
      if (!on) { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return; on = true; tile.classList.add("drag"); }
      ev.preventDefault();
      tile.style.transform = "";
      const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(".pks-folder[data-drop]");
      if (over && over !== tile && over.parentNode === grid) {
        const r = over.getBoundingClientRect(), afterIt = ev.clientX > r.left + r.width / 2;
        grid.insertBefore(tile, afterIt ? over.nextElementSibling : over);
      }
      const r1 = tile.getBoundingClientRect();
      tile.style.transform = `translate(${ev.clientX - (r1.left + r1.width / 2)}px, ${ev.clientY - (r1.top + r1.height / 2)}px)`;
    };
    const up = async () => {
      removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
      if (!on) return;
      tile.classList.remove("drag"); tile.style.transform = "";
      grid.addEventListener("click", (c) => { c.stopPropagation(); c.preventDefault(); }, { capture: true, once: true }); // pas d'ouverture du dossier en le lâchant
      const ids = [...grid.querySelectorAll(".pks-folder[data-drop]")].map((t) => t.dataset.drop);
      const slots = ids.map((id) => folders.find((f) => f.id === id)?.sort ?? 0).sort((x, y) => x - y).map((v, i, arr) => i && v <= arr[i - 1] ? arr[i - 1] + 1 : v);
      const changed = ids.map((id, i) => ({ id, sort: slots[i] })).filter(({ id, sort }) => folders.find((f) => f.id === id)?.sort !== sort);
      changed.forEach(({ id, sort }) => { const f = folders.find((x) => x.id === id); if (f) f.sort = sort; });
      folders.sort((x, y) => x.sort - y.sort);
      const res = await Promise.all(changed.map(({ id, sort }) => sb.from("floriqa_presskit_folders").update({ sort }).eq("id", id)));
      if (res.some((r) => r.error)) toast("Could not save the new order.", "err"); else if (changed.length) toast("Folder order saved.");
    };
    addEventListener("pointermove", mv, { passive: false }); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  }));
}

// message prévu en haut de la page privée du press kit (anglais + français)
function pkDefaultMsg(name) {
  return `This press kit is shared with you for your event only. Photos and videos of ${name} may only be used to promote the event in which ${name} performs, and only while your booking contract is active. Any other use is forbidden.

Ce press kit vous est transmis uniquement pour votre événement. Les photos et vidéos de ${name} ne peuvent être utilisées que pour la promotion de l'événement auquel ${name} participe, et seulement pendant la durée de votre contrat de booking. Toute autre utilisation est interdite.`;
}

// ---------- press kit : espace « studio » (comme le Studio de Quiet Sense) ----------
// racine : un dossier = une vignette ; dossier ouvert : les fichiers en grille, sélection, déplacer / télécharger / supprimer
const pkCur = {}, pkPick = new Set();
const PK_ACCEPT = "image/*,video/*,audio/*,.pdf,.doc,.docx,.ppt,.pptx,.key,.zip";
// renomme le fichier lui-même sur le serveur (et partout où il est utilisé) ; l'extension ne change pas
// noms automatiques d'un dossier : « code » + 1, 2, 3… Un trou est repris par les derniers numéros ; un fichier renommé à la main garde son nom
const pkCode = (v) => { const c = String(v || "").replace(/[\/:]+/g, ".").replace(/[\\*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80).trim(); return c ? (/[-_.]$/.test(c) ? c : c + "-") : null; };
const pkExt = (n) => (/\.[A-Za-z0-9]{1,5}$/.exec(n) || [""])[0], pkBase = (n) => n.slice(0, n.length - pkExt(n).length);
const pkNum = (code, x) => { const b = pkBase(x.name); return b.startsWith(code) && /^[1-9]\d*$/.test(b.slice(code.length)) ? +b.slice(code.length) : 0; };
function pkPlan(code, files) {
  const num = (x) => pkNum(code, x);
  const taken = new Set(files.filter((x) => x.custom_name).map(num).filter(Boolean)), auto = files.filter((x) => !x.custom_name), slots = [];
  for (let n = 1; slots.length < auto.length; n++) if (!taken.has(n)) slots.push(n);
  const free = new Set(slots), late = [];
  for (const x of auto) { const n = num(x); if (n && free.has(n)) free.delete(n); else late.push(x); }
  late.sort((x, y) => (num(x) || Infinity) - (num(y) || Infinity) || x.sort - y.sort || x.name.localeCompare(y.name, undefined, { numeric: true }));
  return [...free].map((n, i) => ({ x: late[i], name: code + n + pkExt(late[i].name) }));
}
const pkNaming = new Set(), pkNameBad = new Set();
async function pkAutoNames(a, files, redraw) {
  if (pkNaming.has(a.id)) return; pkNaming.add(a.id); let w = null;
  const run = async () => {
    while (Floriqa.uploads?.busy()) await new Promise((r) => setTimeout(r, 3000)); // les envois d'abord
    for (let turn = 0; turn < 5; turn++) {
      const [{ data: fo }, { data: fi }] = await Promise.all([sb.from("floriqa_presskit_folders").select("id, name, code").eq("artist_id", a.id).not("code", "is", null), sb.from("floriqa_presskit_files").select("id, name, storage_path, folder_id, custom_name, sort").eq("artist_id", a.id)]);
      const todo = (fo || []).flatMap((f) => pkPlan(f.code, (fi || []).filter((x) => x.folder_id === f.id))).filter((t) => t.x.storage_path.startsWith("ovh/") && !pkNameBad.has(t.x.id));
      if (!todo.length) { // affichage dans l'ordre des numéros, partout
        const mv = (fo || []).flatMap((f) => (fi || []).filter((x) => x.folder_id === f.id).map((x) => [x, pkNum(f.code, x)])).filter(([x, n]) => n && x.sort !== n); if (!mv.length) return;
        await Promise.all(mv.map(([x, n]) => sb.from("floriqa_presskit_files").update({ sort: n }).eq("id", x.id)));
        mv.forEach(([x, n]) => { const l = files.find((y) => y.id === x.id); if (l) l.sort = n; }); files.sort((x, y) => x.sort - y.sort || x.name.localeCompare(y.name)); return redraw();
      }
      if (!w) { w = document.createElement("div"); w.className = "up-panel"; w.innerHTML = `<div class="up-h"><b>Renaming the files</b><span class="up-pct"></span></div><div class="up-bar"><i></i></div><div class="up-line muted"></div><p class="up-warn">If you leave, it continues the next time you open this press kit.</p>`; Floriqa.dock(w, "names"); }
      let done = 0; const q = [...todo], show = (t) => { $(".up-pct", w).textContent = `${done} / ${todo.length}`; $(".up-bar i", w).style.width = done / todo.length * 100 + "%"; if (t) $(".up-line", w).textContent = t; }; show();
      const lane = async () => { while (q.length) { const t = q.shift(); show(`${t.x.name} → ${t.name}`);
        const { data, error } = await sb.functions.invoke("floriqa-pkup", { body: { action: "rename", path: t.x.storage_path, id: t.x.id, name: t.name } });
        if (error || !data?.ok) { pkNameBad.add(t.x.id); console.warn("rename", t.x.name, data?.error || error); } else { const l = files.find((y) => y.id === t.x.id); if (l) { l.name = data.name; l.storage_path = data.path; } }
        done++; show(); } };
      await Promise.all([lane(), lane(), lane()]); redraw();
    }
  };
  try { navigator.locks ? await navigator.locks.request("floriqa-names-" + a.id, run) : await run(); } catch (e) { console.warn("names", e); }
  finally { w?.remove(); pkNaming.delete(a.id); }
  const bad = files.filter((x) => pkNameBad.has(x.id)).length; if (w && bad) toast(`${bad} file${bad > 1 ? "s" : ""} could not be renamed. Refresh the page to try again.`, "err"); else if (w) toast("Files renamed.");
}
async function renamePk(x, refresh, code) {
  const ext = (/\.[A-Za-z0-9]{1,5}$/.exec(x.name) || [""])[0], base = x.name.slice(0, x.name.length - ext.length);
  let n = await Floriqa.promptBox({ title: "Rename the file", text: `The file itself is renamed: promoters download it with this name.${ext ? ` It stays a <b>${esc(ext)}</b> file.` : ""}${code ? ` It keeps this name whatever the folder's numbering. Leave it empty to go back to the automatic name.` : ""}`, label: "File name", value: base, ok: "Rename", required: !code });
  if (n == null) return; n = n.trim(); if (ext && n.toLowerCase().endsWith(ext.toLowerCase())) n = n.slice(0, -ext.length).trim();
  const own = (v) => sb.from("floriqa_presskit_files").update({ custom_name: v }).eq("id", x.id);
  if (!n) { if (x.custom_name) { const { error } = await own(false); if (error) return toast("Error: " + error.message, "err"); refresh(); } return; }
  if (n === base) return;
  toast("Renaming…"); const was = !!x.custom_name; await own(true); // nom choisi à la main : le numérotage n'y touche plus
  const { data, error } = await sb.functions.invoke("floriqa-pkup", { body: { action: "rename", path: x.storage_path, id: x.id, name: n + ext } });
  if (error || !data?.ok) { let m = data?.error; try { m ||= (await error.context.json()).error; } catch {} await own(was); return toast("Could not rename: " + (m || error?.message || "error"), "err"); }
  toast(`Renamed: ${data.name}`); refresh();
}
function mountPkStudio(a, folders, files, refresh) {
  const box = $("#pkStudio"); if (!box) return;
  Floriqa.pkLightAll(sb, files, (f) => { // la vignette affichée passe sur la petite version
    const img = box.querySelector(`.pks-item[data-id="${f.id}"] img`); if (!img) return;
    PKS.createSignedUrl(f.thumb_path, 3600).then(({ data }) => { if (data?.signedUrl) img.src = data.signedUrl; });
  });
  const loose = files.filter((x) => !x.folder_id);
  let cur = pkCur[a.id] || null;
  if (cur && cur !== "none" && !folders.some((f) => f.id === cur)) cur = null;
  if (cur === "none" && !loose.length) cur = null;
  const count = (id) => id === "none" ? loose.length : files.filter((x) => x.folder_id === id).length;
  const draw = () => {
    pkCur[a.id] = cur;
    const fo = folders.find((f) => f.id === cur), list = cur === "none" ? loose : cur ? files.filter((x) => x.folder_id === cur) : [];
    [...pkPick].forEach((id) => { if (!list.some((x) => x.id === id)) pkPick.delete(id); });
    const n = pkPick.size;
    box.innerHTML = `<div class="pks-head"><h4>Private files</h4><span class="muted">What promoters download with their private link (empty folders are not shown to them).</span></div>
      ${Floriqa.pkCrumbs(cur ? (fo ? `${Floriqa.pkFolderIcon(fo.name)} ${fo.name}` : "🗂️ Not in a folder") : "",
        cur ? `<label class="btn small primary">＋ Add files<input type="file" multiple hidden data-add accept="${PK_ACCEPT}"></label>`
          : `<button class="btn small" type="button" data-fnew>＋ New folder</button><label class="btn small">📁 Import a folder from your computer<input type="file" data-dir webkitdirectory multiple hidden></label>`)}
      ${fo ? `<form class="pks-code" data-code><label for="pksCode">Name of the files in this folder</label><input id="pksCode" type="text" maxlength="80" value="${esc(fo.code || "")}" placeholder="e.g. ${esc(`${a.name} Video 16.9-`)}"><button class="btn small primary" type="submit">Apply</button><span class="muted" data-codex></span></form>` : ""}
      ${cur && list.length ? `<div class="pks-bar"><span><b>${n}</b> selected · <a href="#" data-all>${n === list.length ? "Unselect all" : "Select all"}</a></span><span class="grow"></span>
        <button class="btn small" type="button" data-bmove ${n ? "" : "disabled"}>📁 Move</button><button class="btn small" type="button" data-bdl ${n ? "" : "disabled"}>⤓ Download</button><button class="btn small danger" type="button" data-bdel ${n ? "" : "disabled"}>Delete</button></div>` : ""}
      ${!cur ? (() => { // deux blocs : 1 · press kit (lien press kit), 2 · documents légaux (lien documents légaux)
        const tile = (f) => Floriqa.pkFolderTile(f, count(f.id), { acts: f.id !== "none" });
        const pkF = [...folders.filter((f) => !f.legal), ...(loose.length ? [{ id: "none", name: "Not in a folder" }] : [])], lgF = folders.filter((f) => f.legal);
        return `<h4 class="pks-block">1 · Press kit</h4><div class="pks-grid">${pkF.map(tile).join("") || `<p class="muted pks-empty">No folder yet.</p>`}</div>
          <h4 class="pks-block">2 · Legal documents</h4><div class="pks-grid">${lgF.map(tile).join("") || `<p class="muted pks-empty">No folder yet.</p>`}</div>`;
      })() : `<div class="pks-grid" ${cur !== "none" ? `data-drop="${cur}"` : ""}>
        ${list.map((x) => `<div class="pks-item ${pkPick.has(x.id) ? "on" : ""}" data-id="${x.id}" title="Click to open">
            <div class="pks-prev">${Floriqa.pkPrev(x)}</div><div class="pks-nrow"><div class="pks-name" title="${esc(x.name)}">${esc(x.name)}</div><button type="button" class="pks-ren" data-ren title="Rename the file" aria-label="Rename ${esc(x.name)}">✎</button></div><div class="muted pks-size">${fmtSize(x.size_bytes)}${fo?.code && x.custom_name ? " · own name" : ""}</div>${fo?.legal ? lgTools(x) : ""}
            <button class="pks-pick" type="button" data-pick title="Select">${pkPick.has(x.id) ? "✓" : ""}</button></div>`).join("")
          + (cur !== "none" ? `<label class="pks-drop"><b>＋</b>Drop photos, videos or music here<u>or choose files</u><input type="file" multiple hidden data-add accept="${PK_ACCEPT}"></label>` : list.length ? "" : `<p class="muted pks-empty">Empty.</p>`)}
      </div>`}`;
    signThumbs(box); wire(list);
  };
  // documents juridiques : zones masquées, consultation seule, date d'expiration
  const redraw = () => { if (box.isConnected && !box.contains(document.activeElement?.closest?.("input[type=text], input[type=date]"))) draw(); };
  const lgTools = (x) => { const e = Floriqa.expiryState(x.expires_on), n = (x.mask || []).length;
    return `<div class="pks-lg">
      <button type="button" class="lg-b ${n ? "on" : ""}" data-lgmask title="Black out details the promoter does not need">▦ ${n ? `${n} hidden` : "Hide zones"}</button>
      <button type="button" class="lg-b ${x.view_only ? "on" : ""}" data-lgview title="${x.view_only ? "The promoter can only look at it (no download)" : "The promoter can download a watermarked copy (3 times max)"}">${x.view_only ? "👁 View only" : "⤓ Download ok"}</button>
      <label class="lg-exp ${e?.cls || ""}" title="Expiry date of the document">📅 <input type="date" data-lgexp value="${esc(x.expires_on || "")}">${e && e.cls !== "exp-ok" ? `<b>${e.txt}</b>` : ""}</label></div>`; };
  const go = (id) => { cur = id || null; pkPick.clear(); draw(); };
  const wire = (list) => {
    $$(".pks-lg", box).forEach((z) => { const x = list.find((y) => y.id === z.closest(".pks-item").dataset.id); z.onclick = (e) => e.stopPropagation();
      $("[data-lgmask]", z).onclick = async () => { if (await Floriqa.maskEditor(sb, x)) draw(); };
      $("[data-lgview]", z).onclick = async () => { const { error } = await sb.from("floriqa_presskit_files").update({ view_only: !x.view_only }).eq("id", x.id); if (error) return toast("Error: " + error.message, "err"); x.view_only = !x.view_only; toast(x.view_only ? "View only: promoters can look at it but not download it." : "Promoters can download a watermarked copy."); draw(); };
      $("[data-lgexp]", z).onchange = async (e) => { const v = e.target.value || null; const { error } = await sb.from("floriqa_presskit_files").update({ expires_on: v }).eq("id", x.id); if (error) return toast("Error: " + error.message, "err"); x.expires_on = v; toast(v ? `Expiry date saved: ${Floriqa.fmtDay(v)}.` : "Expiry date removed."); draw(); };
    });
    const cf = $("[data-code]", box); if (cf) {
      const inp = $("input", cf), fo = folders.find((f) => f.id === cur), ex = () => { const c = pkCode(inp.value), e = pkExt(list[0]?.name || ""); $("[data-codex]", cf).textContent = c ? `${c}1${e}, ${c}2${e}, ${c}3${e}…` : "Empty: the files keep their names."; };
      inp.oninput = ex; ex();
      cf.onsubmit = async (e) => { e.preventDefault(); const c = pkCode(inp.value), n = c ? pkPlan(c, list).length : 0;
        if (n && !confirm(`Rename ${n} file${n > 1 ? "s" : ""} of "${fo.name}" to ${c}1, ${c}2…?\n\nFiles you renamed yourself keep their name.`)) return;
        const { error } = await sb.from("floriqa_presskit_folders").update({ code: c }).eq("id", fo.id); if (error) return toast("Error: " + error.message, "err");
        fo.code = c; list.forEach((x) => pkNameBad.delete(x.id)); draw(); if (!n) toast(c ? "Saved." : "No automatic name for this folder any more."); pkAutoNames(a, files, redraw); };
    }
    $("[data-crumb]", box).onclick = () => go(null);
    $$(".pks-folder", box).forEach((el) => el.onclick = async (e) => {
      const f = folders.find((x) => x.id === el.dataset.folder);
      if (e.target.closest("[data-fren]")) {
        const name = await Floriqa.promptBox({ title: "Rename the folder", label: "Folder name", value: f.name, ok: "Rename", required: true }); if (!name || !name.trim()) return;
        await sb.from("floriqa_presskit_folders").update({ name: name.trim().slice(0, 120) }).eq("id", f.id); return refresh();
      }
      if (e.target.closest("[data-fdel]")) {
        const inF = files.filter((x) => x.folder_id === f.id);
        if (!confirm(`Delete the folder "${f.name}"${inF.length ? ` and its ${inF.length} file(s)` : ""}? This cannot be undone.`)) return;
        if (inF.length) { await PKS.remove(inF.flatMap((x) => [x.storage_path, x.preview_path, x.thumb_path].filter(Boolean))); await sb.from("floriqa_presskit_files").delete().in("id", inF.map((x) => x.id)); }
        await sb.from("floriqa_presskit_folders").delete().eq("id", f.id); toast("Folder deleted."); return refresh();
      }
      go(el.dataset.folder);
    });
    if (!cur) pkFolderReorder(box, folders);
    if ($("[data-fnew]", box)) $("[data-fnew]", box).onclick = async () => {
      const name = await Floriqa.promptBox({ title: "New folder", label: "Folder name", placeholder: "e.g. Live photos 2026", ok: "Create", required: true }); if (!name || !name.trim()) return;
      const { error } = await sb.from("floriqa_presskit_folders").insert({ artist_id: a.id, name: name.trim().slice(0, 120), sort: (folders.at(-1)?.sort || 0) + 1 });
      if (error) return toast("Error: " + error.message, "err"); toast("Folder created."); refresh();
    };
    if ($("[data-dir]", box)) $("[data-dir]", box).onchange = async (e) => {
      const fl = [...e.target.files].filter((f) => !f.name.startsWith(".") && f.size > 0); e.target.value = ""; if (!fl.length) return;
      // chaque fichier est rangé dans le bon dossier du press kit (photos, vidéos 9:16 / 16:9, musique, sets, documents…)
      const sorting = document.createElement("div"); sorting.className = "up-panel"; sorting.innerHTML = `<div class="up-h"><b>Reading ${fl.length} files…</b></div><div class="up-line muted">Sorting them into the right folders.</div>`; document.body.appendChild(sorting);
      const plan = await Promise.all(fl.map(async (f) => ({ f, to: await pkGuessFolder(f, folders) })));
      sorting.remove();
      const big = plan.filter((x) => x.f.size > Floriqa.PK_MAX), ok = plan.filter((x) => x.f.size <= Floriqa.PK_MAX);
      const by = {}; ok.forEach((x) => (by[x.to] ||= []).push(x.f));
      const w = document.createElement("div"); w.className = "confirm-overlay"; w.style.alignItems = "flex-start"; w.style.overflow = "auto";
      w.innerHTML = `<div class="card confirm-box" style="width:min(620px,100%);margin:2rem auto"><h3>Import into ${esc(a.name)}'s press kit</h3>
        <p class="muted" style="margin:.4rem 0 .8rem">Each file goes to the folder below (sorted by its name, its folder on your computer and, for videos, its format).</p>
        ${Object.entries(by).map(([to, g]) => `<div class="pp-perf"><b>${Floriqa.pkFolderIcon(to)} ${esc(to)}</b> <span class="muted">· ${g.length} file${g.length > 1 ? "s" : ""}, ${fmtSize(g.reduce((t, f) => t + f.size, 0))}</span>
          <div class="muted" style="font-size:.8rem;margin:.2rem 0 .5rem">${g.map((f) => esc(f.name)).join(", ")}</div></div>`).join("")}
        ${big.length ? `<p style="color:#b5651d;margin-top:.6rem"><b>Not imported — larger than 5 GB (${big.length}):</b> ${big.map((x) => esc(x.f.name)).join(", ")}</p>` : ""}
        <div class="toolbar" style="justify-content:flex-end;margin-top:1rem"><button class="btn" data-no>Cancel</button><button class="btn primary" data-yes ${ok.length ? "" : "disabled"}>Import ${ok.length} file${ok.length > 1 ? "s" : ""}</button></div></div>`;
      document.body.appendChild(w);
      const go = await new Promise((r) => { $("[data-no]", w).onclick = () => r(false); $("[data-yes]", w).onclick = () => r(true); });
      w.remove(); if (!go) return;
      let sort = folders.at(-1)?.sort || 0; const items = [];
      for (const [name, g] of Object.entries(by)) {
        let f = folders.find((x) => x.name.toLowerCase() === name.toLowerCase());
        if (!f) { const { data, error } = await sb.from("floriqa_presskit_folders").insert({ artist_id: a.id, name: name.slice(0, 120), sort: ++sort }).select().single(); if (error) { toast("Error: " + error.message, "err"); continue; } f = data; folders.push(f); }
        g.forEach((file) => items.push({ file, folderId: f.id }));
      }
      // petits fichiers d'abord : les photos apparaissent vite, les grosses vidéos suivent
      items.sort((x, y) => x.file.size - y.file.size);
      await uploadPkItems(a, items);
      refresh();
    };
    $$("[data-add]", box).forEach((inp) => inp.onchange = async () => { const fl = [...inp.files]; inp.value = ""; if (fl.length) { await uploadPk(a, fl, cur === "none" ? null : cur); refresh(); } });
    // fichiers de l'ordinateur déposés sur un dossier (racine) ou dans le dossier ouvert
    $$("[data-drop]", box).forEach((z) => {
      z.ondragover = (e) => { if (![...e.dataTransfer.types].includes("Files")) return; e.preventDefault(); z.classList.add("over"); };
      z.ondragleave = (e) => { if (!z.contains(e.relatedTarget)) z.classList.remove("over"); };
      z.ondrop = async (e) => { e.preventDefault(); z.classList.remove("over"); const fl = [...e.dataTransfer.files].filter((f) => f.size > 0 && !f.name.startsWith(".")); if (fl.length) { await uploadPk(a, fl, z.dataset.drop); refresh(); } };
    });
    $$(".pks-item", box).forEach((el) => el.onclick = async (e) => {
      const x = list.find((y) => y.id === el.dataset.id);
      // la case en haut à droite sélectionne ; un clic ailleurs sur la vignette ouvre l'aperçu (précédent / suivant)
      if (e.target.closest("[data-ren]")) return renamePk(x, refresh, folders.find((f) => f.id === cur)?.code);
      if (e.target.closest("[data-pick]")) { pkPick.has(x.id) ? pkPick.delete(x.id) : pkPick.add(x.id); draw(); return; }
      Floriqa.previewList(list, list.indexOf(x), async (f) => {
        const [{ data }, { data: dl }] = await Promise.all([PKS.createSignedUrl(f.preview_path || f.storage_path, 3600), PKS.createSignedUrl(f.storage_path, 3600, { download: f.name })]);
        return { url: data?.signedUrl, download: dl?.signedUrl };
      });
    });
    if ($("[data-all]", box)) $("[data-all]", box).onclick = (e) => { e.preventDefault(); if (pkPick.size === list.length) pkPick.clear(); else list.forEach((x) => pkPick.add(x.id)); draw(); };
    const picked = () => list.filter((x) => pkPick.has(x.id));
    if ($("[data-bdl]", box)) $("[data-bdl]", box).onclick = async () => {
      for (const x of picked()) {
        const { data } = await PKS.createSignedUrl(x.storage_path, 600, { download: x.name });
        if (data) { const l = document.createElement("a"); l.href = data.signedUrl; l.download = x.name; document.body.appendChild(l); l.click(); l.remove(); await new Promise((r) => setTimeout(r, 400)); }
      }
    };
    if ($("[data-bdel]", box)) $("[data-bdel]", box).onclick = async () => {
      const p = picked(); if (!confirm(`Delete ${p.length} file(s)? This cannot be undone.`)) return;
      await PKS.remove(p.flatMap((x) => [x.storage_path, x.preview_path, x.thumb_path].filter(Boolean))); await sb.from("floriqa_presskit_files").delete().in("id", p.map((x) => x.id));
      pkPick.clear(); toast(`${p.length} file(s) deleted.`); refresh();
    };
    if ($("[data-bmove]", box)) $("[data-bmove]", box).onclick = () => {
      const p = picked(), w = document.createElement("div"); w.className = "confirm-overlay";
      w.innerHTML = `<div class="card confirm-box"><h3>Move ${p.length} file(s) to…</h3><div class="pks-move">${folders.filter((f) => f.id !== cur).map((f) => `<button class="btn" type="button" data-to="${f.id}">${Floriqa.pkFolderIcon(f.name)} ${esc(f.name)}</button>`).join("")}</div>
        <div class="toolbar" style="justify-content:flex-end;margin-top:1rem"><button class="btn" data-no>Cancel</button></div></div>`;
      document.body.appendChild(w);
      $("[data-no]", w).onclick = () => w.remove(); w.onclick = (e) => { if (e.target === w) w.remove(); };
      $$("[data-to]", w).forEach((b) => b.onclick = async () => {
        const { error } = await sb.from("floriqa_presskit_files").update({ folder_id: b.dataset.to }).in("id", p.map((x) => x.id));
        w.remove(); if (error) return toast("Error: " + error.message, "err");
        pkPick.clear(); toast(`${p.length} file(s) moved.`); refresh();
      });
    };
  };
  draw();
  pkAutoNames(a, files, redraw);
}
