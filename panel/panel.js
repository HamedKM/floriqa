// Floriqa — Artists panel (bookings, artist page edit requests, rooms)
const { sb, esc, media, buildChrome, toast, fmtDate, fmtSize, mail, authFlow, accountSettings } = Floriqa;
buildChrome({ light: true });

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const MAX = 50 * 1024 * 1024;
const ROOM_BUCKET = "floriqa-room";
const PUB = "floriqa-public";
const safeName = (n) => n.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_").slice(-80);
const AUDIO = /\.(mp3|wav|aiff?|flac|m4a|ogg|aac)$/i;
const DAW = /\.(als|alp|logicx|flp|ptx|rpp|cpr|song|bwproject|zip|rar|7z)$/i;
const kindOf = (n) => (AUDIO.test(n) ? "audio" : DAW.test(n) ? "daw" : "other");
const KIND = { audio: "🎧 Audio", daw: "🎛️ Project", other: "📎 File" };

let pageEd = null; // modificateur de page ouvert
let me = null, user = null, artist = null; // artist = currently selected {id,name,kind,...}

// ---------- sign-in ----------
$("#logout").onclick = async () => { await sb.auth.signOut(); location.reload(); };

async function boot() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session || session.user.is_anonymous) {
    $("#auth").classList.remove("hidden"); $("#app").classList.add("hidden");
    return authFlow($("#auth"), { title: "Floriqa · Artists panel", onDone: boot });
  }
  if (await Floriqa.mfaNeeded()) { $("#auth").classList.remove("hidden"); $("#app").classList.add("hidden"); return Floriqa.mfaStep($("#auth"), { title: "Floriqa · Artists panel", onDone: boot }); }
  user = session.user;
  await sb.rpc("floriqa_claim_invite");
  const { data } = await sb.rpc("floriqa_whoami");
  me = data || { artists: [] };
  if (!me.artists.length) {
    $("#auth").classList.remove("hidden");
    $("#auth").innerHTML = `<h2>No access</h2><p class="muted" style="margin:.6rem 0 1rem">${esc(user.email)} is not linked to any Floriqa artist.${me.is_admin ? " As an admin, use the admin panel." : ""}</p>${me.is_admin ? `<a class="btn primary" href="../admin/">Go to the admin</a> ` : ""}<button class="btn" id="lo">Sign out</button>`;
    $("#lo").onclick = async () => { await sb.auth.signOut(); location.reload(); };
    return;
  }
  $("#auth").classList.add("hidden"); $("#app").classList.remove("hidden");
  const sw = $("#artistSwitch");
  sw.innerHTML = me.artists.map((a, i) => `<option value="${i}">${esc(a.name)}${a.kind === "team" ? " (team)" : ""}</option>`).join("");
  // une même adresse peut avoir plusieurs projets : ils sont tous là, en haut ; le dernier ouvert est retenu
  let last = ""; try { last = localStorage.getItem("flq-project") || ""; } catch {}
  sw.value = Math.max(0, me.artists.findIndex((a) => a.id === last));
  const bar = $("#projects"); bar.hidden = me.artists.length < 2;
  bar.innerHTML = `<span class="muted">My projects</span>` + me.artists.map((a, i) => `<button type="button" data-pj="${i}">${a.photo ? `<img src="${esc(media(a.photo))}" alt="">` : `<i>${esc((a.name || "?")[0])}</i>`}<b>${esc(a.name)}</b>${a.kind === "team" ? `<small>team</small>` : ""}</button>`).join("");
  $$("[data-pj]", bar).forEach((b) => b.onclick = () => {
    if (b.dataset.pj === sw.value) return;
    if (pageEd?.changes().length && !confirm(`You have changes on ${artist.name}'s page that are not sent yet. Leave them?`)) return;
    sw.value = b.dataset.pj; try { localStorage.setItem("flq-project", me.artists[+sw.value].id); } catch {}
    selectArtist();
  });
  selectArtist();
  Floriqa.uploads.start(user.id, { req: { batch: pkRequested } }); // reprend les envois qui n'étaient pas finis
}

