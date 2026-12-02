// Floriqa admin — facturation des artistes (RIB) et contrats de performance
// Utilise les variables globales de admin.js (sb, esc, toast, $, $$, user, me, SITE, mail, fmtDate).
const CT_STATUS = {
  draft: ["Draft — not shared yet", "new"],
  sent: ["Waiting for the promoter", "in_progress"],
  completed: ["Completed by the promoter — waiting for the signed copy and deposit", "in_progress"],
  signed: ["Signed + deposit received", "accepted"],
};
const BILL_FIELDS = [
  ["legal_name", "Artist's real name (fee invoice and contract)"], ["id_number", "CIN / passport n°"], ["id_date", "Issued on"],
  ["ministry_no", "Ministry of Culture registration n°"], ["ministry_date", "Registration date"], ["profession", "Profession (e.g. DJ / Producteur)"],
  ["residence_country", "Country of residence"], ["billing_line", "Billing on promo material (e.g. Vulum (Kolok - Steyoyoke))"],
  ["bank_holder", "Account holder"], ["bank_name", "Bank"], ["bank_branch", "Branch"], ["rib", "RIB"], ["iban", "IBAN"], ["bic", "BIC / SWIFT"],
];

async function getBilling(artistId) {
  if (!artistId) return null;
  const { data } = await sb.from("floriqa_artist_billing").select("*").eq("artist_id", artistId).maybeSingle();
  return data;
}

// ---------- fiche artiste : facturation & réglages du contrat ----------
async function mountBilling(box, a) {
  const b = (await getBilling(a.id)) || { profession: "DJ / Producteur", residence_country: "Tunisie", guests: 5, passes: 2, arrival_minutes: 60, drink_tickets: 10, meal_buyout: "40 TND", deposit_pct: 50, cancel_days: 30 };
  const missing = !b.legal_name || !(b.rib || b.iban);
  box.innerHTML = `
    <h3>Billing &amp; contract</h3>
    <p class="muted" style="margin:.3rem 0 .8rem">Private: only this artist's managers and full-access admins see it. Used in the contracts (the fee is paid to this account) and for the fee invoice in the artist's real name.</p>
    ${missing ? `<p style="color:#ffd27a;margin-bottom:.6rem">⚠️ Fill in at least the real name and the RIB or IBAN before preparing a contract.</p>` : ""}
    <form id="blForm">
      <div class="row2">${BILL_FIELDS.map(([k, l]) => `<label class="field"><span>${l}</span><input type="text" name="${k}" value="${esc(b[k] ?? (k === "billing_line" ? `${a.name}${a.tagline ? ` (${a.tagline})` : ""}` : ""))}"></label>`).join("")}</div>
      <label class="field" style="max-width:320px"><span>Currency the artist is paid in (fee shown in this currency)</span>
        <select name="currency">${["TND", "€", "$", "£"].map((c) => `<option ${((b.currency || "TND") === c) ? "selected" : ""}>${c}</option>`).join("")}</select></label>
      <label class="field"><span>Technical rider (article 12)</span><textarea name="rider" style="min-height:150px" placeholder="${esc(FloriqaContract.DEFAULT_RIDER)}">${esc(b.rider || "")}</textarea></label>
      <button class="btn primary" type="submit">Save billing &amp; contract settings</button>
    </form>`;
  $("#blForm", box).onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target), row = { artist_id: a.id, updated_at: new Date().toISOString() };
    [...BILL_FIELDS.map((x) => x[0]), "rider"].forEach((k) => row[k] = String(fd.get(k) || "").trim() || null);
    row.currency = fd.get("currency") || "TND";
    const { error } = await sb.from("floriqa_artist_billing").upsert(row);
    if (error) return toast("Error: " + error.message, "err");
    toast("Billing saved."); mountBilling(box, a);
  };
}

