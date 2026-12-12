// Floriqa — Artists panel (bookings, artist page edit requests, rooms)
const { sb, esc, media, buildChrome, toast, fmtDate, fmtSize, mail, authFlow, accountSettings } = Floriqa;
buildChrome({});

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

let me = null, user = null, artist = null; // artist = currently selected {id,name,kind,...}

// ---------- sign-in ----------
$("#logout").onclick = async () => { await sb.auth.signOut(); location.reload(); };

async function boot() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session || session.user.is_anonymous) {
    $("#auth").classList.remove("hidden"); $("#app").classList.add("hidden");
    return authFlow($("#auth"), { title: "Floriqa · Artists panel", onDone: boot });
  }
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
  sw.classList.toggle("hidden", me.artists.length < 2);
  const saved = +sessionStorage.getItem("flq-artist") || 0;
  sw.value = me.artists[saved] ? saved : 0;
  sw.onchange = () => { sessionStorage.setItem("flq-artist", sw.value); selectArtist(); };
  selectArtist();
}

function selectArtist() {
  artist = me.artists[+$("#artistSwitch").value] || null;
  const isMember = artist?.kind === "member";
  $("#who").textContent = artist ? `${artist.person} · ${artist.kind === "member" ? "Artist" : "Team"}` : (me.admin_name || me.email) + " · Admin";
  // tabs: team = bookings + page ; artists = all ; admin without artist = rooms
  const tabs = { bookings: true, page: true, rooms: isMember, settings: true };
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
  if (name === "rooms") loadRooms();
  if (name === "settings") loadSettings();
}

// =============== BOOKINGS ===============
const GROUPS = [
  ["negotiating", "In negotiation", ["new", "negotiating"]],
  ["confirmed", "Confirmed", ["confirmed"]],
  ["completed", "Completed", ["completed"]],
  ["cancelled", "Cancelled", ["cancelled"]],
  ["unsuccessful", "Unsuccessful", ["unsuccessful"]],
];
const SLABEL = { new: "New", negotiating: "In negotiation", confirmed: "Confirmed", completed: "Completed", cancelled: "Cancelled", unsuccessful: "Unsuccessful" };
const SCLASS = { new: "new", negotiating: "in_progress", confirmed: "accepted", completed: "archived", cancelled: "declined", unsuccessful: "declined" };
let bookings = [], bkGroup = "negotiating", bkSel = null;

