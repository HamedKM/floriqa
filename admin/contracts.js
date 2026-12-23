// Floriqa admin — facturation des artistes, fiche d'accord, contrats, alertes, feuille de route, calendrier
// Utilise les variables globales de admin.js (sb, esc, toast, $, $$, user, me, SITE, mail, fmtDate, bookings, loadBookings, showBooking).
const CT_STATUS = {
  draft: ["Draft — not shared yet", "new"],
  sent: ["Waiting for the promoter", "in_progress"],
  completed: ["Completed by the promoter", "in_progress"],
  signed: ["Signed + deposit received — active", "accepted"],
};
const BILL_FIELDS = [
  ["legal_name", "Artist's real name (fee invoice and contract)"], ["id_number", "CIN / passport n°"], ["id_date", "Issued on"],
  ["ministry_no", "Ministry of Culture registration n° (if applicable)"], ["ministry_date", "Registration date"], ["profession", "Profession (e.g. DJ / Producteur)"],
  ["billing_line", "Billing on promo material (e.g. Vulum (Kolok - Steyoyoke))"],
  ["bank_holder", "Account holder (several members: the referent member or the project's company)"], ["bank_name", "Bank"], ["rib", "RIB"], ["iban", "IBAN"], ["bic", "BIC / SWIFT"],
];

// ---------- pays ----------
const ISO = "AF AX AL DZ AS AD AO AI AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BA BW BR BN BG BF BI CV KH CM CA KY CF TD CL CN CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FO FJ FI FR GF PF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI XK KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG MK NO OM PK PW PS PA PG PY PE PH PL PT PR QA RE RO RU RW BL KN LC MF PM VC WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA KR SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM TC TV UG UA AE GB US UY UZ VU VA VE VN VG VI YE ZM ZW".split(" ");
const nameEN = new Intl.DisplayNames(["en"], { type: "region" }), nameFR = new Intl.DisplayNames(["fr"], { type: "region" });
const COUNTRIES = ISO.map((c) => ({ c, en: nameEN.of(c), fr: nameFR.of(c) })).sort((a, b) => a.en.localeCompare(b.en));
const norm = (x) => String(x || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const codeOf = (name) => { const n = norm(name); if (!n) return null; if (/^[a-z]{2}$/.test(n)) return n.toUpperCase(); return (COUNTRIES.find((x) => norm(x.en) === n || norm(x.fr) === n) || {}).c || null; };
window.FloriqaCountries = COUNTRIES; // pour le trajet des billets (fenêtre « Save to the booking files »)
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

// ---------- Press & Docs : 3 · fiche technique, 4 · clauses spéciales de l'artiste ----------
// deux listes : les clauses ajoutées (par article) et les clauses retirées (du contrat par défaut, ou ajoutées par nous puis retirées)
const clauseForContract = (k) => k.kind === "add" ? { id: k.id, art: k.art, contra: false, action: "add", text: k.text, text_en: k.text_en || "" }
  : k.kind === "remove" ? { id: k.id, art: k.art, contra: true, action: "remove", targets: [k.target], target: k.target } : k;
const clauseLive = (k) => k.active !== false && !k.removed;
// ---------- multi-contrat : toutes les versions possibles du contrat de l'artiste, selon la configuration du booking ----------
// à gauche les réglages, à droite le contrat ; en vert ce qui change par rapport à la version standard
function multiContract(a, bill, clauses) {
  const OPT = [
    ["where", "Event", [["tn", "In Tunisia"], ["abroad", "Abroad"]]],
    ["lang", "Language", [["fr", "French"], ["en", "English"]]],
    ["deal", "Agency deal", [["15", "15% (on top, paid by the promoter)"], ["10", "10% (paid by the artist)"]]],
    ["payee", "Artist paid as", [["person", "Individual"], ["company", "Company (paid through the agency)"]]],
    ["pay", "Payment", [["50", "50% at signature + balance"], ["100", "100% at signature"]]],
    ["visa", "Visa", [["no", "Not needed"], ["yes", "Needed"]]],
    ["travel", "Travel", [["artist", "Paid by the artist"], ["tickets", "Promoter books the tickets"], ["budget", "Promoter pays a budget"]]],
    ["acc", "Accommodation", [["artist", "Artist"], ["promoter", "Promoter"]]],
    ["meal", "Meals", [["provided", "Provided by the promoter"], ["budget", "Paid as an allowance"], ["artist", "Artist's charge"]]],
    ["rec", "Recording", [["none", "Not allowed"], ["audio", "Audio"], ["video", "Video"], ["live", "Live stream"]]],
    ["sponsor", "Sponsors", [["no", "No"], ["yes", "Yes"]]],
    ["excl", "Exclusivity", [["no", "No"], ["yes", "Yes"]]],
    ["perfs", "Performances", [["one", "One set"], ["two", "Two dates"], ["b2b", "One B2B set"]]],
    ["post", "Postponed event", [["no", "No"], ["yes", "Replaces an earlier contract"]]],
    ["cl", "This artist's special clauses", [["on", "Applied"], ["off", "Not applied"]]],
  ];
  const DEF = Object.fromEntries(OPT.map(([k, , o]) => [k, o[0][0]]));
  const live = (clauses || []).filter(clauseLive).map(clauseForContract);
  const make = (o) => {
    const abroad = o.where === "abroad", cur = abroad ? "EUR" : "TND", co = o.payee === "company";
    const perfs = o.perfs === "two" ? [{ date: "2027-03-12", time: "23:00", duration: "2h", type: "DJ Set" }, { date: "2027-03-13", time: "23:00", duration: "2h", type: "DJ Set" }]
      : [{ date: "2027-03-12", time: "23:00", duration: "2h", type: "DJ Set", b2b: o.perfs === "b2b" ? "[other artist]" : "" }];
    return { number: "[n°]", lang: o.lang, artist: a.name, status: "draft", agency_images: {},
      billing: { ...bill, payee_kind: co ? "company" : "person", company_name: co ? (bill.company_name || "[Company]") : bill.company_name },
      promoter: { kind: "company", company: "[Promoter]", rep_name: "[Signatory]" }, booking: { organization: "[Promoter]" },
      data: { event: "[Event]", venue: "[Venue]", city: abroad ? "[City]" : "Sousse", country: abroad ? "[Country]" : "Tunisia", fee_amount: 1000, fee_currency: cur, commission_pct: +o.deal,
        deposit_pct: +o.pay, deposit_days: 7, balance_days: 10, cancel_days: 30, international: abroad, visa_needed: abroad && o.visa === "yes", visa_days: 45, visa_note: abroad && o.visa === "yes" ? "[passport] → [country]" : "",
        guests: 2, passes: 2, drink_tickets: 4, meals: 1, meal_mode: o.meal, meal_value: o.meal === "budget" ? 40 : "", arrival_minutes: 60, performances: perfs, perf_type: "DJ Set",
        travel: o.travel === "artist" ? { by: "artist" } : { by: "promoter", mode: o.travel, budget: o.travel === "budget" ? 300 : "", means: abroad ? ["plane"] : ["car"], travelers: 1 },
        transport: { by: o.travel === "artist" ? "artist" : "promoter" }, accommodation: { by: o.acc },
        paid_before: o.post === "yes" ? { amount: 500, cur, contract: "[earlier n°]" } : null,
        clauses: o.cl === "on" ? live : [],
        deal: { recording: o.rec === "none" ? {} : { mode: o.rec, terms: "" }, sponsor: o.sponsor === "yes" ? { allowed: true, details: "[brands]" } : { allowed: false },
          exclusivity: o.excl === "yes" ? { km: 100, days: 15 } : {} } } };
  };
  const w = document.createElement("div"); w.className = "confirm-overlay mc-ov";
  w.innerHTML = `<div class="mc-box card"><div class="mc-top"><h3>👁 Multi-contract — ${esc(a.name)}</h3><span class="muted mc-sum"></span><span class="grow"></span>
      <button class="btn small" data-reset>Standard version</button><button class="btn small" data-pdf>Download PDF</button><button class="btn small" data-x>Close</button></div>
    <div class="mc-body"><aside class="mc-side">${OPT.map(([k, l, o]) => `<label class="field"><span>${l}</span><select data-k="${k}">${o.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select></label>`).join("")}
      <p class="muted" style="font-size:.78rem;line-height:1.4">Amounts, names and dates are examples. <span class="mc-new-k">Green</span> = text that appears only with these settings (compared with the standard version).</p></aside>
      <div class="mc-paper ct-paper"></div></div></div>`;
  document.body.appendChild(w); FloriqaContract.preload();
  const opts = { ...DEF }, paper = w.querySelector(".mc-paper"), texts = (el) => [...el.querySelectorAll("p, li, h3, tr, pre")].map((x) => x.textContent.trim());
  const paint = () => {
    $$("[data-k]", w).forEach((s) => { s.value = opts[s.dataset.k]; const vis = s.dataset.k === "visa" ? opts.where === "abroad" : true; s.closest(".field").hidden = !vis; });
    const base = document.createElement("div"); base.innerHTML = FloriqaContract.html(make({ ...DEF, lang: opts.lang })); const known = new Set(texts(base));
    paper.innerHTML = FloriqaContract.html(make(opts));
    let n = 0; paper.querySelectorAll("p, li, h3, tr, pre").forEach((x) => { if (!known.has(x.textContent.trim())) { x.classList.add("mc-new"); n++; } });
    const cur = new Set(texts(paper)), gone = [...known].filter((t) => !cur.has(t)).length;
    w.querySelector(".mc-sum").textContent = JSON.stringify({ ...opts, lang: DEF.lang }) === JSON.stringify(DEF) ? "Standard version" : `${n} passage${n === 1 ? "" : "s"} added or changed · ${gone} from the standard version not in this one`;
  };
  $$("[data-k]", w).forEach((s) => s.onchange = () => { opts[s.dataset.k] = s.value; paint(); });
  w.querySelector("[data-reset]").onclick = () => { Object.assign(opts, DEF, { lang: opts.lang }); paint(); };
  w.querySelector("[data-x]").onclick = () => w.remove();
  w.querySelector("[data-pdf]").onclick = async (e) => { const bt = e.currentTarget; bt.disabled = true; try { await FloriqaContract.pdf(make(opts)); } catch (err) { toast("PDF failed: " + (err?.message || err), "err"); } bt.disabled = false; };
  paint();
}
async function mountPressDocs(box, a) {
  if (!box) return;
  const b = (await getBilling(a.id)) || {};
  const clauses = Array.isArray(b.clauses) ? b.clauses : [];
  const sample = { number: "X", lang: "fr", artist: a.name, billing: b, promoter: { kind: "company" }, booking: {},
    data: { fee_amount: 1000, fee_currency: "TND", deposit_pct: 50, balance_days: 10, cancel_days: 10, commission_pct: 15, international: true, visa_needed: true, visa_days: 45, guests: 2, passes: 2, drink_tickets: 4,
      performances: [{ date: "2026-12-31", time: "23:00", type: "DJ Set" }], travel: { by: "promoter", travelers: 1 }, transport: { by: "promoter" }, accommodation: { by: "promoter" }, meal_mode: "provided", arrival_minutes: 60 } };
  const S = FloriqaContract.defaultClauses(sample), title = (art) => (S.find((x) => x.art === art) || {}).title || art;
  const save = async (L, msg) => { const { error } = await sb.from("floriqa_artist_billing").upsert({ artist_id: a.id, clauses: L, updated_at: new Date().toISOString() });
    if (error) return toast("Error: " + error.message, "err"); toast(msg); mountPressDocs(box, a); };
  const added = clauses.filter((k) => k.kind === "add" && !k.removed);
  const removed = clauses.filter((k) => k.kind === "remove" || (k.kind === "add" && k.removed));
  box.innerHTML = `
    <h4 class="pks-block">3 · Technical rider</h4>
    <div class="bl-card"><textarea id="pdRider" style="min-height:160px;width:100%" placeholder="${esc(FloriqaContract.DEFAULT_RIDER)}">${esc(b.rider || "")}</textarea>
      <button class="btn small primary" id="pdRiderSave" style="margin-top:.5rem">Save the technical rider</button></div>
    <h4 class="pks-block" style="display:flex;align-items:center;gap:.8rem;flex-wrap:wrap">4 · Special clauses <button class="btn small" id="pdMulti" title="See every version of this artist's contract, depending on the booking">👁 View the multi-contract</button></h4>
    <div class="bl-card"><div class="cl-head"><b>＋ Added clauses</b><span class="grow"></span><button class="btn small primary" id="pdAdd">＋ Add a clause</button></div>
      <div class="cl-list">${added.map((k) => `<div class="cl-item add"><div class="cl-h"><span class="muted">${esc(title(k.art))}</span><span class="grow"></span>
        <button class="btn small" data-cl-edit="${k.id}">Edit</button></div><div class="cl-txt">${esc(k.text)}</div>${k.text_en ? `<div class="cl-txt muted">🇬🇧 ${esc(k.text_en)}</div>` : ""}</div>`).join("") || `<p class="muted">No added clause.</p>`}</div></div>
    <div class="bl-card"><div class="cl-head"><b>✖ Removed clauses</b><span class="grow"></span><button class="btn small danger" id="pdRemove">✖ Remove a clause</button></div>
      <div class="cl-key"><span class="cl-dot def"></span> From the default contract <span class="cl-dot own"></span> Added by us, then removed</div>
      <div class="cl-list">${removed.map((k) => `<div class="cl-item ${k.kind === "remove" ? "rm-def" : "rm-own"}"><div class="cl-h"><span class="muted">${esc(title(k.art))}</span><span class="grow"></span>
        <button class="btn small" data-cl-back="${k.id}">↩ Put back</button>${k.kind === "add" ? `<button class="btn small danger" data-cl-del="${k.id}">Delete for good</button>` : ""}</div>
        <div class="cl-txt"><s>${esc(k.kind === "remove" ? k.target : k.text)}</s></div></div>`).join("") || `<p class="muted">No removed clause.</p>`}</div></div>`;
  $("#pdRiderSave", box).onclick = async () => { const { error } = await sb.from("floriqa_artist_billing").upsert({ artist_id: a.id, rider: $("#pdRider", box).value.trim() || null, updated_at: new Date().toISOString() });
    if (error) return toast("Error: " + error.message, "err"); toast("Technical rider saved."); };
  $("#pdMulti", box).onclick = () => multiContract(a, b, clauses);
  $("#pdAdd", box).onclick = async () => { const r = await addClauseDialog(S); if (r) save([...clauses, r], "Clause added."); };
  $$("[data-cl-edit]", box).forEach((x) => x.onclick = async () => { const k0 = clauses.find((k) => k.id === x.dataset.clEdit); const r = await addClauseDialog(S, k0); if (r) save(clauses.map((k) => k.id === k0.id ? r : k), "Clause saved."); });
  $("#pdRemove", box).onclick = async () => { const r = await removeClauseDialog(S, added); if (!r) return;
    const L = clauses.map((k) => r.own.includes(k.id) ? { ...k, removed: true } : k).concat(r.def.map((d) => ({ id: crypto.randomUUID(), kind: "remove", art: d.art, target: d.text.slice(0, 160) })));
    save(L, "Clause(s) removed."); };
  $$("[data-cl-back]", box).forEach((x) => x.onclick = () => { const k0 = clauses.find((k) => k.id === x.dataset.clBack);
    save(k0.kind === "remove" ? clauses.filter((k) => k.id !== k0.id) : clauses.map((k) => k.id === k0.id ? { ...k, removed: false } : k), "Clause put back."); });
  $$("[data-cl-del]", box).forEach((x) => x.onclick = async () => { if (!(await Floriqa.confirmBox({ title: "Delete this clause for good?", text: "Contracts already sent keep it.", ok: "Delete" }))) return;
    save(clauses.filter((k) => k.id !== x.dataset.clDel), "Clause deleted."); });
}
// ajouter une clause : un article, le texte (français, anglais facultatif)
function addClauseDialog(S, k0) {
  const k = { ...(k0 || {}) };
  return new Promise((resolve) => {
    const w = document.createElement("div"); w.className = "confirm-overlay";
    w.innerHTML = `<div class="card confirm-box dd-box" role="dialog" aria-modal="true"><h3>${k0 ? "Edit the clause" : "＋ Add a clause"}</h3>
      <label class="field" style="margin-top:.7rem"><span>Article of the contract</span><select data-k="art"><option value="">— Choose the article —</option>${S.map((x) => `<option value="${esc(x.art)}" ${x.art === k.art ? "selected" : ""}>${esc(x.title)}</option>`).join("")}</select></label>
      <label class="field"><span>Clause (French)</span><textarea data-k="text" style="min-height:100px">${esc(k.text || "")}</textarea></label>
      <label class="field"><span>In English (for contracts in English — optional)</span><textarea data-k="text_en" style="min-height:70px">${esc(k.text_en || "")}</textarea></label>
      <div class="toolbar" style="justify-content:flex-end;margin-top:1rem"><button class="btn" data-no>Cancel</button><button class="btn primary" data-yes>Save</button></div></div>`;
    document.body.appendChild(w);
    const v = (n) => w.querySelector(`[data-k=${n}]`).value.trim();
    w.querySelector("[data-no]").onclick = () => { w.remove(); resolve(null); };
    w.querySelector("[data-yes]").onclick = () => { if (!v("art")) return toast("Choose the article.", "err"); if (!v("text")) return toast("Write the clause.", "err");
      w.remove(); resolve({ id: k.id || crypto.randomUUID(), kind: "add", art: v("art"), text: v("text"), text_en: v("text_en") }); };
  });
}
// retirer : toutes les clauses visibles de l'article (contrat par défaut + nos clauses ajoutées), une ou plusieurs
function removeClauseDialog(S, added) {
  return new Promise((resolve) => {
    const w = document.createElement("div"); w.className = "confirm-overlay"; let art = "";
    const draw = () => {
      const sec = S.find((x) => x.art === art), own = added.filter((k) => k.art === art);
      w.innerHTML = `<div class="card confirm-box dd-box" role="dialog" aria-modal="true"><h3>✖ Remove a clause</h3>
        <label class="field" style="margin-top:.7rem"><span>Article of the contract</span><select data-art><option value="">— Choose the article —</option>${S.map((x) => `<option value="${esc(x.art)}" ${x.art === art ? "selected" : ""}>${esc(x.title)}</option>`).join("")}</select></label>
        ${art ? `<p class="muted" style="margin:.2rem 0 .5rem">Tick the clause(s) to remove for this artist.</p><div class="cl-pick">
          ${(sec ? sec.units : []).map((u, j) => `<label class="cl-unit"><input type="checkbox" data-def="${j}"> <span>${esc(u.text.length > 260 ? u.text.slice(0, 260) + "…" : u.text)}</span></label>`).join("")}
          ${own.map((k) => `<label class="cl-unit own"><input type="checkbox" data-own="${k.id}"> <span>${esc(k.text)} <i class="muted">(added by us)</i></span></label>`).join("")}</div>` : ""}
        <div class="toolbar" style="justify-content:flex-end;margin-top:1rem"><button class="btn" data-no>Cancel</button><button class="btn danger" data-yes>Remove</button></div></div>`;
      w.querySelector("[data-art]").onchange = (e) => { art = e.target.value; draw(); };
      w.querySelector("[data-no]").onclick = () => { w.remove(); resolve(null); };
      w.querySelector("[data-yes]").onclick = () => {
        const def = [...w.querySelectorAll("[data-def]:checked")].map((x) => ({ art, text: sec.units[+x.dataset.def].text })), own2 = [...w.querySelectorAll("[data-own]:checked")].map((x) => x.dataset.own);
        if (!def.length && !own2.length) return toast("Tick at least one clause.", "err");
        w.remove(); resolve({ def, own: own2 }); };
    };
    draw(); document.body.appendChild(w);
  });
}

// ---------- fiche artiste : facturation ----------
const F_flag = (c) => /^[A-Z]{2}$/.test(c || "") ? String.fromCodePoint(...[...c].map((x) => 127397 + x.charCodeAt(0))) : "";
const MATE = [["legal_name", "Real name (contract)"], ["profession", "Profession (e.g. DJ / Producteur)"], ["id_number", "CIN / passport n°"], ["id_date", "Issued on"], ["ministry_no", "Ministry of Culture registration n° (if applicable)"], ["ministry_date", "Registration date"]];
const MATE_BANK = [["bank_holder", "Account holder"], ["bank_name", "Bank"], ["rib", "RIB — for payments in TND"], ["iban", "IBAN — for international payments (EUR)"], ["bic", "BIC / SWIFT — international payments"], ["share", "Share of the fee, in % (empty = equal shares)"]];
// comptes à remplir : un seul (celui de la société) si payé en société, sinon un par personne
const billAccounts = (b) => b?.payee_kind === "company" ? [b] : billPeople(b);
const personName = (x, i) => x.legal_name || `Artist ${i + 1}`;
const billPeople = (b) => [b, ...(Array.isArray(b?.members) ? b.members : [])].filter(Boolean);
// visa : chaque membre du groupe voyage avec son propre passeport ; on garde le cas le plus strict
async function groupVisa(bill, dest) {
  const all = (await Promise.all(billPeople(bill).map(async (p) => ({ p, v: await visaCheck(p.nationalities || [], dest) })))).filter((x) => x.v);
  if (!all.length) return null;
  const rank = (v) => v.needed ? 3 : v.needed === null ? 2 : v.warn ? 1 : 0;
  return { ...[...all].sort((x, y) => rank(y.v) - rank(x.v))[0].v, all, who: billPeople(bill) };
}
async function mountBilling(box, a) {
  const b = (await getBilling(a.id)) || { profession: "DJ / Producteur", residence_country: "Tunisie", residence_code: "TN", currency: "TND", nationalities: ["TN"] };
  const missing = billPeople(b).some((x) => !x.legal_name) || billAccounts(b).some((x) => !(x.rib || x.iban));
  const nats = (b.nationalities || []).map((c) => countryName(c)).join(", ");
  const F = (k, l) => `<label class="field"><span>${l}</span><input type="text" name="${k}" value="${esc(b[k] ?? (k === "billing_line" ? `${a.name}${a.tagline ? ` (${a.tagline})` : ""}` : ""))}"></label>`;
  const L = Object.fromEntries(BILL_FIELDS);
  const rc = a.residence_code || "TN", cur = rc === "TN" ? "TND" : "€";
  box.innerHTML = `
    <h3>Billing &amp; contract</h3>
    <p class="muted" style="margin:.3rem 0 .8rem">🔒 Private — only this artist's Floriqa Agents and full-access admins see it.</p>
    ${missing ? `<p style="color:#b5651d;margin-bottom:.6rem">⚠️ Fill in at least the real name, and the RIB (payments in TND) or the IBAN + BIC (international payments), before preparing a contract.</p>` : ""}
    <div data-agree></div>
    <datalist id="ctyList">${COUNTRIES.map((x) => `<option value="${esc(x.en)}">`).join("")}</datalist>
    <form id="blForm">
      <section class="bl-card"><h4>🎧 Artist</h4>
        <div class="bl-sub" data-first><div class="bl-subh" data-h1></div><p class="muted" data-hint style="font-size:.82rem;margin:-.2rem 0 .6rem" hidden>The person who contacted us. If they wrote for the whole group, put here the details of one of its members.</p>
          <div class="row2">${F("legal_name", b.payee_kind === "company" ? "Artist's real name (contract)" : L.legal_name).replace("<span>", '<span data-lnl>')}${F("profession", L.profession)}${F("id_number", L.id_number)}${F("id_date", L.id_date)}
          ${F("ministry_no", L.ministry_no)}${F("ministry_date", L.ministry_date)}
          <label class="field"><span>Nationality / nationalities (comma separated)</span><input type="text" name="nats" list="ctyList" value="${esc(nats)}" placeholder="Tunisia, France"></label></div></div>
        <div data-mates></div>
        <button class="btn small" type="button" data-madd style="margin:.7rem 0 .9rem">＋ Add a co-artist (duo, trio, group)</button>
        <div class="row2">${F("billing_line", L.billing_line)}</div></section>
      <section class="bl-card"><h4>🏠 Residence</h4>
        <div class="bl-res"><span>${F_flag(rc)} <b>${esc(a.residence_city ? `${a.residence_city}, ` : "")}${esc(countryName(rc))}</b></span></div></section>
      <section class="bl-card"><h4>💳 Payment of the fee</h4>
        <div class="lg-modes" style="margin:.1rem 0 .6rem"><label class="lg-mode"><input type="radio" name="payee_kind" value="individual" ${b.payee_kind !== "company" ? "checked" : ""}><span>👤 The artist (individual)</span></label>
          <label class="lg-mode"><input type="radio" name="payee_kind" value="company" ${b.payee_kind === "company" ? "checked" : ""}><span>🏢 The artist's company</span></label></div>
        <div class="bl-sub" data-co ${b.payee_kind === "company" ? "" : "hidden"}><div class="bl-subh">🏢 Company</div><div class="row2">
          <label class="field"><span>Company name</span><input type="text" name="company_name" value="${esc(b.company_name || "")}"></label>
          <label class="field"><span>Company tax ID (matricule fiscal)</span><input type="text" name="company_tax_id" value="${esc(b.company_tax_id || "")}"></label>
          <label class="field" style="grid-column:1/-1"><span>Company address</span><input type="text" name="company_address" value="${esc(b.company_address || "")}"></label></div></div>
        <div data-bankhome><div class="bl-sub" data-bank><div class="bl-subh" data-bh>🏦 Bank account</div><div class="row2">${F("bank_holder", "Account holder")}${F("bank_name", L.bank_name)}${F("rib", "RIB — for payments in TND")}${F("iban", "IBAN — for international payments (EUR)")}${F("bic", "BIC / SWIFT — international payments")}</div></div></div><p class="muted" data-each hidden style="margin:.2rem 0 0">🏦 Each artist has their own bank account: fill it in on their card above.</p></section>
      <button class="btn primary" type="submit">Save billing &amp; contract settings</button>
    </form>`;
  if (typeof mountAgreement === "function") mountAgreement($("[data-agree]", box), a, b);
  const BK = ["bank_holder", "bank_name", "rib", "iban", "bic"], bkIn = (k) => $(`#blForm [name=${k}]`, box), stash = {}; let payMode = b.payee_kind === "company" ? "company" : "individual";
  $$("#blForm [name=payee_kind]", box).forEach((r) => r.onchange = () => { const co = $("#blForm [name=payee_kind]:checked", box).value === "company";
    $("#blForm [data-co]", box).hidden = !co; $("#blForm [data-lnl]", box).textContent = co ? "Artist's real name (contract)" : L.legal_name;
    // le compte de la société n'est jamais repris comme compte d'une personne (et l'inverse) ; revenir en arrière le remet
    const now = co ? "company" : "individual"; if (now !== payMode) { stash[payMode] = BK.map((k) => bkIn(k).value); BK.forEach((k, i) => { bkIn(k).value = stash[now]?.[i] ?? ""; }); payMode = now; }
    relabel(); });
  // duo, trio, groupe : une fiche par personne
  const mates = $("[data-mates]", box), blank = { profession: "DJ / Producteur", nationalities: [] };
  const relabel = () => { const L2 = $$("[data-mate]", mates); $("[data-h1]", box).textContent = L2.length ? "Artist 1 · first contact" : ""; $("[data-h1]", box).hidden = !L2.length; $("[data-hint]", box).hidden = !L2.length; $("[data-first]", box).classList.toggle("solo", !L2.length);
    L2.forEach((m, i) => { $("[data-hn]", m).textContent = `Artist ${i + 2}`; });
    // groupe payé en individuel : le compte du premier artiste passe dans sa fiche, et chaque co-artiste a le sien
    const co = $("#blForm [name=payee_kind]:checked", box).value === "company", each = L2.length > 0 && !co, bank = $("[data-bank]", box);
    (each ? $("[data-first]", box) : $("[data-bankhome]", box)).appendChild(bank); $("[data-each]", box).hidden = !each; $("[data-bh]", box).textContent = each ? "🏦 Bank account of this artist" : co ? "🏦 Bank account (the company's)" : "🏦 Bank account";
    $$("[data-mbank]", mates).forEach((x) => { x.hidden = !each; }); };
  const addMate = (m, focus) => {
    const d = document.createElement("div"); d.className = "bl-sub"; d.dataset.mate = "";
    d.innerHTML = `<div class="bl-subh bl-mh"><span data-hn></span><button type="button" class="btn small danger" data-mdel>Remove</button></div><div class="row2">${MATE.map(([k, l]) => `<label class="field"><span>${l}</span><input type="text" data-k="${k}" value="${esc(m[k] || "")}" ${/_date$/.test(k) ? 'placeholder="jj-mm-aaaa" inputmode="numeric" maxlength="10" autocomplete="off"' : ""}></label>`).join("")}
      <label class="field"><span>Nationality / nationalities (comma separated)</span><input type="text" data-k="nats" list="ctyList" value="${esc((m.nationalities || []).map((c) => countryName(c)).join(", "))}" placeholder="Tunisia, France"></label></div>
      <div class="bl-sub" data-mbank><div class="bl-subh">🏦 Bank account of this artist</div><div class="row2">${MATE_BANK.map(([k, l]) => `<label class="field"><span>${l}</span><input type="text" data-k="${k}" value="${esc(m[k] ?? "")}" ${k === "share" ? 'inputmode="decimal" placeholder="equal"' : ""}></label>`).join("")}</div></div>`;
    $$('[data-k$="_date"]', d).forEach((i) => { i.oninput = () => Floriqa.dateType(i); });
    d.addEventListener("input", (e) => e.target.classList.remove("bad"));
    $("[data-mdel]", d).onclick = () => { const n = $('[data-k="legal_name"]', d).value.trim(); if (n && !confirm(`Remove ${n} from this group?`)) return; d.remove(); relabel(); };
    mates.appendChild(d); relabel(); if (focus) $("input", d).focus();
  };
  (Array.isArray(b.members) ? b.members : []).forEach((m) => addMate(m)); relabel();
  $("[data-madd]", box).onclick = () => addMate(blank, true);
  // dates au format jj-mm-aaaa : tirets ajoutés en tapant, date vérifiée à l'enregistrement
  const DATE_F = ["id_date", "ministry_date"];
  DATE_F.forEach((k) => { const i = $(`#blForm [name=${k}]`, box); if (!i) return;
    i.placeholder = "jj-mm-aaaa"; i.inputMode = "numeric"; i.maxLength = 10; i.autocomplete = "off";
    const old = /^(\d{1,2})[\/. -](\d{1,2})[\/. -](\d{4})$/.exec(i.value.trim()) || /^(\d{4})-(\d{2})-(\d{2})$/.exec(i.value.trim());
    if (old) i.value = old[1].length === 4 ? `${old[3]}-${old[2]}-${old[1]}` : `${old[1].padStart(2, "0")}-${old[2].padStart(2, "0")}-${old[3]}`;
    i.oninput = () => Floriqa.dateType(i); });
  $("#blForm", box).onsubmit = async (e) => {
    e.preventDefault();
    for (const k of DATE_F) { const i = $(`#blForm [name=${k}]`, box); const er = i && i.value.trim() ? Floriqa.dateErr(i.value) : ""; if (er) { i.classList.add("bad"); i.focus(); return toast(`“${i.closest("label")?.querySelector("span")?.textContent || k}”: ${{ format: "write the date jj-mm-aaaa (e.g. 23-10-2024)", invalid: "this date does not exist — check the day and the month", future: "this date is in the future", old: "check the year" }[er]}.`, "err"); } }
    const fd = new FormData(e.target), row = { artist_id: a.id, updated_at: new Date().toISOString() };
    row.payee_kind = fd.get("payee_kind") === "company" ? "company" : "individual";
    ["company_name", "company_tax_id", "company_address"].forEach((k) => row[k] = row.payee_kind === "company" ? String(fd.get(k) || "").trim() || null : null);
    if (row.payee_kind === "company" && (!row.company_name || !row.company_tax_id || !row.company_address)) return toast("Fill in the company name, tax ID and address.", "err");
    BILL_FIELDS.map((x) => x[0]).forEach((k) => row[k] = String(fd.get(k) || "").trim() || null);
    row.currency = (a.residence_code || "TN") === "TN" ? "TND" : "€"; // Tunisie : TND, sinon EUR
    const natList = String(fd.get("nats") || "").split(/[,;]+/).map((x) => x.trim()).filter(Boolean);
    const codes = natList.map(codeOf);
    if (codes.some((x) => !x)) return toast(`Unknown country: ${natList[codes.indexOf(null)]}`, "err");
    row.nationalities = codes;
    row.members = [];
    for (const d of $$("[data-mate]", mates)) {
      const m = {}, inp = (k) => $(`[data-k="${k}"]`, d), bad = (k, t) => { const i = inp(k); i.classList.add("bad"); i.focus(); return toast(`${$("[data-hn]", d).textContent}: ${t}`, "err"); };
      $$(".bad", d).forEach((i) => i.classList.remove("bad")); MATE.forEach(([k]) => { m[k] = inp(k).value.trim() || null; });
      const ns = inp("nats").value.split(/[,;]+/).map((x) => x.trim()).filter(Boolean), cs = ns.map(codeOf);
      if (row.payee_kind !== "company") { MATE_BANK.forEach(([k]) => { m[k] = inp(k).value.trim() || null; });
        if (m.share) { const n = +m.share.replace("%", "").replace(",", "."); if (!(n > 0 && n < 100)) return bad("share", "the share is a number between 0 and 100."); m.share = n; } }
      for (const k of ["id_date", "ministry_date"]) { const er = m[k] ? Floriqa.dateErr(m[k]) : ""; if (er) return bad(k, { format: "write the date jj-mm-aaaa (e.g. 23-10-2024).", invalid: "this date does not exist.", future: "this date is in the future.", old: "check the year." }[er]); }
      if (cs.some((x) => !x)) return bad("nats", `unknown country: ${ns[cs.indexOf(null)]}`);
      m.nationalities = cs; row.members.push(m);
    }
    { const sh = row.members.filter((m) => m.share); if (sh.length && (sh.length < row.members.length || sh.reduce((t, m) => t + m.share, 0) >= 100)) return toast("Shares: fill in every co-artist's share (Artist 1 gets the rest, so the total must stay under 100), or leave them all empty for equal shares.", "err"); }
    row.residence_code = a.residence_code || "TN";
    row.residence_country = countryName(row.residence_code, "fr");
    const { error } = await sb.from("floriqa_artist_billing").upsert(row);
    if (error) return toast("Error: " + error.message, "err");
    // groupe payé en individuel : un dossier de documents légaux par personne
    if (row.members.length && row.payee_kind !== "company") {
      const { data: fo } = await sb.from("floriqa_presskit_folders").select("name, sort").eq("artist_id", a.id); let n = Math.max(0, ...(fo || []).map((x) => x.sort || 0));
      const add = [row, ...row.members].map((x) => x.legal_name).filter(Boolean).map((x) => `Legal Documents — ${x}`.slice(0, 120)).filter((x) => !(fo || []).some((y) => y.name.toLowerCase() === x.toLowerCase()));
      if (fo && add.length) await sb.from("floriqa_presskit_folders").insert(add.map((name) => ({ artist_id: a.id, name, legal: true, sort: ++n })));
    }
    toast(billPeople(row).every((x) => x.legal_name) ? "Billing saved." : "Saved. Some real names are still missing: they are needed before a contract."); mountBilling(box, a);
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
    clash.forEach((x) => out.push(["err", `📅 ${["awaiting_docs", "confirmed"].includes(x.status) ? "Already CONFIRMED" : x.status === "awaiting_payment" ? "Signed, awaiting payment" : "Other request"} on ${fmtDay(x.day)}: ${esc(x.event || "")} (${esc(x.city || "")})${x.hold_until ? ` — on hold until ${fmtDay(x.hold_until)}` : ""}`]));
  }
  if (b.hold_until) { const exp = new Date(b.hold_until) < today; out.push([exp ? "err" : "info", `⏳ Date on hold until ${fmtDay(b.hold_until)}${exp ? " — expired" : ""}`]); }
  const dest = b.country_code || codeOf(b.country);
  if (bill && dest && dest !== (bill.residence_code || "TN")) {
    const gv = await groupVisa(bill, dest);
    for (const { p, v } of gv?.all || []) out.push([v.needed ? "err" : v.warn ? "info" : "ok", `🛂 ${gv.who.length > 1 && p.legal_name ? `<b>${esc(p.legal_name)}</b> · ` : ""}${flag(v.passport)} ${esc(countryName(v.passport))} passport → ${flag(dest)} ${esc(countryName(dest))}: <b>${esc(v.label)}</b>${v.needed ? " — visa needed (indication only: check with the embassy)" : ""}`]);
  } else if (!bill && b.artist_id) out.push(["info", "🛂 Add the artist's nationalities in Artists → Billing &amp; contract to get the visa check."]);
  const color = { err: "rgba(220,60,80,.12)", info: "rgba(34,58,92,.07)", ok: "rgba(40,160,90,.1)" };
  box.innerHTML = out.map(([k, t]) => `<div style="padding:.5rem .7rem;border-radius:8px;margin-bottom:.4rem;background:${color[k]};font-size:.88rem">${t}</div>`).join("");
  $$("[data-insert]", box).forEach((x) => x.onclick = () => {
    const t = $("#msgForm textarea[name=body]"); if (!t) return;
    t.value = x.dataset.insert === "fee"
      ? `Hello ${b.promoter},\n\nThank you very much for your interest in ${b.artist_name}. Unfortunately the offer is below what we can accept for this date. If you can review the fee, we would be happy to discuss it.\n\nBest regards,\n${replySign()}`
      : `Hello ${b.promoter},\n\nThank you for your offer for ${b.artist_name}. The artist does not follow event dress codes or themes, so unfortunately we can't confirm under this condition. If the dress code is not mandatory for the artist, we'd be happy to move forward.\n\nBest regards,\n${replySign()}`;
    t.focus(); t.scrollIntoView({ block: "center" });
  });
  // ➕ ajouter le promoteur à la base (onglet Database) ; s'il y est déjà (même e-mail ou même nom), on l'indique
  { const ab = $("#prAddDb");
    if (ab) { const nm = (b.organization || b.promoter || "").trim(), em = (b.email || "").trim().toLowerCase();
      // même promoteur = même e-mail ou même téléphone ; un nom identique seul peut être un homonyme (on le signale dans la fenêtre)
      const dg = (x) => String(x || "").replace(/[^0-9]/g, "").replace(/^00/, ""), bp = dg(b.phone), N = (x) => String(x || "").trim().toLowerCase();
      let similar = [];
      const found = async () => { const ors = [em ? `email.ilike.${em}` : "", nm ? `name.ilike.${nm.replace(/[,()]/g, " ")}` : "", bp.length >= 8 ? `phone.ilike.%${bp.slice(-8)}%` : ""].filter(Boolean).join(","); if (!ors) return null;
        const { data } = await sb.from("floriqa_prospects").select("id, name, email, phone, city, country, country_code, archived_at").or(ors).limit(20);
        const strong = (data || []).find((x) => (em && N(x.email) === em) || (bp.length >= 8 && dg(x.phone).endsWith(bp.slice(-8))));
        const sameNameCountry = (data || []).find((x) => N(x.name) === N(nm) && ((x.country_code && b.country_code && x.country_code.toUpperCase() === String(b.country_code).toUpperCase()) || (x.country && N(x.country) === N(b.country))) && !(x.email && em && N(x.email) !== em));
        similar = (data || []).filter((x) => x !== strong && x !== sameNameCountry && N(x.name) === N(nm));
        return strong || sameNameCountry || null; };
      const mark = (p) => { ab.textContent = `✓ In the promoters database${p?.name && p.name !== nm ? ` (${p.name})` : ""}`; ab.disabled = true; ab.style.opacity = ".75"; };
      const ex = await found();
      // archivé : on le restaure (il retrouve tout son historique)
      if (ex?.archived_at) { ab.textContent = "♻️ Restore in the promoters database (archived)"; ab.onclick = async () => { const { error } = await sb.from("floriqa_prospects").update({ archived_at: null }).eq("id", ex.id);
        if (error) return toast("Error: " + error.message, "err"); mark(ex); toast("Restored in the promoters database, with its history."); }; }
      else if (ex) mark(ex);
      else ab.onclick = async () => {
        const soc = b.social_link || "", ig = /instagram\.com|^@/i.test(soc) ? soc : "";
        const row = { name: nm || b.email || "", kind: "promoter", contact_name: b.promoter || "", email: em, phone: b.phone || "", city: b.city || "", country: b.country || "",
          capacity: parseInt(String(b.capacity || "").replace(/[^0-9]/g, ""), 10) || "", instagram: ig, website: !ig && soc ? soc : "",
          notes: `Added from the booking request « ${b.event || ""} » (${b.artist_name || ""}).` };
        // fenêtre de vérification : ce qu'on a récolté, modifiable, puis confirmation
        const F = [["name", "Name (organisation)"], ["contact_name", "Contact name"], ["email", "E-mail"], ["phone", "Phone"], ["city", "City"], ["country", "Country"], ["capacity", "Capacity"], ["instagram", "Instagram"], ["website", "Website"], ["notes", "Notes"]];
        const ov = document.createElement("div"); ov.className = "confirm-overlay";
        ov.innerHTML = `<div class="card confirm-box pdb-box"><h3>➕ Add to the promoters database</h3><p class="muted">Here is what was collected from this booking. Check or complete it, then confirm.</p>
          ${similar.length ? `<div class="pdb-warn">⚠️ <b>Same name already in the database — probably someone else</b> (different e-mail, phone or country):${similar.map((x) => `<div>• ${esc(x.name)} — ${esc([x.city, x.country].filter(Boolean).join(", ") || "no place")} · ${esc(x.email || "no e-mail")} · ${esc(x.phone || "no phone")}</div>`).join("")}<small>If it's in fact the same promoter, cancel and update that card in the Database instead.</small></div>` : ""}
          <form class="pdb-form">${F.map(([k, l]) => `<label class="field ${k === "notes" ? "full" : ""}"><span>${l}</span>${k === "notes" ? `<textarea name="${k}" rows="2">${esc(row[k])}</textarea>` : `<input name="${k}" type="${k === "capacity" ? "number" : "text"}" value="${esc(String(row[k] ?? ""))}">`}</label>`).join("")}
          <label class="field"><span>Type</span><select name="kind">${Object.entries({ promoter: "Promoter", club: "Club", festival: "Festival", event: "Event / party", bar: "Bar / rooftop", agency: "Agency", other: "Other" }).map(([k, l]) => `<option value="${k}" ${k === "promoter" ? "selected" : ""}>${l}</option>`).join("")}</select></label></form>
          <div class="toolbar" style="justify-content:flex-end;gap:.5rem;margin-top:1rem"><button class="btn" data-no>Cancel</button><button class="btn primary" data-yes>✓ Confirm and add</button></div></div>`;
        document.body.appendChild(ov); const close = () => ov.remove();
        ov.querySelector("[data-no]").onclick = close; ov.onclick = (e) => { if (e.target === ov) close(); };
        ov.querySelector("[data-yes]").onclick = async () => { const fd = new FormData(ov.querySelector("form")), g = (k) => String(fd.get(k) || "").trim();
          if (!g("name")) return toast("The name is required.", "err");
          const cc = Floriqa.countryCode ? Floriqa.countryCode(g("country")) : "";
          const btn = ov.querySelector("[data-yes]"); btn.disabled = true;
          const { data: np, error } = await sb.from("floriqa_prospects").insert({ name: g("name"), kind: g("kind") || "promoter", category: "venues", contact_name: g("contact_name") || null, email: g("email").toLowerCase() || null, phone: g("phone") || null,
            city: g("city") || null, country: g("country") || null, country_code: cc || b.country_code || null, capacity: parseInt(g("capacity"), 10) || null, instagram: g("instagram") || null, website: g("website") || null, notes: g("notes") || null }).select("id, name").single();
          if (error) { btn.disabled = false; return toast("Error: " + error.message, "err"); }
          close(); mark(np); toast("Added to the promoters database."); }; }; } }
  const { data: hist } = await sb.rpc("floriqa_promoter_history", { p_email: b.email });
  const fb = $("#prFlag");
  if (fb) {
    const bl = !!hist?.flag?.blacklisted;
    fb.innerHTML = bl ? "⛔ Blacklisted · Notes" : "Notes &amp; blacklist";
    fb.style.cssText = "margin-left:.5rem" + (bl ? ";background:rgba(220,60,80,.15);border-color:rgba(220,60,80,.6);color:#c0283c" : "");
    fb.onclick = () => promoterBox(b, hist?.flag, () => mountAlerts(box, b));
  }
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
// ---------- « Deal terms » : tous les éléments réglables du contrat, pré-remplis depuis la demande ----------
// tout est stocké dans floriqa_bookings.deal : les clés de négociation (recording, dress…) + deal.contract (les données du contrat).
async function dealData(b) {
  const a = (typeof artists !== "undefined" ? artists : []).find((x) => x.id === b.artist_id);
  const bill = b.artist_id ? await getBilling(b.artist_id) : null;
  const base = await prefill(b, a, bill || {});
  const saved = b.deal?.contract || {};
  const d = { ...base, ...saved };
  ["event", "capacity", "venue", "lineup", "city", "country", "event_dates", "lang", "international", "performances", "perf_type"].forEach((k) => { if (base[k] != null) d[k] = base[k]; });
  // type de chaque set : choisi dans la configuration du contrat (sinon celui demandé par le promoteur)
  // contre-proposition d'horaire / de durée faite dans la configuration du contrat
  if (saved.perf_edit) d.performances = d.performances.map((p, i) => saved.perf_edit[i] ? { ...p, ...saved.perf_edit[i] } : p);
  if (Array.isArray(saved.perf_choice)) d.performances = d.performances.map((p, i) => saved.perf_choice[i] ? { ...p, type: saved.perf_choice[i] } : p);
  if (d.arrival_minutes == null || d.arrival_minutes === "") d.arrival_minutes = 60;
  if (d.meals == null) d.meals = 1;
  if (!saved.travel) d.travel = d.international ? { by: "promoter", mode: "tickets", means: ["plane"], travelers: billPeople(bill).length || 1, class: "économique", baggage: "" }
    : d.transport?.by === "promoter" ? { by: "promoter", mode: "tickets", means: ["car"], travelers: billPeople(bill).length || 1 } : { by: "artist" };
  if (d.travel.by === "promoter" && !d.travel.means) d.travel.means = d.international ? ["plane"] : ["car"];
  if (d.meal_value == null) d.meal_value = saved.meal_buyout ?? base.meal_buyout ?? "";
  d.lang = d.fee_currency === "TND" ? "fr" : "en"; // français + TND seulement si l'artiste réside en Tunisie et joue en Tunisie ; sinon anglais + euros
  return { d, a, bill: bill || {}, base };
}
async function mountDeal(box, b, reload) {
  const { d, a, bill, base } = await dealData(b);
  const deal = b.deal || {}, rec = deal.recording || {}, dr = deal.dress || {}, sp = deal.sponsor || {}, ex = deal.exclusivity || {};
  const { data: ct } = await sb.from("floriqa_contracts").select("*").eq("booking_id", b.id).maybeSingle();
  // contrat envoyé : la configuration est figée (renégocier la rouvre)
  if (ct && ["sent", "completed", "signed"].includes(ct.status)) return mountSentContract(box, b, ct, a, reload);
  const v = (x) => esc(x ?? "");
  const inp = (k, l, val, type = "text", extra = "") => `<label class="field"><span>${l}</span><input type="${type}" name="${k}" value="${v(val)}" ${extra}></label>`;
  // infos fixes, venant de la demande : affichées mais non modifiables
  const fix = (k, l, val) => `<label class="field"><span>${l} 🔒</span><input type="text" name="${k}" value="${v(val)}" readonly class="dl-fixed" tabindex="-1"></label>`;
  const sel = (name, l, opts, val) => `<label class="field"><span>${l}</span><select name="${name}">${opts.map(([k, t]) => `<option value="${k}" ${String(val ?? opts[0][0]) === k ? "selected" : ""}>${t}</option>`).join("")}</select></label>`;
  const chk = (k, l, on) => `<label class="field dl-chk"><input type="checkbox" name="${k}" ${on ? "checked" : ""}> <span>${l}</span></label>`;
  const by = (k, l, o) => sel(k + "_by", `${l} paid by`, [["artist", "The artist"], ["promoter", "The promoter"]], o?.by === "promoter" ? "promoter" : "artist");
  const pOff = deal.contract?.perf_off || [], bOff = deal.contract?.b2b_off || [];
  const TYPES = a?.perf_types?.length ? a.perf_types : ["DJ Set"], asked = base.performances || [];
  // plusieurs types possibles pour l'artiste : un choix par set (le promoteur a fait le sien dans le formulaire de booking)
  const typeSel = (p, i) => TYPES.length < 2 ? "" : `<label class="field dl-ptype"><span>Type of performance${asked[i]?.type ? ` <small class="muted">· promoter asked: ${v(asked[i].type)}</small>` : ""}</span>
      <select data-p="type">${TYPES.map((t) => `<option ${(p.type || asked[i]?.type || TYPES[0]) === t ? "selected" : ""}>${v(t)}</option>`).join("")}</select></label>`;
  const perfRow = (p = {}, i = 0) => `<div class="ct-perf dl-perf dl-perf-fixed ${TYPES.length > 1 ? "dl-perf-typed" : ""} ${pOff.includes(i) ? "dl-perf-off" : ""} ${bOff.includes(i) ? "dl-b2b-off" : ""}" data-i="${i}">
      <label class="field"><span>Date 🔒</span><input type="text" data-p="date" value="${v(p.date)}" readonly class="dl-fixed" tabindex="-1"></label>
      <label class="field"><span>Set time</span><input type="text" data-p="time" value="${v(p.time)}" placeholder="e.g. 1:00 AM – 3:00 AM"></label>
      <label class="field"><span>Duration 🔒</span><input type="text" data-p="duration" value="${v(p.duration)}" readonly class="dl-fixed" tabindex="-1"></label>
      <label class="field"><span>B2B with 🔒</span><input type="text" data-p="b2b" value="${v(p.b2b)}" readonly class="dl-fixed" tabindex="-1"></label>${typeSel(p, i)}</div>`;
  const tr = d.travel || {};
  // choix pas encore décidés : la liste affiche « — Choose — » (le contrat garde la valeur par défaut DEF)
  const sv = deal.contract || {};
  const DEF = { travel_mode: tr.by === "artist" ? "artist" : tr.mode === "budget" ? "budget" : "tickets",
    acc_mode: d.accommodation?.by !== "promoter" ? "artist" : d.accommodation?.mode === "budget" ? "budget" : "booking",
    dressing_mode: d.dressing?.mode || "none", rec_mode: rec.mode || "none", sp_allowed: sp.allowed ? "yes" : "no" };
  const DECIDED = Array.isArray(sv.decided) ? Object.fromEntries(Object.keys(DEF).map((k) => [k, sv.decided.includes(k)]))
    : { travel_mode: !!sv.travel, acc_mode: !!sv.accommodation, dressing_mode: !!sv.dressing, rec_mode: !!deal.recording, sp_allowed: !!deal.sponsor };
  // « No » = le promoteur ne prend pas en charge (choix du formulaire de booking), pas encore accepté par nous
  const DECL = Array.isArray(sv.declined) ? sv.declined : [];
  const BOOK_NO = { travel_mode: b.transport === false, acc_mode: b.accommodation === false, meal_mode: b.hospitality === false };
  const cv = (k) => DECL.includes(k) ? "no" : DECIDED[k] ? DEF[k] : (BOOK_NO[k] && !Array.isArray(sv.decided) ? "no" : "");
  const home = a?.residence_code || bill.residence_code || "TN";
  const locked = ct && ["completed", "signed"].includes(ct.status);
  box.innerHTML = `${ppBanner(b)}
    <details open><summary style="cursor:pointer"><h3 style="display:inline">Deal terms</h3> <span class="muted">— everything adjustable in the contract, pre-filled from the request. <span class="dl-legend">Filled</span></span></summary>
    ${locked ? `<p class="dl-warn">The promoter has already completed the contract: changes saved here won't modify it any more.</p>` : ""}
    <form id="dlForm" class="dl-form">
      <h4>Promoter (party to the contract)</h4>
      ${(() => { const L = { ...(sv.promoter_legal || {}) }, per = (L.kind || b.promoter_info?.kind) === "person";
        const t = (k, l, val, ph = "") => `<label class="field"><span>${l}</span><input type="text" name="${k}" value="${v(val)}" placeholder="${v(ph)}"></label>`;
        return `<div class="row2"><label class="field"><span>The promoter is <small class="muted">· chosen in the booking form, change it if they made a mistake</small></span><select name="pl_kind"><option value="company" ${per ? "" : "selected"}>An organisation</option><option value="person" ${per ? "selected" : ""}>An individual</option></select></label><span></span></div>
        <div data-pl="company" ${per ? "hidden" : ""}>
          <div class="row2"><label class="field"><span>Organisation name 🔒</span><input type="text" name="pl_company" value="${v(b.promoter_info?.company || b.organization)}" readonly class="dl-fixed" tabindex="-1"></label>${t("pl_tax_id", "Tax ID / registration number", L.tax_id, "matricule fiscal")}</div>
          ${t("pl_address", "Registered address", L.address)}
          ${(() => { const rn = b.promoter_info?.rep_name || (b.promoter && b.promoter !== b.organization ? b.promoter : "");
            return `<div class="row2">${t("pl_rep_name", "Signatory's full name", sv.promoter_legal?.rep_name ?? rn, "Real first and last name")}<span></span></div>`; })()}
        </div>
        <div data-pl="person" ${per ? "" : "hidden"}>
          <div class="row2">${(() => { // personne : son nom ; si la demande venait d'une organisation, c'est le nom du signataire (pas celui de l'organisation)
            const bi = b.promoter_info || {}, fn = bi.kind === "person" ? (bi.full_name || b.organization) : (bi.rep_name || (b.promoter && b.promoter !== b.organization ? b.promoter : ""));
            return t("pl_full_name", "Full name", sv.promoter_legal?.full_name ?? fn, "Real first and last name"); })()}<span></span></div>
          <div class="row2"><label class="field"><span>ID document</span><select name="pl_id_type"><option value="CIN" ${L.id_type === "CIN" ? "selected" : ""}>CIN</option><option value="passeport" ${L.id_type !== "CIN" ? "selected" : ""}>Passport</option></select></label>${t("pl_id_number", "ID / passport number", L.id_number)}</div>
        </div>
        <p class="muted dl-hint">Required: the contract cannot be sent while anything in it is left blank (……).</p>`; })()}
      <h4>Event</h4>
      <div class="row2">${fix("event", "Event", d.event)}${fix("capacity", "Capacity", d.capacity)}</div>
      <div class="row2">${fix("venue", "Venue", d.venue)}${fix("lineup", "Line-up", d.lineup)}</div>
      <label class="field dl-addr"><span>Exact venue address <small class="muted">— street and number; written in the contract and used for the roadmap travel times</small></span><input type="text" name="venue_address" value="${v(d.venue_address)}" placeholder="e.g. Rruga Dëshmorët e Kombit 12, 1001 Tirana"><small class="dl-addr-st" data-addr-st></small></label>
      <div class="row2">${fix("city", "City", d.city)}${fix("country", "Country", d.country)}</div>
      <div class="row2">${fix("event_dates", "Event date(s)", d.event_dates)}${inp("hold_until", "Hold this date until (option)", b.hold_until, "date")}</div>
      <div class="row2"><label class="field"><span>Contract language 🔒</span><input type="hidden" name="lang" value="${v(d.lang)}"><input type="text" value="${d.lang === "en" ? "English" : "Français"}" readonly class="dl-fixed" tabindex="-1"></label><label class="field"><span>Abroad (event outside the artist's country of residence) 🔒</span><input type="hidden" name="international" value="${d.international ? "1" : ""}"><input type="text" value="${d.international ? "Yes — event abroad" : "No — event in the artist's country"}" readonly class="dl-fixed" tabindex="-1"></label></div>

      <h4>Performance(s)</h4>
      <div id="dlPerfs">${(d.performances?.length ? d.performances : [{}]).map(perfRow).join("")}</div>
      <div class="row2">${inp("arrival_minutes", "Artist present before the set (minutes)", d.arrival_minutes ?? 60, "number", 'min="0" step="5"')}<span></span></div>
      ${inp("soundcheck", "Soundcheck", deal.soundcheck)}

      <h4>Fee &amp; payment</h4>
      <div class="dl-type">
        <label class="dl-radio"><input type="radio" name="commission_pct" value="10" ${+d.commission_pct === 10 ? "checked" : ""}><span><b>Contract 10 %</b></span></label>
        <label class="dl-radio"><input type="radio" name="commission_pct" value="15" ${+d.commission_pct !== 10 ? "checked" : ""}><span><b>Contract 15 %</b></span></label>
      </div>
      <div class="row2">${inp("fee_amount", "Net fee", d.fee_amount, "text", 'inputmode="decimal"')}
        <label class="field"><span>Currency 🔒</span><input type="text" name="fee_currency" value="${v(d.fee_currency)}" readonly class="dl-fixed" tabindex="-1"></label></div>
      <div class="row2" id="dlAgency"><label class="field"><span>Agency share paid by the promoter (15 %) 🔒</span><input type="text" name="agency_share" readonly class="dl-fixed" tabindex="-1"></label><label class="field"><span>Total paid by the promoter at signature 🔒</span><input type="text" name="sign_total" readonly class="dl-fixed" tabindex="-1"></label></div>
      <div class="row2">${inp("deposit_pct", "Deposit (%)", d.deposit_pct, "number", 'min="0" max="100"')}
        <label class="field"><span>Balance (%) 🔒</span><input type="text" name="balance_pct" value="${v(100 - (+d.deposit_pct || 0))}" readonly class="dl-fixed" tabindex="-1"></label></div>
      <div class="row2"><label class="field"><span>Deposit paid 🔒</span><input type="text" value="Same day, sent with the signed contract" readonly class="dl-fixed" tabindex="-1"></label>${inp("balance_days", "Balance paid … days before the event (min. 10)", Math.max(10, +d.balance_days || 0), "number", 'min="10"')}</div>
      <p class="muted dl-hint">The contract only enters into force when the promoter sends it back signed together with the proof of payment of everything due at signature. Deposit 100 % = no second payment.</p>
      ${inp("offer_extra", "Extras on top of the fee (optional)", d.offer_extra)}
      <p class="muted dl-hint" id="dlMoney"></p>

      <h4>Access &amp; hospitality</h4>
      <div class="row3">${inp("guests", "Guest list (people)", sv.guests, "number", 'min="0"')}${inp("passes", "Team passes", sv.passes, "number", 'min="0"')}${inp("drink_tickets", "Free drink tokens", sv.drink_tickets, "number", 'min="0"')}</div>
      ${sel("meal_mode", "Meals", [["", "— Choose —"], ["no", "No — not provided by the promoter"], ["provided", "Promoter provides the meals"], ["budget", "Meal budget instead (paid with the fee)"], ["artist", "Paid by the artist"]], DECL.includes("meal_mode") ? "no" : ["provided", "budget", "artist"].includes(d.meal_mode) ? d.meal_mode : (BOOK_NO.meal_mode && !Array.isArray(sv.decided) ? "no" : ""))}
      <div class="row2">${inp("meals", "Number of meals", d.meals, "number", 'min="0"')}<label class="field"><span>Meal budget (<b class="dl-cur">${v(d.fee_currency)}</b>)</span><input type="text" name="meal_value" value="${v(String(d.meal_value ?? "").replace(/[^\d.,]/g, ""))}" inputmode="decimal"></label></div>
      ${inp("hospitality", "Hospitality details (optional)", d.hospitality)}
      <div class="row2">${sel("dressing_mode", "Dressing room", [["", "— Choose —"], ["none", "No dressing room"], ["private", "Private dressing room"], ["shared", "Shared dressing room"]], cv("dressing_mode"))}${inp("dressing_details", "Dressing room details (optional)", d.dressing?.details, "text", 'placeholder="mirror, water, towels, sofa…"')}</div>

      <h4>Travel &amp; accommodation</h4>
      <div class="row2"><label class="field"><span>Departure country (where the artist travels from)</span><select name="depart_code">${COUNTRIES.map((x) => `<option value="${x.c}" ${x.c === (d.depart_code || home) ? "selected" : ""}>${esc(x.fr)}</option>`).join("")}</select></label>${fix("arrival", "Arrival country (event)", d.country)}</div>
      <div class="row2">${sel("travel_mode", "Transport", [["", "— Choose —"], ["no", "No — not provided by the promoter"], ["artist", "Paid by the artist"], ["budget", "Promoter — gives a budget, the artist books"], ["tickets", "Promoter — books and sends the tickets"]], cv("travel_mode"))}
        <label class="field"><span>Transport budget (<b class="dl-cur">${v(d.fee_currency)}</b>)</span><input type="text" name="travel_budget" value="${v(tr.budget)}" inputmode="decimal" placeholder="e.g. 400"></label></div>
      <div class="field dl-means-f"><span>Means of transport accepted</span><div class="dl-means">${[["plane", "✈️ Plane"], ["train", "🚆 Train"], ["car", "🚗 Car"], ["bus", "🚌 Bus"], ["boat", "⛴️ Boat"]].map(([k, t]) => `<label class="dl-chk dl-mean"><input type="checkbox" name="means" value="${k}" ${(tr.means || []).includes(k) ? "checked" : ""}> <span>${t}</span></label>`).join("")}</div></div>
      <div class="row3">${inp("travelers", "Travellers", tr.travelers ?? 1, "number", 'min="1"')}${inp("travel_class", "Class (plane / train)", tr.class || "économique")}${inp("baggage", "Baggage (plane)", tr.baggage, "text", 'placeholder="one checked bag per person for equipment"')}</div>
      <div class="row2">${sel("acc_mode", "Accommodation", [["", "— Choose —"], ["no", "No — not provided by the promoter"], ["artist", "Paid by the artist"], ["budget", "Promoter — provides a budget"], ["booking", "Promoter — books a specific request"]], cv("acc_mode"))}
        <label class="field"><span id="dlAccLbl">Accommodation details</span><input type="text" name="accommodation_details" value="${v(d.accommodation?.details)}"></label></div>

      <div id="dlIntl">
        <h4>Visa (event abroad)</h4>
        ${chk("visa_needed", "Visa needed (adds the visa clause)", d.visa_needed)}
        <div class="row2">${inp("visa_days", "Visa documents sent at least … days before", d.visa_days, "number", 'min="1"')}<label class="field" id="dlVisaFee"><span>Visa fees paid by the promoter (<b class="dl-cur">${v(d.fee_currency)}</b>)</span><input type="text" name="visa_fee" value="${v(d.visa_fee)}" inputmode="decimal"></label></div>
        <p class="muted dl-hint" id="dlVisaHint">The contract adds: the promoter sends all documents needed for the visa; visa fees come on top of the fee and are paid together with the artist's deposit and the agency invoice.</p>
      </div>

      <h4>Promotion, image &amp; rights</h4>
      <div class="row2">${sel("rec_mode", "Recording / broadcast", [["", "— Choose —"], ["none", "Not allowed"], ["audio", "Audio recording"], ["video", "Video recording"], ["live", "Live stream"]], cv("rec_mode"))}${inp("rec_terms", "Recording terms (use, duration…)", rec.terms)}</div>
      <div class="row2">${inp("rec_fee", "Extra fee for the recording (optional)", rec.fee)}${sel("media", "Promoter may film / photograph the artist for promo", [["yes", "Yes"], ["no", "No"]], deal.promoter_media === false ? "no" : "yes")}</div>
      <div class="row2">${sel("dress_mode", "Mandatory dress code / theme", [["none", "None (artist free)"], ["accepted", "Yes"]], dr.mode === "accepted" ? "accepted" : "none")}${inp("dress_desc", "Dress code description", dr.desc, "text", 'placeholder="all white, costume…"')}</div>
      <div class="row2">${sel("sp_allowed", "Brand / sponsor association", [["", "— Choose —"], ["no", "Not allowed"], ["yes", "Allowed"]], cv("sp_allowed"))}${inp("sp_details", "Brands allowed", sp.details)}</div>
      <div class="row2">${inp("billing_line", "Artist billing on promo material", d.billing_line)}${inp("billing_position", "Billing position on the poster", deal.billing_position, "text", 'placeholder="headliner, co-headliner…"')}</div>
      <div class="row2">${inp("ex_km", "Exclusivity radius (km)", ex.km, "number", 'min="0"')}${inp("ex_days", "Exclusivity days before &amp; after", ex.days, "number", 'min="0"')}</div>

      <h4>Other</h4>
      <div id="dlCancel">${inp("cancel_days", "Cancellation notice with 100 % deposit (days, min. 10)", Math.max(10, +d.cancel_days || 0), "number", 'min="10"')}</div>
      <p class="muted dl-hint" id="dlCancelHint">Cancellation by the promoter: before the balance due date (Balance paid … days before the event) the artist keeps the deposit; from that date the full fee is owed.</p>
      <label class="field"><span>Technical rider (appendix 1) 🔒 — from Press &amp; Docs</span><textarea readonly class="dl-fixed dl-rider" tabindex="-1" placeholder="No technical rider yet (Press & Docs tab).">${v(bill.rider)}</textarea></label>
      ${(bill.clauses || []).filter(clauseLive).length ? `<div class="field"><span>Special clauses of the artist (Press &amp; Docs) — untick to leave one out of this contract</span><div class="cl-pick">${(bill.clauses || []).filter(clauseLive).map((k) => { const c2 = clauseForContract(k);
        return `<label class="cl-unit ${c2.action === "remove" ? "rm" : ""}"><input type="checkbox" name="cl" value="${esc(k.id)}" ${!d.clauses || d.clauses.some((y) => y.id === k.id) ? "checked" : ""}> <span><b>${c2.action === "remove" ? "✖ Removed" : c2.contra ? "⚠️ Replaced" : "＋ Added"}</b> — ${esc(c2.action === "remove" ? (c2.targets || [c2.target]).join(" / ").slice(0, 140) : (c2.text || "").slice(0, 160))}</span></label>`; }).join("")}</div></div>` : ""}
      <label class="field"><span>Special conditions / additions to the rider (optional)</span><textarea name="extra" placeholder="e.g. 1 extra monitor on stage, a table for the controller…">${v(d.extra)}</textarea></label>
      <div class="toolbar"><button class="btn primary" type="submit">Save deal terms</button><button class="btn" type="button" id="dlPreview">Preview the contract</button>
        <button class="btn primary dl-send" type="button" id="dlSend" disabled>Send the contract</button></div>
      <p class="muted dl-missing" id="dlMissing"></p>
    </form></details>`;
  const form = $("#dlForm", box);
  // adresse exacte de la venue : on vérifie tout de suite qu'elle se trouve sur la carte (pour les temps de trajet de la roadmap)
  { const A = form.querySelector("[name=venue_address]"), st = form.querySelector("[data-addr-st]");
    const chk = async () => { const q = A.value.trim(); if (!q) { st.textContent = "⚠️ Not filled in yet: travel times will be estimated from the city only."; st.className = "dl-addr-st warn"; return; }
      st.textContent = "Checking on the map…"; st.className = "dl-addr-st";
      const cc = Floriqa.countryCode ? Floriqa.countryCode(b.country_code || d.country || b.country || "") : "", city = form.querySelector("[name=city]")?.value || d.city || "";
      const pos = await Floriqa.geo.address([q, city].filter(Boolean).join(", "), cc) || await Floriqa.geo.address(q, cc);
      if (A.value.trim() !== q) return;
      st.textContent = pos ? "✓ Found on the map — the roadmap will use it for travel times." : "⚠️ Not found on the map: check the street, the number and the city."; st.className = `dl-addr-st ${pos ? "ok" : "warn"}`; };
    if (A && st) { A.addEventListener("change", chk); chk(); } }
  // le promoteur a dit « Yes » dans le formulaire de booking : seulement budget ou prise en charge directe (pas « No » ni « Paid by the artist »)
  [["travel_mode", b.transport], ["acc_mode", b.accommodation], ["meal_mode", b.hospitality]].forEach(([k, yes]) => {
    const el = form?.[k]; if (!el || yes !== true) return;
    [...el.options].forEach((o) => { if (["no", "artist"].includes(o.value) && !o.selected) o.remove(); });
  });
  // (+) à côté de chaque choix : ajoute la question correspondante dans la réponse au promoteur
  const ASK = {
    // choisi par l'agence : on informe le promoteur au lieu de poser une question
    soundcheck: () => { const t = String(form.soundcheck.value || "").trim();
      return t ? [`Soundcheck prévu : ${t}.`, `Soundcheck: ${t}.`] : ["L'artiste n'a pas besoin de soundcheck.", "The artist does not need a soundcheck."]; },
    guests: () => { const n = +form.guests.value || 0; return [`Liste d'invités de l'artiste : ${n} personne(s) (entrée gratuite ordinaire).`, `Artist's guest list: ${n} people (regular free entry).`]; },
    passes: () => { const n = +form.passes.value || 0; return [`Laissez-passer pour l'équipe de l'artiste : ${n} (mêmes accès que l'artiste).`, `Team passes for the artist's team: ${n} (same access as the artist).`]; },
    drink_tickets: () => { const n = +form.drink_tickets.value || 0; return [`Tickets de boissons pour l'artiste : ${n}.`, `Drink tickets for the artist: ${n}.`]; },
    meal_mode: ["Pour l'hospitalité, préférez-vous fournir des repas chauds sur place à l'artiste, ou nous verser un budget repas ?", "For hospitality, would you rather provide hot meals on site for the artist, or give us a meal budget?"],
    meals: ["Combien de repas sont prévus ?", "How many meals are planned?"],
    meal_value: () => { const v = String(form.meal_value.value || "").replace(/[^\d.,]/g, "").replace(",", "."); if (!v) return null;
      const m = FloriqaContract.money(+v, form.fee_currency.value);
      return [`Budget repas : ${m}, inclus dans les paiements.`, `Meal budget: ${m}, included in the payments.`]; },
    hospitality: () => { const t = String(form.hospitality.value || "").trim();
      return t ? [`Hospitalité demandée pour l'artiste : ${t}.`, `Hospitality requested for the artist: ${t}.`] : null; },
    dressing_mode: ["Y a-t-il une loge pour l'artiste : privée, partagée avec d'autres artistes, ou aucune ?", "Is there a dressing room for the artist: private, shared with other artists, or none?"],
    dressing_details: () => { const t = String(form.dressing_details.value || "").trim(), m = form.dressing_mode.value;
      if (!t) return null;
      const fr = m === "shared" ? "La loge partagée" : "La loge", en = m === "shared" ? "The shared dressing room" : "The dressing room";
      return [`${fr} de l'artiste doit comprendre : ${t}.`, `${en} for the artist must include: ${t}.`]; },
    travel_mode: ["Pour le transport de l'artiste, préférez-vous nous verser un budget transport, ou réserver vous-même et nous envoyer les billets ?", "For the artist's transport, would you rather give us a travel budget, or book and send us the tickets yourself?"],
    travel_budget: () => { const v = String(form.travel_budget.value || "").replace(/[^\d.,]/g, "").replace(",", "."); if (!v) return null;
      const m = FloriqaContract.money(+v, form.fee_currency.value);
      return [`Budget transport : ${m}, payé à la signature ; l'artiste réserve lui-même son trajet.`, `Travel budget: ${m}, paid at signature; the artist books the journey.`]; },
    means: () => { const L = { plane: ["avion", "plane"], train: ["train", "train"], car: ["voiture", "car"], bus: ["bus", "bus"], boat: ["bateau", "boat"] };
      const m = $$("[name=means]:checked", form).map((x) => L[x.value]).filter(Boolean); if (!m.length) return null;
      return [`Moyens de transport acceptés pour l'artiste : ${m.map((x) => x[0]).join(", ")}.`, `Means of transport accepted for the artist: ${m.map((x) => x[1]).join(", ")}.`]; },
    travelers: () => { const n = +form.travelers.value || 1; return [`Voyage pris en charge pour ${n} personne(s).`, `Travel covered for ${n} person(s).`]; },
    travel_class: () => { const t = String(form.travel_class.value || "").trim() || "économique";
      const en = { "économique": "economy", "economique": "economy", "affaires": "business", "première": "first", "premiere": "first" }[t.toLowerCase()] || t;
      return [`Billets en classe ${t}.`, `Tickets in ${en} class.`]; },
    baggage: () => { const t = String(form.baggage.value || "").trim();
      return t ? [`Bagages : ${t}.`, `Baggage: ${t}.`] : ["Bagages : un bagage en soute par personne pour le matériel.", "Baggage: one checked bag per person for the equipment."]; },
    acc_mode: ["Pour l'hébergement, préférez-vous nous verser un budget hébergement, ou réserver vous-même l'hôtel de l'artiste ?", "For accommodation, would you rather give us an accommodation budget, or book the artist's hotel yourself?"],
    accommodation_details: () => { const t = String(form.accommodation_details.value || "").trim(), am = form.acc_mode.value; if (!t) return null;
      if (am === "budget") { const m = FloriqaContract.money(+t.replace(/[^\d.,]/g, "").replace(",", "."), form.fee_currency.value);
        return [`Budget hébergement : ${m}, payé à la signature ; l'artiste réserve lui-même.`, `Accommodation budget: ${m}, paid at signature; the artist books it.`]; }
      return [`Hébergement à réserver par vos soins : ${t}.`, `Accommodation to be booked by you: ${t}.`]; },
    visa_needed: () => form.visa_needed.checked
      ? ["Un visa est nécessaire pour l'artiste : merci de nous envoyer la lettre d'invitation et tous les documents demandés pour la demande de visa.", "The artist needs a visa: please send us the invitation letter and all documents required for the visa application."]
      : ["L'artiste n'a pas besoin de visa pour cet événement.", "The artist does not need a visa for this event."],
    visa_days: () => { const n = +form.visa_days.value || 45; return [`Les documents pour le visa doivent nous parvenir au moins ${n} jours avant l'événement.`, `The visa documents must reach us at least ${n} days before the event.`]; },
    visa_fee: () => { const v = String(form.visa_fee?.value || "").replace(/[^\d.,]/g, "").replace(",", "."); if (!v) return null;
      const m = FloriqaContract.money(+v, form.fee_currency.value);
      return [`Frais de visa : ${m}, en plus du cachet, payés à la signature avec l'avance de l'artiste.`, `Visa fees: ${m}, on top of the fee, paid at signature together with the artist's deposit.`]; },
    rec_mode: ["Prévoyez-vous d'enregistrer ou de diffuser le set (audio, vidéo, live) ?", "Do you plan to record or broadcast the set (audio, video, live)?"],
    rec_terms: ["Pour quel usage et pendant combien de temps l'enregistrement serait-il utilisé ?", "For what use and for how long would the recording be used?"],
    rec_fee: () => { const v = String(form.rec_fee.value || "").replace(/[^\d.,]/g, "").replace(",", "."); if (!v) return null;
      const m = FloriqaContract.money(+v, form.fee_currency.value), full = +form.deposit_pct.value >= 100;
      return full ? [`Supplément pour l'enregistrement : ${m}, payé à la signature avec le cachet.`, `Extra fee for the recording: ${m}, paid at signature with the fee.`]
        : [`Supplément pour l'enregistrement : ${m}, payé avec le solde du cachet.`, `Extra fee for the recording: ${m}, paid with the balance of the fee.`]; },
    media: () => form.media.value === "no"
      ? ["L'artiste ne peut pas être filmé ni photographié pour la promotion de l'événement.", "The artist may not be filmed or photographed for the event's promotion."]
      : ["Votre équipe peut filmer et photographier l'artiste pendant sa performance, uniquement pour la promotion de l'événement ; merci de nous transmettre ces contenus.", "Your team may film and photograph the artist during the performance, for the event's promotion only; please share these contents with us."],
    dress_mode: () => { const d = String(form.dress_desc.value || "").trim();
      return form.dress_mode.value === "accepted"
        ? [`L'artiste accepte le dress code / thème de l'événement${d ? ` : ${d}` : ""}.`, `The artist accepts the event's dress code / theme${d ? `: ${d}` : ""}.`]
        : ["L'artiste n'est tenu à aucun dress code ni thème : il choisit librement sa tenue.", "The artist is not bound by any dress code or theme and chooses their own outfit."]; },
    dress_desc: () => { const d = String(form.dress_desc.value || "").trim(); if (!d) return null;
      return [`Dress code / thème accepté par l'artiste : ${d}.`, `Dress code / theme accepted by the artist: ${d}.`]; },
    sp_allowed: ["Des marques ou des sponsors sont-ils associés à l'événement ?", "Are any brands or sponsors linked to the event?"],
    sp_details: ["Quelles marques ou quels sponsors exactement ?", "Which brands or sponsors exactly?"],
    // infos légales du promoteur, demandées par message (pas dans le formulaire de booking)
    pl_address: ["Pour établir le contrat, quelle est l'adresse du siège de votre société ?", "To draw up the contract, what is your company's registered address?"],
    pl_tax_id: ["Pouvez-vous nous communiquer le matricule fiscal (numéro d'immatriculation) de votre société ?", "Could you send us your company's tax ID / registration number?"],
    pl_rep_name: ["Pour la création du contrat, il nous faut le vrai nom et prénom de la personne qui signera au nom de votre société.", "To draw up the contract, we need the real first and last name of the person who will sign on behalf of your company."],
    pl_full_name: ["Pour la création du contrat, il nous faut votre vrai nom et prénom.", "To draw up the contract, we need your real first and last name."],
    pl_id_number: ["Pour établir le contrat, pouvez-vous nous communiquer votre numéro de CIN ou de passeport ?", "To draw up the contract, could you send us your ID card or passport number?"],
  };
  const askLang = () => (form.lang?.value === "en" ? 1 : 0);
  // questions (pas les informations) encore ouvertes : champ actif, et la question « parent » n'est pas posée en même temps
  const PARENT = { meals: "meal_mode", rec_terms: "rec_mode", sp_details: "sp_allowed" };
  // une question n'est plus posable quand la réponse est déjà décidée (choix fait ou case remplie) ou que la case est bloquée
  const askable = (k) => {
    if (typeof ASK[k] === "function") return false;
    const el = form.querySelector(`[name="${k}"]`); if (!el || el.disabled || el.closest("[hidden]") || el.closest(".field")?.classList.contains("dl-off")) return false;
    // « No — not provided by the promoter » n'est pas une décision : la question reste posable
    return !String(el.value || "").trim() || (el.value === "no" && ["travel_mode", "acc_mode", "meal_mode"].includes(k));
  };
  const refreshAsk = () => Object.keys(ASK).forEach((k) => {
    if (typeof ASK[k] === "function") return;
    const bt = form.querySelector(`[name="${k}"]`)?._ask; if (!bt) return;
    const on = askable(k); bt.disabled = !on; bt.classList.toggle("dl-ask-off", !on);
    bt.title = on ? "Add this question to your reply to the promoter" : "Already decided: nothing to ask";
  });
  // infos légales du promoteur : demandées à part (bouton « Ask the promoter's legal details »), au moment de signer
  window.dealPromoterQuestions = () => Object.keys(ASK).filter((k) => k.startsWith("pl_") && askable(k)).map((k) => ({ k, q: ASK[k][askLang()], all: ASK[k] }));
  window.dealOpenQuestions = () => {
    const out = [];
    Object.keys(ASK).forEach((k) => {
      if (k.startsWith("pl_") || !askable(k)) return;
      out.push({ k, q: ASK[k][askLang()], all: ASK[k] });
    });
    const keys = new Set(out.map((x) => x.k));
    return out.filter((x) => !(PARENT[x.k] && keys.has(PARENT[x.k])));
  };
  Object.keys(ASK).forEach((k) => {
    if (typeof ASK[k] === "function") return; // ce qu'on décide nous-mêmes : pas de bouton (+)
    const el = form.querySelector(`[name="${k}"]`); if (!el) return;
    const field = el.closest(".field") || el.closest(".dl-means-f"); const span = field?.querySelector(":scope > span"); if (!span) return;
    const bt = document.createElement("button"); bt.type = "button"; bt.className = "dl-ask"; bt.textContent = "+"; bt.title = typeof ASK[k] === "function" ? "Tell the promoter what you chose (adds it to your reply)" : "Add this question to your reply to the promoter";
    bt.onclick = (e) => {
      e.preventDefault(); e.stopPropagation();
      const ta = $("#msgForm textarea[name=body]"); if (!ta) return toast("Open the conversation to write to the promoter first.", "err");
      const qq = typeof ASK[k] === "function" ? ASK[k]() : ASK[k];
      if (!qq) return toast("Fill in this field first, then press (+) to tell the promoter.", "err");
      const q = qq[askLang()];
      if (ta.value.includes(q)) return toast("Already in your reply.");
      replyInsert(typeof ASK[k] === "function" ? q : "- " + q);
      toast(typeof ASK[k] === "function" ? "Added to your reply." : "Question added to your reply.");
    };
    span.appendChild(bt); el._ask = bt;
  });
  // « Renegotiate » : on n'accepte pas le « No » du formulaire de booking (transport, hébergement, hospitalité) ni l'offre de cachet
  const RENEG = { travel_mode: ["le transport", "transport"], acc_mode: ["l'hébergement", "accommodation"], meal_mode: ["l'hospitalité", "hospitality"] };
  const renegLine = (items) => { const L = askLang(), names = items.map((k) => RENEG[k][L]);
    const list = names.length > 1 ? names.slice(0, -1).join(", ") + (L ? " and " : " et ") + names[names.length - 1] : names[0];
    return L ? `The conditions offered for ${list} (not covered) are not favourable for a collaboration with the artist we represent. Could you please review ${names.length > 1 ? "these points" : "this point"}?`
      : `Les conditions proposées pour ${list} (non pris en charge) ne sont pas favorables à une collaboration avec l'artiste que nous représentons. Pourriez-vous revoir ${names.length > 1 ? "ces points" : "ce point"} ?`; };
  const RENEG_RE = /^(Les conditions proposées pour|The conditions offered for) /; window.dealRenegRe = RENEG_RE;
  const num = (x) => +String(x ?? "").replace(/[^\d.,]/g, "").replace(",", ".") || 0;
  const mkBtn = (label, title) => { const x = document.createElement("button"); x.type = "button"; x.className = "dl-reneg"; x.textContent = label; x.title = title; return x; };
  Object.keys(RENEG).forEach((k) => {
    const el = form[k], span = el?.closest(".field")?.querySelector(":scope > span"); if (!span) return;
    const rb = mkBtn("↻", "Renegotiate: we don't accept this condition, adds a renegotiation sentence to your reply");
    rb.onclick = (e) => { e.preventDefault(); e.stopPropagation();
      // une seule phrase de renégociation : on reprend les sujets déjà renégociés (s'ils sont encore sur « No ») + celui-ci
      const prev = (window.replyBlocks?.() || []).filter((x) => RENEG_RE.test(x)).join(" ").toLowerCase();
      const items = Object.keys(RENEG).filter((j) => j === k || (form[j]?.value === "no" && RENEG[j].some((n) => prev.includes(`${n.toLowerCase()}`))));
      const t = renegLine(items);
      if ($("#msgForm textarea[name=body]")?.value.includes(t)) return toast("Already in your reply.");
      if (replyInsert(t, { replace: RENEG_RE })) toast("Renegotiation added to your reply."); else toast("Open the conversation first.", "err"); };
    span.appendChild(rb); el._reneg = rb;
  });
  const refreshReneg = () => Object.keys(RENEG).forEach((k) => { const rb = form[k]?._reneg; if (rb) rb.hidden = form[k].value !== "no"; });
  window.dealRenegAll = () => { const items = Object.keys(RENEG).filter((k) => form[k]?.value === "no"); return items.length ? renegLine(items) : null; };
  { // cachet : il faut d'abord saisir le nouveau montant
    const span = form.fee_amount?.closest(".field")?.querySelector(":scope > span");
    if (span) { const fb = mkBtn("↻", "Renegotiate the fee: enter the new net fee first, then press here to add it to your reply"); span.appendChild(fb);
      fb.onclick = (e) => { e.preventDefault(); e.stopPropagation();
        const cur = form.fee_currency.value, now = num(form.fee_amount.value), was = num(base?.fee_amount);
        if (!now) return toast("Enter the new net fee first.", "err");
        if (was && now === was) return toast("The net fee is still the same as the promoter's offer: change the amount first.", "err");
        const M = (x) => FloriqaContract.money(x, cur);
        const t = askLang() ? `Regarding the fee: ${was ? `the offer of ${M(was)}` : "the offer"} does not allow us to confirm the date for the artist we represent. We propose a net fee of ${M(now)}.`
          : `Concernant le cachet : ${was ? `l'offre de ${M(was)}` : "l'offre"} ne nous permet pas de confirmer la date pour l'artiste que nous représentons. Nous vous proposons un cachet net de ${M(now)}.`;
        if (replyInsert(t, { replace: /^(Concernant le cachet|Regarding the fee)/ })) toast("Fee renegotiation added to your reply."); else toast("Open the conversation first.", "err"); }; }
  }
  { // plusieurs sets : on peut en refuser un (×) ; un B2B : on peut le refuser (le set reste en solo)
    const rows = $$(".ct-perf", form), multi = rows.length > 1;
    const val = (r, k) => r.querySelector(`[data-p="${k}"]`)?.value.trim() || "";
    const reEsc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const when = (r) => [val(r, "date"), val(r, "time"), val(r, "duration")].filter(Boolean);
    const perfKey = (r) => { const t = val(r, "time"), x = t ? ` (${t})` : ""; return askLang() ? `Regarding the performance proposed on ${val(r, "date")}${x}` : `Concernant la performance proposée le ${val(r, "date")}${x}`; };
    // « l'autre performance » / « les autres performances » selon ce qui reste après les refus
    const perfLine = (r) => { const x = "", many = rows.filter((y) => !y.classList.contains("dl-perf-off")).length > 1;
      return askLang() ? `${perfKey(r)}${x}:\nThe artist prefers to focus on the other ${many ? "performances" : "performance"} to give their very best. We would be happy to confirm the rest of the proposal.`
        : `${perfKey(r)}${x} :\nL'artiste préfère se concentrer sur ${many ? "les autres performances" : "l'autre performance"} pour y donner le meilleur. Nous serions ravis de confirmer le reste de la proposition.`; };
    // après chaque refus / réactivation, les phrases des sets refusés sont remises à jour (singulier / pluriel)
    const refreshPerfLines = () => rows.filter((y) => y.classList.contains("dl-perf-off")).forEach((y) => { if (window.replyBlocks?.().some((x) => x.startsWith(perfKey(y)))) replyInsert(perfLine(y), { replace: new RegExp("^" + reEsc(perfKey(y))) }); });
    const b2bKey = (r) => askLang() ? `Regarding the B2B with ${val(r, "b2b")}` : `Concernant le B2B avec ${val(r, "b2b")}`;
    const b2bLine = (r) => { const x = [val(r, "date"), val(r, "time")].filter(Boolean).join(", ");
      return askLang() ? `${b2bKey(r)}${x ? ` planned on ${x}` : ""}: the artist prefers to play solo, as it is the format in which their universe comes across best. Could you consider this set as a solo set?`
        : `${b2bKey(r)}${x ? ` prévu le ${x}` : ""} : l'artiste préfère jouer en solo, c'est le format dans lequel son univers s'exprime le mieux. Pourriez-vous envisager ce set en solo ?`; };
    const sync = (r) => {
      const pb = r._pBtn, bb = r._bBtn, off = r.classList.contains("dl-perf-off"), boff = r.classList.contains("dl-b2b-off");
      if (pb) { pb.textContent = off ? "↺ Reactivate" : "×"; pb.title = off ? "Reactivate this performance (for example if the promoter does not accept): it goes back into the contract and its sentence is removed from your reply" : "Decline this performance: removed from the contract, a polite sentence is added to your reply"; }
      if (bb) { bb.textContent = boff ? "↺ Keep B2B" : "× Decline B2B"; bb.hidden = off; }
    };
    rows.forEach((r) => {
      if (multi) { const pb = document.createElement("button"); pb.type = "button"; pb.className = "dl-perf-x"; r.appendChild(pb); r._pBtn = pb;
        pb.onclick = (e) => { e.preventDefault(); e.stopPropagation();
          const re = new RegExp("^" + reEsc(perfKey(r)));
          if (r.classList.toggle("dl-perf-off")) {
            if (rows.every((x) => x.classList.contains("dl-perf-off"))) { r.classList.remove("dl-perf-off"); return toast("At least one performance must stay. To refuse everything, use Decline on the request.", "err"); }
            replyInsert(perfLine(r), { replace: re }) ? toast("Performance declined: sentence added to your reply.") : toast("Performance removed from the contract.");
          } else { replyRemove(re); toast("Performance kept: its sentence was removed from your reply."); }
          refreshPerfLines(); sync(r); form.dispatchEvent(new Event("change", { bubbles: true })); }; }
      if (val(r, "b2b")) { const span = r.querySelector('[data-p="b2b"]').closest(".field").querySelector(":scope > span");
        const bb = document.createElement("button"); bb.type = "button"; bb.className = "dl-b2b-x"; span.appendChild(bb); r._bBtn = bb;
        bb.onclick = (e) => { e.preventDefault(); e.stopPropagation();
          const re = new RegExp("^" + reEsc(b2bKey(r)));
          if (r.classList.toggle("dl-b2b-off")) replyInsert(b2bLine(r), { replace: re }) ? toast("B2B declined: sentence added to your reply.") : toast("B2B removed from the contract.");
          else { replyRemove(re); toast("B2B kept."); }
          sync(r); form.dispatchEvent(new Event("change", { bubbles: true })); }; }
      sync(r);
      // horaire modifiable (contre-proposition) ; la durée, verrouillée, se calcule à partir de l'horaire ; ↻ = phrase dans la réponse
      {
        const inp = r.querySelector('[data-p="time"]'), du = r.querySelector('[data-p="duration"]'), span = inp?.closest(".field")?.querySelector(":scope > span");
        if (inp && span) {
          const i0 = +r.dataset.i, orig = asked[i0]?.time ?? inp.value, origDur = asked[i0]?.duration ?? du?.value ?? "";
          inp.dataset.orig = orig; if (du) du.dataset.orig = origDur;
          const mins = (t) => { const m = String(t).trim().match(/^(\d{1,2})(?::(\d{2}))?\s*([AaPp][Mm])?$/); if (!m) return null; let h = +m[1] % (m[3] ? 12 : 24); if (m[3] && /p/i.test(m[3])) h += 12; return h * 60 + (+m[2] || 0); };
          const durOf = (t) => { const [a1, b1] = String(t).split(/\s*[–—-]\s*/); const x = mins(a1 || ""), y = mins(b1 || ""); if (x == null || y == null) return null; let d = y - x; if (d <= 0) d += 1440; return `${Math.floor(d / 60)} h${d % 60 ? " " + String(d % 60).padStart(2, "0") : ""}`; };
          const mark = () => { const ch = inp.value.trim() !== orig; inp.classList.toggle("dl-counter", ch); if (du) { const d = ch ? durOf(inp.value) : null; du.value = ch ? (d || origDur) : origDur; } };
          inp.addEventListener("input", mark); mark();
          const rb = mkBtn("↻", "Renegotiate the set time: type the time you propose, then press here to add it to your reply (the duration follows)");
          span.appendChild(rb);
          rb.onclick = (e) => { e.preventDefault(); e.stopPropagation();
            const now = inp.value.trim();
            if (!now || now === orig) { inp.focus(); inp.select(); return toast("Type the set time you propose first, then press ↻.", "err"); }
            const dt = val(r, "date"), nd = du?.value && du.value !== origDur ? ` (${du.value})` : "";
            const key = askLang() ? `Regarding the set time of the performance on ${dt} (${orig})` : `Concernant l'horaire de la performance du ${dt} (${orig})`;
            const t = askLang() ? `${key}:\nThis time slot is not ideal for the artist. We would rather suggest ${now}${nd}. Would that work for you?`
              : `${key} :\nCe créneau n'est pas idéal pour l'artiste. Nous vous proposons plutôt ${now}${nd}. Est-ce possible de votre côté ?`;
            if (replyInsert(t, { replace: new RegExp("^" + reEsc(key)) })) toast("Counter-proposal added to your reply."); else toast("Open the conversation first.", "err");
            form.dispatchEvent(new Event("change", { bubbles: true })); };
        }
      }
    });
  }
  if (form.pl_kind) { const pk = () => $$("[data-pl]", form).forEach((x) => { x.hidden = x.dataset.pl !== form.pl_kind.value; }); form.pl_kind.addEventListener("change", () => { pk(); setTimeout(refreshAsk); }); }
  refreshReneg(); form.addEventListener("change", () => setTimeout(refreshReneg));
  refreshAsk(); form.addEventListener("input", () => setTimeout(refreshAsk)); form.addEventListener("change", () => setTimeout(refreshAsk));
  const paint = () => {
    $$("input:not([type=checkbox]):not(.dl-fixed),select,textarea", form).forEach((x) => x.classList.toggle("filled", String(x.value).trim() !== ""));
    $$(".dl-chk", form).forEach((l) => l.classList.toggle("filled", $("input", l).checked));
  };
  const read = () => {
    const fd = new FormData(form), g = (k) => String(fd.get(k) ?? "").trim() || (DEF[k] ?? ""), n = (k) => g(k) === "" ? null : Number(g(k));
    const o = { ...d };
    ["event", "capacity", "venue", "venue_address", "event_dates", "lineup", "city", "country", "fee_currency", "offer_extra", "meal_value", "hospitality", "billing_line", "extra", "lang"].forEach((k) => o[k] = g(k));
    ["arrival_minutes", "deposit_pct", "balance_days", "guests", "passes", "drink_tickets", "meals", "cancel_days", "visa_days"].forEach((k) => o[k] = n(k));
    o.meal_mode = g("meal_mode") === "no" ? "artist" : ["provided", "budget", "artist"].includes(g("meal_mode")) ? g("meal_mode") : "";
    o.decided = Object.keys(DEF).filter((k) => String(fd.get(k) ?? "").trim());
    o.declined = ["travel_mode", "acc_mode", "meal_mode"].filter((k) => fd.get(k) === "no");
    // 10 jours minimum pour le solde et pour le délai d'annulation à 100 %
    o.balance_days = Math.max(10, +o.balance_days || 0); o.cancel_days = Math.max(10, +o.cancel_days || 0);
    o.fee_amount = g("fee_amount").replace(/\s/g, "").replace(",", ".");
    o.meal_value = o.meal_value.replace(/[^\d.,]/g, "").replace(",", ".");
    ["international", "visa_needed"].forEach((k) => o[k] = !!fd.get(k));
    { const on = fd.getAll("cl"); o.clauses = (bill.clauses || []).filter((k) => clauseLive(k) && on.includes(k.id)).map(clauseForContract); }
    // devise automatique : TND seulement si l'événement est en Tunisie et l'artiste réside en Tunisie, sinon €
    o.fee_currency = Floriqa.dealCurrency(codeOf(o.country) || b.country_code, home);
    o.show_eur = false; o.eur_rate = "";
    o.commission_pct = g("commission_pct") === "10" ? 10 : 15;
    o.agency_currency = o.fee_currency;
    o.dressing = g("dressing_mode") === "none" ? { mode: "none" } : { mode: g("dressing_mode"), details: g("dressing_details") };
    // départ : d'où vient l'artiste (n'a aucun effet sur la devise ni sur « à l'étranger ») ; arrivée = pays de l'événement
    o.depart_code = g("depart_code") || home;
    o.visa_note = `${countryName(o.depart_code, "fr")} → ${o.country}`;
    o.visa_fee = g("visa_fee").replace(/[^\d.,]/g, "").replace(",", ".");
    o.meal_buyout = o.meal_value ? FloriqaContract.money(+o.meal_value, o.fee_currency) : "";
    // 2e tranche : X jours avant l'événement (0 = le jour même, avant la performance)
    const bd = +o.balance_days || 0;
    o.balance_method = bd ? `au plus tard ${bd} jour${bd > 1 ? "s" : ""} avant la date de la performance` : "le jour de la performance, avant le début de celle-ci";
    o.balance_method_en = bd ? `no later than ${bd} day${bd > 1 ? "s" : ""} before the performance date` : "on the day of the performance, before it starts";
    const am = g("acc_mode") === "no" ? "artist" : g("acc_mode");
    o.accommodation = am === "artist" ? { by: "artist" } : { by: "promoter", mode: am, details: am === "budget" ? g("accommodation_details").replace(/[^\d.,]/g, "").replace(",", ".") : g("accommodation_details") };
    const tm = g("travel_mode") === "no" ? "artist" : g("travel_mode");
    const means = fd.getAll("means");
    // budget : seul le montant compte, l'artiste s'organise ; billets : moyens, voyageurs, classe, bagage
    o.travel = tm === "artist" ? { by: "artist" } : tm === "budget" ? { by: "promoter", mode: "budget", budget: g("travel_budget").replace(/[^\d.,]/g, "").replace(",", ".") }
      : { by: "promoter", mode: "tickets", means, travelers: Number(g("travelers") || 1), class: g("travel_class"), baggage: means.includes("plane") ? g("baggage") : "" };
    o.transport = { by: o.travel.by };
    // performances refusées (×) : retirées du contrat ; B2B refusé : le set reste, en solo
    const rows = $$(".ct-perf", form);
    o.promoter_legal = g("pl_kind") === "person"
      ? { kind: "person", full_name: g("pl_full_name"), id_type: g("pl_id_type"), id_number: g("pl_id_number") }
      : { kind: "company", company: g("pl_company"), address: g("pl_address"), tax_id: g("pl_tax_id"), rep_name: g("pl_rep_name") };
    o.perf_type = TYPES.length < 2 ? TYPES[0] : "";
    o.perf_edit = Object.fromEntries(rows.map((r) => { const e = {}; ["time", "duration"].forEach((k) => { const i = r.querySelector(`[data-p="${k}"]`); if (i?.dataset.orig != null && i.value.trim() !== i.dataset.orig) e[k] = i.value.trim(); }); return [r.dataset.i, e]; }).filter(([, e]) => Object.keys(e).length));
    o.perf_choice = rows.map((r) => r.querySelector('[data-p="type"]')?.value || "");
    o.perf_off = rows.filter((r) => r.classList.contains("dl-perf-off")).map((r) => +r.dataset.i);
    o.b2b_off = rows.filter((r) => r.classList.contains("dl-b2b-off")).map((r) => +r.dataset.i);
    o.performances = rows.filter((r) => !r.classList.contains("dl-perf-off"))
      .map((r) => { const x = Object.fromEntries($$("[data-p]", r).map((i) => [i.dataset.p, i.value.trim()])); if (r.classList.contains("dl-b2b-off")) x.b2b = ""; if (TYPES.length < 2) x.type = TYPES[0]; return x; })
      .filter((p) => p.date || p.time);
    const negotiated = {
      recording: { mode: g("rec_mode"), terms: g("rec_terms"), fee: g("rec_fee") },
      promoter_media: g("media") !== "no",
      dress: { mode: g("dress_mode"), desc: g("dress_desc") },
      sponsor: { allowed: g("sp_allowed") === "yes", details: g("sp_details") },
      billing_position: g("billing_position"), soundcheck: g("soundcheck"),
      exclusivity: { km: g("ex_km"), days: g("ex_days") },
    };
    delete o.deal;
    return { deal: { ...negotiated, contract: o }, hold: g("hold_until") || null };
  };
  const sync = () => {
    const intl = !!form.international.value;
    $("#dlIntl", box).style.display = intl ? "" : "none";
    const c = read().deal.contract, f = FloriqaContract.feeParts(c);
    form.fee_currency.value = c.fee_currency;
    $$(".dl-cur", form).forEach((x) => x.textContent = c.fee_currency);
    form.balance_pct.value = Math.max(0, 100 - (+form.deposit_pct.value || 0));
    { const f100 = +form.deposit_pct.value >= 100; form.balance_days.disabled = f100; form.balance_days.closest(".field").classList.toggle("dl-off", f100);
      $("#dlCancel", box).style.display = f100 ? "" : "none"; $("#dlCancelHint", box).style.display = f100 ? "none" : ""; }
    // une option à « non » bloque la case qui la précise
    const lock = (el, off) => { el.disabled = off; el.closest(".field").classList.toggle("dl-off", off); };
    lock(form.dress_desc, form.dress_mode.value === "none");
    lock(form.rec_terms, ["", "none"].includes(form.rec_mode.value)); lock(form.rec_fee, ["", "none"].includes(form.rec_mode.value));
    lock(form.sp_details, form.sp_allowed.value !== "yes");
    lock(form.dressing_details, ["", "none"].includes(form.dressing_mode.value));
    lock(form.meals, form.meal_mode.value !== "provided"); lock(form.meal_value, form.meal_mode.value !== "budget");
    const tm = form.travel_mode.value;
    lock(form.travel_budget, tm !== "budget"); lock(form.travelers, tm !== "tickets");
    const ms = $$("[name=means]:checked", form).map((x) => x.value);
    lock(form.travel_class, tm !== "tickets" || !ms.some((m) => m === "plane" || m === "train")); lock(form.baggage, tm !== "tickets" || !ms.includes("plane"));
    $$("[name=means]", form).forEach((x) => { x.disabled = tm !== "tickets"; x.closest(".dl-chk").classList.toggle("dl-off", tm !== "tickets"); });
    const am = form.acc_mode.value;
    lock(form.accommodation_details, am === "artist" || am === "no" || !am);
    $("#dlAccLbl", box).innerHTML = am === "budget" ? `Accommodation budget (<b class="dl-cur">${esc(c.fee_currency)}</b>)` : am === "booking" ? "Request (hotel, rooms, nights…)" : "Accommodation details";
    { const ab = form.querySelector('[name="accommodation_details"]')?._ask; if (ab) $("#dlAccLbl", box).appendChild(ab); }
    form.accommodation_details.placeholder = am === "booking" ? "e.g. 4* hotel near the venue, 2 single rooms, 2 nights" : am === "budget" ? "e.g. 150" : "";
    form.accommodation_details.inputMode = am === "budget" ? "decimal" : "text";
    const is15 = c.commission_pct === 15, ag = Math.round((f.amount || 0) * 15) / 100;
    $("#dlAgency", box).style.display = is15 ? "" : "none";
    form.agency_share.value = is15 && f.amount ? `15 % × ${FloriqaContract.money(f.amount, c.fee_currency)} = ${FloriqaContract.money(ag, c.fee_currency)}` : "";
    const vf = c.international && c.visa_needed ? +c.visa_fee || 0 : 0;
    form.sign_total.value = is15 && f.amount ? `${FloriqaContract.money(f.dep + ag + vf, c.fee_currency)} (deposit + agency share${vf ? " + visa fees" : ""})` : "";
    ["visa_days", "visa_fee"].forEach((k) => { const el = form[k]; el.disabled = !c.visa_needed; el.closest(".field").classList.toggle("dl-off", !c.visa_needed); });
    $("#dlVisaHint", box).style.display = c.visa_needed ? "" : "none";
    {
      const M = (n) => FloriqaContract.money(n, f.cur), t = FloriqaContract.totals({ ...c, deal: read().deal }, "en"), bd = +c.balance_days || 0;
      const rows = (list) => list.map(([k, n]) => `<tr><td>${esc(k)}</td><td>${M(n)}</td></tr>`).join("");
      $("#dlMoney", box).innerHTML = f.amount ? `<div class="dl-sum">
        <div><b>Paid to the artist</b><table>${rows(t.artist)}<tr class="dl-tot"><td>Artist total</td><td>${M(t.artistTotal)}</td></tr></table></div>
        ${t.is15 ? `<div><b>Paid to the agency (separate invoice)</b><table>${rows(t.agency)}<tr class="dl-tot"><td>Agency total</td><td>${M(t.ag)}</td></tr></table></div>` : ""}
        <div class="dl-sched"><b>Schedule</b><br>1. With the signed contract (proof attached): ${M(t.atSignArtist)} to the artist${t.is15 ? ` + ${M(t.ag)} to MineBeat = <b>${M(t.atSign)}</b>` : ""}<br>
        ${t.full ? "No second payment (100 % at signature)." : `2. ${bd ? `${bd} day${bd > 1 ? "s" : ""} before the event` : "On the day, before the performance"}: ${M(t.later)} to the artist`}</div></div>` : "";
    }
    paint();
  };
  form.addEventListener("input", sync); form.addEventListener("change", sync); sync();
  if ($("#ppCancelBtn", box)) $("#ppCancelBtn", box).onclick = () => openPostpone(b, ct, a, reload, "cancel");
  $("#dlPreview", box).onclick = () => {
    const { deal: dl } = read(), { contract, ...neg } = dl;
    previewContract({ number: "(draft)", lang: contract.lang, data: { ...contract, deal: neg }, billing: bill, promoter: promoterOf(b, contract.promoter_legal), booking: { organization: b.organization, promoter: b.promoter, phone: b.phone, email: b.email }, artist: a?.name || b.artist_name });
  };
  // ---------- « Send the contract » : actif seulement quand tout est rempli ----------
  const NAMES = { travel_mode: "transport", acc_mode: "accommodation", meal_mode: "meals", dressing_mode: "dressing room", rec_mode: "recording", sp_allowed: "sponsors",
    meals: "number of meals", rec_terms: "recording use", sp_details: "sponsor names", pl_address: "promoter's address", pl_tax_id: "promoter's tax ID",
    pl_rep_name: "signatory's real name", pl_full_name: "promoter's real name", pl_id_number: "promoter's ID number" };
  let imgs = null; agencyImages().then((x) => { imgs = x; checkSend(); });
  // ce qui bloque l'envoi : [libellé, champ à encadrer]
  const missing = () => {
    const out = [], add = (l, el) => { if (!out.some((x) => x[0] === l)) out.push([l, el || null]); };
    if (!num(form.fee_amount?.value)) add("net fee", form.fee_amount);
    ["travel_mode", "acc_mode", "meal_mode", "dressing_mode", "rec_mode", "sp_allowed"].forEach((k) => {
      const x = form[k]; if (!x || x.disabled) return;
      if (!x.value) add(`${NAMES[k]} (not chosen)`, x); else if (x.value === "no" && ["travel_mode", "acc_mode", "meal_mode"].includes(k)) add(`${NAMES[k]} (still "No")`, x);
    });
    [["guests", "guest list"], ["passes", "team passes"], ["drink_tickets", "drink tickets"]].forEach(([k, l]) => { if (form[k] && String(form[k].value).trim() === "") add(l, form[k]); });
    [...(window.dealOpenQuestions?.() || []), ...(window.dealPromoterQuestions?.() || [])].forEach((x) => { if (!["travel_mode", "acc_mode", "meal_mode", "dressing_mode", "rec_mode", "sp_allowed"].includes(x.k)) add(NAMES[x.k] || x.k, form.querySelector(`[name="${x.k}"]`)); });
    { const cur = form.fee_currency?.value || "TND", co = bill?.payee_kind === "company";
      (bill ? billPeople(bill) : [{}]).forEach((x, i, P) => { if (!x.legal_name) add(P.length > 1 ? `real name of Artist ${i + 1} in Artists → Billing` : "artist's real name in Artists → Billing"); });
      // paiement en dinars : RIB ; paiement international : IBAN + BIC (pas besoin si la société de l'artiste est payée par l'Agence)
      const AC = bill ? billAccounts(bill) : [{}], of = (x, i) => AC.length > 1 ? `${personName(x, i)}'s` : "artist's";
      if (!co && cur === "TND") AC.forEach((x, i) => { if (!x.rib) add(`${of(x, i)} RIB (payment in TND) in Artists → Billing`); });
      if (!co && cur !== "TND") AC.forEach((x, i) => { if (!(x.iban && x.bic)) add(`${of(x, i)} IBAN and BIC / SWIFT (international payment) in Artists → Billing`); }); }
    if (imgs && (!imgs.signature || !imgs.stamp)) add("agency signature and stamp in Settings");
    if (b.artist_approval && b.artist_approval.state !== "accepted") add(`${b.artist_name}'s approval of the new proposal (in their panel)`);
    if (form.venue_address && !form.venue_address.value.trim()) add("exact venue address", form.venue_address);
    // aucun « ……………… » ne doit rester dans le contrat : on le génère tel qu'il partirait et on cherche les trous
    try { const { deal: dl } = read(), { contract: k, ...neg } = dl, lang = k.lang;
      const pv = { number: ct?.number || "", lang, data: { ...k, deal: neg }, billing: bill || {}, commission_pct: k.commission_pct === 10 ? 10 : 15, promoter: promoterOf(b, k.promoter_legal), booking: b };
      const box2 = document.createElement("div"); box2.innerHTML = FloriqaContract.html(pv);
      box2.querySelectorAll("tr, p, li").forEach((x) => { if (!x.textContent.includes("……")) return; if (x.closest("tr") && x.tagName !== "TR") return;
        const lbl = x.tagName === "TR" ? x.querySelector("td")?.textContent.trim() : x.textContent.replace(/\s+/g, " ").trim().split("……")[0].slice(-60).trim();
        add(`blank in the contract: “${lbl || "…"}”`); }); } catch (e) { console.warn("contract check", e); }
    return out;
  };
  const checkSend = () => {
    const btn = $("#dlSend", box); if (!btn) return;
    const m = missing(); btn.disabled = !!m.length || !imgs;
    btn.title = m.length ? "Fill in everything first" : "E-mail the contract, signed by the agency, to the promoter";
    $("#dlMissing", box).textContent = m.length ? `To send the contract, still missing: ${m.map((x) => x[0]).join(", ")}.` : "";
    // champs qui bloquent l'envoi : double encadrement
    $$(".dl-block", form).forEach((x) => x.classList.remove("dl-block"));
    m.forEach(([, el]) => el && el.classList.add("dl-block"));
  };
  form.addEventListener("input", () => setTimeout(checkSend)); form.addEventListener("change", () => setTimeout(checkSend)); setTimeout(checkSend);
  $("#dlSend", box).onclick = async () => {
    if (missing().length) return checkSend();
    const { deal: dl, hold } = read(), { contract, ...neg } = dl, lang = contract.lang;
    const en = lang === "en", version = (ct?.data?.version || 0) + 1, now = new Date().toISOString();
    const tot = FloriqaContract.totals({ ...contract, deal: neg, commission_pct: contract.commission_pct }, lang), cur = tot.cur, M = (n) => FloriqaContract.money(n, cur);
    const pay = tot.full
      ? (en ? `the full fee (${M(tot.atSign)}${tot.is15 ? ", agency share included" : ""})` : `la totalité du cachet (${M(tot.atSign)}${tot.is15 ? ", part de l'Agence comprise" : ""})`)
      : (en ? `the deposit (${M(tot.atSign)}${tot.is15 ? ", agency share included" : ""})` : `l'avance (${M(tot.atSign)}${tot.is15 ? ", part de l'Agence comprise" : ""})`);
    const who = (b.promoter || "").trim(), sign = replySign();
    const pb = +contract.paid_before?.amount || 0, left = Math.max(0, Math.round((tot.atSign - pb) * 1000) / 1000);
    const text = pb ? (en
      ? `Hello ${who},\n\nPlease find attached the new contract for ${b.artist_name} (${b.event}, ${b.dates}). It replaces contract no. ${contract.paid_before.contract}; the sums already paid (${M(pb)}) are carried over.\n\nThe contract becomes active once we receive it signed. Please print the whole contract, initial every page, sign the last page and send us back the complete scanned copy, in reply to this e-mail${left ? `, together with the proof of payment of the remaining ${M(left)}` : ""}.\n\n${sign}`
      : `Bonjour ${who},\n\nVeuillez trouver ci-joint le nouveau contrat pour ${b.artist_name} (${b.event}, ${b.dates}). Il remplace le contrat n° ${contract.paid_before.contract} ; les sommes déjà versées (${M(pb)}) sont conservées.\n\nLe contrat devient actif dès que nous le recevons signé. Merci d'imprimer le contrat en entier, de parapher chaque page, de signer la dernière page et de nous renvoyer l'exemplaire complet scanné, en réponse à cet e-mail${left ? `, accompagné de la preuve de paiement des ${M(left)} restants` : ""}.\n\n${sign}`)
      : en
      ? `Hello ${who},\n\nPlease find attached the contract for ${b.artist_name} (${b.event}, ${b.dates}).\n\nTo confirm the booking: Please print the whole contract, initial every page, sign the last page and send us back the complete scanned copy, in reply to this e-mail, together with the proof of payment of ${pay}. Until then, the date is not reserved. We will then add our signature and stamp to your copy and send it back to you: we will each have the same contract, signed by both parties.\n\n${sign}`
      : `Bonjour ${who},\n\nVeuillez trouver ci-joint le contrat pour ${b.artist_name} (${b.event}, ${b.dates}).\n\nPour confirmer la date : Merci d'imprimer le contrat en entier, de parapher chaque page, de signer la dernière page et de nous renvoyer l'exemplaire complet scanné, en réponse à cet e-mail, accompagné de la preuve de paiement de ${pay}. D'ici là, la date n'est pas réservée. Nous ajouterons ensuite notre signature et notre cachet sur votre exemplaire et vous le renverrons : nous aurons chacun le même contrat, signé par les deux parties.\n\n${sign}`;
    const ok = await Floriqa.confirmBox({ title: "📄 Send the contract", text: `The contract${version > 1 ? ` (version ${version})` : ""} (without our signature and stamp — they come with the final contract once paid) will be e-mailed as a PDF to <b>${esc(b.promoter || "")}</b> (${esc(b.email)}). The deal terms are then locked.`, ok: "Send the contract" }, text);
    if (!ok) return;
    const btn = $("#dlSend", box); btn.disabled = true; btn.textContent = "Sending…";
    const fail = (m) => { toast(m, "err"); btn.textContent = "Send the contract"; checkSend(); };
    // 1. deal terms enregistrés
    { const { error } = await sb.from("floriqa_bookings").update({ deal: dl, hold_until: hold }).eq("id", b.id); if (error) return fail("Error: " + error.message); }
    // 2. contrat (créé ou mis à jour) signé par l'agence
    delete contract.lang;
    const row = { data: { ...contract, deal: neg, version, sent_at: now }, billing: bill || {}, lang, commission_pct: contract.commission_pct === 10 ? 10 : 15,
      promoter: promoterOf(b, contract.promoter_legal), status: "sent", agency_sign: { name: me.display_name || user.email, at: now }, promoter_sign: null, updated_at: now };
    let c = ct;
    if (c) { const r = await sb.from("floriqa_contracts").update(row).eq("id", c.id).select().single(); if (r.error) return fail("Error: " + r.error.message); c = r.data; }
    else {
      const { data: number } = await sb.rpc("floriqa_contract_number");
      const r = await sb.from("floriqa_contracts").insert({ ...row, booking_id: b.id, artist_id: b.artist_id, number, created_by: user.id }).select().single();
      if (r.error) return fail("Error: " + r.error.message); c = r.data;
    }
    // 3. PDF signé (signature + tampon) joint au message
    // tampon signé propre à ce contrat : créé une seule fois, enregistré, puis réutilisé tel quel (il ne change plus jamais)
    const seal = sealFor(imgs, `${c.number}-v${version}`);
    if (seal?.seal) try { const bl = await (await fetch(seal.seal)).blob(), sp = `${c.id}/seal-v${version}.png`;
      const up = await sb.storage.from("floriqa-contracts").upload(sp, bl, { contentType: "image/png", upsert: true });
      if (!up.error) { const d2 = { ...c.data, seal_path: sp }; await sb.from("floriqa_contracts").update({ data: d2 }).eq("id", c.id); c = { ...c, data: d2 }; } } catch (e) { /* le PDF garde le tampon généré */ }
    let file;
    try { const cc = { ...c, booking: { organization: b.organization, promoter: b.promoter, phone: b.phone, email: b.email }, artist: a?.name || b.artist_name };
      const code = await FloriqaContract.codeOf(cc), d3 = { ...c.data, code, sent_path: null };
      await sb.from("floriqa_contracts").update({ data: d3 }).eq("id", c.id); c = { ...c, data: d3, code }; } catch (e) { /* sans code : le PDF reste valable */ }
    try { file = await FloriqaContract.pdf({ ...c, booking: { organization: b.organization, promoter: b.promoter, phone: b.phone, email: b.email }, artist: a?.name || b.artist_name, agency_sign: null, agency_images: {} }, { blob: true }); } // 1re version : sans notre signature ni cachet (ils viennent avec le contrat actif)
    catch (err) { return fail("PDF failed: " + (err?.message || err)); }
    const name = file.name.replace(/\.pdf$/, version > 1 ? `-v${version}.pdf` : ".pdf"), path = `${c.id}/sent-v${version}-${Date.now()}.pdf`;
    { const { error } = await sb.storage.from("floriqa-contracts").upload(path, file.blob, { contentType: "application/pdf", upsert: true }); if (error) return fail("Upload failed: " + error.message); }
    { const d4 = { ...c.data, sent_path: path }; await sb.from("floriqa_contracts").update({ data: d4 }).eq("id", c.id); c = { ...c, data: d4 }; }
    const { data: m, error: e2 } = await sb.from("floriqa_messages").insert({ booking_id: b.id, author_kind: "manager", visibility: "external", author: user.id, author_name: me.display_name, body: text,
      attachments: [{ name, path, size: file.blob.size, type: "application/pdf" }] }).select().single();
    if (e2) return fail("Error: " + e2.message);
    // le contrat envoyé est rangé automatiquement dans le dossier du booking
    await sb.from("floriqa_booking_docs").insert({ booking_id: b.id, title: `Contract n° ${c.number}${version > 1 ? ` v${version}` : ""} — sent to the promoter (to sign)`, category: "contract", path, name, size: file.blob.size, type: "application/pdf", message_id: m.id });
    const r = await mail({ type: "message", id: m.id });
    if (b.status === "new") await sb.from("floriqa_bookings").update({ status: "negotiating" }).eq("id", b.id);
    toast(r?.ok ? "Contract sent to the promoter." : "Contract saved, but the e-mail failed: " + (r?.error || ""), r?.ok ? "ok" : "err");
    reload();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const { deal: dl, hold } = read();
    const { error } = await sb.from("floriqa_bookings").update({ deal: dl, hold_until: hold }).eq("id", b.id);
    if (error) return toast("Error: " + error.message, "err");
    // un contrat pas encore rempli par le promoteur suit les deal terms
    if (ct && ["draft", "sent"].includes(ct.status)) {
      const { contract, ...neg } = dl, lang = contract.lang;
      await sb.from("floriqa_contracts").update({ data: { ...contract, deal: neg }, lang, billing: bill, commission_pct: contract.commission_pct === 10 ? 10 : 15, updated_at: new Date().toISOString() }).eq("id", ct.id);
    }
    toast("Deal terms saved."); reload();
  };
}

// ---------- contrat envoyé : actions (presskit, renégocier, activer) ----------
function mountSentContract(box, b, c, a, reload) {
  // contrat envoyé : plus de questions ni de renégociation ligne par ligne depuis la réponse
  window.dealOpenQuestions = window.dealPromoterQuestions = window.dealRenegAll = null;
  const v = c.data?.version || 1, en = c.lang === "en";
  const st = c.status === "signed" ? "Active — signed and payment received" : "Sent — waiting for the signed contract and the payment";
  { const slot = $("#slotP"); // contrat envoyé : sous la réponse au promoteur
    if (slot && box.parentNode !== slot) { const hr = box.nextElementSibling; if (hr?.tagName === "HR") hr.remove(); slot.appendChild(box); } }
  const signed = c.status === "signed", sentOn = (k) => b.docs_sent?.[k] ? `<small class="sc-ok">✓ Sent ${fmtDate(b.docs_sent[k])}</small>` : `<small class="muted">Not sent yet</small>`;
  box.innerHTML = `<div class="dl-sentbox sc">
    <div class="sc-head">
      <div><h3>Contract n° ${esc(c.number)}${v > 1 ? ` <span class="muted">(v${v})</span>` : ""}</h3>
        <div class="muted sc-meta">Sent ${c.data?.sent_at ? fmtDate(c.data.sent_at) : ""} · ${esc(b.email)}</div></div>
      <span class="badge ${signed ? "accepted" : "in_progress"}" title="${esc(st)}">${signed ? "Active" : "Waiting"}</span>
    </div>
    ${signed ? `<div class="sc-sec"><div class="sc-lbl">Add to your reply to the promoter</div>
      <div class="sc-grid">
        <button class="sc-card" type="button" id="scPk" data-kind="presskit" title="Photos, videos, music, presentation — for the promoter's designers and community manager"><b>📁 Press kit</b>${sentOn("presskit")}</button>
        <button class="sc-card" type="button" id="scLegal" data-kind="legal" title="Only the Legal documents folder — for hotel, travel and visa bookings"><b>⚖️ Legal documents</b>${sentOn("legal")}</button>
      </div></div>`
    : `<div class="sc-sec"><p class="muted" style="margin:0 0 .6rem">Waiting for the signed contract and the payment.</p><button class="btn primary" type="button" id="scOn">Contract signed + payment received</button></div>`}
    <div class="sc-foot">
      <button class="btn small" type="button" id="scPdf">View the contract</button>
      ${signed ? `<button class="btn small" type="button" id="scPost">Postpone or cancel</button>` : ""}
      <span class="grow"></span>
      <button class="btn small danger" type="button" id="scReneg">Renegotiate</button>
    </div>
    ${(c.data?.amendments || []).map((u, i) => `<div class="pp-upd">📄 <b>Update n° ${u.n}</b> — new date ${esc(ppList(u.to))} <span class="muted">(was ${esc(ppList(u.from))}) · sent ${fmtDate(u.at)}</span>
      <span class="grow"></span><button class="btn small" type="button" data-upd-view="${i}">View</button>
      ${u.signed ? `<span class="badge accepted">Signed by the promoter</span>` : `<button class="btn small primary" type="button" data-upd-ok="${i}">Signed update received</button>`}</div>`).join("")}
    </div>`;
  // pièces d'identité de l'artiste qui expirent avant l'événement ou moins de 6 mois après
  if (b.artist_id) Floriqa.legalExpiryIssues(sb, b.artist_id, (b.event_days || []).slice().sort().at(-1)).then((l) => {
    if (!l.length || !box.querySelector(".sc")) return; const d = document.createElement("div"); d.className = "exp-alert";
    d.innerHTML = `⚠️ <b>Check the artist's documents:</b> ${l.map((f) => `${esc(f.name)} — ${f.left < 0 ? "<b>expired before the event</b>" : `expires ${Floriqa.fmtDay(f.expires_on)} (${f.left} days after the event)`}`).join(" · ")}<br><span class="muted">Many countries require a passport valid 6 months after the trip.</span>`;
    box.querySelector(".sc-head").after(d); });
  const ctx = { organization: b.organization, promoter: b.promoter, phone: b.phone, email: b.email };
  $("#scPdf", box).onclick = async () => { const p = c.status === "signed" && c.data?.activation?.active_pdf;
    if (!p) return previewContract({ ...c, booking: ctx, artist: a?.name || b.artist_name });
    const { data, error } = await sb.storage.from("floriqa-contracts").createSignedUrl(p, 600); if (error) return toast("Error: " + error.message, "err"); window.open(data.signedUrl, "_blank"); };
  const say = async (text) => {
    const { data: m, error } = await sb.from("floriqa_messages").insert({ booking_id: b.id, author_kind: "manager", visibility: "external", author: user.id, author_name: me.display_name, body: text }).select().single();
    if (error) { toast("Error: " + error.message, "err"); return null; }
    return await mail({ type: "message", id: m.id });
  };
  if ($("#scPost", box)) $("#scPost", box).onclick = () => openPostpone(b, c, a, reload);
  $$("[data-upd-view]", box).forEach((x) => x.onclick = async () => {
    const u = c.data.amendments[+x.dataset.updView];
    const { data, error } = await sb.storage.from("floriqa-contracts").createSignedUrl(u.path, 600);
    if (error) return toast("Error: " + error.message, "err");
    window.open(data.signedUrl, "_blank");
  });
  $$("[data-upd-ok]", box).forEach((x) => x.onclick = async () => {
    const i = +x.dataset.updOk, u = c.data.amendments[i];
    const ok = await Floriqa.confirmBox({ title: "✅ Signed update received", text: `Confirm you received update n° ${u.n} <b>signed by the promoter</b> (save the signed copy from the conversation to the booking files with “＋ Save to files”).`, ok: "Confirm" });
    if (!ok) return;
    const am = c.data.amendments.map((y, j) => j === i ? { ...y, signed: true, signed_at: new Date().toISOString() } : y);
    const { error } = await sb.from("floriqa_contracts").update({ data: { ...c.data, amendments: am }, updated_at: new Date().toISOString() }).eq("id", c.id);
    if (error) return toast("Error: " + error.message, "err");
    toast("Update marked as signed."); reload();
  });
  if ($("#scOn", box)) $("#scOn", box).onclick = (e) => activateFlow(e.currentTarget, b, c, a, reload);
  // deux liens indépendants : press kit (graphistes, community manager) et documents juridiques (hôtel, billets, visa)
  $$("#scPk, #scLegal", box).forEach((bt) => bt.onclick = async () => {
    const legal = bt.dataset.kind === "legal";
    const { data, error } = await sb.rpc("floriqa_pk_link_for_booking", { p_booking: b.id, p_kind: bt.dataset.kind });
    if (error) return toast("Error: " + error.message, "err");
    const link = `${SITE}presskit.html?k=${data.token}`;
    // documents juridiques : le promoteur ne reçoit jamais les originaux, seulement des copies filigranées à son nom (zones masquées)
    if (legal) {
      const { data: lk } = await sb.from("floriqa_presskit_links").select("id, artist_id, full_files, legal_files").eq("id", data.id).single();
      // on choisit d'abord quels documents envoyer
      const pick = await legalPick(b.artist_id, lk?.legal_files);
      if (!pick) return;
      const { error: ep } = await sb.from("floriqa_presskit_links").update({ legal_files: pick }).eq("id", data.id);
      if (ep) return toast("Error: " + ep.message, "err");
      const r = await Floriqa.pkLegalPrepare(sb, { ...(lk || { id: data.id, artist_id: b.artist_id, full_files: [] }), legal_files: pick }, { promoter: b.organization || b.promoter, event: b.event });
      if (!r.total) return toast("The Legal documents folder of this artist is empty — add the documents in Press & Docs first.", "err");
      if (r.skipped.length) toast(`${r.skipped.length} document(s) could not be prepared: ${r.skipped.join(", ")}`, "err");
    }
    // comme les boutons de questions : le texte va dans la réponse, on envoie ensuite depuis la conversation
    const text = legal
      ? (en ? `Here are ${b.artist_name}'s legal documents for your bookings (hotel, travel, visa):\n${link}\nThe copies are issued in your name and can be downloaded a limited number of times. Please use them only for these bookings and delete them afterwards. If a detail you need is hidden, use the “Ask for the full version” button on the page. The link stays valid until the end of the event.`
        : `Voici les documents juridiques de ${b.artist_name} pour vos réservations (hôtel, transport, visa) :\n${link}\nLes copies sont établies à votre nom et ne peuvent être téléchargées qu'un nombre limité de fois. Merci de les utiliser uniquement pour ces réservations et de les supprimer ensuite. Si une information dont vous avez besoin est masquée, utilisez le bouton « Demander la version complète » sur la page. Le lien reste valable jusqu'à la fin de l'événement.`)
      : (en ? `Here is ${b.artist_name}'s press kit for your event (photos, videos, music, biography), to share with your designers and social media team:\n${link}\nThe link stays valid until the end of the event.`
        : `Voici le dossier de presse de ${b.artist_name} pour votre événement (photos, vidéos, musique, biographie), à transmettre à vos graphistes et à votre community manager :\n${link}\nLe lien reste valable jusqu'à la fin de l'événement.`);
    if (!replyInsert(text, { replace: new RegExp(`presskit\\.html\\?k=${data.token}`) })) return toast("Open the conversation to add the link.", "err");
    const ta = $("#msgForm textarea[name=body]"); ta.focus(); ta.scrollIntoView({ behavior: "smooth", block: "center" });
    toast(`${legal ? "Legal documents" : "Press-kit"} link added to your reply${data.state === "no_date" ? " — no event date yet: the link won't open until a date is set" : ""}.`, data.state === "no_date" ? "err" : "ok");
  });
  $("#scReneg", box).onclick = async () => {
    const who = (b.promoter || "").trim();
    const text = en ? `Hello ${who},\n\nThe contract n° ${c.number}${v > 1 ? ` (version ${v})` : ""} we sent you on ${new Date(c.data?.sent_at || c.updated_at).toLocaleDateString("en-GB")} is no longer valid: please do not sign it. We will send you an updated version shortly.\n\n${replySign()}`
      : `Bonjour ${who},\n\nLe contrat n° ${c.number}${v > 1 ? ` (version ${v})` : ""} que nous vous avons envoyé le ${new Date(c.data?.sent_at || c.updated_at).toLocaleDateString("fr-FR")} n'est plus valable : merci de ne pas le signer. Nous vous enverrons très bientôt une version mise à jour.\n\n${replySign()}`;
    const ok = await Floriqa.confirmBox({ title: "↻ Renegotiate the contract", text: `The promoter will be told by e-mail that the contract sent is <b>no longer valid</b>.${c.status === "signed" ? " <b>This contract is already active: the booking goes back to “In negotiation”.</b>" : ""} The deal terms open again, pre-filled with the last version.`, ok: "Renegotiate" }, text);
    if (!ok) return;
    const r = await say(text); if (!r) return;
    await sb.from("floriqa_contracts").update({ status: "draft", agency_sign: null, promoter_sign: null, updated_at: new Date().toISOString() }).eq("id", c.id);
    if (c.status === "signed") await sb.from("floriqa_bookings").update({ status: "negotiating" }).eq("id", b.id);
    toast(r.ok ? "Promoter informed: the contract is open again." : "Contract reopened, but the e-mail failed.", r.ok ? "ok" : "err"); reload();
  };
}

// infos légales du promoteur saisies dans le formulaire de booking (société ou personne) -> partie « Promoteur » du contrat
// documents juridiques : choisir lesquels envoyer au promoteur (cochés : ceux choisis la dernière fois, sinon tous)
async function legalPick(artistId, prev) {
  const { data: fo } = await sb.from("floriqa_presskit_folders").select("id, name").eq("artist_id", artistId).eq("legal", true);
  const ids = (fo || []).map((x) => x.id);
  const { data: files } = ids.length ? await sb.from("floriqa_presskit_files").select("id, name, folder_id, expires_on, mask, view_only").in("folder_id", ids).order("sort") : { data: [] };
  if (!files?.length) { toast("The Legal documents folder of this artist is empty — add the documents in Press & Docs first.", "err"); return null; }
  return new Promise((resolve) => {
    const w = document.createElement("div"); w.className = "confirm-overlay";
    const on = (f) => !Array.isArray(prev) || prev.includes(f.id);
    w.innerHTML = `<div class="card confirm-box"><h3>⚖️ Which legal documents to send?</h3>
      <p class="muted" style="margin:.2rem 0 .7rem">Tick the documents this promoter needs (hotel, travel, visa). They get watermarked copies in their name — never the originals.</p>
      <div class="lgp-list">${files.map((f) => { const e = Floriqa.expiryState(f.expires_on), n = (f.mask || []).length;
        return `<label class="lg-chk lgp-row"><input type="checkbox" data-f="${f.id}" ${on(f) ? "checked" : ""}> <b>${esc(f.name)}</b>
          <span class="muted">${(fo.length > 1 ? `${esc(fo.find((x) => x.id === f.folder_id)?.name || "")} · ` : "")}${n ? `${n} hidden zone(s)` : "nothing hidden"}${f.view_only ? " · view only" : ""}${e && e.cls !== "exp-ok" ? ` · <b style="color:#b3261e">${e.txt}</b>` : ""}</span></label>`; }).join("")}</div>
      <div class="toolbar" style="justify-content:space-between;margin-top:.8rem"><a href="#" data-all>Select all / none</a><span><button class="btn" data-no>Cancel</button> <button class="btn primary" data-ok>Prepare and add the link</button></span></div></div>`;
    document.body.appendChild(w);
    const boxes = [...w.querySelectorAll("[data-f]")];
    const close = (v) => { w.remove(); resolve(v); };
    w.querySelector("[data-no]").onclick = () => close(null);
    w.addEventListener("click", (e) => { if (e.target === w) close(null); });
    w.querySelector("[data-all]").onclick = (e) => { e.preventDefault(); const all = boxes.every((x) => x.checked); boxes.forEach((x) => x.checked = !all); };
    w.querySelector("[data-ok]").onclick = () => { const v = boxes.filter((x) => x.checked).map((x) => x.dataset.f);
      if (!v.length) return toast("Tick at least one document.", "err"); close(v); };
  });
}
function promoterOf(b, legal) {
  const L = legal || b.deal?.contract?.promoter_legal || {}, clean = Object.fromEntries(Object.entries(L).filter(([, x]) => x != null && String(x).trim() !== ""));
  const bi = b.promoter_info || {};
  // du formulaire de booking on ne reprend que le type et le nom ; adresse, matricule, pièce d'identité : configuration du contrat
  const i = { kind: bi.kind || "company", company: bi.company || b.organization || "", full_name: bi.kind === "person" ? (bi.full_name || b.organization || "") : (bi.rep_name || ""), rep_name: bi.rep_name || "", ...clean };
  const name = i.kind === "person" ? i.full_name : i.rep_name;
  return { ...i, company: i.company || b.organization || "", contact_name: b.promoter || name || "", contact_phone: b.phone || "" };
}
// ---------- booking -> données du contrat ----------
function parsePerformances(b) { return Floriqa.parsePerformances(b); }
async function prefill(b, a, bill) {
  bill = bill || {};
  const dest = b.country_code || codeOf(b.country), home = a?.residence_code || bill.residence_code || "TN";
  // même pays que la résidence de l'artiste : devise du pays ; sinon euros
  const cur = Floriqa.dealCurrency(dest, home), offer = parseFee(b.fee);
  const intl = !!dest && dest !== home;
  const v = intl ? await groupVisa(bill, dest) : null;
  const rate = await eurRate(cur);
  const conv = offer.cur === cur ? offer.amount : await feeInArtistCur(b.fee, cur);
  return {
    event: b.event, capacity: b.capacity || "", venue: b.venue, event_dates: b.dates, lineup: b.lineup || "", city: b.city, country: b.country,
    performances: parsePerformances(b).map((p) => ({ ...p, type: (a?.perf_types?.length || 0) > 1 ? (a.perf_types.includes(p.type) ? p.type : a.perf_types[0]) : (a?.perf_types?.[0] || "DJ Set") })),
    perf_type: (a?.perf_types?.length || 0) > 1 ? "" : a?.perf_types?.[0] || "DJ Set", arrival_minutes: 60,
    fee_amount: conv == null ? "" : String(conv), fee_currency: cur,
    offer_amount: offer.amount, offer_currency: offer.cur,
    show_eur: false, eur_rate: rate ? String(Math.round(rate * 10000) / 10000) : "", rate_date: new Date().toLocaleDateString("fr-FR"),
    deposit_pct: 50, deposit_days: 7, balance_method: "le jour de la performance, avant le début de celle-ci",
    guests: 2, passes: 2, drink_tickets: 4, meal_buyout: cur === "TND" ? "40 TND" : "", cancel_days: 10,
    international: intl, visa_needed: !!v?.needed, visa_note: v?.needed ? `${[...new Set(v.all.filter((x) => x.v.needed).map((x) => countryName(x.v.passport, "fr")))].join(", ")} → ${countryName(dest, "fr")}` : "", visa_days: 45,
    travel: { by: "promoter", travelers: billPeople(bill).length || 1, class: "économique", baggage: "" },
    transport: { by: b.transport ? "promoter" : "artist", details: b.transport_details || "" },
    accommodation: { by: b.accommodation || intl ? "promoter" : "artist", details: b.accommodation_details || "" },
    hospitality: b.hospitality ? (b.hospitality_details || "") : "",
    billing_line: bill.billing_line || (a ? `${a.name}${a.tagline ? ` (${a.tagline})` : ""}` : b.artist_name),
    rider: "", extra: "", deal: b.deal || {},
  };
}

// activer le contrat : seulement avec le contrat signé, la preuve du paiement à l'artiste et (s'il y a une part d'agence) la preuve du paiement à l'agence
async function activateDialog(b, c) {
  const t = FloriqaContract.totals({ ...(c.data || {}), commission_pct: c.data?.commission_pct ?? c.commission_pct }, "en"), m = (n) => FloriqaContract.money(n, t.cur);
  const needAg = !!(t.is15 && t.ag > 0);
  const [{ data: docs }, { data: msgs }] = await Promise.all([sb.from("floriqa_booking_docs").select("*").eq("booking_id", b.id).order("created_at", { ascending: false }),
    sb.from("floriqa_messages").select("id, attachments, created_at, author_kind").eq("booking_id", b.id).order("created_at", { ascending: false })]);
  // pièces jointes reçues dans la conversation et pas encore dans les fichiers
  const inFiles = new Set((docs || []).map((d) => d.path));
  const atts = (msgs || []).flatMap((mm) => (mm.attachments || []).map((a, i) => ({ ...a, key: `${mm.id}:${i}`, mid: mm.id, at: mm.created_at }))).filter((a) => a.path && !inFiles.has(a.path));
  const ci = commissionInfo(c, b), CO = c.billing?.payee_kind === "company" && !!c.billing?.company_name;
  const slots = CO ? [["contract", "contract", "📝 Contract signed by the promoter (complete scan)", "Signed contract (scan)", "All the pages, initialled, with the signature on the last page."],
    ["artist", "payment", "💶 Promoter's payment to the agency (single transfer)", "Payment proof — agency", `Everything due at signature, paid to the agency in one transfer: ${m(t.atSign)}. The artist's company (${c.billing.company_name}) is paid by the agency afterwards, against its invoice.`]]
  : [["contract", "contract", "📝 Contract signed by the promoter (complete scan)", "Signed contract (scan)", "All the pages, initialled, with the signature on the last page."],
    ["artist", "payment", "💶 Promoter's payment to the artist", "Payment proof — artist", `${+c.data?.deposit_pct >= 100 ? "Full fee" : "Deposit"} and amounts due to the artist at signature: ${m(t.atSignArtist)}`],
    ...(needAg ? [["agency", "payment", "🏢 Promoter's payment to the agency", "Payment proof — agency", `Agency share (15 %): ${m(t.ag)}`]] : []),
    ...(ci.covered ? [] : [["commission", "commission", "🎧 Artist's payment to the agency", "Commission proof — artist", ci.adv ? `Commission ${ci.pct} % of the net fee: ${ci.label} − advance ${FloriqaContract.money(ci.adv, ci.cur)} = ${ci.payLabel} to pay. Without it, the gig does not go ahead.` : `Commission ${ci.pct} % of the net fee: ${ci.label}. Without it, the gig does not go ahead.`]])];
  // fichiers déposés par le promoteur sur sa page : le scan signé (une ou plusieurs pages) et les preuves de paiement
  const pf = (c.proof || []).map((p, i) => ({ ...p, key: `proof:${i}` })).filter((p) => p.path && !inFiles.has(p.path));
  const scans = pf.filter((p) => p.kind === "scan"), proofs = pf.filter((p) => p.kind !== "scan");
  const pick = {}, prev = c.data?.activation || {}, isPdf = (x) => /pdf/i.test(x.type || "") || /\.pdf$/i.test(x.name || x.path || "");
  const fromPromoter = atts.filter((x) => !["manager", "artist"].includes((msgs || []).find((mm) => mm.id === x.mid)?.author_kind));
  if (scans.length) pick.contract = { scans, title: scans.length > 1 ? `Scan sent by the promoter (${scans.length} files)` : scans[0].name };
  for (const [k, , , title] of slots) { if (pick[k]) continue;
    const ids = [].concat(prev[k] || []), d = ids.length && (docs || []).filter((y) => ids.includes(y.id));
    if (d && d.length) { pick[k] = d.length > 1 ? { docs: d, title: `${d.length} files` } : d[0]; continue; }
    const e = (docs || []).find((y) => y.title === title || y.title.startsWith(title)); if (e) pick[k] = e; }
  if (!pick.commission) { const d = (docs || []).find((y) => y.category === "commission"); if (d) pick.commission = d; }
  if (!pick.contract) { const x = fromPromoter.find((y) => isPdf(y) && /contra|sign|scan/i.test(y.name || "")); if (x) pick.contract = { att: x, title: x.name }; }
  const pool = [...proofs.map((p) => ({ proof: p, title: p.name })), ...(docs || []).filter((d) => d.category === "payment" && !Object.values(pick).includes(d)),
    ...fromPromoter.filter((x) => !(pick.contract?.att === x) && !(isPdf(x) && /contra|sign|scan/i.test(x.name || ""))).map((x) => ({ att: x, title: x.name }))];
  for (const k of ["artist", "agency"]) if (slots.some(([s]) => s === k) && !pick[k] && pool.length) pick[k] = pool.shift();
  return new Promise((resolve) => {
    const w = document.createElement("div"); w.className = "confirm-overlay";
    const draw = () => {
      w.innerHTML = `<div class="card confirm-box dd-box" role="dialog" aria-modal="true"><h3>✅ Activate the contract — 1 · Documents</h3>
        <p style="margin:.6rem 0">Check the ${["", "one", "two", "three", "four"][slots.length]} documents below — those already received are filled in. All of them are needed.${CO ? ` <span class="muted">(The artist is paid through their company: the agency receives everything in one payment — no commission payment from the artist.)</span>` : needAg ? "" : ` <span class="muted">(10 % contract: the promoter pays nothing to the agency.)</span>`}</p>
        ${slots.map(([k, cat, label, , hint]) => { const ex = [...(docs || [])].sort((p, q) => (q.category === cat) - (p.category === cat)), cur = pick[k];
          return `<div class="act-slot ${cur ? "ok" : ""}"><div class="act-h"><b>${label}</b>${cur ? `<span class="rt-ok">✓ ${esc(cur.title || cur.file?.name || (cur.files ? `${cur.files.length} files` : ""))}</span>` : `<span class="lg-alert">Missing</span>`}</div>
            ${hint ? `<div class="muted" style="font-size:.85rem">${esc(hint)}</div>` : ""}
            <div class="act-row"><select data-ex="${k}"><option value="">— Choose a file already received —</option>
              ${k === "contract" && scans.length ? `<option value="scans" ${cur?.scans ? "selected" : ""}>📝 Sent by the promoter on his page (${scans.length} file${scans.length > 1 ? "s" : ""})</option>` : ""}
              ${k !== "contract" && proofs.length ? `<optgroup label="Sent by the promoter on his page">${proofs.map((p) => `<option value="${esc(p.key)}" ${cur?.proof?.key === p.key ? "selected" : ""}>📎 ${esc(p.name || "file")}</option>`).join("")}</optgroup>` : ""}
              ${atts.length ? `<optgroup label="Received in the conversation">${atts.map((a) => `<option value="att:${esc(a.key)}" ${cur?.att?.key === a.key ? "selected" : ""}>📎 ${esc(a.name || "file")} · ${esc(fmtDate(a.at))}</option>`).join("")}</optgroup>` : ""}
              ${ex.length ? `<optgroup label="Booking files">${ex.map((d) => `<option value="${d.id}" ${cur?.id === d.id ? "selected" : ""}>📄 ${esc(d.title)}</option>`).join("")}</optgroup>` : ""}</select><span class="muted">or</span>
              <label class="btn small">Upload${k === "contract" ? " (all pages)" : " a file"}<input type="file" hidden data-up="${k}" accept="image/*,application/pdf" ${k === "contract" ? "multiple" : ""}></label></div></div>`; }).join("")}
        <div class="toolbar" style="justify-content:flex-end;margin-top:1rem"><button class="btn" data-no>Cancel</button><button class="btn primary" data-yes ${slots.every(([k]) => pick[k]) ? "" : "disabled"}>Next: check the signed contract</button></div></div>`;
      w.querySelector("[data-no]").onclick = () => { w.remove(); resolve(null); };
      w.querySelectorAll("[data-ex]").forEach((x) => x.onchange = () => { const k = x.dataset.ex, v = x.value;
        const a = v.startsWith("att:") && atts.find((y) => y.key === v.slice(4)), pr = v.startsWith("proof:") && proofs.find((y) => y.key === v), d = !a && !pr && (docs || []).find((y) => y.id === v);
        if (v === "scans") pick[k] = { scans, title: `Scan sent by the promoter (${scans.length} files)` }; else if (a) pick[k] = { att: a, title: a.name }; else if (pr) pick[k] = { proof: pr, title: pr.name }; else if (d) pick[k] = d; else delete pick[k]; draw(); });
      w.querySelectorAll("[data-up]").forEach((x) => x.onchange = () => { const fs = [...x.files]; if (fs.length) pick[x.dataset.up] = fs.length > 1 ? { files: fs } : { file: fs[0] }; draw(); });
      w.querySelector("[data-yes]").onclick = async () => {
        const bt = w.querySelector("[data-yes]"), lbl = bt.textContent; bt.disabled = true; bt.textContent = "Saving…";
        const fail = (msg) => { toast(msg, "err"); bt.disabled = false; bt.textContent = lbl; };
        const out = {}, made = new Map();
        // chaque fichier -> une ligne dans les fichiers du booking (sans copie quand il est déjà stocké)
        const addRow = async (key, row) => { if (made.has(key)) return made.get(key);
          const { data: d, error } = await sb.from("floriqa_booking_docs").insert({ booking_id: b.id, ...row }).select().single(); if (error) throw new Error(error.message); made.set(key, d.id); return d.id; };
        try {
          for (const [k, cat, , title] of slots) {
            const p = pick[k], ids = [];
            if (p.id) ids.push(p.id);
            else if (p.docs) ids.push(...p.docs.map((d) => d.id));
            else if (p.scans) for (const [i, x] of p.scans.entries()) ids.push(await addRow(x.key, { title: p.scans.length > 1 ? `${title} — file ${i + 1}` : title, category: cat, path: x.path, name: x.name, size: x.size || null, type: /\.pdf$/i.test(x.name || "") ? "application/pdf" : null }));
            else if (p.proof) ids.push(await addRow(p.proof.key, { title, category: cat, path: p.proof.path, name: p.proof.name, size: p.proof.size || null, type: /\.pdf$/i.test(p.proof.name || "") ? "application/pdf" : null }));
            else if (p.att) ids.push(await addRow(p.att.key, { title, category: cat, path: p.att.path, name: p.att.name, size: p.att.size || null, type: p.att.type || null, message_id: p.att.mid }));
            else for (const [i, f] of (p.files || [p.file]).entries()) {
              const path = `docs/${b.id}/${Date.now()}-${i}-${f.name.replace(/[^A-Za-z0-9._-]+/g, "_")}`;
              const { error: e1 } = await sb.storage.from("floriqa-contracts").upload(path, f, { contentType: f.type || "application/octet-stream" }); if (e1) throw new Error("Upload failed: " + e1.message);
              ids.push(await addRow(path, { title: (p.files || []).length > 1 ? `${title} — file ${i + 1}` : title, category: cat, path, name: f.name, size: f.size, type: f.type || null }));
            }
            out[k] = k === "contract" ? ids : ids[0];
          }
        } catch (err) { return fail("Error: " + (err?.message || err)); }
        w.remove(); resolve(out);
      };
    };
    draw(); document.body.appendChild(w);
  });
}

// ---------- lecture des fichiers : chaque page en image (comme une photocopie) + ce que le fichier cache ----------
let _pdfjs = null;
const loadPdfJs = () => _pdfjs ||= new Promise((res, rej) => { const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
  s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js"; res(window.pdfjsLib); };
  s.onerror = () => { _pdfjs = null; rej(new Error("PDF reader could not load")); }; document.head.appendChild(s); });
let _pdfLib = null;
const loadPdfLib = () => _pdfLib ||= new Promise((res, rej) => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js"; s.onload = () => res(window.PDFLib); s.onerror = () => { _pdfLib = null; rej(new Error("PDF tool could not load")); }; document.head.appendChild(s); });
// -> { pages: [canvas], warn: { text, words, annots, fields, files, js } }
async function flatten(blob, name = "") {
  const pdf = /pdf/i.test(blob.type || "") || /\.pdf$/i.test(name);
  const warn = { text: "", words: 0, annots: 0, fields: 0, files: 0, js: false }, pages = [];
  if (!pdf) { const bmp = await createImageBitmap(blob), k = Math.min(1, 2200 / Math.max(bmp.width, bmp.height)), cv = document.createElement("canvas");
    cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k); const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(bmp, 0, 0, cv.width, cv.height); pages.push(cv); return { pages, warn }; }
  const lib = await loadPdfJs(), doc = await lib.getDocument({ data: await blob.arrayBuffer(), isEvalSupported: false, enableXfa: false }).promise;
  try { const a = await doc.getAttachments(); warn.files = a ? Object.keys(a).length : 0; } catch {}
  try { const j = await doc.getJSActions?.(); warn.js = !!(j && Object.keys(j).length); } catch {}
  try { const f = await doc.getFieldObjects(); warn.fields = f ? Object.keys(f).length : 0; } catch {}
  for (let i = 1; i <= doc.numPages; i++) {
    const pg = await doc.getPage(i), vp0 = pg.getViewport({ scale: 1 }), sc = Math.min(2.2, 1700 / vp0.width), vp = pg.getViewport({ scale: sc });
    const tc = await pg.getTextContent(), t = tc.items.map((x) => x.str).join(" ").trim(); if (t) { warn.text += `[page ${i}] ${t}\n`; warn.words += t.split(/\s+/).length; }
    try { warn.annots += (await pg.getAnnotations()).filter((a) => a.subtype !== "Link").length; } catch {}
    const cv = document.createElement("canvas"); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
    const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height);
    await pg.render({ canvasContext: g, viewport: vp, annotationMode: 0 }).promise; pages.push(cv);
  }
  return { pages, warn };
}
const docBlob = async (d) => { const { data: bl, error } = await sb.storage.from("floriqa-contracts").download(d.path); if (error || !bl) throw new Error(`Could not open ${d.name || d.title}`); return bl; };

// ---------- 2 · vérification : notre original et son scan, page par page ; ce que le fichier cache ; liste à cocher ----------
async function verifyDialog(b, c, a, scanIds) {
  const { data: rows } = await sb.from("floriqa_booking_docs").select("*").in("id", scanIds);
  const scanDocs = scanIds.map((id) => (rows || []).find((r) => r.id === id)).filter(Boolean);
  const w = document.createElement("div"); w.className = "confirm-overlay";
  w.innerHTML = `<div class="card confirm-box vf-box"><h3>✅ Activate the contract — 2 · Check the signed contract</h3><p class="muted">Reading the files…</p></div>`; document.body.appendChild(w);
  let ours, theirs, codes;
  try {
    const cc = { ...c, booking: { organization: b.organization, promoter: b.promoter, phone: b.phone, email: b.email }, artist: a?.name || b.artist_name, agency_sign: null, agency_images: {}, promoter_sign: null };
    const now = await FloriqaContract.codeOf(cc); codes = [...new Set([now, c.data?.code].filter(Boolean))];
    ours = await flatten((await FloriqaContract.pdf({ ...cc, code: now }, { blob: true })).blob, "x.pdf");
    theirs = { pages: [], warn: { text: "", words: 0, annots: 0, fields: 0, files: 0, js: false } };
    for (const d of scanDocs) { const r = await flatten(await docBlob(d), d.name || d.path); theirs.pages.push(...r.pages);
      for (const k of ["words", "annots", "fields", "files"]) theirs.warn[k] += r.warn[k]; theirs.warn.text += r.warn.text; theirs.warn.js ||= r.warn.js; }
  } catch (e) { w.remove(); toast("Could not read the files: " + (e?.message || e), "err"); return null; }
  const W = theirs.warn, bad = [W.words && `it contains ${W.words} words of digital text — a real scan has none`, W.annots && `${W.annots} note(s) / annotation(s)`, W.fields && `${W.fields} form field(s)`, W.files && `${W.files} attached file(s)`, W.js && "code that runs when opened"].filter(Boolean);
  const n1 = ours.pages.length, n2 = theirs.pages.length;
  const checks = [["pages", `Same number of pages (ours: ${n1}, received: ${n2})`], ["code", `Every page shows contract n° ${c.number} and the code ${codes.join(" or ")}`],
    ["initials", "Every page is initialled"], ["sign", "The last page is signed and dated by the promoter"], ["clean", "Nothing crossed out, added or covered, on any page (use “Reveal”)"]];
  let i = 0, reveal = false;
  return new Promise((resolve) => {
    const img = (cv) => cv ? `<img src="${cv.toDataURL("image/jpeg", .8)}" alt="">` : `<div class="vf-none">No page</div>`;
    const draw = () => {
      const sy = [w.scrollTop, w.querySelector(".vf-box")?.scrollTop || 0];
      w.innerHTML = `<div class="card confirm-box vf-box" role="dialog" aria-modal="true"><h3>✅ Activate the contract — 2 · Check the signed contract</h3>
        ${bad.length ? `<div class="vf-warn">⚠️ <b>This file is not a plain scan:</b> ${esc(bad.join(", "))}. Hidden content can change what is signed. It will be removed (each page becomes a picture), but read it before going on.
          ${W.text ? `<details><summary>Show the hidden / digital text</summary><pre>${esc(W.text.slice(0, 6000))}</pre></details>` : ""}</div>` : `<div class="vf-ok">✓ Plain scan: no hidden text, notes, fields, attachments or code.</div>`}
        ${n1 !== n2 ? `<div class="vf-warn">⚠️ Page count differs: our contract has ${n1} pages, the scan has ${n2}.</div>` : ""}
        <div class="vf-bar"><button class="btn small" data-p="-1" ${i ? "" : "disabled"}>‹</button><b>Page ${i + 1} / ${Math.max(n1, n2)}</b><button class="btn small" data-p="1" ${i < Math.max(n1, n2) - 1 ? "" : "disabled"}>›</button>
          <span class="grow"></span><label class="lg-chk"><input type="checkbox" data-rev ${reveal ? "checked" : ""}> 🔦 Reveal (strong contrast: shows faint or hidden marks)</label></div>
        <div class="vf-two"><div><div class="muted">Our contract (sent)</div>${img(ours.pages[i])}</div><div><div class="muted">Received from the promoter</div><div class="${reveal ? "vf-rev" : ""}">${img(theirs.pages[i])}</div></div></div>
        <div class="vf-checks">${checks.map(([k, l]) => `<label class="lg-chk"><input type="checkbox" data-ck="${k}" ${draw.ck?.[k] ? "checked" : ""}> ${esc(l)}</label>`).join("")}</div>
        <div class="toolbar" style="justify-content:flex-end;margin-top:.8rem"><button class="btn" data-no>Cancel</button><button class="btn primary" data-yes ${checks.every(([k]) => draw.ck?.[k]) ? "" : "disabled"}>I checked every page — next: our signature</button></div></div>`;
      w.scrollTop = sy[0]; { const bx = w.querySelector(".vf-box"); if (bx) bx.scrollTop = sy[1]; }
      w.querySelectorAll("[data-p]").forEach((x) => x.onclick = () => { i += +x.dataset.p; draw(); });
      w.querySelector("[data-rev]").onchange = (e) => { reveal = e.target.checked; draw(); };
      // une case cochée ne redessine pas la fenêtre (sinon elle remonte en haut)
      w.querySelectorAll("[data-ck]").forEach((x) => x.onchange = () => { (draw.ck ||= {})[x.dataset.ck] = x.checked; w.querySelector("[data-yes]").disabled = !checks.every(([k]) => draw.ck?.[k]); });
      w.querySelector("[data-no]").onclick = () => { w.remove(); resolve(null); };
      w.querySelector("[data-yes]").onclick = () => { w.remove(); resolve({ pages: theirs.pages, verify: { by: me.display_name || user.email, at: new Date().toISOString(), codes, pages: [n1, n2], warnings: bad } }); };
    };
    draw();
  });
}

// ---------- 3 · notre signature + cachet sur la dernière page du scan : un cachet généré au hasard, déplaçable et redimensionnable ----------
async function stampDialog(c, pages) {
  const seal = sealFor(await agencyImages(), Math.random())?.seal; if (!seal) { toast("Our signature / stamp images are missing (Settings).", "err"); return null; }
  const last = pages.at(-1);
  return new Promise((resolve) => {
    const w = document.createElement("div"); w.className = "confirm-overlay";
    w.innerHTML = `<div class="card confirm-box vf-box" role="dialog" aria-modal="true"><h3>✅ Activate the contract — 3 · Our signature and stamp</h3>
      <p class="muted" style="margin:.4rem 0 .6rem">Drag the signature and stamp onto the “Agency” box of the last page. Use the slider to resize it.</p>
      <div class="st-wrap"><img class="st-page" src="${last.toDataURL("image/jpeg", .85)}" alt=""><img class="st-seal" src="${seal}" alt="" draggable="false"></div>
      <label class="field" style="margin-top:.6rem"><span>Size</span><input type="range" min="8" max="60" value="26" data-sz></label>
      <div class="toolbar" style="justify-content:flex-end;margin-top:.6rem"><button class="btn" data-no>Cancel</button><button class="btn primary" data-yes>Next: the e-mail to the promoter</button></div></div>`;
    document.body.appendChild(w);
    const wrap = w.querySelector(".st-wrap"), s = w.querySelector(".st-seal"), sz = w.querySelector("[data-sz]");
    const pos = { x: .55, y: .3, w: .26 }; // en fraction de la page (cadre « Agence » de la page de signature)
    const put = () => { s.style.left = pos.x * 100 + "%"; s.style.top = pos.y * 100 + "%"; s.style.width = pos.w * 100 + "%"; };
    put(); sz.oninput = () => { pos.w = sz.value / 100; put(); };
    s.onpointerdown = (e) => { e.preventDefault(); s.setPointerCapture(e.pointerId); const r = wrap.getBoundingClientRect(), ox = e.clientX - s.getBoundingClientRect().left, oy = e.clientY - s.getBoundingClientRect().top;
      s.onpointermove = (ev) => { pos.x = Math.max(0, Math.min(1 - pos.w, (ev.clientX - ox - r.left) / r.width)); pos.y = Math.max(0, Math.min(.98, (ev.clientY - oy - r.top) / r.height)); put(); };
      s.onpointerup = () => { s.onpointermove = null; }; };
    w.querySelector("[data-no]").onclick = () => { w.remove(); resolve(null); };
    w.querySelector("[data-yes]").onclick = async () => {
      // le cachet est dessiné dans l'image de la page : il fait partie de la page, comme le reste
      const im = new Image(); im.src = seal; await im.decode();
      const g = last.getContext("2d"), dw = pos.w * last.width, dh = dw * im.height / im.width;
      g.drawImage(im, pos.x * last.width, pos.y * last.height, dw, dh);
      w.remove(); resolve({ seal, pos });
    };
  });
}

function activeMailText(b, c) {
  const en = c.lang === "en", who = (b.promoter || "").trim(), sign = replySign();
  return en ? `Hello ${who},\n\nThank you: the contract for ${b.artist_name} (${b.event}) is now active and the date is confirmed.\nPlease find attached your signed copy, now signed and stamped by our agency as well — we each keep this same contract, signed by both parties. Your proofs of payment are at the end.\n\n${sign}`
    : `Bonjour ${who},\n\nMerci : le contrat pour ${b.artist_name} (${b.event}) est désormais actif et la date est confirmée.\nVeuillez trouver ci-joint votre exemplaire signé, désormais signé et tamponné aussi par notre agence : nous gardons chacun ce même contrat, signé par les deux parties. Vos preuves de paiement sont à la fin.\n\n${sign}`;
}
// fenêtre : l'e-mail que le promoteur va recevoir (modifiable), puis « Send »
function activeMailBox(b, c, n) {
  return new Promise((resolve) => {
    const w = document.createElement("div"); w.className = "confirm-overlay";
    w.innerHTML = `<div class="card confirm-box dd-box" role="dialog" aria-modal="true"><h3>✅ Activate the contract — 4 · E-mail to the promoter</h3>
      <p style="margin:.6rem 0">To <b>${esc(b.email || "")}</b> — attached: <b>his signed copy, with our signature and stamp</b>, then ${n} proof${n > 1 ? "s" : ""} of payment, in one PDF. Every page is a picture: nothing hidden can remain. The contract becomes active when you send.</p>
      <textarea rows="9" style="width:100%">${esc(activeMailText(b, c))}</textarea>
      <div class="toolbar" style="justify-content:flex-end;margin-top:1rem"><button class="btn" data-no>Cancel</button><button class="btn primary" data-yes>Send</button></div></div>`;
    const ta = w.querySelector("textarea");
    w.querySelector("[data-no]").onclick = () => { w.remove(); resolve(null); };
    w.querySelector("[data-yes]").onclick = () => { const t = ta.value.trim(); if (!t) return; w.remove(); resolve(t); };
    document.body.appendChild(w); ta.focus();
  });
}
// tout le passage en « payé » : documents -> vérification -> signature -> e-mail -> contrat actif ; le bouton est bloqué pendant ce temps
async function activateFlow(btn, b, c, a, after) {
  if (btn.disabled) return; btn.disabled = true; const lbl = btn.textContent;
  const free = () => { btn.disabled = false; btn.textContent = lbl; };
  try {
    const proofs = await activateDialog(b, c); if (!proofs) return free();
    const v = await verifyDialog(b, c, a, proofs.contract); if (!v) return free();
    const st = await stampDialog(c, v.pages); if (!st) return free();
    const pay = [...new Set([proofs.artist, proofs.agency].filter(Boolean))];
    const text = await activeMailBox(b, c, pay.length); if (!text) return free();
    btn.textContent = "Sending…";
    const { data: fresh } = await sb.from("floriqa_contracts").select("status").eq("id", c.id).single();
    if (fresh?.status === "signed") { toast("This contract is already active.", "err"); return after(); }
    toast("Preparing the final contract…");
    const now = new Date().toISOString(), activation = { ...proofs, verify: v.verify, at: now, by: me.display_name || user.email };
    const ok = await sendActiveContract(b, c, v.pages, pay, st.seal, activation, text);
    const CO = c.billing?.payee_kind === "company" && !!c.billing?.company_name;
    await sb.from("floriqa_contracts").update({ status: "signed", updated_at: now, commission_due: c.commission_due || commissionDue(c, b), commission_status: "paid", commission_paid_at: now,
      ...(CO ? { commission_note: `Kept by the agency: it received the full payment; the artist's company (${c.billing.company_name}) is paid against its invoice.` } : {}) }).eq("id", c.id);
    await sb.from("floriqa_bookings").update({ status: b.docs_sent?.presskit && b.docs_sent?.legal ? "confirmed" : "awaiting_docs", hold_until: null }).eq("id", b.id);
    toast(ok ? "Contract active — sent to the promoter, signed by both parties." : "Contract active and saved, but the e-mail failed.", ok ? "ok" : "err");
  } catch (err) { toast("The contract could not be activated: " + (err?.message || err), "err"); return free(); }
  after();
}
// PDF final : les pages du scan (images, avec notre cachet sur la dernière), puis les preuves de paiement (aplaties aussi)
async function sendActiveContract(b, c, pages, payIds, seal, activation, mailText) {
  const en = c.lang === "en", PL = await loadPdfLib(), out = await PL.PDFDocument.create(), font = await out.embedFont(PL.StandardFonts.HelveticaBold);
  const addCanvas = async (cv, head) => {
    const bytes = await (await new Promise((r) => cv.toBlob(r, "image/jpeg", .88))).arrayBuffer(), img = await out.embedJpg(bytes);
    const W = 595.28, H = W * cv.height / cv.width, pg = out.addPage([W, H + (head ? 24 : 0)]);
    pg.drawImage(img, { x: 0, y: 0, width: W, height: H });
    if (head) pg.drawText(head, { x: 20, y: H + 8, size: 10, font, color: PL.rgb(0.13, 0.23, 0.36) });
  };
  for (const cv of pages) await addCanvas(cv);
  const { data: pd } = payIds.length ? await sb.from("floriqa_booking_docs").select("*").in("id", payIds) : { data: [] };
  for (const [k, id] of payIds.entries()) { const d = (pd || []).find((x) => x.id === id); if (!d) continue;
    const r = await flatten(await docBlob(d), d.name || d.path);
    for (const [j, cv] of r.pages.entries()) await addCanvas(cv, j ? "" : `${en ? "Appendix — proof of payment" : "Annexe — preuve de paiement"} ${payIds.length > 1 ? k + 1 : ""}`.trim());
  }
  out.setTitle(`Contract ${c.number}`); out.setProducer("Floriqa"); out.setCreator("Floriqa");
  const blob = new Blob([await out.save()], { type: "application/pdf" }), name = `${en ? "Contract" : "Contrat"}-${c.number}-${en ? "signed" : "signe"}.pdf`, path = `${c.id}/active-${Date.now()}.pdf`;
  { const { error } = await sb.storage.from("floriqa-contracts").upload(path, blob, { contentType: "application/pdf", upsert: true }); if (error) throw new Error("Upload failed: " + error.message); }
  // le cachet utilisé est gardé avec le contrat
  try { const sp = `${c.id}/seal-active-${Date.now()}.png`; await sb.storage.from("floriqa-contracts").upload(sp, await (await fetch(seal)).blob(), { contentType: "image/png" }); activation.seal_path = sp; } catch {}
  const { data: m, error: e2 } = await sb.from("floriqa_messages").insert({ booking_id: b.id, author_kind: "manager", visibility: "external", author: user.id, author_name: me.display_name, body: mailText,
    attachments: [{ name, path, size: blob.size, type: "application/pdf" }] }).select().single();
  if (e2) throw new Error(e2.message);
  await sb.from("floriqa_booking_docs").insert({ booking_id: b.id, title: `Contract n° ${c.number} — active, signed by both parties (with payment proofs)`, category: "contract", path, name, size: blob.size, type: "application/pdf", message_id: m.id });
  const ag = { name: me.display_name || user.email, at: new Date().toISOString(), on: "scan" };
  await sb.from("floriqa_contracts").update({ agency_sign: ag, data: { ...(c.data || {}), activation: { ...activation, active_pdf: path } } }).eq("id", c.id);
  const r = await mail({ type: "message", id: m.id });
  return r?.ok !== false;
}

// ---------- carte « Contract » ----------
async function mountContract(box, b, a) {
  if (!box) return;
  if (!b.artist_id) { box.innerHTML = `<h3>Contract</h3><p class="muted">Link this request to an artist first.</p>`; return; }
  const { data: c } = await sb.from("floriqa_contracts").select("*").eq("booking_id", b.id).maybeSingle();
  // nouveau processus : envoi / renégociation / activation dans les Deal terms ; ici seulement le suivi d'un contrat actif
  if (!c || c.status !== "signed") { box.innerHTML = ""; return; }
  box.innerHTML = `<h3>After signature</h3><div id="cmBox" style="margin-top:.6rem"></div><hr class="sep">`;
  // feuille de route : bloc ouvert, pleine largeur, au-dessus des fichiers du booking
  const rm = $("#rmMain"); if (rm) rm.innerHTML = `<div id="rmBox"></div><hr class="sep">`;
  { const reload = () => mountContract(box, b, a); if ($("#rmBox")) mountRoadmap($("#rmBox"), c, reload, b); mountCommission($("#cmBox", box), c, b, reload); }
  return;
  const link = c ? `${SITE}contract.html?k=${c.token}` : "";
  const bkInfo = { organization: b.organization, promoter: b.promoter, phone: b.phone, email: b.email };
  const full = c ? { ...c, booking: bkInfo, artist: a?.name || b.artist_name } : null;
  const today = new Date(new Date().toDateString());
  const overdue = c && c.status === "completed" && c.deposit_due && new Date(c.deposit_due) < today;
  const money = (n) => FloriqaContract.money(n, c?.data?.fee_currency);
  box.innerHTML = `
    <div class="toolbar"><h3 class="grow">Contract</h3>${c ? `<span class="badge ${CT_STATUS[c.status][1]}">${CT_STATUS[c.status][0]}</span>` : ""}</div>
    ${!c ? (`<p class="muted" style="margin:.3rem 0 .8rem">The contract is built from the Deal terms above and the artist's billing. Check the deal terms, then prepare the contract, sign it and send the link to the promoter.</p>
      <button class="btn primary" id="ctNew">Prepare the contract</button>`)
    : `<p class="muted" style="margin:.3rem 0 .6rem">N° <b>${esc(c.number)}</b> · ${c.lang === "en" ? "English" : "Français"} · fee ${esc(money(c.data.fee_amount))} · contract ${c.commission_pct}% — ${c.commission_pct === 15 ? `agency share paid by the promoter <b>${esc(money(Math.round((+c.data.fee_amount || 0) * 15) / 100))}</b>` : "commission paid by the artist (arranged directly)"}</p>
      <div style="font-size:.88rem;margin-bottom:.6rem;line-height:1.7">
        ${c.agency_sign ? `✓ Signed by the agency (${esc(c.agency_sign.name)}, ${fmtDate(c.agency_sign.at)})<br>` : ""}
        ${c.completed_at ? `✓ Completed by the promoter (${fmtDate(c.completed_at)})<br>` : ""}
        ${c.promoter_sign ? `✓ Signed online by ${esc(c.promoter_sign.name)} (${fmtDate(c.promoter_sign.at)}${c.promoter_sign.ip ? `, IP ${esc(c.promoter_sign.ip)}` : ""})<br>` : c.status === "completed" ? `… Waiting for the promoter's signature (online or by e-mail)<br>` : ""}
        ${c.deposit_due && c.status !== "signed" ? `${overdue ? `<b style="color:#c0392b">⚠️ Deposit overdue since ${fmtDay(c.deposit_due)}</b>` : `Deposit due by ${fmtDay(c.deposit_due)}`}${c.reminders ? ` · ${c.reminders} reminder(s) sent` : ""}<br>` : ""}
        ${(c.proof || []).length ? `📎 Received from the promoter: ${c.proof.map((x, i) => `${x.kind === "scan" ? "📝" : "💶"} <a href="#" data-proof="${i}">${esc(x.name)}</a>`).join(", ")}<br>` : ""}
      </div>
      ${c.status !== "draft" ? `<div class="toolbar"><input type="text" readonly value="${esc(link)}" class="grow" style="max-width:520px">
        <button class="btn small" id="ctCopy">Copy</button><a class="btn small" target="_blank" href="${esc(link)}">Open ↗</a>
        <button class="btn small" id="ctInsert">Insert in my reply</button></div>` : ""}
      <div class="toolbar">
        <button class="btn small" id="ctPdf">View / download PDF</button>
        ${["draft", "sent"].includes(c.status) ? `<button class="btn small" id="ctEdit">Edit in Deal terms ↑</button>` : ""}
        ${c.status === "draft" ? `<button class="btn small primary" id="ctSend">Sign &amp; get the promoter link</button>` : ""}
        ${c.status === "completed" ? `<button class="btn small" id="ctRemind">Send a deposit reminder</button><button class="btn small" id="ctReopen">Reopen for the promoter</button><button class="btn small primary" id="ctSigned">Signed + deposit received</button>` : ""}
        ${c.status === "signed" ? `<button class="btn small" id="ctUnsign">Undo "confirmed"</button>` : ""}
      </div>
      <div id="cmBox" style="margin-top:.8rem"></div>
      <div id="rmBox" style="margin-top:.8rem"></div>`}`;
  const reload = () => mountContract(box, b, a);
  if (!c) {
    if ($("#ctNew", box)) $("#ctNew", box).onclick = async () => {
      const bill = await getBilling(b.artist_id);
      if ((!bill || billPeople(bill).some((x) => !x.legal_name) || billAccounts(bill).some((x) => !(x.rib || x.iban))) &&
        !confirm("The artist's billing details (real name, RIB for TND or IBAN for international) are missing — the contract will show blanks. Fill them in Artists → Billing & contract. Continue anyway?")) return;
      if (!b.deal?.contract && !confirm("The deal terms have never been saved: the contract will use the values pre-filled from the request. Continue?")) return;
      const { d } = await dealData(b), { contract, ...neg } = { ...(b.deal || {}), contract: d };
      { const dec = (contract.declined || []).map((k) => ({ travel_mode: "transport", acc_mode: "accommodation", meal_mode: "meals" })[k]);
        if (dec.length && !confirm(`Still "No — not provided by the promoter": ${dec.join(", ")}. The contract will say it is paid by the artist. Continue?`)) return; }
      { const und = ["travel_mode", "acc_mode", "dressing_mode", "rec_mode", "sp_allowed"].filter((k) => Array.isArray(contract.decided) && !contract.decided.includes(k));
        if (und.length && !confirm(`Not decided yet in the Deal terms: ${und.map((k) => ({ travel_mode: "transport", acc_mode: "accommodation", dressing_mode: "dressing room", rec_mode: "recording", sp_allowed: "sponsors" })[k]).join(", ")}. The contract will use the default options. Continue?`)) return; }
      { const empty = [["guests", "guest list"], ["passes", "team passes"], ["drink_tickets", "drink tokens"]].filter(([k]) => b.deal?.contract?.[k] == null || b.deal?.contract?.[k] === "").map(([, l]) => l);
        if (empty.length && !confirm(`Not filled in the Deal terms: ${empty.join(", ")}. The contract will use the default numbers. Continue?`)) return; }
      if (!contract.meal_mode && !confirm("Meals are not chosen yet in the Deal terms: the contract will say the promoter provides one hot meal. Continue?")) return;
      const lang = contract.lang; delete contract.lang;
      if (!contract.fee_amount || !isFinite(+contract.fee_amount)) return toast("Enter the net fee in the Deal terms first.", "err");
      const { data: num } = await sb.rpc("floriqa_contract_number");
      const { error } = await sb.from("floriqa_contracts").insert({ booking_id: b.id, artist_id: b.artist_id, number: num, data: { ...contract, deal: neg }, billing: bill || {}, status: "draft", lang, created_by: user.id, commission_pct: contract.commission_pct === 10 ? 10 : 15,
        promoter: promoterOf(b) });
      if (error) return toast("Error: " + error.message, "err");
      toast("Draft contract created from the deal terms."); reload();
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
  if ($("#ctEdit", box)) $("#ctEdit", box).onclick = () => { const t = $("#dlForm"); if (t) { t.closest("details").open = true; t.scrollIntoView({ behavior: "smooth", block: "start" }); } };
  if ($("#ctSend", box)) $("#ctSend", box).onclick = async () => {
    await sb.from("floriqa_contracts").update({ status: "sent", agency_sign: { name: me.display_name || user.email, at: new Date().toISOString() }, updated_at: new Date().toISOString() }).eq("id", c.id);
    toast("Signed by the agency. Send the link to the promoter."); reload();
  };
  if ($("#ctCopy", box)) $("#ctCopy", box).onclick = () => Floriqa.copyText(link);
  if ($("#ctInsert", box)) $("#ctInsert", box).onclick = () => {
    const ta = $("#msgForm textarea[name=body]"); if (!ta) return;
    replyInsert(c.lang === "en"
      ? `Here is the contract for ${b.artist_name}: ${link}\nPlease complete your details, then download it, print it, initial every page, sign the last page and send it back scanned with the proof of payment, on the same page.`
      : `Voici le contrat pour ${b.artist_name} : ${link}\nMerci de compléter vos informations, puis de le télécharger, l'imprimer, parapher chaque page, signer la dernière et nous le renvoyer scanné avec la preuve de paiement, sur la même page.`);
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
  if ($("#ctSigned", box)) $("#ctSigned", box).onclick = (e) => activateFlow(e.currentTarget, b, c, a, async () => { if (typeof loadBookings === "function") { await loadBookings(); showBooking(b.id); } else reload(); });
  if ($("#ctUnsign", box)) $("#ctUnsign", box).onclick = async () => { await sb.from("floriqa_contracts").update({ status: "completed" }).eq("id", c.id); reload(); };
  if (["completed", "signed"].includes(c.status)) mountRoadmap($("#rmBox", box), c, reload);
  mountCommission($("#cmBox", box), c, b, reload);
}

// ---------- commission de l'artiste (facturée par MineBeat à l'artiste) ----------
// base = cachet net seul ; 15 % : due dès réception de l'avance du promoteur ; 10 % : due après l'événement, seulement s'il a eu lieu
const cmAddDays = (d, n) => { const x = new Date(String(d).slice(0, 10) + "T12:00:00"); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
const lastDay = (b) => (b?.event_days || []).slice().sort().pop() || null;
function commissionDue(c, b) {
  return new Date().toISOString().slice(0, 10); // 10 % comme 15 % : payée dès que l'artiste a reçu le paiement du promoteur, avant l'activation
}
function commissionInfo(c, b) {
  const pct = +c.commission_pct === 10 ? 10 : 15, fee = +c.data?.fee_amount || 0, cur = c.data?.fee_currency || "€";
  const amount = Math.round(fee * pct) / 100, due = c.commission_due || (c.status === "signed" ? commissionDue(c, b) : null);
  const advParts = Array.isArray(c.data?.commission_advance) ? c.data.commission_advance : [];
  const adv = Math.round(advParts.reduce((t, x) => t + (+x.amount || 0), 0) * 1000) / 1000, toPay = Math.max(0, Math.round((amount - adv) * 1000) / 1000);
  const today = new Date().toISOString().slice(0, 10);
  const late = c.commission_status === "pending" && due && today > cmAddDays(due, 10);
  const open = c.commission_status === "pending" && due && today >= due;
  return { pct, amount, cur, due, late, open, adv, advParts, toPay, covered: adv > 0 && toPay <= 0, label: FloriqaContract.money(amount, cur), payLabel: FloriqaContract.money(toPay, cur) };
}
function mountCommission(box, c, b, reload) {
  if (!box) return;
  // artiste via sa société : l'agence a tout encaissé ; elle garde sa commission et reverse le reste à la société, sur facture de celle-ci
  if (c.billing?.payee_kind === "company" && c.billing?.company_name) {
    const t = FloriqaContract.totals({ ...(c.data || {}), commission_pct: c.data?.commission_pct ?? c.commission_pct }, "en"), k = commissionInfo(c, b), M = (n) => FloriqaContract.money(n, t.cur);
    const owed = Math.round((t.artistTotal - k.amount) * 1000) / 1000, po = c.data?.payout || {};
    box.innerHTML = `<div style="font-size:.88rem;line-height:1.7;padding:.7rem .85rem;border-radius:10px;background:rgba(127,127,127,.08)">
      <b>Payment to the artist's company</b> — ${esc(c.billing.company_name)}<br>
      Artist's part received by the agency: <b>${M(t.artistTotal)}</b> − agency commission ${k.pct} % (${esc(k.label)}) = <b>${M(owed)}</b> to pay, against the company's invoice.<br>
      ${c.status !== "signed" ? `<span class="muted">Not due yet: the contract is not active.</span>` : po.paid_at ? `✓ Paid on ${fmtDay(po.paid_at)}${po.invoice ? ` · company invoice n° <b>${esc(po.invoice)}</b>` : ""}` : `<b>To pay</b> once the company's invoice is received.`}
      <div class="toolbar" style="margin-top:.4rem">${c.status === "signed" && !po.paid_at ? `<button class="btn small" id="poPaid">Mark as paid</button>` : po.paid_at ? `<button class="btn small" id="poUndo">Undo</button>` : ""}</div></div>`;
    const upd = async (payout) => { const { error } = await sb.from("floriqa_contracts").update({ data: { ...(c.data || {}), payout } }).eq("id", c.id); if (error) return toast("Error: " + error.message, "err"); reload(); };
    if ($("#poPaid", box)) $("#poPaid", box).onclick = async () => { const inv = await Floriqa.promptBox({ title: "✅ Paid to the artist's company", text: `${M(owed)} paid to ${esc(c.billing.company_name)}.`, label: "Company invoice number", placeholder: "e.g. F-2026-031", ok: "Mark as paid" });
      if (inv === null) return; upd({ paid_at: new Date().toISOString(), invoice: inv.trim() || null, amount: owed }); };
    if ($("#poUndo", box)) $("#poUndo", box).onclick = () => upd({});
    return;
  }
  const k = commissionInfo(c, b), st = c.commission_status || "pending";
  const when = "due as soon as the artist has received the promoter's payment — required to activate the contract";
  let line;
  if (st === "paid") line = `✓ Paid${c.commission_paid_at ? ` on ${fmtDay(c.commission_paid_at)}` : ""}${c.commission_invoice ? ` · MineBeat invoice n° <b>${esc(c.commission_invoice)}</b>` : ""}`;
  else if (st === "waived") line = `Not due${c.commission_note ? ` — ${esc(c.commission_note)}` : ""}`;
  else if (st === "refunded") line = `Refunded to the artist${c.commission_note ? ` — ${esc(c.commission_note)}` : ""}`;
  else if (c.status !== "signed") line = `<span class="muted">Not due yet (${when}).</span>`;
  else if (k.late) line = `<b style="color:#c0392b">⚠️ Unpaid more than 10 days after ${fmtDay(k.due)} — you may suspend your work for this artist until payment.</b>`;
  else if (k.open) line = `<b>To invoice and collect</b> — due since ${fmtDay(k.due)}`;
  else line = `Due on ${fmtDay(k.due)}`;
  // avance déduite (commission 10 % d'une date annulée)
  if (k.adv) line += `<br>Advance deducted: −${esc(FloriqaContract.money(k.adv, k.cur))} (${k.advParts.map((x) => `n° ${esc(x.from || "?")}`).join(", ")}) → <b>${k.covered ? "nothing left to pay" : `${esc(k.payLabel)} left to pay`}</b>.`;
  const cancelled = c.data?.cancelled_credit;
  if (cancelled) line += `<br>📌 Date cancelled — this ${esc(k.label)} commission is kept as an <b>advance on the artist's next booking</b>.`;
  box.innerHTML = `<div style="font-size:.88rem;line-height:1.7;padding:.7rem .85rem;border-radius:10px;background:rgba(127,127,127,.08)">
    <b>Artist commission</b> — ${k.pct} % of the net fee = <b>${esc(k.label)}</b> (${when}; invoiced by Société MineBeat to the artist)<br>${line}
    <div class="toolbar" style="margin-top:.4rem">
      ${st === "pending" ? `<button class="btn small" id="cmPaid">Mark as paid</button><button class="btn small" id="cmWaive">Not due</button>` : ""}
      ${st === "paid" ? `<button class="btn small" id="cmRefund">Refunded (illness / amicable)</button>` : ""}
      ${st === "paid" && k.pct === 10 && !cancelled ? `<button class="btn small" id="cmCredit" title="The date did not take place: the 10 % commission is not refunded, it becomes an advance on the artist's next booking">Date cancelled → advance on next booking</button>` : ""}
      ${cancelled ? `<button class="btn small" id="cmCreditUndo">Cancel the advance</button>` : ""}
      ${st === "pending" && k.adv ? `<button class="btn small" id="cmAdvUndo">Cancel the deduction</button>` : ""}
      <span data-advslot></span>
      ${st !== "pending" ? `<button class="btn small" id="cmUndo">Undo</button>` : ""}
    </div></div>`;
  const up = async (patch) => { const { error } = await sb.from("floriqa_contracts").update(patch).eq("id", c.id); if (error) return toast("Error: " + error.message, "err"); reload(); };
  if ($("#cmPaid", box)) $("#cmPaid", box).onclick = async () => {
    const inv = await Floriqa.promptBox({ title: "✅ Commission paid", text: "The artist has paid the agency commission.", label: "MineBeat invoice number (optional)", value: c.commission_invoice || "", placeholder: "e.g. MB-2026-014", ok: "Mark as paid" });
    if (inv === null) return;
    up({ commission_status: "paid", commission_paid_at: new Date().toISOString(), commission_invoice: inv.trim() || null, commission_due: k.due });
  };
  if ($("#cmWaive", box)) $("#cmWaive", box).onclick = async () => {
    const why = await Floriqa.promptBox({ title: "Commission not due", label: "Why is the commission not due?", placeholder: "e.g. event did not take place, artist's illness, amicable arrangement", ok: "Confirm" });
    if (why === null) return; up({ commission_status: "waived", commission_note: why.trim() || null });
  };
  if ($("#cmRefund", box)) $("#cmRefund", box).onclick = async () => {
    const why = await Floriqa.promptBox({ title: "Commission refunded", label: "Reason for the refund", placeholder: "e.g. artist's illness: the artist repaid the agency share returned to the promoter", ok: "Confirm" });
    if (why === null) return; up({ commission_status: "refunded", commission_note: why.trim() || null });
  };
  if ($("#cmUndo", box)) $("#cmUndo", box).onclick = () => up({ commission_status: "pending", commission_paid_at: null, commission_note: null });
  // avance : date annulée à 10 % → la commission payée devient une avance
  if ($("#cmCredit", box)) $("#cmCredit", box).onclick = async () => {
    const why = await Floriqa.promptBox({ title: "Date cancelled — advance", text: `The ${k.label} commission is not refunded: it becomes an advance, deducted from the commission of this artist's next booking(s). Any remainder is carried over.`, label: "Note (optional)", placeholder: "e.g. event cancelled by the promoter", ok: "Keep as advance" });
    if (why === null) return;
    const { data: cr, error } = await sb.from("floriqa_commission_credits").insert({ artist_id: c.artist_id, source_contract: c.id, source_number: c.number, amount: k.amount, remaining: k.amount, cur: k.cur, note: why.trim() || null }).select("id").single();
    if (error) return toast("Error: " + error.message, "err");
    up({ data: { ...(c.data || {}), cancelled_credit: cr.id } });
  };
  if ($("#cmCreditUndo", box)) $("#cmCreditUndo", box).onclick = async () => {
    const { data: cr } = await sb.from("floriqa_commission_credits").select("id,uses").eq("id", c.data.cancelled_credit).maybeSingle();
    if (cr && (cr.uses || []).length) return toast("This advance has already been deducted on another booking: cancel that deduction first.", "err");
    if (!confirm("Cancel this advance? It will no longer be deducted from the next bookings.")) return;
    if (cr) { const { error } = await sb.from("floriqa_commission_credits").delete().eq("id", cr.id); if (error) return toast("Error: " + error.message, "err"); }
    const d = { ...(c.data || {}) }; delete d.cancelled_credit; up({ data: d });
  };
  if ($("#cmAdvUndo", box)) $("#cmAdvUndo", box).onclick = async () => {
    if (!confirm("Cancel the deduction? The amount goes back to the artist's advance.")) return;
    const { error } = await sb.rpc("floriqa_credit_undo", { p_contract: c.id }); if (error) return toast("Error: " + error.message, "err"); reload();
  };
  // avances disponibles pour cet artiste (même devise) : proposer de les déduire
  if (st === "pending" && !k.adv && c.artist_id) (async () => {
    const { data: crs } = await sb.from("floriqa_commission_credits").select("remaining,cur,source_number").eq("artist_id", c.artist_id).eq("cur", k.cur).gt("remaining", 0).neq("source_contract", c.id);
    const tot = Math.round((crs || []).reduce((t, x) => t + (+x.remaining || 0), 0) * 1000) / 1000, slot = box.querySelector("[data-advslot]");
    if (!tot || !slot) return;
    const use = Math.min(tot, k.amount);
    slot.innerHTML = `<button class="btn small primary" id="cmAdv">Deduct the advance (${esc(FloriqaContract.money(tot, k.cur))} available)</button>`;
    $("#cmAdv", box).onclick = async () => {
      if (!confirm(`Deduct ${FloriqaContract.money(use, k.cur)} of advance from this ${k.label} commission?${tot > use ? `\n${FloriqaContract.money(tot - use, k.cur)} stays available for a later booking.` : ""}`)) return;
      const { error } = await sb.rpc("floriqa_credit_apply", { p_contract: c.id, p_amount: k.amount, p_cur: k.cur });
      if (error) return toast("Error: " + error.message, "err");
      toast(use >= k.amount ? "Commission fully covered by the advance." : `Advance deducted: ${FloriqaContract.money(k.amount - use, k.cur)} left to pay.`); reload();
    };
  })();
}

// ---------- vue d'ensemble des commissions ----------
async function renderCommissions(box, list) {
  box.innerHTML = `<h3>Artist commissions</h3><p class="muted">Loading…</p>`;
  const { data, error } = await sb.from("floriqa_contracts").select("id,booking_id,number,status,commission_pct,data,commission_status,commission_due,commission_paid_at,commission_invoice,commission_note").eq("status", "signed");
  if (error) { box.innerHTML = `<h3>Artist commissions</h3><p class="muted">Error: ${esc(error.message)}</p>`; return; }
  const bk = Object.fromEntries((list || []).map((b) => [b.id, b]));
  const rows = (data || []).map((c) => ({ c, b: bk[c.booking_id] || {}, k: commissionInfo(c, bk[c.booking_id]) }));
  const order = (r) => r.c.commission_status !== "pending" ? 3 : r.k.late ? 0 : r.k.open ? 1 : 2;
  rows.sort((x, y) => order(x) - order(y) || String(x.k.due || "").localeCompare(String(y.k.due || "")));
  const tot = {}; rows.filter((r) => r.c.commission_status === "pending").forEach((r) => tot[r.k.cur] = (tot[r.k.cur] || 0) + r.k.amount);
  const stTxt = (r) => r.c.commission_status === "paid" ? `<span class="badge accepted">paid</span>` : r.c.commission_status === "waived" ? `<span class="badge">not due</span>`
    : r.c.commission_status === "refunded" ? `<span class="badge">refunded</span>` : r.k.late ? `<span class="badge declined">late &gt; 10 days</span>` : r.k.open ? `<span class="badge new">to collect</span>` : `<span class="badge in_progress">upcoming</span>`;
  box.innerHTML = `<h3 style="margin-bottom:.3rem">Artist commissions</h3>
    <p class="muted" style="margin-bottom:.6rem">Confirmed bookings only. 15 %: due once the promoter's deposit is received · 10 %: due after the event · computed on the net fee only.
    ${Object.keys(tot).length ? `Still to collect: <b>${Object.entries(tot).map(([cur, n]) => esc(FloriqaContract.money(n, cur))).join(" + ")}</b>` : ""}</p>
    ${rows.length ? rows.map((r) => `<div class="list-item" data-cm="${r.c.booking_id}" style="cursor:pointer;display:flex;justify-content:space-between;gap:.6rem;align-items:center">
      <div><b>${esc(r.b.artist_name || "")}</b> · ${esc(r.b.event || "")} <span class="muted">· contract ${r.k.pct} % · n° ${esc(r.c.number)}</span>
        <div class="muted">${esc(r.k.label)}${r.k.due ? ` · due ${fmtDay(r.k.due)}` : ""}${r.c.commission_invoice ? ` · invoice ${esc(r.c.commission_invoice)}` : ""}</div></div>${stTxt(r)}</div>`).join("")
    : `<p class="muted">No confirmed booking yet.</p>`}`;
  $$("[data-cm]", box).forEach((x) => x.onclick = () => showBooking(x.dataset.cm));
  // avances (commissions 10 % de dates annulées) : ce qui reste et où elles ont été déduites
  const { data: crs } = await sb.from("floriqa_commission_credits").select("id,artist_id,source_number,amount,remaining,cur,note,uses,created_at,floriqa_artists(name)").order("created_at", { ascending: false });
  if (crs?.length) {
    const left = {}; crs.forEach((x) => { if (+x.remaining > 0) left[x.cur] = (left[x.cur] || 0) + +x.remaining; });
    const sec = document.createElement("div");
    sec.innerHTML = `<h3 style="margin:1.2rem 0 .3rem">Advances on next bookings</h3>
      <p class="muted" style="margin-bottom:.6rem">10 % commissions of dates that did not take place: not refunded, deducted from the artist's next commissions (the remainder is carried over).
      ${Object.keys(left).length ? `Still available: <b>${Object.entries(left).map(([cur, n]) => esc(FloriqaContract.money(n, cur))).join(" + ")}</b>` : "All used."}</p>
      ${crs.map((x) => `<div class="list-item" style="display:flex;justify-content:space-between;gap:.6rem;align-items:center">
        <div><b>${esc(x.floriqa_artists?.name || "")}</b> <span class="muted">· from contract n° ${esc(x.source_number || "?")} · ${fmtDay(x.created_at)}${x.note ? ` · ${esc(x.note)}` : ""}</span>
          <div class="muted">${esc(FloriqaContract.money(+x.amount, x.cur))} advance${(x.uses || []).length ? ` · deducted: ${x.uses.map((u) => `${esc(FloriqaContract.money(+u.amount, x.cur))} on n° ${esc(u.number || "?")}`).join(", ")}` : " · not used yet"}</div></div>
        ${+x.remaining > 0 ? `<span class="badge new">${esc(FloriqaContract.money(+x.remaining, x.cur))} left</span>` : `<span class="badge accepted">used</span>`}</div>`).join("")}`;
    box.appendChild(sec);
  }
}

// ---------- feuille de route (logistique, hors contrat) ----------
const RM_FIELDS = [["arrival", "Artist arrival (time / flight)"], ["pickup", "Pick-up / driver (name, phone)"], ["hotel", "Hotel (name, address, check-in)"],
  ["soundcheck", "Soundcheck"], ["set", "Set time (confirmed)"], ["loge", "Dressing room"], ["liaison", "Liaison on site (name, phone)"], ["guests", "Guest list contact / deadline"], ["notes", "Notes"]];
function mountRoadmap(box, c, reload, b) {
  const r = c.roadmap || {}, pr = r.promoter || {}, mg = r.manager || {};
  box.innerHTML = `<details open class="rm-block"><summary style="cursor:pointer"><h3 style="display:inline;margin:0">Roadmap (day-of logistics)</h3> <span class="muted">— shown to the artist and their team in their panel</span></summary>
    <div id="rmTravel"></div>
    </details>`;
  if (b) mountTravel($("#rmTravel", box), b, c);
  // (les champs « ta partie » / partie du promoteur ont été retirés : ces infos iront ailleurs)
}

// ---------- feuille de route : transport international (selon ce que dit le contrat) ----------
// les billets sont fournis par le promoteur (il les achète) ou par l'artiste (budget payé par le promoteur, ou ses propres moyens) ;
// prêt quand le trajet est complet dans les deux sens (escales réglées) et validé par Floriqa ; budget : d'abord la preuve de paiement
// ---------- feuille de route : départ → points d'arrivée (hôtel, festival…) → arrivée, avec un trajet entre chaque point ----------
const RT_PT = { hotel: ["🏨", "Hotel"], venue: ["🎧", "Festival / venue"], restaurant: ["🍽️", "Restaurant"], airport: ["✈️", "Airport"], station: ["🚉", "Train / bus station"], port: ["⛴️", "Port"], other: ["📍", "Other place"], dressing: ["🚪", "Dressing room"] };
const RT_MEANS = { plane: "✈️ Plane", train: "🚆 Train", car: "🚗 Car", bus: "🚌 Bus", boat: "⛴️ Boat", transfer: "🚐 Transfer / shuttle", taxi: "🚕 Taxi", walk: "🚶 On foot" };
const RT_BY = { promoter: "Promoter", artist: "Artist", floriqa: "Floriqa" };
const rtWhen = (x) => [x.date ? new Date(x.date + "T12:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : "", x.time || ""].filter(Boolean).join(" · ");
// points de la roadmap avec le lieu de l'événement : toujours là (fin par défaut) ; un hôtel coché « l'événement a lieu ici » en tient lieu
const rtList = (r) => { let pts = [...(r.points || [])]; if (pts.some((x) => x.event_here)) pts = pts.filter((x) => x.id !== "event"); if (!pts.some((x) => x.id === "event" || x.event_here)) pts.push({ id: "event", kind: "event" }); return pts; };
// justifié = relié par des trajets : départ → … → événement, et événement → … → arrivée
const rtChains = (r) => { const list = rtList(r), trips = r.trips || {}, E = list.findIndex((x) => x.id === "event" || x.event_here);
  const keyBefore = (i) => i ? list[i - 1].id : "start";
  const toEv = [...Array(E + 1).keys()].every((i) => !!trips[keyBefore(i)]);
  const toEnd = list.slice(E).every((x) => !!trips[x.id]);
  return { list, E, keyBefore, toEv, toEnd }; };
// arrivée d'un point : celle du transport qui y mène, sinon son jour
const rtArrOf = (r, list, i) => { const t = (r.trips || {})[i ? list[i - 1].id : "start"], p = list[i];
  if (p.time && !p.via) return { date: p.date || "", time: p.time, via: false };
  return t && t.arr ? { date: t.arr_date || t.date, time: t.arr, via: true } : { date: p.date || "", time: "", via: false }; };
// pastille d'horaire à droite des cartes : grande heure, petit jour, étiquette
const rtTimeBadge = (lbl, time, date, sub, cls = "") => time || date ? `<div class="rt-time ${cls}"><small>${lbl}</small><b>${esc(time || "—")}</b>${date ? `<span>${esc(rtWhen({ date }))}</span>` : ""}${sub ? `<em>${sub}</em>` : ""}</div>` : "";
function roadHtml(r, ev, ends, phase = "points") { const P = phase === "points";
  const { list: points, E, keyBefore, toEv, toEnd } = rtChains(r), trips = r.trips || {};
  // nom court d'un point (pour « A → B »)
  const nm = (p) => !p ? "" : p.id === "event" ? (ev.venue || ev.name || "Event venue") : (p.name || p.city || (RT_PT[p.kind] || RT_PT.other)[1]);
  const after = (key) => { const i = key === "start" ? 0 : points.findIndex((x) => x.id === key) + 1; return i < points.length ? nm(points[i]) : ends.end || "Arrival"; };
  const before = (key) => key === "start" ? ends.start || "Departure" : nm(points.find((x) => x.id === key));
  // transport = ce qui relie le point au-dessus au point en dessous
  const gap = (key) => { const t = trips[key], A = before(key), B = after(key);
    const tw = t && rtWait(t, "transport"), tv = t && rtNeedsDoc(t, "transport") && t.doc;
    const trip = t ? `<div class="rt-trip ${tw ? "wait" : ""}"><div class="grow"><div class="rt-link">${esc(A)} <span>→</span> ${esc(B)}</div><b>${RT_MEANS[t.means] || "🧭 Transport"}</b>${t.ref ? ` · ${esc(t.ref)}` : ""}
        <div class="muted">${[t.arr ? `arrives ${t.arr_date && t.arr_date !== t.date ? `${rtWhen({ date: t.arr_date })} ` : ""}${esc(t.arr)}` : "", t.by ? `booked by ${RT_BY[t.by]}` : ""].filter(Boolean).join(" · ")}</div>
        ${tw ? `<div class="rt-wait-txt">🎫 Waiting for the promoter's ticket — attach it from the booking files (✎)</div>` : tv ? `<div class="rt-ok-txt">🎫 Ticket attached</div>` : ""}
        ${t.note ? `<div class="muted">${esc(t.note)}</div>` : ""}</div>
        ${rtTimeBadge("Departs", t.dep, t.date, t.arr ? `→ ${esc(t.arr)}` : "", "dep")}
        <span class="rt-trip-acts"><button class="pg-x inline ${tw ? "rt-att-need" : ""}" type="button" data-attach="trip:${key}" title="${t.doc ? "Replace the ticket (upload from the computer)" : "Upload the ticket from the computer"}">📎</button><button class="pg-x inline" type="button" data-trip="${key}" data-from="${esc(A)}" data-to="${esc(B)}" title="Edit">✎</button><button class="pg-x inline" type="button" data-deltrip="${key}" title="Remove">🗑</button></span></div>`
      : `<button class="btn small" type="button" data-trip="${key}" data-from="${esc(A)}" data-to="${esc(B)}" title="${esc(`${A} → ${B}`)}">🧭 Add transport <span class="muted">· ${esc(A)} → ${esc(B)}</span></button>`;
    // le moyen de transport posé sur le pointillé
    const ico = t ? (RT_MEANS[t.means] || "🧭").split(" ")[0] : "";
    const dm = t ? (t.dur ?? rtDur(t.date, t.dep, t.arr_date || t.date, t.arr, !t.arr_date || t.arr_date === t.date).min) : null;
    // 1re phase : on pose les points d'arrivée ; 2e phase : on les relie par des transports
    // déjà relié par un transport : on montre le moyen et la durée sur le pointillé, et on ne peut plus insérer de point ici (ça casserait le transport)
    if (P) return t ? `<div class="rt-mid has-trip linked rt-mid-ro ${tw ? "waiting" : ""}" data-gototrip="${key}" title="Open this transport"><span class="rt-line-ico" title="${esc(RT_MEANS[t.means] || "")}">${ico || "🧭"}${dm ? `<small class="rt-line-dur">${rtDurTxt(dm)}</small>` : ""}</span><span class="muted rt-mid-txt">${esc(RT_MEANS[t.means] || "Transport")}${dm ? ` · ${rtDurTxt(dm)}` : ""}</span><button class="btn small rt-add-mid" type="button" data-addpt="${key}">📍 Add arrival point</button></div>`
      : `<div class="rt-mid"><button class="btn small" type="button" data-addpt="${key}">📍 Add arrival point</button></div>`;
    return `<div class="rt-mid ${t ? `has-trip linked ${tw ? "waiting" : ""}` : "unlinked"}">${ico ? `<span class="rt-line-ico" title="${esc(RT_MEANS[t.means] || "")}">${ico}${dm ? `<small class="rt-line-dur">${rtDurTxt(dm)}</small>` : ""}</span>` : ""}${trip}</div>`; };
  return gap("start") + points.map((p, i) => {
    // l'événement est vert dès qu'un transport y arrive et qu'un autre en repart
    const inE = !!trips[keyBefore(i)], outE = !!trips[p.id];
    if (p.id === "event") return `<div class="rt-pt rt-ev ${P ? (inE && outE ? "ok" : "") : inE && outE ? "ok" : "todo"}"><span class="rt-pt-ico">🎧${ev.cc ? `<span class="rt-pt-flag" title="${esc(countryName(ev.cc, "en"))}">${Floriqa.flag(ev.cc)}</span>` : ""}</span><div class="grow"><span class="rt-ev-tag">★ The event</span><br><b>${esc(ev.name || "Event")}</b> <span class="muted">· Event venue</span>
        <div class="muted">${[ev.venue, ev.address, [ev.city, ev.country].filter(Boolean).join(", "), ev.days].filter(Boolean).map(esc).join(" · ")}</div>
        ${window.rtArriveBy ? `<div class="rt-by">⏱️ At the venue by <b>${esc(rtWhen({ date: window.rtArriveBy.slice(0, 10) }))} ${esc(window.rtArriveBy.slice(11, 16))}</b> <span class="muted">(contract)</span></div>` : ""}
        ${P ? "" : `<div class="rt-why">${inE && outE ? "✓ Linked: a transport arrives here and another one leaves" : !inE && !outE ? "Not linked yet: add the transport that brings the artist here and the one that leaves" : !inE ? "Missing: the transport that brings the artist here" : "Missing: the transport that leaves after the set"}</div>`}</div>
      ${window.rtArriveBy ? rtTimeBadge("At the venue by", window.rtArriveBy.slice(11, 16), window.rtArriveBy.slice(0, 10), "", "ev") : ""}
      <span class="rt-pt-acts">${!P ? "" : i ? `<button class="pg-x inline" type="button" data-mvpt="${p.id}:-1" title="Move up">↑</button>` : ""}${i < points.length - 1 ? `<button class="pg-x inline" type="button" data-mvpt="${p.id}:1" title="Move down">↓</button>` : ""}</span></div>${gap(p.id)}`;
    // vert seulement quand un transport y arrive ET qu'un autre en repart
    const T = RT_PT[p.kind] || RT_PT.other, ok = !!trips[keyBefore(i)] && !!trips[p.id];
    const pwt = rtWait(p, rtPayKey(p.kind));
    return `<div class="rt-pt ${pwt ? "wait" : P ? (ok ? "ok" : "") : ok ? "ok" : "todo"} ${p.event_here ? "rt-ev" : ""}"><span class="rt-pt-ico">${T[0]}${p.cc ? `<span class="rt-pt-flag" title="${esc(countryName(p.cc, "en"))}">${Floriqa.flag(p.cc)}</span>` : ""}</span><div class="grow"><b>${esc(p.name || T[1])}</b> <span class="muted">· ${T[1]}${p.event_here ? " + 🎧 venue (the event takes place here)" : ""}</span>
        <div class="muted">${[p.address || p.city, rtBy(p, rtPayKey(p.kind)) ? `paid by ${RT_BY[rtBy(p, rtPayKey(p.kind))]}${p.by ? "" : " (contract)"}` : ""].filter(Boolean).map(esc).join(" · ")}${pwt ? `<div class="rt-wait-txt">🎫 Waiting for the promoter's voucher — attach it from the booking files (✎)</div>` : rtNeedsDoc(p, rtPayKey(p.kind)) ? `<div class="rt-ok-txt">🎫 Voucher attached</div>` : ""}</div>${p.note ? `<div class="muted">${esc(p.note)}</div>` : ""}</div>
      ${(() => { const a = rtArrOf(r, points, i); return rtTimeBadge(a.via ? "Arrives" : "Be there", a.time, a.date, p.until ? `until ${esc(rtWhen({ date: p.until }))}` : ""); })()}
      <span class="rt-pt-acts">${P && i ? `<button class="pg-x inline" type="button" data-mvpt="${p.id}:-1" title="Move up">↑</button>` : ""}${P && i < points.length - 1 ? `<button class="pg-x inline" type="button" data-mvpt="${p.id}:1" title="Move down">↓</button>` : ""}
        ${rtPayKey(p.kind) ? `<button class="pg-x inline ${pwt ? "rt-att-need" : ""}" type="button" data-attach="pt:${p.id}" title="${p.doc ? "Replace the voucher (upload from the computer)" : "Upload the voucher from the computer"}">📎</button>` : ""}<button class="pg-x inline" type="button" data-editpt="${p.id}" title="Edit">✎</button>${P ? `<button class="pg-x inline" type="button" data-delpt="${p.id}" title="Remove">🗑</button>` : ""}</span></div>${gap(p.id)}`; }).join("");
}
// rappel de ce que dit le contrat, en haut des fenêtres (transport ; hébergement et hospitalité)
const rtContract = (keys) => { const R = (window.rtRights || []).filter(([, t]) => !keys || keys.includes(t)); return R.length ? `<div class="rt-contract"><div class="rt-contract-h">📜 The contract says</div>${R.map(([ic, t, v]) => `<div><b>${ic} ${t}</b> — ${esc(v)}</div>`).join("")}</div>` : ""; };
// documents du booking (billets, réservations…) consultables depuis les fenêtres de la roadmap ; les billets d'abord
const rtDocsHtml = () => { const D = window.rtDocs || []; if (!D.length) return "";
  const order = ["travel", "accommodation"], cats = Object.fromEntries(Floriqa.DOC_CATS || []);
  const list = D.slice().sort((a, b) => (order.indexOf(a.category) + 1 || 9) - (order.indexOf(b.category) + 1 || 9));
  return `<details class="rt-docs" ${D.some((x) => order.includes(x.category)) ? "open" : ""}><summary>📁 Booking files <span class="muted">(${D.length}) — click to view a ticket and check its times</span></summary>
    <div class="rt-docs-l">${list.map((x) => `<a href="#" data-rtdoc="${esc(x.path)}" data-name="${esc(x.name || x.path.split("/").pop() || "document.pdf")}" title="Open"><b>${esc(x.title || x.name || "Document")}</b><span>${esc(cats[x.category] || "")}</span></a>`).join("")}</div></details>`; };
// qui paie une étape, selon le contrat : transport (billets ou budget), hôtel (réservé ou budget), restaurant (repas fournis ou budget)
// window.rtPay = { transport | hotel | restaurant : { mode: "tickets" | "budget" | "provided" | "own", amount } } (rempli par mountTravel)
const rtPayKey = (kind) => kind === "trip" ? "transport" : kind === "hotel" ? "hotel" : kind === "restaurant" ? "restaurant" : "";
// qui paie : choisi sur l'étape, sinon ce que dit le contrat (le promoteur s'il couvre ce poste)
const rtBy = (st, key) => st?.by || (["tickets", "budget", "provided"].includes((window.rtPay || {})[key]?.mode) ? "promoter" : "");
const rtNeedsDoc = (st, key) => !!st && rtBy(st, key) === "promoter" && (window.rtPay || {})[key]?.mode === "tickets";
const rtWait = (st, key) => rtNeedsDoc(st, key) && !st.doc;
const rtDocSel = (doc, ph) => { const D = (window.rtDocs || []).slice().sort((a, b) => (["travel", "accommodation"].indexOf(a.category) + 1 || 9) - (["travel", "accommodation"].indexOf(b.category) + 1 || 9));
  return `<div class="rt-doc-pick"><select name="doc" data-fq="list" data-fq-ph="📁 ${esc(ph.replace(/[—-]/g, "").trim())}" data-fq-search="Search a document…"><option value="" ${doc ? "" : "selected"}>📁 ${esc(ph.replace(/[—-]/g, "").trim())}</option>${D.map((x) => `<option value="${esc(x.path)}" ${doc === x.path ? "selected" : ""}>${esc(x.title || x.name || x.path.split("/").pop())}</option>`).join("")}</select>
    <label class="btn small rt-doc-up" title="The file is also saved in the booking files">⬆️ Upload from my computer<input type="file" data-docup hidden accept=".pdf,.png,.jpg,.jpeg,.heic,.webp"></label></div>`; };
const rtPayHtml = (key, by, doc) => { const R = (window.rtPay || {})[key]; if (!R) return "";
  const what = key === "transport" ? "transport" : key === "hotel" ? "accommodation" : "meals";
  if (by === "promoter") {
    if (R.mode === "budget") return `<div class="rt-pay ok">💰 <b>Covered by the promoter's budget</b> — the contract gives a ${what} budget${R.amount ? ` of ${esc(R.amount)}` : ""}: choosing Promoter means this step is paid from that budget, already granted.<div class="rt-pay-att">📎 Ticket / booking for this step (optional — added in the roadmap annexes):${rtDocSel(doc, "— No document —")}</div></div>`;
    if (R.mode === "tickets") { const D = (window.rtDocs || []).slice().sort((a, b) => (["travel", "accommodation"].indexOf(a.category) + 1 || 9) - (["travel", "accommodation"].indexOf(b.category) + 1 || 9));
      return `<div class="rt-pay ${doc ? "ok" : "wait"}">🎫 <b>The promoter ${key === "transport" ? "sends the tickets" : "books it and sends the voucher"}</b> (contract). Attach the ${key === "transport" ? "ticket" : "voucher / booking"} from the booking files${doc ? "" : " — until then this step stays yellow"}:
        ${rtDocSel(doc, "— Choose from the booking files —")}
        <small>Received by e-mail and saved in the booking files? Choose it in the list. Otherwise upload it: it's added to the booking files too.</small></div>`; }
    if (R.mode === "provided") return `<div class="rt-pay ok">🍽️ <b>Provided by the promoter</b> (contract).</div>`;
    return `<div class="rt-pay warn">⚠️ In the contract the promoter doesn't cover the ${what}. Choose Promoter only if it was agreed by e-mail.</div>`; }
  const c = R.mode === "budget" ? `the promoter gives a ${what} budget${R.amount ? ` of ${esc(R.amount)}` : ""}` : R.mode === "tickets" ? `the promoter ${key === "transport" ? "sends the tickets" : "books it"}` : R.mode === "provided" ? "the promoter provides the meals" : `the ${what} is not covered by the promoter`;
  return by ? `<div class="rt-pay">📜 Contract: ${c}. Some steps can still be done by the artist or Floriqa — check your e-mails.
      <div class="rt-pay-att">📎 Ticket / booking for this step (optional — added in the roadmap annexes):${rtDocSel(doc, "— No document —")}</div></div>` : `<div class="rt-pay">📜 Contract: ${c}.</div>`; };
// la boîte « qui paie » se met à jour quand on change de choix
const rtPayWire = (w, key, st) => { const sel = w.querySelector("select[name=by]"), box = w.querySelector("[data-paybox]"); if (!sel || !box) return;
  let doc = st?.doc || ""; const draw = () => { box.innerHTML = rtPayHtml(key, sel.value, doc); const ds = box.querySelector("[name=doc]"); if (ds) ds.onchange = () => { doc = ds.value; draw(); };
    // téléversé depuis l'ordinateur : rangé dans les booking files, puis choisi pour cette étape
    const up = box.querySelector("[data-docup]"); if (up) up.onchange = async () => { const f = [...up.files]; if (!f.length || !window.rtBookingId) return;
      await Floriqa.uploadDocs(window.rtBookingId, f, { category: key === "transport" ? "travel" : key === "hotel" ? "accommodation" : undefined });
      const nd = (Floriqa.uploadDocs.last || []).at(-1); if (nd) { (window.rtDocs ||= []).unshift(nd); doc = nd.path; draw(); } }; };
  sel.addEventListener("change", draw);
  // pas encore choisi : on part de ce que dit le contrat
  if (!sel.value && ["tickets", "budget", "provided"].includes((window.rtPay || {})[key]?.mode)) w.querySelector('[data-tiles="by"] [data-v="promoter"]')?.click();
  draw(); };
const rtDialog = (title, body, read, top = "") => new Promise((resolve) => {
  const w = document.createElement("div"); w.className = "confirm-overlay";
  w.innerHTML = `<div class="card confirm-box rt-box"><div class="rt-box-h"><h3>${title}</h3><button type="button" class="rt-x" data-no title="Close">✕</button></div>${top}${(window.rtAfterEv ? (window.rtNextKnown || "") + (window.rtPerfNext || "") : window.rtPerfNote) || ""}<div class="rt-dlg">${body}</div>
    ${rtDocsHtml()}
    <div class="rt-box-f"><button class="btn" data-no>Cancel</button><button class="btn primary" data-ok>Save</button></div></div>`;
  document.body.appendChild(w);
  const close = (v) => { w.remove(); resolve(v); };
  w.querySelectorAll("[data-no]").forEach((x) => x.onclick = () => close(null));
  // aperçu dans la page, par-dessus la fenêtre (‹ › pour passer d'un document à l'autre, Échap pour revenir)
  w.querySelectorAll("[data-rtdoc]").forEach((x) => x.onclick = (e) => { e.preventDefault();
    const links = [...w.querySelectorAll("[data-rtdoc]")], items = links.map((l) => ({ name: l.dataset.name || "document.pdf", path: l.dataset.rtdoc }));
    Floriqa.previewList(items, links.indexOf(x), async (it) => { const st = sb.storage.from("floriqa-contracts");
      const [{ data: a }, { data: b }] = await Promise.all([st.createSignedUrl(it.path, 600), st.createSignedUrl(it.path, 600, { download: it.name })]);
      return { url: a?.signedUrl, download: b?.signedUrl }; }); });
  w.querySelector("[data-ok]").onclick = () => { const v = read(w); if (v) close(v); };
  // tuiles (choix en cases) : elles remplissent la liste cachée du même nom
  w.querySelectorAll("[data-tiles]").forEach((g) => g.querySelectorAll("[data-v]").forEach((bt) => bt.onclick = () => {
    const sel = w.querySelector(`select[name=${g.dataset.tiles}]`); sel.value = bt.dataset.v; g.querySelectorAll("[data-v]").forEach((x) => x.classList.toggle("on", x === bt)); sel.dispatchEvent(new Event("change")); }));
  setTimeout(() => w.querySelector("input, select")?.focus(), 30);
});
// point d'arrivée : type, puis le pays ; un aéroport se choisit dans la liste des aéroports du pays, les autres lieux : ville + nom + adresse
// ref = où se trouve l'artiste juste avant ce point (départ ou point précédent) : les aéroports sont classés du plus proche au plus loin
// retour à l'hôtel : le dernier hôtel avant l'endroit où l'on ajoute, tant qu'on n'a pas pris l'avion ni changé de pays depuis
// aéroport, gare, port : par paire (départ → arrivée du même type) ; le point ajouté à « at » ferme-t-il une paire ouverte juste avant ?
const RT_PAIR = ["airport", "station", "port"];
const rtClosesPair = (list, at, kind) => { let open = null;
  for (let i = 0; i < at; i++) { const p = list[i]; open = RT_PAIR.includes(p.kind) ? (open && open.kind === p.kind ? null : p) : null; }
  return !!open && open.kind === kind && open === list[at - 1]; };
// index du lieu de l'événement dans la liste des points
const rtEvIdx = (list) => list.findIndex((x) => x.id === "event" || x.event_here);
const rtBackHotel = (r, list, at, kind = "hotel") => { const tr = r.trips || {}, X = list[at - 1]; if (!X) return null;
  for (let h = at - 1; h >= 0; h--) { const H = list[h];
    if (h < at - 1 && tr[H.id]?.means === "plane") return null;
    if (H.kind !== kind) continue;
    if (h === at - 1) return null;
    const here = X.id === "event" ? window.rtEventCc || H.cc : X.cc || H.cc;
    return here === H.cc ? H : null; }
  return null; };
const pointDialog = (p, ref, bnd, back) => { p = p || {}; ref = ref || {}; bnd = bnd || { min: "", max: "" };
  const ccOpts = (v) => `<option value="">— Country —</option>${COUNTRIES.map((x) => `<option value="${x.c}" ${v === x.c ? "selected" : ""}>${Floriqa.flag(x.c)} ${esc(x.en)}</option>`).join("")}`;
  const pr = rtDialog(p.id ? "✎ Arrival point" : p._pair ? `${(RT_PT[p.kind] || RT_PT.other)[0]} The other end: where it arrives` : "📍 Add an arrival point",
    `${(back || []).map((x, i) => `<button type="button" class="rt-back" data-back="${i}"><span>${x.kind === "airport" ? "✈️" : "↩"}</span><span class="grow"><b>Back to ${esc(x.name || (RT_PT[x.kind] || RT_PT.other)[1])}</b><small>Shortcut — or choose another place below</small></span></button>`).join("")}
    <div class="rt-sec">Type of place</div>
    <select name="kind" hidden>${Object.entries(RT_PT).map(([k, [i, l]]) => `<option value="${k}" ${(p.kind || "hotel") === k ? "selected" : ""}>${i} ${l}</option>`).join("")}</select>
    ${p._pair ? `<p class="rt-pairnote">${(RT_PT[p.kind] || RT_PT.other)[0]} ${p.kind === "airport" ? "An airport always goes in pairs: now choose the airport where the flight lands." : p.kind === "port" ? "A port always goes in pairs: now choose the port where the boat arrives." : "A station always goes in pairs: now choose the station where the train or bus arrives."}</p>` : ""}
    <div class="rt-kinds">${Object.entries(RT_PT).map(([k, [i, l]]) => { const off = (p._pair && k !== p.kind) || (k === "dressing" && !window.rtDressing && p.kind !== "dressing");
      return `<button type="button" data-kind="${k}" class="${(p.kind || "hotel") === k ? "on" : ""}" ${off ? `disabled title="No dressing room in the contract"` : ""}><span>${i}</span>${l}${off ? `<small class="rt-tile-warn">not in the contract</small>` : ""}</button>`; }).join("")}</div>
    <div class="rt-sec">Where</div>
    <label class="field"><span>Country</span><select name="cc">${ccOpts(p.cc || ref.cc || "")}</select></label>
    <label class="field" data-only="airport"><span>Airport</span><select name="iata" data-fq="list" data-fq-ph="Choose the country first" data-fq-search="Search an airport, a city or a code…"><option value=""></option></select></label>
    <label class="field" data-not="airport"><span>City</span><input type="text" name="city" list="rtpc-list" value="${esc(p.city || "")}" placeholder="City"><datalist id="rtpc-list"></datalist></label>
    <label class="field" data-not="airport"><span>Name</span><input type="text" name="name" value="${esc(p.kind === "airport" ? "" : p.name || "")}" placeholder="e.g. Hotel Lumière, Sunwaves festival, Tunis train station"></label>
    <label class="field" data-not="airport"><span>Address</span><input type="text" name="address" value="${esc(p.kind === "airport" ? "" : p.address || "")}"></label>
    <div class="rt-sec">Booked and paid by</div>
    <select name="by" hidden><option value=""></option>${Object.keys(RT_BY).map((k) => `<option value="${k}" ${p.by === k ? "selected" : ""}></option>`).join("")}</select>
    <div class="rt-kinds" data-tiles="by">${[["promoter", "Promoter", "🤝"], ["artist", "Artist", "🎧"], ["floriqa", "Floriqa", "🌸"]].map(([k, l, ic]) => `<button type="button" data-v="${k}" class="${p.by === k ? "on" : ""}"><span>${ic}</span>${l}</button>`).join("")}</div>
    <div data-paybox></div>
    <div class="rt-sec">When</div>${rtBoundsNote(bnd)}
    <div class="row2"><label class="field"><span>Arrival day</span><input type="date" name="date" value="${esc(p.date || "")}"></label>
    <label class="field"><span>Be there at</span><input type="time" name="time" value="${esc(p.via ? "" : p.time || "")}"></label></div>
    <p class="rt-hint">✱ Every field is required.</p>
    <label class="field" data-only="hotel"><span>Until (check-out day)</span><input type="date" name="until" value="${esc(p.until || "")}"></label>
    <label class="rt-opt" data-only="hotel"><input type="checkbox" name="event_here" ${p.event_here ? "checked" : ""}><span><b>🎧 The event takes place here too</b><small>The hotel and the venue are the same place</small></span></label>
    <!-- notes : à venir -->`,
    (w) => { const g = (n) => (w.querySelector(`[name=${n}]`)?.value || "").trim(), kind = g("kind"), cc = g("cc");
      if (!cc) { toast("Choose the country first.", "err"); return null; }
      const v = { kind, cc, date: g("date"), time: g("time") || (p.via ? p.time || "" : ""), via: !g("time") && !!p.via, until: kind === "hotel" ? g("until") : "", note: p.note || "", event_here: kind === "hotel" && w.querySelector("[name=event_here]").checked };
      if (kind === "airport") { const a = (w._ap || []).find((x) => x[0] === g("iata")); if (!a) { toast("Choose the airport in the list.", "err"); return null; }
        Object.assign(v, { iata: a[0], name: `${a[1]} (${a[0]})`, city: a[2], address: [a[2], countryName(cc, "en")].filter(Boolean).join(", ") }); }
      else { Object.assign(v, { iata: "", city: g("city"), name: g("name"), address: g("address") });
        if (!v.name && !v.city) { toast("Give at least the city or a name.", "err"); return null; } }
      // tout est obligatoire
      if (kind !== "airport" && !v.city) { toast("Fill in the city.", "err"); return null; }
      if (kind !== "airport" && !v.name) { toast("Fill in the name.", "err"); return null; }
      if (kind !== "airport" && !v.address) { toast("Fill in the address.", "err"); return null; }
      v.by = g("by"); if (!v.by) { toast("Choose who books and pays: promoter, artist or Floriqa.", "err"); return null; }
      v.doc = g("doc");
      if (!v.date) { toast("Choose the arrival day.", "err"); return null; }
      if (!g("time")) { toast("Choose the time to be there.", "err"); return null; }
      if (kind === "hotel" && !v.until) { toast("Choose the check-out day.", "err"); return null; }
      if (w._backId) v.back_to = w._backId;
      if (v.until && v.date && v.until < v.date) { toast("The check-out day is before the arrival day.", "err"); return null; }
      if (!rtInBounds(rtDT(v.date, v.time), bnd)) { toast("This arrival doesn't fit the roadmap: it must come after the previous step and before the next one.", "err"); return null; }
      return v; }, rtContract());
  // la fenêtre est ouverte : champs selon le type, aéroports et villes selon le pays
  setTimeout(() => { const w = document.querySelector(".rt-dlg")?.closest(".confirm-overlay"); if (!w) return;
    const kd = w.querySelector("[name=kind]"), cs = w.querySelector("[name=cc]"), ap = w.querySelector("[name=iata]");
    const vis = () => { w.querySelectorAll("[data-only]").forEach((x) => x.hidden = x.dataset.only !== kd.value); w.querySelectorAll("[data-not]").forEach((x) => x.hidden = x.dataset.not === kd.value); };
    const fill = async () => { const cc = cs.value;
      let list = cc ? await Floriqa.geo.airports(cc) : []; w._ap = list;
      // du plus proche au plus loin de l'endroit où se trouve l'artiste (ville de départ ou point précédent)
      const from = ref.lat != null ? ref : ref.iata ? await (async () => { const x = (await Floriqa.geo.airports(ref.cc)).find((y) => y[0] === ref.iata); return x ? { lat: x[3], lon: x[4] } : null; })() : await Floriqa.geo.where(ref.cc, ref.city);
      const km = (a) => from && a[3] != null ? Floriqa.geo.km(from, { lat: a[3], lon: a[4] }) : null;
      if (from) list = list.slice().sort((x, y) => km(x) - km(y));
      ap.innerHTML = `<option value=""></option>` + list.map((a) => { const d = km(a); return `<option value="${a[0]}" ${p.iata === a[0] ? "selected" : ""}>${esc(`${a[1]} (${a[0]})${a[2] ? ` — ${a[2]}` : ""}${d != null ? ` · ${d.toLocaleString("en-GB")} km` : ""}`)}</option>`; }).join("");
      ap.dataset.fqSearch = from ? `Closest to ${ref.city || "the previous point"} first — search an airport, a city or a code…` : "Search an airport, a city or a code…";
      ap.dataset.fqPh = !cc ? "Choose the country first" : list.length ? "Choose the airport" : "No airport found for this country"; ap.disabled = !cc || !list.length; ap._fqPaint && ap._fqPaint();
      const dl = w.querySelector("#rtpc-list"); if (!cc || !dl) return;
      const fr = countryName(cc, "fr"), en = countryName(cc, "en");
      const [{ data: p1 }, { data: p2 }] = await Promise.all([sb.from("floriqa_prospects").select("city").in("country", [fr, en]).not("city", "is", null).limit(2000),
        sb.from("floriqa_bookings").select("city").in("country", [fr, en, cc]).not("city", "is", null).limit(500)]);
      const geo = (await Floriqa.geo.cities(cc)).map((x) => ({ city: x[0] }));
      const cities = [...new Set([...(p1 || []), ...(p2 || []), ...list.map((a) => ({ city: a[2] })), ...geo].map((x) => String(x.city || "").trim()).filter(Boolean))].sort((x, y) => x.localeCompare(y));
      dl.innerHTML = cities.map((c) => `<option value="${esc(c)}">`).join(""); };
    w.querySelectorAll("[data-back]").forEach((bk) => bk.onclick = () => { const B = back[+bk.dataset.back]; w._backId = B.back_to || B.id;
      w.querySelector(`[data-kind="${B.kind}"]`)?.click();
      const set = (n, x) => { const f = w.querySelector(`[name=${n}]`); if (f) { f.value = x || ""; f.dispatchEvent(new Event("change", { bubbles: true })); f._fqPaint && f._fqPaint(); } };
      p.iata = B.iata || ""; set("cc", B.cc); ["city", "name", "address"].forEach((n) => set(n, B.kind === "airport" ? "" : B[n])); if (B.kind === "hotel") set("until", B.until);
      w.querySelectorAll("[data-back]").forEach((x) => x.classList.toggle("on", x === bk)); toast("Filled in — choose the day and the time, then save."); });
    w.querySelectorAll("[data-kind]").forEach((bt) => bt.onclick = () => { kd.value = bt.dataset.kind; w.querySelectorAll("[data-kind]").forEach((x) => x.classList.toggle("on", x === bt)); kd.dispatchEvent(new Event("change")); });
    rtApply(w, "date", "time", bnd); if (w.querySelector("[name=until]")) { const U = w.querySelector("[name=until]"), D = w.querySelector("[name=date]"); const su = () => { U.min = D.value || D.min || ""; if (bnd.max) U.max = bnd.max.slice(0, 10); }; D.addEventListener("change", su); su(); }
    kd.addEventListener("change", vis); cs.addEventListener("change", fill); vis(); fill();
    // qui paie : rappel du contrat selon le type de lieu (hôtel, restaurant)
    const pw = () => { const box = w.querySelector("[data-paybox]"); box.innerHTML = ""; const k = rtPayKey(kd.value); if (k) rtPayWire(w, k, p); };
    kd.addEventListener("change", pw); pw(); }, 0);
  return pr;
};
// chronologie de la roadmap : chaque point et chaque transport a un début et une fin ; un nouvel élément se place entre ce qui est avant et ce qui est après
const rtDT = (d, t, end) => d ? (t ? `${d}T${t}` : `${d}T${end ? "23:59" : "00:00"}`) : null;
const rtTimeline = (r, evDays) => { const list = rtList(r), tr = r.trips || {}, out = [];
  const trip = (k) => { const t = tr[k]; if (t) out.push({ id: `trip:${k}`, s: rtDT(t.date, t.dep), sDay: !t.dep, e: rtDT(t.arr_date || t.date, t.arr) || rtDT(t.date, t.dep) }); };
  trip("start");
  list.forEach((p, i) => { const ev = p.id === "event" || p.event_here, inT = tr[i ? list[i - 1].id : "start"];
    const s0 = p.time && !p.via && p.date ? rtDT(p.date, p.time) : inT && inT.arr ? rtDT(inT.arr_date || inT.date, inT.arr) : p.date ? rtDT(p.date, "") : ev && evDays[0] ? rtDT(evDays[0], "") : null;
    // fin : le jour de l'événement (sans heure : on peut repartir le jour même) ; un hôtel ne bloque pas la suite (on peut sortir et revenir avant le check-out)
    const e0 = ev && window.rtLeaveAfter ? window.rtLeaveAfter : ev && evDays.length && !p.date ? rtDT(evDays.at(-1), "") : s0;
    // le lieu de l'événement : il faut y être au plus tard à l'heure fixée par le contrat (X min avant le set)
    const by = ev && window.rtArriveBy;
    out.push({ id: `pt:${p.id}`, s: by || s0, sDay: by ? false : !((p.time && !p.via && p.date) || (inT && inT.arr)), by: !!by, e: e0, set: !!(ev && window.rtLeaveAfter) }); trip(p.id); });
  return out; };
// limites pour un élément placé à l'index idx (sans lui-même) : min = la fin la plus tardive avant, max = le début le plus tôt après
const rtBounds = (tl, idx) => { const bf = tl.slice(0, idx).filter((x) => x.e).sort((a, b) => a.e < b.e ? -1 : a.e > b.e ? 1 : 0).at(-1), before = tl.slice(0, idx).map((x) => x.e).filter(Boolean),
    after = tl.slice(idx).filter((x) => x.s).map((x) => ({ v: x.sDay !== false && x.s.endsWith("T00:00") ? `${x.s.slice(0, 10)}T23:59` : x.s, by: x.by })).sort((a, b) => a.v < b.v ? -1 : a.v > b.v ? 1 : 0); // un jour sans heure : jusqu'à la fin de ce jour
  return { min: before.sort().at(-1) || "", max: after[0]?.v || "", by: !!after[0]?.by, set: !!bf?.set }; };
// applique les limites à un couple jour + heure de la fenêtre ; rappel en clair
const rtApply = (w, dName, tName, b) => { const D = w.querySelector(`[name=${dName}]`), T = w.querySelector(`[name=${tName}]`); if (!D) return;
  const mD = b.min.slice(0, 10), xD = b.max.slice(0, 10);
  if (mD && (!D.min || D.min < mD)) D.min = mD; if (xD) D.max = xD;
  const upd = () => { if (!T) return; const d = D.value;
    if (b.min && d === mD && !b.min.endsWith("T00:00")) { T.dataset.min = b.min.slice(11, 16); T.dataset.minIncl = "1"; } else if (T.dataset.minIncl === "1") { delete T.dataset.min; delete T.dataset.minIncl; }
    if (b.max && d === xD && (b.by || !b.max.endsWith("T23:59"))) T.dataset.max = b.max.slice(11, 16); else delete T.dataset.max;
    if (b.by && b.max && d === xD) T.dataset.mark = b.max.slice(11, 16); else delete T.dataset.mark; };
  D.addEventListener("change", upd); upd(); return upd; };
const rtBoundsNote = (b) => { if (b.min && b.max && b.max <= b.min) return `<div class="rt-bounds bad">⚠️ No time left between the previous step (${esc(b.min.slice(11, 16))}) and the next one (${esc(b.max.slice(11, 16))}) on ${esc(rtWhen({ date: b.min.slice(0, 10) }))}: change the next step first.</div>`;
  const f = (x, t) => x ? `${rtWhen({ date: x.slice(0, 10) })}${!t && (x.endsWith("T00:00") || x.endsWith("T23:59")) ? "" : ` ${x.slice(11, 16)}`}` : "";
  return b.min || b.max ? `<div class="rt-bounds">🕑 ${b.min ? b.set ? `After the end of the set: <b>${esc(f(b.min, true))}</b>` : `After the previous step: <b>${esc(f(b.min))}</b>` : ""}${b.min && b.max ? " · " : ""}${b.max ? b.by ? `At the venue by: <b>${esc(f(b.max, true))}</b> <span class="muted">(contract)</span>` : `Before the next step: <b>${esc(f(b.max))}</b>` : ""}</div>` : ""; };
const rtInBounds = (v, b) => !v || ((!b.min || v >= b.min) && (!b.max || v <= b.max));
// durée d'un transport : même jour -> l'arrivée doit être après le départ ; autre jour -> le jour d'arrivée après le jour de départ
const rtDur = (d1, t1, d2, t2, same) => {
  if (!same && d1 && d2 && d2 <= d1) return { err: d2 === d1 ? "Same day: tick “Arrives the same day”." : "The arrival day can't be before the departure day." };
  if (!d1 || !t1 || !t2 || (!same && !d2)) return {};
  const a = new Date(`${d1}T${t1}`), b = new Date(`${same ? d1 : d2}T${t2}`), min = Math.round((b - a) / 60000);
  if (min <= 0) return { err: same ? "Same day: the arrival time must be after the departure time." : "The arrival must be after the departure." };
  return { min };
};
const rtDurTxt = (m) => m == null ? "" : `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}`;
// durée minimale (minutes) selon le moyen : avion = distance à vitesse de croisière + décollage/atterrissage ; route = temps OSRM un peu raccourci ; sinon vitesse max prudente
const rtMinTrip = (est, means) => { if (!est || est.km == null || !means) return null; const km = est.km, rd = km * 1.25, r5 = (m) => Math.max(5, Math.round(m / 5) * 5);
  if (means === "plane") return km < 100 ? null : r5(km / 850 * 60 + 30);
  if (["car", "taxi", "transfer"].includes(means)) return r5(est.drive != null ? est.drive * .85 : rd / 110 * 60);
  if (means === "bus") return r5(est.drive != null ? est.drive : rd / 90 * 60);
  if (means === "train") return r5(km * 1.15 / 220 * 60);
  if (means === "boat") return r5(km * 1.1 / 45 * 60);
  if (means === "walk") return r5(rd / 6 * 60);
  return null; };
const tripDialog = (t, ok, from, to, bnd, allowed = null, geo = null) => { t = t || {}; bnd = bnd || { min: "", max: "" };
  // la fenêtre ouverte : case « même jour », jour d'arrivée au plus tôt le jour de départ, durée en direct
  setTimeout(() => { const w = document.querySelector("[name=same]")?.closest(".confirm-overlay"); if (!w) return;
    const q = (n) => w.querySelector(`[name=${n}]`), same = q("same"), ad = w.querySelector("[data-arrday]"), out = w.querySelector("[data-dur]");
    rtApply(w, "date", "dep", bnd);
    const updArr = rtApply(w, "arr_date", "arr", { min: "", max: bnd.max, by: bnd.by });
    // durée minimale estimée entre les deux points (distance, route) : pour signaler un trajet trop serré
    let est = null; if (geo) geo.then((x) => { est = x; upd(); }).catch(() => {});
    rtPayWire(w, "transport", t);
    const upd = () => {
      // pas d'autre jour possible (l'étape suivante est le jour même du départ) : même jour d'office, la case n'apparaît pas
      const only = !!bnd.max && !!q("date").value && q("date").value >= bnd.max.slice(0, 10);
      if (only) same.checked = true; same.closest(".rt-opt").hidden = only;
      ad.hidden = same.checked;
      // même jour : après le départ (et au plus tard avant l'étape suivante si c'est ce jour-là)
      if (same.checked) { q("arr").dataset.min = q("dep").value; delete q("arr").dataset.minIncl; if (bnd.max && q("date").value === bnd.max.slice(0, 10) && (bnd.by || !bnd.max.endsWith("T23:59"))) q("arr").dataset.max = bnd.max.slice(11, 16); else delete q("arr").dataset.max;
        if (bnd.by && bnd.max && q("date").value === bnd.max.slice(0, 10)) q("arr").dataset.mark = bnd.max.slice(11, 16); else delete q("arr").dataset.mark; }
      else { delete q("arr").dataset.min; updArr && updArr(); } const d1 = q("date").value; q("arr_date").min = d1 ? (() => { const x = new Date(d1 + "T12:00"); x.setDate(x.getDate() + 1); return x.toISOString().slice(0, 10); })() : "";
      const r = rtDur(d1, q("dep").value, q("arr_date").value, q("arr").value, same.checked);
      const mn = rtMinTrip(est, q("means").value), tight = !r.err && r.min && mn && r.min < mn;
      // heures d'arrivée trop tôt (départ + minimum estimé) : en orange dans la grille
      const A = q("arr"); delete A.dataset.tight;
      if (mn && d1 && q("dep").value) { const e = new Date(`${d1}T${q("dep").value}:00Z`); e.setUTCMinutes(e.getUTCMinutes() + mn); const eD = e.toISOString().slice(0, 10), eT = e.toISOString().slice(11, 16), aD = same.checked ? d1 : q("arr_date").value;
        if (aD && aD < eD) A.dataset.tight = "24:00"; else if ((aD || d1) === eD) A.dataset.tight = eT; }
      out.className = `rt-dur ${r.err ? "bad" : tight ? "tight" : r.min ? "ok" : ""}`;
      out.textContent = r.err || (r.min ? `⏱ Total trip: ${rtDurTxt(r.min)}${mn ? tight ? ` — ⚠️ tight: at least ${rtDurTxt(mn)} estimated between these two places` : ` · minimum estimated: ${rtDurTxt(mn)} ✓` : ""}` : mn ? `Minimum estimated between these two places: ${rtDurTxt(mn)}` : "Fill in the departure and arrival to see the trip duration."); };
    ["means", "same", "date", "dep", "arr_date", "arr"].forEach((n) => { q(n).addEventListener("change", upd); q(n).addEventListener("input", upd); }); upd(); }, 0);
  const tiles = (name, opts, cur) => `<select name="${name}" hidden>${opts.map(([k, l]) => `<option value="${k}" ${cur === k ? "selected" : ""}>${l}</option>`).join("")}</select>
    <div class="rt-kinds" data-tiles="${name}">${opts.filter(([k]) => k).map(([k, l, ic, warn, off]) => `<button type="button" data-v="${k}" class="${cur === k ? "on" : ""}" ${off ? `disabled title="${off}"` : warn ? `title="${warn}"` : ""}><span>${ic}</span>${l}${off ? `<small class="rt-tile-warn">airport → airport only</small>` : warn ? `<small class="rt-tile-warn">not in the contract</small>` : ""}</button>`).join("")}</div>`;
  // seuls les moyens possibles entre ces deux points (deux aéroports → avion ; deux gares → train ou bus ; deux ports → bateau ; sinon la route)
  const AL = allowed || Object.keys(RT_MEANS), only = AL.length === 1 ? AL[0] : "";
  const M = Object.entries(RT_MEANS).filter(([k]) => AL.includes(k)).map(([k, l]) => { const [ic, ...rest] = l.split(" "); return [k, rest.join(" "), ic, ok.length && ["plane", "train", "car", "bus", "boat"].includes(k) && !ok.includes(k) ? "Not a means of transport accepted in the contract" : ""]; });
  return rtDialog(t.means ? "✎ Transport" : "🧭 Add transport",
    `<div class="rt-route"><span>${esc(from || "Departure")}</span><b>→</b><span>${esc(to || "Arrival")}</span></div>
    <div class="rt-sec">Means of transport</div>
    ${only ? `<select name="means" hidden><option value="${only}" selected></option></select><div class="rt-auto">${RT_MEANS[only]} <small>— automatic: ${only === "plane" ? "between two airports" : only === "boat" ? "between two ports" : "the only way between these two places"}</small></div>`
      : tiles("means", [["", "", ""], ...M], AL.includes(t.means) ? t.means : "")}
    ${AL.length > 1 && AL.includes("train") ? `<p class="rt-hint">🚉 Between two stations: train or bus.</p>` : ""}
    <div class="rt-sec">Booked and paid by</div>
    ${tiles("by", [["", "—"], ["promoter", "Promoter", "🤝"], ["artist", "Artist", "🎧"], ["floriqa", "Floriqa", "🌸"]], t.by || "")}
    <div data-paybox></div>
    <div class="rt-sec">When</div>${rtBoundsNote(bnd)}
    <div class="row2"><label class="field"><span>Departure day</span><input type="date" name="date" value="${esc(t.date || "")}"></label><label class="field"><span>Departure time</span><input type="time" name="dep" value="${esc(t.dep || "")}"></label></div>
    <label class="rt-opt rt-same"><input type="checkbox" name="same" ${!t.arr_date || t.arr_date === t.date ? "checked" : ""}><span><b>Arrives the same day</b><small>Untick if the arrival is on a later day</small></span></label>
    <div class="row2"><label class="field" data-arrday><span>Arrival day</span><input type="date" name="arr_date" value="${esc(t.arr_date && t.arr_date !== t.date ? t.arr_date : "")}"></label><label class="field"><span>Arrival time</span><input type="time" name="arr" value="${esc(t.arr || "")}"></label></div>
    <div class="rt-dur" data-dur></div>
    <!-- détails (n° de vol, billets…) : à venir, selon qui réserve et paie (promoteur, artiste ou Floriqa) -->`,
    (w) => { const g = (n) => (w.querySelector(`[name=${n}]`)?.value || "").trim();
      if (t.dep && t.arr) {}
      const same = w.querySelector("[name=same]").checked, arr_date = same ? g("date") : g("arr_date");
      const chk = rtDur(g("date"), g("dep"), arr_date, g("arr"), same);
      if (chk.err) { toast(chk.err, "err"); return null; }
      if (!rtInBounds(rtDT(g("date"), g("dep")), bnd) || !rtInBounds(rtDT(arr_date, g("arr")), bnd)) { toast("This transport doesn't fit the roadmap: it must leave after the previous step and arrive before the next one.", "err"); return null; }
      if (!g("means")) { toast("Choose the means of transport.", "err"); return null; }
      if (!AL.includes(g("means"))) { toast("This means of transport isn't possible between these two places.", "err"); return null; }
      if (!g("by")) { toast("Choose who books and pays: promoter, artist or Floriqa.", "err"); return null; }
      return { doc: g("doc"), means: g("means"), by: g("by"), date: g("date"), ref: t.ref || "", dep: g("dep"), arr_date: arr_date || "", arr: g("arr"), dur: chk.min ?? null, note: t.note || "" }; }, rtContract());
};
async function mountTravel(el, b, c) {
  if (!el) return;
  const d = c.data || {}, r = c.roadmap || {};
  const [{ data: docs }, { data: legs }] = await Promise.all([sb.from("floriqa_booking_docs").select("*").eq("booking_id", b.id).order("created_at"),
    sb.from("floriqa_travel_legs").select("*").eq("booking_id", b.id)]);
  // de porte à porte : départ de chez l'artiste, retour chez lui ou vers le prochain gig (s'il commence dans les 2 jours)
  const { data: ar0 } = await sb.from("floriqa_artists").select("residence_city, residence_code").eq("id", b.artist_id).single();
  const evL = (b.event_days || []).map((x) => String(x).slice(0, 10)).sort().at(-1) || "";
  let next = null; if (evL) try { const P = await Floriqa.artistPlaces(b.artist_id), dd = new Date(evL + "T12:00"); dd.setDate(dd.getDate() + 1);
    const n = P.next(dd.toISOString().slice(0, 10), b.id); if (n && (new Date(n.day) - new Date(evL)) / 864e5 <= 2) next = n; } catch {}
  const T = Floriqa.travelPlan({ data: d, roadmap: r, booking: b, docs: docs || [], legs: legs || [], homeCity: ar0?.residence_city || "", next });
  const cn = (x) => countryName(x, "en");
  const evDays = (b.event_days || []).map((x) => String(x).slice(0, 10)).sort();
  const ctx = window.Floriqa.travelCtx = { stops: r.stops || {}, local: d.transport || {}, stay: d.accommodation || {}, depart: T.home, arrival: T.dest, ret: T.ret, artistId: b.artist_id, bookingId: b.id, eventFirst: evDays[0] || "", eventLast: evDays.at(-1) || "", eventCity: b.city || "", homeCity: "", legs: legs || [], travel: { ...(d.travel || {}), cur: d.fee_currency || "" } };
  const saveR = async (patch) => { const { data: cur } = await sb.from("floriqa_contracts").select("roadmap").eq("id", c.id).single();
    const nr = { ...(cur?.roadmap || {}), ...patch }; const { error } = await sb.from("floriqa_contracts").update({ roadmap: nr }).eq("id", c.id);
    if (error) return toast("Error: " + error.message, "err"); c.roadmap = nr; mountTravel(el, b, c); };
  { const { data: ar } = await sb.from("floriqa_artists").select("residence_city").eq("id", b.artist_id).single(); ctx.homeCity = ar?.residence_city || ""; }
  const open = (x) => `<a href="#" class="rt-doc" data-path="${esc(x.path)}">📄 ${esc(x.title)}</a>`;
  const L = { plane: "✈️ Plane", train: "🚆 Train", car: "🚗 Car", bus: "🚌 Bus", boat: "⛴️ Boat" };
  const who = T.owner === "promoter" ? "The promoter books and sends the tickets" : T.mode === "budget" ? "The promoter pays a transport budget; the artist buys the tickets and adds them in their panel" : "The artist travels by their own means and adds their tickets in their panel";
  // étapes : qui doit faire quoi
  const steps = [...(T.mode === "budget" ? [["payment", "Payment proof includes the transport budget", "Floriqa"]] : []),
    ["tickets", "Every trajet, door to door, with tickets", T.owner === "promoter" ? "Promoter" : "Artist"], ["stops", "Stopovers settled", "Floriqa"], ["validate", "Trajets checked and validated", "Floriqa"]];
  const order = ["payment", "tickets", "stops", "validate", "done"], at = order.indexOf(T.step);
  const stepHtml = `<ol class="rt-steps">${steps.map(([k, l, w]) => { const i = order.indexOf(k), st = i < at ? "done" : i === at ? "now" : "next";
    return `<li class="${st}"><span class="rt-dot">${st === "done" ? "✓" : ""}</span><span>${l}</span><small>${w}</small></li>`; }).join("")}</ol>`;
  let budget = "";
  if (T.mode === "budget") {
    const t = FloriqaContract.totals({ ...d, commission_pct: d.commission_pct ?? c.commission_pct }, "en"), m = (n) => FloriqaContract.money(n, t.cur);
    const pays = (docs || []).filter((x) => x.category === "payment");
    const lines = [[`Deposit — ${t.f.pct} % of the fee`, t.f.dep], ["Transport budget (the artist books the tickets)", t.trB], ["Visa fees", t.visa], ["Accommodation budget", t.accB],
      ["Meal budget (deposit part)", t.mealDep], [t.is15 ? "Agency share (15 %)" : "", t.ag]].filter(([l, v]) => l && v);
    budget = `<div class="rt-recap"><div class="rt-lbl">Paid by the promoter at signature</div>
        ${lines.map(([l, v]) => `<div class="rt-line"><span>${esc(l)}</span><b>${m(v)}</b></div>`).join("")}
        <div class="rt-line rt-tot"><span>Total</span><b>${m(t.atSign)}</b></div></div>
      ${T.paidDoc ? `<p class="rt-ok">✓ The payment proof includes the transport budget: ${open(T.paidDoc)} <button class="pg-x inline" type="button" data-tp-undo>Undo</button></p>`
        : pays.length ? `<div class="rt-pick"><label class="field"><span>Payment proof that includes the transport budget (${m(t.trB)})</span>
            <select data-tp-doc>${pays.map((x) => `<option value="${x.id}">${esc(x.title)}</option>`).join("")}</select></label>
            <button class="btn small primary" type="button" data-tp-ok>Confirm</button></div>`
        : `<p class="muted">Save the promoter's payment proof in the booking files (folder “Payment proofs”), then confirm it here.</p>`}`;
  }
  const SQ = { layover: ["Layover", [["", "— Choose —"], ["short", "Short connection (stays in the airport)"], ["long", "Long layover (several hours, same day)"], ["night", "Overnight"]]],
    stay: ["Night accommodation", [["", "— Choose —"], ["promoter", "Paid by the promoter"], ["artist", "Paid by the artist"], ["airport", "Not needed (stays at the airport)"]]],
    transport: ["Transport in this country", [["", "— Choose —"], ["none", "Not needed"], ["free", "Needed — free (shuttle, same terminal…)"], ["promoter", "Paid transfer — paid by the promoter"], ["artist", "Paid transfer — paid by the artist"]]],
    visa: ["Transit visa", [["", "— Choose —"], ["no", "Not needed"], ["yes", "Needed — obtained"], ["check", "To check"]]] };
  const stopCard = (st) => { const s = st.s;
    const sel = (f) => `<label class="field"><span>${SQ[f][0]}</span><select data-sf="${f}">${SQ[f][1].map(([v, l]) => `<option value="${v}" ${s[f] === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>`;
    return `<div class="rt-stop ${st.done ? "ok" : ""}" data-sk="${esc(st.key)}"><div class="rt-stop-h">📍 Stopover in <b>${esc(cn(st.x))}</b>${st.wait ? ` · ⏱ ${esc(st.wait)} until the next movement` : ""} ${st.done ? "<span class='rt-ok'>✓</span>" : "<span class='rt-miss'>to settle</span>"}</div>
      <div class="rt-stop-f">${sel("layover")}${s.layover === "night" ? sel("stay") : ""}${s.layover === "night" && s.stay && s.stay !== "airport" ? `<label class="field"><span>Hotel for the night</span><input type="text" data-sf="hotel" value="${esc(s.hotel || "")}" placeholder="Name and address"></label>` : ""}${sel("transport")}${sel("visa")}
        <label class="field rt-wide"><span>Details (times, hotel, transfer, who meets the artist…)</span><input type="text" data-sf="note" value="${esc(s.note || "")}"></label></div></div>`; };
  // départ / arrivée : soit le domicile de l'artiste, soit un pays puis une ville (liste) ; puis « ✓ Confirm » (choix définitif, modifiable par « Change »)
  const home = ar0?.residence_city || "", homeCC = ar0?.residence_code || "";
  const endOf = (k) => { const v = r[k]; if (v && typeof v === "object") return v; const old = r[`${k}_city`]; return old ? (old === home ? { home: true, cc: homeCC, city: home } : { cc: "", city: old }) : null; };
  // rappel de nos droits (contrat) : transport, hébergement, hospitalité
  const money = (x) => x && /\d/.test(String(x)) ? FloriqaContract.money(+String(x).replace(",", "."), d.fee_currency) : "";
  const acc = d.accommodation || {}, nMeals = +d.meals || 0;
  const rights = [
    ["🧳", "Transport", `${who}${T.means.length && T.owner === "promoter" ? ` (${T.means.map((x) => L[x] || x).join(", ")})` : ""}${T.travelers > 1 ? ` — ${T.travelers} travellers` : ""}${d.travel?.class ? ` — ${d.travel.class}` : ""}${d.travel?.baggage ? ` — baggage: ${d.travel.baggage}` : ""}.`],
    ["🏨", "Accommodation", acc.by !== "promoter" ? "Paid by the artist (not provided by the promoter)." : acc.mode === "budget" ? `The promoter gives an accommodation budget${money(acc.details) ? ` of ${money(acc.details)}` : ""}; the artist books.` : `The promoter books and pays the hotel${acc.details ? ` — ${acc.details}` : ""}.`],
    ["🚪", "Dressing room", d.dressing?.mode === "private" ? `Private dressing room${d.dressing.details ? ` — ${d.dressing.details}` : ""}.` : d.dressing?.mode === "shared" ? `Shared dressing room${d.dressing.details ? ` — ${d.dressing.details}` : ""}.` : "No dressing room in the contract."],
    ["🍽️", "Hospitality", d.meal_mode === "provided" ? `The promoter provides ${nMeals || 1} meal${nMeals > 1 ? "s" : ""} on site.` : d.meal_mode === "budget" ? `Meal budget instead${d.meal_buyout || money(d.meal_value) ? `: ${d.meal_buyout || money(d.meal_value)}` : ""} (paid with the fee).` : d.meal_mode === "artist" ? "Not provided: meals are on the artist." : "Not set in the contract."],
  ];
  // heure limite d'arrivée sur le lieu : début du premier set moins le délai du contrat (60 min par défaut)
  { const off = d.perf_off || [], mins = d.arrival_minutes === "" || d.arrival_minutes == null ? 60 : +d.arrival_minutes || 0;
    // la date du set peut être « 2026-12-26 » ou « Sat, 26 Dec 2026 » (texte du contrat)
    const MO = { jan: 1, janv: 1, feb: 2, fev: 2, fév: 2, mar: 3, mars: 3, apr: 4, avr: 4, may: 5, mai: 5, jun: 6, juin: 6, jul: 7, juil: 7, aug: 8, aou: 8, aoû: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12, déc: 12 };
    const isoOf = (v) => { v = String(v || "").trim(); if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
      const m = v.match(/(\d{1,2})\s+([a-zéû]+)\.?\s+(\d{4})/i); if (!m) return ""; const k = m[2].toLowerCase(), mo = MO[k] || MO[k.slice(0, 4)] || MO[k.slice(0, 3)];
      return mo ? `${m[3]}-${String(mo).padStart(2, "0")}-${m[1].padStart(2, "0")}` : ""; };
    const at = (d.performances || []).filter((_, i) => !off.includes(i)).map((x) => { const dt = isoOf(x.date) || ((b.event_days || []).length === 1 ? String(b.event_days[0]).slice(0, 10) : ""), m = String(x.time || "").match(/(\d{1,2})(?:[:h.](\d{2}))?\s*(am|pm)?/i);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dt) || !m) return null; let h = +m[1] % 24; const ap = (m[3] || "").toLowerCase(); if (ap === "pm" && h < 12) h += 12; if (ap === "am" && h === 12) h = 0;
      const t = new Date(`${dt}T00:00:00Z`); t.setUTCMinutes(h * 60 + (+m[2] || 0) - mins); return t.toISOString().slice(0, 16); }).filter(Boolean).sort()[0] || "";
    window.rtArriveBy = at;
    // fin du dernier set : on ne peut pas repartir avant (heure de fin « 1:00 AM – 4:00 AM », sinon début + durée)
    const hm = (m) => { let h = +m[1] % 24; const ap = (m[3] || "").toLowerCase(); if (ap === "pm" && h < 12) h += 12; if (ap === "am" && h === 12) h = 0; return h * 60 + (+m[2] || 0); };
    window.rtLeaveAfter = (d.performances || []).filter((_, i) => !off.includes(i)).map((x) => { const dt = isoOf(x.date) || ((b.event_days || []).length === 1 ? String(b.event_days[0]).slice(0, 10) : "");
      const ms = [...String(x.time || "").matchAll(/(\d{1,2})(?:[:h.](\d{2}))?\s*(am|pm)?/gi)]; if (!/^\d{4}-\d{2}-\d{2}$/.test(dt) || !ms.length) return null;
      const st = hm(ms[0]), du = String(x.duration || "").match(/(\d+(?:[.,]\d+)?)\s*h(?:\s*(\d+))?/i);
      let en = ms.length > 1 ? hm(ms[ms.length - 1]) : du ? st + Math.round(parseFloat(du[1].replace(",", ".")) * 60) + (+du[2] || 0) : null; if (en == null) return null;
      if (en <= st) en += 1440; const t = new Date(`${dt}T00:00:00Z`); t.setUTCMinutes(en); return t.toISOString().slice(0, 16); }).filter(Boolean).sort().at(-1) || "";
    if (at) rights.splice(1, 0, ["⏱️", "Arrival on site", `The artist must be at the venue ${mins} min before the set — at the latest ${rtWhen({ date: at.slice(0, 10) })} at ${at.slice(11, 16)}.`]); }
  window.rtPay = { transport: { mode: T.mode, amount: money(d.travel?.budget) },
    hotel: { mode: acc.by !== "promoter" ? "own" : acc.mode === "budget" ? "budget" : "tickets", amount: money(acc.details) },
    restaurant: { mode: d.meal_mode === "provided" ? "provided" : d.meal_mode === "budget" ? "budget" : "own", amount: d.meal_buyout || money(d.meal_value) } };
  window.rtRights = rights; window.rtDocs = docs || []; window.rtBookingId = b.id; window.rtDressing = ["private", "shared"].includes(d.dressing?.mode);
  Floriqa.calMarks = (b.event_days || []).map((x) => String(x).slice(0, 10)).sort();
  const endDone = (v) => !!v && (v.home || (v.cc && v.city));
  const evCC = Floriqa.countryCode ? Floriqa.countryCode(b.country_code || b.country || "") : "";
  window.rtEventCc = evCC; const evInfo = { name: b.event, venue: b.venue, address: d.venue_address || "", city: b.city, country: evCC ? countryName(evCC, "en") : b.country, cc: evCC,
    days: (b.event_days || []).map((x) => String(x).slice(0, 10)).sort().map((x) => new Date(x + "T12:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })).join(", ") };
  const chainsOk = rtChains(r);
  const endLabel = (k) => { const v = endOf(k); return v ? `${v.home ? "🏠 " : ""}${v.city || ""}`.trim() : ""; };
  // rappel dans les fenêtres d'ajout : date et heure de la performance
  { const fd = (x) => /^\d{4}-\d{2}-\d{2}/.test(String(x || "")) ? new Date(String(x).slice(0, 10) + "T12:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : String(x || "");
    const off = (d.perf_off || []), perfs = (d.performances || []).filter((_, i) => !off.includes(i));
    window.rtPerfNote = perfs.length ? `<div class="rt-perfnote"><span>🎧</span><div><b>Performance${perfs.length > 1 ? "s" : ""}</b>${perfs.map((x) => `<div>${esc(fd(x.date))}${x.time ? ` · <b>${esc(x.time)}</b>` : " · time not set"}${x.type ? ` · ${esc(x.type)}` : ""}</div>`).join("")}<div class="muted">${esc([b.venue, b.city, evInfo.country].filter(Boolean).join(", "))}</div></div></div>` : ""; }
  // après l'événement : on rappelle plutôt la prochaine performance de l'artiste (autre booking), sinon « pas de contrainte »
  window.rtPerfNext = "";
  { const last = (b.event_days || []).map((x) => String(x).slice(0, 10)).sort().at(-1) || "";
    const none = "";
    if (!b.artist_id || !last) window.rtPerfNext = none;
    else sb.from("floriqa_bookings").select("id,event,venue,city,country,country_code,event_days,perf_time,status").eq("artist_id", b.artist_id).neq("id", b.id).is("deleted_at", null).then(({ data }) => {
      const nx = (data || []).filter((x) => !["declined", "cancelled", "failed"].includes(x.status)).map((x) => ({ ...x, d0: (x.event_days || []).map((y) => String(y).slice(0, 10)).sort().find((y) => y > last) })).filter((x) => x.d0).sort((x, y) => x.d0 < y.d0 ? -1 : 1)[0];
      if (!nx) { window.rtPerfNext = none; return; }
      const cc = Floriqa.countryCode ? Floriqa.countryCode(nx.country_code || nx.country || "") : "";
      const when = new Date(nx.d0 + "T12:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
      window.rtPerfNext = `<div class="rt-perfnote rt-perfnext"><span>🗓️</span><div><b>Next performance</b><div>${esc(when)}${nx.perf_time ? ` · <b>${esc(nx.perf_time)}</b>` : " · time not set"}${nx.event ? ` · ${esc(nx.event)}` : ""}</div><div class="muted">${cc ? `${Floriqa.flag(cc)} ` : ""}${esc([nx.venue, nx.city, cc ? countryName(cc, "en") : nx.country].filter(Boolean).join(", "))}</div></div></div>`; }); }
  const endHtml = (k, label) => { const v = endOf(k);
    // le départ confirmé est justifié ; l'arrivée ne passe au vert que reliée à l'événement par des trajets
    if (v?.ok) return `<div class="rt-end ${k === "start" || phase === "points" || chainsOk.toEnd ? "ok" : "todo"}"><span class="rt-lbl">${label}</span><div class="rt-final"><b>${v.home ? "🏠 Home — " : ""}${Floriqa.flag(v.cc)} ${esc(v.city)}${v.cc ? `, ${esc(countryName(v.cc, "en"))}` : ""}</b> <span class="rt-ok">✓ Confirmed</span>${k === "end" && phase !== "points" && !chainsOk.toEnd ? `<span class="rt-warn">not connected to the event yet</span>` : ""}
      <button type="button" class="pg-x inline" data-endchange="${k}">Change</button></div></div>`;
    return `<div class="rt-end"><span class="rt-lbl">${label}</span>
      <div class="rt-choice"><button type="button" class="${v?.home ? "on" : ""}" data-endhome="${k}" ${home ? "" : "disabled title=\"No city of residence in the artist's page\""}>🏠 Home${home ? ` — ${esc(home)}` : ""}${homeCC ? ` ${Floriqa.flag(homeCC)}` : ""}</button>
        <button type="button" class="${v && !v.home ? "on" : ""}" data-endother="${k}">🌍 Other city</button></div>
      ${v && !v.home ? `<div class="rt-cc"><select data-endcc="${k}"><option value="">— Country —</option>${COUNTRIES.map((x) => `<option value="${x.c}" ${v.cc === x.c ? "selected" : ""}>${Floriqa.flag(x.c)} ${esc(x.en)}</option>`).join("")}</select>
        <input type="text" data-endcity="${k}" list="rtc-${k}" value="${esc(v.city || "")}" placeholder="${v.cc ? "City" : "Choose the country first"}" ${v.cc ? "" : "disabled"}><datalist id="rtc-${k}"></datalist></div>` : ""}
      <div class="rt-confirm"><button type="button" class="btn small primary" data-endok="${k}" ${endDone(v) ? "" : "disabled title=\"Choose home, or a country and a city first\""}>✓ Confirm</button></div></div>`; };
  const phase = r.phase === "transports" ? "transports" : "points", nTrips = Object.keys(r.trips || {}).filter((k) => k === "start" || rtList(r).some((x) => x.id === k)).length;
  el.innerHTML = `<div class="rt ${T.step === "done" ? "ready" : ""}">
    <div class="rt-head"><h4>🗺️ Roadmap</h4></div>
    <div class="rt-rights"><div class="rt-lbl">What the contract gives us</div>
      ${rights.map(([ic, t, v]) => `<div class="rt-right"><span class="rt-right-ico">${ic}</span><b>${t}</b><span>${esc(v)}</span></div>`).join("")}</div>
    ${budget}
    <div class="rt-phases"><button type="button" data-phase="points" class="${phase === "points" ? "on" : ""}"><span>1</span>📍 Arrival points <small>${rtList(r).length} step${rtList(r).length > 1 ? "s" : ""}</small></button>
      <button type="button" data-phase="transports" class="${phase === "transports" ? "on" : ""}"><span>2</span>🧭 Transports <small>${nTrips} / ${rtList(r).length + 1} linked</small></button></div>
    <div class="rt-road">
      ${endHtml("start", "🛫 Departure")}
      ${roadHtml(r, evInfo, { start: endLabel("start"), end: endLabel("end") }, phase)}
      ${endHtml("end", "🛬 Arrival (end of the trip)")}
      <div class="rt-next">
        <div class="rt-next-row">${phase === "points" ? `<button type="button" class="btn primary" data-phase="transports">Next: transports →</button>` : `<button type="button" class="btn" data-phase="points">← Back to the arrival points</button>`}
        ${(() => { const ch = rtChains(r), nW = ["start", ...ch.list.map((p) => p.id)].filter((k) => rtWait((r.trips || {})[k], "transport")).length + ch.list.filter((p) => rtWait(p, rtPayKey(p.kind))).length,
            all = ch.toEv && ch.toEnd && !!endOf("start")?.ok && !!endOf("end")?.ok && !nW, miss = [...Array(ch.list.length + 1).keys()].filter((i) => !(r.trips || {})[i ? ch.list[i - 1].id : "start"]).length;
          return `<span class="rt-dl-btns"><button type="button" class="btn" data-rtpreview>👁 Preview roadmap</button><button type="button" class="btn primary rt-dl" data-rtpdf ${all ? "" : `disabled title="${esc(miss ? `Link every step with a transport first (${miss} missing)` : nW ? `${nW} step${nW > 1 ? "s" : ""} still waiting for the promoter's ticket or voucher (yellow)` : "Confirm the departure and the arrival first")}"`}>⬇️ Download the roadmap</button></span>`; })()}</div>
</div>
  </div>`;
  el.querySelectorAll("[data-phase]").forEach((bt) => bt.onclick = () => saveR({ phase: bt.dataset.phase }));
  // 📎 raccourci : téléverser le billet / voucher depuis l'ordinateur → rangé dans les booking files et joint à l'étape
  el.querySelectorAll("[data-attach]").forEach((bt) => bt.onclick = async (e) => { e.stopPropagation(); const [kind, id] = bt.dataset.attach.split(":");
    const cur = kind === "trip" ? trips()[id]?.doc : pts().find((x) => x.id === id)?.doc, cat = kind === "trip" ? "travel" : (pts().find((x) => x.id === id)?.kind === "hotel" ? "accommodation" : undefined);
    // fenêtre : choisir dans les booking files, ou téléverser depuis l'ordinateur (rangé aussi dans les booking files)
    const pr = rtDialog("📎 Attach a document", `<p class="rt-hint">${kind === "trip" ? "The ticket for this transport." : "The voucher / booking for this place."} It goes in the roadmap annexes.</p>
      <div class="rt-att-opts"><div class="rt-att-opt"><b>📁 From the booking files</b><small>Received by e-mail and already saved</small><div data-attsel>${rtDocSel(cur || "", "Choose from the booking files")}</div></div>
        <label class="rt-att-opt up"><b>💻 From my computer</b><small>PDF or photo — it's saved in the booking files too</small><span class="btn small">⬆️ Choose a file</span><input type="file" data-docup2 hidden accept=".pdf,.png,.jpg,.jpeg,.heic,.webp"></label></div>`,
      (w) => { const v = w.querySelector("[name=doc]")?.value; if (!v) { toast("Choose a document or upload one.", "err"); return null; } return v; });
    setTimeout(() => { const w = [...document.querySelectorAll(".confirm-overlay")].at(-1); if (!w) return;
      const wire = () => { const up = w.querySelector("[data-docup2]"); if (!up) return;
        up.onchange = async (ev) => { const f = [...ev.target.files]; if (!f.length) return; await Floriqa.uploadDocs(b.id, f, { category: cat });
          const nd = (Floriqa.uploadDocs.last || []).at(-1); if (!nd) return; (window.rtDocs ||= []).unshift(nd);
          w.querySelector("[data-attsel]").innerHTML = rtDocSel(nd.path, "Choose from the booking files"); w.querySelector("[data-ok]")?.click(); }; };
      wire(); }, 0);
    const path = await pr; if (!path) return;
    if (kind === "trip") { const tt = trips(); if (tt[id]) { tt[id] = { ...tt[id], doc: path }; saveR({ trips: tt }); } }
    else saveR({ points: pts().map((x) => x.id === id ? { ...x, doc: path } : x) });
    toast("Attached to this step."); });
  // un transport cliqué depuis les points d'arrivée : on passe sur l'onglet Transports et on l'ouvre
  el.querySelectorAll("[data-gototrip]").forEach((g) => g.onclick = async () => { const k = g.dataset.gototrip; await saveR({ phase: "transports" });
    let bt = null; for (let n = 0; n < 40 && !bt; n++) { await new Promise((r) => setTimeout(r, 100)); bt = el.querySelector(`.rt-trip [data-trip="${k}"]`); } if (bt) { bt.closest(".rt-mid")?.scrollIntoView({ behavior: "smooth", block: "center" }); bt.click(); } });
  // télécharger la roadmap (PDF) : seulement quand tout est relié
  el.querySelectorAll("[data-rtpdf]").forEach((bt) => bt.onclick = async () => { bt.disabled = true; const old = bt.textContent; bt.textContent = "Preparing…";
    try { await rtPdf(); } catch (e) { toast("PDF failed: " + (e?.message || e), "err"); } bt.disabled = false; bt.textContent = old; });
  // aperçu dans la page (possible à tout moment, même si tout n'est pas encore vert)
  el.querySelectorAll("[data-rtpreview]").forEach((bt) => bt.onclick = async () => { bt.disabled = true;
    try { await rtPdf(true); } catch (e) { toast("Preview failed: " + (e?.message || e), "err"); } bt.disabled = false; });
  const rtPdf = async (preview) => {
    // la roadmap telle qu'elle est à l'écran (mêmes cartes, pointillés, couleurs, drapeaux), photographiée page par page ; puis les annexes
    const load = (src, ok) => ok() ? Promise.resolve() : new Promise((res, rej) => { const sc = document.createElement("script"); sc.src = src; sc.onload = res; sc.onerror = () => rej(new Error("PDF tool not loaded")); document.head.appendChild(sc); });
    await load("https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js", () => !!window.html2canvas);
    await load("https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js", () => !!window.PDFLib);
    const { PDFDocument } = window.PDFLib, pdf = await PDFDocument.create();
    const R = c.roadmap || {}, list = rtList(R), T = R.trips || {};
    const day = (x) => x ? new Date(x.slice(0, 10) + "T12:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "";
    const nm = (p) => p.id === "event" ? (evInfo.venue || evInfo.name || "Event venue") : (p.name || p.city || (RT_PT[p.kind] || RT_PT.other)[1]);
    const docName = (path) => { const x = (window.rtDocs || []).find((y) => y.path === path); return x ? (x.title || x.name || path.split("/").pop()) : path.split("/").pop(); };
    // annexes : chaque document une seule fois, avec les étapes qu'il couvre (même billet aller et retour → deux étapes)
    const ann = [], annOf = (path, label, when) => { let a = ann.find((x) => x.path === path); if (!a) ann.push(a = { path, n: ann.length + 1, name: docName(path), covers: [] }); a.covers.push({ label, when }); return a; };
    const tWhen = (t) => `Departs ${day(t.date)} ${t.dep || ""} · Arrives ${day(t.arr_date || t.date)} ${t.arr || ""}`;
    const tTo = (k) => { const i = k === "start" ? 0 : list.findIndex((x) => x.id === k) + 1; return list[i] ? nm(list[i]) : endOf("end")?.city || "Arrival"; };
    const tFrom = (k) => k === "start" ? endOf("start")?.city || "Departure" : nm(list.find((x) => x.id === k));
    const refs = []; // [sélecteur de la carte, annexe]
    ["start", ...list.map((x) => x.id)].forEach((k) => { const t = T[k]; if (t?.doc) refs.push([`.rt-trip [data-trip="${k}"]`, annOf(t.doc, `${RT_MEANS[t.means] || "🧭 Transport"} — ${tFrom(k)} → ${tTo(k)}`, tWhen(t))]); });
    list.forEach((p, i) => { if (p.doc) { const a = rtArrOf(R, list, i), K = RT_PT[p.kind] || RT_PT.other; refs.push([`[data-editpt="${p.id}"]`, annOf(p.doc, `${K[0]} ${nm(p)}`, [a.date ? `${day(a.date)} ${a.time || ""}` : "", p.until ? `until ${day(p.until)}` : ""].filter(Boolean).join(" · "))]); } });
    // reprend l'ordre de l'itinéraire pour numéroter les annexes
    // page A4 : 794 px de large
    const W = 794, H = Math.round(W * 297 / 210), PAD = 34;
    const shoot = async (html) => { const box = document.createElement("div"); box.className = "rt-print"; box.style.cssText = `position:fixed;left:-10000px;top:0;width:${W}px;padding:${PAD}px;background:#fff;`;
      box.innerHTML = html; document.body.appendChild(box);
      refs.forEach(([sel, a]) => { const host = box.querySelector(sel)?.closest(".rt-trip, .rt-pt")?.querySelector(".grow"); if (host) host.insertAdjacentHTML("beforeend", `<div class="rt-annex-ref">📎 Annex ${a.n} — ${esc(a.name)}</div>`); });
      // les emojis des bulles (drapeau, moyen de transport, type de lieu) : html2canvas les décale ; on les dessine nous-mêmes, centrés, en image
      box.querySelectorAll(".rt-pt-flag, .rt-line-ico, .rt-pt-ico").forEach((bub) => { [...bub.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).forEach((n) => {
        const fs = parseFloat(getComputedStyle(bub).fontSize) || 20, sz = Math.round(fs * 1.25), k = 3, cv0 = document.createElement("canvas"); cv0.width = cv0.height = sz * k;
        const cx0 = cv0.getContext("2d"); cx0.font = `${fs * k}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; cx0.textAlign = "center"; cx0.textBaseline = "alphabetic";
        const tx = n.textContent.trim(), m = cx0.measureText(tx), asc = m.actualBoundingBoxAscent || fs * k * .8, desc = m.actualBoundingBoxDescent || fs * k * .2;
        cx0.fillText(tx, sz * k / 2, sz * k / 2 + (asc - desc) / 2); // centre exact de l'emoji dans la bulle
        const im = document.createElement("img"); im.src = cv0.toDataURL(); im.style.cssText = `width:${sz}px;height:${sz}px;display:block;flex:none;`; n.replaceWith(im); }); });
      // la pastille de durée (« 2 h 20 ») : dessinée elle aussi, texte bien centré
      box.querySelectorAll(".rt-line-dur").forEach((pl) => { const tx = pl.textContent.trim(); if (!tx) return; const k = 3, fs = 11, h = 18, cv1 = document.createElement("canvas"), c1 = cv1.getContext("2d");
        c1.font = `800 ${fs * k}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`; const w = Math.ceil(c1.measureText(tx).width / k) + 16; cv1.width = w * k; cv1.height = h * k;
        c1.fillStyle = "#24365a"; c1.beginPath(); c1.roundRect ? c1.roundRect(0, 0, w * k, h * k, h * k / 2) : c1.rect(0, 0, w * k, h * k); c1.fill();
        c1.fillStyle = "#fff"; c1.font = `800 ${fs * k}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`; c1.textAlign = "center"; c1.textBaseline = "alphabetic";
        const m = c1.measureText(tx); c1.fillText(tx, w * k / 2, h * k / 2 + ((m.actualBoundingBoxAscent || fs * k * .72) - (m.actualBoundingBoxDescent || 0)) / 2);
        const im = document.createElement("img"); im.src = cv1.toDataURL(); im.className = "rt-line-dur-img"; im.style.cssText = `width:${w}px;height:${h}px;`; pl.replaceWith(im); });
      await new Promise((r2) => setTimeout(r2, 50));
      // pas de carte coupée entre deux pages : on pousse à la page suivante ce qui déborde
      const blocks = box.querySelectorAll(".rt-print-head, .rt-rights, .rt-print-h, .rt-road > *, .rt-print-ann > *, .rt-print-cov > *");
      for (const el2 of blocks) { const top = el2.offsetTop + (el2.offsetParent === box ? 0 : 0), r0 = el2.getBoundingClientRect(), b0 = box.getBoundingClientRect(); const y = r0.top - b0.top, h = r0.height;
        const pg = Math.floor(y / H), end = y + h; if (h < H - 2 * PAD && end > (pg + 1) * H - PAD) el2.style.marginTop = `${(pg + 1) * H - y + PAD + (parseFloat(getComputedStyle(el2).marginTop) || 0)}px`; }
      const cv = await window.html2canvas(box, { scale: 2, backgroundColor: "#ffffff", useCORS: true, logging: false }); box.remove();
      const pages = Math.max(1, Math.ceil(cv.height / (H * 2)));
      for (let k = 0; k < pages; k++) { const sl = document.createElement("canvas"); sl.width = cv.width; sl.height = H * 2; const cx = sl.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, sl.width, sl.height); cx.drawImage(cv, 0, -k * H * 2);
        const jpg = await pdf.embedJpg(sl.toDataURL("image/jpeg", 0.9)), pg = pdf.addPage([595.28, 841.89]); pg.drawImage(jpg, { x: 0, y: 0, width: 595.28, height: 841.89 }); } };
    // photo de l'artiste (en image intégrée, pour qu'elle passe dans le PDF)
    let photo = ""; try { const { data: ar } = await sb.from("floriqa_artists").select("photo_url").eq("id", b.artist_id).single();
      if (ar?.photo_url) { const bl = await fetch(ar.photo_url).then((r2) => r2.ok ? r2.blob() : null); if (bl) photo = await new Promise((res) => { const f = new FileReader(); f.onload = () => res(String(f.result)); f.readAsDataURL(bl); }); } } catch {}
    const banner = (small, big, sub, ph) => `<div class="rt-print-head ${ph ? "with-ph" : ""}">${ph ? `<img src="${ph}" alt="">` : ""}<div><small>${small}</small><b>${big}</b>${sub ? `<span>${sub}</span>` : ""}</div></div>`;
    const evLine = [evInfo.venue, evInfo.address, [evInfo.city, evInfo.country].filter(Boolean).join(", ")].filter(Boolean).map(esc).join(" · ");
    await shoot(`${banner("ROADMAP", `${esc(b.artist_name || "")} — ${esc(evInfo.name || "")}`, `${evLine}<br>Contract n° ${esc(c.number || "")}`, photo)}
      ${el.querySelector(".rt-rights")?.outerHTML || ""}
      <div class="rt-print-h">Itinerary</div>
      <div class="rt"><div class="rt-road">${endHtml("start", "🛫 Departure")}${roadHtml(R, evInfo, { start: endLabel("start"), end: endLabel("end") }, "transports")}${endHtml("end", "🛬 Arrival (end of the trip)")}</div></div>
      ${ann.length ? `<div class="rt-print-h">Annexes</div><div class="rt-print-ann">${ann.map((a) => `<div>📎 <b>Annex ${a.n}</b> — ${esc(a.name)} <span>(${a.covers.length} step${a.covers.length > 1 ? "s" : ""})</span></div>`).join("")}</div>` : ""}`);
    // annexes : une page de titre (« ce document couvre… », une carte par étape), puis le document
    const st = sb.storage.from("floriqa-contracts");
    for (const a of ann) {
      await shoot(`${banner(`ANNEX ${a.n}`, esc(a.name), "")}<div class="rt-print-h">${a.covers.length > 1 ? `This document covers these ${a.covers.length} steps` : "This document covers this step"}</div>
        <div class="rt-print-cov">${a.covers.map((v) => `<div class="rt-trip"><div class="grow"><b>${esc(v.label)}</b><div class="muted">${esc(v.when || "")}</div></div></div>`).join("")}</div>`);
      const { data: su } = await st.createSignedUrl(a.path, 300); const raw = su?.signedUrl ? await fetch(su.signedUrl).then((r2) => r2.ok ? r2.arrayBuffer() : null).catch(() => null) : null; if (!raw) continue;
      try { if (/\.pdf$/i.test(a.path)) { const dp = await PDFDocument.load(raw, { ignoreEncryption: true }); (await pdf.copyPages(dp, dp.getPageIndices())).forEach((pg) => pdf.addPage(pg)); }
        else if (/\.(png|jpe?g)$/i.test(a.path)) { const im = /\.png$/i.test(a.path) ? await pdf.embedPng(raw) : await pdf.embedJpg(raw), pg = pdf.addPage([595.28, 841.89]), sc = Math.min(535 / im.width, 780 / im.height, 1);
          pg.drawImage(im, { x: (595.28 - im.width * sc) / 2, y: 841.89 - 30 - im.height * sc, width: im.width * sc, height: im.height * sc }); } } catch (e) { console.warn("annex", e); } }
    // numéros de page sur toutes les pages (annexes comprises), pour ne rien mélanger après impression
    { const font = await pdf.embedFont(window.PDFLib.StandardFonts.HelveticaBold), all = pdf.getPages(), N = all.length, { rgb } = window.PDFLib;
      all.forEach((pg, k) => { const { width } = pg.getSize(), txt = `Floriqa roadmap n° ${c.number || ""} — page ${k + 1} / ${N}`, tw = font.widthOfTextAtSize(txt, 9);
        pg.drawRectangle({ x: (width - tw) / 2 - 8, y: 10, width: tw + 16, height: 16, color: rgb(1, 1, 1), opacity: 0.92 });
        pg.drawText(txt, { x: (width - tw) / 2, y: 15, size: 9, font, color: rgb(0.14, 0.21, 0.35) }); }); }
    const blobAll = new Blob([await pdf.save()], { type: "application/pdf" });
    if (!preview) { const a = document.createElement("a"); a.href = URL.createObjectURL(blobAll); a.download = `roadmap-${c.number || "floriqa"}.pdf`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return; }
    const url = URL.createObjectURL(blobAll);
    const ov = document.createElement("div"); ov.className = "confirm-overlay rt-prev";
    ov.innerHTML = `<div class="card rt-prev-box"><div class="rt-box-h"><h3>👁 Roadmap preview</h3><button type="button" class="rt-x" title="Close">✕</button></div><iframe src="${url}#view=FitH"></iframe></div>`;
    document.body.appendChild(ov); const close = () => { ov.remove(); URL.revokeObjectURL(url); document.removeEventListener("keydown", esc2); };
    const esc2 = (e) => { if (e.key === "Escape") close(); }; document.addEventListener("keydown", esc2);
    ov.querySelector(".rt-x").onclick = close; ov.onclick = (e) => { if (e.target === ov) close(); }; };
  el.querySelectorAll(".rt-doc").forEach((a) => a.onclick = (e) => { e.preventDefault(); Floriqa.docOpen(a.dataset.path); });
  const q = (s) => el.querySelector(s);
  if (q("[data-tp-ok]")) q("[data-tp-ok]").onclick = () => saveR({ travel_paid: { doc: q("[data-tp-doc]").value, at: new Date().toISOString() } });
  if (q("[data-tp-undo]")) q("[data-tp-undo]").onclick = () => saveR({ travel_paid: null });
  if (q("[data-tv-ok]")) q("[data-tv-ok]").onclick = () => saveR({ travel_ok: { sig: T.sig, at: new Date().toISOString(), by: me.display_name || user.email } });
  if (q("[data-tv-undo]")) q("[data-tv-undo]").onclick = () => saveR({ travel_ok: null });
  if (q("[data-ret]")) q("[data-ret]").onchange = (e) => saveR({ return_to: e.target.value });
  // départ / arrivée : domicile ou pays + ville, puis confirmation
  el.querySelectorAll("[data-endhome]").forEach((bt) => bt.onclick = () => { const k = bt.dataset.endhome; saveR({ [k]: { home: true, cc: homeCC, city: home }, [`${k}_city`]: home }); });
  el.querySelectorAll("[data-endother]").forEach((bt) => bt.onclick = () => { const k = bt.dataset.endother, v = endOf(k); if (v && !v.home) return; saveR({ [k]: { cc: "", city: "" }, [`${k}_city`]: null }); });
  el.querySelectorAll("[data-endcc]").forEach((f) => f.onchange = () => { const k = f.dataset.endcc; saveR({ [k]: { cc: f.value, city: "" }, [`${k}_city`]: null }); });
  el.querySelectorAll("[data-endcity]").forEach((f) => f.onchange = () => { const k = f.dataset.endcity; saveR({ [k]: { ...endOf(k), home: false, city: f.value.trim() }, [`${k}_city`]: f.value.trim() || null }); });
  el.querySelectorAll("[data-endok]").forEach((bt) => bt.onclick = () => { const k = bt.dataset.endok, v = endOf(k);
    // la ville tapée mais pas encore enregistrée compte aussi
    const typed = el.querySelector(`[data-endcity="${k}"]`)?.value.trim(); const nv = { ...v, ...(typed && !v.home ? { city: typed } : {}) };
    if (!endDone(nv)) return toast("Choose home, or a country and a city first.", "err");
    saveR({ [k]: { ...nv, ok: true, ok_at: new Date().toISOString(), ok_by: me.display_name || user.email }, [`${k}_city`]: nv.city }); });
  el.querySelectorAll("[data-endchange]").forEach((bt) => bt.onclick = () => { const k = bt.dataset.endchange, v = endOf(k); const { ok, ok_at, ok_by, ...rest } = v; saveR({ [k]: rest }); });
  // villes proposées : celles déjà connues pour ce pays (prospects, bookings)
  el.querySelectorAll("[data-endcity]").forEach(async (f) => { const v = endOf(f.dataset.endcity); if (!v?.cc) return;
    const fr = countryName(v.cc, "fr"), en = countryName(v.cc, "en");
    const [{ data: p1 }, { data: p2 }] = await Promise.all([sb.from("floriqa_prospects").select("city").in("country", [fr, en]).not("city", "is", null).limit(2000),
      sb.from("floriqa_bookings").select("city").in("country", [fr, en, v.cc]).not("city", "is", null).limit(500)]);
    const geo = (await Floriqa.geo.cities(v.cc)).map((x) => ({ city: x[0] }));
    const list = [...new Set([...(p1 || []), ...(p2 || []), ...geo].map((x) => String(x.city).trim()).filter(Boolean))].sort((x, y) => x.localeCompare(y));
    const dl = el.querySelector(`#rtc-${f.dataset.endcity}`); if (dl) dl.innerHTML = list.map((c) => `<option value="${esc(c)}">`).join(""); });
  // points d'arrivée (hôtel, festival, aéroport…) et trajets entre deux points
  const pts = () => rtList(c.roadmap || {}), trips = () => ({ ...((c.roadmap || {}).trips || {}) });
  // index dans la chronologie : juste après l'élément « id » (ou au début)
  const posAfter = (tl, id) => id ? tl.findIndex((x) => x.id === id) + 1 : 0;
  // après l'événement : la prochaine contrainte d'horaire déjà connue dans la roadmap (un transport avec son départ, ou une étape datée)
  const nextKnown = (tl, idx) => { const L = pts(), nm = (p) => p ? p.name || p.city || (RT_PT[p.kind] || RT_PT.other)[1] : endLabel("end") || "Arrival";
    const x = tl.slice(idx).find((y) => y.s); if (!x) return "";
    const f = (dt, t) => `${rtWhen({ date: dt.slice(0, 10) })}${t ? ` ${dt.slice(11, 16)}` : ""}`;
    let what = "", when = "";
    if (x.id.startsWith("trip:")) { const k = x.id.slice(5), t = ((c.roadmap || {}).trips || {})[k], i = k === "start" ? 0 : L.findIndex((y) => y.id === k) + 1;
      what = `${RT_MEANS[t.means] || "🧭 Transport"} · ${k === "start" ? endLabel("start") || "Departure" : nm(L[i - 1])} → ${nm(L[i])}`; when = `departs ${f(x.s, !x.sDay)}`; }
    else { const p = L.find((y) => `pt:${y.id}` === x.id); what = `${(RT_PT[p?.kind] || RT_PT.other)[0]} ${nm(p)}`; when = `arrival ${f(x.s, !x.sDay)}`; }
    return `<div class="rt-perfnote rt-perfnext"><span>⏭️</span><div><b>Next known step</b><div>${esc(what)}</div><div class="muted">${esc(when)}</div></div></div>`; };
  // position d'un point : aéroport (liste), adresse exacte (OpenStreetMap), sinon la ville
  const ptPos = async (p) => { if (!p) return null;
    if (p.id === "event") return (evInfo.address && await Floriqa.geo.address([evInfo.address, evInfo.city].filter(Boolean).join(", "), evInfo.cc)) || await Floriqa.geo.address([evInfo.venue, evInfo.city, evInfo.country].filter(Boolean).join(", "), evInfo.cc) || await Floriqa.geo.where(evInfo.cc, evInfo.city);
    if (p.kind === "airport" && p.iata) { const a = (await Floriqa.geo.airports(p.cc)).find((x) => x[0] === p.iata); if (a) return { lat: a[3], lon: a[4] }; }
    return (p.address && await Floriqa.geo.address([p.name, p.address, p.city].filter(Boolean).join(", "), p.cc)) || (p.address && await Floriqa.geo.address([p.address, p.city].filter(Boolean).join(", "), p.cc)) || await Floriqa.geo.where(p.cc, p.city); };
  const endPos = async (k) => { const v = endOf(k); return v ? await Floriqa.geo.where(v.cc, v.city) : null; };
  el.querySelectorAll("[data-addpt]").forEach((bt) => bt.onclick = async (e) => { e?.stopPropagation();
    const list = pts(), after = bt.dataset.addpt, at = after === "start" ? 0 : list.findIndex((x) => x.id === after) + 1;
    window.rtAfterEv = at > rtEvIdx(list);
    const T0 = trips()[after]; // un transport relie déjà ces deux points : le nouveau point se place pendant ce trajet
    const tl0 = rtTimeline(c.roadmap || {}, evDays), tk = `trip:${after}`, tl = T0 ? tl0.filter((x) => x.id !== tk) : tl0, idx = T0 ? (after === "start" ? 0 : posAfter(tl, `pt:${after}`)) : tl.some((x) => x.id === tk) ? posAfter(tl, tk) : after === "start" ? 0 : posAfter(tl, `pt:${after}`);
    window.rtNextKnown = window.rtAfterEv ? nextKnown(tl, idx) : "";
    const bnd0 = rtBounds(tl, idx); if (T0) { const d0 = rtDT(T0.date, T0.dep); if (d0 && (!bnd0.min || d0 > bnd0.min)) bnd0.min = d0; }
    const v = await pointDialog(null, at === 0 ? endOf("start") : list[at - 1], bnd0, [rtBackHotel(c.roadmap || {}, list, at), rtBackHotel(c.roadmap || {}, list, at, "airport")].filter(Boolean)); if (!v) return;
    const add = [{ id: crypto.randomUUID(), ...v }];
    // aéroport, gare, port : ça va par paire (on part de l'un, on arrive à l'autre) — si c'est un départ, on demande tout de suite l'arrivée
    if (RT_PAIR.includes(v.kind) && !rtClosesPair(list, at, v.kind)) {
      const w2 = await pointDialog({ kind: v.kind, _pair: true }, v, rtBounds(tl, idx));
      if (!w2) return toast(`${(RT_PT[v.kind] || RT_PT.other)[1]}s go in pairs: nothing was added.`, "err");
      add.push({ id: crypto.randomUUID(), ...w2 }); }
    list.splice(at, 0, ...add);
    if (!T0) return saveR({ points: list });
    // le transport qui reliait A à B : jusqu'au nouveau point seulement, ou il continue ensuite jusqu'à B ?
    const X = add.at(-1), A = after === "start" ? (endOf("start")?.city || "Departure") : (list[at - 1]?.name || "the previous point"), B = list[at + add.length] ? (list[at + add.length].name || list[at + add.length].city || "the next point") : (endOf("end")?.city || "the arrival");
    const how = await rtDialog("🧭 The transport already planned", `<div class="rt-route"><span>${esc(A)}</span><b>→</b><span>${esc(B)}</span></div>
      <p class="rt-hint">A ${esc(RT_MEANS[T0.means] || "transport")} was planned from ${esc(A)} to ${esc(B)}. You added <b>${esc(X.name || X.city || "a stop")}</b> in between.</p>
      <select name="how" hidden><option value="both">both</option><option value="to">to</option></select>
      <div class="rt-kinds rt-how" data-tiles="how"><button type="button" data-v="both" class="on"><span>🔁</span>Same transport: ${esc(A)} → ${esc(X.name || "stop")} → ${esc(B)}<small>It waits and takes the artist on afterwards</small></button>
        <button type="button" data-v="to"><span>➡️</span>Only to ${esc(X.name || "the stop")}<small>Add the next transport yourself</small></button></div>`, (w) => w.querySelector("[name=how]").value);
    const tt = trips(), dur = (t0, d1, t1) => rtDur(t0.date, t0.dep, d1, t1, d1 === t0.date).min;
    // jusqu'au nouveau point : il arrive à l'heure où il faut y être
    tt[after] = { ...T0, arr_date: X.date || T0.date, arr: X.time || T0.arr, dur: X.time ? dur(T0, X.date || T0.date, X.time) : T0.dur };
    if (how !== "both") return saveR({ points: list, trips: tt });
    await saveR({ points: list, trips: tt, phase: "transports" });
    // la suite (même moyen, même payeur, même document) : on ouvre la fenêtre du trajet pour caler l'heure de départ
    toast("Now set when the same transport leaves the stop."); const k2 = X.id;
    let b2 = null; for (let n = 0; n < 40 && !b2; n++) { await new Promise((r2) => setTimeout(r2, 100)); b2 = el.querySelector(`[data-trip="${k2}"]`); }
    if (b2) { window._rtPrefill = { means: T0.means, by: T0.by, doc: T0.doc || "", date: X.date || T0.date, arr_date: T0.arr_date || T0.date, arr: T0.arr }; b2.click(); }
  });
  el.querySelectorAll("[data-editpt]").forEach((bt) => bt.onclick = async () => {
    const list = pts(), k = list.findIndex((x) => x.id === bt.dataset.editpt); window.rtAfterEv = k > rtEvIdx(list);
    const tl0 = rtTimeline(c.roadmap || {}, evDays), i0 = tl0.findIndex((x) => x.id === `pt:${list[k].id}`), tl = tl0.filter((_, i) => i !== i0);
    window.rtNextKnown = window.rtAfterEv ? nextKnown(tl, i0) : "";
    const v = await pointDialog(list[k], k ? list[k - 1] : endOf("start"), rtBounds(tl, i0)); if (!v) return;
    list[k] = { ...list[k], ...v }; saveR({ points: list });
  });
  el.querySelectorAll("[data-delpt]").forEach((bt) => bt.onclick = () => {
    const list = pts(), k = list.findIndex((x) => x.id === bt.dataset.delpt);
    if (!confirm(`Remove “${list[k].name || "this point"}” and the transport that leaves from it?`)) return;
    const t = trips(); delete t[list[k].id]; list.splice(k, 1); saveR({ points: list, trips: t });
  });
  el.querySelectorAll("[data-mvpt]").forEach((bt) => bt.onclick = () => {
    const [id, d] = bt.dataset.mvpt.split(":"), list = pts(), k = list.findIndex((x) => x.id === id), j = k + +d;
    if (j < 0 || j >= list.length) return; [list[k], list[j]] = [list[j], list[k]]; saveR({ points: list });
  });
  el.querySelectorAll("[data-trip]").forEach((bt) => bt.onclick = async () => {
    const t = trips(), k = bt.dataset.trip;
    const L = pts(), ni = k === "start" ? 0 : L.findIndex((x) => x.id === k) + 1, nxt = L[ni]; window.rtAfterEv = ni > rtEvIdx(L);
    // le point d'arrivée de ce transport prend son heure : il ne sert pas de limite (sauf le lieu de l'événement, dont le jour est fixé)
    const skipNext = nxt && nxt.id !== "event" && !nxt.event_here && !(nxt.time && !nxt.via) ? `pt:${nxt.id}` : "";
    const tl = rtTimeline(c.roadmap || {}, evDays).filter((x) => x.id !== `trip:${k}` && x.id !== skipNext), idx = k === "start" ? 0 : posAfter(tl, `pt:${k}`);
    window.rtNextKnown = window.rtAfterEv ? nextKnown(tl, idx) : "";
    const prv = k === "start" ? null : L[ni - 1], pk = prv?.kind, nk = nxt?.kind;
    const allowed = pk === "airport" && nk === "airport" ? ["plane"] : pk === "station" && nk === "station" ? ["train", "bus"] : pk === "port" && nk === "port" ? ["boat"] : ["car", "taxi", "transfer", "bus", "walk"];
    const geo = Promise.all([prv ? ptPos(prv) : endPos("start"), nxt ? ptPos(nxt) : endPos("end")]).then(async ([a, z]) => a && z ? { km: Floriqa.geo.km(a, z), drive: await Floriqa.geo.drive(a, z) } : null);
    const pre = window._rtPrefill; window._rtPrefill = null;
    const v = await tripDialog(t[k] || pre || null, d.travel?.means || [], bt.dataset.from, bt.dataset.to, rtBounds(tl, idx), allowed, geo); if (!v) return;
    t[k] = v;
    if (skipNext && v.arr) { const list = L.map((x) => x.id === nxt.id ? { ...x, date: v.arr_date || v.date, time: v.arr, via: true } : x); saveR({ trips: t, points: list }); }
    else saveR({ trips: t });
  });
  el.querySelectorAll("[data-deltrip]").forEach((bt) => bt.onclick = () => {
    if (!confirm("Remove this transport?")) return; const t = trips(); delete t[bt.dataset.deltrip]; saveR({ trips: t });
  });
  el.querySelectorAll(".rt-stop [data-sf]").forEach((f) => f.onchange = () => {
    const k = f.closest(".rt-stop").dataset.sk, st = { ...((c.roadmap || {}).stops || {}) }, cur = { ...(st[k] || {}), [f.dataset.sf]: f.value.trim() };
    if (cur.layover !== "night") delete cur.stay;
    st[k] = cur; saveR({ stops: st });
  });
  Floriqa.legsWire(el, { booking: b, legs: legs || [], ctx, onDone: () => { Floriqa.mountDocs($("#docBox"), b.id, { edit: true }); mountTravel(el, b, c); } });
  // sur place : hôtel (nom), même lieu que l'événement, pas d'hôtel
  el.querySelectorAll("[data-site]").forEach((f) => f.onchange = () => { const cur = { ...((c.roadmap || {}).site || {}) }, k = f.dataset.site;
    cur[k] = f.type === "checkbox" ? f.checked : f.value.trim(); saveR({ site: cur }); });
  // demander au promoteur : la question va dans la réponse (on l'envoie ensuite depuis la conversation)
  el.querySelectorAll("[data-ask]").forEach((bt) => bt.onclick = (e) => { e.stopPropagation(); let o = {}; try { o = JSON.parse(bt.dataset.ask); } catch {}
    const fr = c.lang !== "en", who = (b.promoter || "").trim();
    const text = o.k === "driver" ? (fr ? `Pour le trajet ${o.a} → ${o.b} (${o.when}) : pouvez-vous nous confirmer le nom et le numéro de téléphone de la personne qui récupère ${b.artist_name} ?` : `For the transfer ${o.a} → ${o.b} (${o.when}): could you confirm the name and phone number of the person picking ${b.artist_name} up?`)
      : o.k === "ticket" ? (fr ? `Pour le trajet ${o.a} → ${o.b} (${o.when}) : pouvez-vous nous envoyer le billet de ${b.artist_name} ?` : `For the trip ${o.a} → ${o.b} (${o.when}): could you send us ${b.artist_name}'s ticket?`)
      : o.by === "promoter" ? (fr ? `Pour le trajet ${o.a} → ${o.b}${o.when ? ` (${o.when})` : ""} : comment est-il prévu ? Si quelqu'un récupère ${b.artist_name}, merci de nous indiquer son nom et son numéro de téléphone.` : `For the transfer ${o.a} → ${o.b}${o.when ? ` (${o.when})` : ""}: how is it organised? If someone picks ${b.artist_name} up, please send us their name and phone number.`)
      : (fr ? `Pour le trajet ${o.a} → ${o.b}${o.when ? ` (${o.when})` : ""} : est-ce que vous pouvez le prendre en charge (par exemple un chauffeur) ? Si oui, merci de nous indiquer le nom et le numéro de la personne.` : `For the transfer ${o.a} → ${o.b}${o.when ? ` (${o.when})` : ""}: could you take care of it (a driver, for example)? If so, please send us the person's name and phone number.`);
    if (!replyInsert(text)) return toast("Open the conversation to add the question.", "err");
    const ta = $("#msgForm textarea[name=body]"); if (ta) { ta.focus(); ta.scrollIntoView({ behavior: "smooth", block: "center" }); }
    toast("Question added to your reply to the promoter."); });
  // un billet enregistré depuis la conversation ou les fichiers : la section se met à jour
  if (window._rtDocs) window.removeEventListener("floriqa-docs", window._rtDocs);
  window._rtDocs = (ev) => { if (ev.detail === b.id && document.body.contains(el)) mountTravel(el, b, c); };
  window.addEventListener("floriqa-docs", window._rtDocs);
}

// ---------- formulaire du contrat ----------
// aperçu du contrat dans la page, avec bouton PDF
// tampon et signature de l'agence (Réglages) : images ajoutées en bas du contrat, côté Agence
let _agImg = null;
function agencyImages(fresh) {
  if (_agImg && !fresh) return _agImg;
  const one = async (k) => {
    const { data } = await sb.storage.from("floriqa-contracts").createSignedUrl(`agency/${k}`, 300);
    if (!data?.signedUrl) return "";
    const r = await fetch(data.signedUrl); if (!r.ok) return "";
    const bl = await r.blob();
    return await new Promise((res) => { const f = new FileReader(); f.onload = () => res(String(f.result)); f.onerror = () => res(""); f.readAsDataURL(bl); });
  };
  return _agImg = Promise.all([one("signature"), one("stamp")]).then(async ([sigRaw, stampRaw]) => {
    const [sig, st] = await Promise.all([inkClean(sigRaw, "#1e3190"), inkClean(stampRaw, null)]);
    return { signature: sig?.url || "", stamp: st?.url || "", seal: sealMerge(sig, st), _sig: sig, _st: st };
  }).catch(() => ({ signature: "", stamp: "" }));
}
// photo -> encre seule sur fond transparent (papier retiré, couleur d'encre unie), recadrée
async function inkClean(url, color) {
  if (!url) return null;
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  const k = Math.min(1, 1800 / Math.max(img.width, img.height)), w = Math.round(img.width * k), h = Math.round(img.height * k);
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h), p = d.data, n = w * h;
  // fond du papier estimé localement (ombres, lumière inégale de la photo) : pixel le plus clair de chaque case, lissé
  const cs = Math.max(8, Math.round(Math.min(w, h) / 18)), gw = Math.ceil(w / cs), gh = Math.ceil(h / cs), G = new Float32Array(gw * gh * 3);
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    const L = []; for (let y = gy * cs; y < Math.min(h, (gy + 1) * cs); y += 2) for (let xx = gx * cs; xx < Math.min(w, (gx + 1) * cs); xx += 2) { const i = (y * w + xx) * 4; L.push([0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2], i]); }
    L.sort((u, v) => v[0] - u[0]); const top = L.slice(0, Math.max(1, Math.floor(L.length * 0.2)));
    let sr = 0, sg = 0, sb = 0; top.forEach(([, i]) => { sr += p[i]; sg += p[i + 1]; sb += p[i + 2]; });
    const j = (gy * gw + gx) * 3; G[j] = sr / top.length; G[j + 1] = sg / top.length; G[j + 2] = sb / top.length;
  }
  const S = new Float32Array(G.length);
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) for (let ch = 0; ch < 3; ch++) {
    let t = 0, m = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = gy + dy, xx = gx + dx; if (yy < 0 || xx < 0 || yy >= gh || xx >= gw) continue; t += Math.max(G[(yy * gw + xx) * 3 + ch], 0); m++; }
    S[(gy * gw + gx) * 3 + ch] = t / m;
  }
  const bgAt = (xx, y, ch) => { const fx = Math.min(gw - 1.001, Math.max(0, xx / cs - 0.5)), fy = Math.min(gh - 1.001, Math.max(0, y / cs - 0.5)), x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, x1 = Math.min(gw - 1, x0 + 1), y1 = Math.min(gh - 1, y0 + 1), q = (a, b) => S[(b * gw + a) * 3 + ch];
    return (q(x0, y0) * (1 - tx) + q(x1, y0) * tx) * (1 - ty) + (q(x0, y1) * (1 - tx) + q(x1, y1) * tx) * ty; };
  // écart au papier (seulement ce qui est plus sombre) -> opacité de l'encre
  const lo = color ? 18 : 30, span = color ? 26 : 60;
  const al = new Float32Array(n); let ir = 0, ig = 0, ib = 0, iw = 0;
  for (let i = 0; i < n; i++) {
    const xx = i % w, y = (i / w) | 0, R = bgAt(xx, y, 0), Gg = bgAt(xx, y, 1), B = bgAt(xx, y, 2);
    const dr = R - p[i * 4], dg = Gg - p[i * 4 + 1], db = B - p[i * 4 + 2];
    const dist = Math.sqrt(Math.max(0, dr) ** 2 + Math.max(0, dg) ** 2 + Math.max(0, db) ** 2);
    // courbe en S : bords nets, encre bien couvrante (moins de flou)
    let a = Math.max(0, Math.min(1, (dist - lo) / span)); a = a * a * (3 - 2 * a); a = a < 0.08 ? 0 : Math.min(1, a * 1.15); al[i] = a;
    if (a > 0.7) { ir += p[i * 4] * a; ig += p[i * 4 + 1] * a; ib += p[i * 4 + 2] * a; iw += a; }
  }
  // signature : bords lissés (pas d'ondulations) -> flou léger de la forme, puis seuil net = trait droit et propre
  if (color) {
    const orig = Float32Array.from(al); // trait d'origine, gardé pour remettre les détails fins effacés par le lissage
    const R = Math.max(2, Math.round(Math.max(w, h) / 260));
    for (let pass = 0; pass < 3; pass++) {
      const t = Float32Array.from(al);
      for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) { let sum = 0, m = 0; for (let k = -R; k <= R; k++) { const q = xx + k; if (q >= 0 && q < w) { sum += t[y * w + q]; m++; } } al[y * w + xx] = sum / m; }
      const t2 = Float32Array.from(al);
      for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) { let sum = 0, m = 0; for (let k = -R; k <= R; k++) { const q = y + k; if (q >= 0 && q < h) { sum += t2[q * w + xx]; m++; } } al[y * w + xx] = sum / m; }
    }
    for (let i = 0; i < n; i++) { let a = (al[i] - 0.34) / 0.18; a = a <= 0 ? 0 : a >= 1 ? 1 : a * a * (3 - 2 * a); al[i] = a; }
    // calque de la signature d'origine (légèrement adouci) par-dessus : les détails fins reviennent, les manques sont comblés
    const o2 = Float32Array.from(orig);
    for (let y = 1; y < h - 1; y++) for (let xx = 1; xx < w - 1; xx++) { const i = y * w + xx; o2[i] = (orig[i] * 4 + orig[i - 1] + orig[i + 1] + orig[i - w] + orig[i + w]) / 8; }
    for (let i = 0; i < n; i++) { let o = (o2[i] - 0.35) / 0.3; o = o <= 0 ? 0 : o >= 1 ? 1 : o * o * (3 - 2 * o); if (o > al[i]) al[i] = o; }
  }
  // tampon : léger masque de netteté
  if (!color) { const t = Float32Array.from(al), amt = 0.8;
    for (let y = 1; y < h - 1; y++) for (let xx = 1; xx < w - 1; xx++) {
      const i = y * w + xx, m = (t[i - w - 1] + t[i - w] + t[i - w + 1] + t[i - 1] + t[i] + t[i + 1] + t[i + w - 1] + t[i + w] + t[i + w + 1]) / 9;
      let a = t[i] + amt * (t[i] - m); a = a < 0.12 ? 0 : a > 0.75 ? 1 : (a - 0.12) / 0.63; al[i] = a;
    } }
  // grain d'encre réaliste sur le tampon seulement (la signature reste un trait net)
  if (!color) for (let i = 0; i < n; i++) if (al[i] > 0.6) al[i] *= 0.84 + 0.16 * Math.random();
  let [r, g, b] = color ? [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)] : iw ? [ir / iw, ig / iw, ib / iw] : [30, 60, 160];
  if (!color) { // encre du tampon : couleur plus franche
    const mx = Math.max(r, g, b, 1), f = Math.min(1.6, 200 / mx); r = Math.min(255, r * f * 0.85); g = Math.min(255, g * f * 0.85); b = Math.min(255, b * f);
  }
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let i = 0; i < n; i++) {
    p[i * 4] = r; p[i * 4 + 1] = g; p[i * 4 + 2] = b; p[i * 4 + 3] = Math.round(al[i] * 255);
    if (al[i] > 0.5) { const xx = i % w, yy = (i / w) | 0; if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; }
  }
  x.putImageData(d, 0, 0);
  if (x1 <= x0 || y1 <= y0) return null;
  const pad = 6; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const o = document.createElement("canvas"); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
  o.getContext("2d").drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return { canvas: o, url: o.toDataURL("image/png") };
}
// signature posée sur le tampon, comme signée à la main sur le contrat
// variations propres à chaque contrat (même contrat = même rendu) : rotations, glissement et taille de la signature
function seededRandom(seed) {
  let h = 1779033703 ^ String(seed).length;
  for (let i = 0; i < String(seed).length; i++) { h = Math.imul(h ^ String(seed).charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
function sealFor(imgs, seed) {
  if (!imgs) return imgs;
  return { ...imgs, seal: sealMerge(imgs._sig, imgs._st, seededRandom(seed ?? Math.random())) };
}
// imperfections propres à chaque contrat : tracé légèrement ondulé (main pas tout à fait identique) et pression d'encre variable
function sigVariant(src, rnd) {
  const w = src.width, h = src.height, pad = Math.ceil(Math.max(w, h) * 0.02);
  const a = document.createElement("canvas"); a.width = w + pad * 2; a.height = h + pad * 2;
  const x = a.getContext("2d");
  // ondulation horizontale (bandes de 2 px décalées selon une courbe douce)
  const A1 = h * (0.004 + rnd() * 0.008), f1 = (1.5 + rnd() * 2.5) * Math.PI * 2 / h, p1 = rnd() * 6.28, A1b = A1 * 0.5 * rnd(), f1b = f1 * (2 + rnd() * 2);
  for (let y = 0; y < h; y += 2) x.drawImage(src, 0, y, w, 2, pad + A1 * Math.sin(y * f1 + p1) + A1b * Math.sin(y * f1b), pad + y, w, 2);
  // ondulation verticale
  const b = document.createElement("canvas"); b.width = a.width; b.height = a.height;
  const y2 = b.getContext("2d"), A2 = w * (0.004 + rnd() * 0.008), f2 = (1.5 + rnd() * 2.5) * Math.PI * 2 / w, p2 = rnd() * 6.28;
  for (let xx = 0; xx < a.width; xx += 2) y2.drawImage(a, xx, 0, 2, a.height, xx, A2 * Math.sin(xx * f2 + p2), 2, a.height);
  // pression du stylo : zones un peu plus claires, différentes à chaque fois
  const g = 6, n = document.createElement("canvas"); n.width = g; n.height = g;
  const nx = n.getContext("2d"), id = nx.createImageData(g, g);
  for (let i = 0; i < g * g; i++) { id.data[i * 4 + 3] = Math.round(255 * (0.72 + 0.28 * rnd())); }
  nx.putImageData(id, 0, 0);
  y2.globalCompositeOperation = "destination-in"; y2.imageSmoothingEnabled = true; y2.imageSmoothingQuality = "high";
  y2.drawImage(n, 0, 0, b.width, b.height);
  return b;
}
function sealMerge(sig, st, rnd) {
  if (!sig && !st) return "";
  if (!sig || !st) return (sig || st).url;
  const S0 = st.canvas, G = rnd ? sigVariant(sig.canvas, rnd) : sig.canvas;
  const sign = () => (rnd() < 0.5 ? -1 : 1), rad = (deg) => (deg * Math.PI) / 180;
  // tampon et signature pivotent chacun de 0 à 7°, dans un sens au hasard ; signature : glisse de -5 % à +5 %, grandit de 0 à 6 %
  const [rotS, rotG, slide, grow] = rnd ? [sign() * rad(rnd() * 7), sign() * rad(rnd() * 7), (rnd() * 2 - 1) * 0.05, 1 + rnd() * 0.06] : [0, 0, 0, 1];
  // légère déformation de la signature : inclinaison (± 4°) et étirement largeur / hauteur (± 4 %)
  const [skew, stretch] = rnd ? [Math.tan(rad((rnd() * 2 - 1) * 4)), 1 + (rnd() * 2 - 1) * 0.04] : [0, 1];
  // la signature fait 2,1 × la hauteur du tampon ; on ne l'agrandit jamais au-delà de sa taille réelle : c'est le tampon qui s'adapte
  const f = Math.min(1, G.height / (S0.height * 2.1 * grow)), sw = S0.width * f, H = S0.height * f;
  const gh = H * 2.1 * grow, gw = G.width * (gh / G.height);
  const cxS = sw / 2, cyS = H / 2; // centre du tampon (repère sans marge)
  const cxG = sw * (0.24 + slide) + gw / 2, cyG = H * 0.6;
  const box = (w, h, r) => [Math.abs(w * Math.cos(r)) + Math.abs(h * Math.sin(r)), Math.abs(w * Math.sin(r)) + Math.abs(h * Math.cos(r))];
  const [bsw, bsh] = box(sw, H, rotS), [bgw0, bgh] = box(gw * stretch + Math.abs(skew) * gh, gh, rotG), bgw = bgw0;
  const minX = Math.min(cxS - bsw / 2, cxG - bgw / 2), maxX = Math.max(cxS + bsw / 2, cxG + bgw / 2);
  const minY = Math.min(cyS - bsh / 2, cyG - bgh / 2), maxY = Math.max(cyS + bsh / 2, cyG + bgh / 2);
  const c = document.createElement("canvas"); c.width = Math.ceil(maxX - minX) + 2; c.height = Math.ceil(maxY - minY) + 2;
  const x = c.getContext("2d"); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
  const put = (img, cx, cy, w, h, r, alpha, mode, sk = 0, st = 1) => { x.save(); x.globalAlpha = alpha; x.globalCompositeOperation = mode; x.translate(cx - minX + 1, cy - minY + 1); x.rotate(r); x.transform(st, 0, sk, 1, 0, 0); x.drawImage(img, -w / 2, -h / 2, w, h); x.restore(); };
  put(S0, cxS, cyS, sw, H, rotS, 0.92, "source-over");
  put(G, cxG, cyG, gw, gh, rotG, 1, "multiply", skew, stretch);
  return c.toDataURL("image/png");
}
async function previewContract(c) {
  // notre signature et notre cachet n'apparaissent que sur le contrat actif (après paiement)
  if (c.status !== "signed") c = { ...c, agency_sign: null, agency_images: {} };
  if (!c.agency_images) {
    // contrat déjà envoyé : son tampon signé enregistré, toujours le même
    let saved = "";
    if (c.data?.seal_path) {
      const { data } = await sb.storage.from("floriqa-contracts").createSignedUrl(c.data.seal_path, 300);
      if (data?.signedUrl) { try { const bl = await (await fetch(data.signedUrl)).blob(); saved = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(String(f.result)); f.onerror = () => r(""); f.readAsDataURL(bl); }); } catch {} }
    }
    c = { ...c, agency_images: saved ? { seal: saved } : sealFor(await agencyImages(), c.number && c.number !== "(draft)" ? `${c.number}-v${c.data?.version || 1}` : null) };
  }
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
      <span class="badge ${["awaiting_docs", "confirmed"].includes(x.b.status) ? "accepted" : x.b.status === "new" ? "new" : "in_progress"}">${esc(x.b.status)}</span></div>`).join("")}`).join("")
    || `<p class="muted">No upcoming dates yet. (Exact dates are known for requests sent with the new form.)</p>`);
  $$("[data-cal]", box).forEach((x) => x.onclick = () => showBooking(x.dataset.cal));
}

// ---------- événement reporté ou annulé ----------
// report, mêmes lieu et conditions -> mise à jour du contrat (avenant) signée par l'agence et envoyée au promoteur
// report, lieu ou conditions qui changent -> retour en négociation, nouveau contrat ; l'artiste doit accepter les nouvelles conditions
// annulation -> statut « Cancelled » avec la raison
const pp24 = (t) => { const m = String(t || "").match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i); if (!m) return ""; const h = (+m[1] % 12) + (m[3].toUpperCase() === "PM" ? 12 : 0); return `${String(h).padStart(2, "0")}:${m[2]}`; };
const pp12 = (v) => { const [h, m] = String(v).split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const ppDay = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }); };
const ppIso = (label) => { const t = Date.parse(String(label || "").replace(/^[A-Za-z]+,?\s*/, "") + " 12:00"); if (!isFinite(t)) return ""; const x = new Date(t); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
const ppDur = (a, z) => { const mn = (v) => { const [h, m] = v.split(":").map(Number); return h * 60 + m; }; let d = mn(z) - mn(a); if (d <= 0) d += 1440; return `${Math.floor(d / 60)} h${d % 60 ? " " + String(d % 60).padStart(2, "0") : ""}`; };
const ppList = (list) => (list || []).map((x) => `${x.date}${x.time ? ` · ${x.time}` : ""}`).join(" / ");
// champs de la demande recalculés depuis la liste des performances (même format que le formulaire de booking)
function ppBookingFields(list) {
  const multi = list.length > 1, pre = (x, v) => multi ? `${x.date}: ${v}` : v;
  return {
    dates: [...new Set(list.map((x) => x.date))].join(", "), event_days: [...new Set(list.map((x) => x.iso))].sort(),
    perf_time: list.map((x) => pre(x, x.time)).join("; "), duration: list.map((x) => pre(x, x.duration)).join("; "),
    perf_type: list.map((x) => pre(x, x.type || "—")).join("; "), b2b: !list.some((x) => x.b2b) ? "" : list.map((x) => pre(x, x.b2b || "—")).join("; "),
  };
}
async function ppSeal(c) {
  if (c.data?.seal_path) {
    const { data } = await sb.storage.from("floriqa-contracts").createSignedUrl(c.data.seal_path, 300);
    if (data?.signedUrl) try { const bl = await (await fetch(data.signedUrl)).blob(); return await new Promise((r) => { const f = new FileReader(); f.onload = () => r(String(f.result)); f.onerror = () => r(""); f.readAsDataURL(bl); }); } catch {}
  }
  return sealFor(await agencyImages(), `${c.number}-v${c.data?.version || 1}`)?.seal || "";
}
const CANCEL_REASONS = ["Cancelled by the promoter", "Force majeure", "Cancelled on the artist's side", "Postponed — new conditions declined by the artist", "Other"];

function openPostpone(b, c, a, reload, start = "postpone") {
  const en = (c?.lang || (b.deal?.contract?.lang)) === "en";
  const perfs = (c?.data?.performances?.length ? c.data.performances : Floriqa.parsePerformances(b)).filter((x) => x.date || x.time);
  const t0 = new Date(); t0.setDate(t0.getDate() + 1); const tomorrow = t0.toISOString().slice(0, 10);
  const w = document.createElement("div");
  w.className = "confirm-overlay"; w.style.alignItems = "flex-start"; w.style.overflow = "auto";
  w.innerHTML = `<div class="card confirm-box pp-box" role="dialog" aria-modal="true">
    <h3>Postpone or cancel the event</h3>
    <div class="pp-tabs"><label><input type="radio" name="pp_mode" value="postpone" ${start === "postpone" ? "checked" : ""}> Postponed to a new date</label>
      <label><input type="radio" name="pp_mode" value="cancel" ${start === "cancel" ? "checked" : ""}> Cancelled</label></div>
    <div data-sec="postpone">
      ${perfs.map((x, i) => { const [s, e] = String(x.time || "").split(/\s*[–—-]\s*(?=\d)/); return `<div class="pp-perf" data-i="${i}">
        <div class="pp-was">${perfs.length > 1 ? `<b>Performance ${i + 1}</b> · ` : ""}was <b>${esc(x.date || "—")}</b>${x.time ? ` · ${esc(x.time)}` : ""}</div>
        <div class="pp-row"><label class="field"><span>New date</span><input type="date" name="d" min="${tomorrow}" value=""></label>
          <label class="field"><span>Starts</span><input type="time" name="s" value="${pp24(s)}"></label>
          <label class="field"><span>Ends</span><input type="time" name="e" value="${pp24(e)}"></label></div></div>`; }).join("")}
      <p class="pp-q">Same venue and same conditions?</p>
      <div class="pp-tabs"><label><input type="radio" name="pp_same" value="yes" checked> Yes — only the date changes</label>
        <label><input type="radio" name="pp_same" value="no"> No — the venue or conditions change</label></div>
      <div data-hint="no">
        <p class="muted pp-hint">The booking goes back to <b>In negotiation</b> with the current deal terms pre-filled. You agree the new conditions with the promoter, then send a <b>new contract</b>, which mentions the sums already paid. The artist must first accept the new proposal in their panel.</p>
        <div class="row2"><label class="field"><span>Venue</span><input type="text" name="venue" value="${esc(b.venue || "")}"></label>
          <label class="field"><span>City</span><input type="text" name="city" value="${esc(b.city || "")}"></label></div>
        <label class="field"><span>Already paid by the promoter (${esc(c?.data?.fee_currency || "")})</span><input type="text" name="paid" inputmode="decimal" value="${c ? FloriqaContract.totals({ ...c.data, commission_pct: c.data?.commission_pct ?? c.commission_pct }, c.lang).atSign : ""}"></label>
        <label class="field"><span>What changes — shown to the artist</span><textarea name="what" rows="3" placeholder="e.g. New venue: open-air stage, no dressing room, capacity 800"></textarea></label>
      </div>
      <label class="field" data-hint="yes"><span>Note in the update (optional)</span><input type="text" name="note" placeholder="e.g. Postponed because of the weather alert"></label>
    </div>
    <div data-sec="cancel">
      <label class="field"><span>Reason</span><select name="reason">${CANCEL_REASONS.map((r) => `<option>${esc(r)}</option>`).join("")}</select></label>
      <label class="field"><span>Details (internal — the artist's team sees it)</span><textarea name="cnote" rows="3"></textarea></label>
      <p class="muted pp-hint">The booking becomes <b>Cancelled</b>. No e-mail is sent to the promoter: write to them in the conversation if needed. What happens to the sums already paid follows the contract.</p>
    </div>
    <div class="toolbar" style="justify-content:flex-end;margin-top:1rem"><button class="btn" data-no>Close</button><button class="btn primary" data-yes>Continue</button></div></div>`;
  document.body.appendChild(w);
  const q = (s) => w.querySelector(s), mode = () => q("[name=pp_mode]:checked").value, same = () => q("[name=pp_same]:checked").value === "yes";
  const paint = () => {
    q('[data-sec="postpone"]').style.display = mode() === "postpone" ? "" : "none"; q('[data-sec="cancel"]').style.display = mode() === "cancel" ? "" : "none";
    w.querySelectorAll('[data-hint="yes"]').forEach((x) => x.style.display = same() ? "" : "none"); q('[data-hint="no"]').style.display = same() ? "none" : "";
    q("[data-yes]").textContent = mode() === "cancel" ? "Cancel the booking" : same() ? "Prepare the contract update" : "Reopen the negotiation";
    q("[data-yes]").classList.toggle("danger", mode() === "cancel"); q("[data-yes]").classList.toggle("primary", mode() !== "cancel");
  };
  w.addEventListener("change", paint); paint();
  if (!c) { q('[name=pp_mode][value="postpone"]').disabled = true; }
  const close = () => w.remove();
  q("[data-no]").onclick = close; w.addEventListener("click", (e) => { if (e.target === w) close(); });
  q("[data-yes]").onclick = async () => {
    if (mode() === "cancel") return ppCancel(b, q("[name=reason]").value, q("[name=cnote]").value.trim(), close, reload);
    const rows = [...w.querySelectorAll(".pp-perf")], neu = [];
    for (const r of rows) {
      const d = r.querySelector("[name=d]").value, s = r.querySelector("[name=s]").value, e = r.querySelector("[name=e]").value, x = perfs[+r.dataset.i];
      if (!d) { r.querySelector("[name=d]").focus(); return toast("Choose the new date.", "err"); }
      if (!s || !e) { r.querySelector("[name=s]").focus(); return toast("Choose when the set starts and ends.", "err"); }
      neu.push({ iso: d, date: ppDay(d), time: `${pp12(s)} – ${pp12(e)}`, duration: ppDur(s, e), b2b: x.b2b || "", type: x.type || "" });
    }
    neu.sort((x, y) => (x.iso + x.time).localeCompare(y.iso + y.time));
    const opts = { neu, old: perfs, note: q("[name=note]").value.trim(), venue: q("[name=venue]").value.trim(), city: q("[name=city]").value.trim(), paid: q("[name=paid]").value.replace(",", ".").replace(/[^\d.]/g, ""), what: q("[name=what]").value.trim() };
    if (same()) ppUpdate(b, c, a, opts, close, reload, en); else ppRenegotiate(b, c, opts, close, reload, en);
  };
}

const ppSay = async (b, text, extra = {}) => {
  const { data: m, error } = await sb.from("floriqa_messages").insert({ booking_id: b.id, author: user.id, author_name: me.display_name, body: text, author_kind: "manager", visibility: "external", ...extra }).select().single();
  if (error) { toast("Error: " + error.message, "err"); return null; }
  return { m, r: await mail({ type: "message", id: m.id }) };
};
const ppDealReset = (b, neu) => ({ ...(b.deal || {}), contract: { ...(b.deal?.contract || {}), perf_choice: neu.map((x) => x.type || ""), perf_off: [], b2b_off: [], perf_edit: {} } });

// mêmes conditions : mise à jour du contrat (avenant)
async function ppUpdate(b, c, a, o, close, reload, en) {
  const n = (c.data?.amendments?.length || 0) + 1, now = new Date().toISOString(), who = (b.promoter || "").trim();
  const neuC = o.neu.map(({ iso, ...x }) => x);
  const text = en
    ? `Hello ${who},\n\nFollowing the postponement of ${b.event}, please find attached update no. ${n} to contract no. ${c.number}, already signed by our agency.\n\nThe performance moves from ${ppList(o.old)} to ${ppList(neuC)}. Everything else in the contract remains unchanged, and the sums already paid apply to the new date.\n\nPlease reply to this e-mail with the update signed by you.\n\n${replySign()}`
    : `Bonjour ${who},\n\nSuite au report de ${b.event}, veuillez trouver ci-joint la mise à jour n° ${n} du contrat n° ${c.number}, déjà signée par notre agence.\n\nLa performance passe du ${ppList(o.old)} au ${ppList(neuC)}. Tout le reste du contrat reste inchangé, et les sommes déjà versées valent pour la nouvelle date.\n\nMerci de nous renvoyer, en réponse à cet e-mail, la mise à jour signée de votre part.\n\n${replySign()}`;
  const ok = await Floriqa.confirmBox({ title: "📄 Send the contract update", text: `The update, signed by the agency with this contract's stamp, will be e-mailed as a PDF to <b>${esc(b.promoter || "")}</b> (${esc(b.email)}). The booking becomes <b>Confirmed</b> on the new date.`, ok: "Send the update" }, text);
  if (!ok) return;
  close(); toast("Preparing the update…");
  const seal = await ppSeal(c);
  const ctx = { ...c, booking: { organization: b.organization, promoter: b.promoter, phone: b.phone, email: b.email }, artist: a?.name || b.artist_name, agency_images: seal ? { seal } : null };
  const u = { n, old: o.old, neu: neuC, at: now, by: me.display_name || user.email, note: o.note, contract_date: c.data?.sent_at };
  let file;
  try { file = await FloriqaContract.pdf(ctx, { blob: true, blocks: FloriqaContract.amendment(ctx, u), name: `${en ? "Contract-update" : "Mise-a-jour-contrat"}-${c.number}-${n}.pdf` }); }
  catch (err) { return toast("PDF failed: " + (err?.message || err), "err"); }
  const path = `${c.id}/update-${n}-${Date.now()}.pdf`;
  { const { error } = await sb.storage.from("floriqa-contracts").upload(path, file.blob, { contentType: "application/pdf", upsert: true }); if (error) return toast("Upload failed: " + error.message, "err"); }
  const fields = ppBookingFields(o.neu);
  const data = { ...c.data, performances: neuC, event_dates: fields.dates, amendments: [...(c.data?.amendments || []), { n, at: now, by: u.by, from: o.old, to: neuC, note: o.note, path, name: file.name, signed: false }] };
  { const { error } = await sb.from("floriqa_contracts").update({ data, commission_due: commissionDue({ ...c, data }, { ...b, ...fields }), updated_at: now }).eq("id", c.id); if (error) return toast("Error: " + error.message, "err"); }
  { const { error } = await sb.from("floriqa_bookings").update({ ...fields, status: "confirmed", deal: ppDealReset(b, o.neu), artist_approval: null,
      postponements: [...(b.postponements || []), { at: now, by: u.by, mode: "update", n, from: o.old, to: neuC }] }).eq("id", b.id);
    if (error) return toast("Error: " + error.message, "err"); }
  const res = await ppSay(b, text, { attachments: [{ name: file.name, path, size: file.blob.size, type: "application/pdf" }] }); if (!res) return;
  await sb.from("floriqa_booking_docs").insert({ booking_id: b.id, title: `Contract n° ${c.number} — update n° ${n} (new date ${fields.dates}), sent`, category: "contract", path, name: file.name, size: file.blob.size, type: "application/pdf", message_id: res.m.id });
  toast(res.r?.ok ? "Update sent — the booking is confirmed on the new date." : "Update saved, but the e-mail failed.", res.r?.ok ? "ok" : "err"); reload();
}

// lieu ou conditions qui changent : nouveau contrat, après accord de l'artiste
async function ppRenegotiate(b, c, o, close, reload, en) {
  const now = new Date().toISOString(), who = (b.promoter || "").trim(), v = c.data?.version || 1, neuC = o.neu.map(({ iso, ...x }) => x);
  const cur = c.data?.fee_currency || "", paid = +o.paid || 0, M = (x) => FloriqaContract.money(x, cur);
  const text = en
    ? `Hello ${who},\n\nFollowing the postponement of ${b.event} to ${ppList(neuC)}, the conditions of the performance change, so contract no. ${c.number} will be replaced by a new contract. We are reviewing the new conditions with ${b.artist_name} and will send you the new contract shortly.${paid ? `\n\nThe sums already paid (${M(paid)}) are carried over and will be deducted in the new contract.` : ""}\n\n${replySign()}`
    : `Bonjour ${who},\n\nSuite au report de ${b.event} au ${ppList(neuC)}, les conditions de la performance changent : le contrat n° ${c.number} sera donc remplacé par un nouveau contrat. Nous étudions les nouvelles conditions avec ${b.artist_name} et vous enverrons le nouveau contrat très prochainement.${paid ? `\n\nLes sommes déjà versées (${M(paid)}) sont conservées et seront déduites dans le nouveau contrat.` : ""}\n\n${replySign()}`;
  const ok = await Floriqa.confirmBox({ title: "↻ Reopen the negotiation", text: `This e-mail goes to <b>${esc(b.promoter || "")}</b> (${esc(b.email)}). The booking goes back to <b>In negotiation</b> and the deal terms open again. ${esc(b.artist_name)} is asked to accept the new proposal in their panel before the new contract can be sent.`, ok: "Send and reopen" }, text);
  if (!ok) return;
  close();
  const fields = ppBookingFields(o.neu), deal = ppDealReset(b, o.neu);
  deal.contract.paid_before = paid ? { amount: paid, cur, contract: `${c.number}${v > 1 ? ` (version ${v})` : ""}` } : null;
  const proposal = { dates: fields.dates, perfs: neuC, venue: o.venue || b.venue, city: o.city || b.city, what: o.what, from: { dates: b.dates, perfs: o.old, venue: b.venue, city: b.city } };
  { const { error } = await sb.from("floriqa_bookings").update({ ...fields, venue: proposal.venue, city: proposal.city, status: "negotiating", deal,
      artist_approval: { state: "pending", at: now, by: me.display_name || user.email, proposal },
      postponements: [...(b.postponements || []), { at: now, by: me.display_name || user.email, mode: "new_contract", from: o.old, to: neuC, venue_from: b.venue, venue_to: proposal.venue }] }).eq("id", b.id);
    if (error) return toast("Error: " + error.message, "err"); }
  await sb.from("floriqa_contracts").update({ status: "draft", agency_sign: null, promoter_sign: null, updated_at: now }).eq("id", c.id);
  const res = await ppSay(b, text); if (!res) return;
  // l'artiste (et son équipe) : note interne + notification
  await ppSay(b, `New proposal after the postponement — please accept or decline it in your panel (Bookings → ${b.event}).\n\nNew date(s): ${ppList(neuC)}\nVenue: ${proposal.venue}${proposal.city ? `, ${proposal.city}` : ""}${o.what ? `\nWhat changes: ${o.what}` : ""}`, { author_kind: "note", visibility: "internal" });
  toast(res.r?.ok ? "Promoter informed — waiting for the artist's answer." : "Saved, but the e-mail failed.", res.r?.ok ? "ok" : "err"); reload();
}

async function ppCancel(b, reason, note, close, reload) {
  const ok = await Floriqa.confirmBox({ title: "✖ Cancel the booking", text: `The booking becomes <b>Cancelled</b> (${esc(reason)}). The artist's team is told in an internal note. No e-mail goes to the promoter.`, ok: "Cancel the booking" });
  if (!ok) return;
  close();
  const { error } = await sb.from("floriqa_bookings").update({ status: "cancelled", cancel_reason: reason + (note ? ` — ${note}` : ""), artist_approval: null }).eq("id", b.id);
  if (error) return toast("Error: " + error.message, "err");
  await ppSay(b, `Booking cancelled — ${reason}.${note ? `\n${note}` : ""}`, { author_kind: "note", visibility: "internal" });
  toast("Booking cancelled."); reload();
}

// bandeau dans les Deal terms : réponse de l'artiste à la nouvelle proposition
function ppBanner(b) {
  const ap = b.artist_approval; if (!ap) return "";
  const p = ap.proposal || {};
  const what = `${esc(p.dates || "")} · ${esc(p.venue || "")}${p.city ? `, ${esc(p.city)}` : ""}`;
  if (ap.state === "pending") return `<div class="pp-banner wait">⏳ <b>Postponed — waiting for ${esc(b.artist_name)}'s answer</b> to the new proposal (${what}). The new contract can be sent once they accept it in their panel.</div>`;
  if (ap.state === "accepted") return `<div class="pp-banner ok">✓ <b>${esc(b.artist_name)} accepted</b> the new proposal (${what}).${ap.note ? ` “${esc(ap.note)}”` : ""} Agree the terms with the promoter, then send the new contract.</div>`;
  return `<div class="pp-banner no">✖ <b>${esc(b.artist_name)} declined</b> the new proposal (${what}).${ap.note ? ` “${esc(ap.note)}”` : ""}
    <div class="toolbar" style="margin:.5rem 0 0"><button class="btn small danger" type="button" id="ppCancelBtn">Cancel the booking</button></div></div>`;
}
