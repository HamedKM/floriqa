// Floriqa — modèle du contrat de performance (texte, aperçu HTML, PDF)
// Utilisé par l'admin (manager) et par contract.html (promoteur).
(function () {
  const AGENCY = {
    brand: "FLORIQA",
    brandSub: "Booking agency · floriqa.xyz",
    name: "Société MineBeat",
    lines: ["Rue des Martyrs, Imm Ben Hassine, 5ème étage", "Sousse, Sousse, 4000", "MF : 1673584/L/A/M/000",
      "Banque : STB · Titulaire : STE MINEBEAT", "RIB : 10508051106374678865", "IBAN : TN5910508051106374678865 · BIC : STBKTNTT"],
    address: "Rue des Martyrs, Imm Ben Hassine, 5ème étage, Sousse 4000, Tunisie",
    taxId: "1673584/L/A/M/000",
    rep: "M. Hamed Khalil Maaref",
    repRole: "Gérant",
    mail: "management@floriqa.xyz",
  };

  const DEFAULT_RIDER = `- 3 x Pioneer CDJ 2000 Nexus LINKED OU CDJ 2000 Nexus (2) LINKED OU CDJ 3000 LINKED
- 1 x Mixer Pioneer DJM 900 Nexus OU Rane MP2015
- TRÈS IMPORTANT : monitoring STÉRÉO DE HAUTE QUALITÉ, GAUCHE ET DROITE, dans la cabine, avec contrôle de volume séparé (à partir du BOOTH du mixer). L'Artiste se produit avec des bouchons d'oreilles de protection qui imposent des retours stéréo de qualité.
Si la prestation est en B2B, il faut rajouter un quatrième lecteur :
- 1 x Pioneer CDJ 2000 Nexus LINKED OU CDJ 2000 Nexus (2) LINKED OU CDJ 3000 LINKED`;

  const NUM = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf", "vingt"];
  const nTxt = (n) => { n = +n || 0; const w = NUM[n] ? NUM[n].replace(/^./, (c) => c.toUpperCase()) : ""; return w ? `${w} (${n})` : String(n); };
  const blank = (v, w = "………………") => (v === undefined || v === null || String(v).trim() === "" ? w : String(v).trim());
  const money = (n, cur) => {
    const v = Number(String(n).replace(/\s/g, "").replace(",", "."));
    if (!isFinite(v)) return blank(n);
    const dec = cur === "TND" ? 3 : 2;
    const s = v.toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(v) ? 0 : dec, maximumFractionDigits: dec });
    // espaces insécables (fr-FR) -> espace normal : la police du PDF ne les affiche pas
    return `${s.replace(/[\u202f\u00a0]/g, " ")} ${cur === "€" || cur === "EUR" ? "€" : cur}`;
  };
  // équivalent en € donné à titre indicatif (taux enregistré dans le contrat)
  const eurEq = (n, d) => {
    const rate = Number(d.eur_rate), cur = d.fee_currency || "TND";
    if (!d.show_eur || !rate || cur === "€") return "";
    return ` (≈ ${money(Math.round((Number(n) || 0) / rate), "€")})`;
  };
  const feeParts = (d) => {
    const amount = Number(String(d.fee_amount || "").replace(/\s/g, "").replace(",", ".")) || 0;
    const cur = d.fee_currency || "TND";
    const pct = Number(d.deposit_pct ?? 50);
    const dep = Math.round(amount * pct) / 100;
    return { amount, cur, pct, dep, rest: Math.round((amount - dep) * 1000) / 1000 };
  };

  // ---------- contenu (blocs neutres : h, p, ol, ul, kv, rider, sign) ----------
  function build(c) {
    const d = c.data || {}, b = c.billing || {}, p = c.promoter || {};
    const artist = c.artist || d.artist || "l'Artiste";
    const f = feeParts(d);
    const perfs = (d.performances || []).filter((x) => x && (x.date || x.time));
    const B = [];
    const h = (t) => B.push({ h: t }), par = (t) => B.push({ p: t }), ol = (items) => B.push({ ol: items }), ul = (items) => B.push({ ul: items });

    // Parties
    B.push({ title: "CONTRAT DE PERFORMANCE", number: c.number });
    h("ENTRE LES SOUSSIGNÉS :");
    const idTxt = b.id_number ? `, titulaire de la CIN / du passeport n° ${b.id_number}${b.id_date ? ` délivré(e) le ${b.id_date}` : ""}` : "";
    const minTxt = b.ministry_no ? `, inscrit(e) au Ministère des Affaires Culturelles en Tunisie en tant que ${b.profession || "DJ / Producteur"} professionnel(le) sous le numéro ${b.ministry_no}${b.ministry_date ? ` délivré le ${b.ministry_date}` : ""}` : "";
    par(`**${AGENCY.name}**, exerçant l'activité d'agence de booking sous le nom **Floriqa**, sise ${AGENCY.address}, titulaire du matricule fiscal n° ${AGENCY.taxId}, représentée aux fins des présentes par ${AGENCY.rep} en sa qualité de ${AGENCY.repRole}, agissant en qualité d'agence de représentation de **${blank(b.legal_name)}**${idTxt}, connu(e) sous le nom de scène **${artist}**${minTxt}, ci-après dénommé(e) « **l'Artiste** ».`);
    par("Ci-après dénommée « **l'Agence de représentation de l'Artiste** », d'une part,");
    par("**Et :**");
    if (p.kind === "person") par(`**${blank(p.full_name)}**, titulaire du ${blank(p.id_type, "passeport / CIN")} n° ${blank(p.id_number)}, demeurant ${blank(p.address)}, en sa qualité de Promoteur.`);
    else par(`**${blank(p.company)}**, sise ${blank(p.address)}, titulaire du matricule fiscal n° ${blank(p.tax_id)}, représentée aux fins des présentes par **${blank(p.rep_name)}**, en sa qualité de ${blank(p.rep_role, "Gérant(e)")}.`);
    par("Ci-après dénommé(e) « **le Promoteur** », d'autre part.");

    // Événement
    h("ÉVÉNEMENT");
    const kv = [
      ["Événement", d.event], ["Capacité", d.capacity], ["Établissement", d.venue], ["Date(s) de l'événement", d.event_dates], ["Line-up", d.lineup],
      ["Ville", d.city], ["Pays", d.country], ["Type de performance", d.perf_type || "DJ Set"],
    ];
    if (perfs.length <= 1) {
      const x = perfs[0] || {};
      kv.push(["Date de la performance de l'Artiste", x.date], ["B2B", x.b2b || "Non"], ["Horaires de la performance", x.time], ["Durée de la performance", x.duration]);
    }
    kv.push(["Présence de l'Artiste avant la performance", d.arrival_minutes ? `au moins ${d.arrival_minutes} minutes` : ""],
      ["Loge", d.loge], ["Responsable de l'Artiste le jour de la performance", [p.contact_name, p.contact_phone].filter(Boolean).join(" — ")]);
    B.push({ kv });
    if (perfs.length > 1) {
      par("**Performances de l'Artiste :**");
      ul(perfs.map((x, i) => `Performance ${i + 1} : ${blank(x.date)} — ${blank(x.time)} (${blank(x.duration)})${x.b2b ? ` — B2B avec ${x.b2b}` : ""}`));
    }

    h("DÉTAILS DE L'OFFRE");
    par(`Offre acceptée : **${money(f.amount, f.cur)} net**${eurEq(f.amount, d)}${d.offer_extra ? ` + ${d.offer_extra}` : ""}`);
    if (eurEq(f.amount, d)) par(`L'équivalent en euros est donné à titre purement informatif, au taux du ${d.rate_date || "jour de l'établissement du contrat"}. **Le montant dû est celui exprimé en ${f.cur}**, devise dans laquelle l'Artiste est payé.`);

    h("MODALITÉS DU CONTRAT");
    h("Article 1 : Général");
    ol([
      "La personne qui signe le contrat au nom du Promoteur garantit par sa signature qu'elle a la capacité juridique et le droit de signer les contrats au nom de l'événement cité.",
      "Une fois ce contrat signé et retourné à l'Agence de représentation de l'Artiste, l'Artiste et le Promoteur sont dans l'obligation légale de se conformer aux termes de cet accord.",
      "Le Promoteur doit fournir une sécurité et une assurance à l'Artiste et à ses biens personnels sur les sites liés à l'événement.",
      "Toutes les offres concernant les futures réservations de l'Artiste par le Promoteur doivent être adressées à l'Agence de représentation de l'Artiste ; en aucun cas de telles offres ne doivent être faites directement à l'Artiste ou à un autre représentant.",
      "Le Promoteur a engagé l'Artiste en connaissant son style et ses manières. Le Promoteur ne peut pas tenter d'orienter ou de modifier la performance de l'Artiste. L'Artiste n'est tenu que par les termes du contrat.",
      "Le Promoteur est dans l'obligation de fournir la fiche technique demandée par l'Artiste et décrite à l'article 12 du présent contrat. La non-conformité de la fiche technique donne plein droit à l'Artiste de s'abstenir de se produire. Cette décision n'implique en aucun cas un remboursement des frais de booking : l'avance est conservée et le Promoteur est dans l'obligation de payer le reste du cachet.",
      "L'Artiste est dans l'obligation de se présenter sur le site de l'événement aux horaires indiqués. En cas de décalage des horaires de performance, le Promoteur est tenu d'en informer l'Artiste dans les plus brefs délais ; une solution à l'amiable peut alors être recherchée. Si l'Artiste n'est pas en mesure de se produire aux nouveaux horaires, il est en plein droit de quitter l'événement. Cette décision n'implique en aucun cas un remboursement des frais de booking : l'avance est conservée et le Promoteur est dans l'obligation de payer le reste du cachet.",
      "Le Promoteur ou le responsable de l'Artiste désigné ci-dessus doit accueillir l'Artiste et le guider à l'intérieur de l'événement. Ce responsable doit être joignable par téléphone pour toute aide, assistance ou demande d'information pendant toute la présence de l'Artiste sur le site de l'événement.",
      "Si l'Artiste se présente par son propre moyen de transport, le Promoteur doit lui fournir une place de parking gratuite, sécurisée et la plus proche possible de la chambre ou de la loge de l'Artiste. L'Artiste doit être accueilli au parking par le Promoteur ou par le responsable de l'Artiste désigné ci-dessus.",
      `L'Artiste doit recevoir une liste d'invités de ${nTxt(d.guests ?? 5)} personnes au minimum, ainsi que ${nTxt(d.passes ?? 2)} laissez-passer supplémentaires donnant accès à tout espace accessible à l'Artiste, réservés uniquement aux accompagnateurs définis à l'article 11.`,
      "Le Promoteur s'engage à remettre à l'Artiste, dès son arrivée, un badge ARTISTE lui permettant de circuler librement et sans restriction dans toutes les zones qui lui sont accessibles. Le Promoteur garantit qu'avec ce badge, l'Artiste ne risque pas d'être dérangé par la sécurité.",
    ]);

    h("Article 2 : Honoraires de l'Artiste et modalités de paiement");
    ol([
      `En contrepartie du droit de la performance de l'Artiste dans les conditions indiquées dans le présent contrat, le Promoteur verse à l'Artiste la somme globale, forfaitaire et définitive de **${money(f.amount, f.cur)} net**${eurEq(f.amount, d)}, payable en ${f.cur}. Cette somme est nette de toute déduction de taxes et impositions, qui restent à la charge du Promoteur.`,
      "Si le pays dans lequel se déroule l'événement impose une retenue à la source au-delà du cachet net, le Promoteur doit fournir deux copies de la retenue à la source à l'Artiste : la première est conservée par l'Artiste, la seconde sert de décharge au Promoteur, signée par l'Artiste avec la mention « Reçu ».",
      "Le cachet ne dépend ni du succès de l'événement ni du succès de la vente. Aucune déduction ne peut être faite par le Promoteur. Tous les frais supplémentaires, tels que les frais bancaires liés aux virements, sont à la charge du Promoteur.",
    ]);
    par("Le règlement des honoraires de l'Artiste est effectué comme suit :");
    ul([
      `**${f.pct} % (${money(f.dep, f.cur)}${eurEq(f.dep, d).replace(/^ \(/, ", ").replace(/\)$/, "")})** : avance à la signature du contrat, **sans laquelle le booking n'est pas considéré comme confirmé** ;`,
      `**${100 - f.pct} % (${money(f.rest, f.cur)}${eurEq(f.rest, d).replace(/^ \(/, ", ").replace(/\)$/, "")})** : ${d.balance_method || "le jour de la performance, avant le début de celle-ci"}.`,
    ]);
    par("Le règlement de l'avance est effectué par virement bancaire sur le compte de l'Artiste :");
    B.push({ kv: [["Titulaire du compte", b.bank_holder || b.legal_name], ["Banque", b.bank_name], ["Agence", b.bank_branch], ["RIB", b.rib], ["IBAN", b.iban], ["BIC / SWIFT", b.bic]].filter((x) => x[1]) });

    h("Article 3 : Changements, résiliations, annulations, maladie et force majeure");
    par("**Changements et résiliations**");
    ol([
      "En cas de changements, le Promoteur et l'Agence de représentation de l'Artiste doivent trouver un accord à l'amiable et établir un document complémentaire signé par les deux parties, intitulé « Mise à jour du contrat n° », qui reprend les changements acceptés. Ce document est établi par l'Agence de représentation de l'Artiste.",
      "S'il n'est pas possible de se mettre d'accord sur les changements, les conditions de départ énoncées par le présent contrat s'appliquent. Si cela n'est pas possible, l'accord peut être résilié selon les conditions d'annulation ci-dessous.",
      "La résiliation du contrat n'implique en aucun cas le remboursement de l'avance.",
      "Aucune entente orale ne peut être conclue.",
    ]);
    par("**Annulation**");
    ol([
      `Si l'événement est annulé ou le contrat résilié par le Promoteur plus de ${nTxt(d.cancel_days ?? 30)} jours avant la date de la performance, l'avance est conservée par l'Artiste ; une nouvelle date peut être convenue à l'amiable, avec le même cachet et les mêmes conditions que le présent contrat.`,
      `Si l'événement est annulé ou le contrat résilié par le Promoteur moins de ${nTxt(d.cancel_days ?? 30)} jours avant la date de la performance, l'avance est conservée par l'Artiste et l'Agence de représentation de l'Artiste peut demander le paiement total du cachet.`,
    ]);
    par("**Maladie**");
    ol([
      "En cas d'absence de l'Artiste pour cause de maladie ou de blessure, l'Artiste en informe le Promoteur dans les plus brefs délais. Toute avance versée à l'Artiste est remboursée intégralement dans les 14 jours suivant l'annonce de son incapacité à se produire. Aucune pénalité n'est due par l'Artiste ou par son Agence de représentation.",
      "Si le Promoteur souhaite convenir d'une nouvelle date avec l'Agence de représentation de l'Artiste, l'avance peut être conservée. Les conditions du présent contrat sont maintenues, avec un ajustement de la date par écrit dans un document « Mise à jour du contrat n° » établi par l'Agence de représentation de l'Artiste.",
      "Si le Promoteur et l'Agence de représentation de l'Artiste ne parviennent pas à fixer une nouvelle date, l'avance versée à l'Artiste est remboursée intégralement dans les 14 jours suivant la date prévue.",
      "Aucune entente orale ne peut être conclue.",
    ]);
    par("**Force majeure**");
    ol([
      "Si l'Artiste n'est pas en mesure de se produire à la date convenue en raison de circonstances indépendantes de sa volonté (catastrophe naturelle, grève, défaillance des transports en commun, etc.), il en informe le Promoteur dans les plus brefs délais. L'avance est conservée par l'Artiste. Le Promoteur et l'Agence de représentation de l'Artiste conviennent d'une nouvelle date à laquelle l'Artiste se produira pour le même cachet et aux mêmes conditions.",
      "Si, dans ce cas, le Promoteur et l'Agence de représentation de l'Artiste ne parviennent pas à fixer une nouvelle date, l'avance versée à l'Artiste est conservée.",
      "Aucune pénalité n'est due par l'Artiste ou par son Agence de représentation lorsque l'Artiste ne peut pas se produire pour cause de force majeure.",
      "Si l'événement est annulé en raison de circonstances indépendantes de la volonté du Promoteur (catastrophe naturelle, grève, etc.), le Promoteur en informe l'Agence de représentation de l'Artiste dans les plus brefs délais.",
      "Le Promoteur et l'Agence de représentation de l'Artiste conviennent alors d'une nouvelle date à laquelle l'Artiste se produira pour le même cachet et aux mêmes conditions. Les deux parties rechercheront une solution commune qui ne nuise à aucune d'elles.",
      "Aucune entente orale ne peut être conclue.",
    ]);

    h("Article 4 : Enregistrement et radiodiffusion");
    ol([
      "Il est strictement interdit d'enregistrer ou de diffuser, en direct ou en différé, la performance de l'Artiste sans l'autorisation écrite préalable de l'Agence de représentation de l'Artiste.",
      "L'enregistrement ou la diffusion de la performance nécessite une demande spéciale du Promoteur, qui fait l'objet d'un complément de contrat fixant les conditions d'enregistrement, de diffusion et d'exploitation.",
    ]);

    h("Article 5 : Promotion et médias sociaux");
    ol([
      "Une fois ce contrat signé et l'avance payée, l'Artiste s'engage à fournir au Promoteur un dossier de presse complet (photos, vidéos, biographie et articles nécessaires à la communication).",
      "Toute promotion de l'événement, y compris sur les médias sociaux, les entrevues, les relations publiques, la publicité et toute autre forme de promotion existante ou future, relève de la seule responsabilité du Promoteur.",
      "Pour éviter toute ambiguïté, l'Artiste n'est pas tenu de participer aux activités promotionnelles. **L'Artiste n'a aucune obligation de promouvoir l'événement.**",
      "L'Artiste se réserve le droit d'accepter ou de refuser de participer aux supports de promotion et de communication : affiches, notices, extraits de presse, séances photo, interviews, films et contenus vidéo liés à l'événement, apparitions médiatiques.",
      "**Le Promoteur ne peut communiquer sur la présence de l'Artiste à l'événement qu'à partir de la signature du présent contrat et du paiement de l'avance.**",
      `**L'Artiste doit être présenté sur les supports de communication de la manière suivante : ${blank(d.billing_line || b.billing_line || artist)}**`,
      "Tous les coûts liés à une opération de communication organisée par le Promoteur et impliquant l'Artiste (séance photo, session vidéo, presse, etc.) sont financés entièrement et à l'avance par le Promoteur, y compris le transport, l'hébergement et l'hospitalité (petit-déjeuner, déjeuner, pause café, dîner).",
      "L'Artiste peut demander la présence et la prise en charge d'un accompagnateur (défini à l'article 11) lors de ces opérations de communication.",
      "Si l'événement est à thème ou impose un dress code (par exemple une soirée tout en blanc, une soirée déguisée ou toute autre tenue imposée), l'Artiste n'est pas tenu de respecter ce thème ni ce dress code ; il est libre de s'y conformer ou non.",
    ]);

    h("Article 6 : Cession de droit à l'image");
    ol([
      "Toutes les créations promotionnelles doivent être approuvées par l'Agence de représentation de l'Artiste avant publication. **Seuls les éléments du dossier de presse officiel ou issus d'une opération de communication organisée par le Promoteur de l'événement peuvent être utilisés.**",
      "Toute utilisation de l'image de l'Artiste ou de son projet artistique ne figurant pas dans le dossier de presse officiel doit être validée par l'Agence de représentation de l'Artiste.",
    ]);

    const charge = (x, what) => x && x.by === "promoter"
      ? `${what} est à la charge du Promoteur${x.details ? ` : ${x.details}` : "."}`.replace(/\.?$/, ".")
      : `${what} est à la charge de l'Artiste.`;
    h("Article 7 : Hébergement");
    par(charge(d.accommodation, "L'hébergement"));
    h("Article 8 : Transport et déplacement");
    par(charge(d.transport, "Le transport"));

    h("Article 9 : Hospitalité");
    ol([
      `${nTxt(d.drink_tickets ?? 10)} tickets de boissons non limités et au moins un repas chaud doivent être fournis par le Promoteur dès l'arrivée de l'Artiste sur le site de l'événement.${d.hospitality ? ` Précisions : ${d.hospitality}` : ""}`,
      "Cette clause relève exclusivement de la responsabilité du Promoteur ou de son contact direct, et en aucun cas de la décision du propriétaire de l'établissement ; les relations et accords entre le Promoteur et la direction de l'établissement ne peuvent pas affecter cette clause.",
      "L'Artiste est libre d'utiliser, de ne pas utiliser ou de distribuer les tickets ou les repas à qui bon lui semble.",
      `Si le Promoteur n'est pas en mesure de fournir les repas nécessaires à l'Artiste, il s'engage à lui verser un dédommagement supplémentaire de ${blank(d.meal_buyout, "40 TND")}.`,
    ]);

    h("Article 10 : Visa et taxes nationales supplémentaires");
    ol([
      "Le Promoteur prend à sa charge les frais et autorisations nécessaires au séjour et à la performance de l'Artiste.",
      `Le Promoteur est responsable du paiement de l'impôt des non-résidents si l'Artiste ne se produit pas dans son pays de résidence (${blank(b.residence_country, "Tunisie")}).`,
      "Les taxes locales sur les artistes, la TVA, les frais de visa, les cotisations sociales et les assurances sont à la charge du Promoteur.",
    ]);

    h("Article 11 : Accompagnateurs");
    par("Est défini comme accompagnateur de l'Artiste un membre de son équipe occupant strictement l'une des fonctions suivantes : manager, agent, booker, tour manager, photographe personnel.");
    ol([
      `L'Artiste doit recevoir ${nTxt(d.passes ?? 2)} laissez-passer accompagnateurs garantissant l'entrée gratuite à l'événement et l'accès à tout espace accessible à l'Artiste.`,
      `Ces laissez-passer accompagnateurs ne sont pas inclus dans la liste des ${nTxt(d.guests ?? 5)} invités de l'Artiste mentionnée au point 10 de l'article 1.`,
      "Le Promoteur s'engage à fournir à chaque accompagnateur un badge ARTISTE TEAM (ou équivalent) afin qu'il ne soit séparé de l'Artiste dans aucune zone de l'événement.",
      "Aucune restriction d'accès ne peut séparer les accompagnateurs de l'Artiste (chambre, loge, backstage, scène, restaurant, espace VIP, etc.).",
      "Si l'un des accompagnateurs est un photographe personnel, le Promoteur accepte expressément qu'il puisse exercer son travail librement et dans de bonnes conditions. Sa mission porte exclusivement sur la couverture du travail de l'Artiste ; il ne peut en aucun cas être sollicité pour photographier ou filmer quoi que ce soit d'autre pour le compte du Promoteur, de son équipe ou des participants à l'événement.",
    ]);

    h("Article 12 : Fiche technique et hospitalité durant la performance");
    par("Le Promoteur est tenu de respecter la disposition et le matériel demandés ci-dessous.");
    B.push({ rider: (d.rider || b.rider || DEFAULT_RIDER).trim() });
    par("**Hospitalité sur scène** — l'Artiste apprécierait énormément d'avoir à disposition :");
    ol(["des toilettes privées dans les coulisses ;",
      "une table pour les boissons à proximité de la régie, d'une hauteur inférieure à celle de la régie. Il est préférable de ne pas poser de boissons aux abords de la régie, du début à la fin de la prestation, afin d'éviter tout accident pouvant interrompre la performance de l'Artiste."]);

    if (d.extra) { h("Conditions particulières"); par(d.extra); }

    h("Article 13 : Droit applicable et litiges");
    par("Les parties s'engagent à résoudre à l'amiable tous les litiges auxquels le présent contrat pourrait donner lieu, notamment au sujet de son interprétation ou de son exécution. Le présent contrat entre en vigueur dès sa signature par les deux parties. À défaut d'accord amiable, les litiges seront portés devant les tribunaux de Tunis, conformément à la législation tunisienne en vigueur.");
    par("Fait en deux exemplaires originaux.");

    B.push({ sign: [
      { title: "Pour le Promoteur", lines: [p.kind === "person" ? blank(p.full_name, "") : blank(p.company, ""), p.kind === "person" ? "" : blank(p.rep_name, ""), "Fait à ……………… le ………………", "« Lu et approuvé » + signature"] },
      { title: "Pour l'Agence de représentation de l'Artiste", lines: [`${AGENCY.name} (Floriqa)`, `${AGENCY.rep.replace("M. ", "")}, ${AGENCY.repRole}`, `Fait à Sousse le ${new Date().toLocaleDateString("fr-FR")}`, "Signature et cachet"] },
    ] });
    return B;
  }

  // **gras** -> segments
  const rich = (s) => String(s).replace(/[\u202f\u00a0]/g, " ").split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((t) => t.startsWith("**") ? { text: t.slice(2, -2), bold: true } : t);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const richHtml = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");

  // ---------- aperçu HTML ----------
  function html(c) {
    const B = build(c);
    const head = `<div class="ct-head"><div><div class="ct-brand">${AGENCY.brand}</div><div class="ct-sub">${AGENCY.brandSub}</div></div>
      <div class="ct-agency"><b>${AGENCY.name}</b><br>${AGENCY.lines.map(esc).join("<br>")}</div></div>`;
    return head + B.map((x) => {
      if (x.title) return `<h1 class="ct-title">${x.title}</h1><p class="ct-num"><b>NUMÉRO DE CONTRAT :</b> ${esc(x.number || "")}</p>`;
      if (x.h) return `<h3>${esc(x.h)}</h3>`;
      if (x.p) return `<p>${richHtml(x.p)}</p>`;
      if (x.ol) return `<ol>${x.ol.map((i) => `<li>${richHtml(i)}</li>`).join("")}</ol>`;
      if (x.ul) return `<ul>${x.ul.map((i) => `<li>${richHtml(i)}</li>`).join("")}</ul>`;
      if (x.kv) return `<table class="ct-kv">${x.kv.map(([k, v]) => `<tr><td>${esc(k)}</td><td><b>${esc(blank(v))}</b></td></tr>`).join("")}</table>`;
      if (x.rider) return `<pre class="ct-rider">${esc(x.rider)}</pre>`;
      if (x.sign) return `<div class="ct-sign">${x.sign.map((s) => `<div><b>${esc(s.title)}</b>${s.lines.filter(Boolean).map((l) => `<div>${esc(l)}</div>`).join("")}<div class="ct-sigbox"></div></div>`).join("")}</div>`;
      return "";
    }).join("");
  }

  // ---------- PDF (pdfmake) ----------
  let lib = null;
  const loadPdf = () => lib ||= new Promise((res, rej) => {
    const s1 = document.createElement("script");
    s1.src = "https://cdn.jsdelivr.net/npm/pdfmake@0.2.10/build/pdfmake.min.js";
    s1.onload = () => { const s2 = document.createElement("script"); s2.src = "https://cdn.jsdelivr.net/npm/pdfmake@0.2.10/build/vfs_fonts.js"; s2.onload = res; s2.onerror = rej; document.head.appendChild(s2); };
    s1.onerror = rej; document.head.appendChild(s1);
  });
  async function pdf(c, { open = false } = {}) {
    await loadPdf();
    const B = build(c), content = [];
    content.push({ columns: [
      { stack: [{ text: AGENCY.brand, fontSize: 22, bold: true, characterSpacing: 4, color: "#223a5c" }, { text: AGENCY.brandSub, fontSize: 8, color: "#667" }] },
      { width: "auto", stack: [{ text: AGENCY.name, bold: true, fontSize: 9 }, ...AGENCY.lines.map((l) => ({ text: l, fontSize: 8, color: "#333" }))], alignment: "right" },
    ], margin: [0, 0, 0, 14] });
    content.push({ canvas: [{ type: "line", x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 0.8, lineColor: "#223a5c" }], margin: [0, 0, 0, 12] });
    for (const x of B) {
      if (x.title) { content.push({ text: x.title, fontSize: 18, bold: true, margin: [0, 0, 0, 4] }, { text: [{ text: "NUMÉRO DE CONTRAT : ", bold: true }, x.number || ""], margin: [0, 0, 0, 10] }); }
      else if (x.h) content.push({ text: x.h, bold: true, fontSize: 11, margin: [0, 10, 0, 4] });
      else if (x.p) content.push({ text: rich(x.p), margin: [0, 0, 0, 6], alignment: "justify" });
      else if (x.ol) content.push({ ol: x.ol.map((i) => ({ text: rich(i), margin: [0, 0, 0, 3], alignment: "justify" })), margin: [0, 0, 0, 6] });
      else if (x.ul) content.push({ ul: x.ul.map((i) => ({ text: rich(i), margin: [0, 0, 0, 3] })), margin: [0, 0, 0, 6] });
      else if (x.kv) content.push({ table: { widths: [170, "*"], body: x.kv.map(([k, v]) => [{ text: k, color: "#444" }, { text: blank(v), bold: true }]) }, layout: "noBorders", margin: [0, 0, 0, 8] });
      else if (x.rider) content.push({ text: x.rider, fontSize: 9, margin: [8, 0, 0, 8] });
      else if (x.sign) content.push({ columns: x.sign.map((s) => ({ stack: [{ text: s.title, bold: true, margin: [0, 0, 0, 4] }, ...s.lines.filter(Boolean).map((l) => ({ text: l, fontSize: 9 })), { text: " ", margin: [0, 50, 0, 0] }] })), margin: [0, 24, 0, 0], unbreakable: true });
    }
    const doc = {
      pageSize: "A4", pageMargins: [40, 40, 40, 50], content,
      defaultStyle: { fontSize: 10, lineHeight: 1.25 },
      footer: (cur, total) => ({ columns: [{ text: `Contrat n° ${c.number || ""} — ${c.artist || ""}`, fontSize: 7, color: "#888" }, { text: `${cur} / ${total}`, alignment: "right", fontSize: 7, color: "#888" }], margin: [40, 10, 40, 0] }),
      info: { title: `Contrat ${c.number || ""} ${c.artist || ""}` },
    };
    const name = `Contrat-${c.number || "Floriqa"}-${String(c.artist || "").replace(/[^A-Za-z0-9]+/g, "_")}.pdf`;
    const p = window.pdfMake.createPdf(doc);
    if (open) p.open(); else p.download(name);
  }

  window.FloriqaContract = { build, html, pdf, feeParts, money, AGENCY, DEFAULT_RIDER, preload: () => loadPdf().catch(() => {}) };
})();
