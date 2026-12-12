// Floriqa admin — facturation des artistes, fiche d'accord, contrats, alertes, feuille de route, calendrier
// Utilise les variables globales de admin.js (sb, esc, toast, $, $$, user, me, SITE, mail, fmtDate, bookings, loadBookings, showBooking).
const CT_STATUS = {
  draft: ["Draft — not shared yet", "new"],
  sent: ["Waiting for the promoter", "in_progress"],
  completed: ["Completed by the promoter", "in_progress"],
  signed: ["Signed + deposit received — confirmed", "accepted"],
};
const BILL_FIELDS = [
  ["legal_name", "Artist's real name (fee invoice and contract)"], ["id_number", "CIN / passport n°"], ["id_date", "Issued on"],
  ["ministry_no", "Ministry of Culture registration n°"], ["ministry_date", "Registration date"], ["profession", "Profession (e.g. DJ / Producteur)"],
  ["billing_line", "Billing on promo material (e.g. Vulum (Kolok - Steyoyoke))"],
  ["bank_holder", "Account holder"], ["bank_name", "Bank"], ["bank_branch", "Branch"], ["rib", "RIB"], ["iban", "IBAN"], ["bic", "BIC / SWIFT"],
];

// ---------- pays ----------
const ISO = "AF AX AL DZ AS AD AO AI AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BA BW BR BN BG BF BI CV KH CM CA KY CF TD CL CN CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FO FJ FI FR GF PF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI XK KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG MK NO OM PK PW PS PA PG PY PE PH PL PT PR QA RE RO RU RW BL KN LC MF PM VC WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA KR SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM TC TV UG UA AE GB US UY UZ VU VA VE VN VG VI YE ZM ZW".split(" ");
const nameEN = new Intl.DisplayNames(["en"], { type: "region" }), nameFR = new Intl.DisplayNames(["fr"], { type: "region" });
const COUNTRIES = ISO.map((c) => ({ c, en: nameEN.of(c), fr: nameFR.of(c) })).sort((a, b) => a.en.localeCompare(b.en));
const norm = (x) => String(x || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const codeOf = (name) => { const n = norm(name); if (!n) return null; if (/^[a-z]{2}$/.test(n)) return n.toUpperCase(); return (COUNTRIES.find((x) => norm(x.en) === n || norm(x.fr) === n) || {}).c || null; };
const countryName = (c, lang = "en") => (COUNTRIES.find((x) => x.c === c) || {})[lang] || c;
const flag = (c) => c && /^[A-Z]{2}$/.test(c) ? String.fromCodePoint(...[...c].map((ch) => 0x1F1E6 + ch.charCodeAt(0) - 65)) : "";
const fmtDay = (d) => d ? new Date(String(d).slice(0, 10) + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "";

// ---------- visa (base publique Passport Index : indication, à vérifier) ----------
let visaTable = null;
async function loadVisa() {
  if (visaTable) return visaTable;
  try {
    const t = await (await fetch("https://cdn.jsdelivr.net/gh/ilyankou/passport-index-dataset@master/passport-index-tidy-iso2.csv")).text();
    visaTable = {};
    t.split("\n").slice(1).forEach((l) => { const [a, b, r] = l.trim().split(","); if (a && b) visaTable[a + b] = r; });
  } catch { visaTable = {}; }
  return visaTable;
}
const VRANK = (r) => r === undefined ? 99 : r === "-1" || /^\d+$/.test(r) || r === "visa free" ? 0 : r === "eta" ? 1 : r === "visa on arrival" ? 2 : r === "e-visa" ? 3 : r === "visa required" ? 4 : 5;
const VLABEL = (r) => r === "-1" ? "home country" : /^\d+$/.test(r) ? `visa-free (${r} days)` : r || "unknown";
async function visaCheck(nats, dest) {
  if (!dest || !nats?.length) return null;
  const t = await loadVisa();
  const best = nats.map((n) => ({ n, r: t[n + dest] })).sort((a, b) => VRANK(a.r) - VRANK(b.r))[0];
  if (!best || best.r === undefined) return { needed: null, label: "no data", passport: best?.n };
  return { needed: VRANK(best.r) >= 3, warn: VRANK(best.r) >= 1, label: VLABEL(best.r), passport: best.n };
}

// taux du jour : combien de [devise] pour 1 €
let rates = null;
async function eurRate(cur) {
  const code = { "€": "EUR", "$": "USD", "£": "GBP" }[cur] || cur;
  if (code === "EUR") return 1;
  try { rates ||= (await (await fetch("https://open.er-api.com/v6/latest/EUR")).json()).rates; return rates?.[code] || null; } catch { return null; }
}

async function getBilling(artistId) {
  if (!artistId) return null;
  const { data } = await sb.from("floriqa_artist_billing").select("*").eq("artist_id", artistId).maybeSingle();
  return data;
}

// ---------- fiche artiste : facturation ----------
async function mountBilling(box, a) {
  const b = (await getBilling(a.id)) || { profession: "DJ / Producteur", residence_country: "Tunisie", residence_code: "TN", currency: "TND", nationalities: ["TN"] };
  const missing = !b.legal_name || !(b.rib || b.iban);
  const nats = (b.nationalities || []).map((c) => countryName(c)).join(", ");
  box.innerHTML = `
    <h3>Billing &amp; contract</h3>
    <p class="muted" style="margin:.3rem 0 .8rem">Private: only this artist's Floriqa Agents and full-access admins see it. Used in the contracts (the fee is paid to this account), for the fee invoice in the artist's real name, and for the visa check.</p>
    ${missing ? `<p style="color:#b5651d;margin-bottom:.6rem">⚠️ Fill in at least the real name and the RIB or IBAN before preparing a contract.</p>` : ""}
    <datalist id="ctyList">${COUNTRIES.map((x) => `<option value="${esc(x.en)}">`).join("")}</datalist>
    <form id="blForm">
      <div class="row2">${BILL_FIELDS.map(([k, l]) => `<label class="field"><span>${l}</span><input type="text" name="${k}" value="${esc(b[k] ?? (k === "billing_line" ? `${a.name}${a.tagline ? ` (${a.tagline})` : ""}` : ""))}"></label>`).join("")}</div>
      <div class="row2">
        <label class="field"><span>Nationality / nationalities (comma separated)</span><input type="text" name="nats" list="ctyList" value="${esc(nats)}" placeholder="Tunisia, France"></label>
        <div class="field"><span>Country of residence</span><p style="margin:.4rem 0 0"><b>${esc(countryName(a.residence_code || "TN"))}</b> <span class="muted">— set in the artist profile above</span></p></div>
      </div>
      <div class="row2">
        <label class="field"><span>Currency the artist is paid in</span><select name="currency">${["TND", "€", "$", "£"].map((c) => `<option ${((b.currency || "TND") === c) ? "selected" : ""}>${c}</option>`).join("")}</select></label>
      </div>
      <label class="field"><span>Technical rider (appendix 1)</span><textarea name="rider" style="min-height:150px" placeholder="${esc(FloriqaContract.DEFAULT_RIDER)}">${esc(b.rider || "")}</textarea></label>
      <button class="btn primary" type="submit">Save billing &amp; contract settings</button>
    </form>`;
  $("#blForm", box).onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target), row = { artist_id: a.id, updated_at: new Date().toISOString() };
    [...BILL_FIELDS.map((x) => x[0]), "rider"].forEach((k) => row[k] = String(fd.get(k) || "").trim() || null);
    row.currency = fd.get("currency") || "TND";
    const natList = String(fd.get("nats") || "").split(/[,;]+/).map((x) => x.trim()).filter(Boolean);
    const codes = natList.map(codeOf);
    if (codes.some((x) => !x)) return toast(`Unknown country: ${natList[codes.indexOf(null)]}`, "err");
    row.nationalities = codes;
    row.residence_code = a.residence_code || "TN";
    row.residence_country = countryName(row.residence_code, "fr");
    const { error } = await sb.from("floriqa_artist_billing").upsert(row);
    if (error) return toast("Error: " + error.message, "err");
    toast("Billing saved."); mountBilling(box, a);
  };
}

