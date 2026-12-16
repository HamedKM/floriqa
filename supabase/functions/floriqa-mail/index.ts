// Floriqa — e-mails des conversations de booking
//  - type "booking" : nouvelle demande -> confirmation au promoteur + alerte au manager
//  - type "message" : réponse du manager -> e-mail au promoteur ; note interne (artiste/management) -> e-mail aux managers
//  - type "contract" : contrat complété par le promoteur -> e-mail avec le lien + alerte aux managers
//  - types "contract_signed" / "contract_proof" : alertes ; "deposit_reminder" (admin) / "reminders" (tâche planifiée) : relances d'avance
//  - type "join" : un artiste prospecté se dit intéressé (page privée welcome) -> alerte à la direction
//  - type "invite" : e-mail d'invitation à un artiste (lien de la page welcome), envoyé par la plateforme
//  - type "join_message" : message de l'agence à un nouvel artiste (onglet New Artists) ; ses réponses arrivent sur join+<jeton>
//  - type "prospect" : e-mail de prospection envoyé depuis l'onglet Database (suivi d'ouverture + réponses prospect+…)
//  - GET ?o=<jeton> : pixel d'ouverture des e-mails de prospection
//  - type "artist_message" : message de l'agence à un artiste signé (bouton « Contact the artist ») ; ses réponses arrivent sur artist+<jeton>
//  - type "email.received" : réponse du promoteur (fil booking+…), d'un nouvel artiste (join+…) ou e-mail reçu sur une adresse manager (renvoyé)
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const RESEND = Deno.env.get("RESEND_API_KEY") || "";
const INBOUND_SECRET = Deno.env.get("FLORIQA_INBOUND_SECRET") || "";
const FALLBACK_MANAGER = Deno.env.get("FLORIQA_FALLBACK_MANAGER") || "";
const DOMAIN = Deno.env.get("FLORIQA_MAIL_DOMAIN") || "floriqa.xyz";
const SITE = Deno.env.get("FLORIQA_SITE") || "https://floriqa.xyz";
const AGENCY = "Floriqa Agency";

const db = createClient(URL_, SERVICE, { auth: { persistSession: false } });
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

async function send(to: string, subject: string, text: string, replyTo: string, fromName: string, extra: Record<string, unknown> = {}) {
  if (!RESEND) return { ok: false, error: "no_key" };
  const html = `<div style="font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1a1f29;white-space:pre-wrap">${esc(text).replace(/(https:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')}</div>`;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: `${fromName} <booking@${DOMAIN}>`, to: [to], reply_to: replyTo, subject, text, html, ...extra }),
  });
  if (!r.ok) return { ok: false, error: (await r.text()).slice(0, 300) };
  return { ok: true };
}

// signature des messages au promoteur (ajoutée ici : impossible à retirer) :
//  - l'agence (adresse management / admin) : « Floriqa Agency »
//  - un agent : « Leeno » puis « Floriqa Agency »
async function signOf(userId: string) {
  const { data: mg } = await db.from("floriqa_managers").select("email, display_name, is_super").eq("user_id", userId).maybeSingle();
  if (mg && !mg.is_super) {
    const name = String(mg.display_name || mg.email.split("@")[0]).trim();
    return { text: `${name}\n${AGENCY}`, from: `${name} · ${AGENCY}` };
  }
  return { text: AGENCY, from: AGENCY };
}

async function loadBooking(id: string) {
  const { data: b } = await db.from("floriqa_bookings").select("*").eq("id", id).maybeSingle();
  if (!b) return null;
  let artist = null, managers: string[] = [];
  if (b.artist_id) {
    artist = (await db.from("floriqa_artists").select("id,name").eq("id", b.artist_id).maybeSingle()).data;
    const { data: am } = await db.from("floriqa_artist_managers").select("manager_email, floriqa_managers(forward_email)").eq("artist_id", b.artist_id);
    managers = (am || []).map((x: any) => x.floriqa_managers?.forward_email).filter(Boolean);
  }
  if (!managers.length) {
    // aucun manager assigné (ou sans e-mail de renvoi) : alerte au compte management
    const { data: sup } = await db.from("floriqa_managers").select("forward_email").eq("is_super", true).not("forward_email", "is", null);
    managers = (sup || []).map((x: any) => x.forward_email);
  }
  if (!managers.length && FALLBACK_MANAGER) managers = [FALLBACK_MANAGER];
  // les négociateurs de tous les artistes (réglage negotiators_all) reçoivent aussi les alertes des bookings
  const all = (await db.from("floriqa_settings").select("value").eq("key", "negotiators_all").maybeSingle()).data?.value;
  if (all) managers = managers.concat(String(all).split(",").map((x) => x.trim()).filter(Boolean));
  managers = [...new Set(managers.map((x) => x.toLowerCase()))];
  const subject = `Booking ${b.artist_name} — ${b.event} (${b.dates})`;
  const replyTo = `booking+${b.reply_token}@${DOMAIN}`;
  return { b, artist, managers, subject, replyTo };
}

function summary(b: any) {
  const yn = (v: boolean, d: string) => (v ? `Yes${d ? " — " + d : ""}` : "No");
  return [
    `Artist: ${b.artist_name}`, `Organisation: ${b.organization}`, `Promoter: ${b.promoter}`, `Phone: ${b.phone}`, `E-mail: ${b.email}`,
    `Event: ${b.event}`, `Capacity: ${b.capacity || "—"}`, `Venue: ${b.venue}`, `Date(s): ${b.dates}`, `Line-up: ${b.lineup || "—"}`, `City: ${b.city}, ${b.country}`,
    `Social: ${b.social_link || "—"}`, `B2B: ${b.b2b || "No"}`, `Duration: ${b.duration}`, `Time: ${b.perf_time}`, `Net fee: ${b.fee}${/^[0-9.,\s]+$/.test(b.fee || "") ? " €" : ""}`,
    `Transport: ${yn(b.transport, b.transport_details)}`, `Accommodation: ${yn(b.accommodation, b.accommodation_details)}`,
    `Hospitality: ${yn(b.hospitality, b.hospitality_details)}`,
  ].join("\n");
}

