// Floriqa admin — onglet « Database » : base de prospection (lieux, festivals, promoteurs) et suivi par artiste.
// Utilise les variables globales de admin.js (sb, esc, toast, $, $$, user, me, SITE, mail, fmtDate, artists, bookings).
const PS = {
  to_contact: ["To contact", "new"],
  contacted: ["Contacted — waiting", "in_progress"],
  replied: ["Replied — to classify", "new"],
  positive: ["Positive", "accepted"],
  negative: ["Negative", "declined"],
  no_response: ["No response", "archived"],
  booked: ["Booked", "accepted"],
};
// ouvert aux bookings : une adresse dédiée (booking@, artists@, talent@, programmation@…) ou une mention qu'ils acceptent les candidatures / démos
const POPEN_MAIL = /^(booking|bookings|book|artists?|talent|programming|programmation|program|music|events?|agent|agency|demos?)[@._-]/i;
const POPEN_TXT = /(booking (email|e-mail|contact|form|inquir|request)|bookings? ?@|submit|submission|postuler|candidature|application|open to (demo|booking)|demos? (open|accepted|welcome)|formulaire de booking|booking form)/i;
// nombre de fois contacté (tous artistes confondus)
// contacts notés à la main, par canal (les e-mails envoyés sont comptés à part, automatiquement)
const pManual = (p) => (p.floriqa_prospect_contacts || []).reduce((m, c) => (m[c.channel] = (m[c.channel] || 0) + 1, m), {});
const pTimes = (p) => (p.floriqa_outreach || []).reduce((t, o) => t + (o.attempts || 0), 0) + (p.floriqa_prospect_contacts || []).length;
const pTimesTxt = (p) => { const n = pTimes(p); return n ? `contacted ${n} time${n > 1 ? "s" : ""}` : "never contacted"; };
// consignes publiées par le promoteur / label lui-même (ex. « Conditions : … » dans les notes de recherche)
const pReco = (p) => { const m = (p.list_notes || "").match(/(?:Conditions|Consignes?[^:;]{0,30})\s*:\s*(.+?)(?=\s*;\s*[A-ZÉ][^;:]{2,30}\s*:|$)/i); const t = m && m[1].trim(); return t && !/^aucune/i.test(t) ? t : ""; };
// le promoteur n'a publié aucune adresse pour le booking
const pNoBook = (p) => /^\s*(pas de (contact )?booking|aucun)/i.test(p.contact_method || "") || /pas de contact booking/i.test(p.list_notes || "");
// autres pistes, sans la phrase « Pas de booking public : » (déjà dite par la ligne du dessus)
const pLeads = (p) => (p.contact_method || "").replace(/^\s*(pas de (contact )?booking|aucun)[^:;—]*[:;—]\s*/i, "").replace(/^\s*(pas de (contact )?booking( public)?|aucun( contact)?( public)?)\.?\s*$/i, "").trim();
// adresses e-mail et liens en pastilles cliquables (comme les contacts du haut), une piste par ligne
const pLinks = (t) => esc(t || "—").split(/\s*;\s*/).map((seg) => seg.replace(/([\w.+-]+@[\w-]+(?:\.[\w-]+)+)|((?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/[^\s<),;]*)?)/gi, (m, mail, url) => {
  if (mail) return `<a class="ps-chip" href="mailto:${mail}">✉️ ${mail}</a>`;
  const u = url.replace(/[.,]+$/, ""), rest = url.slice(u.length);
  return `<a class="ps-chip" target="_blank" rel="noopener" href="${/^https?:/i.test(u) ? u : "https://" + u}">🔗 ${u.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")}</a>${rest}`;
})).join("<br>");
// liste fixe des contacts, du plus utile au moins utile pour un booking
const pMailRx = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, pUrlRx = /(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/[^\s<),;]*)?/gi;
const pChip = (href, txt, cls = "") => `<a class="ps-chip ${cls}" target="_blank" rel="noopener" href="${esc(href)}">${txt}</a>`;
const pMailChip = (m) => `<a class="ps-chip" href="mailto:${esc(m)}">✉️ ${esc(m)}</a>`;
const pUrlChip = (u) => { u = u.replace(/[.,]+$/, ""); return pChip(/^https?:/i.test(u) ? u : "https://" + u, `🔗 ${esc(u.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, ""))}`); };
// tri des pistes : adresses et formulaires pour le booking (★★★) / autres pistes
function pParse(p) {
  const demo = p.category === "demo", no = pNoBook(p);
  const segs = (no ? pLeads(p) : p.contact_method || "").split(/\s*;\s*/).filter(Boolean);
  const isBook = (t) => !no && !/priv|location|hire|rental|location de salle|presse|press/i.test(t) && (demo || /book|program|artist|talent|d[ée]mo|submi|postul|candidat|formulaire|form\b/i.test(t) || POPEN_MAIL.test((t.match(pMailRx) || [""])[0]));
  const bMails = [], bUrls = [], other = [];
  segs.forEach((t) => { if (isBook(t)) { (t.match(pMailRx) || []).forEach((m) => bMails.push(m)); (t.replace(pMailRx, "").replace(/\([^)]*\)/g, "").match(pUrlRx) || []).forEach((u) => bUrls.push(u)); if (!/[@.]/.test(t)) other.push(t); } else if (!(p.email && t.trim().replace(/[.\s]+$/, "") === p.email)) other.push(t); });
  if (!bMails.length && POPEN_MAIL.test(p.email || "")) bMails.push(p.email);
  return { demo, no, bMails, bUrls, other };
}
// meilleur niveau de contact disponible : 3, 2, 1 ou 0 étoile
const pBest = (p) => { if (p._best != null) return p._best; const c = pParse(p);
  return (p._best = c.bMails.length || c.bUrls.length ? 3 : c.other.length || p.contact_name || (p.email || "").match(pMailRx) ? 2 : p.phone || p.instagram || p.website || p.resident_advisor ? 1 : 0); };
// le prospect a-t-il ce canal de contact ?
const pHas = (p, ch) => { const c = pParse(p);
  return ch === "book" ? c.bMails.length > 0 : ch === "form" ? c.bUrls.length > 0 : ch === "other" ? c.other.length > 0 || !!p.contact_name
    : ch === "email" ? !!(p.email || "").match(pMailRx) : ch === "phone" || ch === "whatsapp" ? /\d{6}/.test((p.phone || "").replace(/\D/g, ""))
    : ch === "instagram" ? !!p.instagram : !!(p.website || p.resident_advisor); };
