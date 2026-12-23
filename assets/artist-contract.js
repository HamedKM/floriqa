// Contrat de représentation Artiste ↔ Floriqa — version finale simplifiée (décisions du 15/12/2026)
// Deux variantes : artiste payé en nom propre / artiste payé via sa société (choix fait dans le formulaire artiste).
// Les blocs sont affichés et mis en PDF par FloriqaContract.html / FloriqaContract.pdf.
(() => {
  const country = (code, L) => { try { return new Intl.DisplayNames([L], { type: "region" }).of(code) || code; } catch { return code || ""; } };
  const stamp = (d, L) => new Date(d).toLocaleDateString(L === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long", year: "numeric" });
  const isTN = (f) => String(f.nationalities || "").split(",").map((x) => x.trim().toUpperCase()).includes("TN");

  // f = formulaire du nouvel artiste ; o = { lang, number, date, signedBy, images }
  function blocks(f, o = {}) {
    const L = o.lang === "fr" ? "fr" : "en", T = (fr, en) => (L === "en" ? en : fr);
    const co = f.payee_kind === "company", date = o.date || new Date().toISOString();
    const stage = f.stage_name || "…", legal = f.legal_name || "…";
    const res = f.residence_code ? country(f.residence_code, L) : (f.residence_country || "…");
    // pièce d'identité : CIN pour un artiste tunisien, sinon passeport ; avec sa date de délivrance
    const idOf = (x) => { const num = (x.id_number || "").trim(), issued = (x.id_date || "").trim(), cin = x.id_kind ? x.id_kind === "cin" : isTN(x); return num ? (cin
      ? T(`, titulaire de la CIN n° **${num}**${issued ? ` délivrée le ${issued}` : ""}`, `, holder of national ID card no. **${num}**${issued ? ` issued on ${issued}` : ""}`)
      : T(`, titulaire du passeport n° **${num}**${issued ? ` délivré le ${issued}` : ""}`, `, holder of passport no. **${num}**${issued ? ` issued on ${issued}` : ""}`)) : ""; };
    const id = idOf(f), mates = (Array.isArray(f.members) ? f.members : []).filter((x) => String(x?.legal_name || "").trim()), group = mates.length > 0;
    const B = [], h = (t) => B.push({ h: t }), p = (t) => B.push({ p: t });

    B.push({ title: T("CONTRAT DE REPRÉSENTATION ARTISTE – FLORIQA", "ARTIST REPRESENTATION AGREEMENT – FLORIQA"), label: T("CONTRAT N°", "AGREEMENT NO."), number: o.number || "" });

    h(T("Parties", "Parties"));
    p(T("**L'Agence** : Société MineBeat, exerçant l'activité d'agence de booking sous le nom Floriqa, sise Rue des Martyrs, Imm Ben Hassine, 5ème étage, Sousse 4000, Tunisie, matricule fiscal n° 1673584/L/A/M/000, représentée par M. Hamed Khalil Maaref, Gérant.",
      "**The Agency**: Société MineBeat, operating a booking agency under the name Floriqa, located at Rue des Martyrs, Imm Ben Hassine, 5th floor, Sousse 4000, Tunisia, tax ID 1673584/L/A/M/000, represented by Mr. Hamed Khalil Maaref, Manager."));
    if (group) {
      p(T(`**L'Artiste** : le projet artistique **${stage}**, basé en **${res}** et composé de :`, `**The Artist**: the artistic project **${stage}**, based in **${res}** and made up of:`));
      B.push({ ul: [T(`**${legal}**${id}, membre référent`, `**${legal}**${id}, lead member`), ...mates.map((x) => `**${x.legal_name.trim()}**${idOf(x)}`)] });
    } else p(T(`**L'Artiste** : **${legal}**${id}, résidant en **${res}**, connu(e) sous le nom d'artiste **${stage}**.`,
      `**The Artist**: **${legal}**${id}, residing in **${res}**, known under the artist name **${stage}**.`));
    if (co) p(T(`**Artiste payé via sa société** : l'Agence représente la société de l'Artiste, **${f.company_name || "…"}**, matricule fiscal n° **${f.company_tax_id || "…"}**, sise **${f.company_address || "…"}**, qui représente l'Artiste. Dans ce contrat, « l'Artiste » désigne alors l'Artiste et sa société.`,
      `**Artist paid through their company**: the Agency represents the Artist's company, **${f.company_name || "…"}**, tax ID **${f.company_tax_id || "…"}**, located at **${f.company_address || "…"}**, which represents the Artist. In this agreement, "the Artist" then means the Artist and their company.`));
    if (group) {
      p(co ? T(`Dans ce contrat, « l'Artiste » désigne tous les membres ensemble. Le membre référent, **${legal}**, donne les accords au nom du groupe. Le partage de l'argent entre les membres ne concerne pas l'Agence.`, `In this agreement, "the Artist" means all the members together. The lead member, **${legal}**, gives approvals on behalf of the group. How the money is shared between the members does not concern the Agency.`)
        : T(`Dans ce contrat, « l'Artiste » désigne tous les membres ensemble. Le membre référent, **${legal}**, donne les accords au nom du groupe et reçoit les factures de commission de l'Agence. Chaque membre reçoit sa part du cachet directement sur son propre compte bancaire ; la répartition est décidée par les membres et communiquée à l'Agence par le membre référent.`, `In this agreement, "the Artist" means all the members together. The lead member, **${legal}**, gives approvals on behalf of the group and receives the Agency's commission invoices. Each member receives their share of the fee directly into their own bank account; the split is decided by the members and given to the Agency by the lead member.`));
      p(T("Si un membre quitte ou rejoint le groupe, l'Artiste prévient l'Agence, qui met ce contrat à jour.", "If a member leaves or joins the group, the Artist informs the Agency, which updates this agreement."));
    }

    h(T("Article 1 — Rôle de l'Agence", "Article 1 — Role of the Agency"));
    p(T("**1.1** L'Agence représente l'Artiste : elle cherche des dates, négocie avec les promoteurs, suit les paiements et assure sa promotion (site floriqa.xyz, press kit, prospection).", "**1.1** The Agency represents the Artist: it looks for dates, negotiates with promoters, follows up on payments and promotes the Artist (floriqa.xyz, press kit, prospecting)."));
    p(T("**1.2** L'Artiste donne à l'Agence le mandat de signer les contrats de booking en son nom, uniquement après son accord sur la date, le lieu, le cachet et les conditions principales.", "**1.2** The Artist authorises the Agency to sign booking contracts on the Artist's behalf, only after the Artist has approved the date, venue, fee and main terms."));
    p(T("**1.3** Ce contrat n'est pas exclusif : l'Artiste peut trouver et gérer des dates lui-même ou avec d'autres.", "**1.3** This agreement is non-exclusive: the Artist may find and manage dates alone or with others."));
    p(T("**1.4** L'Agence fait de son mieux pour obtenir les meilleures conditions, sans pouvoir garantir un nombre de dates ou un cachet.", "**1.4** The Agency does its best to get the best terms, without being able to guarantee a number of dates or a fee."));

    h(T("Article 2 — Durée et sortie", "Article 2 — Term and exit"));
    p(T("**2.1** Ce contrat n'a pas de durée. L'Artiste peut quitter l'Agence à tout moment, par écrit.", "**2.1** This agreement has no fixed term. The Artist may leave the Agency at any time, in writing."));
    p(T("**2.2** Un booking en cours (dès le début de la négociation avec le promoteur) est mené jusqu'au bout.", "**2.2** A booking in progress (from the start of negotiation with the promoter) is completed."));
    p(T("**2.3** Si la dernière prospection faite pour l'Artiste date de moins de 45 jours, l'Agence continue de le représenter officiellement jusqu'à 45 jours après cette prospection, pour garder sa crédibilité auprès des contacts prospectés. Pendant ce délai, l'Artiste reste libre de gérer seul ses propres dates, sans commission.",
      "**2.3** If the last prospecting done for the Artist is less than 45 days old, the Agency keeps officially representing the Artist until 45 days after that prospecting, to protect its credibility with the contacts approached. During this period, the Artist remains free to manage their own dates alone, with no commission."));
    p(T("**2.4** L'Agence peut aussi mettre fin au contrat ; les bookings déjà signés sont honorés.", "**2.4** The Agency may also end this agreement; bookings already signed are honoured."));
    p(T("**2.5** À la sortie, l'Agence retire le profil, la page et le press kit de l'Artiste.", "**2.5** When the Artist leaves, the Agency removes the Artist's profile, page and press kit."));

    h(T("Article 3 — Bookings", "Article 3 — Bookings"));
    p(T("**3.1** Chaque booking fait l'objet d'un contrat avec le promoteur : celui de l'Agence ou, si l'Agence l'accepte, celui du promoteur. Ce sont les conditions de ce contrat signé qui s'appliquent.",
      "**3.1** Each booking is covered by a contract with the promoter: the Agency's own or, if the Agency accepts it, the promoter's. The terms of that signed contract are the ones that apply."));
    p(T("**3.2** L'Artiste respecte les contrats signés en son nom, y compris les engagements acceptés avec son accord (horaires, exclusivité, marques…).", "**3.2** The Artist honours contracts signed on the Artist's behalf, including commitments accepted with the Artist's approval (schedule, exclusivity, brands…)."));
    p(T("**3.3** L'Artiste peut refuser une date ou un promoteur, et demander à ne pas être proposé à certains promoteurs.", "**3.3** The Artist may turn down a date or a promoter, and may ask not to be offered to certain promoters."));
    p(T("**3.4** L'Artiste tient à jour dans le panel sa fiche technique, ses disponibilités et ses informations de facturation. La fiche technique est reprise dans les contrats de booking : elle doit être exacte.", "**3.4** The Artist keeps their technical rider, availability and billing details up to date in the panel. The technical rider is included in booking contracts and must be accurate."));
    p(T("**3.5** L'Artiste n'annonce pas une date avant que l'Agence l'ait confirmée.", "**3.5** The Artist does not announce a date before the Agency has confirmed it."));

    h(T("Article 4 — Commission", "Article 4 — Commission"));
    p(T("**4.1** La commission de l'Agence dépend de qui trouve et gère la date :", "**4.1** The Agency's commission depends on who finds and manages the date:"));
    B.push({ kv: [
      [T("L'Artiste trouve et gère la date lui-même", "The Artist finds and manages the date alone"), "0 %"],
      [T("L'Artiste trouve la date, l'Agence la gère", "The Artist finds the date, the Agency manages it"), T("10 % du cachet", "10% of the fee")],
      [T("L'Agence trouve la date", "The Agency finds the date"), T("15 % du cachet (le promoteur paie aussi à l'Agence une part de 15 % en plus du cachet)", "15% of the fee (the promoter also pays the Agency a 15% share on top of the fee)")],
    ] });
    if (!co) {
      p(T("**4.2** Le promoteur verse le cachet et les budgets directement à l'Artiste ; à 15 %, il verse en plus la part de l'Agence, en totalité à la signature, sur le compte de l'Agence. L'Agence facture ensuite à l'Artiste sa commission, calculée sur le cachet net, sans les frais ni les suppléments (enregistrement, visa, transport, repas…).",
        "**4.2** The promoter pays the fee and budgets directly to the Artist; at 15%, the promoter also pays the Agency's share, in full on signature, into the Agency's account. The Agency then invoices the Artist for its commission, calculated on the net fee, excluding costs and supplements (recording, visa, travel, meals…)."));
      p(T("**4.3** À 15 %, l'Artiste paie sa commission dès qu'il reçoit le premier paiement du promoteur ; l'Agence la garde même si la date n'a finalement pas lieu, sauf en cas de maladie de l'Artiste ou d'arrangement à l'amiable. À 10 %, il la paie dans les 10 jours après avoir reçu le paiement du promoteur ; si la date n'a finalement pas lieu, la commission n'est pas remboursée : elle compte comme une avance sur la commission de son prochain booking.",
        "**4.3** At 15%, the Artist pays the commission as soon as the promoter's first payment is received; the Agency keeps it even if the date does not take place, unless the Artist is ill or it is agreed otherwise amicably. At 10%, the Artist pays it within 10 days of receiving the promoter's payment; if the date does not take place after all, the commission is not refunded: it counts as an advance on the commission for the Artist's next booking."));
      p(T("**4.4** Si la commission n'est pas payée dans ce délai, l'Agence peut suspendre son travail pour l'Artiste jusqu'au paiement.", "**4.4** If the commission is not paid within this period, the Agency may suspend its work for the Artist until payment."));
    } else {
      p(T("**4.2** Le promoteur verse tout sur le compte de l'Agence (part de l'Artiste, budgets et, à 15 %, part de l'Agence). L'Agence encaisse la part de l'Artiste pour le compte de la société de l'Artiste, garde sa part et sa commission (10 % ou 15 % du cachet net, sans les frais ni les suppléments), puis reverse le reste à cette société, contre une facture de celle-ci. Exemple à 15 % pour un cachet de 1 000 € : le promoteur verse 1 150 € à l'Agence, qui garde 300 € et reverse 850 € à la société de l'Artiste. L'Artiste n'a donc rien à payer à l'Agence.",
        "**4.2** The promoter pays everything into the Agency's account (the Artist's share, budgets and, at 15%, the Agency's share). The Agency collects the Artist's share on behalf of the Artist's company, keeps its share and its commission (10% or 15% of the net fee, excluding costs and supplements), then pays the rest to that company, against an invoice from it. Example at 15% for a €1,000 fee: the promoter pays €1,150 to the Agency, which keeps €300 and pays €850 to the Artist's company. The Artist therefore has nothing to pay the Agency."));
      p(T("**4.3** À 15 %, l'Agence garde sa commission même si la date n'a finalement pas lieu, sauf en cas de maladie de l'Artiste ou d'arrangement à l'amiable. À 10 %, si la date n'a finalement pas lieu, la commission compte comme une avance sur la commission du prochain booking de l'Artiste.",
        "**4.3** At 15%, the Agency keeps its commission even if the date does not take place, unless the Artist is ill or it is agreed otherwise amicably. At 10%, if the date does not take place after all, the commission counts as an advance on the commission for the Artist's next booking."));
    }
    p(T(`**${co ? "4.4" : "4.5"}** La commission est dans la devise du contrat de booking : en dinars tunisiens si l'Artiste réside en Tunisie et que l'événement a lieu en Tunisie, en euros dans tous les autres cas.`,
      `**${co ? "4.4" : "4.5"}** The commission is in the currency of the booking contract: Tunisian dinars if the Artist resides in Tunisia and the event takes place in Tunisia, euros in all other cases.`));

    h(T("Article 5 — Annulation par l'Artiste", "Article 5 — Cancellation by the Artist"));
    p(T("**5.1** S'il ne peut pas jouer, l'Artiste prévient l'Agence au plus vite.", "**5.1** If the Artist cannot perform, the Artist informs the Agency as soon as possible."));
    p(T("**5.2** En cas de maladie, d'annulation sans raison valable ou de visa manqué parce qu'il n'a pas fourni ses documents à temps, l'Artiste rembourse au promoteur ce que prévoit le contrat de booking, et rembourse à l'Agence la part qu'elle a dû rendre au promoteur.",
      "**5.2** In case of illness, cancellation without valid reason, or a visa refused because the Artist did not provide the documents in time, the Artist refunds the promoter as set out in the booking contract, and reimburses the Agency for the share it had to return to the promoter."));
    p(T("**5.3** En cas de maladie, l'Agence rend à l'Artiste la commission déjà payée sur ce booking. En cas d'annulation sans raison valable ou de visa manqué, elle la garde, sauf arrangement à l'amiable.",
      "**5.3** In case of illness, the Agency returns to the Artist the commission already paid on that booking. In case of cancellation without valid reason or a missed visa, it keeps it, unless agreed otherwise amicably."));
    p(T("**5.4** En cas de force majeure ou de visa refusé sans faute de sa part, l'Artiste et l'Agence trouvent ensemble une solution à l'amiable.",
      "**5.4** In case of force majeure or a visa refused through no fault of the Artist, the Artist and the Agency find an amicable solution together."));
    if (co) p(T("**5.5** L'Artiste étant payé via sa société, c'est l'Agence qui rembourse le promoteur avec les sommes qu'elle a encaissées ; si elle les a déjà reversées, la société de l'Artiste les lui rend.",
      "**5.5** As the Artist is paid through their company, the Agency refunds the promoter from the sums it has collected; if it has already paid them over, the Artist's company returns them to the Agency."));

    h(T("Article 6 — Image et promotion", "Article 6 — Image and promotion"));
    p(T("**6.1** L'Artiste autorise l'Agence à utiliser son nom, son image et ses contenus pour sa promotion et sa prospection, pendant la collaboration et uniquement dans ce cadre. Il garantit avoir les droits sur les contenus qu'il fournit.", "**6.1** The Artist authorises the Agency to use the Artist's name, image and content for promotion and prospecting, during the collaboration and only for that purpose. The Artist warrants holding the rights to the content provided."));
    p(T("**6.2** Le nom d'artiste, la page et le press kit ne sont modifiés que par l'Agence ou avec sa validation. La photo de la page « Artists » est choisie par l'Agence.", "**6.2** The artist name, page and press kit are changed only by the Agency or with its approval. The photo on the \"Artists\" page is chosen by the Agency."));
    p(T("**6.3** L'Agence décide, après avoir consulté l'Artiste, de toute association à une marque et de la façon dont il est présenté sur les affiches.", "**6.3** The Agency decides, after consulting the Artist, on any association with a brand and on how the Artist is billed on posters."));

    h(T("Article 7 — Panel et équipe", "Article 7 — Panel and team"));
    p(T("**7.1** L'Artiste accède à son panel sur floriqa.xyz. Il peut y ajouter son équipe (manager, assistant, label…), dont il est responsable ; l'équipe n'a jamais accès aux rooms.", "**7.1** The Artist has access to their panel on floriqa.xyz. The Artist may add their team (manager, assistant, label…) and is responsible for it; the team never has access to rooms."));
    p(T("**7.2** Les échanges officiels passent par le panel et les adresses @floriqa.xyz.", "**7.2** Official communication goes through the panel and @floriqa.xyz addresses."));

    h(T("Article 8 — Données personnelles", "Article 8 — Personal data"));
    p(T("**8.1** Les données de l'Artiste ne servent qu'au travail : contrats, factures, visas, promotion. Certaines figurent dans les contrats de booking (nom réel, pièce d'identité, n° d'inscription au Ministère, coordonnées bancaires).", "**8.1** The Artist's data is used only for work: contracts, invoices, visas, promotion. Some of it appears in booking contracts (legal name, ID document, Ministry registration number, bank details)."));
    p(T("**8.2** Dans la plateforme, seuls l'Agence et ses Floriqa Agents y ont accès. Elles sont supprimées à la sortie de l'Artiste, sauf les pièces que la loi oblige à garder.", "**8.2** In the platform, only the Agency and its Floriqa Agents have access to it. It is deleted when the Artist leaves, except documents the law requires to be kept."));

    h(T("Article 9 — Dispositions finales", "Article 9 — Final provisions"));
    p(T("**9.1** L'Artiste reste un professionnel indépendant.", "**9.1** The Artist remains an independent professional."));
    p(T("**9.2** Si l'Agence met à jour ce contrat, elle le présente à l'Artiste ; s'il ne l'accepte pas, il peut quitter l'Agence selon l'article 2.", "**9.2** If the Agency updates this agreement, it presents the update to the Artist; if the Artist does not accept it, the Artist may leave the Agency under Article 2."));
    p(T("**9.3** Droit tunisien. À défaut d'accord amiable, les tribunaux de Sousse sont compétents.", "**9.3** Tunisian law applies. Failing an amicable settlement, the courts of Sousse have jurisdiction."));
    if (o.code) p(T(`Contrat n° **${o.number || ""}**, code de contrôle **${o.code}** : ce numéro et ce code figurent en bas de chaque page. ${group ? "Le membre référent paraphe chaque page et tous les membres signent à la fin" : "L'Artiste paraphe chaque page et signe la dernière"}.`,
      `Agreement no. **${o.number || ""}**, control code **${o.code}**: this number and code appear at the bottom of every page. ${group ? "The lead member initials every page and all the members sign at the end" : "The Artist initials every page and signs the last one"}.`));
    p(T(`Fait le **${stamp(date, L)}**.`, `Done on **${stamp(date, L)}**.`));

    B.push({ sign: [
      { title: T("Pour l'Agence (Société MineBeat)", "For the Agency (Société MineBeat)"), signed: !!o.signedBy, images: o.images || {}, lines: [T("Hamed Khalil Maaref, Gérant", "Hamed Khalil Maaref, Manager"),
        o.signedBy ? T(`Signé par ${o.signedBy} le ${stamp(date, L)}`, `Signed by ${o.signedBy} on ${stamp(date, L)}`) : T("Signature et cachet", "Signature and stamp")] },
      { title: group ? T("Pour l'Artiste — membre référent", "For the Artist — lead member") : T("Pour l'Artiste", "For the Artist"), signed: false, lines: [legal, co ? `${f.company_name || ""}` : "", T("« Lu et approuvé », date et signature", "\"Read and approved\", date and signature")] },
    ] });
    // groupe : une case de signature par membre, deux par ligne
    for (let i = 0; i < mates.length; i += 2) B.push({ sign: [0, 1].map((k) => mates[i + k]).map((x) => x ? { title: T("Pour l'Artiste — membre", "For the Artist — member"), signed: false, lines: [x.legal_name.trim(), T("« Lu et approuvé », date et signature", "\"Read and approved\", date and signature")] } : { none: true }) });
    return B;
  }
  // code de contrôle : empreinte du texte du contrat (sans signature ni cachet), 8 caractères
  async function code(f, o = {}) {
    const txt = JSON.stringify(blocks(f, { ...o, code: "", images: {}, signedBy: o.signedBy }).map((x) => x.sign ? null : x));
    const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt));
    return [...new Uint8Array(h)].slice(0, 4).map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  }
  window.FloriqaArtistContract = { blocks, code };
})();
