// Floriqa — modèle du contrat de performance (texte conditionnel FR/EN, aperçu HTML, PDF)
// Les clauses n'apparaissent que si elles s'appliquent au booking (pays, visa, enregistrement, dress code, B2B…).
(function () {
  const AGENCY = {
    brand: "FLORIQA",
    brandSub: "Booking agency · floriqa.xyz",
    name: "Société MineBeat",
    lines: ["Rue des Martyrs, Imm Ben Hassine, 5ème étage", "Sousse, Sousse, 4000", "MF : 1673584/L/A/M/000"],
    address: "Rue des Martyrs, Imm Ben Hassine, 5ème étage, Sousse 4000, Tunisie",
    taxId: "1673584/L/A/M/000",
    rep: "Hamed Khalil Maaref",
    repRole: { fr: "Gérant", en: "Managing Director" },
    mail: "management@floriqa.xyz",
  };

  const DEFAULT_RIDER = `- 3 x Pioneer CDJ 2000 Nexus LINKED OU CDJ 2000 Nexus (2) LINKED OU CDJ 3000 LINKED
- 1 x Mixer Pioneer DJM 900 Nexus OU Rane MP2015
- TRÈS IMPORTANT : monitoring STÉRÉO DE HAUTE QUALITÉ, GAUCHE ET DROITE, dans la cabine, avec contrôle de volume séparé (à partir du BOOTH du mixer). L'Artiste se produit avec des bouchons d'oreilles de protection qui imposent des retours stéréo de qualité.
Si la prestation est en B2B, il faut rajouter un quatrième lecteur :
- 1 x Pioneer CDJ 2000 Nexus LINKED OU CDJ 2000 Nexus (2) LINKED OU CDJ 3000 LINKED`;

  const NUM_FR = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf", "vingt"];
  const NUM_EN = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
  const blank = (v, w = "………………") => (v === undefined || v === null || String(v).trim() === "" ? w : String(v).trim());
  const money = (n, cur) => {
    const v = Number(String(n).replace(/\s/g, "").replace(",", "."));
    if (!isFinite(v)) return blank(n);
    const dec = cur === "TND" ? 3 : 2;
    const s = v.toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(v) ? 0 : dec, maximumFractionDigits: dec });
    // espaces insécables (fr-FR) -> espace normal : la police du PDF ne les affiche pas
    return `${s.replace(/[  ]/g, " ")} ${cur === "EUR" ? "€" : cur}`;
  };
  const feeParts = (d) => {
    const amount = Number(String(d.fee_amount || "").replace(/\s/g, "").replace(",", ".")) || 0;
    const cur = d.fee_currency || "TND";
    const pct = Number(d.deposit_pct ?? 50);
    const dep = Math.round(amount * pct) / 100;
    return { amount, cur, pct, dep, rest: Math.round((amount - dep) * 1000) / 1000 };
  };
  // tout ce que paie le promoteur, ligne par ligne : à l'Artiste (cachet + frais) et à l'Agence (part de 15 %, facture séparée)
  const num = (x) => Number(String(x ?? "").replace(/\s/g, "").replace(",", ".")) || 0;
  const totals = (d, lang) => {
    const T = (fr, en) => (lang === "en" ? en : fr), f = feeParts(d), deal = d.deal || {};
    const is15 = +d.commission_pct === 15, ag = is15 ? Math.round(f.amount * 15) / 100 : 0;
    const tr = d.travel || {}, acc = d.accommodation || {}, rec = deal.recording || {};
    const visa = d.international && d.visa_needed ? num(d.visa_fee) : 0;
    const trB = tr.by === "promoter" && tr.mode === "budget" ? num(tr.budget) : 0;
    const accB = acc.by === "promoter" && acc.mode === "budget" ? num(acc.details) : 0;
    const recF = rec.mode && rec.mode !== "none" ? num(rec.fee) : 0;
    // budget repas (au lieu des repas) : réparti comme le cachet entre avance et solde
    const mealB = d.meal_mode === "budget" ? Math.round(num(d.meal_value) * 100) / 100 : 0; // budget repas global
    const mealDep = f.pct >= 100 ? mealB : Math.round(mealB * f.pct) / 100, mealRest = Math.round((mealB - mealDep) * 100) / 100;
    const artist = [[T("Cachet net de l'Artiste", "Artist's net fee"), f.amount], [T("Frais de visa", "Visa fees"), visa], [T("Budget transport", "Transport budget"), trB],
      [T("Budget hébergement", "Accommodation budget"), accB], [T("Budget repas", "Meal budget"), mealB], [T("Supplément enregistrement", "Recording fee"), recF]].filter((x, i) => i === 0 || x[1]);
    const extrasAtSign = visa + trB + accB + mealDep;
    return { f, cur: f.cur, is15, ag, visa, trB, accB, recF, mealB, mealDep, mealRest, artist, artistTotal: artist.reduce((a, x) => a + x[1], 0),
      agency: is15 ? [[T("Part de l'Agence (15 % du cachet)", "Agency share (15% of the fee)"), ag]] : [],
      atSignArtist: f.dep + extrasAtSign + (f.pct >= 100 ? recF : 0), atSign: f.dep + extrasAtSign + ag + (f.pct >= 100 ? recF : 0), later: f.pct >= 100 ? 0 : f.rest + recF + mealRest, full: f.pct >= 100 };
  };
  const fmtStamp = (ts, lang) => ts ? new Date(ts).toLocaleString(lang === "en" ? "en-GB" : "fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Tunis" }) : "";

  // ---------- contenu (blocs neutres : title, h, p, ol, ul, kv, rider, sign, pagebreak) ----------
  // ---------- clauses spéciales de l'artiste : ajout dans un article, ou contradiction (modifie / supprime une clause par défaut) ----------
  const plain = (t) => String(t || "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
  // unités d'un contrat : par article, chaque paragraphe et chaque point de liste ; [{ art, title, units: [{ b, i, text }] }]
  function sections(B) {
    const out = []; let cur = null;
    B.forEach((x, b) => {
      if (x.h) { cur = x.art ? { art: x.art, title: x.h, units: [] } : null; if (cur) out.push(cur); return; }
      if (!cur || x.pagebreak || x.sign) { if (x.pagebreak || x.sign) cur = null; return; }
      if (x.p) cur.units.push({ b, i: -1, text: plain(x.p) });
      else if (x.ol || x.ul) (x.ol || x.ul).forEach((t, i) => cur.units.push({ b, i, text: plain(t) }));
      else if (x.kv) cur.units.push({ b, i: -1, text: x.kv.map(([k, v]) => `${k}: ${v}`).join(" · "), kv: true });
    });
    return out;
  }
  const match = (text, snip) => { const a = plain(text).toLowerCase(), z = plain(snip).toLowerCase().slice(0, 70); return !!z && a.startsWith(z.slice(0, Math.min(z.length, 45))); };
  function applyClauses(B, c) {
    const list = ((c.data || {}).clauses || []).filter((x) => x && x.art && (x.text || x.action === "remove"));
    if (!list.length) return B;
    const L = c.lang === "en" ? "en" : "fr", T = (fr, en) => (L === "en" ? en || fr : fr);
    const fr = L === "fr" ? B : buildBase({ ...c, lang: "fr" }), S = sections(fr), drop = new Set(), adds = {};
    B = B.map((x) => ({ ...x, ...(x.ol ? { ol: [...x.ol] } : {}), ...(x.ul ? { ul: [...x.ul] } : {}) }));
    list.forEach((k) => {
      const sec = S.find((x) => x.art === k.art); if (!sec) return;
      // une ou plusieurs clauses par défaut visées : remplacées (la 1re prend le nouveau texte, les autres disparaissent) ou retirées
      const tg = k.contra ? (k.targets?.length ? k.targets : [k.target]).filter(Boolean) : [];
      const us = tg.map((t) => sec.units.find((y) => match(y.text, t))).filter(Boolean);
      const txt = T(k.text, k.text_en);
      if (us.length) {
        us.forEach((u, j) => {
          if (k.action === "remove" || j > 0) return drop.add(`${u.b}:${u.i}`);
          if (u.i < 0) B[u.b] = { p: txt }; else (B[u.b].ol || B[u.b].ul)[u.i] = txt;
        });
        return;
      }
      if (k.action === "remove") return;
      const lastB = sec.units.length ? sec.units.at(-1).b : fr.findIndex((x) => x.art === k.art);
      (adds[lastB] ||= []).push(txt);
    });
    const out = [];
    B.forEach((x, b) => {
      if (x.ol || x.ul) { const key = x.ol ? "ol" : "ul", items = x[key].filter((_, i) => !drop.has(`${b}:${i}`)); if (items.length) out.push({ ...x, [key]: items }); }
      else if (!drop.has(`${b}:-1`)) out.push(x);
      if (adds[b]) { const last = out.at(-1); if (last && last.ol) last.ol.push(...adds[b]); else adds[b].forEach((t) => out.push({ p: t })); }
    });
    return out;
  }
  // articles et clauses par défaut d'un contrat (en français), pour choisir où ajouter / quoi contredire
  function defaultClauses(c) { return sections(buildBase({ ...c, lang: "fr", data: { ...(c.data || {}), clauses: [] } })); }
  function build(c) { return applyClauses(buildBase(c), c); }
  function buildBase(c) {
    const L = c.lang === "en" ? "en" : "fr";
    const T = (fr, en) => (L === "en" ? en : fr);
    const nTxt = (n) => { n = +n || 0; const w = (L === "en" ? NUM_EN : NUM_FR)[n]; return w ? `${w} (${n})` : String(n); };
    const d = c.data || {}, b = c.billing || {}, deal = d.deal || {};
    // infos du promoteur : ce qu'il a saisi, sinon ce qu'on sait déjà de sa demande de booking
    const bk = c.booking || {}, p0 = c.promoter || {};
    const keep = (k, v) => (p0[k] !== undefined && String(p0[k]).trim() !== "" ? p0[k] : v);
    const p = { ...p0, kind: p0.kind || "company",
      company: keep("company", bk.organization), full_name: keep("full_name", bk.promoter), rep_name: keep("rep_name", bk.promoter),
      contact_name: keep("contact_name", bk.promoter), contact_phone: keep("contact_phone", bk.phone) };
    const artist = c.artist || d.artist || T("l'Artiste", "the Artist");
    const f = feeParts(d);
    // contrat 15 % (promoteur trouvé par Floriqa) : le promoteur paie en plus la part de l'Agence ; contrat 10 % : pas de part côté promoteur
    const is15 = +(d.commission_pct ?? c.commission_pct) === 15;
    // l'artiste encaisse via sa société : l'Agence représente la société et encaisse tout ; elle reverse ensuite sa part à la société (sur facture)
    const CO = b.payee_kind === "company" && !!b.company_name;
    const toWho = T(CO ? "versés à l'Agence" : "versés directement à l'Artiste", CO ? "paid to the Agency" : "paid directly to the Artist");
    const agCur = d.agency_currency || f.cur, agAmt = is15 ? Math.round(f.amount * 15) / 100 : 0;
    const tot = totals({ ...d, commission_pct: d.commission_pct ?? c.commission_pct }, L);
    const visaFee = tot.visa;
    const perfs = (d.performances || []).filter((x) => x && (x.date || x.time));
    const intl = !!d.international;
    const eq = (n) => {
      const rate = Number(d.eur_rate);
      if (!d.show_eur || !rate || f.cur === "€") return "";
      return ` (≈ ${money(Math.round((Number(n) || 0) / rate), "€")})`;
    };
    const eqIn = (n) => eq(n).replace(/^ \(/, ", ").replace(/\)$/, "");
    const B = [];
    let art = 0;
    const h = (t) => B.push({ h: t }), par = (t) => B.push({ p: t }), ol = (items) => B.push({ ol: items.filter(Boolean) }), ul = (items) => B.push({ ul: items.filter(Boolean) });
    const article = (fr, en) => { art += 1; B.push({ h: `Article ${art}${T(" : ", ": ")}${T(fr, en)}`, art: fr }); return art; };
    const promoterName = p.kind === "person" ? blank(p.full_name) : blank(p.company);
    const full = f.pct >= 100; // l'artiste demande 100 % à la signature : plus de deuxième tranche
    // seuil d'annulation (jours) et délai de remboursement = moitié du seuil, 5 jours minimum
    const cdays = Math.max(10, full ? (+d.cancel_days || 0) : (+d.balance_days || 0)); // 10 jours minimum
    const rDays = Math.max(5, Math.ceil(cdays / 2));
    // billets de transport envoyés au moins ce même nombre de jours avant le départ (5 minimum)
    const rFr = `sous ${nTxt(rDays)} jours`, rEn = `within ${nTxt(rDays)} days`;
    const DEP = full ? T("le paiement versé à la signature", "the payment made at signature") : T("l'avance", "the deposit");
    const Dep = DEP.charAt(0).toUpperCase() + DEP.slice(1);

    // ===== Titre =====
    B.push({ title: T("CONTRAT DE PERFORMANCE", "PERFORMANCE AGREEMENT"), number: c.number, label: T("NUMÉRO DE CONTRAT", "CONTRACT NUMBER") });

    // ===== Récapitulatif =====
    h(T("RÉCAPITULATIF", "SUMMARY"));
    B.push({ kv: [
      [T("Artiste", "Artist"), artist],
      [T("Promoteur", "Promoter"), promoterName],
      [T("Événement", "Event"), [d.event, d.venue, d.venue_address, [d.city, d.country].filter(Boolean).join(", ")].filter(Boolean).join(" — ")],
      [T("Performance(s)", "Performance(s)"), perfs.map((x) => `${blank(x.date)} · ${blank(x.time)}${x.b2b ? ` · B2B ${x.b2b}` : ""}`).join(" / ") || d.event_dates],
      [T("Cachet net", "Net fee"), `${money(f.amount, f.cur)}${eq(f.amount)}`],
      ...(is15 ? [[T("Part de l'Agence (15 % du cachet)", "Agency share (15% of the fee)"), `${money(agAmt, agCur)} — ${T("en plus du cachet, payée en totalité à la signature à la Société MineBeat", "on top of the fee, paid in full at signature to Société MineBeat")}`]] : []),
      ...(d.visa_needed ? [[T("Frais de visa", "Visa fees"), `${visaFee ? money(visaFee, f.cur) : T("à la charge du Promoteur", "paid by the Promoter")} — ${T("en plus du cachet, payés à la signature", "on top of the fee, paid at signature")}`]] : []),
      full ? [T("Paiement", "Payment"), `100 % — ${money(f.dep, f.cur)}${eq(f.dep)} ${T("à joindre au contrat signé (aucune deuxième tranche)", "to be sent with the signed contract (no second payment)")}`]
        : [T("Avance", "Deposit"), `${f.pct} % — ${money(f.dep, f.cur)}${eq(f.dep)} ${T("à joindre au contrat signé", "to be sent with the signed contract")}`],
      ...(full ? [] : [[T("Solde", "Balance"), `${money(f.rest, f.cur)}${eq(f.rest)} — ${T(`au plus tard ${nTxt(Math.max(10, +d.balance_days || 0))} jours avant la date de la performance`, `no later than ${nTxt(Math.max(10, +d.balance_days || 0))} days before the performance date`)}`]]),
      [T("Voyage et hébergement", "Travel & accommodation"), [
        d.travel?.by !== "promoter" && d.transport?.by !== "promoter" ? T("Transport : Artiste", "Transport: Artist") : d.travel?.mode === "budget" ? T("Transport : budget versé par le Promoteur", "Transport: budget paid by the Promoter") : T("Transport : réservé par le Promoteur", "Transport: booked by the Promoter"),
        d.accommodation?.by === "promoter" ? T("Hébergement : Promoteur", "Accommodation: Promoter") : T("Hébergement : Artiste", "Accommodation: Artist")].join(" · ")],
    ] });
    if (eq(f.amount)) par(T(`Les montants en euros sont donnés à titre purement informatif, au taux du ${d.rate_date || "jour de l'établissement du contrat"}. **Seul le montant en ${f.cur}, devise dans laquelle l'Artiste est payé, est dû.**`,
      `Euro amounts are given for information only, at the rate of ${d.rate_date || "the date of this contract"}. **Only the amount in ${f.cur}, the currency in which the Artist is paid, is due.**`));

    // ===== Parties =====
    h(T("ENTRE LES SOUSSIGNÉS :", "BETWEEN:"));
    const idOf = (x) => x.id_number ? T(`, titulaire de la CIN / du passeport n° ${x.id_number}${x.id_date ? ` délivré(e) le ${x.id_date}` : ""}`, `, holder of ID / passport no. ${x.id_number}${x.id_date ? ` issued on ${x.id_date}` : ""}`) : "";
    const minOf = (x) => x.ministry_no ? T(`, inscrit(e) au Ministère des Affaires Culturelles en Tunisie en tant que ${x.profession || "DJ / Producteur"} professionnel(le) sous le numéro ${x.ministry_no}${x.ministry_date ? ` délivré le ${x.ministry_date}` : ""}`,
      `, registered with the Tunisian Ministry of Cultural Affairs as a professional ${x.profession || "DJ / Producer"} under no. ${x.ministry_no}${x.ministry_date ? ` issued on ${x.ministry_date}` : ""}`) : "";
    // duo, trio, groupe : chaque personne est nommée avec sa pièce d'identité
    const group = (Array.isArray(b.members) ? b.members : []).filter((x) => x?.legal_name), people = group.length ? [b, ...group].map((x) => `**${blank(x.legal_name)}**${idOf(x)}${minOf(x)}`) : [];
    const all = (and) => people.slice(0, -1).join(" ; ") + ` ${and} ` + people.at(-1);
    const whoFr = group.length ? `${all("et")}, connus ensemble sous le nom de scène **${artist}**` : `**${blank(b.legal_name)}**${idOf(b)}, connu(e) sous le nom de scène **${artist}**${minOf(b)}`;
    const whoEn = group.length ? `${all("and")}, known together under the stage name **${artist}**` : `**${blank(b.legal_name)}**${idOf(b)}, known under the stage name **${artist}**${minOf(b)}`;
    par(T(`**${AGENCY.name}**, exerçant l'activité d'agence de booking sous le nom **Floriqa**, sise ${AGENCY.address}, titulaire du matricule fiscal n° ${AGENCY.taxId}, représentée par M. ${AGENCY.rep} en sa qualité de ${AGENCY.repRole.fr}, ${CO ? `agissant en qualité d'agence de représentation de la société **${b.company_name}**, titulaire du matricule fiscal n° ${blank(b.company_tax_id)}, sise ${blank(b.company_address)}, représentant ${whoFr}, ci-après dénommée « **l'Artiste** »` : `agissant en qualité d'agence de représentation de ${whoFr}, ci-après dénommé(e) « **l'Artiste** »`}.`,
      `**${AGENCY.name}**, operating as a booking agency under the name **Floriqa**, located at ${AGENCY.address}, tax ID ${AGENCY.taxId}, represented by Mr ${AGENCY.rep}, ${AGENCY.repRole.en}, ${CO ? `acting as the booking agency of the company **${b.company_name}**, tax ID ${blank(b.company_tax_id)}, located at ${blank(b.company_address)}, representing ${whoEn}, hereinafter "**the Artist**"` : `acting as the booking agency of ${whoEn}, hereinafter "**the Artist**"`}.`));
    par(T("Ci-après dénommée « **l'Agence** », d'une part,", "Hereinafter \"**the Agency**\", on the one hand,"));
    par(T("**Et :**", "**And:**"));
    if (p.kind === "person") par(T(`**${blank(p.full_name)}**, titulaire du ${blank(p.id_type, "passeport / CIN")} n° ${blank(p.id_number)}, en sa qualité de Promoteur.`,
      `**${blank(p.full_name)}**, holder of ${blank(p.id_type, "passport / ID")} no. ${blank(p.id_number)}, acting as Promoter.`));
    else par(T(`**${blank(p.company)}**, sise ${blank(p.address)}, titulaire du matricule fiscal n° ${blank(p.tax_id)}, représentée par **${blank(p.rep_name)}**.`,
      `**${blank(p.company)}**, located at ${blank(p.address)}, tax ID ${blank(p.tax_id)}, represented by **${blank(p.rep_name)}**.`));
    par(T("Ci-après dénommé(e) « **le Promoteur** », d'autre part.", "Hereinafter \"**the Promoter**\", on the other hand."));

    // ===== Événement =====
    h(T("ÉVÉNEMENT", "EVENT"));
    // type de performance : un seul pour tous les sets → dans le tableau ; sinon indiqué pour chaque set
    const ptype = (t) => t === "Hybrid (DJ + Live)" ? T("Hybride (DJ + Live)", "Hybrid (DJ + Live)") : t;
    const allT = [...new Set(perfs.map((x) => x.type || d.perf_type || "DJ Set"))], oneType = allT.length <= 1 ? (allT[0] || d.perf_type || "DJ Set") : "";
    const kv = [
      [T("Événement", "Event"), d.event], [T("Capacité", "Capacity"), d.capacity], [T("Établissement", "Venue"), d.venue], [T("Adresse exacte de l'établissement", "Exact venue address"), blank(d.venue_address)],
      [T("Date(s) de l'événement", "Event date(s)"), d.event_dates], [T("Line-up", "Line-up"), d.lineup],
      [T("Ville", "City"), d.city], [T("Pays", "Country"), d.country], ...(oneType ? [[T("Type de performance", "Type of performance"), ptype(oneType)]] : []),
    ];
    if (perfs.length <= 1) {
      const x = perfs[0] || {};
      kv.push([T("Date de la performance", "Performance date"), x.date], [T("Horaires", "Set time"), x.time], [T("Durée", "Duration"), x.duration], ["B2B", x.b2b || T("Non", "No")]);
    }
    if (deal.soundcheck) kv.push(["Soundcheck", deal.soundcheck]);
    kv.push([T("Présence avant la performance", "Arrival before the set"), d.arrival_minutes ? T(`au moins ${d.arrival_minutes} minutes`, `at least ${d.arrival_minutes} minutes`) : ""],
      [T("Responsable de l'Artiste le jour J", "Artist liaison on the day"), [p.contact_name, p.contact_phone].filter(Boolean).join(" — ")]);
    B.push({ kv });
    if (perfs.length > 1) {
      par(T("**Performances de l'Artiste :**", "**Artist's performances:**"));
      ul(perfs.map((x, i) => `Performance ${i + 1} : ${blank(x.date)} — ${blank(x.time)} (${blank(x.duration)})${oneType ? "" : ` — ${ptype(x.type || d.perf_type || "DJ Set")}`}${x.b2b ? ` — B2B ${T("avec", "with")} ${x.b2b}` : ""}`));
    }
    par(T(`Offre acceptée : **${money(f.amount, f.cur)} net**${eq(f.amount)}${d.offer_extra ? ` + ${d.offer_extra}` : ""}`, `Accepted offer: **${money(f.amount, f.cur)} net**${eq(f.amount)}${d.offer_extra ? ` + ${d.offer_extra}` : ""}`));

    // ===== Général =====
    const artGeneral = article("Général", "General");
    const drives = !intl && ((d.travel?.by || d.transport?.by) !== "promoter" || d.travel?.mode === "budget");
    const g = [
      T("Le Promoteur déclare et garantit que l'événement est un projet légal, autorisé par les autorités compétentes, et qu'il dispose déjà de toutes les autorisations nécessaires à sa tenue (lieu, horaires, capacité d'accueil, sécurité et, le cas échéant, vente d'alcool). Si l'événement est interdit, suspendu ou annulé faute d'autorisation, cela est considéré comme une annulation par le Promoteur.", "The Promoter declares and warrants that the event is a lawful project, authorised by the competent authorities, and that it already holds all permits required for it to take place (venue, hours, capacity, security and, where applicable, sale of alcohol). If the event is prohibited, suspended or cancelled for lack of authorisation, this is treated as a cancellation by the Promoter."),
      T("La personne qui signe au nom du Promoteur garantit qu'elle a la capacité juridique et le droit de signer au nom de l'événement cité.", "The person signing on behalf of the Promoter warrants that they have the legal capacity and authority to sign on behalf of the event."),
      T("Une fois le contrat signé par les deux parties, l'Artiste et le Promoteur sont tenus d'en respecter les termes.", "Once signed by both parties, the Artist and the Promoter are bound by the terms of this agreement."),
      T("Le Promoteur fournit une sécurité et une assurance couvrant l'Artiste et ses biens personnels sur les sites liés à l'événement.", "The Promoter provides security and insurance covering the Artist and their personal belongings on all event sites."),
      is15 && T("Toute offre de future réservation de l'Artiste par le Promoteur passe par l'Agence, jamais directement par l'Artiste ou un autre représentant.", "Any offer for future bookings of the Artist by the Promoter must go through the Agency, never directly to the Artist or any other representative."),
      T("Le Promoteur a engagé l'Artiste en connaissant son style. Il ne peut pas tenter d'orienter ou de modifier sa performance. L'Artiste n'est tenu que par les termes du contrat.", "The Promoter has booked the Artist knowing their style and may not try to direct or change the performance. The Artist is bound only by the terms of this agreement."),
      T(`Le Promoteur fournit le matériel technique décrit en Annexe 1. S'il n'est pas conforme, l'Artiste peut refuser de se produire. Il s'agit alors d'une faute du Promoteur : aucune somme versée n'est remboursée (ni le cachet${is15 ? ", ni la part de l'Agence" : ""}), et le Promoteur reste redevable de la totalité du cachet.`, `The Promoter provides the technical equipment described in Appendix 1. If it does not comply, the Artist may refuse to perform. This is then a fault of the Promoter: no sum paid is refunded (neither the fee${is15 ? " nor the Agency share" : ""}), and the Promoter remains liable for the full fee.`),
      T(`L'Artiste se présente aux horaires prévus. En cas de décalage, le Promoteur prévient l'Artiste au plus vite et une solution amiable est recherchée. Si l'Artiste ne peut pas se produire aux nouveaux horaires, il peut quitter l'événement. Il s'agit alors d'une faute du Promoteur : aucune somme versée n'est remboursée (ni le cachet${is15 ? ", ni la part de l'Agence" : ""}), et le Promoteur reste redevable de la totalité du cachet.`, `The Artist shows up at the scheduled time. If times change, the Promoter informs the Artist as soon as possible and an amicable solution is sought. If the Artist cannot perform at the new time, they may leave the event. This is then a fault of the Promoter: no sum paid is refunded (neither the fee${is15 ? " nor the Agency share" : ""}), and the Promoter remains liable for the full fee.`),
      T("Le Promoteur ou le responsable désigné accueille l'Artiste, le guide sur le site et reste joignable par téléphone pendant toute sa présence.", "The Promoter or the designated liaison welcomes the Artist, guides them on site and stays reachable by phone during the Artist's whole presence."),
      drives ? T("Si l'Artiste vient avec son propre véhicule, le Promoteur lui réserve une place de parking gratuite, sécurisée et proche de l'entrée des artistes, où il est accueilli.", "If the Artist comes with their own vehicle, the Promoter provides a free, secure parking space close to the artists' entrance, where the Artist is welcomed.") : null,
      T("Le Promoteur remet à l'Artiste, dès son arrivée, un badge ARTISTE donnant accès sans restriction à toutes les zones qui lui sont accessibles, sans être dérangé par la sécurité.", "On arrival, the Promoter gives the Artist an ARTIST badge granting unrestricted access to all areas available to them, without interference from security."),
    ].filter(Boolean);
    ol(g);

    // ===== Honoraires =====
    article("Honoraires et paiement", "Fee and payment");
    ol([
      T(`En contrepartie de la performance, le Promoteur verse ${CO ? "à l'Agence, pour le compte de l'Artiste," : "à l'Artiste"} la somme globale, forfaitaire et définitive de **${money(f.amount, f.cur)} net**${eq(f.amount)}, payable en ${f.cur}. Cette somme est nette de toutes taxes et impositions, qui restent à la charge du Promoteur.`,
        `In consideration of the performance, the Promoter pays ${CO ? "the Agency, on behalf of the Artist," : "the Artist"} the global, fixed and final amount of **${money(f.amount, f.cur)} net**${eq(f.amount)}, payable in ${f.cur}. This amount is net of all taxes and duties, which are borne by the Promoter.`),
      T("Si le pays de l'événement impose une retenue à la source, elle s'ajoute au cachet net ; le Promoteur remet à l'Artiste deux copies du certificat de retenue.", "If the country of the event requires withholding tax, it comes on top of the net fee; the Promoter gives the Artist two copies of the withholding certificate."),
      T("Le cachet ne dépend pas du succès de l'événement. Aucune déduction n'est possible. Les frais bancaires et de change sont à la charge du Promoteur.", "The fee does not depend on the success of the event. No deduction is allowed. Bank and exchange fees are borne by the Promoter."),
    ]);
    // échéancier : avance à l'Artiste (+ part de l'Agence en totalité et frais de visa, en même temps), puis le reste X jours avant
    const balDays = Math.max(10, +d.balance_days || 0); // 10 jours minimum
    const whenRest = T(balDays ? `au plus tard ${nTxt(balDays)} jours avant la date de la performance` : "le jour de la performance, avant le début de celle-ci",
      balDays ? `no later than ${nTxt(balDays)} days before the performance date` : "on the day of the performance, before it starts");
    par(T("**Échéancier de paiement et entrée en vigueur**", "**Payment schedule and entry into force**"));
    const extras = [tot.visa && T("les frais de visa", "the visa fees"), tot.trB && T("le budget transport", "the transport budget"), tot.accB && T("le budget hébergement", "the accommodation budget"), tot.mealDep && (full ? T("le budget repas", "the meal budget") : T(`${f.pct} % du budget repas`, `${f.pct}% of the meal budget`)), full && tot.recF && T("le supplément d'enregistrement", "the recording fee")].filter(Boolean);
    const artistSign = tot.atSignArtist;
    const laterFr = [tot.mealRest && `le reste du budget repas (${money(tot.mealRest, f.cur)})`, tot.recF && `le supplément d'enregistrement (${money(tot.recF, f.cur)})`].filter(Boolean);
    const laterEn = [tot.mealRest && `the rest of the meal budget (${money(tot.mealRest, f.cur)})`, tot.recF && `the recording fee (${money(tot.recF, f.cur)})`].filter(Boolean);
    ol([
      T(`**À la signature** : ${full ? "**100 % du cachet**" : `${f.pct} % du cachet`}, soit **${money(f.dep, f.cur)}**${eqIn(f.dep)}${extras.length ? `, plus ${extras.join(", ")} (${money(artistSign - f.dep, f.cur)}), soit **${money(artistSign, f.cur)}**` : ""}, ${toWho}${is15 ? ` ; et, en plus, **la totalité de la part de l'Agence (15 % du cachet), soit ${money(agAmt, agCur)}**${CO ? "" : ", "}${CO ? "" : "versée à la Société MineBeat"}. Total à verser à la signature${CO ? ", en un seul virement à l'Agence" : ""} : **${money(tot.atSign, f.cur)}**` : ""}.`,
        `**At signature**: ${full ? "**100% of the fee**" : `${f.pct}% of the fee`}, i.e. **${money(f.dep, f.cur)}**${eqIn(f.dep)}${extras.length ? `, plus ${extras.join(", ")} (${money(artistSign - f.dep, f.cur)}), i.e. **${money(artistSign, f.cur)}**` : ""}, ${toWho}${is15 ? `; and, on top, **the full Agency share (15% of the fee), i.e. ${money(agAmt, agCur)}**${CO ? "" : ", paid to Société MineBeat"}. Total due at signature${CO ? ", in one single transfer to the Agency" : ""}: **${money(tot.atSign, f.cur)}**` : ""}.`),
      full ? null : T(`**${whenRest.charAt(0).toUpperCase() + whenRest.slice(1)}** : les ${100 - f.pct} % restants du cachet, soit **${money(f.rest, f.cur)}**${eqIn(f.rest)}${laterFr.length ? `, plus ${laterFr.join(", ")}, soit **${money(tot.later, f.cur)}**` : ""}, ${toWho}.`,
        `**${whenRest.charAt(0).toUpperCase() + whenRest.slice(1)}**: the remaining ${100 - f.pct}% of the fee, i.e. **${money(f.rest, f.cur)}**${eqIn(f.rest)}${laterEn.length ? `, plus ${laterEn.join(", ")}, i.e. **${money(tot.later, f.cur)}**` : ""}, ${toWho}.`),
    ]);
    if (num(d.paid_before?.amount) > 0) {
      const pb = d.paid_before, left = Math.max(0, Math.round((tot.atSign - num(pb.amount)) * 1000) / 1000);
      par(T(`**Sommes déjà versées.** Le présent contrat remplace le contrat n° ${blank(pb.contract)} (événement reporté). Les sommes déjà versées au titre de ce contrat, soit **${money(pb.amount, pb.cur || f.cur)}**, restent acquises et sont déduites de ce qui est dû à la signature : ${left ? `il reste **${money(left, f.cur)}** à verser à la signature` : "**rien de plus n'est dû à la signature**"}.`,
        `**Sums already paid.** This contract replaces contract no. ${blank(pb.contract)} (postponed event). The sums already paid under that contract, i.e. **${money(pb.amount, pb.cur || f.cur)}**, remain acquired and are deducted from what is due at signature: ${left ? `**${money(left, f.cur)}** remains to be paid at signature` : "**nothing more is due at signature**"}.`));
    }
    par(T(`**Entrée en vigueur.** Le Promoteur reçoit le présent contrat pour signature ; l'Agence le signe à son tour sur l'exemplaire signé par le Promoteur. Le contrat n'entre en vigueur que lorsque le Promoteur le renvoie **signé, accompagné en pièce jointe des preuves de paiement** de tout ce qui est dû à la signature${CO ? " (un seul virement à l'Agence)" : is15 ? " (paiement à l'Artiste et part de l'Agence)" : ""}, **les deux ensemble, le même jour**. Le contrat signé sans preuve de paiement, ou un paiement sans contrat signé, n'active pas le contrat : la date n'est pas réservée et l'Agence peut la proposer à d'autres.`,
      `**Entry into force.** The Promoter receives this contract for signature; the Agency then signs the copy signed by the Promoter. The contract enters into force only when the Promoter returns it **signed, with the proofs of payment attached** for everything due at signature${CO ? " (one single transfer to the Agency)" : is15 ? " (payment to the Artist and Agency share)" : ""}, **both together, on the same day**. A signed contract without proof of payment, or a payment without a signed contract, does not activate the contract: the date is not reserved and the Agency may offer it to others.`));
    // coordonnées bancaires selon le paiement : en dinars (Tunisie) le RIB seul ; à l'international (euros) l'IBAN et le BIC
    const bankKv = (cur, holder, bank, rib, iban, bic) => [[T("Titulaire", "Account holder"), holder], [T("Banque", "Bank"), bank],
      ...(cur === "TND" ? [["RIB", rib]] : [["IBAN", iban], ["BIC / SWIFT", bic]])].filter((x, i) => x[1] || i === 0 || ["RIB", "IBAN"].includes(x[0]));
    const AGK = bankKv(CO ? f.cur : agCur, "STE MINEBEAT", "STB", "10508051106374678865", "TN5910508051106374678865", "STBKTNTT");
    if (CO) {
      par(T(`**Paiement unique à l'Agence.** Toutes les sommes dues${is15 ? ", cachet et part de l'Agence compris," : ""} sont versées à l'Agence (Société MineBeat), en un seul virement à chaque échéance. L'Agence reverse ensuite à la société de l'Artiste, **${b.company_name}**, la part qui lui revient, sur facture de celle-ci.`,
        `**Single payment to the Agency.** All sums due${is15 ? ", fee and Agency share included," : ""} are paid to the Agency (Société MineBeat), in one single transfer at each due date. The Agency then pays the Artist's company, **${b.company_name}**, its share, against that company's invoice.`));
      par(T("Virement sur le compte de l'Agence :", "Bank transfer to the Agency's account:"));
      B.push({ kv: AGK });
    } else {
    if (group.length) { // groupe payé en individuel : chaque membre reçoit sa part sur son propre compte
      const equal = group.every((x) => !(+x.share > 0)), rest = 100 - group.reduce((t, x) => t + (+x.share || 0), 0), pct = (n) => `${String(Math.round(n * 100) / 100).replace(".", L === "en" ? "." : ",")} %`;
      par(equal ? T(`**Paiement à chaque membre.** Chaque somme due à l'Artiste est partagée **à parts égales** entre ses ${group.length + 1} membres et versée séparément sur le compte de chacun :`, `**Payment to each member.** Each sum due to the Artist is split **equally** between its ${group.length + 1} members and paid separately into each one's account:`)
        : T("**Paiement à chaque membre.** Chaque somme due à l'Artiste est partagée entre ses membres selon la part indiquée et versée séparément sur le compte de chacun :", "**Payment to each member.** Each sum due to the Artist is split between its members according to the share shown and paid separately into each one's account:"));
      [b, ...group].forEach((x, i) => { par(`**${x.legal_name}**${equal ? "" : ` — ${pct(i ? +x.share || 0 : rest)}`}`); B.push({ kv: bankKv(f.cur, x.bank_holder || x.legal_name, x.bank_name, x.rib, x.iban, x.bic) }); });
    } else {
    par(T("Virement sur le compte de l'Artiste :", "Bank transfer to the Artist's account:"));
    B.push({ kv: bankKv(f.cur, b.bank_holder || b.legal_name, b.bank_name, b.rib, b.iban, b.bic) });
    }
    if (is15) {
      par(T(`**Part de l'Agence.** La part de l'Agence (15 % du cachet, soit **${money(agAmt, agCur)}**) s'ajoute au cachet ; elle est payée en totalité à la signature, directement à la Société MineBeat, qui émet sa propre facture. Elle n'est pas remboursable, sauf dans les cas prévus à l'article suivant.`,
        `**Agency share.** The Agency share (15% of the fee, i.e. **${money(agAmt, agCur)}**) comes on top of the fee; it is paid in full at signature, directly to Société MineBeat, which issues its own invoice. It is not refundable, except in the cases set out in the next article.`));
      par(T("Virement sur le compte de l'Agence :", "Bank transfer to the Agency's account:"));
      B.push({ kv: AGK });
    }
    }

    // ===== Changements, annulation =====
    article("Changements, annulation, maladie et force majeure", "Changes, cancellation, illness and force majeure");
    par(T("**Changements**", "**Changes**"));
    ol([
      T("Tout changement fait l'objet d'un accord écrit signé par les deux parties (« Mise à jour du contrat n° »), établi par l'Agence. À défaut d'accord, les conditions du présent contrat s'appliquent ou le contrat peut être résilié selon les conditions d'annulation. Aucune entente orale n'est valable.", "Any change requires a written amendment signed by both parties (\"Contract update no.\"), prepared by the Agency. Without agreement, the terms of this contract apply or it may be terminated under the cancellation terms. No oral agreement is valid."),
      T(`La résiliation du contrat n'entraîne jamais le remboursement ${full ? "du paiement versé à la signature" : "de l'avance"}, sauf dans les cas prévus ci-dessous.`, `Termination never entails a refund of ${DEP}, except in the cases set out below.`),
    ]);
    par(T("**Annulation par le Promoteur**", "**Cancellation by the Promoter**"));
    ol([
      // seuil d'annulation = échéance du solde (nombre de jours choisi pour le solde) ; avec 100 % d'avance : délai d'annulation choisi
      ...((() => {
        const cd = cdays;
        const before = cd ? T(`Plus de ${nTxt(cd)} jours avant la performance`, `More than ${nTxt(cd)} days before the performance`) : T("Avant le jour de la performance", "Before the day of the performance");
        const after = cd ? T(`${nTxt(cd).charAt(0).toUpperCase() + nTxt(cd).slice(1)} jours ou moins avant la performance`, `${nTxt(cd).charAt(0).toUpperCase() + nTxt(cd).slice(1)} days or less before the performance`) : T("Le jour de la performance", "On the day of the performance");
        return [
          full ? T(`${before} : l'Artiste conserve 50 % du cachet${is15 ? " et l'Agence conserve sa part" : ""} ; les 50 % restants sont remboursés au Promoteur ${rFr}. Une nouvelle date peut être convenue à l'amiable aux mêmes conditions.`,
              `${before}: the Artist keeps 50% of the fee${is15 ? " and the Agency keeps its share" : ""}; the remaining 50% is refunded to the Promoter ${rEn}. A new date may be agreed amicably on the same terms.`)
            : T(`${before} : l'avance (${f.pct} % du cachet) est conservée par l'Artiste${is15 ? " et l'Agence conserve sa part" : ""} ; une nouvelle date peut être convenue à l'amiable aux mêmes conditions.`, `${before}: the deposit (${f.pct}% of the fee) is kept by the Artist${is15 ? " and the Agency keeps its share" : ""}; a new date may be agreed amicably on the same terms.`),
          T(`${after} : le Promoteur est redevable de la totalité du cachet${is15 ? " et l'Agence conserve sa part" : ""} ; aucune somme versée n'est remboursée.`, `${after}: the Promoter owes the full fee${is15 ? " and the Agency keeps its share" : ""}; no sum paid is refunded.`),
        ];
      })()),
    ]);
    par(T("**Maladie de l'Artiste**", "**Artist's illness**"));
    ol([
      T(`L'Artiste prévient le Promoteur au plus vite. Toutes les sommes déjà versées (à la signature et, s'il a été payé, le solde)${is15 ? ", part de l'Agence comprise," : ""} sont remboursées intégralement ${rFr}, sans pénalité, sauf si une nouvelle date est convenue aux mêmes conditions (avec une « Mise à jour du contrat »), auquel cas elles sont conservées pour cette date.`, `The Artist informs the Promoter as soon as possible. All sums already paid (at signature and, if already paid, the balance)${is15 ? ", Agency share included," : ""} are fully refunded ${rEn}, without penalty, unless a new date is agreed on the same terms (by a "Contract update"), in which case they are kept for that date.`),
    ]);
    // annulation par l'Artiste sans raison valable / visa refusé faute de documents fournis à temps par l'Artiste (texte fixe)
    par(T("**Annulation par l'Artiste**", "**Cancellation by the Artist**"));
    ol([
      T(`Si l'Artiste annule sa prestation sans raison valable, ou si son visa est refusé parce qu'il n'a pas fourni à temps les documents demandés, le Promoteur est remboursé de la totalité des sommes versées${is15 ? ", y compris la part de l'Agence" : ""}. Ce remboursement règle entièrement l'annulation : le Promoteur renonce à toute autre réclamation ou poursuite contre l'Artiste et l'Agence.`,
        `If the Artist cancels the performance without valid reason, or if the Artist's visa is refused because the Artist did not provide the required documents in time, the Promoter is refunded all sums paid${is15 ? ", including the Agency's share" : ""}. This refund fully settles the cancellation: the Promoter waives any other claim or legal action against the Artist and the Agency.`),
    ]);
    par(T("**Force majeure**", "**Force majeure**"));
    ol([
      T(`Si l'Artiste ne peut pas se produire pour une raison indépendante de sa volonté (catastrophe naturelle, grève, défaillance des transports, etc.), il en informe le Promoteur dans les plus brefs délais. Les parties s'engagent alors à rechercher ensemble, de bonne foi, une solution amiable qui ne porte pas préjudice au Promoteur, en priorité le report de la performance à une nouvelle date aux mêmes conditions. Dans l'attente de cette solution, les sommes déjà versées${is15 ? ", y compris la part de l'Agence," : ""} restent conservées et aucun remboursement n'est exigible. La solution amiable (nouvelle date, remplacement, remboursement total ou partiel) n'est valable que si elle est convenue par écrit entre les parties. Aucune pénalité n'est due par l'Artiste${is15 ? " ou l'Agence" : ""}.`, `If the Artist cannot perform for reasons beyond their control (natural disaster, strike, transport failure, etc.), they inform the Promoter as soon as possible. The parties then undertake to seek together, in good faith, an amicable solution that does not prejudice the Promoter, first and foremost postponing the performance to a new date on the same terms. Until such a solution is reached, sums already paid${is15 ? ", including the Agency's share," : ""} are kept and no refund is due. The amicable solution (new date, replacement, full or partial refund) is valid only if agreed in writing between the parties. No penalty is due by the Artist${is15 ? " or the Agency" : ""}.`),
      T("Si l'événement est annulé pour une raison indépendante de la volonté du Promoteur, celui-ci prévient l'Agence au plus vite et les parties conviennent d'une nouvelle date aux mêmes conditions, dans un esprit de solution commune.", "If the event is cancelled for reasons beyond the Promoter's control, the Promoter informs the Agency as soon as possible and the parties agree on a new date on the same terms, seeking a fair common solution."),
    ]);

    // ===== Enregistrement =====
    const rec = deal.recording || {};
    article("Enregistrement et diffusion", "Recording and broadcasting");
    if (!rec.mode || rec.mode === "none") ol([
      T("Il est strictement interdit d'enregistrer ou de diffuser, en direct ou en différé, la performance de l'Artiste sans l'autorisation écrite préalable de l'Agence.", "Recording or broadcasting the Artist's performance, live or delayed, is strictly forbidden without the Agency's prior written consent."),
      T("Toute demande fait l'objet d'un avenant précisant les conditions d'enregistrement, de diffusion et d'exploitation.", "Any request requires an amendment setting out the terms of recording, broadcasting and use."),
    ]);
    else {
      const mode = { audio: T("un enregistrement audio", "an audio recording"), video: T("un enregistrement vidéo", "a video recording"), live: T("une diffusion en direct (live stream)", "a live stream") }[rec.mode] || rec.mode;
      ol([
        T(`L'Agence autorise ${mode} de la performance, aux conditions suivantes : ${blank(rec.terms, "usage promotionnel de l'événement uniquement")}.`, `The Agency authorises ${mode} of the performance, on the following terms: ${blank(rec.terms, "promotion of the event only")}.`),
        rec.fee ? T(`Cette autorisation donne lieu à un supplément de ${num(rec.fee) ? money(num(rec.fee), f.cur) : rec.fee}, ${full ? "payé à la signature" : "payé avec le solde"}.`, `This authorisation is subject to an additional fee of ${num(rec.fee) ? money(num(rec.fee), f.cur) : rec.fee}, ${full ? "paid at signature" : "paid with the balance"}.`) : null,
        T("Tout autre usage, enregistrement ou diffusion reste interdit sans accord écrit de l'Agence. L'Artiste et l'Agence reçoivent une copie de l'enregistrement.", "Any other use, recording or broadcast remains forbidden without the Agency's written consent. The Artist and the Agency receive a copy of the recording."),
      ]);
    }

    // ===== Promotion =====
    article("Promotion, image et médias sociaux", "Promotion, image and social media");
    const dress = deal.dress || {};
    const billing = blank(d.billing_line || b.billing_line || artist);
    ol([
      T("Après signature du contrat et paiement de l'avance, l'Agence fournit au Promoteur un dossier de presse (photos, vidéos, biographie).", "After signature and payment of the deposit, the Agency provides the Promoter with a press kit (photos, videos, biography)."),
      T("**Le Promoteur ne peut annoncer la présence de l'Artiste qu'après la signature du contrat et le paiement de l'avance.**", "**The Promoter may only announce the Artist after the contract is signed and the deposit is paid.**"),
      T(`**L'Artiste est présenté sur tous les supports ainsi : ${billing}**${deal.billing_position ? `, en position : ${deal.billing_position}` : ""}.`, `**The Artist is billed on all material as: ${billing}**${deal.billing_position ? `, billed as: ${deal.billing_position}` : ""}.`),
      T("Seuls les éléments du dossier de presse officiel peuvent être utilisés. Toute autre utilisation de l'image de l'Artiste et tout visuel promotionnel doivent être validés par l'Agence avant publication.", "Only material from the official press kit may be used. Any other use of the Artist's image and any promotional visual must be approved by the Agency before publication."),
      deal.promoter_media === false
        ? T("Le Promoteur ne peut pas photographier ni filmer l'Artiste à des fins promotionnelles sans accord écrit de l'Agence.", "The Promoter may not photograph or film the Artist for promotion without the Agency's written consent.")
        : T("Le Promoteur peut photographier et filmer l'Artiste pendant la performance pour la promotion de l'événement uniquement ; il transmet ces contenus à l'Agence.", "The Promoter may photograph and film the Artist during the performance for the promotion of the event only, and shares this content with the Agency."),
      deal.sponsor?.allowed
        ? T(`L'Artiste accepte d'être associé aux marques suivantes dans le cadre de l'événement : ${blank(deal.sponsor.details)}. Toute autre association requiert l'accord écrit de l'Agence.`, `The Artist agrees to be associated with the following brands for the event: ${blank(deal.sponsor.details)}. Any other association requires the Agency's written consent.`)
        : T("Le nom et l'image de l'Artiste ne peuvent être associés à aucune marque, sponsor ou produit (alcool, tabac, etc.) sans l'accord écrit de l'Agence.", "The Artist's name and image may not be associated with any brand, sponsor or product (alcohol, tobacco, etc.) without the Agency's written consent."),
      T("L'Artiste n'a aucune obligation de promouvoir l'événement ni de participer à des activités promotionnelles (affiches, interviews, séances photo, vidéos, apparitions médias), qu'il peut accepter ou refuser. Les frais de toute opération de communication demandée par le Promoteur (transport, hébergement, repas, accompagnateur) sont à sa charge, à l'avance.", "The Artist has no obligation to promote the event or take part in promotional activities (posters, interviews, photo shoots, videos, media appearances), which they may accept or refuse. The costs of any promotional activity requested by the Promoter (travel, accommodation, meals, team member) are borne by the Promoter, in advance."),
      dress.mode === "accepted"
        ? T(`L'Artiste accepte de respecter le dress code de l'événement : ${blank(dress.desc)}.`, `The Artist agrees to follow the event dress code: ${blank(dress.desc)}.`)
        : T("Si l'événement est à thème ou impose un dress code (soirée tout en blanc, soirée déguisée ou toute autre tenue imposée), l'Artiste n'est pas tenu de le respecter.", "If the event has a theme or a dress code (all-white party, costume party or any required outfit), the Artist is not required to follow it."),
    ]);

    // hébergement : artiste / promoteur avec un budget / promoteur qui réserve selon une demande précise
    const acc = d.accommodation || {};
    const accTxt = () => acc.by !== "promoter" ? T("L'hébergement est à la charge de l'Artiste.", "Accommodation is borne by the Artist.")
      : acc.mode === "budget" ? T(`Le Promoteur verse à l'Artiste un budget hébergement de **${acc.details ? money(+String(acc.details).replace(",", "."), f.cur) : "____"}**, avec le paiement dû à la signature ; l'Artiste réserve lui-même son hébergement.`, `The Promoter pays the Artist an accommodation budget of **${acc.details ? money(+String(acc.details).replace(",", "."), f.cur) : "____"}**, with the payment due at signature; the Artist books the accommodation.`)
      : T(`Le Promoteur réserve et prend en charge l'hébergement selon la demande suivante : ${blank(acc.details, "hôtel de bon standing, chambre individuelle par voyageur, pour toute la durée du séjour")}.`, `The Promoter books and pays for accommodation according to the following request: ${blank(acc.details, "good standard hotel, single room per traveller, for the whole stay")}.`);
    // ===== Voyage et hébergement =====
    // transport : artiste / promoteur qui verse un budget / promoteur qui réserve et envoie les billets ; moyens acceptés (avion, train, voiture…)
    const tr = d.travel || (d.transport?.by === "promoter" ? { by: "promoter", mode: "tickets", means: intl ? ["plane"] : ["car"] } : { by: "artist" });
    const MEANS = { plane: ["avion", "plane"], train: ["train", "train"], car: ["voiture", "car"], bus: ["bus", "bus"], boat: ["bateau", "boat"] };
    const meansTxt = (tr.means || []).length ? T(` (moyens acceptés : ${tr.means.map((m) => MEANS[m]?.[0] || m).join(" ou ")})`, ` (accepted means of transport: ${tr.means.map((m) => MEANS[m]?.[1] || m).join(" or ")})`) : "";
    const cName = (code) => { try { return new Intl.DisplayNames([L], { type: "region" }).of(code); } catch { return code; } };
    const routeTxt = d.depart_code ? ` (${cName(d.depart_code)} → ${d.country || T("lieu de l'événement", "event location")})` : "";
    const hasPlane = (tr.means || []).includes("plane"), classed = (tr.means || []).some((m) => m === "plane" || m === "train");
    article(intl ? "Voyage et hébergement" : "Transport et hébergement", intl ? "Travel and accommodation" : "Transport and accommodation");
    ol(tr.by !== "promoter" ? [
      T("Le transport de l'Artiste est à sa charge.", "The Artist's transport is borne by the Artist."),
      accTxt(),
    ] : tr.mode === "budget" ? [
      T(`Le Promoteur verse à l'Artiste un budget transport de **${tr.budget ? money(+tr.budget, f.cur) : "____"}**, avec le paiement dû à la signature. L'Artiste organise lui-même son transport.`,
        `The Promoter pays the Artist a transport budget of **${tr.budget ? money(+tr.budget, f.cur) : "____"}**, with the payment due at signature. The Artist arranges their own transport.`),
      intl ? T("Le Promoteur prend en charge tous les transferts sur place (aéroport ou gare, hôtel, lieu de l'événement) avec un chauffeur, à l'arrivée comme au départ.", "The Promoter provides all local transfers (airport or station, hotel, venue) with a driver, on arrival and departure.") : null,
      accTxt(),
    ] : [
      T(`Le Promoteur réserve et prend en charge le trajet aller-retour${routeTxt} pour ${nTxt(tr.travelers ?? 1)} personne(s)${meansTxt}${classed ? `, en classe ${blank(tr.class, "économique")}` : ""}${hasPlane ? `, avec ${blank(tr.baggage, "un bagage en soute par personne pour le matériel")}` : ""}. Les billets ou les détails du trajet sont réservés en accord avec l'Agence et envoyés au moins ${nTxt(Math.max(5, cdays))} jours avant le départ.`,
        `The Promoter books and pays for the return journey${routeTxt} for ${nTxt(tr.travelers ?? 1)} person(s)${meansTxt}${classed ? `, in ${blank(tr.class, "economy")} class` : ""}${hasPlane ? `, with ${blank(tr.baggage, "one checked bag per person for equipment")}` : ""}. Tickets or journey details are booked in agreement with the Agency and sent at least ${nTxt(Math.max(5, cdays))} days before departure.`),
      intl ? T("Le Promoteur prend en charge tous les transferts sur place (aéroport ou gare, hôtel, lieu de l'événement) avec un chauffeur, à l'arrivée comme au départ.", "The Promoter provides all local transfers (airport or station, hotel, venue) with a driver, on arrival and departure.") : null,
      accTxt(),
    ]);

    // ===== Hospitalité =====
    article("Hospitalité", "Hospitality");
    ol([
      ...(() => {
        const mBud = d.meal_mode === "budget", nm = d.meals ?? 1, det = d.hospitality ? T(` Précisions : ${d.hospitality}`, ` Details: ${d.hospitality}`) : "";
        const mealsFr = nm > 1 ? `${nTxt(nm)} repas chauds` : "un repas chaud", mealsEn = nm > 1 ? `${nTxt(nm)} hot meals` : "one hot meal";
        if (d.meal_mode === "artist") return [
          T(`Le Promoteur fournit ${nTxt(d.drink_tickets ?? 10)} tickets de boissons dès l'arrivée de l'Artiste.${det}`, `The Promoter provides ${nTxt(d.drink_tickets ?? 10)} drink tickets from the Artist's arrival.${det}`),
          T("Comme convenu entre les parties, les repas de l'Artiste sont à sa charge ; le Promoteur ne fournit pas de repas.", "As agreed between the parties, the Artist's meals are at the Artist's own expense; the Promoter does not provide meals."),
          T("Cette clause relève uniquement du Promoteur, et non de la direction de l'établissement. L'Artiste est libre d'utiliser ou de distribuer les tickets.", "This clause is the sole responsibility of the Promoter, not of the venue management. The Artist may use or give away the tickets freely."),
        ];
        if (mBud && tot.mealB) return [
          T(`Le Promoteur fournit ${nTxt(d.drink_tickets ?? 10)} tickets de boissons dès l'arrivée de l'Artiste.${det}`, `The Promoter provides ${nTxt(d.drink_tickets ?? 10)} drink tickets from the Artist's arrival.${det}`),
          T(`Comme convenu entre les parties, le Promoteur ne fournit pas de repas : à la place, il verse à l'Artiste un **budget repas de ${money(tot.mealB, f.cur)}**, inclus dans les paiements (voir l'échéancier de paiement). L'Artiste est libre de se restaurer où il le souhaite.`,
            `As agreed between the parties, the Promoter does not provide meals: instead, it pays the Artist a **meal budget of ${money(tot.mealB, f.cur)}**, included in the payments (see the payment schedule). The Artist is free to eat wherever they wish.`),
          T("Cette clause relève uniquement du Promoteur, et non de la direction de l'établissement. L'Artiste est libre d'utiliser ou de distribuer les tickets.", "This clause is the sole responsibility of the Promoter, not of the venue management. The Artist may use or give away the tickets freely."),
        ];
        return [
          T(`Le Promoteur fournit ${nTxt(d.drink_tickets ?? 10)} tickets de boissons${nm > 0 ? ` et ${mealsFr}` : ""} dès l'arrivée de l'Artiste.${det}`, `The Promoter provides ${nTxt(d.drink_tickets ?? 10)} drink tickets${nm > 0 ? ` and ${mealsEn}` : ""} from the Artist's arrival.${det}`),
          T(`Cette clause relève uniquement du Promoteur, et non de la direction de l'établissement. L'Artiste est libre d'utiliser ou de distribuer tickets${nm > 0 ? " et repas" : ""}.`, `This clause is the sole responsibility of the Promoter, not of the venue management. The Artist may use or give away tickets${nm > 0 ? " and meals" : ""} freely.`),
        ];
      })(),
      d.dressing?.mode === "private" ? T(`Le Promoteur met à la disposition de l'Artiste et de ses accompagnateurs une **loge privée**, réservée à leur seul usage, propre, éclairée, chauffée ou climatisée selon la saison, fermant à clé ou surveillée, à proximité de la scène, dès l'arrivée de l'Artiste et jusqu'à son départ${d.dressing.details ? ` ; elle comprend : ${d.dressing.details}` : ""}.`,
        `The Promoter provides the Artist and their team with a **private dressing room**, for their sole use, clean, lit, heated or air-conditioned as needed, lockable or guarded, close to the stage, from the Artist's arrival until departure${d.dressing.details ? `; it includes: ${d.dressing.details}` : ""}.`)
      : d.dressing?.mode === "shared" ? T(`Le Promoteur met à la disposition de l'Artiste et de ses accompagnateurs une **loge partagée** avec les autres artistes de l'événement, propre, éclairée et sécurisée, à proximité de la scène, avec un espace où l'Artiste peut laisser ses affaires en sécurité${d.dressing.details ? ` ; elle comprend : ${d.dressing.details}` : ""}.`,
        `The Promoter provides the Artist and their team with a **shared dressing room** with the other artists of the event, clean, lit and secure, close to the stage, with a place where the Artist can leave belongings safely${d.dressing.details ? `; it includes: ${d.dressing.details}` : ""}.`) : null,
    ]);

    // ===== Autorisations, visa, taxes =====
    if (intl) {
      article("Visa, autorisations et taxes", "Visa, permits and taxes");
      ol([
        T("Le Promoteur obtient et prend en charge toutes les autorisations nécessaires au séjour et à la performance de l'Artiste et de ses accompagnateurs (visas, permis de travail, autorisations locales).", "The Promoter obtains and pays for all permits needed for the stay and performance of the Artist and their team (visas, work permits, local authorisations)."),
        d.visa_needed ? T(`Un visa est nécessaire pour l'Artiste${d.visa_note ? ` (${d.visa_note})` : ""}. Le Promoteur envoie la lettre d'invitation et tous les documents demandés au plus tard ${d.visa_days ?? 45} jours avant la performance. Si l'Artiste n'obtient pas son visa, **toutes les sommes versées à l'Artiste sont remboursées à 100 %** au Promoteur ${rFr}.`,
          `A visa is required for the Artist${d.visa_note ? ` (${d.visa_note})` : ""}. The Promoter sends the invitation letter and all required documents no later than ${d.visa_days ?? 45} days before the performance. If the Artist does not obtain the visa, **all sums paid to the Artist are refunded 100%** to the Promoter ${rEn}.`) : null,
        d.visa_needed ? T(`Les frais de visa${visaFee ? `, soit **${money(visaFee, f.cur)}**,` : ""} s'ajoutent au cachet et sont à la charge du Promoteur. Ils sont payés **à la signature, en même temps que ${full ? "le cachet" : "l'avance de l'Artiste"}${is15 ? " et la part de l'Agence" : ""}**.`,
          `Visa fees${visaFee ? `, i.e. **${money(visaFee, f.cur)}**,` : ""} come on top of the fee and are paid by the Promoter. They are paid **at signature, together with ${full ? "the fee" : "the Artist's deposit"}${is15 ? " and the Agency share" : ""}**.`) : null,
        T(`L'impôt des non-résidents, les taxes locales sur les artistes, la TVA, les cotisations sociales et les assurances sont à la charge du Promoteur.`, `Non-resident tax, local artist taxes, VAT, social contributions and insurance are borne by the Promoter.`),
      ]);
    } else {
      article("Autorisations et taxes", "Permits and taxes");
      ol([T("Le Promoteur obtient et prend en charge les autorisations nécessaires à l'événement, ainsi que les taxes locales, la TVA et les assurances.", "The Promoter obtains and pays for all permits needed for the event, as well as local taxes, VAT and insurance.")]);
    }

    // ===== Accompagnateurs =====
    article("Invités et accompagnateurs", "Guests and team members");
    par(T("**Invités**", "**Guests**"));
    ol([
      T(`L'Artiste reçoit une liste d'invités de ${nTxt(d.guests ?? 5)} personnes au minimum. Chaque invité reçoit une entrée gratuite ordinaire, qui fonctionne exactement comme un billet acheté par le public : sans badge et sans accès aux espaces réservés (loge, backstage, scène, espace VIP…).`,
        `The Artist receives a guest list of at least ${nTxt(d.guests ?? 5)} people. Each guest receives a regular free entry, which works exactly like a ticket bought by the public: no badge and no access to restricted areas (dressing room, backstage, stage, VIP area…).`),
    ]);
    par(T("**Accompagnateurs**", "**Team members**"));
    par(T("Est accompagnateur un membre de l'équipe de l'Artiste occupant l'une des fonctions suivantes : manager, agent, booker, tour manager, photographe personnel.", "A team member is a member of the Artist's team acting as manager, agent, booker, tour manager or personal photographer."));
    ol([
      T(`L'Artiste reçoit ${nTxt(d.passes ?? 2)} laissez-passer accompagnateurs (entrée gratuite et accès à tous les espaces accessibles à l'Artiste), en plus des invités ci-dessus, avec un badge ARTISTE TEAM (ou équivalent).`, `The Artist receives ${nTxt(d.passes ?? 2)} team passes (free entry and access to all areas available to the Artist), in addition to the guests above, with an ARTIST TEAM badge (or equivalent).`),
      T("Aucune restriction d'accès ne peut séparer les accompagnateurs de l'Artiste (loge s'il y en a une, backstage, scène, restaurant, espace VIP…).", "No access restriction may separate team members from the Artist (dressing room if any, backstage, stage, restaurant, VIP area…)."),
      T("Ces avantages (badge, accès aux espaces de l'Artiste, impossibilité de les séparer de l'Artiste) sont réservés aux accompagnateurs, membres de l'équipe de l'Artiste, et ne s'appliquent pas aux invités.",
        "These benefits (badge, access to the Artist's areas, not being separated from the Artist) are reserved for team members, who belong to the Artist's team, and do not apply to guests."),
      T("Le photographe personnel de l'Artiste travaille librement et uniquement pour l'Artiste ; il ne peut pas être sollicité pour le compte du Promoteur, de son équipe, de ses clients ou des autres artistes de l'événement.", "The Artist's personal photographer works freely and only for the Artist, and may not be asked to work for the Promoter, its team, its clients or the other artists of the event."),
    ]);

    // ===== Exclusivité =====
    const ex = deal.exclusivity || {};
    if (ex.km && ex.days) {
      article("Exclusivité", "Exclusivity");
      ol([T(`L'Agence s'engage à ce que l'Artiste ne se produise pas dans un rayon de ${blank(ex.km)} km autour du lieu de l'événement pendant ${blank(ex.days)} jours avant et après la performance, sauf accord écrit du Promoteur.`, `The Agency undertakes that the Artist will not perform within ${blank(ex.km)} km of the venue for ${blank(ex.days)} days before and after the performance, unless agreed in writing by the Promoter.`)]);
    }

    // ===== Technique =====
    article("Fiche technique et hospitalité sur scène", "Technical rider and stage hospitality");
    par(T("Le Promoteur fournit le matériel et respecte la disposition décrits en Annexe 1, ainsi que l'hospitalité sur scène décrite en Annexe 2.", "The Promoter provides the equipment and set-up described in Appendix 1, and the stage hospitality described in Appendix 2."));

    if (d.extra) { article("Conditions particulières", "Special conditions"); par(d.extra); }

    // ===== Droit applicable =====
    article("Droit applicable et litiges", "Governing law and disputes");
    ol([
      T("Les parties s'engagent à résoudre à l'amiable tout litige lié à l'interprétation ou à l'exécution du présent contrat. À défaut, les tribunaux de Sousse sont compétents, selon la législation tunisienne.", "The parties undertake to settle amicably any dispute about the interpretation or performance of this contract. Failing that, the courts of Sousse have jurisdiction, under Tunisian law."),
      T("Le présent contrat entre en vigueur lorsque le Promoteur le renvoie signé avec les preuves de paiement dues à la signature (voir l'article « Honoraires et paiement »). Le Promoteur imprime le contrat en entier, paraphe chaque page, signe la dernière page et renvoie l'exemplaire complet scanné. L'Agence y appose ensuite sa signature et son cachet et renvoie au Promoteur ce même exemplaire, signé par les deux parties.", "This contract enters into force when the Promoter returns it signed with the proofs of the payments due at signature (see the \"Fee and payment\" article). The Promoter prints the whole contract, initials every page, signs the last page and returns the complete scanned copy. The Agency then adds its signature and stamp and sends that same copy back to the Promoter, signed by both parties."),
      T(`Chaque page porte le numéro du contrat, sa version et un code de contrôle${c.code ? ` (${c.code})` : ""}. Seul le texte généré par l'Agence et portant ce code fait foi : toute modification, rature ou ajout sur un exemplaire imprimé, visible ou non, est sans effet.`, `Every page shows the contract number, its version and a control code${c.code ? ` (${c.code})` : ""}. Only the text generated by the Agency and bearing this code is binding: any change, deletion or addition made on a printed copy, visible or not, has no effect.`),
      L === "en" ? "This contract is drawn up in English, which is the binding language." : null,
    ]);

    // ===== Récapitulatif financier : deux factures séparées =====
    h(T("RÉCAPITULATIF FINANCIER", "FINANCIAL SUMMARY"));
    if (CO) {
      // même répartition que pour un artiste en nom propre, ligne par ligne ; seule différence : tout est versé à l'Agence
      par(T(`**Part de l'Artiste** — encaissée par l'Agence pour le compte de la société de l'Artiste (${b.company_name})`, `**Artist's part** — received by the Agency on behalf of the Artist's company (${b.company_name})`));
      B.push({ kv: [...tot.artist.map(([k, v]) => [k, money(v, f.cur)]), [T("TOTAL ARTISTE", "ARTIST TOTAL"), money(tot.artistTotal, f.cur)]] });
      if (is15) { par(T(`**Part de l'Agence**`, `**Agency share**`));
        B.push({ kv: [...tot.agency.map(([k, v]) => [k, money(v, agCur)]), [T("TOTAL AGENCE", "AGENCY TOTAL"), money(agAmt, agCur)]] }); }
      B.push({ kv: [[T("TOTAL À VERSER À L'AGENCE (Société MineBeat)", "TOTAL PAID TO THE AGENCY (Société MineBeat)"), money(tot.artistTotal + (is15 ? agAmt : 0), f.cur)]] });
    } else {
    par(T(`**Versé directement à l'Artiste** (facture de l'Artiste)`, `**Paid directly to the Artist** (Artist's invoice)`));
    B.push({ kv: [...tot.artist.map(([k, v]) => [k, money(v, f.cur)]), [T("TOTAL ARTISTE", "ARTIST TOTAL"), money(tot.artistTotal, f.cur)]] });
    }
    if (is15 && !CO) {
      par(T(`**Versé à Floriqa Agency - Société MineBeat** (facture séparée de la Société MineBeat)`, `**Paid to Floriqa Agency - Société MineBeat** (separate invoice from Société MineBeat)`));
      B.push({ kv: [...tot.agency.map(([k, v]) => [k, money(v, agCur)]), [T("TOTAL AGENCE", "AGENCY TOTAL"), money(agAmt, agCur)]] });
    }
    // (repas : soit fournis, soit budget repas inclus dans le total de l'Artiste)

    // ===== Annexes =====
    B.push({ pagebreak: true });
    h(T("ANNEXE 1 — FICHE TECHNIQUE", "APPENDIX 1 — TECHNICAL RIDER"));
    const hasB2B = perfs.some((x) => x.b2b);
    // la fiche technique est celle du profil de l'artiste (plus de fiche DJ par défaut) ; les ajouts vont dans les conditions particulières
    let rider = (b.rider || "").trim() || T("Fiche technique à communiquer par l'Agence.", "Technical rider to be provided by the Agency.");
    if (!hasB2B) rider = rider.split(/\n(?=Si la prestation est en B2B|If the set is B2B)/i)[0].trim();
    B.push({ rider });
    h(T("ANNEXE 2 — HOSPITALITÉ SUR SCÈNE", "APPENDIX 2 — STAGE HOSPITALITY"));
    ul([T("des toilettes privées dans les coulisses ;", "private toilets backstage;"),
      T("une table pour les boissons près de la régie, plus basse que celle-ci ; aucune boisson posée sur la régie pendant la performance.", "a drinks table next to the DJ booth, lower than the booth; no drinks on the booth during the performance.")]);
    // ===== Signatures =====
    const ag = c.agency_sign, ps = c.promoter_sign;
    B.push({ pagebreak: true });
    h(T("SIGNATURES", "SIGNATURES"));
    par(T(`Contrat n° **${c.number || ""}**${+d.version > 1 ? `, version ${d.version}` : ""}${c.code ? `, code de contrôle **${c.code}**` : ""}. En signant ci-dessous, les parties approuvent l'intégralité des pages du contrat portant ce code (« Lu et approuvé »).`,
      `Contract no. **${c.number || ""}**${+d.version > 1 ? `, version ${d.version}` : ""}${c.code ? `, control code **${c.code}**` : ""}. By signing below, the parties approve every page of the contract bearing this code ("Read and approved").`));
    B.push({ sign: [
      { title: T("Pour le Promoteur", "For the Promoter"), signed: !!ps, lines: [promoterName, p.kind === "person" ? "" : blank(p.rep_name, ""),
        ps && !ps.paper ? T(`Signé électroniquement par ${ps.name} le ${fmtStamp(ps.at, L)}${ps.ip ? ` (IP ${ps.ip})` : ""}`, `Electronically signed by ${ps.name} on ${fmtStamp(ps.at, L)}${ps.ip ? ` (IP ${ps.ip})` : ""}`) : T("« Lu et approuvé », lieu, date et signature", "\"Read and approved\", place, date and signature")] },
      { title: T("Pour l'Agence", "For the Agency"), signed: !!ag, images: c.agency_images, lines: [`${AGENCY.name} (Floriqa)`, `${AGENCY.rep}, ${AGENCY.repRole[L]}`,
        ag ? T(`Signé électroniquement par ${ag.name} le ${fmtStamp(ag.at, L)}`, `Electronically signed by ${ag.name} on ${fmtStamp(ag.at, L)}`) : T("Signature et cachet", "Signature and stamp")] },
    ] });
    return B;
  }

  // ---------- mise à jour du contrat (avenant) : report de date, tout le reste inchangé ----------
  function amendment(c, u) {
    const L = c.lang === "en" ? "en" : "fr", T = (fr, en) => (L === "en" ? en : fr);
    const d = c.data || {}, p = c.promoter || {}, bk = c.booking || {};
    const artist = c.artist || T("l'Artiste", "the Artist");
    const promoterName = p.kind === "person" ? blank(p.full_name || bk.promoter) : blank(p.company || bk.organization);
    const pl = (list) => (list || []).map((x, i) => `${list.length > 1 ? `${i + 1}. ` : ""}${blank(x.date)} · ${blank(x.time)}${x.duration ? ` (${x.duration})` : ""}`).join(" / ");
    const signedOn = u.contract_date ? new Date(u.contract_date).toLocaleDateString(L === "en" ? "en-GB" : "fr-FR") : "";
    const B = [];
    B.push({ title: T("MISE À JOUR DU CONTRAT", "CONTRACT UPDATE"), number: `${c.number} — ${T("mise à jour", "update")} n° ${u.n}`, label: T("CONTRAT N°", "CONTRACT NO.") });
    B.push({ h: T("ENTRE LES SOUSSIGNÉS :", "BETWEEN:") });
    B.push({ p: T(`**${AGENCY.name}** (Floriqa), représentée par M. ${AGENCY.rep}, agissant pour **${artist}**, ci-après « **l'Agence** » ;`, `**${AGENCY.name}** (Floriqa), represented by Mr ${AGENCY.rep}, acting for **${artist}**, hereinafter "**the Agency**";`) });
    B.push({ p: T(`**Et ${promoterName}**, ci-après « **le Promoteur** ».`, `**And ${promoterName}**, hereinafter "**the Promoter**".`) });
    B.push({ h: T("Article 1 : Objet", "Article 1: Purpose") });
    B.push({ p: T(`Conformément à l'article « Changements » du contrat de performance n° **${c.number}**${signedOn ? ` (envoyé le ${signedOn})` : ""}, les parties conviennent de reporter la performance de l'Artiste à l'événement **${blank(d.event)}**${d.venue ? ` (${d.venue}${d.city ? `, ${d.city}` : ""})` : ""}.`,
      `In accordance with the "Changes" article of performance agreement no. **${c.number}**${signedOn ? ` (sent on ${signedOn})` : ""}, the parties agree to postpone the Artist's performance at the event **${blank(d.event)}**${d.venue ? ` (${d.venue}${d.city ? `, ${d.city}` : ""})` : ""}.`) });
    B.push({ kv: [[T("Date(s) prévue(s) initialement", "Originally scheduled"), pl(u.old)], [T("Nouvelle(s) date(s)", "New date(s)"), pl(u.neu)]] });
    B.push({ h: T("Article 2 : Conditions inchangées", "Article 2: Unchanged terms") });
    B.push({ ol: [
      T("Toutes les autres conditions du contrat restent inchangées et s'appliquent à la nouvelle date : lieu, cachet, conditions techniques, accueil, voyage et hébergement.", "All other terms of the agreement remain unchanged and apply to the new date: venue, fee, technical requirements, hospitality, travel and accommodation."),
      T("Les sommes déjà versées restent acquises et valent pour la nouvelle date.", "Sums already paid remain acquired and apply to the new date."),
      T("Les délais du contrat (solde, annulation, envoi des billets…) se calculent désormais à partir de la nouvelle date.", "The agreement's deadlines (balance, cancellation, sending of tickets…) are now counted from the new date."),
      u.note ? T(`Précision : ${u.note}`, `Note: ${u.note}`) : null,
    ].filter(Boolean) });
    B.push({ h: T("Article 3 : Entrée en vigueur", "Article 3: Entry into force") });
    B.push({ p: T("La présente mise à jour, déjà signée par l'Agence, entre en vigueur dès que le Promoteur la renvoie signée. Elle fait partie intégrante du contrat.", "This update, already signed by the Agency, comes into force as soon as the Promoter returns it signed. It forms an integral part of the agreement.") });
    const ag = c.agency_sign;
    B.push({ sign: [
      { title: T("Pour le Promoteur", "For the Promoter"), signed: false, lines: [promoterName, p.kind === "person" ? "" : blank(p.rep_name, ""), T("« Lu et approuvé », lieu, date et signature", "\"Read and approved\", place, date and signature")] },
      { title: T("Pour l'Agence", "For the Agency"), signed: true, images: c.agency_images, lines: [`${AGENCY.name} (Floriqa)`, `${AGENCY.rep}, ${AGENCY.repRole[L]}`,
        T(`Signé électroniquement par ${(u.by || ag?.name || AGENCY.rep)} le ${fmtStamp(u.at, L)}`, `Electronically signed by ${(u.by || ag?.name || AGENCY.rep)} on ${fmtStamp(u.at, L)}`)] },
    ] });
    return B;
  }

  // **gras** -> segments
  const clean = (s) => String(s).replace(/[  ]/g, " ");
  const rich = (s) => clean(s).split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((t) => t.startsWith("**") ? { text: t.slice(2, -2), bold: true } : t);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const richHtml = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");

  // ---------- aperçu HTML ----------
  function html(c, blocks) {
    const B = blocks || build(c);
    const head = `<div class="ct-head"><div><div class="ct-brand">${AGENCY.brand}</div><div class="ct-sub">${AGENCY.brandSub}</div></div>
      <div class="ct-agency"><b>${AGENCY.name}</b><br>${AGENCY.lines.map(esc).join("<br>")}</div></div>`;
    return head + B.map((x) => {
      if (x.title) return `<h1 class="ct-title">${x.title}</h1><p class="ct-num"><b>${x.label} :</b> ${esc(x.number || "")}</p>`;
      if (x.h) return `<h3>${esc(x.h)}</h3>`;
      if (x.p) return `<p>${richHtml(x.p)}</p>`;
      if (x.ol) return `<ol>${x.ol.map((i) => `<li>${richHtml(i)}</li>`).join("")}</ol>`;
      if (x.ul) return `<ul>${x.ul.map((i) => `<li>${richHtml(i)}</li>`).join("")}</ul>`;
      if (x.kv && !x.kv.length) return "";
      if (x.kv) return `<table class="ct-kv">${x.kv.map(([k, v]) => `<tr><td>${esc(k)}</td><td><b>${esc(blank(v))}</b></td></tr>`).join("")}</table>`;
      if (x.rider) return `<pre class="ct-rider">${esc(x.rider)}</pre>`;
      if (x.pagebreak) return `<hr class="ct-break">`;
      if (x.sign) return `<div class="ct-sign">${x.sign.map((s) => s.none ? "<div></div>" : `<div><b>${esc(s.title)}</b>${s.lines.filter(Boolean).map((l) => `<div>${esc(l)}</div>`).join("")}${s.images && s.images.seal ? `<div class="ct-sigimg"><span style="flex:65"></span><img src="${s.images.seal}" alt=""><span style="flex:35"></span></div>` : s.signed ? `<div class="ct-signed">✓</div>` : `<div class="ct-sigbox"></div>`}</div>`).join("")}</div>`;
      return "";
    }).join("");
  }

  // ---------- code de contrôle : empreinte du texte du contrat ; un mot change -> le code change ----------
  async function codeOf(c) {
    const base = { ...c, code: "", agency_sign: null, agency_images: {}, promoter_sign: null };
    const txt = JSON.stringify(build(base)), h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt));
    const x = [...new Uint8Array(h)].slice(0, 4).map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();
    return `${x.slice(0, 4)}-${x.slice(4)}`;
  }
  // ---------- PDF (pdfmake) ----------
  let lib = null;
  const loadPdf = () => lib ||= new Promise((res, rej) => {
    const s1 = document.createElement("script");
    s1.src = "https://cdn.jsdelivr.net/npm/pdfmake@0.2.10/build/pdfmake.min.js";
    s1.onload = () => { const s2 = document.createElement("script"); s2.src = "https://cdn.jsdelivr.net/npm/pdfmake@0.2.10/build/vfs_fonts.js"; s2.onload = res; s2.onerror = rej; document.head.appendChild(s2); };
    s1.onerror = () => { lib = null; rej(new Error("PDF tool could not load")); }; document.head.appendChild(s1);
  });
  async function pdf(c, { open = false, blob = false, blocks = null, name: fname = null } = {}) {
    await loadPdf();
    if (!blocks && !c.code && c.number && c.number !== "(draft)") c = { ...c, code: await codeOf(c) };
    const B = blocks || build(c), content = [];
    content.push({ columns: [
      { stack: [{ text: AGENCY.brand, fontSize: 22, bold: true, characterSpacing: 4, color: "#223a5c" }, { text: AGENCY.brandSub, fontSize: 8, color: "#667" }] },
      { width: "auto", stack: [{ text: AGENCY.name, bold: true, fontSize: 9 }, ...AGENCY.lines.map((l) => ({ text: l, fontSize: 8, color: "#333" }))], alignment: "right" },
    ], margin: [0, 0, 0, 14] });
    content.push({ canvas: [{ type: "line", x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 0.8, lineColor: "#223a5c" }], margin: [0, 0, 0, 12] });
    for (const x of B) {
      if (x.title) content.push({ text: x.title, fontSize: 18, bold: true, margin: [0, 0, 0, 4] }, { text: [{ text: `${x.label} : `, bold: true }, x.number || ""], margin: [0, 0, 0, 10] });
      else if (x.h) content.push({ text: clean(x.h), bold: true, fontSize: 11, margin: [0, 10, 0, 4] });
      else if (x.p) content.push({ text: rich(x.p), margin: [0, 0, 0, 6], alignment: "justify" });
      else if (x.ol) content.push({ ol: x.ol.map((i) => ({ text: rich(i), margin: [0, 0, 0, 3], alignment: "justify" })), margin: [0, 0, 0, 6] });
      else if (x.ul) content.push({ ul: x.ul.map((i) => ({ text: rich(i), margin: [0, 0, 0, 3] })), margin: [0, 0, 0, 6] });
      else if (x.kv && !x.kv.length) continue;
      else if (x.kv) content.push({ table: { widths: [170, "*"], body: x.kv.map(([k, v]) => [{ text: clean(k), color: "#444" }, { text: clean(blank(v)), bold: true }]) }, layout: "noBorders", margin: [0, 0, 0, 8] });
      else if (x.rider) content.push({ text: clean(x.rider), fontSize: 9, margin: [8, 0, 0, 8] });
      else if (x.pagebreak) content.push({ text: "", pageBreak: "after" });
      else if (x.sign) content.push({ columns: x.sign.map((s) => s.none ? { text: "" } : ({ stack: [{ text: clean(s.title), bold: true, margin: [0, 0, 0, 4] }, ...s.lines.filter(Boolean).map((l) => ({ text: clean(l), fontSize: 9, color: s.signed && /lectroni/.test(l) ? "#1d6b3a" : "#000" })), ...(s.images && s.images.seal ? [{ image: s.images.seal, fit: [210, 120], alignment: "right", margin: [0, 4, 16, 0] }] : [{ table: { widths: ["*"], heights: [s.signed ? 20 : 150], body: [[{ text: "", border: [true, true, true, true] }]] }, layout: { hLineColor: () => "#999", vLineColor: () => "#999" }, margin: [0, 8, 12, 0] }])] })), margin: [0, 24, 0, 0], unbreakable: true });
    }
    const doc = {
      pageSize: "A4", pageMargins: [40, 40, 40, 50], content,
      defaultStyle: { fontSize: 10, lineHeight: 1.25 },
      footer: (cur, total) => ({ columns: [{ text: `${c.lang === "en" ? "Contract" : "Contrat"} n° ${c.number || ""}${+c.data?.version > 1 ? ` · v${c.data.version}` : ""}${c.code ? ` · code ${c.code}` : ""} · ${c.lang === "en" ? "page" : "page"} ${cur}/${total} — ${c.artist || ""}`, fontSize: 7, color: "#555" },
        ...(blocks && !c.initials ? [] : [{ width: 150, text: `${c.lang === "en" ? "Initials" : "Paraphe"} : ____________`, alignment: "right", fontSize: 8, color: "#333" }])], margin: [40, 12, 40, 0] }),
      info: { title: `Contrat ${c.number || ""} ${c.artist || ""}` },
    };
    const name = fname || `${c.lang === "en" ? "Contract" : "Contrat"}-${c.number || "Floriqa"}-${String(c.artist || "").replace(/[^A-Za-z0-9]+/g, "_")}.pdf`;
    const p = window.pdfMake.createPdf(doc);
    if (blob) return await new Promise((res) => p.getBlob((x) => res({ blob: x, name })));
    if (open) p.open(); else p.download(name);
  }

  window.FloriqaContract = { build, amendment, html, pdf, codeOf, defaultClauses, feeParts, totals, money, AGENCY, DEFAULT_RIDER, preload: () => loadPdf().catch(() => {}) };
})();