function pContactList(p) {
  const { demo, no, bMails, bUrls, other } = pParse(p);
  const ig = p.instagram ? pChip(p.instagram.startsWith("http") ? p.instagram : `https://instagram.com/${p.instagram.replace(/^@/, "")}`, `📷 ${esc(p.instagram.replace(/^https?:\/\/(www\.)?instagram\.com\//, "@").replace(/\/$/, "").replace(/^(?!@)/, "@"))}`, "ig") : "";
  const misc = [p.website ? pChip(p.website.startsWith("http") ? p.website : "https://" + p.website, "🌐 Website") : "", p.resident_advisor ? pChip(p.resident_advisor, "🎧 Resident Advisor") : ""].join("");
  const none = `<span class="muted">—</span>`;
  const man = pManual(p);
  const row = (lbl, v, lvl, key) => `<dt>${lbl}<span class="ps-eff" title="How well this channel leads to a booking">${"★".repeat(lvl)}<i>${"★".repeat(3 - lvl)}</i></span></dt><dd class="ps-cdd"><span class="ps-cv">${v || none}</span><span class="ps-cnt ${man[key] ? "on" : ""}" data-cnt="${key}" title="Contacts made through this channel">${man[key] || 0}</span></dd>`;
  const mails = (p.email || "").match(pMailRx) || [], phones = (p.phone || "").split(/\s*(?:[,;\/]|\bou\b|\bor\b)\s*/).filter((x) => /\d{6}/.test(x.replace(/\D/g, "")));
  return `<dl class="kv ps-kv ps-contacts">
    ${row(demo ? "Demo address" : "Booking address", [...new Set(bMails)].map(pMailChip).join(" ") || (no ? `<span class="muted">❌ None shared by the promoter</span>` : ""), 3, "book")}
    ${row(demo ? "Demo form link" : "Booking form link", [...new Set(bUrls)].map(pUrlChip).join(" "), 3, "form")}
    ${row("Other leads", [other.length ? pLinks(other.join(" ; ")) : "", p.contact_name ? esc(p.contact_name) : ""].filter(Boolean).join("<br>"), 2, "other")}
    ${row("E-mail", [...new Set(mails)].map(pMailChip).join(" "), 2, "email")}
    ${row("Phone", phones.map((t) => `<a class="ps-chip" href="tel:${esc(t.replace(/[^\d+]/g, ""))}">📞 ${esc(t)}</a>`).join(" "), 1, "phone")}
    ${row("WhatsApp", phones.map((t) => pChip(`https://wa.me/${t.replace(/[^0-9]/g, "")}`, `💬 ${phones.length > 1 ? esc(t) : "WhatsApp"}`, "wa")).join(" "), 1, "whatsapp")}
    ${row("Instagram", ig, 1, "instagram")}
    ${row("Other", misc, 1, "misc")}
  </dl>`;
}
// le prospect a répondu et on ne lui a pas encore répondu depuis
const pWaiting = (p) => !p.archived_at && (p.floriqa_outreach || []).some((o) => o.replied_at && (!o.last_contact_at || new Date(o.replied_at) > new Date(o.last_contact_at)));
let pRepOnly = false;
const pOpen = (p) => POPEN_MAIL.test(p.email || "") || p.demo_status === "open" || (POPEN_TXT.test(`${p.contact_method || ""} ${p.list_notes || ""} ${p.notes || ""}`) && !/pas de contact booking/i.test(p.list_notes || ""));
// une icône par type de lieu / contact
const PICON = { club: "🪩", festival: "🎪", promoter: "🤝", event: "🎉", agency: "🏢", bar: "🍸", label: "💿", podcast: "🎙️", other: "📍" };
const PKIND = { club: "Club", festival: "Festival", promoter: "Promoter", event: "Event / party", agency: "Agency", bar: "Bar / rooftop", label: "Label", podcast: "Podcast / mix series", other: "Other" };
const PDEMO = { open: ["Demos open", "accepted"], closed: ["Demos closed", "declined"], unknown: ["Demos unknown", ""] };
let pCat = "";
const PCHAN = { email: "E-mail", instagram: "Instagram", whatsapp: "WhatsApp", phone: "Phone", person: "In person", other: "Other" };
const DAY = 86400000;
let prospects = [], refArtists = [], pTemplates = [], pSel = null, pLoaded = false;

const pNorm = (x) => String(x || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const daysSince = (d) => d ? Math.floor((Date.now() - new Date(d).getTime()) / DAY) : null;
const addDays = (d, n) => new Date(new Date(d || Date.now()).getTime() + n * DAY);
const isoDay = (d) => new Date(d).toISOString().slice(0, 10);
const shortDay = (d) => d ? new Date(String(d).length === 10 ? d + "T12:00:00" : d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";
const artistById = (id) => (artists || []).find((a) => a.id === id);
let _refSet = null, _rates = {}, pShown = 200;
const refSet = () => (_refSet ||= new Set(refArtists.map(pNorm)));

// ---------- recommandation : quand relancer et quoi faire ----------
function nextAction(o, p) {
  if (p?.do_not_contact) return { label: "Do not contact", date: null };
  if (o.next_at) return { label: "Planned follow-up", date: new Date(o.next_at + "T09:00:00"), manual: true };
  const last = o.last_contact_at || o.updated_at;
  switch (o.status) {
    case "to_contact": return { label: "First contact", date: new Date() };
    case "contacted":
      if (o.opened_at) return { label: "Follow up — they opened your e-mail", date: addDays(last, 5) };
      if ((o.attempts || 0) <= 1) return { label: "Follow up (1st reminder)", date: addDays(last, 7) };
      if (o.attempts === 2) return { label: "Last follow-up", date: addDays(last, 10) };
      return { label: "No answer after 3 tries: mark as « No response »", date: addDays(last, 14) };
    case "replied": return { label: "They replied: answer and classify", date: new Date(o.replied_at || last) };
    case "positive": return { label: "Push for a date (send the booking link)", date: addDays(last, 3) };
    case "negative": return { label: "Try again next season, maybe with another artist", date: addDays(last, 120) };
    case "no_response": return { label: "Try again (new season / other artist)", date: addDays(last, 60) };
    case "booked": return { label: "Pitch another artist", date: addDays(last, 90) };
  }
  return { label: "", date: null };
}
const isDue = (a) => a.date && a.date.getTime() <= Date.now() + DAY / 2;

// ---------- chances de travailler ensemble (indication, 0–100 %) ----------
// historique clair avec Floriqa : chaque demande, son artiste, son événement, où elle en est (contrat signé, en négociation, annulée, supprimée…)
async function fillWithFloriqa(box, past) {
  const dd = box.querySelector("[data-pwith]"); if (!past.length) { const pc = box.querySelector("[data-pconf]"); if (pc) pc.textContent = "(0 confirmed bookings)"; } if (!dd || !past.length) return;
  const { data: cs } = await sb.from("floriqa_contracts").select("booking_id, number, status").in("booking_id", past.map((b) => b.id));
  const C = Object.fromEntries((cs || []).map((c) => [c.booking_id, c]));
  const st = (b) => { const c = C[b.id];
    if (b.deleted_at) return ["Deleted", "declined"];
    if (c && ["signed", "completed"].includes(c.status)) return [`Signed contract n° ${c.number}`, "accepted"];
    if (["confirmed", "completed", "awaiting_docs"].includes(b.status)) return [STATUS[b.status] || b.status, "accepted"];
    if (c && c.status === "sent") return [`Contract n° ${c.number} sent — not signed yet`, "in_progress"];
    return [STATUS[b.status] || b.status, SCLASS[b.status] || ""]; };
  const live = past.filter((b) => !b.deleted_at), ok = live.filter((b) => st(b)[1] === "accepted").length, del = past.length - live.length;
  const pc = box.querySelector("[data-pconf]"); if (pc) pc.textContent = `(${ok} confirmed booking${ok > 1 ? "s" : ""})`;
  const sorted = past.slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  dd.innerHTML = `<b>${live.length} booking request${live.length > 1 ? "s" : ""}</b> · ${ok ? `<b style="color:#2f7a4a">${ok} confirmed / signed</b>` : "none confirmed yet"}${del ? ` · <span class="muted">${del} deleted</span>` : ""}
    <div class="pw-list">${sorted.map((b) => { const [lbl, cls] = st(b); return `<div class="pw-row ${b.deleted_at ? "del" : ""}"><span class="muted">${esc(new Date(b.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }))}</span>
      <span><b>${esc(b.artist_name || "")}</b> — ${esc(b.event || "")}${b.dates ? ` <span class="muted">(${esc(b.dates)})</span>` : ""}</span><span class="badge ${cls}">${esc(lbl)}</span>
      ${b.deleted_at ? "" : `<a href="#" data-openbk="${b.id}">Open ›</a>`}</div>`; }).join("")}</div>`;
  dd.querySelectorAll("[data-openbk]").forEach((a) => a.onclick = (e) => { e.preventDefault(); document.querySelector('.tab[data-tab="bookings"]')?.click(); showBooking(a.dataset.openbk); });
}
// même promoteur ? l'e-mail ou le téléphone suffisent ; le nom seul ne suffit pas (homonymes) : il faut aussi le même pays, et pas un autre e-mail
const pDigits = (x) => String(x || "").replace(/[^0-9]/g, "").replace(/^00/, "");
const pSame = (p, b) => { const em = pNorm(p.email), be = pNorm(b.email), ph = pDigits(p.phone), bp = pDigits(b.phone), nm = pNorm(p.name);
  if (em && be && em === be) return true;
  if (ph.length >= 8 && bp.length >= 8 && (ph.endsWith(bp.slice(-8)) || bp.endsWith(ph.slice(-8)))) return true;
  const sameName = nm && (pNorm(b.organization) === nm || pNorm(b.venue) === nm || pNorm(b.promoter) === nm);
  const sameCountry = (p.country_code && b.country_code && p.country_code.toUpperCase() === String(b.country_code).toUpperCase()) || (p.country && b.country && pNorm(p.country) === pNorm(b.country));
  return !!(sameName && sameCountry && !(em && be && em !== be)); };
function pastBookings(p) { return (bookings || []).filter((b) => pSame(p, b)); }
function artistRate(artistId) {
  if (artistId in _rates) return _rates[artistId];
  let sent = 0, pos = 0;
  prospects.forEach((p) => (p.floriqa_outreach || []).forEach((o) => {
    if (o.artist_id !== artistId || o.status === "to_contact") return;
    sent++; if (["positive", "booked"].includes(o.status)) pos++;
  }));
  return (_rates[artistId] = sent >= 3 ? pos / sent : null);
}
function chance(p, o, artistId) {
  const refs = refSet();
  const fit = (p.booked_refs || []).filter((r) => refs.has(pNorm(r))).length;
  const past = pastBookings(p);
  const why = [];
  let s = 15;
  if (fit) { s += Math.min(fit, 4) * 8; why.push(`books ${fit} reference artist${fit > 1 ? "s" : ""}`); }
  if (past.some((b) => ["awaiting_docs", "confirmed", "completed"].includes(b.status))) { s += 25; why.push("already booked with Floriqa"); }
  else if (past.length) { s += 10; why.push("already sent us a request"); }
  if ((p.floriqa_outreach || []).some((x) => x.artist_id !== artistId && ["positive", "booked"].includes(x.status))) { s += 8; why.push("positive with another of our artists"); }
  const rate = artistRate(artistId);
  if (rate !== null) { s += Math.round((rate - 0.15) * 30); why.push(`artist's success rate ${Math.round(rate * 100)}%`); }
  if (p.capacity && p.capacity > 3000) { s -= 5; why.push("very big venue"); }
  if (o) {
    if (o.opened_at) { s += 10; why.push("opened our e-mail"); }
    if (o.replied_at) { s += 15; why.push("replied"); }
    if (o.status === "contacted" && !o.opened_at && o.attempts > 1) { s -= 4 * (o.attempts - 1); why.push("no reaction yet"); }
    if (o.status === "no_response") { s -= 10; why.push("no response last time"); }
    if (o.status === "positive") s = Math.max(s, 70);
    if (o.status === "negative") { s = Math.min(s, 10); why.push("said no"); }
    if (o.status === "booked") s = 95;
  }
  if (p.do_not_contact) s = 0;
  s = Math.max(p.do_not_contact ? 0 : 3, Math.min(95, s));
  return { score: s, label: s >= 60 ? "High" : s >= 35 ? "Medium" : "Low", why };
}
const chanceBadge = (c) => `<span class="badge ${c.score >= 60 ? "accepted" : c.score >= 35 ? "in_progress" : ""}" title="${esc(c.why.join(" · ") || "no data yet")}">${c.score}%</span>`;

// ---------- chargement ----------
async function loadProspects() {
  // la base renvoie 1000 lignes maximum par requête : on charge par pages
  const fetchAll = async () => {
    const all = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from("floriqa_prospects").select("*, floriqa_outreach(*), floriqa_prospect_contacts(channel)").order("name").order("id").range(from, from + 999);
      if (error) return { error };
      all.push(...data);
      if (data.length < 1000) return { data: all };
    }
  };
  const [p, r, t] = await Promise.all([
    fetchAll(),
    sb.from("floriqa_reference_artists").select("name").order("name"),
    sb.from("floriqa_prospect_templates").select("*").order("sort"),
  ]);
  if (p.error) return toast("Could not load the database: " + p.error.message, "err");
  prospects = p.data; refArtists = (r.data || []).map((x) => x.name); pTemplates = t.data || [];
  // « contacté » 3 fois sans réponse depuis 14 jours → « pas de réponse » (pas de réponse, c'est une réponse)
  const stale = [];
  prospects.forEach((x) => (x.floriqa_outreach || []).forEach((o) => {
    if (o.status === "contacted" && o.attempts >= 3 && !o.replied_at && daysSince(o.last_contact_at) >= 14) { o.status = "no_response"; stale.push(o.id); }
  }));
  if (stale.length) {
    await sb.from("floriqa_outreach").update({ status: "no_response", updated_at: new Date().toISOString() }).in("id", stale);
    await sb.from("floriqa_outreach_events").insert(stale.map((id) => ({ outreach_id: id, kind: "no_response", detail: "Automatic: 3 contacts without reply", by_name: "Floriqa" })));
  }
  pLoaded = true; _refSet = null; _rates = {};
  fillCities(); renderProspectStats(); renderProspects();
  if (pSel) showProspect(pSel);
}

function allOutreach() { return prospects.flatMap((p) => (p.floriqa_outreach || []).map((o) => ({ o, p }))); }
function renderProspectStats() {
  const art = $("#psArtist").value;
  const list = allOutreach().filter(({ o, p }) => (!pCat || (p.category || "venues") === pCat) && (!art || (art === "agency" ? !o.artist_id : o.artist_id === art)));
  const inCat = prospects.filter((p) => !pCat || (p.category || "venues") === pCat);
  const cnt = { "": prospects.length }; prospects.forEach((p) => cnt[p.category || "venues"] = (cnt[p.category || "venues"] || 0) + 1);
  $$("#psCats .ps-cat").forEach((b) => { const base = b.textContent.replace(/ \(\d+\)$/, ""); b.textContent = `${base} (${cnt[b.dataset.cat] || 0})`; });
  const contacted = list.filter(({ o }) => o.status !== "to_contact");
  const opened = contacted.filter(({ o }) => o.opened_at || o.replied_at).length;
  const replied = contacted.filter(({ o }) => o.replied_at || ["positive", "negative", "booked"].includes(o.status)).length;
  const due = list.filter(({ o, p }) => isDue(nextAction(o, p)) && !["booked"].includes(o.status) && !p.do_not_contact).length;
  const pct = (a, b) => b ? Math.round(a / b * 100) + "%" : "—";
  $("#psStats").innerHTML = [
    [inCat.length, pCat === "demo" ? "Labels" : pCat === "podcasts" ? "Podcasts" : "Prospects"], [contacted.length, "Contacted"], [pct(opened, contacted.length), "Open rate"], [pct(replied, contacted.length), "Reply rate"],
    [list.filter(({ o }) => o.status === "positive").length, "Positive"], [list.filter(({ o }) => o.status === "booked").length, "Booked"], [due, "To do today"],
  ].map(([n, l]) => `<div class="stat"><b>${n}</b><span class="muted">${l}</span></div>`).join("");
  $("#nDb").textContent = due || "";
}

