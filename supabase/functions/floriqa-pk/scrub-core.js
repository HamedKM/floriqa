// Floriqa — nettoyage des métadonnées cachées des photos (position GPS, téléphone, date, logiciels…)
// sans recompresser l'image : seules les informations cachées sont retirées, l'orientation est gardée.
// Même code dans le navigateur (envois) et sur le serveur (fichiers déjà en ligne).
(function (root) {
  const u16 = (b, o, le) => le ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1];
  const u32 = (b, o, le) => le ? (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0 : ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
  const cat = (parts) => { let n = 0; parts.forEach((p) => (n += p.length)); const o = new Uint8Array(n); let i = 0; parts.forEach((p) => { o.set(p, i); i += p.length; }); return o; };

  // orientation lue dans le bloc EXIF (1 = normale)
  function exifOrientation(seg) { // seg = contenu après FF E1 + longueur
    try {
      if (String.fromCharCode(...seg.subarray(0, 4)) !== "Exif") return 1;
      const t = seg.subarray(6), le = t[0] === 0x49, ifd = u32(t, 4, le), n = u16(t, ifd, le);
      for (let k = 0; k < n; k++) { const e = ifd + 2 + k * 12; if (u16(t, e, le) === 0x0112) { const v = u16(t, e + 8, le); return v >= 1 && v <= 8 ? v : 1; } }
    } catch {}
    return 1;
  }
  function jpeg(b) {
    if (b[0] !== 0xff || b[1] !== 0xd8) return null;
    const keep = [b.subarray(0, 2)]; let i = 2, orient = 1, removed = 0, afterApp0 = 1;
    while (i < b.length - 3) {
      if (b[i] !== 0xff) return null;
      const m = b[i + 1];
      if (m === 0xff) { i++; continue; }
      if (m === 0xda || m === 0xd9) { keep.push(b.subarray(i)); i = b.length; break; } // début de l'image : le reste est copié tel quel
      if ((m >= 0xd0 && m <= 0xd7) || m === 0x01) { keep.push(b.subarray(i, i + 2)); i += 2; continue; }
      const len = u16(b, i + 2, false), seg = b.subarray(i, i + 2 + len);
      if (len < 2 || i + 2 + len > b.length) return null;
      // retirés : APP1 (EXIF avec GPS, XMP), APP3 à APP13 (IPTC / Photoshop, données des fabricants), APP15, commentaires
      // gardés : APP0 (JFIF), APP2 (profil de couleurs), APP14 (Adobe, nécessaire aux couleurs CMJN), tables de l'image
      const drop = m === 0xe1 || (m >= 0xe3 && m <= 0xed) || m === 0xef || m === 0xfe;
      if (drop) { if (m === 0xe1) { const o = exifOrientation(b.subarray(i + 4, i + 2 + len)); if (o !== 1) orient = o; } removed += seg.length; }
      else { keep.push(seg); if (m === 0xe0) afterApp0 = keep.length; }
      i += 2 + len;
    }
    if (!removed) return null;
    if (orient !== 1) { // seule information gardée : le sens de la photo
      const ex = new Uint8Array([0xff, 0xe1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orient, 0, 0, 0, 0, 0, 0]);
      keep.splice(afterApp0, 0, ex);
    }
    return cat(keep);
  }
  function png(b) {
    const sig = [0x89, 0x50, 0x4e, 0x47]; if (!sig.every((x, k) => b[k] === x)) return null;
    const keep = [b.subarray(0, 8)]; let i = 8, removed = 0;
    while (i + 8 <= b.length) {
      const len = u32(b, i, false), type = String.fromCharCode(...b.subarray(i + 4, i + 8)), end = i + 12 + len;
      if (end > b.length) return null;
      if (/^(eXIf|tEXt|zTXt|iTXt|tIME)$/.test(type)) removed++; else keep.push(b.subarray(i, end));
      i = end; if (type === "IEND") break;
    }
    return removed ? cat(keep) : null;
  }
  function webp(b) {
    if (String.fromCharCode(...b.subarray(0, 4)) !== "RIFF" || String.fromCharCode(...b.subarray(8, 12)) !== "WEBP") return null;
    const keep = []; let i = 12, removed = 0;
    while (i + 8 <= b.length) {
      const id = String.fromCharCode(...b.subarray(i, i + 4)), len = u32(b, i + 4, true), end = i + 8 + len + (len & 1);
      if (id === "EXIF" || id === "XMP ") removed++;
      else { const c = b.slice(i, Math.min(end, b.length)); if (id === "VP8X") c[8] &= ~0x0c; keep.push(c); }
      i = end;
    }
    if (!removed) return null;
    const body = cat(keep), head = new Uint8Array(12); head.set(b.subarray(0, 12)); const n = body.length + 4;
    head[4] = n & 255; head[5] = (n >> 8) & 255; head[6] = (n >> 16) & 255; head[7] = (n >> 24) & 255;
    return cat([head, body]);
  }
  // vidéos (iPhone, Android) : la position GPS est un texte « +36.8065+010.1815/ » dans l'en-tête -> remplacée par des zéros
  const GEO = /[+-]\d{2}\.\d{3,}[+-]\d{3}\.\d{3,}/g;
  function geoText(b) {
    let s = ""; for (let k = 0; k < b.length; k += 65536) s += String.fromCharCode(...b.subarray(k, k + 65536));
    let hit = 0; const out = b.slice();
    for (const m of s.matchAll(GEO)) { for (let k = 0; k < m[0].length; k++) if (/\d/.test(m[0][k])) out[m.index + k] = 0x30; hit++; }
    return hit ? out : null;
  }
  const kind = (name, type) => /jpe?g$/i.test(name) || /jpeg/.test(type || "") ? "jpeg" : /\.png$/i.test(name) || /png/.test(type || "") ? "png"
    : /\.webp$/i.test(name) || /webp/.test(type || "") ? "webp" : /\.(mp4|mov|m4v|3gp)$/i.test(name) || /^video\/(mp4|quicktime)/.test(type || "") ? "video" : "";
  // -> nouvelles données, ou null si rien à retirer
  function bytes(b, name, type) { const k = kind(name, type); try { return k === "jpeg" ? jpeg(b) : k === "png" ? png(b) : k === "webp" ? webp(b) : null; } catch { return null; } }
  root.FloriqaScrub = { bytes, kind, geoText, u32 };
})(typeof window !== "undefined" ? window : globalThis);
