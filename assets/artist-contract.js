// Contrat de représentation Artiste ↔ Floriqa (texte du doc « Contrat Artiste – Agence Floriqa »)
// Deux variantes : artiste payé en nom propre / artiste payé via sa société (choix fait dans le formulaire artiste).
// Les blocs sont affichés et mis en PDF par FloriqaContract.html / FloriqaContract.pdf.
(() => {
  const country = (code, L) => { try { return new Intl.DisplayNames([L], { type: "region" }).of(code) || code; } catch { return code || ""; } };
  const stamp = (d, L) => new Date(d).toLocaleDateString(L === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long", year: "numeric" });

  // f = formulaire du nouvel artiste ; o = { lang, number, date, signedBy }
  function blocks(f, o = {}) {
    const L = o.lang === "fr" ? "fr" : "en", T = (fr, en) => (L === "en" ? en : fr);
    const co = f.payee_kind === "company", date = o.date || new Date().toISOString();
    const stage = f.stage_name || "…", legal = f.legal_name || "…";
    const res = f.residence_code ? country(f.residence_code, L) : (f.residence_country || "…");
    const id = (f.id_number || "").trim() ? T(`, titulaire de la CIN / du passeport n° **${f.id_number}**${f.id_date ? ` délivré(e) le ${f.id_date}` : ""}`, `, holder of ID card / passport no. **${f.id_number}**${f.id_date ? ` issued on ${f.id_date}` : ""}`) : "";
    const minFee = (f.min_fee || "").trim();
    const B = [], h = (t) => B.push({ h: t }), p = (t) => B.push({ p: t });

    B.push({ title: T("CONTRAT DE REPRÉSENTATION ARTISTE – FLORIQA", "ARTIST REPRESENTATION AGREEMENT – FLORIQA"), label: T("CONTRAT N°", "AGREEMENT NO."), number: o.number || "" });

    h(T("Parties", "Parties"));
    p(T("**L'Agence** : Société MineBeat, exerçant l'activité d'agence de booking sous le nom Floriqa, sise Rue des Martyrs, Imm Ben Hassine, 5ème étage, Sousse 4000, Tunisie, matricule fiscal n° 1673584/L/A/M/000, représentée par M. Hamed Khalil Maaref, Gérant.",
      "**The Agency**: Société MineBeat, operating a booking agency under the name Floriqa, located at Rue des Martyrs, Imm Ben Hassine, 5th floor, Sousse 4000, Tunisia, tax ID 1673584/L/A/M/000, represented by Mr. Hamed Khalil Maaref, Manager."));
    p(T(`**L'Artiste** : le projet artistique **${stage}**, représenté par son membre référent **${legal}**${id}, résidant en **${res}**.`,
      `**The Artist**: the artistic project **${stage}**, represented by its lead member **${legal}**${id}, residing in **${res}**.`));
    if (co) p(T(`**Artiste payé via sa société** : l'Agence représente la société de l'Artiste, **${f.company_name || "…"}**, matricule fiscal n° **${f.company_tax_id || "…"}**, sise **${f.company_address || "…"}**, qui représente l'Artiste. Dans ce contrat, « l'Artiste » désigne alors l'Artiste et sa société.`,
      `**Artist paid through their company**: the Agency represents the Artist's company, **${f.company_name || "…"}**, tax ID **${f.company_tax_id || "…"}**, located at **${f.company_address || "…"}**, which represents the Artist. In this agreement, "the Artist" then means the Artist and their company.`));
    p(co ? T("Pour un projet à plusieurs membres, le membre référent donne les accords au nom du projet.", "For a project with several members, the lead member gives approvals on behalf of the project.")
      : T("Pour un projet à plusieurs membres, le membre référent donne les accords au nom du projet et encaisse les cachets.", "For a project with several members, the lead member gives approvals on behalf of the project and receives the fees."));

    h(T("Article 1 — Rôle de l'Agence", "Article 1 — Role of the Agency"));
    p(T("**1.1** L'Agence représente l'Artiste : elle cherche des dates, négocie avec les promoteurs, suit les paiements et assure sa promotion (site floriqa.xyz, press kit, prospection).", "**1.1** The Agency represents the Artist: it looks for dates, negotiates with promoters, follows up on payments and promotes the Artist (floriqa.xyz, press kit, prospecting)."));
    p(T("**1.2** L'Artiste donne à l'Agence le mandat de signer les contrats de booking en son nom, uniquement après son accord sur la date, le lieu, le cachet et les conditions principales.", "**1.2** The Artist authorises the Agency to sign booking contracts on the Artist's behalf, only after the Artist has approved the date, venue, fee and main terms."));
    p(T("**1.3** Ce contrat n'est pas exclusif : l'Artiste peut trouver et gérer des dates lui-même ou avec d'autres.", "**1.3** This agreement is non-exclusive: the Artist may find and manage dates alone or with others."));
    p(T("**1.4** L'Agence s'engage à faire de son mieux pour obtenir à l'Artiste les meilleurs deals possibles (cachet, conditions, visibilité) et à défendre ses intérêts dans chaque négociation. C'est un engagement d'effort, pas de résultat : les conditions finales dépendent de chaque promoteur, et l'Agence ne garantit ni un nombre de dates, ni un cachet, ni des conditions précises.",
      "**1.4** The Agency undertakes to do its best to get the Artist the best possible deals (fee, terms, visibility) and to defend the Artist's interests in every negotiation. This is a commitment of effort, not of result: final terms depend on each promoter, and the Agency guarantees no number of dates, no fee and no specific terms."));

    h(T("Article 2 — Durée et sortie", "Article 2 — Term and exit"));
    p(T("**2.1** Ce contrat n'a pas de durée. L'Artiste peut quitter l'Agence à tout moment, par écrit.", "**2.1** This agreement has no fixed term. The Artist may leave the Agency at any time, in writing."));
    p(T("**2.2** Un booking en cours (dès le début de la négociation avec le promoteur) est mené jusqu'au bout.", "**2.2** A booking in progress (from the start of negotiation with the promoter) is completed."));
    p(T("**2.3** Si la dernière prospection faite pour l'Artiste date de moins de 45 jours, l'Agence continue de le représenter officiellement jusqu'à 45 jours après cette prospection, pour garder sa crédibilité auprès des contacts prospectés. Pendant ce délai, l'Artiste reste libre de gérer seul ses propres dates, sans commission.",
      "**2.3** If the last prospecting done for the Artist is less than 45 days old, the Agency keeps officially representing the Artist until 45 days after that prospecting, to protect its credibility with the contacts approached. During this period, the Artist remains free to manage their own dates alone, with no commission."));
    p(T("**2.4** L'Agence peut mettre fin au contrat à tout moment, sans avoir à donner de motif par écrit. Les bookings déjà signés sont honorés.", "**2.4** The Agency may end this agreement at any time, without giving written reasons. Bookings already signed are honoured."));
    p(T("**2.5** À la sortie, l'Agence retire le profil, la page et le press kit de l'Artiste.", "**2.5** When the Artist leaves, the Agency removes the Artist's profile, page and press kit."));

    h(T("Article 3 — Bookings", "Article 3 — Bookings"));
    p(T("**3.1** Chaque booking fait l'objet d'un contrat avec le promoteur : celui de l'Agence ou, si l'Agence l'accepte, celui du promoteur. Les conditions (paiements, voyage, hébergement, hospitalité, invités, annulation…) sont négociées pour chaque date. Ce sont celles du contrat signé qui s'appliquent.",
      "**3.1** Each booking is covered by a contract with the promoter: the Agency's own or, if the Agency accepts it, the promoter's. Terms (payments, travel, accommodation, hospitality, guests, cancellation…) are negotiated for each date. The terms of the signed contract are the ones that apply."));
    p(T("**3.2** L'Artiste respecte les contrats signés en son nom, y compris les engagements acceptés avec son accord (horaires, exclusivité, dress code, marques…).", "**3.2** The Artist honours contracts signed on the Artist's behalf, including commitments accepted with the Artist's approval (schedule, exclusivity, dress code, brands…)."));
    p(T(`**3.3** L'Artiste peut refuser une date ou un promoteur, et demander à ne pas être proposé à certains promoteurs. L'Agence ne propose pas de cachet inférieur à son cachet minimum${minFee ? `, **${minFee}**,` : " (celui qu'il lui indique)"} sans son accord.`,
      `**3.3** The Artist may turn down a date or a promoter, and may ask not to be offered to certain promoters. The Agency does not offer a fee below the Artist's minimum fee${minFee ? `, **${minFee}**,` : " (as the Artist tells the Agency)"} without the Artist's approval.`));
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
      p(T("**4.2** Le promoteur verse le cachet et les budgets directement à l'Artiste ; à 15 %, il verse en plus la part de l'Agence, en totalité à la signature, sur le compte de l'Agence. L'Agence facture ensuite à l'Artiste sa commission, calculée uniquement sur le cachet que l'Artiste reçoit après la retenue à la source, sans les frais ni les suppléments (enregistrement, visa, transport, repas…).",
        "**4.2** The promoter pays the fee and budgets directly to the Artist; at 15%, the promoter also pays the Agency's share, in full on signature, into the Agency's account. The Agency then invoices the Artist for its commission, calculated only on the fee the Artist receives after withholding tax, excluding costs and supplements (recording, visa, travel, meals…)."));
      p(T("**4.3** À 15 %, l'Artiste paie sa commission dès qu'il reçoit le premier paiement du promoteur ; l'Agence la garde même si la date n'a finalement pas lieu, sauf en cas de maladie de l'Artiste (article 5.2) ou d'arrangement à l'amiable. À 10 %, il la paie après l'événement, seulement si celui-ci a eu lieu.",
        "**4.3** At 15%, the Artist pays the commission as soon as the promoter's first payment is received; the Agency keeps it even if the date does not take place, unless the Artist is ill (Article 5.2) or it is agreed otherwise amicably. At 10%, the Artist pays it after the event, only if the event took place."));
      p(T("**4.4** Si l'Artiste n'a pas payé sa commission 10 jours après l'échéance, son compte Floriqa est gelé et les négociations menées pour lui sont suspendues jusqu'au paiement.", "**4.4** If the Artist has not paid the commission 10 days after it is due, the Artist's Floriqa account is frozen and negotiations on the Artist's behalf are suspended until payment."));
    } else {
      p(T("**4.2** Le promoteur verse tout sur le compte de l'Agence (part de l'Artiste, budgets et, à 15 %, part de l'Agence). L'Agence encaisse la part de l'Artiste pour le compte de la société de l'Artiste, garde sa part et sa commission (10 % ou 15 % du cachet, calculée uniquement sur le cachet après la retenue à la source, sans les frais ni les suppléments : enregistrement, visa, transport, repas…), puis reverse le reste à cette société, contre une facture de celle-ci. Exemple à 15 % pour un cachet de 1 000 € : le promoteur verse 1 150 € à l'Agence, qui garde 300 € et reverse 850 € à la société de l'Artiste. L'Artiste n'a donc rien à payer à l'Agence.",
        "**4.2** The promoter pays everything into the Agency's account (the Artist's share, budgets and, at 15%, the Agency's share). The Agency collects the Artist's share on behalf of the Artist's company, keeps its share and its commission (10% or 15% of the fee, calculated only on the fee after withholding tax, excluding costs and supplements: recording, visa, travel, meals…), then pays the rest to that company, against an invoice from it. Example at 15% for a €1,000 fee: the promoter pays €1,150 to the Agency, which keeps €300 and pays €850 to the Artist's company. The Artist therefore has nothing to pay the Agency."));
      p(T("**4.3** À 15 %, l'Agence garde sa commission même si la date n'a finalement pas lieu, sauf en cas de maladie de l'Artiste (article 5.2) ou d'arrangement à l'amiable. À 10 %, elle ne la garde que si l'événement a eu lieu.",
        "**4.3** At 15%, the Agency keeps its commission even if the date does not take place, unless the Artist is ill (Article 5.2) or it is agreed otherwise amicably. At 10%, it keeps it only if the event took place."));
    }
    p(T(`**${co ? "4.4" : "4.5"}** La commission est dans la devise du contrat de booking : en dinars tunisiens si l'Artiste réside en Tunisie et que l'événement a lieu en Tunisie, en euros dans tous les autres cas.`,
      `**${co ? "4.4" : "4.5"}** The commission is in the currency of the booking contract: Tunisian dinars if the Artist resides in Tunisia and the event takes place in Tunisia, euros in all other cases.`));

    h(T("Article 5 — Annulation par l'Artiste", "Article 5 — Cancellation by the Artist"));
    p(T("**5.1** S'il ne peut pas jouer, l'Artiste prévient l'Agence au plus vite.", "**5.1** If the Artist cannot perform, the Artist informs the Agency as soon as possible."));
    p(T("**5.2** En cas de maladie, d'annulation sans raison valable, ou de visa manqué parce qu'il n'a pas fourni ses documents à temps, l'Artiste rembourse au promoteur ce que prévoit le contrat de booking, et rembourse à l'Agence la part qu'elle a dû rendre au promoteur. En cas de maladie, l'Agence lui rend en contrepartie la commission qu'il a déjà payée sur ce booking.",
      "**5.2** In case of illness, cancellation without valid reason, or a visa refused because the Artist did not provide the documents in time, the Artist refunds the promoter as set out in the booking contract, and reimburses the Agency for the share it had to return to the promoter. In case of illness, the Agency in turn returns to the Artist the commission already paid on that booking."));
    p(T("**5.3** Une annulation sans raison valable peut entraîner le retrait de l'Artiste du catalogue Floriqa.", "**5.3** A cancellation without valid reason may lead to the Artist's removal from the Floriqa roster."));

    h(T("Article 6 — Enregistrement, image et promotion", "Article 6 — Recording, image and promotion"));
    p(T("**6.1 LE PROMOTEUR DOIT TOUJOURS OBTENIR L'ACCORD DE L'AGENCE AVANT D'ENREGISTRER LE SET DE L'ARTISTE. SI LA DEMANDE EST FAITE DIRECTEMENT À L'ARTISTE, IL LA RENVOIE VERS L'AGENCE.**",
      "**6.1 THE PROMOTER MUST ALWAYS OBTAIN THE AGENCY'S APPROVAL BEFORE RECORDING THE ARTIST'S SET. IF THE REQUEST IS MADE DIRECTLY TO THE ARTIST, THE ARTIST REFERS IT TO THE AGENCY.**"));
    p(T("**6.2** L'Artiste autorise l'Agence à utiliser son nom, son image et ses contenus pour sa promotion et sa prospection, pendant la collaboration et uniquement dans ce cadre. Il garantit avoir les droits sur les contenus qu'il fournit.", "**6.2** The Artist authorises the Agency to use the Artist's name, image and content for promotion and prospecting, during the collaboration and only for that purpose. The Artist warrants holding the rights to the content provided."));
    p(T("**6.3** Le nom d'artiste, la page et le press kit ne sont modifiés que par l'Agence ou avec sa validation. La photo de la page « Artists » est choisie par l'Agence.", "**6.3** The artist name, page and press kit are changed only by the Agency or with its approval. The photo on the \"Artists\" page is chosen by the Agency."));
    p(T("**6.4** L'Agence décide, après avoir consulté l'Artiste, de toute association à une marque et de la façon dont il est présenté sur les affiches.", "**6.4** The Agency decides, after consulting the Artist, on any association with a brand and on how the Artist is billed on posters."));

    h(T("Article 7 — Panel, équipe et rooms", "Article 7 — Panel, team and rooms"));
    p(T("**7.1** L'Artiste accède à son panel sur floriqa.xyz. Il peut y ajouter son équipe (manager, assistant, label…), dont il est responsable ; l'équipe n'a jamais accès aux rooms.", "**7.1** The Artist has access to their panel on floriqa.xyz. The Artist may add their team (manager, assistant, label…) and is responsible for it; the team never has access to rooms."));
    p(T("**7.2** Dans les rooms, l'Artiste peut créer des espaces, y inviter d'autres artistes de l'Agence, partager de la musique et des projets, et en sortir quand il veut. Chacun reste propriétaire de ce qu'il partage, et tout reste confidentiel.", "**7.2** In rooms, the Artist may create spaces, invite other Agency artists, share music and projects, and leave whenever they wish. Everyone keeps ownership of what they share, and everything remains confidential."));
    p(T("**7.3** Les échanges officiels passent par le panel et les adresses @floriqa.xyz.", "**7.3** Official communication goes through the panel and @floriqa.xyz addresses."));

    h(T("Article 8 — Données personnelles", "Article 8 — Personal data"));
    p(T("**8.1** Les données de l'Artiste ne servent qu'au travail : contrats, factures, visas, promotion. Certaines figurent dans les contrats de booking (nom réel, pièce d'identité, n° d'inscription au Ministère, coordonnées bancaires).", "**8.1** The Artist's data is used only for work: contracts, invoices, visas, promotion. Some of it appears in booking contracts (legal name, ID document, Ministry registration number, bank details)."));
    p(T("**8.2** Dans la plateforme, seuls l'Agence et ses Floriqa Agents y ont accès. Elles sont supprimées à la sortie de l'Artiste, sauf les pièces que la loi oblige à garder. Ce traitement respecte la loi tunisienne sur les données personnelles (loi organique n° 2004-63).", "**8.2** In the platform, only the Agency and its Floriqa Agents have access to it. It is deleted when the Artist leaves, except documents the law requires to be kept. This processing complies with Tunisian personal data law (Organic Law no. 2004-63)."));

    h(T("Article 9 — Soumissions de démos", "Article 9 — Demo submissions"));
    p(T("Si l'Artiste le souhaite, l'Agence l'aide gratuitement à trouver des labels et à leur envoyer ses démos, toujours avec son accord sur le titre et le label.", "If the Artist wishes, the Agency helps them free of charge to find labels and send them demos, always with the Artist's approval of the track and the label."));

    h(T("Article 10 — Dispositions finales", "Article 10 — Final provisions"));
    p(T("**10.1** L'Artiste reste un professionnel indépendant.", "**10.1** The Artist remains an independent professional."));
    p(T("**10.2** L'Agence peut mettre à jour ce contrat à tout moment. Tant que l'Artiste n'a pas signé la mise à jour, son activité sur Floriqa est gelée ; les bookings déjà signés restent honorés. S'il refuse, il peut quitter l'Agence selon l'article 2.", "**10.2** The Agency may update this agreement at any time. Until the Artist signs the update, the Artist's activity on Floriqa is frozen; bookings already signed are honoured. If the Artist refuses, the Artist may leave the Agency under Article 2."));
    p(T("**10.3** Droit tunisien. À défaut d'accord amiable, les tribunaux de Sousse sont compétents.", "**10.3** Tunisian law applies. Failing an amicable settlement, the courts of Sousse have jurisdiction."));
    p(T("**10.4** Ce contrat est signé électroniquement sur Floriqa ; cette signature vaut signature manuscrite.", "**10.4** This agreement is signed electronically on Floriqa; this signature has the same value as a handwritten signature."));
    p(T(`Fait le **${stamp(date, L)}**.`, `Done on **${stamp(date, L)}**.`));

    B.push({ sign: [
      { title: T("Pour l'Agence (Société MineBeat)", "For the Agency (Société MineBeat)"), signed: !!o.signedBy, images: o.images || {}, lines: [T("Hamed Khalil Maaref, Gérant", "Hamed Khalil Maaref, Manager"),
        o.signedBy ? T(`Signé électroniquement par ${o.signedBy} le ${stamp(date, L)}`, `Electronically signed by ${o.signedBy} on ${stamp(date, L)}`) : T("Signature et cachet", "Signature and stamp")] },
      { title: T("Pour l'Artiste", "For the Artist"), signed: false, lines: [legal, co ? `${f.company_name || ""}` : "", T("« Lu et approuvé », date et signature", "\"Read and approved\", date and signature")] },
    ] });
    return B;
  }
  window.FloriqaArtistContract = { blocks };
})();