function prospectRow(p) {
  const art = $("#psArtist").value;
  const os = (p.floriqa_outreach || []).filter((o) => !art || (art === "agency" ? !o.artist_id : o.artist_id === art));
  const acts = os.map((o) => ({ o, a: nextAction(o, p) })).filter((x) => x.a.date).sort((x, y) => x.a.date - y.a.date);
  const first = acts[0];
  const best = art && art !== "agency" ? chance(p, os[0], art) : (artists || []).map((a) => chance(p, (p.floriqa_outreach || []).find((o) => o.artist_id === a.id), a.id)).sort((x, y) => y.score - x.score)[0];
  const top = os.slice().sort((x, y) => ["booked", "positive", "replied", "contacted", "no_response", "negative", "to_contact"].indexOf(x.status) - ["booked", "positive", "replied", "contacted", "no_response", "negative", "to_contact"].indexOf(y.status))[0];
  return { first, best, top };
}

function renderProspects() {
  if (!pLoaded) return;
  const q = pNorm($("#psSearch").value), st = $("#psStatus").value, art = $("#psArtist").value, kind = $("#psKind").value, city = $("#psCity").value, country = $("#psCountry").value, sort = $("#psSort").value, demo = $("#psDemo").value, times = $("#psTimes").value, eff = $("#psEff").value, chan = $$("#psChan input:checked").map((x) => x.value);
  { const n = prospects.filter(pWaiting).length, b = $("#psReplies"); if (b) { $("#psRepN").textContent = n; b.classList.toggle("has", n > 0); b.classList.toggle("on", pRepOnly); } }
  let list = prospects.filter((p) => {
    if (pRepOnly && !pWaiting(p)) return false;
    // archivés : cachés, sauf avec le filtre « Archived »
    if (st === "archived") { if (!p.archived_at) return false; } else if (p.archived_at) return false;
    if (st === "open" && !pOpen(p)) return false;
    if (pCat && (p.category || "venues") !== pCat) return false;
    if (pCat === "demo" && demo && (p.demo_status || "unknown") !== demo) return false;
    if (kind && p.kind !== kind) return false;
    if (country && (p.country || "").trim() !== country) return false;
    if (city && (p.city || "").trim() !== city) return false;
    if (q && !pNorm([p.name, p.city, p.country, p.contact_name, p.email, p.instagram, (p.booked_refs || []).join(" "), (p.tags || []).join(" "), p.list_notes].join(" ")).includes(q)) return false;
    if (st === "removed") return !!p.removed_from_list_at;
    const os = (p.floriqa_outreach || []).filter((o) => !art || (art === "agency" ? !o.artist_id : o.artist_id === art));
    // nombre de fois contacté (somme des contacts, pour l'artiste choisi)
    if (eff !== "" && pBest(p) !== +eff) return false;
    // canaux cochés : il en faut au moins un
    if (chan.length && !chan.some((c) => pHas(p, c))) return false;
    if (times !== "") {
      const n = os.reduce((t, o) => t + (o.attempts || 0), 0) + (art ? 0 : (p.floriqa_prospect_contacts || []).length), T = +times;
      if (T <= 3 ? n !== T : T === 5 ? (n < 4 || n > 5) : T === 8 ? (n < 6 || n > 9) : n < 10) return false;
    }
    if (st === "todo") return !p.do_not_contact && os.some((o) => isDue(nextAction(o, p)) && o.status !== "booked");
    if (st === "never") return !os.length || os.every((o) => o.status === "to_contact");
    if (st === "open" || st === "archived") return true;
    if (st) return os.some((o) => o.status === st);
    return true;
  });
  const rows = list.map((p) => ({ p, ...prospectRow(p) }));
  if (sort === "list") rows.sort((x, y) => (["venues", "demo", "podcasts"].indexOf(x.p.category) - ["venues", "demo", "podcasts"].indexOf(y.p.category)) || ((x.p.list_rank ?? 1e9) - (y.p.list_rank ?? 1e9)) || x.p.name.localeCompare(y.p.name));
  else if (sort === "name") rows.sort((x, y) => x.p.name.localeCompare(y.p.name));
  // par type (club, festival, promoteur…), puis par nom
  else if (sort === "type") rows.sort((x, y) => (PKIND[x.p.kind] || x.p.kind || "").localeCompare(PKIND[y.p.kind] || y.p.kind || "") || x.p.name.localeCompare(y.p.name));
  // les mieux notés d'abord (étoiles), puis par nom
  else if (sort === "rating") rows.sort((x, y) => (y.p.rating || 0) - (x.p.rating || 0) || x.p.name.localeCompare(y.p.name));
  else if (sort === "chance") rows.sort((x, y) => (y.best?.score || 0) - (x.best?.score || 0) || x.p.name.localeCompare(y.p.name));
  else if (sort === "next" || st === "todo") rows.sort((x, y) => (x.first?.a.date || Infinity) - (y.first?.a.date || Infinity));
  renderCityBanner(city, list, art);
  const more = rows.length - pShown;
  $("#psCount").textContent = `${rows.length} prospect${rows.length > 1 ? "s" : ""}`;
  $("#psList").innerHTML = rows.slice(0, pShown).map(({ p, first, best, top }) => `
    <div class="list-item ps-item ${p.id === pSel ? "sel" : ""}" data-pid="${p.id}">
      <span class="ps-ico" title="${esc(PKIND[p.kind] || p.kind)}">${PICON[p.kind] || "📍"}</span>
      <div style="min-width:0" class="grow"><b>${esc(p.name)}</b>${pOpen(p) ? ` <span class="ps-open" title="Open to bookings: booking address or accepts applications">📬</span>` : ""}${p.rating ? ` <span class="ps-mini-stars">${"★".repeat(p.rating)}</span>` : ""}
        <div class="muted" style="font-size:.85rem"><span class="ps-type">${esc(PKIND[p.kind] || p.kind)}</span>${p.city ? " " + esc(p.city) : ""}${p.country ? ", " + esc(p.country) : ""}${p.do_not_contact ? " · ⛔ do not contact" : ""}${p.removed_from_list_at ? " · <b style='color:#b5651d'>removed from the list</b>" : ""}</div>
        ${p.category === "demo" && p.demo_status ? `<span class="badge ${PDEMO[p.demo_status][1]}" style="font-size:.7rem;margin-top:.2rem">${PDEMO[p.demo_status][0]}</span>` : ""}
        ${first ? `<div style="font-size:.8rem;margin-top:.15rem;${isDue(first.a) ? "color:#c0392b;font-weight:600" : "opacity:.75"}">${isDue(first.a) ? "⏰ " : ""}${esc(first.a.label)} · ${shortDay(first.a.date)}</div>` : ""}
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:.25rem">
        ${best ? chanceBadge(best) : ""}${top ? `<span class="badge ${PS[top.status][1]}" style="font-size:.7rem">${PS[top.status][0]}</span>` : ""}
      </div>
    </div>`).join("") + (more > 0 ? `<button class="btn" id="psMore" style="width:100%;justify-content:center">Show ${Math.min(more, 200)} more (${more} left)</button>` : "")
    + (rows.length ? "" : `<p class="muted">${prospects.length ? "Nothing matches these filters." : "No prospects yet. Add one or import your list."}</p>`);
  $$("[data-pid]", $("#psList")).forEach((x) => x.onclick = () => showProspect(x.dataset.pid));
  if ($("#psMore")) $("#psMore").onclick = () => { pShown += 200; renderProspects(); };
}

// ---------- fiche prospect ----------
async function showProspect(id) {
  pSel = id; renderProspects();
  $("#psDetail").scrollTop = 0;
  const p = prospects.find((x) => x.id === id);
  const box = $("#psDetail");
  if (!p) { box.innerHTML = `<p class="muted">Select a prospect.</p>`; return; }
  const os = p.floriqa_outreach || [];
  const ids = os.map((o) => o.id);
  const [ev, em] = ids.length ? await Promise.all([
    sb.from("floriqa_outreach_events").select("*").in("outreach_id", ids).order("at", { ascending: false }).limit(200),
    sb.from("floriqa_prospect_emails").select("outreach_id, subject, sent_at, opened_at, open_count, status, to_email").in("outreach_id", ids).order("created_at", { ascending: false }),
  ]) : [{ data: [] }, { data: [] }];
  const refs = refSet();
  const past = pastBookings(p);
  const nameOf = (o) => o.artist_id ? (artistById(o.artist_id)?.name || "Artist") : "Floriqa (agency)";
  const sorted = os.slice().sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  const free = (artists || []).filter((a) => !os.some((o) => o.artist_id === a.id))
    .map((a) => ({ a, c: chance(p, null, a.id) })).sort((x, y) => y.c.score - x.c.score);
  const link = (v, href) => v ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(v)}</a>` : "—";
  box.innerHTML = `
    <div class="ps-head">
      <span class="ps-head-ico">${PICON[p.kind] || "📍"}</span>
      <div class="ps-head-main"><h3>${esc(p.name)}</h3>
        <div class="ps-head-sub"><span class="ps-type">${esc(PKIND[p.kind] || p.kind)}</span>${p.country_code ? `<span>${Floriqa.flag(p.country_code)}</span>` : ""}<span class="muted">${esc([p.city, p.country].filter(Boolean).join(", "))}</span></div>
        <div class="ps-head-rate"><span class="ps-stars" title="Your rating of this promoter">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-star="${n}" class="${(p.rating || 0) >= n ? "on" : ""}">★</button>`).join("")}</span><span class="ps-conf" data-pconf></span><span class="ps-conf ps-times">· 📨 ${pTimesTxt(p)}</span></div></div>
      <div class="ps-head-acts">${p.email ? `<button class="btn small" id="psFlag">📝 Notes &amp; blacklist</button>` : ""}<button class="btn small" id="psEdit">✎ Edit</button>
        ${p.archived_at ? `<button class="btn small" id="psArch" title="Bring it back in the database, with its history">♻️ Restore</button>` : `<button class="btn small" id="psArch" title="Hide it from the database; restore it any time with its history">📦 Archive</button>`}<button class="btn small danger" id="psDel" title="Delete for good">🗑</button></div></div>
    ${p.archived_at ? `<p class="ps-alert grey">📦 Archived on ${shortDay(p.archived_at)} — hidden from the database. Restore it to use it again.</p>` : ""}
    ${p.do_not_contact ? `<p class="ps-alert red">⛔ This prospect asked not to be contacted. No e-mail can be sent.</p>` : ""}
    ${p.removed_from_list_at ? `<p class="ps-alert orange">This prospect was removed from the research list on ${shortDay(p.removed_from_list_at)}, but kept here because there is an ongoing pitch. Delete it yourself if it's over.</p>` : ""}
    ${pContactList(p)}
    <dl class="kv ps-kv">
      ${p.capacity ? `<dt>Capacity</dt><dd>${esc(p.capacity)} people</dd>` : ""}
      ${p.category === "demo" ? `<dt>Demo policy</dt><dd><span class="badge ${PDEMO[p.demo_status || "unknown"][1]}">${PDEMO[p.demo_status || "unknown"][0]}</span></dd>` : ""}
      ${pReco(p) ? `<dt>Recommendation</dt><dd style="white-space:pre-wrap">${esc(pReco(p)).replace(/(https?:\/\/[^\s<)]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')}</dd>` : ""}
      <dt>${p.category === "demo" ? "Reference artists released" : p.category === "podcasts" ? "Reference artists featured" : "Reference artists booked"}</dt><dd class="ps-refs">${(p.booked_refs || []).map((r) => `<span class="ps-ref ${refs.has(pNorm(r)) ? "ours" : ""}">${esc(r)}</span>`).join("") || `<span class="muted">— (add them: it raises the chances)</span>`}</dd>
      ${past.length ? `<dt>With Floriqa</dt><dd data-pwith>Loading the history…</dd>` : ""}
      ${p.notes ? `<dt>Your notes</dt><dd style="white-space:pre-wrap">${esc(p.notes)}</dd>` : ""}
    </dl>
    <hr class="sep">
    <div id="psConvo"><p class="muted">Loading the conversation…</p></div>
    <hr class="sep">
    <div hidden data-pitches>
    <h3 style="margin-bottom:.5rem">Pitches by artist</h3>
    ${sorted.length ? `<div style="display:grid;gap:.6rem">${sorted.map((o) => {
      const a = nextAction(o, p), c = chance(p, o, o.artist_id), mails = (em.data || []).filter((m) => m.outreach_id === o.id);
      const lastMail = mails[0];
      return `<div class="card" style="padding:.8rem;margin:0" data-oid="${o.id}">
        <div class="toolbar" style="margin:0 0 .4rem"><b class="grow">${esc(nameOf(o))}</b> ${chanceBadge(c)}
          <select data-ost style="max-width:200px">${Object.entries(PS).map(([k, [l]]) => `<option value="${k}" ${o.status === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        <div class="muted" style="font-size:.85rem;line-height:1.6">
          ${o.attempts ? `${o.attempts} contact${o.attempts > 1 ? "s" : ""} · last ${shortDay(o.last_contact_at)} (${PCHAN[o.channel] || o.channel || "—"})` : "Not contacted yet"}
          ${lastMail ? ` · last e-mail ${lastMail.status === "failed" ? "❌ failed" : lastMail.opened_at ? `<b style="color:#1d6b3a">✓ opened${lastMail.open_count > 1 ? ` ${lastMail.open_count}×` : ""}</b>` : "not opened yet"}` : ""}
          ${o.replied_at ? ` · replied ${shortDay(o.replied_at)}` : ""}
        </div>
        ${a.date ? `<div style="font-size:.88rem;margin:.35rem 0;${isDue(a) ? "color:#c0392b;font-weight:600" : ""}">${isDue(a) ? "⏰" : "→"} ${esc(a.label)} — ${shortDay(a.date)}${a.manual ? " (set by you)" : ""}</div>` : ""}
        <div class="toolbar" style="margin:.4rem 0 0;gap:.4rem;flex-wrap:wrap">
          <button class="btn small primary" data-omail ${p.do_not_contact ? "disabled" : ""}>✉ Send e-mail</button>
          <button class="btn small" data-olog ${p.do_not_contact ? "disabled" : ""}>Log a contact</button>
          <label class="muted" style="font-size:.8rem;display:flex;align-items:center;gap:.3rem">Follow-up on <input type="date" data-onext value="${esc(o.next_at || "")}" style="width:auto;padding:.2rem .4rem"></label>
          <button class="btn small" data-onote>Note</button>
          <button class="btn small danger" data-odel title="Remove this pitch">×</button>
        </div>
        ${c.why.length ? `<div class="muted" style="font-size:.75rem;margin-top:.3rem">Chances: ${esc(c.why.join(" · "))}</div>` : ""}
      </div>`;
    }).join("")}</div>` : `<p class="muted">No artist pitched to this prospect yet.</p>`}
    <div class="toolbar" style="margin-top:.8rem">
      <select id="psPitch" class="grow" style="max-width:420px">
        <option value="">+ Pitch an artist (best chances first)…</option>
        ${free.map(({ a, c }) => `<option value="${a.id}">${esc(a.name)} — ${c.score}% (${c.label})</option>`).join("")}
        ${os.some((o) => !o.artist_id) ? "" : `<option value="agency">Floriqa (present the whole agency)</option>`}
      </select>
    </div>
    </div></div>
    <h3 style="margin-bottom:.5rem">History</h3>
    ${(ev.data || []).map((e) => {
      const o = os.find((x) => x.id === e.outreach_id);
      const icon = { sent: "✉", opened: "👁", reply: "↩", positive: "✅", negative: "✖", no_response: "…", booked: "🎉", note: "📝", contact: "📞", status: "•" }[e.kind] || "•";
      const lbl = { sent: "E-mail sent", opened: "E-mail opened", reply: "Reply received", positive: "Marked positive", negative: "Marked negative", no_response: "No response", booked: "Booked", note: "Note", contact: "Contact", status: "Status changed" }[e.kind] || e.kind;
      return `<div style="padding:.45rem 0;border-top:1px solid rgba(26,31,41,.08);font-size:.88rem">
        <span>${icon} <b>${lbl}</b> · ${esc(o ? nameOf(o) : "")} · <span class="muted">${fmtDate(e.at)}${e.by_name ? " · " + esc(e.by_name) : ""}</span></span>
        ${e.detail ? `<div style="white-space:pre-wrap;margin-top:.2rem;opacity:.85">${esc(e.detail.slice(0, 1500))}</div>` : ""}</div>`;
    }).join("") || `<p class="muted">Nothing yet.</p>`}`;

  fillWithFloriqa(box, past);
  mountProspectConvo(p);
  $("#psEdit").onclick = () => editProspect(p);
  // note sur 5 (étoiles) : un clic enregistre ; recliquer sur la même étoile l'enlève
  box.querySelectorAll("[data-star]").forEach((st) => st.onclick = async () => { const n = +st.dataset.star, v = (p.rating || 0) === n ? null : n;
    const { error } = await sb.from("floriqa_prospects").update({ rating: v }).eq("id", p.id); if (error) return toast("Error: " + error.message, "err");
    p.rating = v; box.querySelectorAll("[data-star]").forEach((x) => x.classList.toggle("on", (v || 0) >= +x.dataset.star)); });
  // archiver (caché, récupérable avec son historique) / restaurer
  $("#psArch").onclick = async () => { const v = p.archived_at ? null : new Date().toISOString();
    const { error } = await sb.from("floriqa_prospects").update({ archived_at: v }).eq("id", p.id); if (error) return toast("Error: " + error.message, "err");
    p.archived_at = v; toast(v ? "Archived: hidden from the database, history kept." : "Restored in the database."); loadProspects(); if (v) { pSel = null; $("#psDetail").innerHTML = `<p class="muted">Select a prospect.</p>`; } else showProspect(p.id); };
  // retirer de la base (définitif, avec confirmation)
  $("#psDel").onclick = async () => { if (!(await Floriqa.confirmBox({ title: "Remove this promoter from the database?", text: `Only the Database card of ${p.name} is removed, with its pitches and prospecting e-mails. Its bookings, contracts, booking files, notes and blacklist stay on the platform. This cannot be undone.`, ok: "Remove from the database" }))) return;
    const { error } = await sb.from("floriqa_prospects").delete().eq("id", p.id); if (error) return toast("Error: " + error.message, "err");
    pSel = null; toast("Removed from the database."); loadProspects(); $("#psDetail").innerHTML = `<p class="muted">Select a prospect.</p>`; };
  // notes et blacklist : les mêmes que depuis les détails du contrat (liées à l'e-mail du promoteur)
  if ($("#psFlag")) { const { data: fl } = await sb.from("floriqa_promoter_flags").select("*").eq("email", String(p.email).toLowerCase()).maybeSingle();
    const fb = $("#psFlag"); if (fl?.blacklisted) { fb.innerHTML = "⛔ Blacklisted · Notes"; fb.style.cssText = "background:rgba(220,60,80,.15);border-color:rgba(220,60,80,.6);color:#c0283c"; }
    fb.onclick = () => promoterBox({ email: p.email, promoter: p.contact_name || p.name }, fl, () => showProspect(p.id)); }
  $("#psPitch").onchange = async (e) => {
    const v = e.target.value; if (!v) return;
    const { error } = await sb.from("floriqa_outreach").insert({ prospect_id: p.id, artist_id: v === "agency" ? null : v });
    if (error) return toast("Error: " + error.message, "err");
    await loadProspects();
  };
  $$("[data-oid]", box).forEach((card) => {
    const o = os.find((x) => x.id === card.dataset.oid);
    $("[data-ost]", card).onchange = async (e) => {
      const st = e.target.value, now = new Date().toISOString();
      const patch = { status: st, next_at: null, updated_at: now };
      if (st === "replied" && !o.replied_at) patch.replied_at = now;
      if (["positive", "negative"].includes(st) && !o.replied_at) patch.replied_at = now;
      await sb.from("floriqa_outreach").update(patch).eq("id", o.id);
      await sb.from("floriqa_outreach_events").insert({ outreach_id: o.id, kind: ["positive", "negative", "no_response", "booked"].includes(st) ? st : "status", detail: PS[st][0], by_name: me.display_name });
      toast("Status saved."); loadProspects();
    };
    $("[data-onext]", card).onchange = async (e) => {
      await sb.from("floriqa_outreach").update({ next_at: e.target.value || null }).eq("id", o.id);
      toast(e.target.value ? "Follow-up date saved." : "Back to the recommended date."); loadProspects();
    };
    $("[data-omail]", card).onclick = () => composeProspectMail(p, o);
    $("[data-olog]", card).onclick = () => logContact(p, o);
    $("[data-onote]", card).onclick = async () => {
      const t = await Floriqa.promptBox({ title: "Internal note", label: "Note", ok: "Add note", required: true }); if (!t || !t.trim()) return;
      await sb.from("floriqa_outreach_events").insert({ outreach_id: o.id, kind: "note", detail: t.trim(), by_name: me.display_name });
      showProspect(p.id);
    };
    $("[data-odel]", card).onclick = async () => {
      if (!(await Floriqa.confirmBox({ title: "Remove this pitch?", text: `The history of ${nameOf(o)} with ${p.name} will be deleted.`, ok: "Remove" }))) return;
      await sb.from("floriqa_outreach").delete().eq("id", o.id); loadProspects();
    };
  });
}

// ---------- ajout / modification ----------
function editProspect(p) {
  p = p || { kind: "club", booked_refs: [], tags: [] };
  const m = document.createElement("div");
  m.className = "card modal";
  const v = (k) => esc(p[k] ?? "");
  const inp = (k, l, type = "text", extra = "") => `<label class="field"><span>${l}</span><input type="${type}" name="${k}" value="${v(k)}" ${extra}></label>`;
  m.innerHTML = `
    <div class="toolbar" style="margin:0 0 .6rem"><h3 class="grow">${p.id ? "Edit prospect" : "New prospect"}</h3><button class="btn" data-cancel>Cancel</button></div>
    <form id="pfForm">
      <div class="row2">${inp("name", "Name (club, festival, promoter…)", "text", "required")}
        <label class="field"><span>Type</span><select name="kind">${Object.entries(PKIND).map(([k, l]) => `<option value="${k}" ${p.kind === k ? "selected" : ""}>${l}</option>`).join("")}</select></label></div>
      <div class="row2">${inp("city", "City")}${inp("country", "Country")}</div>
      <div class="row2">${inp("contact_name", "Booker / contact name")}${inp("email", "E-mail", "email")}</div>
      <div class="row2">${inp("phone", "Phone / WhatsApp")}${inp("instagram", "Instagram (@ or link)")}</div>
      <div class="row2">${inp("website", "Website")}${inp("resident_advisor", "Resident Advisor link")}</div>
      <div class="row2">${inp("capacity", "Capacity", "number", 'min="0"')}${inp("tags", "Tags (comma separated)", "text", `value="${esc((p.tags || []).join(", "))}"`)}</div>
      <datalist id="refList">${refArtists.map((r) => `<option value="${esc(r)}">`).join("")}</datalist>
      <label class="field"><span>Reference artists they booked (comma separated) — the more, the better the fit</span>
        <input type="text" name="booked_refs" list="refList" value="${esc((p.booked_refs || []).join(", "))}"></label>
      <label class="field"><span>Notes</span><textarea name="notes" style="min-height:70px">${v("notes")}</textarea></label>
      <label class="field" style="display:flex;gap:.5rem;align-items:center"><input type="checkbox" name="dnc" ${p.do_not_contact ? "checked" : ""} style="width:auto"> <span style="margin:0">Asked not to be contacted (blocks e-mails)</span></label>
      <div class="toolbar">${p.id ? `<button class="btn danger" type="button" id="pfDel">Delete prospect</button>` : ""}<span class="grow"></span><button class="btn primary" type="submit">Save</button></div>
    </form>`;
  document.body.appendChild(m);
  m.querySelector("[name=tags]").value = (p.tags || []).join(", ");
  $("[data-cancel]", m).onclick = () => m.remove();
  if ($("#pfDel", m)) $("#pfDel", m).onclick = async () => {
    if (!(await Floriqa.confirmBox({ title: "Delete this prospect?", text: `${p.name} and its whole history will be deleted. This cannot be undone.`, ok: "Delete" }))) return;
    await sb.from("floriqa_prospects").delete().eq("id", p.id); m.remove(); pSel = null; loadProspects(); $("#psDetail").innerHTML = `<p class="muted">Select a prospect.</p>`;
  };
  $("#pfForm", m).onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target), g = (k) => String(fd.get(k) || "").trim() || null;
    const list = (k) => String(fd.get(k) || "").split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean);
    const row = { name: g("name"), kind: fd.get("kind"), city: g("city"), country: g("country"), contact_name: g("contact_name"), email: g("email")?.toLowerCase() || null,
      phone: g("phone"), instagram: g("instagram"), website: g("website"), resident_advisor: g("resident_advisor"), capacity: fd.get("capacity") ? Number(fd.get("capacity")) : null,
      tags: list("tags"), booked_refs: list("booked_refs"), notes: g("notes"), do_not_contact: !!fd.get("dnc"), updated_at: new Date().toISOString() };
    row.category = row.kind === "label" ? "demo" : row.kind === "podcast" ? "podcasts" : "venues";
    if (!row.name) return toast("A name is required.", "err");
    const dup = !p.id && prospects.find((x) => pNorm(x.name) === pNorm(row.name) && pNorm(x.city) === pNorm(row.city));
    if (dup && !confirm(`${dup.name} (${dup.city || "—"}) already exists. Add it anyway?`)) return;
    const res = p.id ? await sb.from("floriqa_prospects").update(row).eq("id", p.id).select().single() : await sb.from("floriqa_prospects").insert(row).select().single();
    if (res.error) return toast("Error: " + res.error.message, "err");
    m.remove(); pSel = res.data.id; toast("Saved."); loadProspects();
  };
}

// après une note : « Was this a contact? » avec les canaux à cocher (+1 chacun)
const PCH = [["book", "Booking address", 3], ["form", "Booking form link", 3], ["other", "Other leads", 2], ["email", "E-mail", 2], ["phone", "Phone call", 1], ["whatsapp", "WhatsApp", 1], ["instagram", "Instagram", 1], ["misc", "Other", 1]];
function pAskChannels(text) {
  return new Promise((res) => {
    const w = document.createElement("div"); w.className = "confirm-overlay"; w.style.zIndex = "460";
    const guess = (k) => ({ phone: /appel|call|t[ée]l[ée]phon|phone/i, whatsapp: /whats ?app/i, instagram: /insta|dm\b/i, form: /formulaire|form/i, email: /e-?mail|mail/i })[k]?.test(text);
    w.innerHTML = `<div class="card pc-ask"><h3>Was this a contact?</h3><p class="muted">Tick the channel(s) you used: each one gets +1. Nothing ticked: just a note.</p>
      <div class="pc-ask-list">${PCH.map(([k, l, n]) => `<label class="pc-ask-ch"><input type="checkbox" value="${k}" ${guess(k) ? "checked" : ""}><span>${esc(l)}</span><span class="ps-eff">${"★".repeat(n)}<i>${"★".repeat(3 - n)}</i></span><b>+1</b></label>`).join("")}</div>
      <div class="toolbar"><span class="grow"></span><button class="btn primary" data-ok>Save</button></div></div>`;
    document.body.appendChild(w);
    const done = (v) => { w.remove(); document.removeEventListener("keydown", esc_); res(v); };
    // clic à côté ou Échap : on revient à la note, rien n'est enregistré
    const esc_ = (e) => { if (e.key === "Escape") done(null); };
    document.addEventListener("keydown", esc_);
    w.addEventListener("mousedown", (e) => { if (e.target === w) done(null); });
    w.querySelector("[data-ok]").onclick = () => done([...w.querySelectorAll("input:checked")].map((x) => x.value));
  });
}

// ---------- conversation avec le prospect (à gauche) + notes pour soi (à droite), comme dans un booking ----------
// recharge les contacts notés du prospect puis la conversation, les compteurs et le total, sans bouger la page
async function pRefreshConvo(p) {
  const { data } = await sb.from("floriqa_prospect_contacts").select("channel").eq("prospect_id", p.id);
  p.floriqa_prospect_contacts = data || [];
  const t = $("#psDetail .ps-times"); if (t) t.textContent = `· 📨 ${pTimesTxt(p)}`;
  await mountProspectConvo(p);
}
async function mountProspectConvo(p) {
  const root = $("#psConvo"); if (!root) return;
  const os = p.floriqa_outreach || [], ids = os.map((o) => o.id);
  const [em, ev, nt] = await Promise.all([
    ids.length ? sb.from("floriqa_prospect_emails").select("id, outreach_id, subject, body, to_email, sent_at, created_at, opened_at, status, error").in("outreach_id", ids) : { data: [] },
    ids.length ? sb.from("floriqa_outreach_events").select("*").in("outreach_id", ids).in("kind", ["reply", "note", "contact"]) : { data: [] },
    sb.from("floriqa_prospect_notes").select("*").eq("prospect_id", p.id),
  ]);
  if (pSel !== p.id || !document.body.contains(root)) return;
  const artistOf = (oid) => { const o = os.find((x) => x.id === oid); return o?.artist_id ? artistById(o.artist_id)?.name || "" : ""; };
  // un même e-mail envoyé à plusieurs adresses = un seul message
  const groups = [];
  (em.data || []).slice().sort((a, b) => (a.sent_at || a.created_at).localeCompare(b.sent_at || b.created_at)).forEach((m) => {
    const t = m.sent_at || m.created_at, g = groups.find((x) => x.subject === m.subject && x.body === m.body && Math.abs(new Date(x.t) - new Date(t)) < 5 * 60e3);
    if (g) { g.to.push(m.to_email); g.opened ||= !!m.opened_at; g.failed ||= m.status === "failed"; } else groups.push({ id: m.id, t, subject: m.subject, body: m.body, to: [m.to_email], opened: !!m.opened_at, failed: m.status === "failed", err: m.error, artist: artistOf(m.outreach_id) });
  });
  const extIds = new Set([...groups.map((g) => g.id), ...(ev.data || []).filter((e) => e.kind === "reply").map((e) => e.id)]);
  const msgs = [
    ...groups.map((g) => ({ id: g.id, author_kind: "manager", created_at: g.t, author_name: "Floriqa", body: `${g.subject ? `« ${g.subject} »\n\n` : ""}${g.body || ""}`,
      _meta: `to ${g.to.join(", ")}${g.artist ? ` · about ${g.artist}` : ""} · ${g.failed ? "not sent" : g.opened ? "opened ✓" : "sent"}` })),
    ...(ev.data || []).filter((e) => e.kind === "reply").map((e) => ({ id: e.id, author_kind: "promoter", created_at: e.at, author_name: e.by_name || p.name, body: e.detail || "", _meta: artistOf(e.outreach_id) ? `about ${artistOf(e.outreach_id)}` : "" })),
    ...(ev.data || []).filter((e) => e.kind !== "reply").map((e) => ({ id: e.id, author_kind: "note", created_at: e.at, author_name: e.by_name || "", body: e.kind === "contact" ? `Contact logged: ${e.detail || ""}` : e.detail || "", _src: "event" })),
    ...(nt.data || []).map((n) => ({ id: n.id, author_kind: "note", created_at: n.created_at, author_name: n.author_name || "", body: n.body, about: extIds.has(n.about) ? n.about : null, _del: true })),
  ].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  // compteurs des canaux : chaque e-mail envoyé compte +1 sur la ligne de son adresse (la plus haute), plus les contacts notés à la main
  { const c0 = pParse(p), low = (l) => l.map((x) => String(x).toLowerCase());
    const B = low(c0.bMails), E = low((p.email || "").match(pMailRx) || []), O = low(c0.other.join(" ").match(pMailRx) || []);
    const cnt = pManual(p);
    (em.data || []).filter((m) => m.status === "sent").forEach((m) => { const x = String(m.to_email || "").toLowerCase();
      const k = B.includes(x) ? "book" : E.includes(x) ? "email" : O.includes(x) ? "other" : "email"; cnt[k] = (cnt[k] || 0) + 1; });
    $$("#psDetail [data-cnt]").forEach((el) => { const n = cnt[el.dataset.cnt] || 0; el.textContent = n; el.classList.toggle("on", n > 0); }); }
  // adresses de la fiche : booking d'abord, puis e-mails, puis autres pistes
  const c = pParse(p), addr = [...new Set([...c.bMails, ...((p.email || "").match(pMailRx) || []), ...(c.other.join(" ").match(pMailRx) || [])].map((x) => x.toLowerCase()))];
  const lastSub = groups.at(-1)?.subject, lastTo = (groups.at(-1)?.to || []).map((x) => String(x).toLowerCase());
  const leftForm = p.do_not_contact ? `<p class="muted msg-off">⛔ This prospect asked not to be contacted.</p>` : !addr.length
    ? `<p class="muted msg-off">No e-mail address on this card. Add one with ✎ Edit, or log a contact made another way in the notes →</p>`
    : `<div class="cv-form cv-reply-promoter">
        <div class="pc-sec"><div class="pc-lbl">To</div>
          <div class="pc-tos">${addr.map((x, i) => { const bk = c.bMails.map((m) => m.toLowerCase()).includes(x);
            return `<label class="pc-to"><input type="checkbox" data-to="${esc(x)}" ${i === 0 && !lastTo.length || lastTo.includes(x) ? "checked" : ""}><span class="pc-tick"></span><span class="pc-to-m">${esc(x)}</span><span class="pc-to-s ${bk ? "b" : ""}">${bk ? "★★★" : "★★"}</span></label>`; }).join("")}</div></div>
        <div class="pc-sec"><div class="pc-lbl">Artists to highlight <span>· tap in the order you want them shown</span></div>
          <div class="pc-chips">${(artists || []).filter((x) => x.published !== false).map((x) => { const ph = x.card_url || x.photo_url;
            return `<button type="button" class="pc-art" data-art="${x.id}"><span class="pc-av">${ph ? `<img src="${esc(Floriqa.media(ph))}" alt="">` : esc((x.name || "?")[0])}<i></i></span>${esc(x.name)}</button>`; }).join("")}</div>
          <label class="pc-switch"><input type="checkbox" data-rest><span class="pc-sw"></span>Promote the other artists too, after these</label>
          <div class="pc-hint" data-arthint>None chosen: the e-mail talks about Floriqa in general.</div></div>
        <div class="pc-sec pc-row2"><label class="field"><span>Template</span><select data-tpl><option value="">— Blank —</option>${pTemplates.map((t) => `<option value="${t.id}">${esc(t.name)} (${t.lang.toUpperCase()})</option>`).join("")}</select></label>
          <label class="field"><span>Subject</span><input type="text" data-sub maxlength="200" value="${esc(lastSub ? (/^re:/i.test(lastSub) ? lastSub : "Re: " + lastSub) : "")}"></label></div>
        <textarea name="body"></textarea>
        <div class="pc-foot"><span class="muted">One e-mail per ticked address · replies come back here</span><button class="btn primary" type="button" data-psend>Send ✉</button></div>
      </div>`;
  root.innerHTML = Floriqa.convo(msgs, {
    titles: ["Conversation with the prospect", "Notes for yourself"], empty: "No e-mail with this prospect yet.",
    label: (m) => m.author_kind === "manager" ? "E-mail" : m.author_kind === "promoter" ? "Prospect" : "🔒 Note",
    style: (m) => m.author_kind === "manager" ? "border-left:3px solid #d3ecf7" : m.author_kind === "note" ? "border-left:3px solid #c9b6ff;background:rgba(201,182,255,.08)" : "",
    meta: (m) => `${Floriqa.fmtDate(m.created_at)}${m._meta ? " · " + esc(m._meta) : ""}`,
    extra: (m) => "", leftForm,
    notePlaceholder: "", noteButton: "Save note",
    noteExtra: (m) => m._del && me.is_super ? `<button type="button" class="cv-del" data-ndel="${m.id}" title="Delete this note">🗑 Delete</button>` : "",
  });
  Floriqa.convoWire(root, msgs);
  // une note se pose sur un e-mail, jamais sur une autre note
  $$(".cv-notes .cv-pick", root).forEach((el) => { el.onclick = null; el.classList.remove("cv-pick"); el.removeAttribute("tabindex"); });
  const tpl = $("[data-tpl]", root);
  // artistes choisis, dans l'ordre des clics (1, 2, 3…)
  let pick = [];
  const ctx = () => ({ sel: pick.map((id) => artistById(id)).filter(Boolean), rest: !!$("[data-rest]", root)?.checked });
  // texte pas retouché : on remplit à nouveau le modèle ; retouché : on ne change que le lien vers la page Artists
  let filled = null;
  const fill = (onlyLink) => { const ta = $("textarea[name=body]", root), t = pTemplates.find((x) => x.id === tpl?.value);
    if (onlyLink && ta && ta.value !== filled) { const c = ctx(); ta.value = ta.value.replace(/https?:\/\/(www\.)?floriqa\.xyz\/artists?\.html[^\s)]*/g, (u) => pArtistsLink(c.sel, c.rest) + (u.match(/[.,;:!?]+$/)?.[0] || "")); return; }
    if (!t) return;
    const r = fillTemplate(t, p, { artist_id: null }, ctx()); $("[data-sub]", root).value = r.subject; ta.value = filled = r.body; };
  const paintArts = () => {
    $$("[data-art]", root).forEach((b) => { const k = pick.indexOf(b.dataset.art); b.classList.toggle("on", k >= 0); b.querySelector(".pc-av i").textContent = k >= 0 ? k + 1 : ""; });
    const c = ctx(), h = $("[data-arthint]", root);
    if (h) h.innerHTML = c.sel.length ? `Link in the e-mail: <a href="${esc(pArtistsLink(c.sel, c.rest))}" target="_blank" rel="noopener">${esc(pArtistsLink(c.sel, c.rest).replace(SITE, ""))}</a> — shows ${c.rest ? "these artists first, then the others" : "only these artists"}.` : "None chosen: the e-mail talks about Floriqa in general.";
  };
  $$("[data-art]", root).forEach((b) => b.onclick = () => { const id = b.dataset.art; pick = pick.includes(id) ? pick.filter((x) => x !== id) : [...pick, id]; paintArts(); fill(true); });
  if ($("[data-rest]", root)) $("[data-rest]", root).onchange = () => { paintArts(); fill(true); };
  if (tpl) tpl.onchange = () => fill(false);
  const ps = $("[data-psend]", root);
  if (ps) ps.onclick = async () => {
    const to = $$("[data-to]:checked", root).map((x) => x.dataset.to), subject = $("[data-sub]", root).value.trim(), body = pLinkGap($("textarea[name=body]", root).value.trim()).trim();
    if (!to.length) return toast("Tick at least one address.", "err");
    if (!subject || !body) return toast("Write a subject and a message.", "err");
    if (/\{\w+\}/.test(subject + body)) return toast("A {placeholder} is still in the text. Replace it first.", "err");
    if (!(await Floriqa.confirmBox({ title: "Send this e-mail?", text: `To ${to.join(", ")} — « ${subject} »`, ok: "Send" }))) return;
    ps.disabled = true; ps.textContent = "Sending…";
    // fil « Floriqa (agency) » du prospect : créé au premier envoi
    let o = os.find((x) => !x.artist_id);
    if (!o) { const r = await sb.from("floriqa_outreach").insert({ prospect_id: p.id, artist_id: null }).select().single();
      if (r.error) { ps.disabled = false; ps.textContent = "Send"; return toast("Error: " + r.error.message, "err"); } o = r.data; }
    const bad = [];
    for (const x of to) { const r = await mail({ type: "prospect", outreach_id: o.id, to: x, subject, body }); if (!r?.ok) bad.push(`${x}: ${r?.error || "error"}`); }
    if (bad.length) toast("Not sent — " + bad.join(" · "), "err"); else toast(`Sent to ${to.join(", ")}.`);
    await loadProspects(); showProspect(p.id);
  };
  // suppression d'une note (administrateur) : ses +1 de contact partent avec elle
  $$("[data-ndel]", root).forEach((b) => b.onclick = async (e) => { e.stopPropagation();
    if (!(await Floriqa.confirmBox({ title: "Delete this note?", text: "It is removed for good, with the +1 contacts it added (if any).", ok: "Delete", danger: true }))) return;
    await sb.from("floriqa_prospect_contacts").delete().eq("note_id", b.dataset.ndel);
    const { error } = await sb.from("floriqa_prospect_notes").delete().eq("id", b.dataset.ndel);
    if (error) return toast("Error: " + error.message, "err");
    toast("Note deleted."); pRefreshConvo(p); });
  const ns = $("#noteSend", root);
  ns.onclick = async () => {
    const ta = $(".cv-int textarea[name=note]", root), t = ta.value.trim(); if (!t) return toast("Write a note first.", "err");
    // la note parle-t-elle d'une prise de contact ? +1 sur le ou les canaux utilisés (clic à côté : retour à la note)
    const ch = await pAskChannels(t);
    if (!ch) { ta.focus(); return; }
    ns.disabled = true;
    const { data: note, error } = await sb.from("floriqa_prospect_notes").insert({ prospect_id: p.id, author_name: me.display_name || "Floriqa", body: t, about: root.dataset.about || null }).select().single();
    if (error) { ns.disabled = false; return toast("Error: " + error.message, "err"); }
    if (ch.length) { const r = await sb.from("floriqa_prospect_contacts").insert(ch.map((c) => ({ prospect_id: p.id, channel: c, note_id: note.id, by_name: me.display_name || "Floriqa" })));
      if (r.error) toast("Error: " + r.error.message, "err"); else { toast(`Note saved · +1 on ${ch.length} channel${ch.length > 1 ? "s" : ""}.`); return pRefreshConvo(p); } }
    toast("Note saved (only the Floriqa team sees it)."); mountProspectConvo(p);
  };
}

// ---------- e-mail de prospection ----------
// un lien est toujours seul sur sa ligne, séparé par une ligne vide du texte avant et après
const pLinkGap = (t) => { const out = [];
  t.split("\n").forEach((line) => { const m = line.match(/^(.*?)[ \t]*(https?:\/\/\S+?)[.,;!?]*[ \t]*$/);
    if (!m) return out.push(line); if (m[1].trim()) out.push(m[1].trimEnd()); out.push("", m[2], ""); });
  return out.join("\n").replace(/\n{3,}/g, "\n\n").replace(/^\n+/, ""); };
// nom de celui qui écrit : le compte « Floriqa Agency » signe Hamed
const pMe = () => { const n = (me && me.display_name) || ""; return !n || /floriqa/i.test(n) ? "Hamed" : n; };
// lien vers la page Artists avec les artistes choisis, dans l'ordre choisi (+ les autres après si « rest »)
const pArtistsLink = (sel, rest) => sel.length ? `${SITE}artists.html?sel=${sel.map((a) => encodeURIComponent(a.slug)).join(",")}${rest ? "&rest=1" : ""}` : `${SITE}artists.html`;
function fillTemplate(t, p, o, ctx) {
  const sel = ctx ? ctx.sel : (o.artist_id ? [artistById(o.artist_id)].filter(Boolean) : []);
  const a = sel.length === 1 ? sel[0] : null;
  const fr = t.lang === "fr";
  const names = (l) => l.length < 2 ? (l[0]?.name || "") : `${l.slice(0, -1).map((x) => x.name).join(", ")} ${fr ? "et" : "and"} ${l.at(-1).name}`;
  const several = sel.length ? names(sel) : (fr ? "nos artistes" : "our artists");
  // accords singulier / pluriel écrits dans le modèle : {l'artiste|les artistes} (pluriel aussi quand aucun artiste n'est choisi)
  const pick = (x) => x.replace(/\{([^{}|]*)\|([^{}|]*)\}/g, (m0, one, many) => (sel.length === 1 ? one : many));
  t = { ...t, subject: pick(t.subject), body: pick(t.body) };
  // aucun artiste choisi : la ligne « {artist} : {tagline}. » n'a pas lieu d'être
  if (!sel.length) t = { ...t, body: t.body.replace(/\n*[ \t]*\{artist\}\s*:\s*\{tagline\}\.?[ \t]*(?=\n|$)/g, "") };
  // « {artist}: {tagline} » n'a de sens qu'avec un seul artiste
  if (!a) t = { ...t, subject: t.subject.replace(/\{artist\}\s*:\s*\{tagline\}/g, "{artist}"), body: t.body.replace(/\{artist\}\s*:\s*\{tagline\}/g, "{artist}") };
  // labels et grands noms derrière l'artiste (une ligne par artiste ; rien si les champs sont vides)
  const list = (v) => { const l = String(v || "").split(/\s*[,;\n]\s*/).filter(Boolean);
    // « and many more » à la fin : « et bien d'autres » / « and many more »
    if (l.length > 1 && /^((and|et) )?(many more|bien d'autres|d'autres)\.?$/i.test(l.at(-1))) return `${l.slice(0, -1).join(", ")} ${fr ? "et bien d'autres" : "and many more"}`;
    return l.length < 2 ? l[0] || "" : `${l.slice(0, -1).join(", ")} ${fr ? "et" : "and"} ${l.at(-1)}`; };
  const cred = (x) => { const L = list(x.labels), S = list(x.supported_by); if (!L && !S) return "";
    const parts = fr ? [L && `signé chez ${L}`, S && `soutenu par ${S}`] : [L && `signed to ${L}`, S && `supported by ${S}`];
    const t = parts.filter(Boolean).join(fr ? ", " : ", "); return sel.length > 1 ? `${x.name} — ${t}.` : `${t.charAt(0).toUpperCase() + t.slice(1)}.`; };
  const credits = sel.map(cred).filter(Boolean).join("\n");
  const map = {
    contact: p.contact_name || (fr ? "l'équipe de " + p.name : p.name + " team"),
    venue: p.name, me: pMe(), credits,
    artist: a ? a.name : several, tagline: a?.tagline || (fr ? "un(e) artiste de notre agence" : "one of our artists"),
    artist_link: ctx ? pArtistsLink(sel, ctx.rest) : a ? `${SITE}artists.html?a=${encodeURIComponent(a.slug)}` : `${SITE}artists.html`,
    booking_link: a ? `${SITE}book/${encodeURIComponent(a.slug)}/` : `${SITE}affair.html`,
    dates: (typeof cmDates === "string" && cmDates.trim()) || "{dates}",
    city: p.city || $("#psCity")?.value || "",
  };
  const f = (s) => s.replace(/\{(\w+)\}/g, (m0, k) => (k in map ? map[k] : m0));
  // objet : à partir de 3 artistes, le premier + « et N autres artistes » pour rester court
  const subjArtist = !sel.length ? "Floriqa" : sel.length < 3 ? names(sel) : `${sel[0].name} ${fr ? `et ${sel.length - 1} autres artistes` : `and ${sel.length - 1} more artists`}`;
  const fs = (s) => { const r = s.replace(/\{(\w+)\}/g, (m0, k) => (k === "artist" ? subjArtist : k in map ? map[k] : m0)); return r.charAt(0).toUpperCase() + r.slice(1); };
  // signature : juste le prénom
  if (!credits) t = { ...t, body: t.body.replace(/\n*[ \t]*\{credits\}[ \t]*/g, "") };
  // plusieurs artistes : « Vulum et Saray. » collé à la phrase suivante (pas de ligne vide)
  const tight = (b) => !a && sel.length > 1 ? b.replace(`${several}.\n\n`, `${several}.\n`) : b;
  return { subject: fs(t.subject), body: tight(pLinkGap(f(t.body))).replace(new RegExp(`^(${map.me})\\s*[—-]\\s*Floriqa\\s*$`, "m"), "$1") };
}
async function composeProspectMail(p, o) {
  if (!p.email) return toast("Add the prospect's e-mail first (Edit).", "err");
  const m = document.createElement("div");
  m.className = "card modal";
  const prev = (o.attempts || 0) > 0;
  // ordre proposé : « de passage » si l'artiste est en ville, sinon « relance » si déjà contacté
  const pref = $("#psCity")?.value ? /passage|in town/i : prev ? /relance|follow/i : null;
  const tpls = pTemplates.slice().sort((x, y) => (pref ? pref.test(y.name) - pref.test(x.name) : 0));
  m.innerHTML = `
    <div class="toolbar" style="margin:0 0 .6rem"><h3 class="grow">E-mail to ${esc(p.name)}</h3><button class="btn" data-cancel>Cancel</button></div>
    <div class="row2">
      <label class="field"><span>Template</span><select id="cmTpl">${tpls.map((t) => `<option value="${t.id}">${esc(t.name)} (${t.lang.toUpperCase()})</option>`).join("")}<option value="">— blank —</option></select></label>
      <label class="field"><span>To</span><input type="email" id="cmTo" value="${esc(p.email)}"></label>
    </div>
    <label class="field" id="cmDatesBox"><span>Dates the artist is in town (fills {dates})</span><input type="text" id="cmDates" placeholder="du 14 au 16 mars / from 14 to 16 March"></label>
    <label class="field"><span>Subject</span><input type="text" id="cmSub"></label>
    <label class="field"><span>Message</span><textarea id="cmBody" style="min-height:260px"></textarea></label>
    <p class="muted" style="font-size:.82rem;margin-bottom:.6rem">Sent from booking@floriqa.xyz with your name. Their reply is saved in the history and forwarded to management@floriqa.xyz. You'll see if the e-mail is opened (some mail apps hide it, so « not opened » is not 100% sure). Max 40 prospecting e-mails per day to keep the domain out of spam.</p>
    <div class="toolbar"><span class="grow"></span><button class="btn primary" id="cmSend">Send</button></div>`;
  document.body.appendChild(m);
  const apply = () => {
    const t = pTemplates.find((x) => x.id === $("#cmTpl", m).value);
    cmDates = $("#cmDates", m).value;
    $("#cmDatesBox", m).style.display = t && /\{dates\}/.test(t.subject + t.body) ? "" : "none";
    const r = t ? fillTemplate(t, p, o) : { subject: "", body: "" };
    $("#cmSub", m).value = r.subject; $("#cmBody", m).value = r.body;
  };
  $("#cmTpl", m).onchange = apply; $("#cmDates", m).oninput = apply; apply();
  $("[data-cancel]", m).onclick = () => m.remove();
  $("#cmSend", m).onclick = async (e) => {
    const to = $("#cmTo", m).value.trim(), subject = $("#cmSub", m).value.trim(), body = $("#cmBody", m).value.trim();
    if (!to || !subject || !body) return toast("Fill in the address, subject and message.", "err");
    if (/\{\w+\}/.test(subject + body)) return toast("A {placeholder} is still in the text. Replace it first.", "err");
    if (!(await Floriqa.confirmBox({ title: "Send this e-mail?", text: `To ${to} — « ${subject} »` , ok: "Send" }))) return;
    e.target.disabled = true; e.target.textContent = "Sending…";
    const r = await mail({ type: "prospect", outreach_id: o.id, to, subject, body });
    if (!r || r.error || r.ok === false) { e.target.disabled = false; e.target.textContent = "Send"; return toast("Not sent: " + (r?.error || "error"), "err"); }
    m.remove(); toast("E-mail sent."); if (to.toLowerCase() !== (p.email || "").toLowerCase()) await sb.from("floriqa_prospects").update({ email: to.toLowerCase() }).eq("id", p.id);
    loadProspects();
  };
}

// contact par un autre canal (Instagram, WhatsApp, téléphone…)
function logContact(p, o) {
  const m = document.createElement("div");
  m.className = "card modal";
  m.innerHTML = `
    <div class="toolbar" style="margin:0 0 .6rem"><h3 class="grow">Log a contact — ${esc(p.name)}</h3><button class="btn" data-cancel>Cancel</button></div>
    <label class="field"><span>Channel</span><select id="lcCh">${Object.entries(PCHAN).filter(([k]) => k !== "email").map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}<option value="email">E-mail (sent outside the platform)</option></select></label>
    <label class="field"><span>What happened (optional)</span><textarea id="lcNote" style="min-height:80px" placeholder="DM sent on Instagram, called the booker…"></textarea></label>
    <div class="toolbar"><span class="grow"></span><button class="btn primary" id="lcSave">Save</button></div>`;
  document.body.appendChild(m);
  $("[data-cancel]", m).onclick = () => m.remove();
  $("#lcSave", m).onclick = async () => {
    const ch = $("#lcCh", m).value, note = $("#lcNote", m).value.trim(), now = new Date().toISOString();
    const keep = ["replied", "positive", "negative", "booked"].includes(o.status);
    await sb.from("floriqa_outreach").update({ status: keep ? o.status : "contacted", channel: ch, attempts: (o.attempts || 0) + 1,
      first_contact_at: o.first_contact_at || now, last_contact_at: now, next_at: null, updated_at: now }).eq("id", o.id);
    await sb.from("floriqa_outreach_events").insert({ outreach_id: o.id, kind: "contact", detail: `${PCHAN[ch]}${note ? " — " + note : ""}`, by_name: me.display_name });
    m.remove(); toast("Contact saved."); loadProspects();
  };
}

// ---------- import d'une liste (copier-coller depuis Excel / Google Sheets / CSV) ----------
const IMPORT_COLS = [
  ["name", /^(name|nom|club|venue|lieu|organi[sz]ation|festival|structure)/], ["kind", /^(type|kind|cat)/], ["city", /^(city|ville)/], ["country", /^(country|pays)/],
  ["contact_name", /^(contact|booker|person|responsable|nom du contact)/], ["email", /(e-?mail|courriel|mail)/], ["phone", /^(phone|t[eé]l|whatsapp|num)/],
  ["instagram", /^(insta|ig)/], ["website", /^(web|site|url)/], ["resident_advisor", /^(ra|resident)/], ["capacity", /^(capa)/],
  ["booked_refs", /(artist|artiste|line|booked|book)/], ["notes", /^(note|comment)/], ["tags", /^(tag)/],
];
function parseTable(text) {
  const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim());
  if (!lines.length) return [];
  const sep = lines[0].includes("\t") ? "\t" : (lines[0].split(";").length > lines[0].split(",").length ? ";" : ",");
  const split = (l) => { const out = []; let cur = "", q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out.map((x) => x.trim()); };
  const head = split(lines[0]).map(pNorm);
  const map = head.map((h) => (IMPORT_COLS.find(([, re]) => re.test(h)) || [null])[0]);
  if (!map.includes("name")) map[0] = "name";
  return lines.slice(1).map((l) => {
    const cells = split(l), row = {};
    map.forEach((k, i) => { if (k && cells[i]) row[k] = row[k] ? row[k] + ", " + cells[i] : cells[i]; });
    return row;
  }).filter((r) => r.name);
}
function importProspects() {
  const m = document.createElement("div");
  m.className = "card modal";
  m.innerHTML = `
    <div class="toolbar" style="margin:0 0 .6rem"><h3 class="grow">Import a list</h3><button class="btn" data-cancel>Cancel</button></div>
    <p class="muted" style="margin-bottom:.6rem">Copy your table from Google Sheets or Excel (with the header row) and paste it here. Recognised columns: name, type, city, country, contact, e-mail, phone, Instagram, website, RA, capacity, artists booked, notes, tags. Duplicates (same name + city or same e-mail) are skipped.</p>
    <textarea id="imTxt" style="min-height:220px;font-family:monospace;font-size:.8rem" placeholder="Name	City	Country	E-mail	Artists booked&#10;Club X	Paris	France	booking@clubx.com	Âme, Dixon"></textarea>
    <p class="muted" id="imInfo" style="margin:.5rem 0"></p>
    <div class="toolbar"><span class="grow"></span><button class="btn primary" id="imGo" disabled>Import</button></div>`;
  document.body.appendChild(m);
  let rows = [];
  const kindOf = (t) => { const n = pNorm(t); return n.startsWith("fest") ? "festival" : n.startsWith("promo") ? "promoter" : n.startsWith("event") || n.startsWith("soir") ? "event" : n.startsWith("agen") ? "agency" : n.startsWith("bar") || n.startsWith("roof") ? "bar" : n ? (n.startsWith("club") ? "club" : "other") : "club"; };
  $("#imTxt", m).oninput = () => {
    rows = parseTable($("#imTxt", m).value);
    const seen = new Set(prospects.flatMap((p) => [pNorm(p.name) + "|" + pNorm(p.city), p.email ? "@" + pNorm(p.email) : ""]));
    rows.forEach((r) => r._dup = seen.has(pNorm(r.name) + "|" + pNorm(r.city)) || (r.email && seen.has("@" + pNorm(r.email))));
    const fresh = rows.filter((r) => !r._dup);
    $("#imInfo", m).textContent = rows.length ? `${rows.length} row(s) read · ${fresh.length} new · ${rows.length - fresh.length} already in the database` : "";
    $("#imGo", m).disabled = !fresh.length;
  };
  $("[data-cancel]", m).onclick = () => m.remove();
  $("#imGo", m).onclick = async () => {
    const list = (v) => String(v || "").split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean);
    const payload = rows.filter((r) => !r._dup).map((r) => ({ name: r.name.slice(0, 200), kind: kindOf(r.kind), city: r.city || null, country: r.country || null,
      contact_name: r.contact_name || null, email: (r.email || "").toLowerCase().match(/[^\s,;<>]+@[^\s,;<>]+/)?.[0] || null, phone: r.phone || null, instagram: r.instagram || null,
      website: r.website || null, resident_advisor: r.resident_advisor || null, capacity: parseInt(String(r.capacity || "").replace(/\D/g, "")) || null,
      booked_refs: list(r.booked_refs), tags: list(r.tags), notes: r.notes || null }));
    for (let i = 0; i < payload.length; i += 200) {
      const { error } = await sb.from("floriqa_prospects").insert(payload.slice(i, i + 200));
      if (error) return toast("Import stopped: " + error.message, "err");
    }
    m.remove(); toast(`${payload.length} prospect(s) imported.`); loadProspects();
  };
}

// ---------- modèles d'e-mails ----------
function editTemplates() {
  const m = document.createElement("div");
  m.className = "card modal";
  const draw = () => {
    m.innerHTML = `
      <div class="toolbar" style="margin:0 0 .6rem"><h3 class="grow">E-mail templates</h3><button class="btn" data-cancel>Close</button></div>
      <p class="muted" style="margin-bottom:.8rem">Words in braces are filled automatically: {contact} {venue} {artist} {tagline} {credits} {artist_link} — singular|plural: {l'artiste|les artistes} {booking_link} {me} {city} {dates} ({dates} = the « In town on… » box of the Database tab)</p>
      ${pTemplates.map((t) => `<form class="card" data-tid="${t.id}" style="padding:.8rem;margin-bottom:.8rem">
        <div class="row2"><label class="field"><span>Name</span><input name="name" value="${esc(t.name)}"></label>
          <label class="field"><span>Language</span><select name="lang"><option value="fr" ${t.lang === "fr" ? "selected" : ""}>Français</option><option value="en" ${t.lang === "en" ? "selected" : ""}>English</option></select></label></div>
        <label class="field"><span>Subject</span><input name="subject" value="${esc(t.subject)}"></label>
        <label class="field"><span>Message</span><textarea name="body" style="min-height:150px">${esc(t.body)}</textarea></label>
        <div class="toolbar"><button class="btn small danger" type="button" data-tdel>Delete</button><span class="grow"></span><button class="btn small primary" type="submit">Save</button></div></form>`).join("")}
      <button class="btn" id="tNew">+ New template</button>`;
    $("[data-cancel]", m).onclick = () => m.remove();
    $("#tNew", m).onclick = async () => {
      const { data, error } = await sb.from("floriqa_prospect_templates").insert({ name: "New template", lang: "fr", subject: "{artist} — {venue}", body: "Bonjour {contact},\n\n\n\n{me} — Floriqa", sort: pTemplates.length + 1 }).select().single();
      if (error) return toast("Error: " + error.message, "err");
      pTemplates.push(data); draw();
    };
    $$("form[data-tid]", m).forEach((f) => {
      f.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(f), row = { name: fd.get("name"), lang: fd.get("lang"), subject: fd.get("subject"), body: fd.get("body"), updated_at: new Date().toISOString() };
        const { error } = await sb.from("floriqa_prospect_templates").update(row).eq("id", f.dataset.tid);
        if (error) return toast("Error: " + error.message, "err");
        Object.assign(pTemplates.find((t) => t.id === f.dataset.tid), row); toast("Template saved.");
      };
      $("[data-tdel]", f).onclick = async () => {
        if (!confirm("Delete this template?")) return;
        await sb.from("floriqa_prospect_templates").delete().eq("id", f.dataset.tid);
        pTemplates = pTemplates.filter((t) => t.id !== f.dataset.tid); draw();
      };
    });
  };
  document.body.appendChild(m); draw();
}

// ---------- artistes de référence ----------
function editReferences() {
  const m = document.createElement("div");
  m.className = "card modal";
  m.innerHTML = `
    <div class="toolbar" style="margin:0 0 .6rem"><h3 class="grow">Reference artists (${refArtists.length})</h3><button class="btn" data-cancel>Cancel</button></div>
    <p class="muted" style="margin-bottom:.6rem">Artists with the same artistic direction as ours. A prospect that books them is a good fit: it raises its chances. One name per line or separated by commas.</p>
    <textarea id="rfTxt" style="min-height:300px">${esc(refArtists.join("\n"))}</textarea>
    <div class="toolbar"><span class="grow"></span><button class="btn primary" id="rfSave">Save</button></div>`;
  document.body.appendChild(m);
  $("[data-cancel]", m).onclick = () => m.remove();
  $("#rfSave", m).onclick = async () => {
    const names = [...new Set($("#rfTxt", m).value.split(/[\n,]+/).map((x) => x.trim()).filter(Boolean))];
    const gone = refArtists.filter((r) => !names.includes(r)), added = names.filter((n) => !refArtists.includes(n));
    if (gone.length) await sb.from("floriqa_reference_artists").delete().in("name", gone);
    if (added.length) await sb.from("floriqa_reference_artists").insert(added.map((name) => ({ name })));
    m.remove(); toast(`Saved: ${added.length} added, ${gone.length} removed.`); loadProspects();
  };
}

// ---------- artiste de passage dans une ville ----------
function renderCityBanner(city, list, art) {
  const box = $("#psCityBox");
  if (!city) { box.innerHTML = ""; return; }
  const name = $("#psCity").value;
  const a = art && art !== "agency" ? artistById(art) : null;
  const fresh = a ? list.filter((p) => !p.do_not_contact && !(p.floriqa_outreach || []).some((o) => o.artist_id === a.id)) : [];
  const q = encodeURIComponent(name);
  box.innerHTML = `<div class="card" style="margin:0 0 .8rem;padding:.8rem 1rem">
    <b>${list.length} prospect${list.length > 1 ? "s" : ""} in ${esc(name)}</b>${a ? ` · sorted by ${esc(a.name)}'s chances` : " · choose an artist to sort by their chances"}
    <div class="toolbar" style="margin:.5rem 0 0;gap:.4rem;flex-wrap:wrap">
      ${a && fresh.length ? `<button class="btn small primary" id="psPitchCity">Pitch ${esc(a.name)} to the ${fresh.length} not yet contacted</button>` : ""}
      <span class="muted" style="font-size:.85rem">Find more in ${esc(name)}:</span>
      <a class="btn small" target="_blank" rel="noopener" href="https://ra.co/search?query=${q}">Resident Advisor</a>
      <a class="btn small" target="_blank" rel="noopener" href="https://www.google.com/search?q=${encodeURIComponent(`${name} club electronic music booking contact`)}">Google: clubs</a>
      <a class="btn small" target="_blank" rel="noopener" href="https://www.google.com/search?q=${encodeURIComponent(`${name} ${refArtists.slice(0, 6).join(" OR ")}`)}">Google: who books our references</a>
      <a class="btn small" target="_blank" rel="noopener" href="https://www.instagram.com/explore/search/keyword/?q=${encodeURIComponent(name + " techno")}">Instagram</a>
    </div>
    <p class="muted" style="font-size:.8rem;margin-top:.4rem">Tip: the « De passage / In town » template is proposed first; type the dates in the e-mail window.</p></div>`;
  const b = $("#psPitchCity");
  if (b) b.onclick = async () => {
    if (!(await Floriqa.confirmBox({ title: `Pitch ${a.name} in ${name}?`, text: `${fresh.length} prospect(s) will get « ${a.name} » in their pitch list, ready to contact (no e-mail is sent now).`, ok: "Add" }))) return;
    const { error } = await sb.from("floriqa_outreach").insert(fresh.map((p) => ({ prospect_id: p.id, artist_id: a.id })));
    if (error) return toast("Error: " + error.message, "err");
    toast(`${a.name} added to ${fresh.length} prospect(s). Open each one to send the e-mail.`); loadProspects();
  };
}

// ---------- branchement de l'onglet ----------
function mountProspectsTab() {
  $("#psArtist").innerHTML = `<option value="">All artists</option><option value="agency">Floriqa (agency)</option>` + (artists || []).map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join("");
  $("#psCountry").addEventListener("change", fillCityList);
  $$("#psCats .ps-cat").forEach((b) => b.onclick = () => {
    pCat = b.dataset.cat; pShown = 200;
    $$("#psCats .ps-cat").forEach((x) => x.classList.toggle("on", x === b));
    $("#psDemo").style.display = pCat === "demo" ? "" : "none";
    if (pCat !== "demo") $("#psDemo").value = "";
    $("#psSort").value = pCat === "demo" ? "list" : $("#psSort").value;
    renderProspectStats(); renderProspects();
  });
  sb.rpc("floriqa_list_synced_at").then(({ data }) => { if (data) $("#psSynced").textContent = `Synced with the research documents: ${new Date(data).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`; });
  ["#psSearch", "#psStatus", "#psTimes", "#psEff", "#psArtist", "#psKind", "#psCountry", "#psCity", "#psSort", "#psDemo"].forEach((s) => ["input", "change"].forEach((ev) => $(s).addEventListener(ev, () => { pShown = 200;
    // en cas de panne, on affiche le message au lieu de ne rien faire
    try { renderProspectStats(); renderProspects(); } catch (e) { console.error(e); toast("Filter error: " + e.message, "err"); } })));
  // filtre « Canal » : plusieurs choix possibles
  { const box = $("#psChan"), btn = $(".ps-multi-btn", box), pop = $(".ps-multi-pop", box);
    const paint = () => { const on = $$("input:checked", box).map((x) => x.parentNode.textContent.trim());
      btn.textContent = !on.length ? "📡 Any channel" : on.length === 1 ? "📡 " + on[0] : `📡 ${on.length} channels`; btn.classList.toggle("on", on.length > 0); };
    const run = () => { paint(); pShown = 200; try { renderProspectStats(); renderProspects(); } catch (e) { console.error(e); toast("Filter error: " + e.message, "err"); } };
    btn.onclick = () => { pop.hidden = !pop.hidden; };
    document.addEventListener("mousedown", (e) => { if (!box.contains(e.target)) pop.hidden = true; });
    $$("input", box).forEach((x) => x.onchange = run);
    $(".ps-multi-clear", box).onclick = () => { $$("input", box).forEach((x) => x.checked = false); run(); }; }
  $("#psReplies").onclick = () => { pRepOnly = !pRepOnly; pShown = 200; renderProspects(); };
  $("#psNew").onclick = () => editProspect(null);
  $("#psImport").onclick = importProspects;
  $("#psTpl").onclick = editTemplates;
  $("#psRefs").onclick = editReferences;
  $("#psRefresh").onclick = loadProspects;
}
// villes connues pour la recherche
let cmDates = "";
const countWith = (list, key) => { const m = {}; list.forEach((p) => { const v = (p[key] || "").trim(); if (v) m[v] = (m[v] || 0) + 1; }); return Object.entries(m).sort((a, b) => a[0].localeCompare(b[0])); };
function fillCities() {
  const cur = $("#psCountry").value;
  $("#psCountry").innerHTML = `<option value="">All countries</option>` + countWith(prospects, "country").map(([c, n]) => `<option value="${esc(c)}" ${c === cur ? "selected" : ""}>${esc(c)} (${n})</option>`).join("");
  fillCityList();
}
// villes du pays choisi (ou toutes)
function fillCityList() {
  const country = $("#psCountry").value, cur = $("#psCity").value;
  const list = country ? prospects.filter((p) => (p.country || "").trim() === country) : prospects;
  const cities = countWith(list, "city");
  $("#psCity").innerHTML = `<option value="">All cities</option>` + cities.map(([c, n]) => `<option value="${esc(c)}" ${c === cur ? "selected" : ""}>${esc(c)} (${n})</option>`).join("");
}
