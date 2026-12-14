// Floriqa — fichiers des press kits stockés chez OVH Object Storage (S3, Gravelines)
// Liens signés pour envoyer / ouvrir / télécharger, suppression ; droits vérifiés pour chaque artiste.
// Documents juridiques : le promoteur n'obtient que ses copies filigranées, téléchargements limités et enregistrés.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import "./scrub-core.js";
import { unzipSync } from "https://esm.sh/fflate@0.8.2";
const SCRUB = (globalThis as any).FloriqaScrub;

const ENDPOINT = "s3.gra.io.cloud.ovh.net", REGION = "gra", BUCKET = "floriqa-presskits";
const AK = Deno.env.get("OVH_S3_ACCESS_KEY") || "", SK = Deno.env.get("OVH_S3_SECRET_KEY") || "";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-floriqa-key", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (s: string | Uint8Array) => hex(await crypto.subtle.digest("SHA-256", typeof s === "string" ? enc.encode(s) : s));
const hmac = async (key: ArrayBuffer | Uint8Array, s: string) => crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), enc.encode(s));
const uri = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
const keyPath = (k: string) => "/" + BUCKET + "/" + k.split("/").map(uri).join("/");
async function signingKey(date: string) {
  let k = await hmac(enc.encode("AWS4" + SK), date); k = await hmac(k, REGION); k = await hmac(k, "s3"); return hmac(k, "aws4_request");
}
const stamp = () => { const d = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, ""); return { amz: d, date: d.slice(0, 8) }; };

// lien pré-signé (GET ou PUT), valable `exp` secondes
async function presign(method: string, key: string, exp: number, extra: Record<string, string> = {}) {
  const { amz, date } = stamp(), scope = `${date}/${REGION}/s3/aws4_request`;
  const q: Record<string, string> = { "X-Amz-Algorithm": "AWS4-HMAC-SHA256", "X-Amz-Credential": `${AK}/${scope}`, "X-Amz-Date": amz, "X-Amz-Expires": String(exp), "X-Amz-SignedHeaders": "host", ...extra };
  const qs = Object.keys(q).sort().map((k) => `${uri(k)}=${uri(q[k])}`).join("&");
  const canon = [method, keyPath(key), qs, `host:${ENDPOINT}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const sts = ["AWS4-HMAC-SHA256", amz, scope, await sha(canon)].join("\n");
  const sig = hex(await hmac(await signingKey(date), sts));
  return `https://${ENDPOINT}${keyPath(key)}?${qs}&X-Amz-Signature=${sig}`;
}
// requête signée côté serveur (suppression, réglage CORS du conteneur)
async function s3(method: string, path: string, query: string, body = "", headers: Record<string, string> = {}) {
  const { amz, date } = stamp(), scope = `${date}/${REGION}/s3/aws4_request`, ph = await sha(body);
  const h: Record<string, string> = { host: ENDPOINT, "x-amz-content-sha256": ph, "x-amz-date": amz, ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])) };
  const names = Object.keys(h).sort();
  const canon = [method, path, query, names.map((k) => `${k}:${h[k]}\n`).join(""), names.join(";"), ph].join("\n");
  const sts = ["AWS4-HMAC-SHA256", amz, scope, await sha(canon)].join("\n");
  const sig = hex(await hmac(await signingKey(date), sts));
  const { host, ...send } = h;
  return fetch(`https://${ENDPOINT}${path}${query ? "?" + query : ""}`, { method, body: body || undefined,
    headers: { ...send, Authorization: `AWS4-HMAC-SHA256 Credential=${AK}/${scope}, SignedHeaders=${names.join(";")}, Signature=${sig}` } });
}

