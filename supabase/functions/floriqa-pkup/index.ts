// Floriqa — envoi des gros fichiers en morceaux vers OVH : reprend là où il s'est arrêté (page actualisée, coupure).
// Mêmes droits que l'envoi simple de floriqa-pk : l'équipe de l'artiste partout, l'artiste seulement dans requests/.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const HOST = "s3.gra.io.cloud.ovh.net", REGION = "gra", BUCKET = "floriqa-presskits";
const ID = Deno.env.get("OVH_S3_ACCESS_KEY") || "", PRIV = Deno.env.get("OVH_S3_SECRET_KEY") || "";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (s: string) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const mac = async (k: ArrayBuffer | Uint8Array, s: string) => crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", k, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), enc.encode(s));
const uri = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
const pathOf = (k: string) => "/" + BUCKET + "/" + k.split("/").map(uri).join("/");
const stamp = () => { const amz = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, ""); return { amz, day: amz.slice(0, 8) }; };
const signIt = async (day: string, text: string) => { let k = await mac(enc.encode("AWS4" + PRIV), day); for (const x of [REGION, "s3", "aws4_request"]) k = await mac(k, x); return hex(await mac(k, text)); };

// lien signé pour envoyer un morceau
async function partUrl(key: string, n: number, up: string) {
  const { amz, day } = stamp(), scope = `${day}/${REGION}/s3/aws4_request`;
  const q: Record<string, string> = { "X-Amz-Algorithm": "AWS4-HMAC-SHA256", "X-Amz-Credential": `${ID}/${scope}`, "X-Amz-Date": amz, "X-Amz-Expires": "21600", "X-Amz-SignedHeaders": "host", partNumber: String(n), uploadId: up };
  const qs = Object.keys(q).sort().map((k) => `${uri(k)}=${uri(q[k])}`).join("&");
  const canon = ["PUT", pathOf(key), qs, `host:${HOST}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  return `https://${HOST}${pathOf(key)}?${qs}&X-Amz-Signature=${await signIt(day, ["AWS4-HMAC-SHA256", amz, scope, await sha(canon)].join("\n"))}`;
}
async function s3(method: string, key: string, query: string, body = "", headers: Record<string, string> = {}) {
  const { amz, day } = stamp(), scope = `${day}/${REGION}/s3/aws4_request`, ph = await sha(body);
  const h: Record<string, string> = { host: HOST, "x-amz-content-sha256": ph, "x-amz-date": amz, ...headers }, names = Object.keys(h).sort();
  const canon = [method, pathOf(key), query, names.map((k) => `${k}:${h[k]}\n`).join(""), names.join(";"), ph].join("\n");
  const sig = await signIt(day, ["AWS4-HMAC-SHA256", amz, scope, await sha(canon)].join("\n"));
  const { host: _h, ...send } = h;
  return fetch(`https://${HOST}${pathOf(key)}${query ? "?" + query : ""}`, { method, body: body || undefined, headers: { ...send, Authorization: `AWS4-HMAC-SHA256 Credential=${ID}/${scope}, SignedHeaders=${names.join(";")}, Signature=${sig}` } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!ID || !PRIV) return json({ error: "OVH storage keys are missing" }, 500);
  let b: any; try { b = await req.json(); } catch { return json({ error: "bad request" }, 400); }
  const m = /^ovh\/([0-9a-f-]{36})\/(.+)$/.exec(String(b.path || ""));
  if (!m || m[2].includes("..")) return json({ error: "bad path" }, 400);
  const key = `${m[1]}/${m[2]}`, caller = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { authorization: req.headers.get("authorization") || "" } }, auth: { persistSession: false } });
  const { data: a } = await caller.rpc("floriqa_pk_access", { p_artist: m[1] });
  if (!(a === "manage" || (a === "contact" && m[2].startsWith("requests/")))) return json({ error: "not allowed" }, 403);
  if (b.action === "rename") { // nouveau nom : copie sur le serveur, liens mis à jour, puis ancien fichier supprimé
    if (a !== "manage") return json({ error: "not allowed" }, 403);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data: f } = await db.from("floriqa_presskit_files").select("id, name, storage_path").eq("id", String(b.id || "")).eq("artist_id", m[1]).eq("storage_path", b.path).maybeSingle();
    if (!f) return json({ error: "file not found, refresh the page" }, 404);
    const ext = (s: string) => (/\.[A-Za-z0-9]{1,5}$/.exec(s) || [""])[0], x = ext(f.name);
    const name = String(b.name || "").replace(/[\u0000-\u001f\u007f/\\:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
    const base = (x && name.toLowerCase().endsWith(x.toLowerCase()) ? name.slice(0, -x.length) : name).trim().slice(0, 120);
    if (!base || /^\.+$/.test(base)) return json({ error: "this name is not valid" }, 400);
    const full = base + x, safe = full.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_").slice(-80);
    const dir = key.slice(0, key.lastIndexOf("/") + 1), next = `${dir}${crypto.randomUUID()}-${safe}`;
    const c = await s3("PUT", next, "", "", { "x-amz-copy-source": pathOf(key) }), ct = await c.text();
    if (!c.ok || /<Error>/.test(ct)) return json({ error: `copy ${c.status}` }, 502);
    const [h1, h2] = [await s3("HEAD", key, ""), await s3("HEAD", next, "")], size = (h: Response) => h.headers.get("content-length");
    if (!h1.ok || !h2.ok || size(h1) !== size(h2)) { await s3("DELETE", next, ""); return json({ error: "the copy is not complete" }, 502); }
    const { error: e } = await db.rpc("floriqa_pk_rename", { p_id: f.id, p_old: b.path, p_new: "ovh/" + next, p_name: full });
    if (e) { await s3("DELETE", next, ""); return json({ error: e.message }, 500); }
    await s3("DELETE", key, "");
    return json({ ok: true, name: full, path: "ovh/" + next });
  }
  const act = b.action, up = String(b.upload || ""), q = `uploadId=${uri(up)}`;
  if (act === "mp_start") {
    const r = await s3("POST", key, "uploads=", "", { "content-type": String(b.type || "application/octet-stream").slice(0, 100) }), id = (await r.text()).match(/<UploadId>([^<]+)<\/UploadId>/)?.[1];
    return r.ok && id ? json({ upload: id }) : json({ error: `could not start (${r.status})` }, 502);
  }
  if (!up || up.length > 500) return json({ error: "bad request" }, 400);
  if (act === "mp_urls") {
    const urls: Record<string, string> = {};
    for (const n of (b.parts || []).slice(0, 50)) if (Number.isInteger(n) && n > 0 && n <= 1000) urls[n] = await partUrl(key, n, up);
    return json({ urls });
  }
  if (act === "mp_abort") { const r = await s3("DELETE", key, q); return json({ ok: r.ok || r.status === 404 }); }
  if (act === "mp_list" || act === "mp_done") {
    const r = await s3("GET", key, `max-parts=1000&${q}`), x = await r.text();
    if (!r.ok) { // envoi déjà terminé (réponse perdue) ou expiré : le fichier est-il là, en entier ?
      if (r.status !== 404) return json({ error: `list ${r.status}` }, 502);
      const h = await s3("HEAD", key, "");
      return h.ok && +(h.headers.get("content-length") || -1) === +b.size ? json({ ok: true, complete: true }) : json({ gone: true });
    }
    const pick = (t: string, k: string) => t.match(new RegExp(`<${k}>([^<]+)<`))?.[1] || "";
    const parts = [...x.matchAll(/<Part>([\s\S]*?)<\/Part>/g)].map((y) => ({ n: +pick(y[1], "PartNumber"), size: +pick(y[1], "Size"), tag: pick(y[1], "ETag") })).sort((u, v) => u.n - v.n);
    if (act === "mp_list") return json({ parts: parts.map(({ n, size }) => ({ n, size })) });
    if (parts.reduce((t, y) => t + y.size, 0) !== +b.size || parts.some((y, i) => y.n !== i + 1)) return json({ missing: true });
    const xml = `<CompleteMultipartUpload>${parts.map((y) => `<Part><PartNumber>${y.n}</PartNumber><ETag>${y.tag}</ETag></Part>`).join("")}</CompleteMultipartUpload>`;
    const d = await s3("POST", key, q, xml, { "content-type": "application/xml" }), dx = await d.text();
    return d.ok && !/<Error>/.test(dx) ? json({ ok: true }) : json({ error: `complete ${d.status}` }, 502);
  }
  return json({ error: "unknown action" }, 400);
});