// ---------- montants ----------
function parseFee(fee) {
  const s = String(fee || "").trim();
  const code = (s.match(/(€|[A-Z]{3})\s*$/) || [])[1];
  return { amount: Number(s.replace(/[^0-9.,]/g, "").replace(",", ".")) || 0, cur: code === "EUR" || !code ? "€" : code };
}
async function feeInArtistCur(fee, artistCur) {
  const f = parseFee(fee);
  if (f.cur === artistCur) return f.amount;
  const r1 = await eurRate(f.cur), r2 = await eurRate(artistCur);
  return r1 && r2 ? Math.round(f.amount / r1 * r2) : null;
}

// ---------- alertes en haut d'une demande ----------
async function mountAlerts(box, b) {
  const out = [];
  const bill = b.artist_id ? await getBilling(b.artist_id) : null;
  const today = new Date(new Date().toDateString());
  if (b.artist_id && b.event_days?.length) {
    const { data: cal } = await sb.rpc("floriqa_artist_calendar", { p_artist: b.artist_id });
    const clash = (cal || []).filter((x) => x.booking_id !== b.id && b.event_days.some((d) => Math.abs(new Date(d) - new Date(x.day)) <= 86400000));
    clash.forEach((x) => out.push(["err", `📅 ${x.status === "confirmed" ? "Already CONFIRMED" : "Other request"} on ${fmtDay(x.day)}: ${esc(x.event || "")} (${esc(x.city || "")})${x.hold_until ? ` — on hold until ${fmtDay(x.hold_until)}` : ""}`]));
  }
  if (b.hold_until) { const exp = new Date(b.hold_until) < today; out.push([exp ? "err" : "info", `⏳ Date on hold until ${fmtDay(b.hold_until)}${exp ? " — expired" : ""}`]); }
  const dest = b.country_code || codeOf(b.country);
  if (bill && dest && dest !== (bill.residence_code || "TN")) {
    const v = await visaCheck(bill.nationalities || [], dest);
    if (v) out.push([v.needed ? "err" : v.warn ? "info" : "ok", `🛂 ${flag(v.passport)} ${esc(countryName(v.passport))} passport → ${flag(dest)} ${esc(countryName(dest))}: <b>${esc(v.label)}</b>${v.needed ? " — visa needed (indication only: check with the embassy)" : ""}`]);
  } else if (!bill && b.artist_id) out.push(["info", "🛂 Add the artist's nationalities in Artists → Billing &amp; contract to get the visa check."]);
  if (b.deal?.dress?.mode === "refused") out.push(["err", `👔 Dress code refused — no contract can be sent. <button class="btn small" data-insert="dress">Insert a polite decline</button>`]);
  const { data: hist } = await sb.rpc("floriqa_promoter_history", { p_email: b.email });
  if (hist) {
    const fl = hist.flag;
    out.push([fl?.blacklisted ? "err" : "info", `👤 Promoter history: ${hist.total ?? 0} request(s), ${hist.confirmed ?? 0} confirmed, ${hist.cancelled ?? 0} cancelled/unsuccessful${hist.late_deposits ? `, ${hist.late_deposits} late deposit(s)` : ""}${fl?.blacklisted ? " — <b>BLACKLISTED</b>" : ""}${fl?.note ? ` — last note: ${esc(fl.note)}` : ""}
      <button class="btn small" data-flag>Notes &amp; blacklist</button>`]);
  }
  const color = { err: "rgba(220,60,80,.12)", info: "rgba(34,58,92,.07)", ok: "rgba(40,160,90,.1)" };
  box.innerHTML = out.map(([k, t]) => `<div style="padding:.5rem .7rem;border-radius:8px;margin-bottom:.4rem;background:${color[k]};font-size:.88rem">${t}</div>`).join("");
  $$("[data-insert]", box).forEach((x) => x.onclick = () => {
    const t = $("#msgForm textarea"); if (!t) return;
    t.value = x.dataset.insert === "fee"
      ? `Hello ${b.promoter},\n\nThank you very much for your interest in ${b.artist_name}. Unfortunately the offer is below what we can accept for this date. If you can review the fee, we would be happy to discuss it.\n\nBest regards,`
      : `Hello ${b.promoter},\n\nThank you for your offer for ${b.artist_name}. The artist does not follow event dress codes or themes, so unfortunately we can't confirm under this condition. If the dress code is not mandatory for the artist, we'd be happy to move forward.\n\nBest regards,`;
    t.focus(); t.scrollIntoView({ block: "center" });
  });
  const fb = $("[data-flag]", box);
  if (fb) fb.onclick = () => promoterBox(b, hist.flag, () => mountAlerts(box, b));
}