// « ovh/<artiste>/… » -> clé dans le conteneur + artiste
const parse = (p: string) => { const m = /^ovh\/([0-9a-f-]{36})\/(.+)$/.exec(String(p || "")); return m && !p.includes("..") ? { key: `${m[1]}/${m[2]}`, artist: m[1], req: m[2].startsWith("requests/"), dir: m[2].split("/")[0] } : null; };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!AK || !SK) return json({ error: "OVH storage keys are missing" }, 500);
  let body: any; try { body = await req.json(); } catch { return json({ error: "bad request" }, 400); }
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const fwd: Record<string, string> = {}; ["authorization", "x-floriqa-key"].forEach((k) => { const v = req.headers.get(k); if (v) fwd[k] = v; });
  const asCaller = createClient(url, anon, { global: { headers: fwd }, auth: { persistSession: false } });
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const access: Record<string, string | null> = {};
  const can = async (artist: string) => { if (!(artist in access)) { const { data } = await asCaller.rpc("floriqa_pk_access", { p_artist: artist }); access[artist] = data || null; } return access[artist]; };
  const act = body.action;
  // lien promoteur utilisé (clé secrète) + qui (adresse IP, appareil) : pour le journal des accès
  const token = req.headers.get("x-floriqa-key") || "";
  let link: any = undefined;
  const getLink = async () => { if (link === undefined) { const { data } = token ? await admin.from("floriqa_presskit_links").select("id, kind, artist_id, max_downloads").eq("token", token).maybeSingle() : { data: null }; link = data || null; } return link; };
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("cf-connecting-ip") || "", ua = (req.headers.get("user-agent") || "").slice(0, 300);
  const log = (L: any, row: Record<string, unknown>) => admin.from("floriqa_pk_log").insert({ link_id: L.id, artist_id: L.artist_id, ip: ip.slice(0, 60), ua, ...row });

  if (act === "sign") {
    const out: (string | null)[] = [], reasons: (string | null)[] = [];
    for (const it of (body.items || []).slice(0, 300)) {
      const p = parse(it.path); const a = p && await can(p.artist);
      const no = (why: string | null = null) => { out.push(null); reasons.push(why); };
      // promoteur (lien actif) : seulement les fichiers validés ; artiste et équipe : tout son press kit ; Floriqa : tout
      if (!p || !a || (a === "key" && p.req)) { no(); continue; }
      const extra: Record<string, string> = {};
      if (it.download) extra["response-content-disposition"] = `attachment; filename*=UTF-8''${uri(String(it.download))}`;
      if (a === "key") {
        const L = await getLink(); if (!L || L.artist_id !== p.artist) { no(); continue; }
        if (p.dir === "wm") { // documents juridiques : seulement les copies faites pour ce lien
          if (L.kind !== "legal") { no(); continue; }
          const { data: c } = await admin.from("floriqa_pk_copies").select("file_id, name, floriqa_presskit_files(view_only)").eq("link_id", L.id).eq("path", it.path).maybeSingle();
          if (!c) { no(); continue; }
          if (it.download) {
            if ((c as any).floriqa_presskit_files?.view_only) { await log(L, { file_id: c.file_id, name: c.name, action: "denied", note: "view only" }); no("view_only"); continue; }
            const { count } = await admin.from("floriqa_pk_log").select("id", { count: "exact", head: true }).eq("link_id", L.id).eq("file_id", c.file_id).eq("action", "download");
            if ((count || 0) >= (L.max_downloads ?? 3)) { await log(L, { file_id: c.file_id, name: c.name, action: "denied", note: "download limit reached" }); no("limit"); continue; }
            await log(L, { file_id: c.file_id, name: c.name, action: "download" });
          } else await log(L, { file_id: c.file_id, name: c.name, action: "view" });
          out.push(await presign("GET", p.key, 900, extra)); reasons.push(null); continue;
        }
        // press kit : le fichier lui-même, sa vignette ou sa version légère pour l'aperçu (jamais un document juridique)
        const col = p.dir === "previews" ? "preview_path" : p.dir === "thumbs" ? "thumb_path" : "storage_path";
        const { data: f } = await asCaller.from("floriqa_presskit_files").select("id, name").eq(col, it.path).maybeSingle();
        if (!f) { no(); continue; }
        if (it.download) await log(L, { file_id: f.id, name: f.name, action: "download" });
      }
      out.push(await presign("GET", p.key, Math.min(+it.expires || 3600, 7 * 86400), extra)); reasons.push(null);
    }
    return json({ urls: out, reasons });
  }
  if (act === "put") {
    const p = parse(body.path), a = p && await can(p.artist);
    if (!p || !(a === "manage" || (a === "contact" && p.req))) return json({ error: "not allowed" }, 403);
    return json({ url: await presign("PUT", p.key, 6 * 3600) });
  }
  if (act === "del") {
    const done = [];
    for (const path of (body.paths || []).slice(0, 500)) {
      const p = parse(path), a = p && await can(p.artist);
      if (!p || !a || a === "key") continue;
      if (a === "contact") { // l'artiste ne retire que ses envois pas encore validés
        if (!p.req) continue;
        const { count } = await admin.from("floriqa_presskit_files").select("id", { count: "exact", head: true }).eq("storage_path", path);
        if (count) continue;
      }
      const r = await s3("DELETE", keyPath(p.key), ""); if (r.ok || r.status === 404) done.push(path);
    }
    return json({ removed: done });
  }
  // un admin connecté, ou un jeton à usage unique déposé dans la base par Floriqa
  const staffOk = async () => {
    const { data: isAdmin } = await asCaller.rpc("floriqa_is_admin"); if (isAdmin) return true;
    if (!body.token) return false;
    const { data: t } = await admin.from("floriqa_pk_setup").delete().eq("token", String(body.token)).select(); return !!t?.length;
  };
  if (act === "scrub") { // photos déjà en ligne : retirer GPS, téléphone… (sans toucher à l'image)
    if (!(await staffOk())) return json({ error: "not allowed" }, 403);
    const t0 = Date.now(), res: any = { scanned: 0, cleaned: 0, videos: 0, errors: [] as string[], next: null as string | null };
    const one = async (name: string, get: () => Promise<Response>, put: (b: Uint8Array, type: string) => Promise<boolean>) => {
      res.scanned++;
      const r = await get(); if (!r.ok) { res.errors.push(`${name}: ${r.status}`); return; }
      const type = r.headers.get("content-type") || "", b = new Uint8Array(await r.arrayBuffer()), o = SCRUB.bytes(b, name, type);
      if (o) { if (await put(o, type || "image/jpeg")) res.cleaned++; else res.errors.push(`${name}: upload`); }
    };
    if (body.where === "supabase") { // petits stockages Supabase (photos publiques des artistes, anciens fichiers)
      for (const bucket of ["floriqa-public", "floriqa-presskit"]) {
        const objs: { name: string }[] = [], walk = async (pre: string, depth: number) => {
          const { data } = await admin.storage.from(bucket).list(pre, { limit: 1000 });
          for (const x of data || []) { const n = pre ? `${pre}/${x.name}` : x.name; if (x.id) objs.push({ name: n }); else if (depth < 4) await walk(n, depth + 1); }
        };
        await walk("", 0);
        for (const o of objs) {
          if (!/\.(jpe?g|png|webp)$/i.test(o.name)) continue;
          await one(`${bucket}/${o.name}`, async () => { const { data, error } = await admin.storage.from(bucket).download(o.name); return error || !data ? new Response(null, { status: 404 }) : new Response(data, { headers: { "content-type": data.type } }); },
            async (b, type) => !(await admin.storage.from(bucket).upload(o.name, new Blob([b], { type }), { upsert: true, contentType: type })).error);
        }
      }
      return json(res);
    }
    let tok = body.cursor || "";
    do {
      const q = [tok ? `continuation-token=${uri(tok)}` : "", "list-type=2", "max-keys=200"].filter(Boolean).join("&");
      const r = await s3("GET", "/" + BUCKET, q); const x = await r.text(); if (!r.ok) return json({ error: `list failed (${r.status})` }, 502);
      for (const m of x.matchAll(/<Key>([^<]*)<\/Key>/g)) {
        const k = m[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'"), dir = k.split("/")[1];
        if (["thumbs", "previews", "wm", "selftest"].includes(dir)) continue; // faites par le site : déjà sans informations cachées
        if (/\.(mp4|mov|m4v)$/i.test(k)) { res.videos++; continue; }
        if (!/\.(jpe?g|png|webp)$/i.test(k)) continue;
        await one(k, async () => fetch(await presign("GET", k, 600)), async (b, type) => (await fetch(await presign("PUT", k, 600), { method: "PUT", body: b, headers: { "Content-Type": type } })).ok);
      }
      tok = /<IsTruncated>true<\/IsTruncated>/.test(x) ? (x.match(/<NextContinuationToken>([^<]*)<\/NextContinuationToken>/)?.[1] || "") : "";
      if (tok && Date.now() - t0 > 60000) { res.next = tok; break; }
    } while (tok);
    return json(res);
  }
  if (act === "unzip") { // un .zip du press kit -> ses fichiers, rangés dans le même dossier (le .zip est gardé)
    const { data: z } = await admin.from("floriqa_presskit_files").select("*").eq("id", String(body.file_id || "")).maybeSingle();
    if (!z || !/\.zip$/i.test(z.name)) return json({ error: "not a zip file" }, 400);
    const p = parse(z.storage_path); if (!p) return json({ error: "bad path" }, 400);
    if (!((await can(p.artist)) === "manage" || (await staffOk()))) return json({ error: "not allowed" }, 403);
    const r = await fetch(await presign("GET", p.key, 600)); if (!r.ok) return json({ error: `download failed (${r.status})` }, 502);
    let files: Record<string, Uint8Array>;
    try { files = unzipSync(new Uint8Array(await r.arrayBuffer()), { filter: (f) => !/(^|\/)(__MACOSX|\.)/.test(f.name) && !f.name.endsWith("/") && f.originalSize > 0 }); }
    catch (e) { return json({ error: "this zip could not be opened: " + String(e) }, 400); }
    const { data: mx } = await admin.from("floriqa_presskit_files").select("sort").eq("artist_id", z.artist_id).order("sort", { ascending: false }).limit(1);
    let sort = mx?.[0]?.sort || 0; const added: string[] = [], skipped: string[] = [];
    const cat = (n: string) => /\.(jpe?g|png|webp|heic|gif)$/i.test(n) ? "photo" : /\.(mp4|mov|m4v|webm)$/i.test(n) ? "video" : /\.(mp3|wav|aiff?|flac|m4a)$/i.test(n) ? "audio" : /\.(pdf|docx?|pptx?|key|pages)$/i.test(n) ? "presentation" : "other";
    const mime = (n: string) => ({ jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", heic: "image/heic", pdf: "application/pdf", mp4: "video/mp4", mov: "video/quicktime", mp3: "audio/mpeg", wav: "audio/wav" } as Record<string, string>)[(n.split(".").pop() || "").toLowerCase()] || "application/octet-stream";
    for (const [full, raw] of Object.entries(files).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))) {
      const name = full.split("/").pop()!.normalize("NFC");
      if (/\.zip$/i.test(name)) { skipped.push(name); continue; }
      const data = SCRUB.bytes(raw, name, mime(name)) || raw;
      const safe = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_").slice(-120);
      const path = `ovh/${p.artist}/${crypto.randomUUID()}-${safe}`;
      const put = await fetch(await presign("PUT", path.slice(4), 600), { method: "PUT", body: data, headers: { "Content-Type": mime(name) } });
      if (!put.ok) { skipped.push(name); continue; }
      const { error } = await admin.from("floriqa_presskit_files").insert({ artist_id: z.artist_id, folder_id: z.folder_id, category: cat(name), name: name.slice(0, 200), storage_path: path, size_bytes: data.length, sort: ++sort });
      if (error) skipped.push(name); else added.push(name);
    }
    return json({ added, skipped });
  }
  if (act === "usage") { // admin : espace utilisé dans le conteneur OVH
    const { data: isAdmin } = await asCaller.rpc("floriqa_is_admin"); if (!isAdmin) return json({ error: "not allowed" }, 403);
    let bytes = 0, files = 0, token = "", guard = 0; const byArtist: Record<string, number> = {};
    do {
      const q = [token ? `continuation-token=${uri(token)}` : "", "list-type=2", "max-keys=1000"].filter(Boolean).join("&");
      const r = await s3("GET", "/" + BUCKET, q); const x = await r.text();
      if (!r.ok) return json({ error: `list failed (${r.status})` }, 502);
      for (const m of x.matchAll(/<Contents>[\s\S]*?<Key>([^<]*)<\/Key>[\s\S]*?<Size>(\d+)<\/Size>[\s\S]*?<\/Contents>/g)) {
        const n = +m[2]; bytes += n; files++; const a = m[1].split("/")[0]; byArtist[a] = (byArtist[a] || 0) + n;
      }
      token = /<IsTruncated>true<\/IsTruncated>/.test(x) ? (x.match(/<NextContinuationToken>([^<]*)<\/NextContinuationToken>/)?.[1] || "") : "";
    } while (token && ++guard < 100);
    return json({ bytes, files, byArtist });
  }
  if (act === "setup") { // une fois : autoriser le site à envoyer / lire les fichiers depuis le navigateur
    if (!(await staffOk())) return json({ error: "not allowed" }, 403);
    const head = await s3("GET", "/" + BUCKET, "location=");
    const xml = `<CORSConfiguration><CORSRule><AllowedOrigin>https://floriqa.xyz</AllowedOrigin><AllowedOrigin>https://www.floriqa.xyz</AllowedOrigin><AllowedOrigin>https://hamedkm.github.io</AllowedOrigin><AllowedMethod>GET</AllowedMethod><AllowedMethod>PUT</AllowedMethod><AllowedMethod>HEAD</AllowedMethod><AllowedHeader>*</AllowedHeader><ExposeHeader>ETag</ExposeHeader><MaxAgeSeconds>3600</MaxAgeSeconds></CORSRule></CORSConfiguration>`;
    const md5 = await crypto.subtle.digest("MD5", enc.encode(xml)).then((b) => btoa(String.fromCharCode(...new Uint8Array(b)))).catch(() => "");
    const r = await s3("PUT", "/" + BUCKET, "cors=", xml, { "content-type": "application/xml", ...(md5 ? { "content-md5": md5 } : {}) });
    // essai complet : envoi, lecture (nom accentué), suppression
    const k = `selftest/${Date.now()}.txt`, pu = await presign("PUT", k, 300);
    const p1 = await fetch(pu, { method: "PUT", body: "ok", headers: { "Content-Type": "text/plain" } });
    const g = await fetch(await presign("GET", k, 300, { "response-content-disposition": `attachment; filename*=UTF-8''${uri("tést vidéo.txt")}` }));
    const gt = await g.text(), d = await s3("DELETE", keyPath(k), "");
    const res = { bucket: head.status, ok: r.ok, status: r.status, body: r.ok ? "" : (await r.text()).slice(0, 400), test: { put: p1.status, get: g.status, got: gt.slice(0, 20), cd: g.headers.get("content-disposition"), del: d.status } };
    await admin.from("floriqa_pk_setup_log").insert({ result: res });
    return json(res);
  }
  return json({ error: "unknown action" }, 400);
});
