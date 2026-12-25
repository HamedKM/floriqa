// Floriqa admin — sous-onglet « Veille » de Database : occasions à saisir (appels, démos, dates limites).
// Lit la vue floriqa_watches_view. Les veilles ne comptent jamais dans le total de la base de prospection.
// Utilise les variables globales de admin.js et prospects.js (sb, esc, toast, $, $$, PICON, prospects, showProspect…).
const VW_ST = { ouvert: ["Ouvert", "accepted"], a_verifier: ["À vérifier", "in_progress"], annonce: ["Annoncé", "new"], ferme: ["Fermé", "declined"], clos: ["Clos", "archived"], annule: ["Annulé", "archived"] };
const VW_KIND = { club: "Club", festival: "Festival", promoter: "Promoteur", event: "Événement", agency: "Agence", bar: "Bar / rooftop", label: "Label", podcast: "Podcast / radio", other: "Autre" };
const VW_COST = { gratuit: "Gratuit", payant: "Payant", conditions: "Sous conditions" };
const VW_GROUPS = [["booking", "Booking"], ["demo", "Labels / Démos"], ["surveiller", "À surveiller"]];
let watches = [], vwLoaded = false, vwSel = null, vwPast = false, vwOn = false;

const vwDay = (d) => new Date(d + "T00:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const vwLeft = (d) => { const t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((new Date(d + "T00:00:00") - t) / 864e5); };
const vwStatus = (w) => { const [l, c] = VW_ST[w.status] || [w.status || "—", "archived"]; return `<span class="badge ${c}">${esc(l)}</span>`; };
// date limite et compte à rebours : J-7, J-1, Aujourd'hui
const vwDue = (w) => {
  if (!w.deadline) return `<span class="vw-due none">Pas de date</span>`;
  const n = vwLeft(w.deadline), cls = w.is_past || n < 0 ? "old" : n <= 7 ? "hot" : n <= 30 ? "warm" : "";
  return `<span class="vw-due ${cls}"><b>${n < 0 ? "Passée" : n === 0 ? "Aujourd'hui" : `J-${n}`}</b>${vwDay(w.deadline)}</span>`;
};
// seuls les vrais liens (site ou e-mail) deviennent cliquables
const vwLink = (u) => { const s = String(u || "").trim(); if (/^mailto:/i.test(s)) return `<a class="ps-chip" href="${esc(s)}">✉️ ${esc(s.slice(7).split("?")[0])}</a>`;
  return /^https?:\/\//i.test(s) ? `<a class="ps-chip" href="${esc(s)}" target="_blank" rel="noopener">🔗 ${esc(s.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, ""))}</a>` : esc(s); };
// l'annonce qui a servi de source : post exact, page officielle, ou à défaut le compte Instagram
const vwSource = (w) => { const u = String(w.source_url || "").trim(); if (!/^https?:\/\//i.test(u)) return "";
  const ig = u.match(/instagram\.com\/([^/?#]+)/i), post = ig && /instagram\.com\/(?:[^/]+\/)?(p|reel|tv|stories)\//i.test(u);
  const l = post ? "Voir le post Instagram" : ig ? `Instagram @${ig[1]}` : `Voir l'annonce (${u.replace(/^https?:\/\/(www\.)?/i, "").split("/")[0]})`;
  return `<a class="vw-go" href="${esc(u)}" target="_blank" rel="noopener">${esc(l)} ↗</a>`; };
const vwWho = (w) => [w.organizer, w.country && !String(w.organizer || "").includes(w.country) ? w.country : ""].filter(Boolean).join(" · "); // sans répéter le pays
const vwByDate = (a, b) => (a.deadline || "9999").localeCompare(b.deadline || "9999") || String(a.crm_number || "").localeCompare(String(b.crm_number || ""));

async function loadWatches() {
  const { data, error } = await sb.from("floriqa_watches_view").select("*");
  if (error) { $("#vwList").innerHTML = `<p class="muted">Impossible de charger les veilles : ${esc(error.message)}</p>`; return; }
  watches = data || []; vwLoaded = true; renderWatches();
  if (vwSel) showWatch(vwSel, false);
  const p = prospects.find((x) => x.id === pSel); if (p) paintProspectWatches(p);
}

const vwRow = (w) => `<div class="list-item vw-row ${w.id === vwSel ? "sel" : ""}" data-wid="${esc(w.id)}" tabindex="0" role="button">
    <span class="ps-ico" title="${esc(VW_KIND[w.source_kind] || w.source_kind || "")}">${PICON[w.source_kind] || "📍"}</span>
    <div class="vw-main"><div class="vw-top"><span class="vw-num">${esc(w.crm_number || "")}</span>${vwStatus(w)}</div>
      <b>${esc(w.name)}</b>
      <div class="muted vw-sub">${esc(vwWho(w))}</div>
      <div class="vw-src"><span class="ps-type">${esc(VW_KIND[w.source_kind] || w.source_kind || "Source")}</span>${w.prospect_id && w.source_name ? `<button type="button" class="vw-go" data-wgo="${esc(w.prospect_id)}">${esc(w.source_name)} →</button>` : ""}${vwSource(w)}</div></div>
    ${vwDue(w)}</div>`;

function renderWatches() {
  const live = watches.filter((w) => !w.is_past), past = watches.filter((w) => w.is_past).sort((a, b) => vwByDate(b, a));
  $("#vwTab").textContent = vwLoaded ? `Veille (${live.length})` : "Veille";
  if (!vwLoaded) return;
  const known = VW_GROUPS.map(([k]) => k), groups = [...VW_GROUPS.map(([k, l]) => [l, live.filter((w) => w.section === k)]), ["Autres", live.filter((w) => !known.includes(w.section))]];
  $("#vwList").innerHTML = groups.filter(([l, r]) => r.length || l !== "Autres").map(([l, r]) => `<h4 class="vw-h">${l} <span>${r.length}</span></h4>${r.sort(vwByDate).map(vwRow).join("") || `<p class="muted">Rien pour le moment.</p>`}`).join("")
    + (past.length ? `<button type="button" class="vw-past" aria-expanded="${vwPast}">${vwPast ? "▾" : "▸"} Veilles passées (${past.length})</button><div class="vw-old" ${vwPast ? "" : "hidden"}>${past.map(vwRow).join("")}</div>` : "");
  $$("[data-wid]", $("#vwList")).forEach((x) => { x.onclick = () => showWatch(x.dataset.wid); x.onkeydown = (e) => { if (e.target === x && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); showWatch(x.dataset.wid); } }; });
  $$("a.vw-go", $("#vwList")).forEach((l) => l.onclick = (e) => e.stopPropagation());
  $$("[data-wgo]", $("#vwList")).forEach((b) => b.onclick = (e) => { e.stopPropagation(); vwToProspect(b.dataset.wgo); });
  const pb = $(".vw-past", $("#vwList")); if (pb) pb.onclick = () => { vwPast = !vwPast; renderWatches(); };
}

function showWatch(id, move = true) {
  const w = watches.find((x) => x.id === id), box = $("#vwDetail");
  if (!w) { vwSel = null; box.innerHTML = `<p class="muted">Choisis une veille.</p>`; return; }
  vwSel = id; if (w.is_past) vwPast = true; renderWatches();
  const row = (l, v) => v ? `<dt>${l}</dt><dd>${v}</dd>` : "", txt = (t) => t ? esc(t).replace(/(https?:\/\/[^\s<)]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>') : "";
  box.innerHTML = `<div class="vw-head"><span class="ps-head-ico">${PICON[w.source_kind] || "📍"}</span><div><div class="vw-top"><span class="vw-num">${esc(w.crm_number || "")}</span>${vwStatus(w)}</div><h3>${esc(w.name)}</h3>
      <div class="muted">${esc(vwWho(w))}</div></div>${vwDue(w)}</div>
    <dl class="kv ps-kv vw-kv">
      ${row("Source", vwSource(w))}
      ${row("Ouverture", w.opens_at ? vwDay(w.opens_at) : "")}
      ${row("Date limite", [w.deadline ? vwDay(w.deadline) : "", txt(w.deadline_note)].filter(Boolean).join(" — "))}
      ${row("Quoi surveiller", txt(w.what_to_watch))}
      ${row("Comment postuler", txt(w.requirements))}
      ${row("Points à vérifier", txt(w.gap_analysis))}
      ${row("Ce qu'on y gagne", txt(w.gain))}
      ${row("Coût", [w.cost_type ? `<b>${esc(VW_COST[w.cost_type] || w.cost_type)}</b>` : "", txt(w.cost_details)].filter(Boolean).join(" — "))}
      ${row("Liens", (w.urls || []).map(vwLink).join(" "))}
      ${row("Dernier point", txt(w.last_summary))}
      ${row("Fiche prospect", w.prospect_id && w.source_name ? `<button type="button" class="vw-go" data-wgo="${esc(w.prospect_id)}">${esc(w.source_name)}${w.source_city ? `, ${esc(w.source_city)}` : ""} →</button>` : "")}
      ${row("Origine", txt(w.origin))}
      ${row("Vérifié le", w.last_checked_at ? new Date(w.last_checked_at).toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "")}
    </dl>`;
  $$("[data-wgo]", box).forEach((b) => b.onclick = () => vwToProspect(b.dataset.wgo));
  if (move) { box.scrollTop = 0; if (box.getBoundingClientRect().top > innerHeight * .7 || matchMedia("(max-width: 900px)").matches) box.scrollIntoView({ block: "start", behavior: "smooth" }); }
}

// passe de la Veille aux prospects et inversement
function vwMode(on) {
  vwOn = on; $("[data-pane=database]").classList.toggle("vw-on", on);
  $("#vwTab").classList.toggle("on", on);
  $$("#psCats .ps-cat[data-cat]").forEach((x) => x.classList.toggle("on", !on && x.dataset.cat === pCat));
  if (on) loadWatches();
}
function vwToProspect(id) {
  if (!prospects.some((p) => p.id === id)) return toast("Cette fiche n'est plus dans la base.", "err");
  const all = $("#psCats .ps-cat[data-cat='']"); all.click(); showProspect(id);
  if (matchMedia("(max-width: 900px)").matches) $("#psDetail").scrollIntoView({ block: "start" });
}
// sur la fiche d'un prospect : les veilles qui lui sont liées
function paintProspectWatches(p) {
  const box = $("#psDetail [data-pwatch]"); if (!box) return;
  const list = watches.filter((w) => w.prospect_id === p.id).sort((a, b) => a.is_past - b.is_past || vwByDate(a, b));
  box.hidden = !list.length;
  box.innerHTML = list.length ? `<h3>Veilles liées (${list.length})</h3>${list.map((w) => `<button type="button" class="vw-link ${w.is_past ? "old" : ""}" data-wopen="${esc(w.id)}"><span class="vw-num">${esc(w.crm_number || "")}</span><b>${esc(w.name)}</b>${vwStatus(w)}${vwDue(w)}</button>`).join("")}` : "";
  $$("[data-wopen]", box).forEach((b) => b.onclick = () => { vwSel = b.dataset.wopen; vwMode(true); showWatch(vwSel); });
}
function mountWatches() { $("#vwTab").onclick = () => vwMode(true); loadWatches(); }