// ---------- fenêtre « Notes & blacklist » d'un promoteur ----------
async function promoterBox(b, flag, done) {
  const email = (b.email || "").toLowerCase();
  const wrap = document.createElement("div");
  wrap.className = "confirm-overlay";
  wrap.innerHTML = `<div class="card confirm-box pr-box" role="dialog" aria-modal="true">
    <h3>${esc(b.promoter || "Promoter")} <span class="muted" style="font-weight:400;font-size:.85rem">${esc(email)}</span></h3>
    <div class="pr-radio">
      <label><input type="radio" name="bl" value="0" ${flag?.blacklisted ? "" : "checked"}> <span>✅ Not blacklisted</span></label>
      <label><input type="radio" name="bl" value="1" ${flag?.blacklisted ? "checked" : ""}> <span>⛔ Blacklisted</span></label>
    </div>
    <h4 style="margin:1rem 0 .4rem">Notes history <span class="muted" style="font-weight:400">(visible to Floriqa Agents)</span></h4>
    <div class="pr-notes"><p class="muted">Loading…</p></div>
    <label class="field" style="margin-top:.8rem"><span>Add a new note</span><textarea rows="3" placeholder="e.g. Paid the deposit late, very friendly on site…"></textarea></label>
    <div class="toolbar" style="justify-content:flex-end;margin-top:1rem"><button class="btn" data-no>Close</button><button class="btn primary" data-yes>Save</button></div></div>`;
  const close = () => { wrap.remove(); document.removeEventListener("keydown", key); };
  const key = (e) => { if (e.key === "Escape") close(); };
  wrap.onclick = (e) => { if (e.target === wrap) close(); };
  $("[data-no]", wrap).onclick = close;
  document.addEventListener("keydown", key);
  document.body.appendChild(wrap);
  const { data: notes } = await sb.from("floriqa_promoter_notes").select("*").eq("email", email).order("created_at", { ascending: false });
  const label = { blacklist: "⛔ Blacklisted", unblacklist: "✅ Removed from blacklist" };
  $(".pr-notes", wrap).innerHTML = (notes || []).map((n) => `<div class="pr-note ${n.kind !== "note" ? "pr-" + n.kind : ""}">
      <div class="muted" style="font-size:.78rem">${new Date(n.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}${n.author_name ? " · " + esc(n.author_name) : ""}</div>
      <div>${n.kind !== "note" ? `<b>${label[n.kind]}</b>${n.note && n.note !== label[n.kind] ? " — " : ""}` : ""}${n.note !== label[n.kind] ? esc(n.note).replace(/\n/g, "<br>") : ""}</div></div>`).join("") || `<p class="muted">No notes yet.</p>`;
  $("textarea", wrap).focus();
  $("[data-yes]", wrap).onclick = async () => {
    const black = $("input[name=bl]:checked", wrap).value === "1";
    const text = $("textarea", wrap).value.trim();
    const changed = black !== !!flag?.blacklisted;
    if (!changed && !text) return close();
    const name = me?.display_name || user.email;
    const rows = [];
    if (changed) rows.push({ email, kind: black ? "blacklist" : "unblacklist", note: text || label[black ? "blacklist" : "unblacklist"], author: user.id, author_name: name });
    else rows.push({ email, kind: "note", note: text, author: user.id, author_name: name });
    const { error: e1 } = await sb.from("floriqa_promoter_notes").insert(rows);
    if (e1) return toast("Error: " + e1.message, "err");
    const { error: e2 } = await sb.from("floriqa_promoter_flags").upsert({ email, note: text || flag?.note || null, blacklisted: black, updated_by: user.id, updated_at: new Date().toISOString() });
    if (e2) return toast("Error: " + e2.message, "err");
    toast(changed ? (black ? "Promoter blacklisted." : "Promoter removed from the blacklist.") : "Note added.");
    close(); done();
  };
}

// ---------- fiche d'accord (négociation) ----------
function mountDeal(box, b, reload) {
  const d = b.deal || {}, rec = d.recording || {}, dr = d.dress || {}, sp = d.sponsor || {}, ex = d.exclusivity || {};
  const sel = (name, opts, v) => `<select name="${name}">${opts.map(([k, l]) => `<option value="${k}" ${String(v ?? opts[0][0]) === k ? "selected" : ""}>${l}</option>`).join("")}</select>`;
  box.innerHTML = `
    <details ${Object.keys(d).length ? "" : "open"}><summary style="cursor:pointer"><h3 style="display:inline">Deal terms</h3> <span class="muted">— agreed during the negotiation, they shape the contract</span></summary>
    <form id="dlForm" style="margin-top:.8rem">
      <div class="row2">
        <label class="field"><span>Recording / broadcast</span>${sel("rec_mode", [["none", "Not allowed"], ["audio", "Audio recording"], ["video", "Video recording"], ["live", "Live stream"]], rec.mode)}</label>
        <label class="field"><span>Recording terms (use, duration…)</span><input type="text" name="rec_terms" value="${esc(rec.terms || "")}"></label>
      </div>
      <div class="row2">
        <label class="field"><span>Extra fee for the recording (optional)</span><input type="text" name="rec_fee" value="${esc(rec.fee || "")}"></label>
        <label class="field"><span>Promoter may film / photograph the artist for promo</span>${sel("media", [["yes", "Yes"], ["no", "No"]], d.promoter_media === false ? "no" : "yes")}</label>
      </div>
      <div class="row2">
        <label class="field"><span>Mandatory dress code / theme</span>${sel("dress_mode", [["none", "None (artist free)"], ["accepted", "Yes — accepted by the artist"], ["refused", "Yes — refused (blocks the contract)"]], dr.mode)}</label>
        <label class="field"><span>Dress code description</span><input type="text" name="dress_desc" value="${esc(dr.desc || "")}" placeholder="all white, costume…"></label>
      </div>
      <div class="row2">
        <label class="field"><span>Brand / sponsor association</span>${sel("sp_allowed", [["no", "Not allowed"], ["yes", "Allowed"]], sp.allowed ? "yes" : "no")}</label>
        <label class="field"><span>Brands allowed</span><input type="text" name="sp_details" value="${esc(sp.details || "")}"></label>
      </div>
      <div class="row2">
        <label class="field"><span>Billing position on the poster</span><input type="text" name="billing_position" value="${esc(d.billing_position || "")}" placeholder="headliner, co-headliner…"></label>
        <label class="field"><span>Exclusivity: radius (km) / days before &amp; after</span><span style="display:flex;gap:.4rem"><input type="number" min="0" name="ex_km" value="${esc(ex.km || "")}" placeholder="km"><input type="number" min="0" name="ex_days" value="${esc(ex.days || "")}" placeholder="days"></span></label>
      </div>
      <div class="row2">
        <label class="field"><span>Soundcheck</span><input type="text" name="soundcheck" value="${esc(d.soundcheck || "")}"></label>
        <label class="field"><span>Curfew (forced end time)</span><input type="text" name="curfew" value="${esc(d.curfew || "")}"></label>
      </div>
      <div class="row2">
        <label class="field"><span>Hold this date until (option)</span><input type="date" name="hold_until" value="${esc(b.hold_until || "")}"></label>
        <span></span>
      </div>
      <button class="btn primary" type="submit">Save deal terms</button>
    </form></details>`;
  $("#dlForm", box).onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target), g = (k) => String(fd.get(k) || "").trim();
    const deal = {
      recording: { mode: g("rec_mode"), terms: g("rec_terms"), fee: g("rec_fee") },
      promoter_media: g("media") !== "no",
      dress: { mode: g("dress_mode"), desc: g("dress_desc") },
      sponsor: { allowed: g("sp_allowed") === "yes", details: g("sp_details") },
      billing_position: g("billing_position"), soundcheck: g("soundcheck"), curfew: g("curfew"),
      exclusivity: { km: g("ex_km"), days: g("ex_days") },
    };
    const { error } = await sb.from("floriqa_bookings").update({ deal, hold_until: g("hold_until") || null }).eq("id", b.id);
    if (error) return toast("Error: " + error.message, "err");
    toast("Deal terms saved."); reload();
  };
}

