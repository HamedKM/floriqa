// Listes de prospects du projet Claude « Floriqa » → lignes pour la base.
// Documents : prospects-import.md (lieux et promoteurs), prospects-demo.md (labels Demo), prospects-podcasts.md (Podcast).
// Colonnes : Name | Type | City | Country | Contact | Email | Phone | Instagram | Website | RA | Capacity | Artists booked | Notes
// Clé d'une ligne : Name + City (minuscules, espaces simplifiés).
(() => {
  const KINDS = ["club", "bar", "festival", "promoter", "event", "label", "podcast", "other"];
  const norm = (s) => String(s || "").normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
  const key = (name, city) => `${norm(name)}|${norm(city)}`;
  // découpe une ligne de tableau markdown (les « \| » restent dans la cellule)
  const cells = (line) => {
    const out = []; let cur = "";
    const s = line.trim().replace(/^\|/, "").replace(/\|$/, "");
    for (let i = 0; i < s.length; i++) {
      if (s[i] === "\\" && s[i + 1] === "|") { cur += "|"; i++; continue; }
      if (s[i] === "|") { out.push(cur.trim()); cur = ""; continue; }
      cur += s[i];
    }
    out.push(cur.trim());
    return out;
  };
  const DEMO = { ouvert: "open", fermé: "closed", ferme: "closed", inconnu: "unknown" };
  function parse(md, category) {
    const rows = [], dups = [];
    const seen = new Set();
    let head = null;
    for (const line of String(md).split(/\r?\n/)) {
      if (!line.trim().startsWith("|")) continue;
      const c = cells(line);
      if (!head) { if (c[0].toLowerCase() === "name") head = c; continue; }
      if (/^:?-{2,}/.test(c[0])) continue;
      const v = (n) => (c[head.findIndex((h) => h.toLowerCase() === n)] || "").trim();
      const name = v("name"); if (!name) continue;
      const city = v("city"), notes = v("notes"), type = v("type").toLowerCase();
      const k = key(name, city);
      if (seen.has(k)) { dups.push(`${name}${city ? ` (${city})` : ""}`); continue; }
      seen.add(k);
      const tags = [];
      const pr = notes.match(/priorit[ée]\s*([ABC])\b/i); if (pr) tags.push(`priorité ${pr[1].toUpperCase()}`);
      if (/liste d'origine/i.test(notes)) tags.push("liste d'origine");
      const dm = notes.match(/démos\s*:\s*([A-Za-zéÉ]+)/i);
      const cap = v("capacity").replace(/[^\d]/g, "");
      rows.push({
        key: k, category, rank: rows.length + 1,
        name, kind: KINDS.includes(type) ? type : "other", city: city || null, country: v("country") || null,
        contact_method: v("contact") || null, email: v("email") || null, phone: v("phone") || null,
        instagram: v("instagram") || null, website: v("website") || null, resident_advisor: v("ra") || null,
        capacity: cap ? Math.min(+cap, 2000000000) : null,
        booked_refs: v("artists booked").split(/\s*[,;]\s*/).map((x) => x.trim()).filter(Boolean),
        tags, notes: notes || null,
        demo_status: category === "demo" ? (DEMO[norm(dm?.[1])] || "unknown") : null,
      });
    }
    return { rows, dups };
  }
  const DOCS = [
    { file: "prospects-import.md", category: "venues", label: "venues & promoters" },
    { file: "prospects-demo.md", category: "demo", label: "Demo labels" },
    { file: "prospects-podcasts.md", category: "podcasts", label: "podcasts" },
  ];
  const api = { parse, key, norm, DOCS };
  if (typeof module !== "undefined") module.exports = api; else window.FloriqaLists = api;
})();