// fichiers arrivés : tout le lot entre directement dans le press kit, sans validation
async function pkRequested(js) {
  const { error } = await sb.rpc("floriqa_pk_submit", { p_artist: js[0].artist_id, p_add: js.map((j) => ({ name: j.name, storage_path: j.path, size_bytes: j.size, category: j.meta.category, folder_id: j.meta.folder_id })), p_remove: [], p_note: null });
  if (error) throw new Error(error.message);
  toast(js.length > 1 ? `${js.length} files added to the press kit.` : "Added to the press kit.");
}
addEventListener("floriqa-uploaded", (e) => { if (artist?.id === e.detail.artist_id && $("#mainTabs .tab.active")?.dataset.tab === "presskit") loadPresskit(); });
function selectArtist() {
  artist = me.artists[+$("#artistSwitch").value] || null;
  // on repart de zéro : rien de l'autre projet ne reste à l'écran
  $$("[data-pj]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.pj === $("#artistSwitch").value));
  bookings = []; bkSel = null; pageEd = null; $("#bkList").innerHTML = ""; $("#bkView").innerHTML = `<p class="muted">Select a booking.</p>`; $("#pagePane").innerHTML = ""; $("#pkPane").innerHTML = "";
  const isMember = artist?.kind === "member";
  $("#who").textContent = artist ? `${artist.person} · ${artist.kind === "member" ? "Artist" : "Team"}` : (me.admin_name || me.email) + " · Admin";
  // tabs: team = bookings + page ; artists = all ; admin without artist = rooms
  const tabs = { bookings: true, page: true, presskit: true, calendar: !!artist, rooms: isMember, settings: true };
  $$("#mainTabs .tab").forEach((t) => t.classList.toggle("hidden", !tabs[t.dataset.tab]));
  const first = Object.keys(tabs).find((k) => tabs[k]);
  openTab($("#mainTabs .tab.active:not(.hidden)")?.dataset.tab || first);
}
$$("#mainTabs .tab").forEach((t) => t.addEventListener("click", () => openTab(t.dataset.tab)));
function openTab(name) {
  $$("#mainTabs .tab").forEach((x) => x.classList.toggle("active", x.dataset.tab === name));
  $$("[data-pane]").forEach((p) => p.classList.toggle("hidden", p.dataset.pane !== name));
  if (name === "bookings") loadBookings();
  if (name === "page") loadPage();
  if (name === "presskit") loadPresskit();
  if (name === "calendar" && artist) { const box = $("#acBox"); if (box._cal && box._cal.id !== artist.id) box._cal = null; Floriqa.mountArtistCalendar(box, { artists: [{ id: artist.id, name: artist.name }], canEdit: true }); }
  if (name === "rooms") loadRooms();
  if (name === "settings") loadSettings();
}

// =============== BOOKINGS ===============
const GROUPS = [
  ["negotiating", "In negotiation", ["new", "negotiating"]],
  ["confirmed", "Confirmed", ["awaiting_payment", "awaiting_docs", "confirmed"]],
  ["completed", "Completed", ["completed"]],
  ["cancelled", "Cancelled", ["cancelled"]],
  ["unsuccessful", "Unsuccessful", ["unsuccessful"]],
];
const SLABEL = { new: "New", negotiating: "In negotiation", awaiting_payment: "Awaiting payment", awaiting_docs: "Awaiting press kit & legal docs", confirmed: "Confirmed", completed: "Completed", cancelled: "Cancelled", unsuccessful: "Unsuccessful" };
const SCLASS = { new: "new", negotiating: "in_progress", awaiting_payment: "in_progress", awaiting_docs: "in_progress", confirmed: "accepted", completed: "archived", cancelled: "declined", unsuccessful: "declined" };
let bookings = [], bkGroup = "negotiating", bkSel = null;

async function loadBookings() {
  const pj = artist.id;
  const { data } = await sb.from("floriqa_bookings")
    .select("id,created_at,status,artist_approval,event_days,artist_name,promoter,organization,event,venue,dates,city,country,fee,duration,perf_time,b2b,perf_type,description,lineup,transport,transport_details,accommodation,accommodation_details,hospitality,hospitality_details, floriqa_messages(count)")
    .eq("artist_id", artist.id).is("deleted_at", null).order("created_at", { ascending: false });
  if (artist?.id !== pj) return; // projet changé entre-temps
  bookings = data || [];
  const url = Floriqa.bookingUrl(artist.name, artist.slug);
  $("#bkLinkBar").innerHTML = `<span class="grow">Booking form for <b>${esc(artist.name)}</b> — share it with promoters</span>
    <button class="btn small" id="bkLinkCopy">Copy link</button><a class="btn small" target="_blank" rel="noopener" href="${esc(url)}">Open form ↗</a>`;
  $("#bkLinkCopy").onclick = () => Floriqa.copyText(url);
  renderBkTabs(); renderBookings();
}
function renderBkTabs() {
  $("#bkTabs").innerHTML = GROUPS.map(([k, l, st]) => {
    const n = bookings.filter((b) => st.includes(b.status)).length;
    return `<button class="tab ${k === bkGroup ? "active" : ""}" data-g="${k}">${l}${n ? ` (${n})` : ""}</button>`;
  }).join("");
  $$("#bkTabs .tab").forEach((t) => t.onclick = () => { bkGroup = t.dataset.g; bkSel = null; renderBkTabs(); renderBookings(); $("#bkView").innerHTML = `<p class="muted">Select a booking.</p>`; });
}
function renderBookings() {
  const st = GROUPS.find((g) => g[0] === bkGroup)[2];
  const list = bookings.filter((b) => st.includes(b.status));
  $("#bkList").innerHTML = list.length ? list.map((b) => `
    <div class="list-item pk-li ${b.id === bkSel ? "sel" : ""}" data-id="${b.id}">
      <div class="pk-li-top"><b>${esc(b.event)}</b><span class="badge ${SCLASS[b.status]}">${SLABEL[b.status]}</span></div>
      <div class="muted pk-li-sub"><span>${esc(b.city)} · ${esc(b.dates)}</span><span>${b.floriqa_messages?.[0]?.count || 0} msg</span></div></div>`).join("") : `<p class="muted">Nothing here.</p>`;
  $$("#bkList .list-item").forEach((el) => el.onclick = () => openBooking(el.dataset.id));
}
// feuille de route : infos logistiques du jour J (promoteur + manager), visible une fois le booking confirmé
const RM_LBL = { arrival: "Arrival / pick-up plan", pickup: "Driver", hotel: "Hotel", soundcheck: "Soundcheck", set: "Set time", loge: "Dressing room", liaison: "Liaison on site", guests: "Guest list", notes: "Notes" };
// commission de l'agence : dès que le promoteur a payé, l'artiste envoie la preuve de sa part ; sans elle, le contrat n'est pas activé et le gig ne se fait pas
async function showCommission(b) {
  const el = $("#cmView"); if (!el) return;
  const { data } = await sb.rpc("floriqa_my_commissions", { p_artist: b.artist_id });
  const k = (data || []).find((x) => x.booking_id === b.id); if (!k) { el.innerHTML = ""; return; }
  const amt = `${Number(k.amount).toLocaleString("fr-FR")} ${k.currency}`;
  el.innerHTML = k.proof_id ? `<div class="pg-note" style="margin-top:1rem">✓ <b>Agency commission</b> — your proof of payment (${esc(String(+k.pct))} %, ${esc(amt)}) has been received.${k.status === "signed" ? "" : " Your Floriqa Agent activates the contract."}</div>`
    : k.status === "signed" ? "" : `<div class="pg-note" style="margin-top:1rem;border-left:3px solid #e8913a"><b>⚠️ Your payment to the agency is needed</b><br>
      The promoter has paid. Please pay the agency commission now — <b>${esc(String(+k.pct))} % of the net fee = ${esc(amt)}</b> — and send the proof below.
      <b>The contract is activated, and the gig goes ahead, only once we receive it.</b>
      <div style="margin-top:.6rem"><label class="btn small primary">Send my proof of payment<input type="file" hidden id="cmUp" accept="image/*,application/pdf"></label></div></div>`;
  const up = $("#cmUp", el); if (!up) return;
  up.onchange = async () => { const f = up.files[0]; if (!f) return;
    const path = `docs/${b.id}/${Date.now()}-${f.name.replace(/[^A-Za-z0-9._-]+/g, "_")}`;
    const { error: e1 } = await sb.storage.from("floriqa-contracts").upload(path, f, { contentType: f.type || "application/octet-stream" });
    if (e1) return toast("Upload failed: " + e1.message, "err");
    const { error } = await sb.from("floriqa_booking_docs").insert({ booking_id: b.id, title: "Commission proof — artist", category: "commission", path, name: f.name, size: f.size, type: f.type || null, uploaded_by: user.id });
    if (error) return toast("Error: " + error.message, "err");
    await sb.from("floriqa_messages").insert({ booking_id: b.id, author_kind: "artist", visibility: "internal", author: user.id, author_name: me?.display_name || "Artist", body: `I paid the agency commission (${+k.pct} %, ${amt}) — proof sent.`, attachments: [{ name: f.name, path, size: f.size, type: f.type || null }] });
    toast("Proof sent — thank you!"); showCommission(b); Floriqa.mountDocs($("#docView"), b.id, { edit: false }); };
}
async function showRoadmap(b) {
  const { data } = await sb.rpc("floriqa_my_roadmaps", { p_artist: b.artist_id });
  const r = (data || []).find((x) => x.booking_id === b.id);
  if (!r || !$("#rmView")) return;
  setTimeout(() => showTravel(b, r), 0);
  const all = { ...(r.roadmap?.promoter || {}), ...(r.roadmap?.manager || {}) };
  const perfs = (r.data?.performances || []).map((p) => `${esc(p.date)} · ${esc(p.time)}${p.b2b ? ` · B2B ${esc(p.b2b)}` : ""}`).join("<br>");
  $("#rmView").innerHTML = `<hr class="sep"><h3 style="margin-bottom:.6rem">Roadmap</h3><dl class="kv">
    ${perfs ? `<dt>Performance(s)</dt><dd>${perfs}</dd>` : ""}
    ${Object.entries(RM_LBL).filter(([k]) => all[k]).map(([k, l]) => `<dt>${l}</dt><dd>${esc(all[k])}</dd>`).join("")}
    </dl>${Object.keys(all).length ? "" : `<p class="muted">The day-of details will appear here as soon as the promoter or your Floriqa Agent fills them in.</p>`}<div id="rmTravelView"></div>`;
}
// transport international vu par l'artiste : ce qui manque, et ses billets à ajouter quand c'est lui qui voyage par ses moyens / avec le budget du promoteur
async function showTravel(b, r) {
  const el = $("#rmTravelView"); if (!el) return;
  const [{ data: docs }, { data: legs }] = await Promise.all([sb.from("floriqa_booking_docs").select("*").eq("booking_id", b.id).order("created_at"),
    sb.from("floriqa_travel_legs").select("*").eq("booking_id", b.id)]);
  const { data: ar0 } = await sb.from("floriqa_artists").select("residence_city").eq("id", b.artist_id).single();
  const evL = (b.event_days || []).map((x) => String(x).slice(0, 10)).sort().at(-1) || "";
  let next = null; if (evL) try { const P = await Floriqa.artistPlaces(b.artist_id), dd = new Date(evL + "T12:00"); dd.setDate(dd.getDate() + 1);
    const n = P.next(dd.toISOString().slice(0, 10), b.id); if (n && (new Date(n.day) - new Date(evL)) / 864e5 <= 2) next = n; } catch {}
  const T = Floriqa.travelPlan({ data: r.data || {}, roadmap: r.roadmap || {}, booking: b, docs: docs || [], legs: legs || [], homeCity: ar0?.residence_city || "", next });
  const cn = (x) => Floriqa.countryEN(x), mine = T.owner === "artist";
  const evDays = (b.event_days || []).map((x) => String(x).slice(0, 10)).sort();
  const ctx = window.Floriqa.travelCtx = { stops: (r.roadmap || {}).stops || {}, local: (r.data || {}).transport || {}, stay: (r.data || {}).accommodation || {}, depart: T.home, arrival: T.dest, ret: T.ret, artistId: b.artist_id, bookingId: b.id, eventFirst: evDays[0] || "", eventLast: evDays.at(-1) || "", eventCity: b.city || "", homeCity: "", legs: legs || [], travel: (r.data || {}).travel || {} };
  { const { data: ar } = await sb.from("floriqa_artists").select("residence_city").eq("id", b.artist_id).single(); ctx.homeCity = ar?.residence_city || ""; }
  const STOP = { short: "short connection", long: "long layover", night: "overnight" };
  const doc = (x) => { const d = (docs || []).find((y) => y.id === x.doc_id); return d ? `<a href="#" class="rt-doc" data-path="${esc(d.path)}">📄 ${esc(d.title)}</a>` : "📄 Ticket"; };
  el.innerHTML = `<div class="rt ${T.step === "done" ? "ready" : ""}" style="margin-top:1rem">
    <div class="rt-head"><h4>🧳 Transport</h4><span class="badge ${T.step === "done" ? "accepted" : "in_progress"}">${esc(T.step === "tickets" && mine ? "Waiting for your trajets" : T.label)}</span></div>
    <div class="muted rt-sub">${esc(T.startN.city || cn(T.home))} → ${esc(T.eventN.city || cn(T.dest))} · then ${esc(T.retN.gig ? T.retN.label.replace(/^\S+ /, "") : `back to ${T.retN.city || cn(T.ret)}`)} — door to door</div>
    <p class="rt-note">${T.owner === "promoter" ? "The promoter books your transport; the trajets will appear here." : T.mode === "budget" ? "The promoter pays you a transport budget: add each trajet you book, with its ticket." : "You travel by your own means: add each trajet, with its ticket or as “my own means of transport”."}</p>
    ${T.mode === "budget" && !T.paid ? `<p class="muted">Floriqa is waiting for the promoter's payment of the transport budget.</p>` : ""}
    ${Floriqa.legCards(T, { ctx, doc, canEdit: (x) => x.created_by === user.id, canAdd: mine,
      stop: (st) => `<div class="rt-wait">📍 Stopover in <b>${esc(cn(st.x))}</b>${st.wait ? ` · ⏱ ${esc(st.wait)}` : ""}${st.s.layover ? ` — ${STOP[st.s.layover] || ""}` : ""}${st.s.note ? ` · ${esc(st.s.note)}` : ""}</div>` })}
  </div>`;
  el.querySelectorAll(".rt-doc").forEach((a) => a.onclick = (e) => { e.preventDefault(); Floriqa.docOpen(a.dataset.path); });
  Floriqa.legsWire(el, { booking: b, legs: legs || [], ctx, canEdit: (x) => x.created_by === user.id, onDone: () => showTravel(b, r) });
}

async function openBooking(id) {
  bkSel = id; renderBookings();
  const b = bookings.find((x) => x.id === id);
  const [{ data: msgs }, { data: ags }] = await Promise.all([
    sb.from("floriqa_messages").select("*").eq("booking_id", id).order("created_at"),
    sb.from("floriqa_artist_managers").select("manager_email").eq("artist_id", b.artist_id)]);
  const yn = (v, d) => (v ? `Yes${d ? " — " + esc(d) : ""}` : "No");
  const LBL = { promoter: "Promoter", manager: "Floriqa Agent", artist: "Internal note to your Floriqa Agent", note: "Internal note from Floriqa" };
  $("#bkView").innerHTML = `
    <div class="toolbar"><h3 class="grow">${esc(b.event)}</h3><span class="badge ${SCLASS[b.status]}">${SLABEL[b.status]}</span></div>
    <details open><summary class="muted" style="cursor:pointer;margin-bottom:.6rem">Request details</summary>
      <dl class="kv">
        <dt>Received</dt><dd>${fmtDate(b.created_at)}</dd>
        <dt>Artist</dt><dd>${esc(b.artist_name || artist?.name || "—")}</dd>
        <dt>Floriqa Agents</dt><dd>${(ags || []).length ? ags.map((x) => esc(x.manager_email)).join(", ") : "—"}</dd>
        <dt>Organisation</dt><dd>${esc(b.organization || "—")}</dd>
        <dt>Promoter</dt><dd>${esc(b.promoter || "—")}</dd>
        <dt>Event</dt><dd>${esc(b.event || "—")}</dd>
        <dt>Capacity</dt><dd>${esc(b.capacity || "—")}</dd>
        <dt>Venue</dt><dd>${esc(b.venue || "—")}</dd>
        <dt>Date(s)</dt><dd>${esc(b.dates || "—")}</dd>
        <dt>Line-up</dt><dd>${esc(b.lineup || "—")}</dd>
        <dt>City / Country</dt><dd>${esc(b.city)}, ${esc(b.country)}</dd>
        <dt>Social</dt><dd>${b.social_link ? `<a target="_blank" rel="noopener" href="${esc(/^https?:/.test(b.social_link) ? b.social_link : "https://" + b.social_link)}">${esc(b.social_link)}</a>` : "—"}</dd>
        ${b.description ? `<dt>Description</dt><dd style="white-space:pre-wrap">${esc(b.description)}</dd>` : ""}
        <dt>Performance(s)</dt><dd>${Floriqa.perfsHtml(b)}</dd>
        <dt>Net fee</dt><dd><b>${esc(b.fee)}${/^[0-9.,\s]+$/.test(b.fee || "") ? " €" : ""}</b></dd>
        <dt>Transport</dt><dd>${yn(b.transport, b.transport_details)}</dd>
        <dt>Accommodation</dt><dd>${yn(b.accommodation, b.accommodation_details)}</dd>
        <dt>Hospitality</dt><dd>${yn(b.hospitality, b.hospitality_details)}</dd>
      </dl></details>
    ${b.artist_approval?.state === "pending" ? (() => { const p = b.artist_approval.proposal || {}, f = p.from || {};
      const pl = (l) => (l || []).map((x) => `${esc(x.date)}${x.time ? ` · ${esc(x.time)}` : ""}`).join("<br>");
      return `<div class="pp-banner wait" id="ppAsk" style="margin-top:1rem"><b>The event is postponed — new proposal to accept</b>
        <p class="muted" style="margin:.3rem 0 .6rem">The conditions change, so a new contract will be made. Floriqa sends it to the promoter only once you accept.</p>
        <dl class="kv"><dt>New date(s)</dt><dd>${pl(p.perfs) || esc(p.dates || "")}</dd><dt>Venue</dt><dd>${esc(p.venue || "—")}${p.city ? `, ${esc(p.city)}` : ""}</dd>
          ${p.what ? `<dt>What changes</dt><dd style="white-space:pre-wrap">${esc(p.what)}</dd>` : ""}
          <dt>Before</dt><dd class="muted">${pl(f.perfs) || esc(f.dates || "")}<br>${esc(f.venue || "")}${f.city ? `, ${esc(f.city)}` : ""}</dd></dl>
        <label class="field" style="margin-top:.6rem"><span>Comment for your Floriqa Agent (optional)</span><input type="text" id="ppNote"></label>
        <div class="toolbar" style="margin:0"><button class="btn primary" type="button" data-pp="1">Accept the new proposal</button><button class="btn danger" type="button" data-pp="0">Decline</button></div></div>`; })() : ""}
    <div id="cmView"></div>
    <div id="rmView"></div>
    <div id="docView" style="margin-top:1rem"></div>
    <hr class="sep">
    <div id="noteForm">${Floriqa.convo(msgs, {
      label: (m) => LBL[m.author_kind],
      style: (m) => ({ artist: "border-left:3px solid #f9e6b3;background:rgba(249,230,179,.08)", manager: "border-left:3px solid #d3ecf7", note: "border-left:3px solid #c9b6ff;background:rgba(201,182,255,.08)" })[m.author_kind] || "",
      notePlaceholder: "Note to your Floriqa Agent — the promoter never sees it…",
    })}</div>
    ${["negotiating", "awaiting_payment", "awaiting_docs", "confirmed"].includes(b.status) ? `<hr class="sep"><div class="pg-note"><b>Links for this promoter</b> — two separate links, personal to this booking: the <b>press kit</b> (for their designers and social media) and the <b>legal documents</b> (for hotel, travel and visa). Both stop working by themselves once the event is over, or if the booking is cancelled.
      <div style="margin-top:.5rem;display:flex;gap:.5rem;flex-wrap:wrap"><button class="btn small" type="button" data-pkget="presskit" title="Photos, videos, music, presentation — for designers and social media">Copy the press kit link</button><button class="btn small" type="button" data-pkget="legal" title="Only the legal documents — for hotel, travel and visa">Copy the legal documents link</button></div></div>` : ""}`;
  if (["awaiting_docs", "confirmed", "completed"].includes(b.status)) showRoadmap(b);
  showCommission(b);
  Floriqa.mountDocs($("#docView"), b.id, { edit: false });
  $$("#ppAsk [data-pp]").forEach((bt) => bt.onclick = async () => {
    const yes = bt.dataset.pp === "1", note = $("#ppNote").value.trim();
    if (!confirm(yes ? "Accept the new date and conditions? Floriqa will then send the new contract to the promoter." : "Decline the new proposal? Your Floriqa Agent will be told.")) return;
    const { error } = await sb.rpc("floriqa_artist_answer_proposal", { p_booking: b.id, p_accept: yes, p_note: note || null });
    if (error) return toast("Error: " + error.message, "err");
    const { data: m } = await sb.from("floriqa_messages").insert({ booking_id: id, author_kind: "artist", visibility: "internal", author: user.id,
      author_name: `${artist.person}${artist.kind === "team" ? ` (${artist.name} team)` : ""}`, author_role: artist.kind,
      body: `${yes ? "✓ I accept" : "✖ I decline"} the new proposal after the postponement.${note ? `\n${note}` : ""}` }).select().single();
    if (m) mail({ type: "message", id: m.id });
    toast(yes ? "Accepted — your Floriqa Agent is told." : "Declined — your Floriqa Agent is told."); await loadBookings(); openBooking(id);
  });
  $$("[data-pkget]").forEach((bt) => bt.onclick = async () => {
    const { data, error } = await sb.rpc("floriqa_pk_link_for_booking", { p_booking: b.id, p_kind: bt.dataset.pkget });
    if (error) return toast("Error: " + error.message, "err");
    if (data.state === "disabled") return toast("The press kit is turned off by Floriqa for now.", "err");
    if (data.state === "no_date") toast("No event date found yet: the link will open once the date is set.", "err");
    if (data.state === "locked") toast("The legal documents link opens only once the contract is active (signed and paid).", "err");
    if (bt.dataset.pkget === "legal") toast("Floriqa prepares copies watermarked in the promoter's name before they can see them — tell your Floriqa Agent you shared the link.");
    Floriqa.copyText(`${location.origin}${location.pathname.replace(/panel\/.*$/, "")}presskit.html?k=${data.token}`);
  });
  Floriqa.convoWire($("#noteForm"), msgs);
  $("#noteSend").onclick = async () => {
    const ta = $("#noteForm textarea"), about = $("#noteForm").dataset.about || null;
    const body = ta.value.trim(); if (!body) { ta.focus(); return toast("Write a note first.", "err"); }
    const { data: m, error } = await sb.from("floriqa_messages").insert({
      booking_id: id, author_kind: "artist", visibility: "internal", author: user.id, about,
      author_name: `${artist.person}${artist.kind === "team" ? ` (${artist.name} team)` : ""}`, author_role: artist.kind, body,
    }).select().single();
    if (error) return toast("Error: " + error.message, "err");
    mail({ type: "message", id: m.id });
    toast("Note sent to your Floriqa Agent."); openBooking(id);
  };
}

// =============== MY ARTIST PAGE ===============
const FIELDS = [["name", "Artist name"], ["tagline", "Tagline"], ["bio", "Biography"], ["instagram", "Instagram"], ["spotify", "Spotify"], ["soundcloud", "SoundCloud"], ["youtube", "YouTube"], ["website", "Website"], ["extra_links", "Other links"], ["photo_url", "Page photo"], ["gallery", "Gallery"], ["tracks", "Tracks"], ["sets", "Sets"], ["videos", "Videos"]];
const RSTATUS = { awaiting_artists: "Waiting for artist approval", pending_admin: "Waiting for Floriqa approval", approved: "Approved", rejected: "Rejected", cancelled: "Cancelled" };
const RCLASS = { awaiting_artists: "new", pending_admin: "in_progress", approved: "accepted", rejected: "declined", cancelled: "archived" };
let draft = null;

const show = (k, v) => {
  if (k === "tracks" || k === "sets") return (v || []).length ? v.map((t) => `<div>🎧 ${esc(t.title)}${t.card ? " · on the card" : ""}${t.note ? ` · ${esc(t.note)}` : ""}</div>`).join("") : "—";
  if (k === "videos") return (v || []).length ? v.map((t) => `<div>🎬 ${esc(t.title || "Video")}${t.vertical ? " (vertical)" : ""}</div>`).join("") : "—";
  if (k === "extra_links") return (v || []).length ? v.map((t) => `<div>${esc(t.label)} — <a href="${esc(t.url)}" target="_blank" rel="noopener">${esc(t.url)}</a></div>`).join("") : "—";
  if (k === "gallery") return (v || []).length ? `<div class="gal">${v.map((u) => `<img src="${esc(media(u))}">`).join("")}</div>` : "—";
  if (k === "photo_url" || k === "card_url") return v ? `<img src="${esc(media(v))}" style="width:80px;height:80px;object-fit:cover;border-radius:8px">` : "—";
  return v ? `<span style="white-space:pre-wrap">${esc(v)}</span>` : "—";
};

async function loadPage() {
  const pane = $("#pagePane"), pj = artist.id;
  const [{ data: a }, { data: reqs }] = await Promise.all([
    sb.from("floriqa_artists").select("*, floriqa_artist_photos(url,sort), floriqa_tracks(title,audio_url,sort,on_card,is_set,note), floriqa_videos(title,video_url,vertical,sort,cover_url)").eq("id", artist.id).single(),
    sb.from("floriqa_profile_requests").select("*").eq("artist_id", artist.id).order("created_at", { ascending: false }).limit(20),
  ]);
  if (artist?.id !== pj) return;
  const cur = Floriqa.pageOf(a);
  const isMember = artist.kind === "member";
  const mode = a.edit_approval;
  const open = (reqs || []).filter((r) => ["awaiting_artists", "pending_admin"].includes(r.status));
  // l'aperçu part de la page publiée + mes demandes encore en attente : une nouvelle demande les reprend toutes
  const mine = open.filter((r) => r.requested_by === user.id).reverse();
  const start = JSON.parse(JSON.stringify(cur));
  mine.forEach((r) => Object.assign(start, JSON.parse(JSON.stringify(r.proposed || {}))));
  const summary = (r) => Object.keys(r.proposed || {}).filter((k) => k !== "card_url").map((k) => FIELDS.find((f) => f[0] === k)?.[1] || k).join(" · ");
  pane.innerHTML = `<div id="pgEditor"></div>
    <div class="card pg-reqs">
      <h3>Requests</h3>
      <p class="muted" style="margin-bottom:.8rem">Every change is reviewed by Floriqa before it goes live.${!isMember && mode !== "none" ? " As a team member, the artist(s) chosen in their settings approve them first." : ""}</p>
      <div id="reqList" class="pg-req-grid">${(reqs || []).map((r) => `
        <div class="pg-req ${["approved", "rejected", "cancelled"].includes(r.status) ? "done" : ""}" data-id="${r.id}">
          <div class="pg-req-top"><span>${fmtDate(r.created_at)}</span><span class="badge ${RCLASS[r.status]}">${RSTATUS[r.status]}</span></div>
          <div class="pg-req-what">${esc(summary(r))}</div>
          ${r.requested_email && r.requested_email !== me.email ? `<div class="muted pg-req-by">by ${esc(r.requested_email)}</div>` : ""}
        </div>`).join("") || `<p class="muted">No requests yet.</p>`}</div>
    </div>`;
  const upload = async (file, onProgress) => {
    if (file.size > 45 * 1024 * 1024) return Floriqa.pageUploadBig(sb, artist.id, file, "requests", onProgress);
    const path = `requests/${artist.id}/${Date.now()}-${safeName(file.name)}`;
    if (onProgress) { const r = await Floriqa.putPublic(sb, PUB, path, file, onProgress); if (r.error) throw new Error(r.error); return r.url; }
    const { error } = await sb.storage.from(PUB).upload(path, file, { contentType: file.type });
    if (error) { toast("Upload failed: " + error.message, "err"); return null; }
    return sb.storage.from(PUB).getPublicUrl(path).data.publicUrl;
  };
  pageEd = Floriqa.pageEditor($("#pgEditor"), {
    cur, start, upload, pendingIncluded: mine.length > 0,
    pressKit: {
      load: async () => { const [{ data: folders }, { data: files }] = await Promise.all([
        sb.from("floriqa_presskit_folders").select("*").eq("artist_id", artist.id).order("sort"), sb.from("floriqa_presskit_files").select("*").eq("artist_id", artist.id).order("sort")]);
        return { folders: folders || [], files: files || [] }; },
      sign: async (paths) => ((await PKS.createSignedUrls(paths, 3600)).data || []).map((d) => d.signedUrl),
      file: (x) => Floriqa.pkGet(PKS, x),
    },
    about: async () => ({ supported_by: await Floriqa.supports.first().then((c) => Floriqa.supports.withCollab(Floriqa.supports.text(a.supported_by, c), a.collab_with, false, c)), labels: ((await sb.from("floriqa_artist_labels").select("name,logo_url,sort,shown").eq("artist_id", artist.id).order("sort")).data || []).filter((l) => l.shown !== false) }),
    aboutNote: "To change your supporters and labels, write to your Floriqa Agent.",
    publicUrl: `../artist.html?a=${a.slug}`,
    nameNote: "To change your artist name, write to your Floriqa Agent.",
    onSend: async (changed) => {
      const { error } = await sb.rpc("floriqa_submit_profile_request", { p_artist: artist.id, p_proposed: changed });
      if (error) { toast("Error: " + error.message, "err"); return false; }
      toast("Sent to Floriqa for approval."); loadPage(); return true;
    },
  });
  $$("#reqList .pg-req").forEach((el) => el.onclick = () => showRequest((reqs || []).find((r) => r.id === el.dataset.id)));
}

function showRequest(r) {
  const isMember = artist.kind === "member";
  const keys = Object.keys(r.proposed).filter((k) => !(k === "card_url" && "photo_url" in r.proposed));
  const full = { ...r.previous, ...r.proposed };
  const box = document.createElement("div");
  box.className = "card modal";
  box.innerHTML = `
    <div class="toolbar"><h3 class="grow">Change request · ${fmtDate(r.created_at)}</h3><span class="badge ${RCLASS[r.status]}">${RSTATUS[r.status]}</span><button class="btn small" id="x">Close</button></div>
    <p class="muted">Requested by ${esc(r.requested_email || "")} (${r.requester_kind === "team" ? "team" : "artist"})${r.approvals?.length ? ` · approved by ${r.approvals.map(esc).join(", ")}` : ""}${r.admin_note ? ` · Floriqa note: ${esc(r.admin_note)}` : ""}</p>
    <h4 style="margin:1rem 0 .4rem">What changes</h4>
    <table class="diff" style="width:100%"><tr><th>Field</th><th>Before</th><th>After</th></tr>
      ${keys.map((k) => `<tr><td>${FIELDS.find((f) => f[0] === k)?.[1] || k}</td><td>${show(k, r.previous[k])}</td><td>${show(k, r.proposed[k])}</td></tr>`).join("")}</table>
    <h4 style="margin:1.2rem 0 .4rem">Full page after the change</h4>
    <table class="diff" style="width:100%">${FIELDS.map(([k, l]) => `<tr><td>${l}</td><td>${show(k, full[k])}</td></tr>`).join("")}</table>
    <div class="toolbar" style="margin-top:1rem">
      ${r.status === "awaiting_artists" && isMember && (artist.edit_approval !== "selected" || (artist.edit_approvers || []).includes(me.email)) ? `<button class="btn primary" id="ok">Approve</button>` : ""}
      ${["awaiting_artists", "pending_admin"].includes(r.status) && (isMember || r.requested_by === user.id) ? `<button class="btn danger" id="cancel">Cancel request</button>` : ""}
    </div>`;
  document.body.appendChild(box);
  $("#x", box).onclick = () => box.remove();
  const ok = $("#ok", box);
  if (ok) ok.onclick = async () => {
    const { data, error } = await sb.rpc("floriqa_artist_approve_request", { p_id: r.id });
    if (error) return toast("Error: " + error.message, "err");
    toast(data === "pending_admin" ? "Approved — sent to Floriqa." : "Approved — waiting for the other artists."); box.remove(); loadPage();
  };
  const c = $("#cancel", box);
  if (c) c.onclick = async () => {
    if (!confirm("Cancel this request?")) return;
    const { error } = await sb.rpc("floriqa_cancel_request", { p_id: r.id });
    if (error) return toast("Error: " + error.message, "err");
    box.remove(); loadPage();
  };
}

// =============== MY ROOMS (shared module) ===============
let roomsUI = null;
function loadRooms() {
  roomsUI ||= Floriqa.mountRooms({
    user,
    myEmail: () => me.email,
    myName: () => artist?.kind === "member" ? `${artist.person} (${artist.name})` : (me.admin_name || "Floriqa") + " (Floriqa)",
    defaultArtists: () => artist?.kind === "member" ? [artist.id] : [],
  });
  roomsUI.load();
}

// =============== PRESSKIT ===============
const PKB = "floriqa-presskit", PKS = Floriqa.pkStore(sb);
const pkCat = (f) => f.type.startsWith("image/") ? "photo" : f.type.startsWith("video/") ? "video" : f.type.startsWith("audio/") ? "audio"
  : /\.(pdf|pptx?|key|docx?)$/i.test(f.name) ? "presentation" : "other";
const pkIcon = (c) => c === "video" ? "🎬" : c === "audio" ? "🎵" : c === "presentation" ? "📄" : "📎";
let pkArtist = null, pkOpen = null;
// un ajout entre directement dans le press kit ; un retrait ou un nouveau nom passe par Floriqa
async function loadPresskit() {
  const pane = $("#pkPane"), pj = artist.id;
  if (pkArtist !== artist.id) { pkArtist = artist.id; pkOpen = null; }
  const [{ data: folders }, { data: files }, { data: reqs }] = await Promise.all([
    sb.from("floriqa_presskit_folders").select("*").eq("artist_id", artist.id).order("sort").order("name"),
    sb.from("floriqa_presskit_files").select("*").eq("artist_id", artist.id).order("sort"),
    sb.from("floriqa_presskit_requests").select("*").eq("artist_id", artist.id).order("created_at", { ascending: false }).limit(20),
  ]);
  if (artist?.id !== pj) return;
  const open = (reqs || []).filter((r) => ["awaiting_artists", "pending_admin"].includes(r.status));
  const waitRemove = new Set(open.flatMap((r) => r.remove_ids || []));
  const waitAdd = open.flatMap((r) => (r.add_files || []).map((x) => ({ ...x, st: r.status, rq: r.id, mine: artist.kind === "member" || r.requested_by === user.id })));
  const waitName = new Map(open.flatMap((r) => (r.renames || []).map((x) => [x.id, { ...x, st: r.status }])));
  const isMember = artist.kind === "member";
  const groups = [...(folders || []), ...((files || []).some((f) => !f.folder_id) || waitAdd.some((x) => !x.folder_id) || !(folders || []).length ? [{ id: "", name: (folders || []).length ? "Not in a folder" : "Press kit" }] : [])];
  if (pkOpen !== null && !groups.some((g) => g.id === pkOpen)) pkOpen = null;
  const sumReq = (r) => [r.add_files.length ? `+${r.add_files.length} file${r.add_files.length > 1 ? "s" : ""}` : "", r.removed.length ? `−${r.removed.length} file${r.removed.length > 1 ? "s" : ""}` : "", (r.renames || []).map((x) => `✎ ${x.name}`).join(", ")].filter(Boolean).join(" · ");
  const waitTxt = (st) => st === "awaiting_artists" ? "Waiting for the artist" : "Waiting for Floriqa";
  const tile = (f) => {
    const wait = waitRemove.has(f.id);
    return `<div class="pks-item ${wait ? "rm" : ""}" data-fid="${f.id}">
      <div class="pks-prev">${Floriqa.pkPrev(f)}</div>
      <div class="pks-nrow"><div class="pks-name" title="${esc(f.name)}">${esc(f.name)}</div>${wait ? "" : `<button type="button" class="pks-ren" data-fren title="Rename the file" aria-label="Rename ${esc(f.name)}">✎</button>`}</div>
      ${!wait && waitName.has(f.id) ? `<div class="pks-newname">✎ <b>${esc(waitName.get(f.id).name)}</b><br><span class="muted">${waitTxt(waitName.get(f.id).st)}</span></div>` : ""}
      ${wait ? `<span class="pks-flag wait">Removal waiting for approval</span>` : ""}
      <div class="muted pks-size">${fmtSize(f.size_bytes)}</div>
      ${(() => { const e = Floriqa.expiryState(f.expires_on); return e ? `<div class="lg-exp ${e.cls}" title="Expiry date of the document">📅 ${Floriqa.fmtDay(f.expires_on)}${e.cls !== "exp-ok" ? ` · <b>${e.txt}</b>` : ""}</div>` : ""; })()}
      <div class="pk-act"><button class="btn small" data-dl title="Download">↓</button>${wait ? "" : `<button class="btn small danger" data-rmt>Remove</button>`}</div></div>`;
  };
  const pending = (x) => `<div class="pks-item"><div class="pks-prev">${Floriqa.pkPrev(x)}</div>
      <div class="pks-nrow"><div class="pks-name" title="${esc(x.name)}">${esc(x.name)}</div>${x.mine ? `<button type="button" class="pks-ren" data-pren="${esc(x.storage_path)}" title="Rename the file" aria-label="Rename ${esc(x.name)}">✎</button>` : ""}</div><span class="pks-flag wait">${waitTxt(x.st)}</span><div class="muted pks-size">${fmtSize(x.size_bytes)}</div></div>`;
  const inG = (g) => (files || []).filter((f) => (f.folder_id || "") === g.id), wG = (g) => waitAdd.filter((x) => (x.folder_id || "") === g.id);
  pane.innerHTML = `
    <div class="pg-bar card">
      <div class="grow"><b>Your press kit</b>
        <div class="muted">What promoters receive with the private press-kit link. The files you add are in your press kit right away. Renaming (✎) or removing a file is approved by Floriqa first.</div></div>
    </div>
    ${(() => {
      if (pkOpen === null) return Floriqa.pkCrumbs("") + `<div class="pks-grid">${groups.map((g) => { const w = wG(g).length, rm = inG(g).filter((f) => waitRemove.has(f.id)).length;
        return Floriqa.pkFolderTile({ ...g, id: g.id || "none" }, inG(g).length, { extra: w || rm ? `<br><b class="pks-pend">${[w ? `${w} to add` : "", rm ? `${rm} to remove` : ""].filter(Boolean).join(" · ")} — waiting for approval</b>` : "" }); }).join("")}</div>`;
      const g = groups.find((x) => x.id === pkOpen);
      return Floriqa.pkCrumbs(`${g.id ? Floriqa.pkFolderIcon(g.name) : "🗂️"} ${g.name}`, `<label class="btn small primary">＋ Add files<input type="file" multiple hidden data-addf accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.ppt,.pptx,.key,.zip"></label>`)
        + `<div class="pks-grid" data-drop="${g.id}">${inG(g).map(tile).join("")}${wG(g).map(pending).join("")}
          <label class="pks-drop"><b>＋</b>Drop files to add here<u>or choose files</u><input type="file" multiple hidden accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.ppt,.pptx,.key,.zip"></label></div>
          <div class="progress hidden" data-prog="${g.id}" style="margin-top:.6rem"><i></i></div>`;
    })()}
    <p class="muted" style="margin:.4rem 0 0">Photos, videos (any size, up to 5 GB), music, PDFs.</p>
    <div class="card pg-reqs">
      <h3>Press kit history</h3>
      <p class="muted" style="margin-bottom:.8rem">New files go straight in. Floriqa reviews new names and removals first.${!isMember && artist.edit_approval !== "none" ? " As a team member, the artist(s) chosen in their settings approve those first." : ""}</p>
      <div class="pg-req-grid">${(reqs || []).map((r) => `<div class="pg-req ${["approved", "rejected", "cancelled"].includes(r.status) ? "done" : ""}" data-pkr="${r.id}">
          <div class="pg-req-top"><span>${fmtDate(r.created_at)}</span><span class="badge ${RCLASS[r.status]}">${r.status === "approved" && r.add_files.length ? "Added" : RSTATUS[r.status]}</span></div>
          <div class="pg-req-what">${esc(sumReq(r))}</div>${r.requested_email && r.requested_email !== me.email ? `<div class="muted pg-req-by">by ${esc(r.requested_email)}</div>` : ""}</div>`).join("") || `<p class="muted">No requests yet.</p>`}</div>
    </div>`;
  // vignettes privées (fichiers du press kit et fichiers en attente)
  Floriqa.pkVideos(pane, async (p) => ((await PKS.createSignedUrls(p, 3600)).data || []).map((d) => d.signedUrl));
  const imgs = $$("img[data-sign]", pane);
  if (imgs.length) PKS.createSignedUrls(imgs.map((i) => i.dataset.sign), 3600).then(({ data }) => (data || []).forEach((d, k) => { if (d.signedUrl) imgs[k].src = d.signedUrl; }));
  const submit = async (add, remove) => {
    const { error } = await sb.rpc("floriqa_pk_submit", { p_artist: artist.id, p_add: add, p_remove: remove, p_note: null });
    if (error) { toast("Error: " + error.message, "err"); return false; }
    toast(isMember || artist.edit_approval === "none" ? "Sent to Floriqa for approval." : "Sent for approval."); return true;
  };
  // nouveau nom : l'extension ne change jamais ; un fichier déjà validé passe par une demande, un fichier en attente se corrige tout de suite
  const askName = async (cur, text) => { const ext = (/\.[A-Za-z0-9]{1,5}$/.exec(cur) || [""])[0], base = cur.slice(0, cur.length - ext.length);
    let n = await Floriqa.promptBox({ title: "Rename the file", text: `${text}${ext ? ` It stays a <b>${esc(ext)}</b> file.` : ""}`, label: "File name", value: base, ok: "Rename", required: true });
    if (n == null) return null; n = n.trim(); if (ext && n.toLowerCase().endsWith(ext.toLowerCase())) n = n.slice(0, -ext.length).trim(); return n && n !== base ? n + ext : null; };
  $$("[data-pren]", pane).forEach((b) => b.onclick = async () => { const x = waitAdd.find((y) => y.storage_path === b.dataset.pren), n = await askName(x.name, "This file is waiting for approval: the new name is saved right away."); if (!n) return;
    const { error } = await sb.rpc("floriqa_pk_rename_pending", { p_req: x.rq, p_path: x.storage_path, p_name: n }); if (error) return toast("Error: " + error.message, "err"); toast("Renamed."); loadPresskit(); });
  $$("[data-fid]", pane).forEach((el) => {
    const f = files.find((x) => x.id === el.dataset.fid);
    if ($("[data-fren]", el)) $("[data-fren]", el).onclick = async () => { const n = await askName(f.name, "Promoters download the file with this name. Floriqa approves it first."); if (!n) return;
      const { error } = await sb.rpc("floriqa_pk_submit_rename", { p_id: f.id, p_name: n }); if (error) return toast("Error: " + error.message, "err");
      toast(isMember || artist.edit_approval === "none" ? "New name sent to Floriqa for approval." : "New name sent for approval."); loadPresskit(); };
    $("[data-dl]", el).onclick = async () => { const { data } = await PKS.createSignedUrl(f.storage_path, 600, { download: f.name }); if (data) location.href = data.signedUrl; };
    // clic sur la vignette : aperçu dans la page (✕ pour fermer)
    $(".pks-prev", el).style.cursor = "pointer";
    $(".pks-prev", el).onclick = () => {
      const list = $$("[data-fid]", pane).map((x) => files.find((y) => y.id === x.dataset.fid)).filter(Boolean);
      Floriqa.previewList(list, list.indexOf(f), async (g) => {
        const [{ data }, { data: dl }] = await Promise.all([PKS.createSignedUrl(g.preview_path || g.storage_path, 3600), PKS.createSignedUrl(g.storage_path, 3600, { download: g.name })]);
        return { url: data?.signedUrl, download: dl?.signedUrl };
      });
    };
    if ($("[data-rmt]", el)) $("[data-rmt]", el).onclick = async () => {
      if (!confirm(`Ask Floriqa to remove "${f.name}" from the press kit?`)) return;
      if (await submit([], [f.id])) loadPresskit();
    };
  });
  const add = async (fileList, folderId) => {
    const list = [...fileList].filter((f) => f.size <= Floriqa.PK_MAX || (toast(`"${f.name}" is larger than 5 GB.`, "err"), false));
    if (!list.length) return;
    await Floriqa.uploads.add("req", artist, list.map((f) => ({ file: f, meta: { category: pkCat(f), folder_id: folderId || null } })), (f) => `ovh/${artist.id}/requests/${crypto.randomUUID()}-${safeName(f.name)}`);
    loadPresskit();
  };
  $$(".pks-folder", pane).forEach((el) => el.onclick = () => { pkOpen = el.dataset.folder === "none" ? "" : el.dataset.folder; loadPresskit(); });
  if ($("[data-crumb]", pane)) $("[data-crumb]", pane).onclick = () => { pkOpen = null; loadPresskit(); };
  $$("[data-addf]", pane).forEach((inp) => inp.onchange = () => add(inp.files, pkOpen));
  $$(".pks-grid[data-drop]", pane).forEach((z) => {
    const fid = z.dataset.drop, inp = $(".pks-drop input", z);
    inp.onchange = () => add(inp.files, fid);
    z.ondragover = (e) => { e.preventDefault(); z.classList.add("over"); };
    z.ondragleave = (e) => { if (!z.contains(e.relatedTarget)) z.classList.remove("over"); };
    z.ondrop = (e) => { e.preventDefault(); z.classList.remove("over"); add(e.dataTransfer.files, fid); };
  });
  $$("[data-pkr]", pane).forEach((el) => el.onclick = () => showPkRequest((reqs || []).find((r) => r.id === el.dataset.pkr)));
}
function showPkRequest(r) {
  const isMember = artist.kind === "member";
  const box = document.createElement("div"); box.className = "card modal";
  box.innerHTML = `
    <div class="toolbar"><h3 class="grow">Press kit request · ${fmtDate(r.created_at)}</h3><span class="badge ${RCLASS[r.status]}">${RSTATUS[r.status]}</span><button class="btn small" data-x>Close</button></div>
    <p class="muted">Requested by ${esc(r.requested_email || "")} (${r.requester_kind === "team" ? "team" : "artist"})${r.approvals?.length ? ` · approved by ${r.approvals.map(esc).join(", ")}` : ""}${r.admin_note ? ` · Floriqa note: ${esc(r.admin_note)}` : ""}</p>
    ${r.note ? `<p style="margin-top:.6rem">“${esc(r.note)}”</p>` : ""}
    ${r.add_files.length ? `<h4 style="margin:1rem 0 .4rem">Files to add</h4>${r.add_files.map((x) => `<div>${x.category === "photo" ? "🖼️" : pkIcon(x.category)} ${esc(x.name)} <span class="muted">· ${fmtSize(x.size_bytes)}</span></div>`).join("")}` : ""}
    ${r.removed.length ? `<h4 style="margin:1rem 0 .4rem">Files to remove</h4>${r.removed.map((x) => `<div>${esc(x.name)}</div>`).join("")}` : ""}
    ${r.renames?.length ? `<h4 style="margin:1rem 0 .4rem">New file names</h4>${r.renames.map((x) => `<div><span class="muted">${esc(x.old)}</span> → <b>${esc(x.name)}</b></div>`).join("")}` : ""}
    <div class="toolbar" style="margin-top:1rem">
      ${r.status === "awaiting_artists" && isMember && (artist.edit_approval !== "selected" || (artist.edit_approvers || []).includes(me.email)) ? `<button class="btn primary" data-ok>Approve</button>` : ""}
      ${["awaiting_artists", "pending_admin"].includes(r.status) && (isMember || r.requested_by === user.id) ? `<button class="btn danger" data-cancel>Cancel request</button>` : ""}
    </div>`;
  document.body.appendChild(box);
  $("[data-x]", box).onclick = () => box.remove();
  if ($("[data-ok]", box)) $("[data-ok]", box).onclick = async () => {
    const { data, error } = await sb.rpc("floriqa_pk_artist_approve", { p_id: r.id });
    if (error) return toast("Error: " + error.message, "err");
    toast(data === "pending_admin" ? "Approved — sent to Floriqa." : "Approved — waiting for the other artists."); box.remove(); loadPresskit();
  };
  if ($("[data-cancel]", box)) $("[data-cancel]", box).onclick = async () => {
    if (!confirm("Cancel this request?")) return;
    const { data, error } = await sb.rpc("floriqa_pk_cancel", { p_id: r.id });
    if (error) return toast("Error: " + error.message, "err");
    if (data?.length) await PKS.remove(data);
    box.remove(); loadPresskit();
  };
}

boot();

// =============== SETTINGS ===============
async function loadSettings() {
  const myName = artist?.person || me.admin_name || "";
  accountSettings($("#account"), { name: myName, email: me.email, redirect: location.origin + location.pathname,
    onName: (n) => { if (artist) { artist.person = n; (me.artists || []).forEach((x) => { if (x.id === artist.id) x.person = n; }); $("#who").textContent = `${n} · ${artist.kind === "member" ? "Artist" : "Team"}`; } } });
  Floriqa.mfaCard($("#account")); // double vérification : conseillée, au choix de l'artiste
  // règle de validation pour chaque projet dont je suis artiste
  const mine = me.artists.filter((a) => a.kind === "member");
  if (!mine.length) { $("#teamRules").innerHTML = ""; return; }
  const blocks = await Promise.all(mine.map(async (a) => {
    const { data: all } = await sb.from("floriqa_contacts").select("id,email,name,kind").eq("artist_id", a.id).order("email");
    const members = (all || []).filter((c) => c.kind === "member"), team = (all || []).filter((c) => c.kind === "team");
    const solo = (members || []).length <= 1;
    const sel = a.edit_approval === "none" ? "none" : "selected";
    const chosen = a.edit_approval === "selected" ? (a.edit_approvers || []) : (members || []).map((m) => m.email);
    return `<div class="card" data-team="${a.id}">
      <h3 style="margin-bottom:.3rem">${esc(a.name)} — my team</h3>
      <p class="muted" style="margin-bottom:.8rem">Your own manager, assistant or anyone from your personal team (not your Floriqa Agent, who is already with you). They can follow your bookings and request changes to your page (with your confirmation if you choose so below). They don't get access to your rooms.</p>
      ${team.map((c) => `<div class="file-row" data-tid="${c.id}" style="display:flex;align-items:center;gap:.6rem;padding:.55rem .8rem;margin-bottom:.4rem"><span class="grow"><b>${esc(c.name || c.email)}</b>${c.name ? ` <span class="muted">${esc(c.email)}</span>` : ""}</span><button type="button" class="btn small danger" data-tdel>Remove</button></div>`).join("") || `<p class="muted" style="margin-bottom:.6rem">No team member yet.</p>`}
      <form class="toolbar" data-tadd style="margin-top:.6rem;margin-bottom:0">
        <input type="text" name="name" placeholder="Name" maxlength="80" style="max-width:200px">
        <input type="email" name="email" placeholder="E-mail" required class="grow" style="max-width:320px">
        <button class="btn primary" type="submit">+ Add to my team</button>
      </form>
    </div>
    <div class="card" data-aid="${a.id}">
      <h3 style="margin-bottom:.4rem">${esc(a.name)} — team changes to the artist page</h3>
      <p class="muted" style="margin-bottom:.6rem">When someone from your team requests a change to your page, before it goes to Floriqa:</p>
      ${solo ? `
        <label class="chk"><input type="radio" name="m_${a.id}" value="selected" ${sel === "selected" ? "checked" : ""}> With my confirmation</label>
        <label class="chk"><input type="radio" name="m_${a.id}" value="none" ${sel === "none" ? "checked" : ""}> Without my confirmation</label>`
      : `
        <label class="chk"><input type="radio" name="m_${a.id}" value="none" ${sel === "none" ? "checked" : ""}> No confirmation needed</label>
        <label class="chk"><input type="radio" name="m_${a.id}" value="selected" ${sel === "selected" ? "checked" : ""}> Confirmation by these artists (all of the ones ticked):</label>
        <div style="margin-left:1.6rem">${(members || []).map((m) => `<label class="chk"><input type="checkbox" value="${esc(m.email)}" ${chosen.includes(m.email) ? "checked" : ""}> ${esc(m.name || m.email)}${m.email === me.email ? " (you)" : ""}</label>`).join("")}</div>`}
      <button class="btn small primary" data-save style="margin-top:.6rem">Save</button>
    </div>`;
  }));
  $("#teamRules").innerHTML = blocks.join("");
  const panelUrl = location.origin + location.pathname;
  $$("#teamRules [data-team]").forEach((card) => {
    const id = card.dataset.team;
    $("[data-tadd]", card).onsubmit = async (e) => {
      e.preventDefault();
      const email = e.target.email.value.trim().toLowerCase(), name = e.target.name.value.trim() || null;
      if (email === (me.email || "").toLowerCase()) return toast("That's your own address.", "err");
      const { error } = await sb.from("floriqa_contacts").insert({ artist_id: id, email, name, kind: "team" });
      if (error) return toast(error.code === "23505" ? "This person already has access." : "Error: " + error.message, "err");
      toast(`Added. Tell them to sign in at ${panelUrl} with ${email}.`); loadSettings();
    };
    $$("[data-tid]", card).forEach((row) => $("[data-tdel]", row).onclick = async () => {
      if (!confirm("Remove this person from your team? They will lose access to your artist panel.")) return;
      const { error } = await sb.from("floriqa_contacts").delete().eq("id", row.dataset.tid);
      if (error) return toast("Error: " + error.message, "err");
      toast("Removed."); loadSettings();
    });
  });
  $$("#teamRules [data-aid]").forEach((card) => $("[data-save]", card).onclick = async () => {
    const id = card.dataset.aid;
    const mode = $(`input[name=m_${id}]:checked`, card)?.value || "none";
    const boxes = $$("input[type=checkbox]", card);
    const approvers = boxes.length ? boxes.filter((b) => b.checked).map((b) => b.value) : [me.email];
    const { error } = await sb.rpc("floriqa_set_edit_rule", { p_artist: id, p_mode: mode, p_approvers: approvers });
    if (error) return toast("Error: " + error.message, "err");
    toast("Saved.");
    const { data } = await sb.rpc("floriqa_whoami"); if (data) me = data;
    artist = me.artists.find((x) => x.id === artist.id) || artist;
  });
}