// ---------- booking -> données du contrat ----------
function parsePerformances(b) {
  const split = (v) => String(v || "").split(/;\s*/).filter(Boolean);
  const times = split(b.perf_time), durs = split(b.duration), b2bs = split(b.b2b);
  if (times.length <= 1) return [{ date: b.dates || "", time: b.perf_time || "", duration: b.duration || "", b2b: b.b2b || "" }];
  const pick = (list, day) => (list.find((x) => x.startsWith(day + ":")) || "").slice(day.length + 1).trim();
  return times.map((t) => { const i = t.indexOf(": "); const day = i > 0 ? t.slice(0, i) : ""; return { date: day, time: i > 0 ? t.slice(i + 2) : t, duration: pick(durs, day), b2b: pick(b2bs, day) }; });
}
async function prefill(b, a, bill) {
  bill = bill || {};
  const dest = b.country_code || codeOf(b.country), home = a?.residence_code || bill.residence_code || "TN";
  // même pays que la résidence de l'artiste : devise du pays ; sinon euros
  const cur = Floriqa.dealCurrency(dest, home), offer = parseFee(b.fee);
  const intl = !!dest && dest !== home;
  const v = intl ? await visaCheck(bill.nationalities || [], dest) : null;
  const rate = await eurRate(cur);
  const conv = offer.cur === cur ? offer.amount : await feeInArtistCur(b.fee, cur);
  return {
    event: b.event, capacity: b.capacity || "", venue: b.venue, event_dates: b.dates, lineup: b.lineup || "", city: b.city, country: b.country,
    performances: parsePerformances(b), perf_type: "DJ Set", arrival_minutes: 60,
    fee_amount: conv == null ? "" : String(conv), fee_currency: cur,
    offer_amount: offer.amount, offer_currency: offer.cur,
    show_eur: cur !== "€", eur_rate: rate ? String(Math.round(rate * 10000) / 10000) : "", rate_date: new Date().toLocaleDateString("fr-FR"),
    deposit_pct: 50, deposit_days: 7, balance_method: "le jour de la performance, avant le début de celle-ci",
    guests: 2, passes: 2, drink_tickets: 4, meal_buyout: cur === "TND" ? "40 TND" : "", cancel_days: 30,
    international: intl, visa_needed: !!v?.needed, visa_note: v?.needed ? `${countryName(v.passport, "fr")} → ${countryName(dest, "fr")}` : "", visa_days: 45,
    travel: { by: "promoter", travelers: 1, class: "économique", baggage: "" },
    transport: { by: b.transport ? "promoter" : "artist", details: b.transport_details || "" },
    accommodation: { by: b.accommodation || intl ? "promoter" : "artist", details: b.accommodation_details || "" },
    hospitality: b.hospitality ? (b.hospitality_details || "") : "",
    billing_line: bill.billing_line || (a ? `${a.name}${a.tagline ? ` (${a.tagline})` : ""}` : b.artist_name),
    rider: "", extra: "", deal: b.deal || {},
  };
}