// ---------- booking -> données du contrat ----------
function parseFee(fee, artistCur = "TND") {
  const s = String(fee || "").trim();
  const offerCur = /TND/i.test(s) ? "TND" : "€";
  const amount = s.replace(/[^0-9.,]/g, "").replace(",", ".");
  // le cachet du contrat est toujours dans la devise de l'artiste ; l'offre d'origine est gardée pour la conversion
  return { fee_amount: offerCur === artistCur ? amount : "", fee_currency: artistCur, offer_amount: amount, offer_currency: offerCur,
    show_eur: artistCur !== "€" };
}
// taux du jour : combien de [devise] pour 1 €
async function eurRate(cur) {
  const code = { "€": "EUR", "$": "USD", "£": "GBP" }[cur] || cur;
  if (code === "EUR") return 1;
  try { const j = await (await fetch("https://open.er-api.com/v6/latest/EUR")).json(); return j.rates?.[code] || null; } catch { return null; }
}
function parsePerformances(b) {
  const split = (v) => String(v || "").split(/;\s*/).filter(Boolean);
  const times = split(b.perf_time), durs = split(b.duration), b2bs = split(b.b2b);
  const days = String(b.dates || "").split(/,\s*(?=[A-Z][a-z]{2},)/);
  if (times.length <= 1) return [{ date: b.dates || "", time: b.perf_time || "", duration: b.duration || "", b2b: b.b2b || "" }];
  const pick = (list, day) => (list.find((x) => x.startsWith(day + ":")) || "").slice(day.length + 1).trim();
  return times.map((t) => {
    const i = t.indexOf(": ");
    const day = i > 0 ? t.slice(0, i) : "";
    return { date: day || days[0] || "", time: i > 0 ? t.slice(i + 2) : t, duration: pick(durs, day), b2b: pick(b2bs, day) };
  });
}
function prefill(b, a, bill) {
  bill = bill || {};
  return {
    event: b.event, capacity: b.capacity || "", venue: b.venue, event_dates: b.dates, lineup: b.lineup || "", city: b.city, country: b.country,
    performances: parsePerformances(b), perf_type: "DJ Set",
    arrival_minutes: 60, loge: "",
    ...parseFee(b.fee, bill.currency || "TND"), deposit_pct: 50, balance_method: "le jour de la performance, avant le début de celle-ci",
    // réglés au cas par cas dans chaque contrat (valeurs proposées par défaut)
    guests: 5, passes: 2, drink_tickets: 10, meal_buyout: "40 TND", cancel_days: 30,
    transport: { by: b.transport ? "promoter" : "artist", details: b.transport_details || "" },
    accommodation: { by: b.accommodation ? "promoter" : "artist", details: b.accommodation_details || "" },
    hospitality: b.hospitality ? (b.hospitality_details || "") : "",
    billing_line: bill.billing_line || (a ? `${a.name}${a.tagline ? ` (${a.tagline})` : ""}` : b.artist_name),
    rider: bill.rider || "", extra: "",
  };
}