async function alertAll(list: string[], subject: string, text: string) {
  if (!list.length) return { ok: false, error: "no_manager" };
  const rs = await Promise.all(list.map((to) => send(to, subject, text, `no-reply@${DOMAIN}`, "Floriqa")));
  const bad = rs.find((r) => !r.ok);
  return bad && rs.every((r) => !r.ok) ? bad : { ok: true };
}

async function setStatus(id: string, r: { ok: boolean; error?: string }) {
  await db.from("floriqa_messages").update({ email_status: r.ok ? "sent" : r.error === "no_key" ? "pending" : "failed", email_error: r.ok ? null : r.error }).eq("id", id);
}

// e-mail reçu sur une adresse manager (ex. management@floriqa.xyz) : renvoyé, pièces jointes comprises, vers son e-mail de renvoi
async function forwardToManager(d: any, toList: string) {
  const addrs = (toList.toLowerCase().match(/[a-z0-9._+-]+@floriqa\.xyz/g) || []);
  if (!addrs.length) return json({ ok: true, ignored: "no floriqa address" });
  const { data: ms } = await db.from("floriqa_managers").select("email, forward_email").in("email", addrs).not("forward_email", "is", null);
  if (!ms?.length) return json({ ok: true, ignored: "no forwarding" });
  let full: any = {};
  if (RESEND && d.email_id) {
    const r = await fetch(`https://api.resend.com/emails/receiving/${d.email_id}`, { headers: { Authorization: `Bearer ${RESEND}` } });
    if (r.ok) full = await r.json();
  }
  const attachments: any[] = [];
  for (const a of (full.attachments || d.attachments || []).slice(0, 10)) {
    if (!a?.id) continue;
    const r = await fetch(`https://api.resend.com/emails/receiving/${d.email_id}/attachments/${a.id}`, { headers: { Authorization: `Bearer ${RESEND}` } });
    if (!r.ok) continue;
    const meta = await r.json();
    if (meta.download_url) attachments.push({ filename: meta.filename || a.filename || "attachment", path: meta.download_url });
  }
  const from = String(d.from || full.from || "");
  const sender = from.match(/<([^>]+)>/)?.[1] || from;
  const text = String(full.text || "").trim() || String(full.html || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").trim();
  const subject = String(d.subject || full.subject || "(no subject)");
  const results = [];
  for (const m of ms) {
    results.push(await send(m.forward_email, `[${m.email}] ${subject}`,
      `Received on ${m.email} from ${from}\nReply to this e-mail to answer the sender directly.\n\n${text || "(no text)"}${attachments.length ? `\n\n${attachments.length} attachment(s) included.` : ""}`,
      sender || `no-reply@${DOMAIN}`, "Floriqa mail", attachments.length ? { attachments } : {}));
  }
  return json({ ok: true, forwarded: results.filter((r) => r.ok).length });
}

// e-mail reçu (Resend) : texte sans la citation de l'ancien message + pièces jointes copiées dans le stockage
async function readInbound(d: any, folder: string) {
  let raw = "", fetchErr: string | null = null, full: any = {};
  if (RESEND && d.email_id) {
    const r = await fetch(`https://api.resend.com/emails/receiving/${d.email_id}`, { headers: { Authorization: `Bearer ${RESEND}` } });
    if (r.ok) { full = await r.json(); raw = full.text || String(full.html || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""); }
    else fetchErr = `${r.status} ${(await r.text()).slice(0, 250)}`;
  }
  const files: any[] = [];
  for (const a of (full.attachments || d.attachments || []).slice(0, 15)) {
    if (!a?.id || !RESEND) continue;
    try {
      const r = await fetch(`https://api.resend.com/emails/receiving/${d.email_id}/attachments/${a.id}`, { headers: { Authorization: `Bearer ${RESEND}` } });
      if (!r.ok) continue;
      const meta = await r.json();
      if (!meta.download_url) continue;
      const f = await fetch(meta.download_url);
      if (!f.ok) continue;
      const buf = new Uint8Array(await f.arrayBuffer());
      if (buf.length > 20 * 1024 * 1024) continue;
      const name = String(meta.filename || a.filename || "attachment").replace(/[\/\\]/g, "_").slice(0, 150);
      const path = `${folder}/${Date.now()}-${files.length}-${name.replace(/[^A-Za-z0-9._-]+/g, "_")}`;
      const type = meta.content_type || a.content_type || "application/octet-stream";
      const { error } = await db.storage.from("floriqa-contracts").upload(path, buf, { contentType: type, upsert: true });
      if (!error) files.push({ name, path, size: buf.length, type });
    } catch (_) { /* pièce jointe ignorée */ }
  }
  const lines = String(raw).split(/\r?\n/);
  const cut = lines.findIndex((l) => /^\s*>/.test(l) || /^(On|Le) .+(wrote|écrit)\s*:?\s*$/i.test(l.trim()) || /^-{2,}\s*Original Message/i.test(l));
  const text = (cut > 0 ? lines.slice(0, cut) : lines).join("\n").slice(0, 20000).trim() || "(empty message)";
  return { text, files, fetchErr };
}

const fmtMoney = (n: number, cur: string) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: cur === "TND" ? 3 : 2 }).replace(/[  ]/g, " ")} ${cur === "EUR" ? "€" : cur}`;
// relance de l'avance : "soon" (2 jours avant), "late" (échéance passée), "overdue" (3 jours après : alerte aux managers), "manual"
async function remind(c: any, step: string) {
  const ctx = await loadBooking(c.booking_id);
  if (!ctx) return { ok: false, error: "not found" };
  const { b, managers } = ctx;
  const amount = Number(c.data?.fee_amount) || 0, pct = Number(c.data?.deposit_pct ?? 50), cur = c.data?.fee_currency || "TND";
  const dep = fmtMoney(Math.round(amount * pct) / 100, cur);
  const link = `${SITE}/contract.html?k=${c.token}`, mgmt = `management@${DOMAIN}`;
  const fr = c.lang !== "en";
  const due = c.deposit_due ? new Date(c.deposit_due + "T12:00:00").toLocaleDateString(fr ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";
  let r: any = { ok: true };
  if (step !== "overdue") {
    const late = step === "late" || (step === "manual" && c.deposit_due && new Date(c.deposit_due) < new Date());
    const text = fr
      ? `Bonjour ${b.promoter},\n\n${late ? `Sauf erreur de notre part, nous n'avons pas encore reçu l'avance de ${dep} pour ${b.artist_name}, attendue le ${due}.` : `Petit rappel : l'avance de ${dep} pour ${b.artist_name} est à régler${due ? ` avant le ${due}` : ""}.`}\nLe booking n'est confirmé qu'à réception de l'avance${late ? " ; sans elle, la date pourra être libérée" : ""}.\n\nVous trouverez le contrat, les coordonnées bancaires et l'espace pour déposer la preuve de paiement ici :\n${link}\n\nSi c'est déjà fait, merci d'ignorer ce message ou de déposer la preuve sur la page.\n\n${AGENCY}`
      : `Hello ${b.promoter},\n\n${late ? `Unless we missed it, we haven't received the deposit of ${dep} for ${b.artist_name}, due on ${due}.` : `Friendly reminder: the deposit of ${dep} for ${b.artist_name} is due${due ? ` by ${due}` : ""}.`}\nThe booking is confirmed only once the deposit is received${late ? "; without it, the date may be released" : ""}.\n\nThe contract, the bank details and the place to upload the proof of payment are here:\n${link}\n\nIf you already paid, please ignore this message or upload the proof on the page.\n\n${AGENCY}`;
    r = await send(b.email, fr ? `Avance — ${b.artist_name} (contrat n° ${c.number})` : `Deposit — ${b.artist_name} (contract n° ${c.number})`, text, mgmt, AGENCY);
  } else {
    r = await alertAll(managers, `[Deposit overdue] ${b.artist_name} — n° ${c.number}`,
      `The deposit of ${dep} (due ${c.deposit_due}) has still not been received for ${b.event} — ${b.promoter} (${b.email}), after 2 reminders.\nYou may call the promoter or release the date.\n\nBooking: ${SITE}/admin/?b=${b.id}`);
  }
  if (r.ok) {
    await db.from("floriqa_contracts").update({ reminders: (c.reminders || 0) + (step === "manual" ? 0 : 1) }).eq("id", c.id);
    await db.from("floriqa_bookings").update({ deposit_reminded_at: new Date().toISOString() }).eq("id", b.id);
  }
  return r;
}

// ---------- prospection ----------
const PIXEL = Uint8Array.from(atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"), (c) => c.charCodeAt(0));
async function staffOf(userId: string) {
  const { data: mg } = await db.from("floriqa_managers").select("email, display_name, is_super").eq("user_id", userId).maybeSingle();
  if (mg) return { name: mg.display_name || mg.email.split("@")[0], email: mg.email };
  const { data: mb } = await db.from("floriqa_members").select("display_name, email").eq("user_id", userId).eq("role", "admin").maybeSingle();
  return mb ? { name: mb.display_name || "Floriqa", email: mb.email } : null;
}
async function superInboxes() {
  const { data: sup } = await db.from("floriqa_managers").select("forward_email").eq("is_super", true).not("forward_email", "is", null);
  let list = (sup || []).map((x: any) => String(x.forward_email).toLowerCase());
  if (!list.length && FALLBACK_MANAGER) list = [FALLBACK_MANAGER];
  return [...new Set(list)];
}
const DAILY_LIMIT = 40; // au-delà, risque de passer en spam

// réponse d'un prospect (adresse prospect+<jeton>) : enregistrée dans l'historique + renvoyée à la direction
async function prospectReply(d: any, token: string) {
  const { data: em } = await db.from("floriqa_prospect_emails").select("id, outreach_id, subject").eq("token", token).maybeSingle();
  if (!em) return json({ ok: true, ignored: "unknown prospect thread" });
  let full: any = {};
  if (RESEND && d.email_id) {
    const r = await fetch(`https://api.resend.com/emails/receiving/${d.email_id}`, { headers: { Authorization: `Bearer ${RESEND}` } });
    if (r.ok) full = await r.json();
  }
  const raw = String(full.text || "") || String(full.html || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "");
  const lines = raw.split(/\r?\n/);
  const cut = lines.findIndex((l) => /^\s*>/.test(l) || /^(On|Le) .+(wrote|écrit)\s*:?\s*$/i.test(l.trim()) || /^-{2,}\s*Original Message/i.test(l));
  const text = (cut > 0 ? lines.slice(0, cut) : lines).join("\n").slice(0, 20000).trim() || "(empty message)";
  const from = String(d.from || full.from || "");
  const now = new Date().toISOString();
  const { data: o } = await db.from("floriqa_outreach").select("id, status, prospect_id, floriqa_prospects(name), floriqa_artists(name)").eq("id", em.outreach_id).maybeSingle();
  await db.from("floriqa_outreach_events").insert({ outreach_id: em.outreach_id, kind: "reply", detail: text.slice(0, 4000), by_name: from.slice(0, 200) });
  if (o) {
    const patch: Record<string, unknown> = { replied_at: now, updated_at: now };
    if (!["positive", "negative", "booked"].includes(o.status)) patch.status = "replied";
    await db.from("floriqa_outreach").update(patch).eq("id", o.id);
  }
  const sender = from.match(/<([^>]+)>/)?.[1] || from;
  const who = `${(o as any)?.floriqa_prospects?.name || "A prospect"}${(o as any)?.floriqa_artists?.name ? ` (about ${(o as any).floriqa_artists.name})` : ""}`;
  const list = await superInboxes();
  await Promise.all(list.map((to) => send(to, `[Prospect reply] ${who} — ${em.subject}`,
    `${who} replied (${from}).\nMark it positive or negative in the admin: ${SITE}/admin/?p=${o?.prospect_id || ""}\nReply to this e-mail to answer them directly.\n\n${text}`,
    sender || `no-reply@${DOMAIN}`, "Floriqa prospects")));
  return json({ ok: true });
}

