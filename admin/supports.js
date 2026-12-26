// =============== SUPPORTS (Settings) : premier et deuxième cercle ===============
// Les noms viennent du champ « Supported by » de tous les artistes. Un nouveau nom arrive dans le deuxième cercle.
let supFirst = new Set();
async function mountSupports(root) {
  const S = Floriqa.supports, box = document.createElement("div"); box.id = "supBox"; box.className = "card"; box.style.marginTop = "1.2rem"; root.appendChild(box);
  const { data, error } = await sb.from("floriqa_support_first").select("key"); if (!error) supFirst = new Set((data || []).map((x) => x.key));
  let drag = null;
  const move = async (k, up) => {
    if (supFirst.has(k) === up) return;
    supFirst[up ? "add" : "delete"](k); paint(k);
    const { data: done, error: e } = up ? await sb.from("floriqa_support_first").upsert({ key: k }, { ignoreDuplicates: true }).select() : await sb.from("floriqa_support_first").delete().eq("key", k).select();
    if (e || (!up && !done?.length)) { supFirst[up ? "delete" : "add"](k); paint(k); toast("Error: " + (e?.message || "not saved"), "err"); }
  };
  const paint = (focus) => {
    const all = new Map(); artists.forEach((a) => S.names(a.supported_by).forEach((n) => { if (!all.has(S.key(n))) all.set(S.key(n), n); }));
    const by = (up) => [...all].filter(([k]) => supFirst.has(k) === up).sort((x, y) => x[1].localeCompare(y[1]));
    const col = (up, t) => { const l = by(up); return `<div class="sup-col" data-up="${up ? 1 : 0}"><h4>${t} <span>${l.length}</span></h4><div class="sup-names">${l.map(([k, n]) => `<button type="button" draggable="true" data-sup="${esc(k)}" aria-label="${esc(n)} → ${up ? "Deuxième cercle" : "Premier cercle"}">${esc(n)}<i aria-hidden="true">${up ? "→" : "←"}</i></button>`).join("")}</div></div>`; };
    box.innerHTML = `<h3>Supports</h3><div class="sup-cols">${col(true, "Premier cercle")}${col(false, "Deuxième cercle")}</div>`;
    $$("[data-sup]", box).forEach((b) => { const k = b.dataset.sup; b.onclick = () => move(k, !supFirst.has(k)); b.ondragstart = (e) => { drag = k; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", b.textContent); }; if (k === focus) { b.classList.add("new"); b.focus({ preventScroll: true }); } });
    $$(".sup-col", box).forEach((c) => { c.ondragover = (e) => { if (drag) { e.preventDefault(); c.classList.add("over"); } }; c.ondragleave = (e) => { if (!c.contains(e.relatedTarget)) c.classList.remove("over"); }; c.ondrop = (e) => { e.preventDefault(); c.classList.remove("over"); const k = drag; drag = null; if (k) move(k, c.dataset.up === "1"); }; });
  };
  paint(); $('.tab[data-tab="settings"]').addEventListener("click", () => paint());
}