// ---------- carte « Contract » dans une demande de booking ----------
async function mountContract(box, b, a) {
  const { data: c } = await sb.from("floriqa_contracts").select("*").eq("booking_id", b.id).maybeSingle();
  const link = c ? `${SITE}contract.html?k=${c.token}` : "";
  const full = c ? { ...c, artist: a?.name || b.artist_name } : null;
  if (!b.artist_id) { box.innerHTML = `<h3>Contract</h3><p class="muted">Link this request to an artist first.</p>`; return; }
  box.innerHTML = `
    <div class="toolbar"><h3 class="grow">Contract</h3>${c ? `<span class="badge ${CT_STATUS[c.status][1]}">${CT_STATUS[c.status][0]}</span>` : ""}</div>
    ${!c ? `<p class="muted" style="margin:.3rem 0 .8rem">Prepare the contract: most of it is filled from this request. You set the variable parts, then send the link to the promoter, who completes their company details.</p>
      <button class="btn primary" id="ctNew">Prepare the contract</button>`
    : `<p class="muted" style="margin:.3rem 0 .6rem">N° <b>${esc(c.number)}</b> · fee ${esc(FloriqaContract.money(c.data.fee_amount, c.data.fee_currency))} · Floriqa commission ${c.commission_pct}% = <b>${esc(FloriqaContract.money(Math.round((+c.data.fee_amount || 0) * c.commission_pct) / 100, c.data.fee_currency))}</b>
        ${c.completed_at ? ` · completed by the promoter on ${fmtDate(c.completed_at)}` : ""}</p>
      ${c.status !== "draft" ? `<div class="toolbar"><input type="text" readonly value="${esc(link)}" class="grow" style="max-width:520px" id="ctLink">
        <button class="btn small" id="ctCopy">Copy</button><a class="btn small" target="_blank" href="${esc(link)}">Open ↗</a>
        <button class="btn small" id="ctInsert">Insert in my reply</button></div>` : ""}
      <div class="toolbar">
        <button class="btn small" id="ctPdf">View / download PDF</button>
        ${["draft", "sent"].includes(c.status) ? `<button class="btn small" id="ctEdit">Edit</button>` : ""}
        ${c.status === "draft" ? `<button class="btn small primary" id="ctSend">Get the link for the promoter</button>` : ""}
        ${c.status === "completed" ? `<button class="btn small" id="ctReopen">Reopen for the promoter</button><button class="btn small primary" id="ctSigned">Signed copy + deposit received</button>` : ""}
        ${c.status === "signed" ? `<button class="btn small" id="ctUnsign">Undo "signed"</button>` : ""}
      </div>`}`;
  const reload = () => mountContract(box, b, a);
  if (!c) return $("#ctNew", box).onclick = async () => {
    const bill = await getBilling(b.artist_id);
    if (!bill || !bill.legal_name || !(bill.rib || bill.iban)) {
      if (!confirm("The artist's billing details (real name, RIB) are missing — the contract will show blanks. Fill them in Artists → Billing & contract. Continue anyway?")) return;
    }
    openContractForm(b, a, null, prefill(b, a, bill), bill || {}, reload);
  };
  $("#ctPdf", box).onclick = () => previewContract(full);
  if ($("#ctEdit", box)) $("#ctEdit", box).onclick = async () => openContractForm(b, a, c, c.data, (await getBilling(b.artist_id)) || c.billing, reload);
  if ($("#ctSend", box)) $("#ctSend", box).onclick = async () => { await sb.from("floriqa_contracts").update({ status: "sent", updated_at: new Date().toISOString() }).eq("id", c.id); toast("The link is ready. Send it to the promoter."); reload(); };
  if ($("#ctCopy", box)) $("#ctCopy", box).onclick = () => Floriqa.copyText(link);
  if ($("#ctInsert", box)) $("#ctInsert", box).onclick = () => {
    const ta = $("#msgForm textarea"); if (!ta) return;
    ta.value = (ta.value ? ta.value + "\n\n" : "") + `Here is the contract for ${b.artist_name}. Please complete your details here: ${link}\nThen download it, sign it and send it back to ${FloriqaContract.AGENCY.mail} with the proof of the deposit payment.`;
    ta.focus(); ta.scrollIntoView({ block: "center" });
  };
  if ($("#ctReopen", box)) $("#ctReopen", box).onclick = async () => {
    if (!confirm("Let the promoter edit their details again?")) return;
    await sb.from("floriqa_contracts").update({ status: "sent", emailed_at: null, updated_at: new Date().toISOString() }).eq("id", c.id); reload();
  };
  if ($("#ctSigned", box)) $("#ctSigned", box).onclick = async () => {
    if (!confirm("Confirm you received the signed contract AND the deposit? The booking becomes Confirmed.")) return;
    await sb.from("floriqa_contracts").update({ status: "signed", updated_at: new Date().toISOString() }).eq("id", c.id);
    await sb.from("floriqa_bookings").update({ status: "confirmed" }).eq("id", b.id);
    toast("Booking confirmed."); await loadBookings(); showBooking(b.id);
  };
  if ($("#ctUnsign", box)) $("#ctUnsign", box).onclick = async () => { await sb.from("floriqa_contracts").update({ status: "completed" }).eq("id", c.id); reload(); };
}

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
  m.innerHTML = `
    <div class="toolbar" style="margin:0 0 .6rem"><h3 class="grow">Contract — ${esc(a?.name || b.artist_name)}</h3><button class="btn" data-cancel>Cancel</button></div>
    <form id="ctForm">
      <p class="muted" style="margin-bottom:.8rem">Pre-filled from the booking request. The promoter will add their company or personal details and the contact person on the day.</p>
      <h4>Event</h4>
      <div class="row2">${inp("event", "Event")}${inp("capacity", "Capacity")}</div>
      ${inp("venue", "Venue")}
      <div class="row2">${inp("event_dates", "Event date(s)")}${inp("lineup", "Line-up")}</div>
      <div class="row2">${inp("city", "City")}${inp("country", "Country")}</div>
      <h4>Performance(s)</h4>
      <div id="ctPerfs">${(d.performances?.length ? d.performances : [{}]).map(perfRow).join("")}</div>
      <button type="button" class="btn small" id="ctPerfAdd" style="margin-bottom:.8rem">+ Add a performance</button>
      <div class="row2">${inp("perf_type", "Type of performance")}${inp("arrival_minutes", "Artist present before the set (minutes)", "number", 'min="0"')}</div>
      ${inp("loge", "Dressing room (loge)")}
      <h4>Offer</h4>
      <div class="row2">${inp("fee_amount", "Net fee", "text", 'inputmode="decimal" required')}
        <label class="field"><span>Currency (the artist's)</span><select name="fee_currency">${["TND", "€", "$", "£"].map((x) => `<option ${(d.fee_currency || "TND") === x ? "selected" : ""}>${x}</option>`).join("")}</select></label></div>
      <p class="muted" id="ctOffer" style="margin:-.3rem 0 .6rem"></p>
      <div class="row2" style="align-items:end">
        <label class="field" style="display:flex;gap:.5rem;align-items:center"><input type="checkbox" name="show_eur" ${d.show_eur ? "checked" : ""} style="width:auto"> <span style="margin:0">Show the € equivalent (informative only)</span></label>
        ${inp("eur_rate", "Rate: 1 € = … (artist's currency)", "text", 'inputmode="decimal"')}</div>
      <div class="row2">${inp("deposit_pct", "Deposit (%) — booking confirmed only once paid", "number", 'min="0" max="100"')}${inp("balance_method", "Balance paid")}</div>
      <p class="muted" id="ctMoney" style="margin:-.3rem 0 .8rem"></p>
      ${inp("offer_extra", "Extras on top of the fee (optional, e.g. + transport)")}
      <h4>Hospitality &amp; access</h4>
      <div class="row2">${inp("guests", "Guest list (people)", "number", 'min="0"')}${inp("passes", "Team passes (accompagnateurs)", "number", 'min="0"')}</div>
      <div class="row2">${inp("drink_tickets", "Drink tickets", "number", 'min="0"')}${inp("meal_buyout", "Meal buyout if no meal")}</div>
      ${inp("hospitality", "Hospitality details (optional)")}
      ${charge("transport", "Transport")}
      ${charge("accommodation", "Accommodation")}
      <h4>Other</h4>
      <div class="row2">${inp("cancel_days", "Cancellation notice (days)", "number", 'min="0"')}${inp("billing_line", "Artist billing on promo material")}</div>
      <label class="field"><span>Technical rider (article 12) — leave empty to use the artist's rider</span><textarea name="rider" style="min-height:110px">${v("rider")}</textarea></label>
      <label class="field"><span>Special conditions (optional, added before article 13)</span><textarea name="extra" style="min-height:70px">${v("extra")}</textarea></label>
      <div class="toolbar"><button class="btn" type="button" id="ctPreview">Preview PDF</button><span class="grow"></span>
        <button class="btn" type="submit" data-mode="draft">Save draft</button>
        <button class="btn primary" type="submit" data-mode="sent">Save &amp; get the promoter link</button></div>
    </form>`;
  document.body.appendChild(m);
  const form = $("#ctForm", m);
  const bindPerf = () => $$("[data-prm]", m).forEach((x) => x.onclick = () => { if ($$(".ct-perf", m).length > 1) x.closest(".ct-perf").remove(); });
  bindPerf();
  $("#ctPerfAdd", m).onclick = () => { $("#ctPerfs", m).insertAdjacentHTML("beforeend", perfRow()); bindPerf(); };
  const read = () => {
    const fd = new FormData(form), o = { ...d };
    ["event", "capacity", "venue", "event_dates", "lineup", "city", "country", "perf_type", "loge", "fee_amount", "fee_currency", "balance_method", "offer_extra", "meal_buyout", "hospitality", "billing_line", "rider", "extra"]
      .forEach((k) => o[k] = String(fd.get(k) ?? "").trim());
    ["arrival_minutes", "deposit_pct", "guests", "passes", "drink_tickets", "cancel_days"].forEach((k) => o[k] = fd.get(k) === "" ? null : Number(fd.get(k)));
    o.fee_amount = o.fee_amount.replace(/\s/g, "").replace(",", ".");
    o.show_eur = !!fd.get("show_eur");
    o.eur_rate = String(fd.get("eur_rate") || "").replace(",", ".").trim();
    if (o.eur_rate !== d.eur_rate) o.rate_date = new Date().toLocaleDateString("fr-FR");
    o.transport = { by: fd.get("transport_by"), details: String(fd.get("transport_details") || "").trim() };
    o.accommodation = { by: fd.get("accommodation_by"), details: String(fd.get("accommodation_details") || "").trim() };
    o.performances = $$(".ct-perf", m).map((r) => Object.fromEntries($$("[data-p]", r).map((i) => [i.dataset.p, i.value.trim()]))).filter((p) => p.date || p.time);
    return o;
  };
  const money = () => { const f = FloriqaContract.feeParts(read()); $("#ctMoney", m).textContent = f.amount ? `Deposit ${FloriqaContract.money(f.dep, f.cur)} · balance ${FloriqaContract.money(f.rest, f.cur)} · Floriqa commission 15% = ${FloriqaContract.money(Math.round(f.amount * 15) / 100, f.cur)} (separate invoice)` : ""; };
  form.addEventListener("input", money); money();
  // taux du jour + conversion de l'offre du promoteur dans la devise de l'artiste
  const offerNote = () => {
    const cur = form.fee_currency.value, rate = Number(String(form.eur_rate.value).replace(",", "."));
    if (!d.offer_amount || d.offer_currency === cur) return $("#ctOffer", m).textContent = "";
    $("#ctOffer", m).textContent = `The promoter offered ${FloriqaContract.money(d.offer_amount, d.offer_currency)}` +
      (rate && d.offer_currency === "€" ? ` ≈ ${FloriqaContract.money(Math.round(d.offer_amount * rate), cur)} at today's rate. Check the net fee in ${cur}.` : `. Enter the net fee in ${cur}.`);
  };
  const refreshRate = async () => {
    const cur = form.fee_currency.value;
    const r = await eurRate(cur);
    if (r && !form.eur_rate.value) { form.eur_rate.value = Math.round(r * 10000) / 10000; d.rate_date = new Date().toLocaleDateString("fr-FR"); }
    if (r && !form.fee_amount.value && d.offer_amount && d.offer_currency === "€" && cur !== "€") form.fee_amount.value = Math.round(d.offer_amount * r);
    offerNote(); money();
  };
  form.fee_currency.addEventListener("change", () => { form.eur_rate.value = ""; form.show_eur.checked = form.fee_currency.value !== "€"; refreshRate(); });
  refreshRate();
  $("[data-cancel]", m).onclick = () => m.remove();
  $("#ctPreview", m).onclick = () => previewContract({ number: c?.number || "(draft)", data: read(), billing: bill, promoter: c?.promoter || {}, artist: a?.name || b.artist_name });
  let mode = "draft";
  $$("button[type=submit]", m).forEach((x) => x.addEventListener("click", () => mode = x.dataset.mode));
  form.onsubmit = async (e) => {
    e.preventDefault();
    const data = read();
    if (!data.fee_amount || !isFinite(+data.fee_amount)) return toast("Enter the net fee (numbers only).", "err");
    const status = mode === "sent" ? "sent" : (c?.status || "draft");
    let error;
    if (c) ({ error } = await sb.from("floriqa_contracts").update({ data, billing: bill, status, updated_at: new Date().toISOString() }).eq("id", c.id));
    else {
      const { data: num } = await sb.rpc("floriqa_contract_number");
      ({ error } = await sb.from("floriqa_contracts").insert({ booking_id: b.id, artist_id: b.artist_id, number: num, data, billing: bill, status, created_by: user.id }));
    }
    if (error) return toast("Error: " + error.message, "err");
    m.remove(); toast(status === "sent" ? "Saved. Copy the link or insert it in your reply to the promoter." : "Draft saved."); done();
  };
}