async function loadBookings() {
  const { data } = await sb.from("floriqa_bookings")
    .select("id,created_at,status,artist_name,promoter,organization,event,venue,dates,city,country,fee,duration,perf_time,b2b,lineup,transport,transport_details,accommodation,accommodation_details,hospitality,hospitality_details, floriqa_messages(count)")
    .eq("artist_id", artist.id).order("created_at", { ascending: false });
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
    <div class="list-item ${b.id === bkSel ? "sel" : ""}" data-id="${b.id}">
      <div><b>${esc(b.event)}</b><div class="muted">${esc(b.city)} · ${esc(b.dates)} · ${b.floriqa_messages?.[0]?.count || 0} msg</div></div>
      <span class="badge ${SCLASS[b.status]}">${SLABEL[b.status]}</span></div>`).join("") : `<p class="muted">Nothing here.</p>`;
  $$("#bkList .list-item").forEach((el) => el.onclick = () => openBooking(el.dataset.id));
}
// feuille de route : infos logistiques du jour J (promoteur + manager), visible une fois le booking confirmé
const RM_LBL = { arrival: "Arrival / pick-up plan", pickup: "Driver", hotel: "Hotel", soundcheck: "Soundcheck", set: "Set time", loge: "Dressing room", liaison: "Liaison on site", guests: "Guest list", notes: "Notes" };
async function showRoadmap(b) {
  const { data } = await sb.rpc("floriqa_my_roadmaps", { p_artist: b.artist_id });
  const r = (data || []).find((x) => x.booking_id === b.id);
  if (!r || !$("#rmView")) return;
  const all = { ...(r.roadmap?.promoter || {}), ...(r.roadmap?.manager || {}) };
  const perfs = (r.data?.performances || []).map((p) => `${esc(p.date)} · ${esc(p.time)}${p.b2b ? ` · B2B ${esc(p.b2b)}` : ""}`).join("<br>");
  $("#rmView").innerHTML = `<hr class="sep"><h3 style="margin-bottom:.6rem">Roadmap</h3><dl class="kv">
    ${perfs ? `<dt>Performance(s)</dt><dd>${perfs}</dd>` : ""}
    ${Object.entries(RM_LBL).filter(([k]) => all[k]).map(([k, l]) => `<dt>${l}</dt><dd>${esc(all[k])}</dd>`).join("")}
    </dl>${Object.keys(all).length ? "" : `<p class="muted">The day-of details will appear here as soon as the promoter or your Floriqa Agent fills them in.</p>`}`;
}

async function openBooking(id) {
  bkSel = id; renderBookings();
  const b = bookings.find((x) => x.id === id);
  const { data: msgs } = await sb.from("floriqa_messages").select("*").eq("booking_id", id).order("created_at");
  const yn = (v, d) => (v ? `Yes${d ? " — " + esc(d) : ""}` : "No");
  const LBL = { promoter: "Promoter", manager: "Floriqa Agent", artist: "Internal note to your Floriqa Agent", note: "Internal note from Floriqa" };
  $("#bkView").innerHTML = `
    <div class="toolbar"><h3 class="grow">${esc(b.event)}</h3><span class="badge ${SCLASS[b.status]}">${SLABEL[b.status]}</span></div>
    <details open><summary class="muted" style="cursor:pointer;margin-bottom:.6rem">Request details</summary>
      <dl class="kv">
        <dt>Promoter</dt><dd>${esc(b.promoter)} — ${esc(b.organization)}</dd>
        <dt>Venue</dt><dd>${esc(b.venue)}, ${esc(b.city)} (${esc(b.country)})</dd>
        ${b.capacity ? `<dt>Capacity</dt><dd>${esc(b.capacity)}</dd>` : ""}
        <dt>Date(s)</dt><dd>${esc(b.dates)} · ${esc(b.perf_time)} · ${esc(b.duration)}${/^[0-9.,]+$/.test(b.duration || "") ? " h" : ""}</dd>
        <dt>Line-up</dt><dd>${esc(b.lineup || "—")}${b.b2b ? ` · B2B ${esc(b.b2b)}` : ""}</dd>
        <dt>Net fee</dt><dd><b>${esc(b.fee)}${/^[0-9.,\s]+$/.test(b.fee || "") ? " €" : ""}</b></dd>
        <dt>Transport</dt><dd>${yn(b.transport, b.transport_details)}</dd>
        <dt>Accommodation</dt><dd>${yn(b.accommodation, b.accommodation_details)}</dd>
        <dt>Hospitality</dt><dd>${yn(b.hospitality, b.hospitality_details)}</dd>
      </dl></details>
    <div id="rmView"></div>
    <hr class="sep">
    ${(msgs || []).map((m) => `
      <div class="comment ${m.author_kind === "artist" ? "note-me" : m.author_kind === "manager" ? "note-mgr" : m.author_kind === "note" ? "note-int" : ""}">
        <div class="meta"><span><b>${esc(m.author_name || "")}</b> · ${LBL[m.author_kind]}</span><span>${fmtDate(m.created_at)}</span></div>
        <div class="body">${esc(m.body)}</div></div>`).join("") || `<p class="muted">No messages with the promoter yet.</p>`}
    <form id="noteForm" style="margin-top:.8rem">
      <label class="field"><span>Message your Floriqa Agent — <b>the promoter will never see this</b></span>
        <textarea name="body" required placeholder="e.g. OK for the date, but I'd rather play after midnight…"></textarea></label>
      <button class="btn primary" type="submit">Send to my Floriqa Agent</button>
    </form>`;
  if (b.status === "confirmed" || b.status === "completed") showRoadmap(b);
  $("#noteForm").onsubmit = async (e) => {
    e.preventDefault();
    const body = e.target.body.value.trim(); if (!body) return;
    const { data: m, error } = await sb.from("floriqa_messages").insert({
      booking_id: id, author_kind: "artist", visibility: "internal", author: user.id,
      author_name: `${artist.person}${artist.kind === "team" ? ` (${artist.name} team)` : ""}`, author_role: artist.kind, body,
    }).select().single();
    if (error) return toast("Error: " + error.message, "err");
    mail({ type: "message", id: m.id });
    toast("Sent to your Floriqa Agent."); openBooking(id);
  };
}

// =============== MY ARTIST PAGE ===============
const FIELDS = [["name", "Artist name"], ["tagline", "Tagline"], ["bio", "Biography"], ["instagram", "Instagram"], ["spotify", "Spotify"], ["soundcloud", "SoundCloud"], ["youtube", "YouTube"], ["website", "Website"], ["extra_links", "Other links"], ["photo_url", "Photo"], ["gallery", "Gallery"], ["tracks", "Tracks"], ["videos", "Videos"]];
const RSTATUS = { awaiting_artists: "Waiting for artist approval", pending_admin: "Waiting for Floriqa approval", approved: "Approved", rejected: "Rejected", cancelled: "Cancelled" };
const RCLASS = { awaiting_artists: "new", pending_admin: "in_progress", approved: "accepted", rejected: "declined", cancelled: "archived" };
let draft = null;

const show = (k, v) => {
  if (k === "tracks") return (v || []).length ? v.map((t) => `<div>🎧 ${esc(t.title)}</div>`).join("") : "—";
  if (k === "videos") return (v || []).length ? v.map((t) => `<div>🎬 ${esc(t.title || "Video")}${t.vertical ? " (vertical)" : ""}</div>`).join("") : "—";
  if (k === "extra_links") return (v || []).length ? v.map((t) => `<div>${esc(t.label)} — <a href="${esc(t.url)}" target="_blank" rel="noopener">${esc(t.url)}</a></div>`).join("") : "—";
  if (k === "gallery") return (v || []).length ? `<div class="gal">${v.map((u) => `<img src="${esc(media(u))}">`).join("")}</div>` : "—";
  if (k === "photo_url" || k === "card_url") return v ? `<img src="${esc(media(v))}" style="width:80px;height:80px;object-fit:cover;border-radius:8px">` : "—";
  return v ? `<span style="white-space:pre-wrap">${esc(v)}</span>` : "—";
};

const LINK_TYPES = [["instagram", "Instagram"], ["spotify", "Spotify"], ["soundcloud", "SoundCloud"], ["youtube", "YouTube"], ["website", "Website"]];
const clone = (x) => JSON.parse(JSON.stringify(x));
const fileTitle = (n) => n.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
const isVerticalVideo = (file) => new Promise((res) => {
  const v = document.createElement("video"); v.preload = "metadata";
  v.onloadedmetadata = () => { res(v.videoHeight > v.videoWidth); URL.revokeObjectURL(v.src); };
  v.onerror = () => res(false); v.src = URL.createObjectURL(file);
});

async function loadPage() {
  const pane = $("#pagePane");
  const [{ data: a }, { data: reqs }] = await Promise.all([
    sb.from("floriqa_artists").select("*, floriqa_artist_photos(url,sort), floriqa_tracks(title,audio_url,sort), floriqa_videos(title,video_url,vertical,sort)").eq("id", artist.id).single(),
    sb.from("floriqa_profile_requests").select("*").eq("artist_id", artist.id).order("created_at", { ascending: false }).limit(20),
  ]);
  const by = (x, y) => x.sort - y.sort;
  const cur = {
    name: a.name, tagline: a.tagline, bio: a.bio, instagram: a.instagram, spotify: a.spotify, soundcloud: a.soundcloud, youtube: a.youtube, website: a.website,
    extra_links: a.extra_links || [],
    photo_url: a.photo_url, card_url: a.card_url,
    gallery: (a.floriqa_artist_photos || []).sort(by).map((p) => p.url),
    tracks: (a.floriqa_tracks || []).sort(by).map((t) => ({ title: t.title, audio_url: t.audio_url })),
    videos: (a.floriqa_videos || []).sort(by).map((v) => ({ title: v.title, video_url: v.video_url, vertical: v.vertical })),
  };
  const isMember = artist.kind === "member";
  const mode = a.edit_approval;
  const open = (reqs || []).filter((r) => ["awaiting_artists", "pending_admin"].includes(r.status));
  // l'aperçu part de la page publiée + mes demandes encore en attente : une nouvelle demande les reprend toutes
  const mine = open.filter((r) => r.requested_by === user.id).reverse();
  draft = clone(cur);
  mine.forEach((r) => Object.assign(draft, clone(r.proposed || {})));
  const base = clone(draft);
  let editingText = false;
  const changes = () => FIELDS.filter(([k]) => k !== "name" && JSON.stringify(draft[k] ?? null) !== JSON.stringify(cur[k] ?? null)).map(([k]) => k);
  const payload = () => { const o = {}; changes().forEach((k) => o[k] = draft[k]); if ("photo_url" in o) o.card_url = draft.photo_url; return o; };
  const summary = (r) => Object.keys(r.proposed || {}).filter((k) => k !== "card_url").map((k) => FIELDS.find((f) => f[0] === k)?.[1] || k).join(" · ");

  pane.innerHTML = `
    <div class="pg-bar card">
      <div class="grow">
        <b>Your page, as it appears on floriqa.xyz</b>
        <div class="muted" id="pgState"></div>
      </div>
      <a class="btn small" target="_blank" href="../artist.html?a=${esc(a.slug)}">View public page ↗</a>
      <button class="btn primary" id="pgSend">Send for approval</button>
    </div>
    <div id="pgPreview"></div>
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

  const upload = async (file) => {
    if (file.size > MAX) { toast(`"${file.name}" is larger than 50 MB.`, "err"); return null; }
    const path = `requests/${artist.id}/${Date.now()}-${safeName(file.name)}`;
    const { error } = await sb.storage.from(PUB).upload(path, file, { contentType: file.type });
    if (error) { toast("Upload failed: " + error.message, "err"); return null; }
    return sb.storage.from(PUB).getPublicUrl(path).data.publicUrl;
  };
  const pick = (accept, multiple = false) => new Promise((res) => {
    const i = document.createElement("input"); i.type = "file"; i.accept = accept; i.multiple = multiple;
    i.onchange = () => res([...i.files]); i.click();
  });
  const busy = (on, msg) => { $("#pgSend").disabled = on; if (on) toast(msg || "Uploading…"); };

  const links = () => [
    ...LINK_TYPES.filter(([k]) => draft[k]).map(([k, l]) => ({ key: k, label: l, url: draft[k] })),
    ...(draft.extra_links || []).map((x, i) => ({ extra: i, label: x.label, url: x.url })),
  ];
  const videoBox = (v, i, cls) => `<div class="${cls} pg-del-wrap"><video controls preload="metadata" playsinline src="${esc(media(v.video_url))}"></video>
      <button class="pg-x" data-vdel="${i}" title="Remove this video">Remove</button></div>`;

  const render = () => {
    const d = draft, ch = changes();
    const photo = d.photo_url || d.card_url;
    const vids = d.videos.map((v, i) => ({ ...v, i }));
    $("#pgState").innerHTML = ch.length
      ? `${ch.length} change${ch.length > 1 ? "s" : ""} not live yet: ${ch.map((k) => FIELDS.find((f) => f[0] === k)[1]).join(", ")}${mine.length ? " · includes your waiting request" : ""}`
      : "No change yet. Edit anything below — this preview shows the result.";
    $("#pgSend").disabled = !ch.length || JSON.stringify(draft) === JSON.stringify(base) && !!mine.length;
    $("#pgSend").textContent = mine.length && JSON.stringify(draft) === JSON.stringify(base) ? "Waiting for approval" : "Send for approval";
    $("#pgPreview").innerHTML = `
      <div class="artist-layout pg-edit">
        <aside class="artist-side">
          <div class="artist-photo pg-photo">${photo ? `<img src="${esc(media(photo))}" alt="">` : `<div class="pg-empty">No photo yet</div>`}
            <button class="pg-pen" id="penPhoto" title="Change your photo (also used in the artists list)">✎</button></div>
          <div class="btn-glass" style="cursor:default">Book ${esc(d.name)} now</div>
          <div class="pg-links">${links().map((l) => `<button class="pg-chip" ${l.key ? `data-lk="${l.key}"` : `data-lx="${l.extra}"`} title="Edit or remove">${esc(l.label)}</button>`).join("")}
            <button class="pg-chip pg-plus" id="addLink" title="Add a link">+</button></div>
          ${vids.filter((v) => v.vertical).map((v) => videoBox(v, v.i, "video-v")).join("")}
        </aside>
        <section>
          <div class="artist-head"><h1>${esc(d.name)}</h1>
            ${editingText ? `<input type="text" id="edTag" class="pg-in" placeholder="Tagline (e.g. labels, collectives)" value="${esc(d.tagline || "")}">` : `<p class="tag">${esc(d.tagline || "")}</p>`}</div>
          ${editingText
            ? `<div class="artist-bio glass"><textarea id="edBio" class="pg-in" style="min-height:260px" placeholder="Your biography">${esc(d.bio || "")}</textarea>
                <div class="pg-row"><button class="btn primary small" id="edOk">Done</button><button class="btn small" id="edCancel">Cancel</button>
                <span class="muted" style="font-size:.85rem">To change your artist name, write to your Floriqa Agent.</span></div></div>`
            : `${d.bio ? `<div class="artist-bio glass">${esc(d.bio)}</div>` : `<div class="artist-bio glass muted">No biography yet.</div>`}
               <div class="pg-row" style="margin:-.4rem 0 1rem"><button class="btn small" id="edText">✎ Edit tagline & bio</button></div>`}
          ${vids.filter((v) => !v.vertical).map((v) => videoBox(v, v.i, "video-h")).join("")}
          <div class="tracks glass">
            ${d.tracks.map((t, i) => `<div class="t"><div class="pg-row" style="justify-content:space-between;margin-bottom:.4rem"><strong style="margin:0">${esc(t.title)}</strong>
              <span><button class="pg-x inline" data-tren="${i}">Rename</button><button class="pg-x inline" data-tdel="${i}">Remove</button></span></div>
              <audio controls preload="none" src="${esc(media(t.audio_url))}"></audio></div>`).join("") || `<p class="muted">No tracks yet.</p>`}
            <div class="pg-row" style="margin-top:1rem"><button class="btn small" id="addTrack">+ Add a track</button><button class="btn small" id="addVideo">+ Add a video</button>
              <span class="muted" style="font-size:.82rem">MP3 or WAV, MP4 video · 50 MB max</span></div>
          </div>
          <div class="glass pg-gallery">
            ${d.gallery.map((u, i) => `<div class="pg-del-wrap"><a href="${esc(media(u))}" target="_blank"><img loading="lazy" src="${esc(media(u))}" alt=""></a><button class="pg-x" data-gdel="${i}" title="Remove">×</button></div>`).join("")}
            <button class="pg-addph" id="addPhoto">+<span>Add photos</span></button>
          </div>
        </section>
      </div>`;
    wire();
  };

  const linkModal = (cur0 = {}) => new Promise((res) => {
    const box = document.createElement("div"); box.className = "card modal"; box.style.cssText = "inset:auto;top:14vh;left:50%;transform:translateX(-50%);width:min(460px,92vw);bottom:auto;overflow:visible";
    const used = LINK_TYPES.filter(([k]) => draft[k] && k !== cur0.key).map(([k]) => k);
    box.innerHTML = `<h3 style="margin-bottom:.8rem">${cur0.url ? "Edit link" : "Add a link"}</h3>
      <label class="field"><span>Type</span><select id="lkType" ${cur0.url ? "disabled" : ""}>
        ${LINK_TYPES.filter(([k]) => !used.includes(k)).map(([k, l]) => `<option value="${k}" ${cur0.key === k ? "selected" : ""}>${l}</option>`).join("")}
        <option value="_other" ${cur0.extra !== undefined ? "selected" : ""}>Other (Resident Advisor, Bandcamp, Beatport…)</option></select></label>
      <label class="field" id="lkLabelF"><span>Name shown on the page</span><input type="text" id="lkLabel" maxlength="30" value="${esc(cur0.extra !== undefined ? cur0.label : "")}" placeholder="e.g. Resident Advisor"></label>
      <label class="field"><span>Link</span><input type="url" id="lkUrl" placeholder="https://…" value="${esc(cur0.url || "")}"></label>
      <div class="pg-row" style="margin-top:.6rem"><button class="btn primary" id="lkOk">${cur0.url ? "Save" : "Add"}</button>
        ${cur0.url ? `<button class="btn danger" id="lkDel">Remove link</button>` : ""}<button class="btn" id="lkNo">Cancel</button></div>`;
    document.body.appendChild(box);
    const sync = () => $("#lkLabelF", box).style.display = $("#lkType", box).value === "_other" ? "" : "none"; sync();
    $("#lkType", box).onchange = sync;
    const close = (v) => { box.remove(); res(v); };
    $("#lkNo", box).onclick = () => close(null);
    if ($("#lkDel", box)) $("#lkDel", box).onclick = () => close({ remove: true });
    $("#lkOk", box).onclick = () => {
      const url = $("#lkUrl", box).value.trim(), type = $("#lkType", box).value, label = $("#lkLabel", box).value.trim();
      if (!/^https?:\/\/\S+\.\S+/i.test(url)) return toast("Paste a full link starting with https://", "err");
      if (type === "_other" && !label) return toast("Give this link a name.", "err");
      close({ type, url, label });
    };
  });

  const wire = () => {
    $("#penPhoto").onclick = async () => {
      let [f] = await pick("image/*"); if (!f) return;
      f = await Floriqa.cropImage(f, { aspect: 1, title: "Crop — your photo (artist page + artists list)" }); if (!f) return;
      busy(true); const u = await upload(f); busy(false); if (u) { draft.photo_url = u; draft.card_url = u; render(); }
    };
    $("#addLink").onclick = async () => {
      const r = await linkModal(); if (!r) return;
      if (r.type === "_other") (draft.extra_links ||= []).push({ label: r.label, url: r.url }); else draft[r.type] = r.url;
      render();
    };
    $$("[data-lk]").forEach((b) => b.onclick = async () => {
      const k = b.dataset.lk, r = await linkModal({ key: k, url: draft[k] }); if (!r) return;
      draft[k] = r.remove ? null : r.url; render();
    });
    $$("[data-lx]").forEach((b) => b.onclick = async () => {
      const i = +b.dataset.lx, x = draft.extra_links[i], r = await linkModal({ extra: i, label: x.label, url: x.url }); if (!r) return;
      if (r.remove) draft.extra_links.splice(i, 1); else draft.extra_links[i] = { label: r.label || x.label, url: r.url };
      render();
    });
    if ($("#edText")) $("#edText").onclick = () => { editingText = true; render(); $("#edBio").focus(); };
    if ($("#edOk")) $("#edOk").onclick = () => { draft.tagline = $("#edTag").value.trim() || null; draft.bio = $("#edBio").value.trim() || null; editingText = false; render(); };
    if ($("#edCancel")) $("#edCancel").onclick = () => { editingText = false; render(); };
    $$("[data-tdel]").forEach((b) => b.onclick = () => { if (confirm(`Remove "${draft.tracks[+b.dataset.tdel].title}" from your page?`)) { draft.tracks.splice(+b.dataset.tdel, 1); render(); } });
    $$("[data-tren]").forEach((b) => b.onclick = () => { const t = draft.tracks[+b.dataset.tren], n = prompt("Track title:", t.title); if (n && n.trim()) { t.title = n.trim().slice(0, 120); render(); } });
    $$("[data-vdel]").forEach((b) => b.onclick = () => { if (confirm("Remove this video from your page?")) { draft.videos.splice(+b.dataset.vdel, 1); render(); } });
    $$("[data-gdel]").forEach((b) => b.onclick = () => { draft.gallery.splice(+b.dataset.gdel, 1); render(); });
    $("#addTrack").onclick = async () => {
      const files = await pick("audio/*", true); if (!files.length) return;
      busy(true, `Uploading ${files.length} track${files.length > 1 ? "s" : ""}…`);
      for (const f of files) { const u = await upload(f); if (u) draft.tracks.push({ title: fileTitle(f.name), audio_url: u }); }
      busy(false); render();
    };
    $("#addVideo").onclick = async () => {
      const files = await pick("video/*", true); if (!files.length) return;
      busy(true, "Uploading video…");
      for (const f of files) { const vert = await isVerticalVideo(f); const u = await upload(f); if (u) draft.videos.push({ title: fileTitle(f.name), video_url: u, vertical: vert }); }
      busy(false); render();
    };
    $("#addPhoto").onclick = async () => {
      const files = await pick("image/*", true); if (!files.length) return;
      busy(true);
      for (const f of files) { const u = await upload(f); if (u) draft.gallery.push(u); }
      busy(false); render();
    };
  };

  $("#pgSend").onclick = async () => {
    if (editingText) $("#edOk").click();
    const changed = payload();
    if (!Object.keys(changed).length) return toast("You haven't changed anything.", "err");
    const { error } = await sb.rpc("floriqa_submit_profile_request", { p_artist: artist.id, p_proposed: changed });
    if (error) return toast("Error: " + error.message, "err");
    toast("Sent to Floriqa for approval."); loadPage();
  };
  $$("#reqList .pg-req").forEach((el) => el.onclick = () => showRequest((reqs || []).find((r) => r.id === el.dataset.id)));
  render();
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

boot();

// =============== SETTINGS ===============
async function loadSettings() {
  const myName = artist?.person || me.admin_name || "";
  accountSettings($("#account"), { name: myName, email: me.email, redirect: location.origin + location.pathname,
    onName: (n) => { if (artist) { artist.person = n; (me.artists || []).forEach((x) => { if (x.id === artist.id) x.person = n; }); $("#who").textContent = `${n} · ${artist.kind === "member" ? "Artist" : "Team"}`; } } });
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
    const { data } = await sb.rpc("floriqa_whoami"); me = data;
    artist = me.artists[+$("#artistSwitch").value] || artist;
  });
}