// ---------- carte « Contract » ----------
async function mountContract(box, b, a) {
  if (!box) return;
  if (!b.artist_id) { box.innerHTML = `<h3>Contract</h3><p class="muted">Link this request to an artist first.</p>`; return; }
  const { data: c } = await sb.from("floriqa_contracts").select("*").eq("booking_id", b.id).maybeSingle();
  const link = c ? `${SITE}contract.html?k=${c.token}` : "";
  const bkInfo = { organization: b.organization, promoter: b.promoter, phone: b.phone, email: b.email };
  const full = c ? { ...c, booking: bkInfo, artist: a?.name || b.artist_name } : null;
  const blocked = b.deal?.dress?.mode === "refused";
  const today = new Date(new Date().toDateString());
  const overdue = c && c.status === "completed" && c.deposit_due && new Date(c.deposit_due) < today;
  const money = (n) => FloriqaContract.money(n, c?.data?.fee_currency);
  box.innerHTML = `
    <div class="toolbar"><h3 class="grow">Contract</h3>${c ? `<span class="badge ${CT_STATUS[c.status][1]}">${CT_STATUS[c.status][0]}</span>` : ""}</div>
    ${!c ? (blocked ? `<p style="color:#c0392b">The dress code was refused in the deal terms: no contract can be prepared.</p>`
      : `<p class="muted" style="margin:.3rem 0 .8rem">Most of the contract is filled from this request, the deal terms and the artist's billing. You set the rest, sign, then send the link to the promoter.</p>
      <button class="btn primary" id="ctNew">Prepare the contract</button>`)
    : `<p class="muted" style="margin:.3rem 0 .6rem">N° <b>${esc(c.number)}</b> · ${c.lang === "en" ? "English" : "Français"} · fee ${esc(money(c.data.fee_amount))} · Floriqa commission ${c.commission_pct}% = <b>${esc(money(Math.round((+c.data.fee_amount || 0) * c.commission_pct) / 100))}</b> (separate invoice)</p>
      <div style="font-size:.88rem;margin-bottom:.6rem;line-height:1.7">
        ${c.agency_sign ? `✓ Signed by the agency (${esc(c.agency_sign.name)}, ${fmtDate(c.agency_sign.at)})<br>` : ""}
        ${c.completed_at ? `✓ Completed by the promoter (${fmtDate(c.completed_at)})<br>` : ""}
        ${c.promoter_sign ? `✓ Signed online by ${esc(c.promoter_sign.name)} (${fmtDate(c.promoter_sign.at)}${c.promoter_sign.ip ? `, IP ${esc(c.promoter_sign.ip)}` : ""})<br>` : c.status === "completed" ? `… Waiting for the promoter's signature (online or by e-mail)<br>` : ""}
        ${c.deposit_due && c.status !== "signed" ? `${overdue ? `<b style="color:#c0392b">⚠️ Deposit overdue since ${fmtDay(c.deposit_due)}</b>` : `Deposit due by ${fmtDay(c.deposit_due)}`}${c.reminders ? ` · ${c.reminders} reminder(s) sent` : ""}<br>` : ""}
        ${(c.proof || []).length ? `📎 Proof(s) of deposit: ${c.proof.map((x, i) => `<a href="#" data-proof="${i}">${esc(x.name)}</a>`).join(", ")}<br>` : ""}
      </div>
      ${c.status !== "draft" ? `<div class="toolbar"><input type="text" readonly value="${esc(link)}" class="grow" style="max-width:520px">
        <button class="btn small" id="ctCopy">Copy</button><a class="btn small" target="_blank" href="${esc(link)}">Open ↗</a>
        <button class="btn small" id="ctInsert">Insert in my reply</button></div>` : ""}
      <div class="toolbar">
        <button class="btn small" id="ctPdf">View / download PDF</button>
        ${["draft", "sent"].includes(c.status) ? `<button class="btn small" id="ctEdit">Edit</button>` : ""}
        ${c.status === "draft" ? `<button class="btn small primary" id="ctSend">Sign &amp; get the promoter link</button>` : ""}
        ${c.status === "completed" ? `<button class="btn small" id="ctRemind">Send a deposit reminder</button><button class="btn small" id="ctReopen">Reopen for the promoter</button><button class="btn small primary" id="ctSigned">Signed + deposit received</button>` : ""}
        ${c.status === "signed" ? `<button class="btn small" id="ctUnsign">Undo "confirmed"</button>` : ""}
      </div>
      <div id="rmBox" style="margin-top:.8rem"></div>`}`;
  const reload = () => mountContract(box, b, a);
  if (!c) {
    if ($("#ctNew", box)) $("#ctNew", box).onclick = async () => {
      const bill = await getBilling(b.artist_id);
      if ((!bill || !bill.legal_name || !(bill.rib || bill.iban)) &&
        !confirm("The artist's billing details (real name, RIB) are missing — the contract will show blanks. Fill them in Artists → Billing & contract. Continue anyway?")) return;
      toast("Preparing…");
      openContractForm(b, a, null, await prefill(b, a, bill), bill || {}, reload);
    };
    return;
  }
  $("#ctPdf", box).onclick = () => previewContract(full);
  $$("[data-proof]", box).forEach((x) => x.onclick = async (e) => {
    e.preventDefault(); const p = c.proof[+x.dataset.proof];
    const { data, error } = await sb.storage.from("floriqa-contracts").createSignedUrl(p.path, 600, { download: p.name });
    if (error) return toast("Error: " + error.message, "err");
    window.open(data.signedUrl, "_blank");
  });
  if ($("#ctEdit", box)) $("#ctEdit", box).onclick = async () => {
    const bill = (await getBilling(b.artist_id)) || c.billing;
    openContractForm(b, a, c, { ...c.data, deal: b.deal || c.data.deal || {} }, bill, reload);
  };
  if ($("#ctSend", box)) $("#ctSend", box).onclick = async () => {
    await sb.from("floriqa_contracts").update({ status: "sent", agency_sign: { name: me.display_name || user.email, at: new Date().toISOString() }, updated_at: new Date().toISOString() }).eq("id", c.id);
    toast("Signed by the agency. Send the link to the promoter."); reload();
  };
  if ($("#ctCopy", box)) $("#ctCopy", box).onclick = () => Floriqa.copyText(link);
  if ($("#ctInsert", box)) $("#ctInsert", box).onclick = () => {
    const ta = $("#msgForm textarea"); if (!ta) return;
    ta.value = (ta.value ? ta.value + "\n\n" : "") + (c.lang === "en"
      ? `Here is the contract for ${b.artist_name}, already signed by our agency: ${link}\nPlease complete your details, sign it online and upload the proof of the deposit payment on the same page.`
      : `Voici le contrat pour ${b.artist_name}, déjà signé par notre agence : ${link}\nMerci de compléter vos informations, de le signer en ligne et de déposer la preuve du paiement de l'avance sur la même page.`);
    ta.focus(); ta.scrollIntoView({ block: "center" });
  };
  if ($("#ctRemind", box)) $("#ctRemind", box).onclick = async () => {
    if (!confirm("Send a deposit reminder e-mail to the promoter now?")) return;
    const r = await mail({ type: "deposit_reminder", id: c.id });
    toast(r && r.ok !== false ? "Reminder sent to the promoter." : "Could not send the reminder.", r && r.ok !== false ? "ok" : "err"); reload();
  };
  if ($("#ctReopen", box)) $("#ctReopen", box).onclick = async () => {
    if (!confirm("Let the promoter edit their details again? Their online signature will be removed.")) return;
    await sb.from("floriqa_contracts").update({ status: "sent", emailed_at: null, promoter_sign: null, deposit_due: null, updated_at: new Date().toISOString() }).eq("id", c.id); reload();
  };
  if ($("#ctSigned", box)) $("#ctSigned", box).onclick = async () => {
    if (!confirm("Confirm you have the signed contract AND the deposit? The booking becomes Confirmed.")) return;
    await sb.from("floriqa_contracts").update({ status: "signed", updated_at: new Date().toISOString() }).eq("id", c.id);
    await sb.from("floriqa_bookings").update({ status: "confirmed", hold_until: null }).eq("id", b.id);
    toast("Booking confirmed."); if (typeof loadBookings === "function") { await loadBookings(); showBooking(b.id); } else reload();
  };
  if ($("#ctUnsign", box)) $("#ctUnsign", box).onclick = async () => { await sb.from("floriqa_contracts").update({ status: "completed" }).eq("id", c.id); reload(); };
  if (["completed", "signed"].includes(c.status)) mountRoadmap($("#rmBox", box), c, reload);
}