// aperçu du contrat dans la page (sans téléchargement), avec bouton PDF
function previewContract(c) {
  const w = document.createElement("div");
  w.className = "confirm-overlay";
  w.style.alignItems = "flex-start"; w.style.overflow = "auto"; w.style.zIndex = "500";
  w.innerHTML = `<div style="width:min(860px,100%);margin:2rem auto">
      <div class="toolbar" style="justify-content:flex-end;margin-bottom:.6rem;gap:.5rem;display:flex">
        <button class="btn" data-close>Close</button><button class="btn primary" data-pdf>Download PDF</button></div>
      <div class="ct-paper">${FloriqaContract.html(c)}</div></div>`;
  document.body.appendChild(w);
  FloriqaContract.preload(); // charge l'outil PDF pendant la lecture
  w.querySelector("[data-close]").onclick = () => w.remove();
  w.addEventListener("click", (e) => { if (e.target === w) w.remove(); });
  w.querySelector("[data-pdf]").onclick = async (e) => {
    const btn = e.currentTarget; btn.disabled = true; btn.textContent = "Preparing…";
    try { await FloriqaContract.pdf(c); } catch (err) { toast("PDF failed: " + (err?.message || err), "err"); }
    btn.disabled = false; btn.textContent = "Download PDF";
  };
}