// ---------- nouveaux artistes (onglet New Artists) ----------
// formulaire artiste : lien secret vers artist-form.html, réponses sur join+<jeton>
async function sendJoinForm(j: any, sig = { text: AGENCY, from: AGENCY }) {
  if (!j.email) return { ok: false, error: "no e-mail address" };
  const link = `${SITE}/artist-form.html?k=${j.reply_token}`, fr = j.lang === "fr";
  const subject = fr ? `Floriqa — ton formulaire artiste` : `Floriqa — your artist form`;
  const text = fr
    ? `Bonjour ${j.name},\n\nMerci pour ton intérêt pour Floriqa !\nPour préparer notre collaboration et tes futurs contrats, merci de remplir ce court formulaire (environ 5 minutes) :\n${link}\n\nTes informations restent privées : seule l'équipe Floriqa les voit.\nTu peux répondre directement à cet e-mail pour toute question.\n\nÀ très vite,\n\n${sig.text}`
    : `Hello ${j.name},\n\nThank you for your interest in Floriqa!\nTo prepare our collaboration and your future contracts, please fill in this short form (about 5 minutes):\n${link}\n\nYour information stays private: only the Floriqa team sees it.\nYou can reply directly to this e-mail with any question.\n\nTalk soon,\n\n${sig.text}`;
  const r = await send(j.email, subject, text, `join+${j.reply_token}@${DOMAIN}`, sig.from);
  if (r.ok) await db.from("floriqa_join_requests").update({ form_sent_at: new Date().toISOString() }).eq("id", j.id);
  return r;
}
const joinSubject = (j: any) => (j.lang === "en" ? `Floriqa — welcome, ${j.name}` : `Floriqa — bienvenue, ${j.name}`);
async function joinReply(d: any, token: string) {
  const { data: j } = await db.from("floriqa_join_requests").select("*").eq("reply_token", token).maybeSingle();
  if (!j) return json({ ok: true, ignored: "unknown join thread" });
  const { text, files, fetchErr } = await readInbound(d, `join/${j.id}`);
  const { data: m } = await db.from("floriqa_join_messages").insert({ join_id: j.id, author_kind: "artist", author_name: String(d.from || j.name).slice(0, 200), body: text, email_status: "none", email_error: fetchErr, attachments: files }).select().single();
  await db.from("floriqa_join_requests").update({ updated_at: new Date().toISOString(), status: j.status === "new" ? "talking" : j.status }).eq("id", j.id);
  const list = await superInboxes();
  const back = j.contract?.sent_at && files.length;
  await alertAll(list, `[${back ? "Signed contract?" : "New artist reply"}] ${j.name}`, `${back ? "The artist sent file(s) after receiving the contract: it may be the signed contract. Check it in New Artists.\n\n" : ""}${j.name} replied (${d.from}):\n\n${text}${files.length ? `\n\n📎 ${files.length} attachment(s): ${files.map((x) => x.name).join(", ")}` : ""}\n\nAnswer from the admin (not from this e-mail): ${SITE}/admin/?n=${j.id}`);
  return json({ ok: true, id: m?.id });
}

