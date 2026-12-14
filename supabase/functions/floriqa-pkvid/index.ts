// Floriqa — nettoyage des vidéos déjà en ligne chez OVH : la position GPS (texte « +36.8065+010.1815/ » dans l'en-tête moov)
// est remplacée par des zéros, sans retélécharger ni renvoyer la vidéo entière (copie côté OVH, seul l'en-tête est réécrit).
// Réservé à Floriqa : un admin connecté, ou un jeton à usage unique déposé dans la base.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ENDPOINT = "s3.gra.io.cloud.ovh.net", REGION = "gra", BUCKET = "floriqa-presskits";
const AK = Deno.env.get("OVH_S3_ACCESS_KEY") || "", SK = Deno.env.get("OVH_S3_SECRET_KEY") || "";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (s: string | Uint8Array) => hex(await crypto.subtle.digest("SHA-256", typeof s === "string" ? enc.encode(s) : s));
const hmac = async (key: ArrayBuffer | Uint8Array, s: string) => crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), enc.encode(s));
const uri = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
const keyPath = (k: string) => "/" + BUCKET + "/" + k.split("/").map(uri).join("/");
const stamp = () => { const d = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, ""); return { amz: d, date: d.slice(0, 8) }; };
async function s3(method: string, path: string, query: string, body: string | Uint8Array = "", headers: Record<string, string> = {}) {
  const { amz, date } = stamp(), scope = `${date}/${REGION}/s3/aws4_request`, ph = await sha(body);
  const h: Record<string, string> = { host: ENDPOINT, "x-amz-content-sha256": ph, "x-amz-date": amz, ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])) };
  const names = Object.keys(h).sort();
  const canon = [method, path, query, names.map((k) => `${k}:${h[k]}\n`).join(""), names.join(";"), ph].join("\n");
  let k = await hmac(enc.encode("AWS4" + SK), date); k = await hmac(k, REGION); k = await hmac(k, "s3"); k = await hmac(k, "aws4_request");
  const sig = hex(await hmac(k, ["AWS4-HMAC-SHA256", amz, scope, await sha(canon)].join("\n")));
  const { host, ...send } = h;
  return fetch(`https://${ENDPOINT}${path}${query ? "?" + query : ""}`, { method, body: (typeof body === "string" ? body || undefined : body) as BodyInit | undefined,
    headers: { ...send, Authorization: `AWS4-HMAC-SHA256 Credential=${AK}/${scope}, SignedHeaders=${names.join(";")}, Signature=${sig}` } });
}
const range = async (key: string, a: number, b: number) => { const r = await s3("GET", keyPath(key), "", "", { range: `bytes=${a}-${b - 1}` }); if (!r.ok) throw new Error(`read ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };
const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const GEO = /[+-]\d{2}\.\d{3,}[+-]\d{3}\.\d{3,}/g;
function geo(b: Uint8Array) { // -> positions à remettre à zéro
  let s = ""; for (let k = 0; k < b.length; k += 65536) s += String.fromCharCode(...b.subarray(k, k + 65536));
  const hits: [number, string][] = []; for (const m of s.matchAll(GEO)) hits.push([m.index!, m[0]]); return hits;
}
async function moovOf(key: string, size: number) {
  let o = 0, guard = 0;
  while (o + 8 <= size && guard++ < 200) {
    const h = await range(key, o, Math.min(size, o + 16)); let len = u32(h, 0); const type = String.fromCharCode(...h.subarray(4, 8));
    if (len === 1) len = u32(h, 8) * 4294967296 + u32(h, 12); else if (len === 0) len = size - o;
    if (len < 8) return null;
    if (type === "moov") return { o, len };
    o += len;
  }
  return null;
}
const MB5 = 5 * 1048576;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  let body: any; try { body = await req.json(); } catch { return json({ error: "bad request" }, 400); }
  const url = Deno.env.get("SUPABASE_URL")!, admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const asCaller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { authorization: req.headers.get("authorization") || "" } }, auth: { persistSession: false } });
  let ok = !!(await asCaller.rpc("floriqa_is_admin")).data;
  if (!ok && body.token) { const { data: t } = await admin.from("floriqa_pk_setup").delete().eq("token", String(body.token)).select(); ok = !!t?.length; }
  if (!ok) return json({ error: "not allowed" }, 403);

  if (body.action === "list") { // toutes les vidéos originales du conteneur
    const out: { key: string; size: number }[] = []; let tok = "";
    do {
      const q = [tok ? `continuation-token=${uri(tok)}` : "", "list-type=2", "max-keys=1000"].filter(Boolean).join("&");
      const r = await s3("GET", "/" + BUCKET, q); const x = await r.text(); if (!r.ok) return json({ error: `list ${r.status}` }, 502);
      for (const m of x.matchAll(/<Contents>[\s\S]*?<Key>([^<]*)<\/Key>[\s\S]*?<Size>(\d+)<\/Size>[\s\S]*?<\/Contents>/g)) {
        const k = m[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
        if (/\.(mp4|mov|m4v)$/i.test(k) && !["previews", "thumbs", "wm"].includes(k.split("/")[1])) out.push({ key: k, size: +m[2] });
      }
      tok = /<IsTruncated>true<\/IsTruncated>/.test(x) ? (x.match(/<NextContinuationToken>([^<]*)<\/NextContinuationToken>/)?.[1] || "") : "";
    } while (tok);
    return json({ videos: out });
  }
  if (body.action === "video") { // { key, dry }
    const key = String(body.key || ""); if (!/^[0-9a-f-]{36}\/.+\.(mp4|mov|m4v)$/i.test(key) || key.includes("..")) return json({ error: "bad key" }, 400);
    const hd = await s3("HEAD", keyPath(key), ""); if (!hd.ok) return json({ error: `head ${hd.status}` }, 404);
    const size = +(hd.headers.get("content-length") || 0), type = hd.headers.get("content-type") || "video/mp4";
    const mv = await moovOf(key, size); if (!mv) return json({ key, size, status: "no header found" });
    if (mv.len > 64 * 1048576) return json({ key, size, status: "header too big, skipped" });
    const hits = geo(await range(key, mv.o, mv.o + mv.len));
    if (!hits.length) return json({ key, size, status: "clean (no location inside)" });
    if (body.dry) return json({ key, size, status: "has location", found: hits.length, moov: mv });
    // morceau réécrit : l'en-tête, agrandi à 5 Mo si un autre morceau doit suivre (règle d'OVH) ; le reste est copié chez OVH
    const u0 = mv.o < MB5 ? 0 : mv.o; let u1 = size - (mv.o + mv.len) < MB5 ? size : mv.o + mv.len;
    if (u1 < size && u1 - u0 < MB5) u1 = Math.min(size, u0 + MB5);
    const part = await range(key, u0, u1);
    for (const [i, t] of hits) { const at = mv.o - u0 + i; for (let k = 0; k < t.length; k++) if (/\d/.test(t[k])) part[at + k] = 0x30; }
    const ini = await s3("POST", keyPath(key), "uploads=", "", { "content-type": type }); const ix = await ini.text();
    const up = ix.match(/<UploadId>([^<]+)<\/UploadId>/)?.[1]; if (!ini.ok || !up) return json({ error: `start ${ini.status}`, body: ix.slice(0, 300) }, 502);
    const parts: string[] = []; let n = 0;
    const abort = async (why: string) => { await s3("DELETE", keyPath(key), `uploadId=${uri(up)}`); return json({ error: why }, 502); };
    const copy = async (a: number, b: number) => {
      const r = await s3("PUT", keyPath(key), `partNumber=${++n}&uploadId=${uri(up)}`, "", { "x-amz-copy-source": keyPath(key), "x-amz-copy-source-range": `bytes=${a}-${b - 1}` });
      const x = await r.text(); const et = x.match(/<ETag>([^<]+)<\/ETag>/)?.[1]; if (!r.ok || !et) throw new Error(`copy ${r.status} ${x.slice(0, 200)}`); parts.push(et);
    };
    try {
      if (u0 > 0) await copy(0, u0);
      { const r = await s3("PUT", keyPath(key), `partNumber=${++n}&uploadId=${uri(up)}`, part); const et = r.headers.get("etag"); if (!r.ok || !et) throw new Error(`part ${r.status} ${(await r.text()).slice(0, 200)}`); parts.push(et); }
      if (u1 < size) await copy(u1, size);
    } catch (e) { return abort(String(e)); }
    const xml = `<CompleteMultipartUpload>${parts.map((e, i) => `<Part><PartNumber>${i + 1}</PartNumber><ETag>${e.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}</ETag></Part>`).join("")}</CompleteMultipartUpload>`;
    const done = await s3("POST", keyPath(key), `uploadId=${uri(up)}`, xml, { "content-type": "application/xml" }); const dx = await done.text();
    if (!done.ok || /<Error>/.test(dx)) return abort(`complete ${done.status} ${dx.slice(0, 200)}`);
    // vérification : même taille, plus de position dans l'en-tête
    const hd2 = await s3("HEAD", keyPath(key), ""), size2 = +(hd2.headers.get("content-length") || 0);
    const left = geo(await range(key, mv.o, mv.o + mv.len)).length;
    return json({ key, size, size2, status: size2 === size && !left ? "cleaned" : "check", left, parts: n });
  }
  if (body.action === "del") { // suppression définitive de fichiers précis (demandée par Floriqa)
    const done: string[] = [];
    for (const key of (body.keys || []).slice(0, 50)) { if (!/^[0-9a-f-]{36}\/[^/]+$/.test(key)) continue; const r = await s3("DELETE", keyPath(key), ""); if (r.ok || r.status === 404) done.push(key); }
    return json({ removed: done });
  }
  return json({ error: "unknown action" }, 400);
});