// ---------- feuille de route (logistique, hors contrat) ----------
const RM_FIELDS = [["arrival", "Artist arrival (time / flight)"], ["pickup", "Pick-up / driver (name, phone)"], ["hotel", "Hotel (name, address, check-in)"],
  ["soundcheck", "Soundcheck"], ["set", "Set time (confirmed)"], ["loge", "Dressing room"], ["liaison", "Liaison on site (name, phone)"], ["guests", "Guest list contact / deadline"], ["notes", "Notes"]];
function mountRoadmap(box, c, reload) {
  const r = c.roadmap || {}, pr = r.promoter || {}, mg = r.manager || {};
  box.innerHTML = `<details><summary style="cursor:pointer"><b>Roadmap (day-of logistics)</b> <span class="muted">— shown to the artist and their team in their panel</span></summary>
    ${Object.keys(pr).length ? `<p class="muted" style="margin:.5rem 0">From the promoter${r.promoter_at ? ` (${fmtDate(r.promoter_at)})` : ""}:</p>
      <dl class="kv">${RM_FIELDS.filter(([k]) => pr[k]).map(([k, l]) => `<dt>${l}</dt><dd>${esc(pr[k])}</dd>`).join("")}</dl>` : `<p class="muted" style="margin:.5rem 0">The promoter hasn't filled in their part yet (on the contract page).</p>`}
    <form id="rmForm" style="margin-top:.6rem"><p class="muted" style="margin-bottom:.4rem">Your part (overrides / additions):</p>
      <div class="row2">${RM_FIELDS.map(([k, l]) => `<label class="field"><span>${l}</span><input type="text" name="${k}" value="${esc(mg[k] || "")}"></label>`).join("")}</div>
      <button class="btn small primary" type="submit">Save roadmap</button></form></details>`;
  $("#rmForm", box).onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target), manager = Object.fromEntries(RM_FIELDS.map(([k]) => [k, String(fd.get(k) || "").trim()]).filter(([, v]) => v));
    const { error } = await sb.from("floriqa_contracts").update({ roadmap: { ...r, manager, manager_at: new Date().toISOString() } }).eq("id", c.id);
    if (error) return toast("Error: " + error.message, "err");
    toast("Roadmap saved."); reload();
  };
}

// ---------- formulaire du contrat ----------
function openContractForm(b, a, c, d, bill, done) {
  d = JSON.parse(JSON.stringify(d || {}));
  const m = document.createElement("div");
  m.className = "card modal";
  const v = (k) => esc(d[k] ?? "");
  const inp = (k, l, type = "text", extra = "") => `<label class="field"><span>${l}</span><input type="${type}" name="${k}" value="${v(k)}" ${extra}></label>`;
  const perfRow = (p = {}) => `<div class="ct-perf row2" style="grid-template-columns:1.2fr 1.2fr .8fr 1fr auto;align-items:end">
      <label class="field"><span>Date</span><input type="text" data-p="date" value="${esc(p.date || "")}"></label>
      <label class="field"><span>Set time</span><input type="text" data-p="time" value="${esc(p.time || "")}" placeholder="1:00 AM – 4:00 AM"></label>
      <label class="field"><span>Duration</span><input type="text" data-p="duration" value="${esc(p.duration || "")}" placeholder="3 h"></label>
      <label class="field"><span>B2B with</span><input type="text" data-p="b2b" value="${esc(p.b2b || "")}"></label>
      <button type="button" class="btn small danger" data-prm style="margin-bottom:.9rem">×</button></div>`;
  const charge = (k, l) => `<div class="row2"><label class="field"><span>${l} paid by</span><select name="${k}_by"><option value="artist" ${d[k]?.by !== "promoter" ? "selected" : ""}>The artist</option><option value="promoter" ${d[k]?.by === "promoter" ? "selected" : ""}>The promoter</option></select></label>
      <label class="field"><span>${l} details</span><input type="text" name="${k}_details" value="${esc(d[k]?.details || "")}"></label></div>`;
  const chk = (k, l) => `<label class="field" style="display:flex;gap:.5rem;align-items:center"><input type="checkbox" name="${k}" ${d[k] ? "checked" : ""} style="width:auto"> <span style="margin:0">${l}</span></label>`;
  const tr = d.travel || {};
  const lang = c?.lang || (d.international ? "en" : "fr");
  m.innerHTML = `
    <div class="toolbar" style="margin:0 0 .6rem"><h3 class="grow">Contract — ${esc(a?.name || b.artist_name)}</h3><button class="btn" data-cancel>Cancel</button></div>
    <form id="ctForm">
      <p class="muted" style="margin-bottom:.8rem">Pre-filled from the request, the deal terms and the artist's billing. Clauses that don't apply are left out automatically.</p>
      <div class="row2" style="align-items:end">
        <label class="field"><span>Contract language</span><select name="lang"><option value="fr" ${lang === "fr" ? "selected" : ""}>Français</option><option value="en" ${lang === "en" ? "selected" : ""}>English</option></select></label>
        ${chk("international", "Abroad (outside the artist's country of residence)")}
      </div>
      <h4>Event</h4>
      <div class="row2">${inp("event", "Event")}${inp("capacity", "Capacity")}</div>
      ${inp("venue", "Venue")}
      <div class="row2">${inp("event_dates", "Event date(s)")}${inp("lineup", "Line-up")}</div>
      <div class="row2">${inp("city", "City")}${inp("country", "Country")}</div>
      <h4>Performance(s)</h4>
      <div id="ctPerfs">${(d.performances?.length ? d.performances : [{}]).map(perfRow).join("")}</div>
      <button type="button" class="btn small" id="ctPerfAdd" style="margin-bottom:.8rem">+ Add a performance</button>
      <div class="row2">${inp("perf_type", "Type of performance")}${inp("arrival_minutes", "Artist present before the set (minutes)", "number", 'min="0"')}</div>
      <h4>Offer</h4>
      <div class="row2">${inp("fee_amount", "Net fee (in the deal currency)", "text", 'inputmode="decimal" required')}
        <label class="field"><span>Currency</span><select name="fee_currency">${[...new Set(["€", d.fee_currency || "€", "TND"])].map((x) => `<option ${(d.fee_currency || "€") === x ? "selected" : ""}>${x}</option>`).join("")}</select></label></div>
      <p class="muted" id="ctOffer" style="margin:-.3rem 0 .6rem"></p>
      <div class="row2" style="align-items:end">${chk("show_eur", "Show the € equivalent (informative only)")}${inp("eur_rate", "Rate: 1 € = … (artist's currency)", "text", 'inputmode="decimal"')}</div>
      <div class="row2">${inp("deposit_pct", "Deposit (%) — booking confirmed only once paid", "number", 'min="0" max="100"')}${inp("deposit_days", "Deposit to be paid within (days of signature)", "number", 'min="1"')}</div>
      ${inp("balance_method", "Balance paid (French text)")}
      <p class="muted" id="ctMoney" style="margin:-.3rem 0 .8rem"></p>
      ${inp("offer_extra", "Extras on top of the fee (optional)")}
      <h4>Access &amp; hospitality</h4>
      <div class="row2">${inp("guests", "Guest list (people)", "number", 'min="0"')}${inp("passes", "Team passes", "number", 'min="0"')}</div>
      <div class="row2">${inp("drink_tickets", "Drink tickets", "number", 'min="0"')}${inp("meal_buyout", "Meal buyout if no meal")}</div>
      ${inp("hospitality", "Hospitality details (optional)")}
      <div id="ctDomestic">${charge("transport", "Transport")}</div>
      ${charge("accommodation", "Accommodation")}
      <div id="ctIntl">
        <h4>Abroad</h4>
        <div class="row2"><label class="field"><span>Flights paid by</span><select name="travel_by"><option value="promoter" ${tr.by !== "artist" ? "selected" : ""}>The promoter</option><option value="artist" ${tr.by === "artist" ? "selected" : ""}>The artist</option></select></label>
          <label class="field"><span>Travellers</span><input type="number" min="1" name="travelers" value="${esc(tr.travelers ?? 1)}"></label></div>
        <div class="row2"><label class="field"><span>Class</span><input type="text" name="travel_class" value="${esc(tr.class || "économique")}"></label>
          <label class="field"><span>Baggage</span><input type="text" name="baggage" value="${esc(tr.baggage || "")}" placeholder="one checked bag per person for equipment"></label></div>
        <div class="row2" style="align-items:end">${chk("visa_needed", "Visa needed (adds the visa clause)")}${inp("visa_days", "Visa documents sent at least … days before", "number", 'min="1"')}</div>
        ${inp("visa_note", "Visa note (e.g. Tunisie → France)")}
      </div>
      <h4>Other</h4>
      <div class="row2">${inp("cancel_days", "Cancellation notice (days)", "number", 'min="0"')}${inp("billing_line", "Artist billing on promo material")}</div>
      <label class="field"><span>Technical rider (appendix 1) — leave empty to use the artist's rider</span><textarea name="rider" style="min-height:90px">${v("rider")}</textarea></label>
      <label class="field"><span>Special conditions (optional)</span><textarea name="extra" style="min-height:60px">${v("extra")}</textarea></label>
      <p class="muted">Deal terms (recording, dress code, sponsors, exclusivity, curfew…) come from the "Deal terms" box of the request.</p>
      <div class="toolbar"><button class="btn" type="button" id="ctPreview">Preview</button><span class="grow"></span>
        <button class="btn" type="submit" data-mode="draft">Save draft</button>
        <button class="btn primary" type="submit" data-mode="sent">Sign &amp; get the promoter link</button></div>
    </form>`;
  document.body.appendChild(m);
  const form = $("#ctForm", m);
  const bindPerf = () => $$("[data-prm]", m).forEach((x) => x.onclick = () => { if ($$(".ct-perf", m).length > 1) x.closest(".ct-perf").remove(); });
  bindPerf();
  $("#ctPerfAdd", m).onclick = () => { $("#ctPerfs", m).insertAdjacentHTML("beforeend", perfRow()); bindPerf(); };
  const read = () => {
    const fd = new FormData(form), o = { ...d };
    ["event", "capacity", "venue", "event_dates", "lineup", "city", "country", "perf_type", "fee_amount", "fee_currency", "balance_method", "offer_extra", "meal_buyout", "hospitality", "billing_line", "rider", "extra", "visa_note"]
      .forEach((k) => o[k] = String(fd.get(k) ?? "").trim());
    ["arrival_minutes", "deposit_pct", "deposit_days", "guests", "passes", "drink_tickets", "cancel_days", "visa_days"].forEach((k) => o[k] = fd.get(k) === "" ? null : Number(fd.get(k)));
    o.fee_amount = o.fee_amount.replace(/\s/g, "").replace(",", ".");
    ["show_eur", "international", "visa_needed"].forEach((k) => o[k] = !!fd.get(k));
    const rate = String(fd.get("eur_rate") || "").replace(",", ".").trim();
    if (rate !== d.eur_rate) o.rate_date = new Date().toLocaleDateString("fr-FR");
    o.eur_rate = rate;
    o.transport = { by: fd.get("transport_by"), details: String(fd.get("transport_details") || "").trim() };
    o.accommodation = { by: fd.get("accommodation_by"), details: String(fd.get("accommodation_details") || "").trim() };
    o.travel = { by: fd.get("travel_by"), travelers: Number(fd.get("travelers") || 1), class: String(fd.get("travel_class") || "").trim(), baggage: String(fd.get("baggage") || "").trim() };
    o.performances = $$(".ct-perf", m).map((r) => Object.fromEntries($$("[data-p]", r).map((i) => [i.dataset.p, i.value.trim()]))).filter((p) => p.date || p.time);
    o.deal = b.deal || d.deal || {};
    o.lang = fd.get("lang");
    return o;
  };
  const sync = () => {
    const intl = form.international.checked;
    $("#ctIntl", m).style.display = intl ? "" : "none";
    $("#ctDomestic", m).style.display = intl ? "none" : "";
    const f = FloriqaContract.feeParts(read());
    $("#ctMoney", m).textContent = f.amount ? `Deposit ${FloriqaContract.money(f.dep, f.cur)} · balance ${FloriqaContract.money(f.rest, f.cur)} · Floriqa commission 15% = ${FloriqaContract.money(Math.round(f.amount * 15) / 100, f.cur)} (separate invoice)` : "";
    const cur = form.fee_currency.value, rate = Number(String(form.eur_rate.value).replace(",", "."));
    $("#ctOffer", m).textContent = d.offer_amount && d.offer_currency !== cur
      ? `The promoter offered ${FloriqaContract.money(d.offer_amount, d.offer_currency)}${rate && d.offer_currency === "€" ? ` ≈ ${FloriqaContract.money(Math.round(d.offer_amount * rate), cur)} at today's rate` : ""}. The contract shows the fee in ${cur}, the currency the artist is paid in.` : "";
  };
  form.addEventListener("input", sync); form.addEventListener("change", sync); sync();
  form.fee_currency.addEventListener("change", async () => { const r = await eurRate(form.fee_currency.value); form.eur_rate.value = r ? Math.round(r * 10000) / 10000 : ""; form.show_eur.checked = form.fee_currency.value !== "€"; sync(); });
  $("[data-cancel]", m).onclick = () => m.remove();
  const asContract = () => { const o = read(); return { number: c?.number || "(draft)", lang: o.lang, data: o, billing: bill, promoter: c?.promoter || {}, booking: { organization: b.organization, promoter: b.promoter, phone: b.phone, email: b.email }, agency_sign: c?.agency_sign, artist: a?.name || b.artist_name }; };
  $("#ctPreview", m).onclick = () => previewContract(asContract());
  let mode = "draft";
  $$("button[type=submit]", m).forEach((x) => x.addEventListener("click", () => mode = x.dataset.mode));
  form.onsubmit = async (e) => {
    e.preventDefault();
    const data = read(), lg = data.lang; delete data.lang;
    if (!data.fee_amount || !isFinite(+data.fee_amount)) return toast("Enter the net fee (numbers only).", "err");
    if (b.deal?.dress?.mode === "refused") return toast("The dress code was refused: no contract can be sent.", "err");
    const status = mode === "sent" ? "sent" : (c?.status || "draft");
    const agency_sign = mode === "sent" ? (c?.agency_sign || { name: me.display_name || user.email, at: new Date().toISOString() }) : (c?.agency_sign || null);
    let error;
    if (c) ({ error } = await sb.from("floriqa_contracts").update({ data, billing: bill, status, lang: lg, agency_sign, updated_at: new Date().toISOString() }).eq("id", c.id));
    else {
      const { data: num } = await sb.rpc("floriqa_contract_number");
      ({ error } = await sb.from("floriqa_contracts").insert({ booking_id: b.id, artist_id: b.artist_id, number: num, data, billing: bill, status, lang: lg, agency_sign, created_by: user.id,
        promoter: { kind: "company", company: b.organization || "", rep_name: b.promoter || "", contact_name: b.promoter || "", contact_phone: b.phone || "" } }));
    }
    if (error) return toast("Error: " + error.message, "err");
    m.remove(); toast(status === "sent" ? "Signed by the agency. Copy the link or insert it in your reply." : "Draft saved."); done();
  };
}

// aperçu du contrat dans la page, avec bouton PDF
function previewContract(c) {
  const w = document.createElement("div");
  w.className = "confirm-overlay";
  w.style.alignItems = "flex-start"; w.style.overflow = "auto"; w.style.zIndex = "500";
  w.innerHTML = `<div style="width:min(860px,100%);margin:2rem auto">
      <div class="toolbar" style="justify-content:flex-end;margin-bottom:.6rem;gap:.5rem;display:flex">
        <button class="btn" data-close>Close</button><button class="btn primary" data-pdf>Download PDF</button></div>
      <div class="ct-paper">${FloriqaContract.html(c)}</div></div>`;
  document.body.appendChild(w);
  FloriqaContract.preload();
  w.querySelector("[data-close]").onclick = () => w.remove();
  w.addEventListener("click", (e) => { if (e.target === w) w.remove(); });
  w.querySelector("[data-pdf]").onclick = async (e) => {
    const btn = e.currentTarget; btn.disabled = true; btn.textContent = "Preparing…";
    try { await FloriqaContract.pdf(c); } catch (err) { toast("PDF failed: " + (err?.message || err), "err"); }
    btn.disabled = false; btn.textContent = "Download PDF";
  };
}

// ---------- calendrier des dates ----------
function renderCalendar(box, list) {
  const rows = [];
  (list || []).forEach((b) => (b.event_days || []).forEach((d) => rows.push({ d, b })));
  const today = new Date().toISOString().slice(0, 10);
  const up = rows.filter((x) => x.d >= today && !["cancelled", "unsuccessful", "declined"].includes(x.b.status)).sort((x, y) => x.d.localeCompare(y.d));
  const byMonth = {};
  up.forEach((x) => (byMonth[x.d.slice(0, 7)] ||= []).push(x));
  const clash = (x) => up.some((y) => y.b.id !== x.b.id && y.b.artist_id && y.b.artist_id === x.b.artist_id && Math.abs(new Date(y.d) - new Date(x.d)) <= 86400000);
  box.innerHTML = `<h3 style="margin-bottom:.6rem">Upcoming dates</h3>` + (Object.entries(byMonth).map(([mth, l]) => `
    <h4 style="margin:.8rem 0 .4rem">${new Date(mth + "-15").toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</h4>
    ${l.map((x) => `<div class="list-item" data-cal="${x.b.id}" style="cursor:pointer;display:flex;justify-content:space-between;gap:.6rem;align-items:center">
      <div><b>${fmtDay(x.d)}</b> · ${esc(x.b.artist_name)} · ${esc(x.b.event)} <span class="muted">(${esc(x.b.city)})</span>
        ${clash(x) ? ` <span class="badge declined">double booking?</span>` : ""}
        ${x.b.hold_until ? ` <span class="badge">hold until ${fmtDay(x.b.hold_until)}</span>` : ""}</div>
      <span class="badge ${x.b.status === "confirmed" ? "accepted" : x.b.status === "new" ? "new" : "in_progress"}">${esc(x.b.status)}</span></div>`).join("")}`).join("")
    || `<p class="muted">No upcoming dates yet. (Exact dates are known for requests sent with the new form.)</p>`);
  $$("[data-cal]", box).forEach((x) => x.onclick = () => showBooking(x.dataset.cal));
}