// discussion avec un artiste signé : réponse sur artist+<jeton>
async function artistInboxes(artistId: string) {
  const { data: am } = await db.from("floriqa_artist_managers").select("manager_email, floriqa_managers(forward_email)").eq("artist_id", artistId);
  const list = (am || []).map((x: any) => String(x.floriqa_managers?.forward_email || "").toLowerCase()).filter(Boolean);
  return [...new Set(list.concat(await superInboxes()))];
}
async function artistReply(d: any, token: string) {
  const { data: t } = await db.from("floriqa_artist_threads").select("*, floriqa_artists(name)").eq("reply_token", token).maybeSingle();
  if (!t) return json({ ok: true, ignored: "unknown artist thread" });
  const { text, files, fetchErr } = await readInbound(d, `artist-msg/${t.artist_id}/${t.id}`);
  const name = t.floriqa_artists?.name || "Artist";
  const { data: m } = await db.from("floriqa_artist_messages").insert({ thread_id: t.id, author_kind: "artist", author_name: String(d.from || name).slice(0, 200), body: text, email_status: "none", email_error: fetchErr, attachments: files }).select().single();
  // une réponse rouvre une discussion archivée
  await db.from("floriqa_artist_threads").update({ updated_at: new Date().toISOString(), archived_at: null }).eq("id", t.id);
  await alertAll(await artistInboxes(t.artist_id), `[Artist reply] ${name} — ${t.subject}`, `${name} replied (${d.from}):\n\n${text}${files.length ? `\n\n📎 ${files.length} attachment(s): ${files.map((x) => x.name).join(", ")}` : ""}\n\nAnswer from the admin (not from this e-mail): ${SITE}/admin/?c=${t.id}`);
  return json({ ok: true, id: m?.id });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  // ---------- pixel d'ouverture ----------
  if (req.method === "GET") {
    const o = new URL(req.url).searchParams.get("o") || "";
    if (/^[a-f0-9]{32}$/.test(o)) {
      const { data: e } = await db.from("floriqa_prospect_emails").select("id, outreach_id, sent_at, opened_at, open_count").eq("token", o).maybeSingle();
      // on ignore les ouvertures dans la minute qui suit l'envoi (antivirus et filtres qui pré-chargent les images)
      if (e && e.sent_at && Date.now() - new Date(e.sent_at).getTime() > 60 * 1000) {
        const now = new Date().toISOString();
        await db.from("floriqa_prospect_emails").update({ opened_at: e.opened_at || now, open_count: (e.open_count || 0) + 1, last_open_at: now }).eq("id", e.id);
        if (!e.opened_at) {
          await db.from("floriqa_outreach_events").insert({ outreach_id: e.outreach_id, kind: "opened" });
          await db.from("floriqa_outreach").update({ opened_at: now }).eq("id", e.outreach_id).is("opened_at", null);
        }
      }
    }
    return new Response(PIXEL, { headers: { "Content-Type": "image/gif", "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" } });
  }

  let body: any = {};
  try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }

  // ---------- nouvelle demande de booking ----------
  if (body.type === "booking") {
    const ctx = await loadBooking(body.id);
    if (!ctx) return json({ error: "not found" }, 404);
    const { b, managers, subject, replyTo } = ctx;
    if (b.notified_at || Date.now() - new Date(b.created_at).getTime() > 15 * 60 * 1000) return json({ ok: true, skipped: true });
    await db.from("floriqa_bookings").update({ notified_at: new Date().toISOString() }).eq("id", b.id);
    const toPromoter = await send(b.email, subject,
      `Hello ${b.promoter},\n\nThank you for your booking request for ${b.artist_name}. Our team will get back to you shortly.\nYou can reply directly to this e-mail to continue the conversation.\n\n${AGENCY}\n\n----------\n${summary(b)}`,
      replyTo, AGENCY);
    const toManager = await alertAll(managers, `[New] ${subject}`,
      `New booking request for ${b.artist_name}.\nReply from the admin (not from this e-mail): ${SITE}/admin/?b=${b.id}\n\n${summary(b)}`);
    return json({ ok: true, promoter: toPromoter, manager: toManager });
  }

  // ---------- message écrit dans l'admin (manager) ou la Room (artiste) ----------
  if (body.type === "message") {
    const jwt = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ error: "auth" }, 401);
    const { data: m } = await db.from("floriqa_messages").select("*").eq("id", body.id).maybeSingle();
    if (!m || m.author !== u.user.id) return json({ error: "not allowed" }, 403);
    if (m.email_status === "sent") return json({ ok: true, skipped: true });
    const ctx = await loadBooking(m.booking_id);
    if (!ctx) return json({ error: "not found" }, 404);
    const { b, managers, subject, replyTo } = ctx;
    let r;
    if (m.author_kind === "manager") {
      // le promoteur ne reçoit QUE les messages du manager ; signature ajoutée ici (non supprimable)
      const atts: any[] = [];
      for (const a of (m.attachments || []).slice(0, 10)) {
        const { data: su } = await db.storage.from("floriqa-contracts").createSignedUrl(a.path, 3600);
        if (su?.signedUrl) atts.push({ filename: a.name || "attachment", path: su.signedUrl });
      }
      const sig = await signOf(u.user.id);
      r = await send(b.email, `Re: ${subject}`, `${String(m.body || "").trim()}\n\n${sig.text}`, replyTo, sig.from, atts.length ? { attachments: atts } : {});
    } else if (m.author_kind === "artist" || m.author_kind === "note") {
      // note interne : uniquement aux managers (jamais au promoteur)
      const mine = (await db.from("floriqa_managers").select("forward_email").eq("user_id", u.user.id).maybeSingle()).data?.forward_email;
      const list = managers.filter((x) => x !== String(mine || "").toLowerCase());
      r = list.length ? await alertAll(list, `[Internal note from ${m.author_name || b.artist_name}] ${subject}`,
            `${m.body}\n\n(Internal note: the promoter never sees it. Do not reply to this e-mail.)\nFull thread: ${SITE}/admin/?b=${b.id}`)
        : { ok: true };
    } else return json({ error: "kind" }, 400);
    await setStatus(m.id, r);
    return json({ ok: r.ok, error: r.error });
  }

  // ---------- message de l'agence à un artiste signé ----------
  if (body.type === "artist_message") {
    const jwt = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ error: "auth" }, 401);
    const { data: m } = await db.from("floriqa_artist_messages").select("*").eq("id", body.id).maybeSingle();
    if (!m || m.author !== u.user.id || m.author_kind !== "agency") return json({ error: "not allowed" }, 403);
    if (m.email_status === "sent") return json({ ok: true, skipped: true });
    const { data: t } = await db.from("floriqa_artist_threads").select("*").eq("id", m.thread_id).maybeSingle();
    // seulement des adresses enregistrées comme contacts de cet artiste
    const { data: cs } = await db.from("floriqa_contacts").select("email").eq("artist_id", t?.artist_id);
    const ok = new Set((cs || []).map((c: any) => String(c.email).toLowerCase()));
    const to = (m.recipients || []).map((x: string) => x.toLowerCase()).filter((x: string) => ok.has(x));
    if (!t || !to.length) { await db.from("floriqa_artist_messages").update({ email_status: "failed", email_error: "no recipient" }).eq("id", m.id); return json({ ok: false, error: "no recipient" }); }
    const atts: any[] = [];
    for (const a of (m.attachments || []).slice(0, 10)) {
      const { data: su } = await db.storage.from("floriqa-contracts").createSignedUrl(a.path, 3600);
      if (su?.signedUrl) atts.push({ filename: a.name || "attachment", path: su.signedUrl });
    }
    const sig = await signOf(u.user.id);
    const rs = [];
    for (const x of to) rs.push(await send(x, `Floriqa — ${t.subject}`, `${String(m.body || "").trim()}\n\n${sig.text}`, `artist+${t.reply_token}@${DOMAIN}`, sig.from, atts.length ? { attachments: atts } : {}));
    const bad = rs.find((r) => !r.ok), allOk = !bad;
    await db.from("floriqa_artist_messages").update({ email_status: allOk ? "sent" : bad!.error === "no_key" ? "pending" : "failed", email_error: allOk ? null : bad!.error }).eq("id", m.id);
    await db.from("floriqa_artist_threads").update({ updated_at: new Date().toISOString() }).eq("id", t.id);
    return json({ ok: allOk, error: bad?.error });
  }

  // ---------- message de l'agence à un nouvel artiste ----------
  if (body.type === "join_message") {
    const jwt = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ error: "auth" }, 401);
    const { data: m } = await db.from("floriqa_join_messages").select("*").eq("id", body.id).maybeSingle();
    if (!m || m.author !== u.user.id || m.author_kind !== "agency") return json({ error: "not allowed" }, 403);
    if (m.email_status === "sent") return json({ ok: true, skipped: true });
    const { data: j } = await db.from("floriqa_join_requests").select("*").eq("id", m.join_id).maybeSingle();
    if (!j?.email) { await db.from("floriqa_join_messages").update({ email_status: "failed", email_error: "no e-mail address" }).eq("id", m.id); return json({ ok: false, error: "no e-mail address" }); }
    const atts: any[] = [];
    for (const a of (m.attachments || []).slice(0, 10)) {
      const { data: su } = await db.storage.from("floriqa-contracts").createSignedUrl(a.path, 3600);
      if (su?.signedUrl) atts.push({ filename: a.name || "attachment", path: su.signedUrl });
    }
    const sig = await signOf(u.user.id);
    const r = await send(j.email, joinSubject(j), `${String(m.body || "").trim()}\n\n${sig.text}`, `join+${j.reply_token}@${DOMAIN}`, sig.from, atts.length ? { attachments: atts } : {});
    await db.from("floriqa_join_messages").update({ email_status: r.ok ? "sent" : r.error === "no_key" ? "pending" : "failed", email_error: r.ok ? null : r.error }).eq("id", m.id);
    if (r.ok && j.status === "new") await db.from("floriqa_join_requests").update({ status: "talking", updated_at: new Date().toISOString() }).eq("id", j.id);
    return json({ ok: r.ok, error: r.error });
  }

  // ---------- invitation d'un artiste (Settings → Artist invitation page), envoyée par la plateforme ----------
  // l'artiste a envoyé son formulaire : alerte à la direction
  if (body.type === "join_form") {
    const token = String(body.token || "");
    if (!/^[a-f0-9]{32}$/.test(token)) return json({ error: "bad token" }, 400);
    const { data: j } = await db.from("floriqa_join_requests").select("*").eq("reply_token", token).maybeSingle();
    if (!j?.form_submitted_at || Date.now() - new Date(j.form_submitted_at).getTime() > 10 * 60 * 1000) return json({ ok: true, skipped: true });
    if (j.form_notified_at && new Date(j.form_notified_at) >= new Date(j.form_submitted_at)) return json({ ok: true, skipped: true });
    await db.from("floriqa_join_requests").update({ form_notified_at: new Date().toISOString() }).eq("id", j.id);
    const r = await alertAll(await superInboxes(), `[Artist form] ${j.name} filled in the form`, `${j.name} sent their artist form: you can now preview and send their contract.\nNew Artists: ${SITE}/admin/?n=${j.id}`);
    return json({ ok: r.ok });
  }
  // envoyer (ou renvoyer) le formulaire depuis New Artists
  if (body.type === "join_form_send") {
    const jwt = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ error: "auth" }, 401);
    if (!(await staffOf(u.user.id))) return json({ error: "not allowed" }, 403);
    const { data: j } = await db.from("floriqa_join_requests").select("*").eq("id", String(body.id || "")).maybeSingle();
    if (!j) return json({ error: "not found" }, 404);
    return json(await sendJoinForm(j, await signOf(u.user.id)));
  }

  if (body.type === "invite") {
    const jwt = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ error: "auth" }, 401);
    if (!(await staffOf(u.user.id))) return json({ error: "not allowed" }, 403);
    const { data: r } = await db.from("floriqa_invite_links").select("*").eq("id", String(body.id || "")).maybeSingle();
    if (!r?.email) return json({ error: "no e-mail address" }, 400);
    const fr = r.lang !== "en", link = `${SITE}/welcome-y1ipazi2m3de.html?i=${r.id}`, sig = await signOf(u.user.id);
    const subject = fr ? `${r.name}, Floriqa aimerait travailler avec toi` : `${r.name}, Floriqa would love to work with you`;
    const text = fr ? `Bonjour ${r.name},\n\nOn aime ce que tu fais. On a préparé une petite page pour te présenter Floriqa :\n${link}\n\nÀ très vite,\n\n${sig.text}`
      : `Hello ${r.name},\n\nWe love what you do. We made a short page to introduce Floriqa to you:\n${link}\n\nTalk soon,\n\n${sig.text}`;
    // texte préparé dans l'admin (signature toujours ajoutée ici, impossible à retirer)
    const subj = String(body.subject || "").trim().slice(0, 200) || subject;
    const txt = body.text ? `${String(body.text).trim().slice(0, 8000)}\n\n${sig.text}` : text;
    const res = await send(r.email, subj, txt, `management@${DOMAIN}`, sig.from);
    if (res.ok) await db.from("floriqa_invite_links").update({ sent_at: new Date().toISOString(), sent_count: (r.sent_count || 0) + 1 }).eq("id", r.id);
    return json(res);
  }

  // ---------- contrat complété par le promoteur : e-mail avec le lien + alerte aux managers ----------
  if (body.type === "contract") {
    const token = String(body.token || "");
    if (!/^[a-f0-9]{64}$/.test(token)) return json({ error: "bad token" }, 400);
    const { data: c } = await db.from("floriqa_contracts").select("*").eq("token", token).maybeSingle();
    if (!c || c.status !== "completed" || c.emailed_at) return json({ ok: true, skipped: true });
    await db.from("floriqa_contracts").update({ emailed_at: new Date().toISOString() }).eq("id", c.id);
    const ctx = await loadBooking(c.booking_id);
    if (!ctx) return json({ error: "not found" }, 404);
    const { b, managers } = ctx;
    const link = `${SITE}/contract.html?k=${token}`;
    const amount = Number(c.data?.fee_amount) || 0, pct = Number(c.data?.deposit_pct ?? 50), cur = c.data?.fee_currency || "TND";
    const dep = Math.round(amount * pct) / 100;
    const ag = Number(c.data?.commission_pct ?? c.commission_pct) === 15 ? Math.round(amount * 15) / 100 : 0;
    const co = c.billing?.payee_kind === "company" && c.billing?.company_name;
    const mgmt = `management@${DOMAIN}`;
    const toPromoter = await send(b.email, `Your contract — ${b.artist_name} (n° ${c.number})`,
      `Hello ${b.promoter},\n\nThank you for completing the contract for ${b.artist_name}.\n\nYour contract page (keep this link):\n${link}\n\nTo confirm the booking:\n1. Pay what is due at signature: ${pct >= 100 ? "100% of the fee" : `the deposit (${pct}%)`} = ${fmtMoney(dep, cur)}${co ? " to the agency" : " to the artist"}${ag ? `, plus the agency share (15%) = ${fmtMoney(ag, cur)}${co ? " — all in one transfer to the agency" : " to Société MineBeat"}` : ""} (plus any visa fees or budgets listed in the contract).\n2. Download the contract on that page, print it, initial every page, sign the last page, and upload the complete scanned copy with the proof(s) of payment — both together.\n\nThe contract enters into force only when we receive it signed with the proof of payment attached. Until then, the date is not reserved.\n\n${AGENCY}`,
      mgmt, AGENCY);
    await alertAll(managers, `[Contract completed] ${b.artist_name} — n° ${c.number}`,
      `The promoter (${b.promoter}, ${b.email}) completed the contract n° ${c.number}.\nWaiting for the signed contract with the proof of payment (${fmtMoney(dep, cur)}${co ? " to the agency" : " to the artist"}${ag ? ` + ${fmtMoney(ag, cur)} agency share` : ""}).\n\nBooking: ${SITE}/admin/?b=${b.id}\nContract: ${link}`);
    return json({ ok: toPromoter.ok });
  }

  // ---------- contrat signé / preuve d'avance déposée : alerte aux managers ----------
  if (body.type === "contract_signed" || body.type === "contract_proof") {
    const token = String(body.token || "");
    if (!/^[a-f0-9]{64}$/.test(token)) return json({ error: "bad token" }, 400);
    const { data: c } = await db.from("floriqa_contracts").select("*").eq("token", token).maybeSingle();
    if (!c) return json({ ok: true, skipped: true });
    const ctx = await loadBooking(c.booking_id);
    if (!ctx) return json({ error: "not found" }, 404);
    const { b, managers } = ctx;
    const link = `${SITE}/admin/?b=${b.id}`;
    if (body.type === "contract_signed") {
      const ps = c.promoter_sign;
      if (!ps || ps.notified || Date.now() - new Date(ps.at).getTime() > 15 * 60 * 1000) return json({ ok: true, skipped: true });
      await db.from("floriqa_contracts").update({ promoter_sign: { ...ps, notified: true } }).eq("id", c.id);
      const r = await alertAll(managers, `[Contract signed] ${b.artist_name} — n° ${c.number}`,
        `${ps.paper ? `${b.promoter} uploaded the signed contract n° ${c.number} (scan)` : `${ps.name} signed the contract n° ${c.number} online`} (${b.promoter}, ${b.email}).\nFiles: ${(c.proof || []).map((x: any) => x.name).join(", ") || "none"}. Check the scan and the payment, then activate the contract.\n\nBooking: ${link}`);
      return json({ ok: r.ok });
    }
    const proofs = c.proof || [], last = proofs[proofs.length - 1];
    if (!last || last.notified) return json({ ok: true, skipped: true });
    proofs[proofs.length - 1] = { ...last, notified: true };
    await db.from("floriqa_contracts").update({ proof: proofs }).eq("id", c.id);
    const r = await alertAll(managers, `[Deposit proof] ${b.artist_name} — n° ${c.number}`,
      `${b.promoter} uploaded a proof of the deposit payment: ${last.name}.\nCheck that the money arrived, then activate the contract.\n\nBooking: ${link}`);
    return json({ ok: r.ok });
  }

  // ---------- relance de l'avance (bouton dans l'admin) ----------
  if (body.type === "deposit_reminder") {
    const jwt = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ error: "auth" }, 401);
    const { data: c } = await db.from("floriqa_contracts").select("*").eq("id", body.id).maybeSingle();
    if (!c) return json({ error: "not found" }, 404);
    const { data: mg } = await db.from("floriqa_managers").select("email, is_super").eq("user_id", u.user.id).maybeSingle();
    const assigned = mg && (await db.from("floriqa_artist_managers").select("artist_id").eq("artist_id", c.artist_id).eq("manager_email", mg.email).maybeSingle()).data;
    // full-access admins (floriqa_members) and the "negotiators for all artists" list can also send it
    const negoAll = String((await db.from("floriqa_settings").select("value").eq("key", "negotiators_all").maybeSingle()).data?.value || "")
      .toLowerCase().split(",").map((x) => x.trim()).includes(String(u.user.email || "").toLowerCase());
    const isAdmin = (await db.from("floriqa_members").select("user_id").eq("user_id", u.user.id).eq("role", "admin").maybeSingle()).data;
    if (!(negoAll || isAdmin || (mg && (mg.is_super || assigned)))) return json({ error: "not allowed" }, 403);
    const r = await remind(c, "manual");
    return json(r);
  }

  // ---------- relances automatiques (tâche planifiée) ----------
  if (body.type === "reminders") {
    const secret = (await db.from("floriqa_settings").select("value").eq("key", "cron_secret").maybeSingle()).data?.value;
    if (!secret || body.secret !== secret) return json({ error: "forbidden" }, 403);
    const today = new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Tunis" }));
    const day = (d: string) => Math.round((new Date(d + "T12:00:00").getTime() - today.getTime()) / 86400000);
    const { data: list } = await db.from("floriqa_contracts").select("*").eq("status", "completed").not("deposit_due", "is", null);
    const done: string[] = [];
    for (const c of list || []) {
      if ((c.proof || []).length) continue;
      const left = day(c.deposit_due), n = c.reminders || 0;
      const step = n === 0 && left <= 2 ? "soon" : n === 1 && left < 0 ? "late" : n === 2 && left <= -3 ? "overdue" : null;
      if (!step) continue;
      await remind(c, step); done.push(`${c.number}:${step}`);
    }
    return json({ ok: true, done });
  }

  // ---------- e-mail de prospection (onglet Database) ----------
  if (body.type === "prospect") {
    const jwt = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ error: "auth" }, 401);
    const me = await staffOf(u.user.id);
    if (!me) return json({ error: "not allowed" }, 403);
    const to = String(body.to || "").trim().toLowerCase();
    const subject = String(body.subject || "").trim().slice(0, 200);
    const text = String(body.body || "").trim().slice(0, 8000);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to) || !subject || !text) return json({ error: "Missing e-mail, subject or message." }, 400);
    const { data: o } = await db.from("floriqa_outreach").select("*, floriqa_prospects(do_not_contact, name)").eq("id", body.outreach_id).maybeSingle();
    if (!o) return json({ error: "not found" }, 404);
    if (o.floriqa_prospects?.do_not_contact) return json({ error: "This prospect asked not to be contacted." }, 400);
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { count } = await db.from("floriqa_prospect_emails").select("id", { count: "exact", head: true }).gte("sent_at", since);
    if ((count || 0) >= DAILY_LIMIT) return json({ error: `Daily limit reached (${DAILY_LIMIT} prospecting e-mails in 24 h) to protect the domain from spam filters. Try again tomorrow.` }, 429);
    const { data: em, error: e1 } = await db.from("floriqa_prospect_emails").insert({ outreach_id: o.id, to_email: to, subject, body: text, sent_by: u.user.id }).select().single();
    if (e1 || !em) return json({ error: "could not save" }, 500);
    const pixel = `${URL_}/functions/v1/floriqa-mail?o=${em.token}`;
    const html = `<div style="font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#1a1f29;white-space:pre-wrap">${esc(text).replace(/(https:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')}</div><img src="${pixel}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0">`;
    if (!RESEND) return json({ error: "no_key" }, 500);
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: `${me.name} · Floriqa <booking@${DOMAIN}>`, to: [to], reply_to: `prospect+${em.token}@${DOMAIN}`, subject, text, html }),
    });
    if (!r.ok) {
      const err = (await r.text()).slice(0, 300);
      await db.from("floriqa_prospect_emails").update({ status: "failed", error: err }).eq("id", em.id);
      return json({ error: err }, 502);
    }
    const now = new Date().toISOString();
    await db.from("floriqa_prospect_emails").update({ status: "sent", sent_at: now }).eq("id", em.id);
    const keep = ["replied", "positive", "negative", "booked"].includes(o.status);
    await db.from("floriqa_outreach").update({
      status: keep ? o.status : "contacted", channel: "email", attempts: (o.attempts || 0) + 1,
      first_contact_at: o.first_contact_at || now, last_contact_at: now, next_at: null, updated_at: now,
    }).eq("id", o.id);
    await db.from("floriqa_outreach_events").insert({ outreach_id: o.id, kind: "sent", detail: subject, by_name: me.name });
    return json({ ok: true });
  }

  // ---------- artiste prospecté intéressé (page privée welcome) : alerte à la direction ----------
  if (body.type === "join") {
    const { data: j } = await db.from("floriqa_join_requests").select("*").eq("id", body.id).maybeSingle();
    if (!j || j.notified_at || Date.now() - new Date(j.created_at).getTime() > 15 * 60 * 1000) return json({ ok: true, skipped: true });
    await db.from("floriqa_join_requests").update({ notified_at: new Date().toISOString() }).eq("id", j.id);
    const list = await superInboxes();
    // le formulaire s'ouvre directement après le clic (plus d'e-mail séparé)
    const r = await alertAll(list, `[Join Floriqa] ${j.name} is interested`,
      `${j.name} wants to join Floriqa.\n\nContact: ${j.contact}\nLinks: ${j.links || "—"}\nLanguage: ${j.lang || "—"}\nThe artist form opened for them right away; you'll get another e-mail when it is filled in.\n\nOpen in New Artists: ${SITE}/admin/?n=${j.id}`);
    return json({ ok: r.ok });
  }

  // ---------- e-mail reçu (webhook Resend "email.received") ----------
  if (body.type === "email.received") {
    const s = new URL(req.url).searchParams.get("s");
    const secret = INBOUND_SECRET || (await db.from("floriqa_settings").select("value").eq("key", "inbound_secret").maybeSingle()).data?.value;
    if (!secret || s !== secret) return json({ error: "auth" }, 401);
    const d = body.data || {};
    const toList = [].concat(d.to || []).join(" ");
    const pTok = toList.match(/prospect\+([a-f0-9]{32})@/i)?.[1];
    if (pTok) return await prospectReply(d, pTok.toLowerCase());
    const jTok = toList.match(/join\+([a-f0-9]{32})@/i)?.[1];
    if (jTok) return await joinReply(d, jTok.toLowerCase());
    const aTok = toList.match(/artist\+([a-f0-9]{32})@/i)?.[1];
    if (aTok) return await artistReply(d, aTok.toLowerCase());
    const token = toList.match(/booking\+([a-f0-9]{32})@/i)?.[1];
    if (!token) return await forwardToManager(d, toList);
    const { data: b } = await db.from("floriqa_bookings").select("id,email").eq("reply_token", token.toLowerCase()).maybeSingle();
    if (!b) return json({ ok: true, ignored: "unknown thread" });
    // contenu du message + pièces jointes (contrat signé, preuves de paiement…) copiées dans le stockage
    const { text, files, fetchErr } = await readInbound(d, `msg/${b.id}`);
    body.from = d.from;
    const { data: m } = await db.from("floriqa_messages").insert({
      booking_id: b.id, author_kind: "promoter", visibility: "external", author_name: String(body.from || "Promoter").slice(0, 200), body: text, email_status: "none", email_error: fetchErr, attachments: files,
    }).select().single();
    const ctx = await loadBooking(b.id);
    if (ctx) await alertAll(ctx.managers, `Re: ${ctx.subject}`, `Reply from the promoter (${body.from}):\n\n${text}${files.length ? `\n\n📎 ${files.length} attachment(s): ${files.map((x) => x.name).join(", ")} — open them in the conversation.` : ""}\n\nReply from the admin (not from this e-mail): ${SITE}/admin/?b=${b.id}`);
    return json({ ok: true, id: m?.id });
  }

  return json({ error: "unknown type" }, 400);
});
