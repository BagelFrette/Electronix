(() => {
"use strict";

/* ---------- Familles ---------- */
const FAMS = [
  { id: "cerveaux", tag: "CERVEAUX", label: "Cerveaux", long: "Microcontrôleurs, cartes et circuits intégrés" },
  { id: "capteurs", tag: "CAPTEURS", label: "Capteurs", long: "Mesurer et détecter le monde physique" },
  { id: "lumiere",  tag: "LUMIÈRE", label: "Lumière & affichage", long: "LED, écrans, matrices et afficheurs" },
  { id: "boutons",  tag: "BOUTONS", label: "Boutons & contrôles", long: "Boutons, joysticks et claviers" },
  { id: "comm",     tag: "SANS FIL", label: "Communication sans fil", long: "Radio 433 MHz, RFID et NFC" },
  { id: "base",     tag: "COMPOSANTS", label: "Composants de base", long: "Résistances, condensateurs, diodes, transistors" },
  { id: "connect",  tag: "CONNECTIQUE", label: "Connectique & prototypage", long: "Fils, barrettes, breadboards et PCB" },
  { id: "son",      tag: "ALIM ET SON", label: "Alimentation, moteurs & son", long: "Buzzers, servos et alimentation" },
  { id: "atelier",  tag: "ATELIER", label: "Atelier", long: "Outils, visserie et matériel de montage" },
];
const FAM = Object.fromEntries(FAMS.map(f => [f.id, f]));
const famOf = it => FAM[it.famille] || FAM.atelier;

/* ---------- Utilitaires ---------- */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = s => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const slug = s => norm(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "kit";
const fmt = n => new Intl.NumberFormat("fr-CA").format(n);
const plural = (n, one, many) => `${fmt(n)} ${n > 1 ? many : one}`;
const refs = n => plural(n, "référence", "références");
const pcs = n => plural(n, "pièce", "pièces");
const { pixel, led, resistor, line } = window.Icones;

/* ---------- État ---------- */
const S = {
  items: new Map(), loaded: false, confirmed: false, slow: false, error: null,
  canWrite: true, pending: new Map(), chart: "refs", sort: "ordre", search: "",
  sheet: null,
};
let db = null, downloads = null;

const qtyOf = it => S.pending.has(it.id) ? S.pending.get(it.id) : (Number(it.qty) || 0);
const total = list => list.reduce((s, i) => s + qtyOf(i), 0);
const seuilOf = it => it.seuil === null || it.seuil === undefined || it.seuil === "" ? null : Number(it.seuil);
const level = it => {
  const q = qtyOf(it), s = seuilOf(it);
  if (q <= 0) return "zero";
  return s !== null && q <= s ? "bas" : "";
};
const all = () => [...S.items.values()];

/* ---------- Icônes des pièces ---------- */
// Code couleur des résistances (tolérance ±1 % = marron, fixée dans icones.js)
const BANDS = ["#1b1b1b", "#7a4a22", "#d12d2d", "#ee7a1a", "#f2c81f", "#2f9e44", "#2f6fe0", "#8a4fd6", "#8f8f8f", "#f5f5f5"];
function resistorBands(it) {
  if (!/^resistance/.test(norm(it.nom))) return null;
  const m = String(it.ref + " " + it.nom).match(/(\d+(?:[.,]\d+)?)\s*([kKM]?)\s*Ω/);
  if (!m) return null;
  const v = parseFloat(m[1].replace(",", ".")) * ({ k: 1e3, K: 1e3, M: 1e6 }[m[2]] || 1);
  if (!(v >= 1)) return null;
  let exp = Math.floor(Math.log10(v)) - 1, sig = Math.round(v / Math.pow(10, exp));
  if (sig >= 100) { sig = Math.round(sig / 10); exp++; }
  if (exp < 0 || exp > 9) return null;
  return [Math.floor(sig / 10), sig % 10, exp].map(i => BANDS[i]);
}
const LED_COL = [["rouge", "#e53935"], ["bleu", "#2f6bff"], ["vert", "#2ead4b"], ["jaune", "#f2c230"], ["blanc", "#ffffff"], ["uv", "#8a4dff"], ["rose", "#ff6fa8"]];
function ledColors(it) {
  const n = norm(it.nom);
  if (!/^(led|filament led|bande led)/.test(n)) return null;
  if (/rgb|adressable|misc/.test(n)) return ["#e53935", "#2ead4b", "#2f6bff"];
  const f = LED_COL.find(([k]) => new RegExp("\\b" + k).test(n));
  return f ? [f[1]] : null;
}
function itemIcon(it, size = 28) {
  const b = resistorBands(it); if (b) return resistor(b, size);
  const c = ledColors(it); if (c) return led(c, size);
  return pixel(famOf(it).id, size);
}

/* ---------- Le perso : son humeur résume l'état du stock ---------- */
function mood(items) {
  const zero = items.filter(i => level(i) === "zero").length, bas = items.filter(i => level(i) === "bas").length;
  const baisse = `${plural(bas, "composant baisse", "composants baissent")}.`;
  if (zero > 3) return { m: "malade", n: "MALADE", h: 1, p: `${fmt(zero)} composants sont épuisés. Une commande le remettra sur pied.` };
  if (zero) return { m: "inquiet", n: "INQUIET", h: 2, p: `${plural(zero, "composant est épuisé", "composants sont épuisés")}. Pense à ta prochaine commande.` };
  if (bas > 3) return { m: "neutre", n: "NEUTRE", h: 3, p: `${baisse} La liste est plus bas.` };
  if (bas) return { m: "content", n: "CONTENT", h: 4, p: `${baisse} Tu as encore de quoi faire.` };
  return { m: "rayonnant", n: "RAYONNANT", h: 5, p: "Rien ne manque dans ton stock. Continue comme ça." };
}
const calm = matchMedia("(prefers-reduced-motion: reduce)");
let step = 0, walkTimer;
function walk() {
  clearTimeout(walkTimer);
  const el = document.getElementById("perso");
  if (!el || calm.matches || el.dataset.m === "malade") return;
  walkTimer = setTimeout(() => {
    const cur = document.getElementById("perso");
    if (cur && !document.hidden) { step = (step + 1) % 4; cur.innerHTML = MonBudget.sprite(cur.dataset.m, 104, step); }
    walk();
  }, el.dataset.m === "rayonnant" ? 160 : 260);
}
calm.addEventListener("change", walk);

/* ---------- Pièces d'interface ---------- */
const view = document.getElementById("view"), head = document.getElementById("head"), fab = document.getElementById("fab");
const minitag = lv => lv ? `<span class="minitag ${lv}">${lv === "zero" ? "ÉPUISÉ" : "BAS"}</span>` : "";
const bar = (v, max, label) => `<div class="bar" role="img" aria-label="${esc(label)}"><i style="width:${(v / max * 100).toFixed(1)}%;background:var(--sal)"></i></div>`;
const seg = (act, label, cur, opts) => `<div class="seg" role="group" aria-label="${label}">${opts.map(([v, l]) => `<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${cur === v}">${l}</button>`).join("")}</div>`;
const sortBar = () => seg("sort", "Trier", S.sort, [["ordre", "Excel"], ["nom", "A → Z"], ["qty", "Quantité"]]);
const empty = t => `<p class="empty">${t}</p>`;

function stepper(it, big = false) {
  const q = qtyOf(it), off = S.canWrite ? "" : "disabled";
  return `<div class="stepper ${big ? "grand" : ""} ${level(it)}">
    <button type="button" data-act="dec" data-id="${esc(it.id)}" aria-label="Retirer un ${esc(it.nom)}" ${q <= 0 ? "disabled" : off}>${line("minus", big ? 24 : 18)}</button>
    <span class="px q">${fmt(q)}</span>
    <button type="button" data-act="inc" data-id="${esc(it.id)}" aria-label="Ajouter un ${esc(it.nom)}" ${off}>${line("plus", big ? 24 : 18)}</button>
  </div>`;
}
function itemRow(it) {
  const sub = [it.ref, it.kit].filter(Boolean).map(esc).join(" · ");
  return `<div class="row">${itemIcon(it)}
    <button type="button" class="grow nom" data-act="open" data-id="${esc(it.id)}"><b>${esc(it.nom)}${it.fav ? ` <span class="fav">${line("star", 14, true)}</span>` : ""}</b>${sub ? `<small>${sub}</small>` : ""}${minitag(level(it))}</button>
    ${stepper(it)}</div>`;
}
const navRow = (hash, icon, name, sub, right) => `<button type="button" class="pay" data-act="go" data-v="${esc(hash)}">${icon}<span class="grow"><b>${name}</b><small>${sub}</small></span>${right}</button>`;

function sorted(list) {
  const by = S.sort;
  return [...list].sort((a, b) =>
    by === "nom" ? a.nom.localeCompare(b.nom, "fr") :
    by === "qty" ? qtyOf(b) - qtyOf(a) || a.nom.localeCompare(b.nom, "fr") :
    (a.ordre ?? 1e9) - (b.ordre ?? 1e9));
}

/* ---------- Vues : { tag, date, back?, html } ---------- */
function statusBlock() {
  if (S.error === "nodb") return empty("Ouvre cette page depuis ton compte claude.ai (connecté) pour voir et modifier ton inventaire.");
  if (S.error) return empty(`La base de données ne répond plus (${esc(S.error)}). Recharge la page pour réessayer.`);
  if (!S.loaded) return empty(S.slow ? "La base de données ne répond pas encore. Vérifie ta connexion : l'inventaire s'affichera dès qu'elle répondra." : "Chargement de l'inventaire…");
  if (!S.items.size) return `${empty("Ton inventaire est vide. Importe ton fichier Excel ou ajoute un premier composant.")}
    ${S.canWrite ? `<button class="btn" type="button" data-act="import">Importer un Excel</button><button class="btn alt" type="button" data-act="add">Ajouter un composant</button>` : ""}`;
  return null;
}

function vHome() {
  const items = all(), kits = kitsMap().size, md = mood(items);
  const per = FAMS.map(f => { const l = items.filter(i => famOf(i) === f); return { f, refs: l.length, pcs: total(l) }; });
  const key = S.chart, max = Math.max(1, ...per.map(p => p[key]));
  const watch = items.filter(level).sort((a, b) => qtyOf(a) - qtyOf(b)), favs = items.filter(i => i.fav);
  const top = [...items].sort((a, b) => qtyOf(b) - qtyOf(a))[0];
  const bigFam = [...per].sort((a, b) => b.refs - a.refs)[0];
  const uniques = items.filter(i => qtyOf(i) === 1).length;
  return { tag: "ÉLECTRONIX", date: `${FAMS.length} familles · ${plural(kits, "kit", "kits")}`, html: `
  ${S.canWrite ? "" : `<div class="note">Lecture seule : tu peux consulter l'inventaire mais pas le modifier.</div>`}
  <section class="lcd"><span id="perso" data-m="${md.m}">${MonBudget.sprite(md.m, 104, step)}</span><div><span class="tag humeur">${md.n}</span>
    <div class="hearts">${[1, 2, 3, 4, 5].map(i => MonBudget.heart(i <= md.h)).join("")}</div><p>${md.p}</p></div></section>
  <div class="big"><div><small>Pièces en stock</small><div class="px total">${fmt(total(items))}</div></div>
    <div class="droite"><small>Références</small><div class="px reste">${fmt(items.length)}</div></div></div>

  <section><div class="titre"><h2>Répartition</h2>${seg("chart", "Mesurer en", S.chart, [["refs", "Références"], ["pcs", "Pièces"]])}</div>
    <div class="cats">${[...per].sort((a, b) => b[key] - a[key]).map(p => `<button type="button" class="cat" data-act="go" data-v="f-${p.f.id}">
      <span class="h"><span>${pixel(p.f.id, 20)}${esc(p.f.label)}</span><span>${fmt(p[key])}</span></span>${bar(p[key], max, `${p.f.label} : ${fmt(p[key])}`)}</button>`).join("")}</div></section>

  <section><h2>À surveiller${watch.length ? ` <span>· ${watch.length}</span>` : ""}</h2>
    ${watch.length ? watch.slice(0, 8).map(itemRow).join("") + (watch.length > 8 ? `<p class="hint">Et ${watch.length - 8} de plus</p>` : "")
      : empty("Fixe un seuil de stock bas sur une fiche : le composant apparaîtra ici quand il en restera peu.")}</section>

  <section><h2>Favoris</h2>
    ${favs.length ? `<div class="tiles">${favs.slice(0, 6).map(i => `<button type="button" data-act="open" data-id="${esc(i.id)}">${itemIcon(i, 26)}<span class="deux">${esc(i.nom)}</span><small>× ${fmt(qtyOf(i))}</small></button>`).join("")}</div>`
      : empty("Ajoute une fiche aux favoris pour garder tes composants les plus utilisés sous la main.")}</section>

  <section><h2>Records</h2>
    <button type="button" class="pay" data-act="open" data-id="${esc(top.id)}">${itemIcon(top)}<span class="grow"><b>Le plus abondant</b><small>${esc(top.nom)}</small></span><b>× ${fmt(qtyOf(top))}</b></button>
    ${navRow("f-" + bigFam.f.id, pixel(bigFam.f.id, 28), "Plus grande famille", esc(bigFam.f.label), `<b>${fmt(bigFam.refs)} réf.</b>`)}
    <div class="row">${pixel("kit", 28)}<span class="grow"><b>Pièces uniques</b><small>Références en un seul exemplaire</small></span><b>${fmt(uniques)}</b></div></section>` };
}

function vFamilies() {
  const items = all();
  return { tag: "FAMILLES", date: `${FAMS.length} familles · ${refs(items.length)}`, html: `<div class="tiles familles">${FAMS.map(f =>
    `<button type="button" data-act="go" data-v="f-${f.id}">${pixel(f.id, 36)}<span>${esc(f.label)}</span><small>${items.filter(i => famOf(i) === f).length} réf.</small></button>`).join("")}</div>` };
}
function vFamily(f) {
  const l = sorted(all().filter(i => famOf(i) === f));
  return { tag: f.tag, back: "familles", date: `${esc(f.long)} · ${refs(l.length)}, ${pcs(total(l))}`, html: `
  <div class="outils">${sortBar()}${S.canWrite ? `<button class="iconbtn" type="button" data-act="add" data-fam="${f.id}" aria-label="Ajouter un composant à cette famille">${line("plus")}</button>` : ""}</div>
  ${l.length ? l.map(itemRow).join("") : empty("Aucun composant dans cette famille.")}` };
}

function kitsMap() {
  const m = new Map();
  for (const it of all()) if (it.kit) { if (!m.has(it.kit)) m.set(it.kit, []); m.get(it.kit).push(it); }
  return m;
}
function vKits() {
  const m = kitsMap();
  return { tag: "KITS", date: "Les pièces regroupées par kit ou par projet", html: m.size
    ? [...m].map(([k, l]) => navRow("k-" + slug(k), pixel("kit", 36), esc(k), `${refs(l.length)}, ${pcs(total(l))}`,
        `<span class="minis">${FAMS.filter(f => l.some(i => famOf(i) === f)).slice(0, 4).map(f => pixel(f.id, 18)).join("")}</span>${line("fwd", 20)}`)).join("")
    : empty("Aucun kit. Indique un kit ou un projet sur une fiche pour regrouper ses pièces ici.") };
}
function vKit([k, l]) {
  return { tag: "KIT", back: "kits", date: `<b>${esc(k)}</b> · ${refs(l.length)}, ${pcs(total(l))}`, html: `<div class="outils">${sortBar()}</div>${sorted(l).map(itemRow).join("")}` };
}
function vFavs() {
  const l = sorted(all().filter(i => i.fav));
  return { tag: "FAVORIS", date: "Les composants que tu gardes sous la main", html: l.length ? l.map(itemRow).join("") : empty("Aucun favori. Ouvre une fiche et ajoute-la aux favoris pour la retrouver ici.") };
}
function vSearch() {
  const terms = norm(S.search).split(/\s+/).filter(Boolean);
  const l = sorted(all().filter(it => {
    const hay = norm([it.nom, it.ref, it.caract, it.notes, it.kit, famOf(it).label, it.categorie].join(" "));
    return terms.every(t => hay.includes(t));
  }));
  return { tag: "RECHERCHE", date: `${plural(l.length, "résultat", "résultats")} pour « ${esc(S.search)} »`, html: l.length ? l.map(itemRow).join("") : empty("Aucun composant ne correspond. Essaie une référence (ex. HC-SR04) ou un mot du nom.") };
}

const route = () => location.hash.slice(1) || "accueil";
function currentView(r) {
  const st = statusBlock();
  if (st) return { tag: "ÉLECTRONIX", date: "Ton inventaire de composants", html: st, wait: true };
  if (S.search.trim()) return vSearch();
  if (r === "familles") return vFamilies();
  if (r.startsWith("f-")) return FAM[r.slice(2)] ? vFamily(FAM[r.slice(2)]) : vFamilies();
  if (r === "kits") return vKits();
  if (r.startsWith("k-")) { const e = [...kitsMap()].find(([k]) => slug(k) === r.slice(2)); return e ? vKit(e) : vKits(); }
  if (r === "favoris") return vFavs();
  return vHome();
}
// Le rendu remplace le HTML : on redonne le focus au même bouton, pour le clavier.
function keepFocus(root, paint) {
  const a = document.activeElement, d = a && root.contains(a) ? { ...a.dataset } : null;
  paint();
  if (d?.act) [...root.querySelectorAll(`[data-act="${d.act}"]`)].find(e => e.dataset.id === d.id && e.dataset.v === d.v)?.focus({ preventScroll: true });
}
function render() {
  const r = route(), v = currentView(r), searching = !!S.search.trim();
  keepFocus(head, () => {
    head.innerHTML = `<div class="gauche">${v.back ? `<button class="iconbtn" type="button" data-act="go" data-v="${v.back}" aria-label="Retour">${line("back")}</button>` : ""}<h1 class="tag">${v.tag}</h1></div>
      <div class="commandes"><button class="iconbtn" type="button" data-act="menu" aria-label="Importer ou exporter Excel">${line("file")}</button>
      <button class="iconbtn" type="button" data-act="night" aria-label="${isNight() ? "Mode jour" : "Mode nuit"}">${line(isNight() ? "sun" : "moon")}</button></div>
      <div class="date">${v.date}</div>`;
  });
  keepFocus(view, () => { view.innerHTML = v.html; });
  const tab = r.startsWith("f-") ? "familles" : r.startsWith("k-") ? "kits" : ["familles", "kits", "favoris"].includes(r) ? r : "accueil";
  document.querySelectorAll("nav.tabs button").forEach(b => {
    if (!searching && b.dataset.v === tab) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  fab.hidden = v.wait || searching || !S.canWrite || !(r === "familles" || tab === "accueil");
  walk();
  if (S.sheet && S.sheet.mode === "view") renderSheet();
}

/* ---------- Jour et nuit : le choix fait ici, sinon celui de claude.ai, sinon celui de l'appareil ---------- */
const sysDark = matchMedia("(prefers-color-scheme: dark)");
let theme = null;
try { theme = localStorage.getItem("theme"); } catch {}
const isNight = () => theme ? theme === "nuit" : document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : sysDark.matches;
function applyTheme() { document.documentElement.toggleAttribute("data-night", isNight()); render(); }
sysDark.addEventListener("change", applyTheme);
new MutationObserver(applyTheme).observe(document.documentElement, { attributeFilter: ["data-theme"] });

/* ---------- Feuilles ---------- */
const sheetRoot = document.getElementById("sheet-root");
let opener = null;
function closeSheet() {
  if (!S.sheet) return;
  S.sheet = null; sheetRoot.innerHTML = ""; document.body.style.overflow = "";
  if (opener?.act) [...document.querySelectorAll(`[data-act="${opener.act}"]`)].find(e => e.dataset.id === opener.id)?.focus({ preventScroll: true });
  opener = null;
}
function openSheet(sh) {
  opener = { ...document.activeElement?.dataset };
  S.sheet = sh; document.body.style.overflow = "hidden"; renderSheet();
  sheetRoot.querySelector("[data-act=close]")?.focus({ preventScroll: true });
}
const field = (id, name, label, value, attrs = "") => `<div class="field"><label for="${id}">${label}</label><input id="${id}" name="${name}" class="inp" autocomplete="off" value="${esc(value)}" ${attrs}></div>`;
const area = (id, name, label, value) => `<div class="field"><label for="${id}">${label}</label><textarea id="${id}" name="${name}" class="inp" rows="3">${esc(value)}</textarea></div>`;
const def = (k, p) => p ? `<div class="def"><span class="lbl">${k}</span><p>${esc(p)}</p></div>` : "";
const kv = (k, v) => v ? `<div class="row"><span class="grow">${k}</span>${v}</div>` : "";

function sheetView(sh) {
  const it = S.items.get(sh.id); if (!it) return null;
  const f = famOf(it), lv = level(it), seuil = seuilOf(it), off = S.canWrite ? "" : "disabled";
  return { tag: f.tag, html: `
    <div class="fiche">${itemIcon(it, 48)}<div><h2>${esc(it.nom)}</h2>${it.ref ? `<div class="ref">${esc(it.ref)}</div>` : ""}</div></div>
    <div class="quantite"><div><small>En stock</small>${minitag(lv)}</div>${stepper(it, true)}</div>
    ${def("Ce que c'est", it.caract)}${def("À quoi ça sert", it.notes)}
    <div class="infos">${kv("Kit ou projet", it.kit ? `<button type="button" class="lien" data-act="go" data-v="k-${slug(it.kit)}">${esc(it.kit)}</button>` : "")}${kv("État", it.etat ? `<b>${esc(it.etat)}</b>` : "")}${kv("Catégorie Excel", it.categorie ? `<b>${esc(it.categorie)}</b>` : "")}
    <div class="row"><span class="grow"><b>Seuil de stock bas</b><small>${seuil === null ? "Aucun seuil" : `Alerte à ${fmt(seuil)} ou moins`}</small></span>
      <div class="stepper"><button type="button" data-act="seuil-dec" data-id="${esc(it.id)}" aria-label="Baisser le seuil" ${seuil === null ? "disabled" : off}>${line("minus", 18)}</button><span class="px q">${seuil === null ? "–" : fmt(seuil)}</span><button type="button" data-act="seuil-inc" data-id="${esc(it.id)}" aria-label="Monter le seuil" ${off}>${line("plus", 18)}</button></div></div></div>
    ${S.canWrite ? `<button class="btn" type="button" data-act="edit" data-id="${esc(it.id)}">Modifier la fiche</button>
    <button class="btn alt" type="button" data-act="fav" data-id="${esc(it.id)}">${it.fav ? "Retirer des favoris" : "Ajouter aux favoris"}</button>` : ""}` };
}
function sheetEdit(sh) {
  const it = sh.id ? S.items.get(sh.id) : { nom: "", ref: "", qty: 1, famille: sh.fam, caract: "", notes: "", etat: "", kit: "", seuil: null };
  if (!it) return null;
  const fam = famOf(it).id;
  return { tag: sh.id ? "MODIFIER" : "NOUVEAU COMPOSANT", html: `<form id="edit-form">
    ${field("e-nom", "nom", "Nom", it.nom, "required")}
    ${field("e-ref", "ref", "Référence ou modèle (facultatif)", it.ref)}
    <div class="deux-col">${field("e-qty", "qty", "Quantité", sh.id ? qtyOf(it) : it.qty, 'type="number" min="0" inputmode="numeric"').replace('class="inp"', 'class="inp amt"')}
      ${field("e-seuil", "seuil", "Seuil de stock bas", it.seuil ?? "", 'type="number" min="0" inputmode="numeric" placeholder="–"').replace('class="inp"', 'class="inp amt"')}</div>
    <div class="field"><span class="lbl">Famille</span><input type="hidden" name="famille" value="${fam}">
      <div class="tiles" role="group" aria-label="Famille">${FAMS.map(f => `<button type="button" data-act="pick" data-v="${f.id}" aria-pressed="${f.id === fam}">${pixel(f.id, 26)}<span>${esc(f.label)}</span></button>`).join("")}</div></div>
    ${area("e-caract", "caract", "Ce que c'est (facultatif)", it.caract)}${area("e-notes", "notes", "À quoi ça sert (facultatif)", it.notes)}
    ${field("e-kit", "kit", "Kit ou projet (facultatif)", it.kit, 'list="kit-list"')}<datalist id="kit-list">${[...kitsMap().keys()].map(k => `<option value="${esc(k)}">`).join("")}</datalist>
    ${field("e-etat", "etat", "État (facultatif)", it.etat, 'placeholder="Ex. Usagé"')}
    <button class="btn" type="submit">${sh.id ? "Enregistrer" : "Ajouter le composant"}</button>
    <button class="btn alt" type="button" data-act="${sh.id ? "back" : "close"}">Annuler</button>
    ${sh.id ? `<button class="btn alt" type="button" data-act="del" id="del">Supprimer ce composant</button>
    <div id="confirm" hidden><p class="question">Supprimer « ${esc(it.nom)} » définitivement ?</p><button class="btn danger" type="button" data-act="del-yes">Oui, supprimer</button><button class="btn alt" type="button" data-act="del-no">Garder</button></div>` : ""}
  </form>` };
}
const sheetMenu = sh => ({ tag: "FICHIER EXCEL", html: `
  <h2>Exporter</h2><p class="texte">Télécharge tout l'inventaire en .xlsx, avec les familles, kits, seuils et favoris. Garde la colonne ID si tu veux réimporter le fichier plus tard.</p>
  <button class="btn" type="button" data-act="export" ${downloads && S.loaded ? "" : "disabled"}>Exporter vers Excel</button>
  ${downloads ? "" : `<p class="hint">L'export n'est pas disponible dans cette vue.</p>`}
  <h2>Importer</h2><p class="texte">Choisis un fichier Excel (ton ancien format ou un export de l'app). Les lignes reconnues sont mises à jour, les nouvelles sont ajoutées. Rien n'est supprimé.</p>
  <button class="btn alt" type="button" data-act="import" ${S.canWrite && db && S.loaded ? "" : "disabled"}>Choisir un fichier Excel</button>
  ${sh.msg ? `<div class="note" role="alert">${esc(sh.msg)}</div>` : ""}` });
function sheetImport(sh) {
  const p = sh.plan, n = p.adds.length + p.updates.length;
  return { tag: "IMPORTER", html: `<p class="texte">${esc(sh.file)}</p>
    <div class="counts">${[[p.adds.length, "Nouveaux"], [p.updates.length, "Mis à jour"], [p.same, "Inchangés"]].map(([v, l]) => `<div><span class="px">${fmt(v)}</span>${l}</div>`).join("")}</div>
    ${p.adds.length ? def("Exemples de nouveaux", p.adds.slice(0, 6).map(a => a.data.nom).join(" · ") + (p.adds.length > 6 ? " …" : "")) : ""}
    ${sh.busy ? `<p class="hint">Import en cours : ${sh.done} sur ${n}</p>` : ""}${sh.result ? `<div class="note" role="status">${esc(sh.result)}</div>` : ""}
    ${sh.result ? `<button class="btn" type="button" data-act="close">Terminé</button>`
      : `<button class="btn" type="button" data-act="import-go" ${sh.busy || !n ? "disabled" : ""}>Importer</button><button class="btn alt" type="button" data-act="close" ${sh.busy ? "disabled" : ""}>Annuler</button>`}` };
}
function renderSheet() {
  const sh = S.sheet; if (!sh) return;
  const v = { view: sheetView, edit: sheetEdit, menu: sheetMenu, import: sheetImport }[sh.mode](sh);
  if (!v) { closeSheet(); return; }
  const old = sheetRoot.querySelector("[role=dialog]"), same = old?.dataset.mode === sh.mode, y = same ? old.scrollTop : 0;
  keepFocus(sheetRoot, () => {
    sheetRoot.innerHTML = `<div class="sheet" data-act="scrim"><div role="dialog" aria-modal="true" aria-labelledby="sheet-title" data-mode="${sh.mode}">
      <div class="top"><span class="tag" id="sheet-title">${v.tag}</span><button class="iconbtn" type="button" data-act="close" aria-label="Fermer" ${sh.busy ? "disabled" : ""}>${line("x")}</button></div>${v.html}</div></div>`;
  });
  sheetRoot.querySelector("[role=dialog]").scrollTop = y;
  document.getElementById("edit-form")?.addEventListener("submit", onSave);
}

/* ---------- Écritures ---------- */
let toastTimer;
function toast(msg) {
  document.querySelector(".toast")?.remove();
  const t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); t.textContent = msg; document.body.appendChild(t);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.remove(), 2600);
}
function writeFailed(e) {
  if (e && e.code === "invalid_argument") { S.canWrite = false; toast("Modification refusée : tu as seulement accès en lecture."); render(); }
  else if (e && e.code === "quota_exceeded") toast("La base est pleine : supprime des composants avant d'en ajouter.");
  else toast("La modification n'a pas pu être enregistrée. Réessaie dans un instant.");
}
const chains = new Map();
function enqueue(id, fn) {  // une écriture à la fois par document
  const p = (chains.get(id) || Promise.resolve()).then(fn).catch(writeFailed);
  chains.set(id, p); return p;
}
const qtyTimers = new Map();
function bumpQty(id, d) {
  const it = S.items.get(id); if (!it || !db || !S.canWrite) return;
  const q = Math.max(0, qtyOf(it) + d);
  S.pending.set(id, q); render();
  clearTimeout(qtyTimers.get(id));
  qtyTimers.set(id, setTimeout(() => {
    const val = S.pending.get(id);
    enqueue(id, () => db.doc("items/" + id).update({ qty: val })).then(() => {
      if (S.pending.get(id) === val) { S.pending.delete(id); render(); }
    });
  }, 600));
}
function patch(id, data) { if (!db || !S.canWrite) return; return enqueue(id, () => db.doc("items/" + id).update(data)); }

function onSave(ev) {
  ev.preventDefault();
  const fd = new FormData(ev.target), sh = S.sheet;
  const num = v => v === "" || v === null ? null : Math.max(0, Math.round(Number(v)) || 0);
  const data = {
    nom: String(fd.get("nom")).trim(), ref: String(fd.get("ref")).trim(), famille: String(fd.get("famille")),
    qty: num(fd.get("qty")) ?? 0, seuil: num(fd.get("seuil")), caract: String(fd.get("caract")).trim(),
    notes: String(fd.get("notes")).trim(), kit: String(fd.get("kit")).trim(), etat: String(fd.get("etat")).trim(),
  };
  if (!data.nom || !db || !S.canWrite) return;
  if (sh.id) {
    S.pending.delete(sh.id); clearTimeout(qtyTimers.get(sh.id));
    enqueue(sh.id, async () => { await db.doc("items/" + sh.id).update(data); toast("Composant enregistré"); });
    S.sheet = { mode: "view", id: sh.id }; renderSheet();
  } else {
    const id = "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const ordre = Math.max(0, ...all().map(i => i.ordre || 0)) + 1;
    enqueue(id, async () => { await db.doc("items/" + id).set({ ...data, categorie: "", fav: false, ordre }); toast("Composant ajouté"); });
    goTo("f-" + data.famille);
  }
}

/* ---------- Excel ---------- */
let xlsxReady = null;
function loadXlsx() {
  if (window.XLSX) return Promise.resolve();
  return xlsxReady ||= new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
    s.onload = () => res(); s.onerror = () => { xlsxReady = null; rej(new Error("load")); };
    document.head.appendChild(s);
  });
}
const COLS = ["ID", "Famille", "Composant", "Référence / modèle", "Quantité", "Seuil stock bas", "Kit / projet", "État", "Favori", "Caractéristiques", "Notes", "Catégorie (Excel d'origine)"];
async function doExport() {
  try { await loadXlsx(); } catch { toast("Impossible de charger le module Excel. Vérifie ta connexion."); return; }
  const rows = sorted(all()).map(i => [i.id, famOf(i).label, i.nom, i.ref || "", qtyOf(i), i.seuil ?? "", i.kit || "", i.etat || "", i.fav ? "oui" : "", i.caract || "", i.notes || "", i.categorie || ""]);
  const ws = XLSX.utils.aoa_to_sheet([COLS, ...rows]);
  ws["!cols"] = [8, 24, 40, 24, 9, 10, 14, 10, 7, 50, 50, 24].map(w => ({ wch: w }));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Inventaire");
  const buf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  const d = new Date(), name = `Inventaire Electronix ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.xlsx`;
  try { await downloads.save({ filename: name, data: new Uint8Array(buf) }); toast("Fichier Excel enregistré"); }
  catch (e) {
    if (e && e.code === "declined") return;
    if (e && e.code === "host_unavailable") toast("Cette app ne peut pas enregistrer de fichier ici : ouvre la page dans un navigateur.");
    else if (e && e.code === "rate_limited") toast("Une demande est déjà ouverte. Réessaie dans un instant.");
    else toast("L'export n'a pas pu être enregistré.");
  }
}

const NAME_RULES = [["son", ["buzzer", "servomoteur", "moteur"]], ["boutons", ["bouton poussoir"]],
  ["base", ["resistance", "diode de", "diode axiale", "diode 1n", "transistor", "condensateur", "potentiometre"]], ["cerveaux", ["module horloge", "rtc"]]];
const CAT_RULES = [["microcontroleurs", "cerveaux"], ["circuits imprimes", "connect"], ["circuit", "cerveaux"], ["optoelectronique", "cerveaux"], ["capteur", "capteurs"],
  ["led", "lumiere"], ["affichage", "lumiere"], ["eclairage", "lumiere"], ["bouton", "boutons"], ["entree", "boutons"], ["switch", "boutons"],
  ["communication", "comm"], ["passif", "base"], ["transistor", "base"], ["diode", "base"], ["composants electroniques", "base"],
  ["connectique", "connect"], ["prototypage", "connect"], ["alimentation", "son"], ["moteur", "son"], ["audio", "son"],
  ["outillage", "atelier"], ["montage", "atelier"], ["divers", "atelier"]];
function guessFamily(cat, name) {
  const n = norm(name);
  for (const [f, keys] of NAME_RULES) if (keys.some(k => new RegExp("\\b" + k).test(n))) return f;
  const c = norm(cat);
  for (const [k, f] of CAT_RULES) if (c.includes(k)) return f;
  return "atelier";
}
const famFromLabel = v => { const n = norm(v); const f = FAMS.find(f => norm(f.label) === n || f.id === n); return f ? f.id : null; };
const cleanCell = v => { let s = String(v ?? "").trim(); if (/^[—–-]$/.test(s)) s = ""; if (/^\d+\.0$/.test(s)) s = s.slice(0, -2); return s; };

async function readImport(file) {
  await loadXlsx();
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: "" });
  const hi = aoa.findIndex(r => r.some(c => norm(c) === "composant"));
  if (hi < 0) throw new Error("Colonne « Composant » introuvable dans la première feuille.");
  const H = aoa[hi].map(norm), col = test => H.findIndex(test);
  const ix = {
    id: col(h => h === "id"), fam: col(h => h === "famille"), cat: col(h => h.startsWith("categorie")),
    nom: col(h => h === "composant"), ref: col(h => h.startsWith("reference")), qty: col(h => h.startsWith("quantite")),
    seuil: col(h => h.startsWith("seuil")), kit: col(h => h.startsWith("kit")), etat: col(h => h.startsWith("etat")),
    fav: col(h => h.startsWith("favori")), caract: col(h => h.startsWith("caracteristique")), notes: col(h => h.startsWith("note")),
  };
  const get = (r, k) => ix[k] >= 0 ? cleanCell(r[ix[k]]) : undefined;
  const rows = [];
  aoa.slice(hi + 1).forEach((r, n) => {
    const nom = (get(r, "nom") || "").replace(/\s+/g, " ");
    if (!nom) return;
    const d = { nom, ref: get(r, "ref") ?? "", caract: get(r, "caract") ?? "", notes: get(r, "notes") ?? "" };
    if (ix.qty >= 0) d.qty = Math.max(0, Math.round(parseFloat(String(get(r, "qty")).replace(",", "."))) || 0);
    if (ix.cat >= 0) d.categorie = get(r, "cat");
    d.famille = (ix.fam >= 0 && famFromLabel(get(r, "fam"))) || guessFamily(d.categorie || "", nom);
    let etat = get(r, "etat") ?? "", kit = get(r, "kit");
    if (kit === undefined) {  // ancien format : le kit était rangé dans « État »
      kit = "";
      if (norm(etat) === "clock") { kit = "Clock"; etat = ""; }
      else if (norm(etat).includes("preciva")) { kit = "Kit Preciva"; etat = ""; }
      else if (etat && norm(etat) !== "usage") { d.notes = d.notes ? d.notes + " — " + etat : etat; etat = ""; }
      if (norm(nom).includes("preciva")) kit = "Kit Preciva";
    }
    d.etat = etat; d.kit = kit;
    if (ix.seuil >= 0) { const s = get(r, "seuil"); d.seuil = s === "" ? null : Math.max(0, Math.round(Number(s)) || 0); }
    if (ix.fav >= 0) d.fav = ["oui", "x", "1", "true", "vrai"].includes(norm(get(r, "fav")));
    rows.push({ id: get(r, "id"), data: d, line: hi + 2 + n });
  });
  // Correspondance : par ID, sinon par nom + référence (dans l'ordre, pour les doublons)
  const byKey = new Map(), used = new Set();
  for (const it of sorted(all())) { const k = norm(it.nom) + "|" + norm(it.ref); if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(it); }
  const plan = { adds: [], updates: [], same: 0 };
  let ordre = Math.max(0, ...all().map(i => i.ordre || 0));
  for (const r of rows) {
    let ex = r.id && S.items.get(r.id);
    if (ex && used.has(ex.id)) ex = null;
    if (!ex) ex = (byKey.get(norm(r.data.nom) + "|" + norm(r.data.ref)) || []).find(i => !used.has(i.id));
    if (ex) {
      used.add(ex.id);
      const ch = {};
      for (const [k, v] of Object.entries(r.data)) if ((ex[k] ?? (k === "seuil" ? null : "")) !== v && !(k === "fav" && !!ex.fav === v)) ch[k] = v;
      Object.keys(ch).length ? plan.updates.push({ id: ex.id, data: ch }) : plan.same++;
    } else {
      plan.adds.push({ id: "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), data: { seuil: null, fav: false, qty: 0, categorie: "", ordre: ++ordre, ...r.data } });
    }
  }
  return plan;
}
async function runImport() {
  const sh = S.sheet, p = sh.plan, jobs = [...p.updates.map(u => ["u", u]), ...p.adds.map(a => ["a", a])];
  sh.busy = true; sh.done = 0; renderSheet();
  let fail = 0;
  const worker = async () => {
    while (jobs.length) {
      const [t, j] = jobs.shift();
      const run = () => t === "u" ? db.doc("items/" + j.id).update(j.data) : db.doc("items/" + j.id).set(j.data);
      try { await run(); }
      catch (e) {
        if (e && (e.code === "resource_exhausted" || e.code === "unavailable")) {
          await new Promise(r => setTimeout(r, 1500 + Math.random() * 1000));
          try { await run(); } catch { fail++; }
        } else { fail++; if (e && e.code === "invalid_argument") { S.canWrite = false; jobs.length = 0; } }
      }
      sh.done++; if (S.sheet === sh) renderSheet();
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  sh.busy = false;
  sh.result = fail ? `${sh.done - fail} lignes importées, ${fail} en échec. Relance l'import pour réessayer les lignes manquantes.` : `Import terminé : ${p.adds.length} ajoutés, ${p.updates.length} mis à jour.`;
  if (S.sheet === sh) renderSheet();
}

/* ---------- Évènements ---------- */
document.addEventListener("click", ev => {
  const el = ev.target.closest("[data-act]"); if (!el || el.disabled) return;
  const a = el.dataset.act, id = el.dataset.id;
  switch (a) {
    case "go": goTo(el.dataset.v); break;
    case "night": theme = isNight() ? "jour" : "nuit"; try { localStorage.setItem("theme", theme); } catch {} applyTheme(); break;
    case "inc": bumpQty(id, 1); break;
    case "dec": bumpQty(id, -1); break;
    case "open": openSheet({ mode: "view", id }); break;
    case "close": closeSheet(); break;
    case "scrim": if (ev.target === el && !S.sheet.busy && S.sheet.mode !== "edit") closeSheet(); break;
    case "back": S.sheet = { mode: "view", id: S.sheet.id }; renderSheet(); break;
    case "chart": S.chart = el.dataset.v; render(); break;
    case "sort": S.sort = el.dataset.v; try { localStorage.setItem("tri", S.sort); } catch {} render(); break;
    case "pick":
      document.querySelector("#edit-form [name=famille]").value = el.dataset.v;
      el.parentElement.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b === el)); break;
    case "fav": { const it = S.items.get(id); if (it) patch(id, { fav: !it.fav }); break; }
    case "seuil-inc": case "seuil-dec": {
      const it = S.items.get(id); if (!it) break;
      const cur = seuilOf(it);
      patch(id, { seuil: a === "seuil-inc" ? (cur === null ? 1 : cur + 1) : (cur <= 1 ? null : cur - 1) }); break;
    }
    case "edit": S.sheet = { mode: "edit", id }; renderSheet(); sheetRoot.querySelector("[data-act=close]").focus(); break;
    case "add": openSheet({ mode: "edit", id: null, fam: el.dataset.fam || "cerveaux" }); break;
    case "del": case "del-no": {
      const ask = a === "del";
      document.getElementById("del").hidden = ask; document.getElementById("confirm").hidden = !ask;
      if (ask) document.querySelector("[data-act=del-no]").scrollIntoView({ block: "end" }); break;
    }
    case "del-yes": { const did = S.sheet.id; enqueue(did, async () => { await db.doc("items/" + did).delete(); toast("Composant supprimé"); }); closeSheet(); break; }
    case "menu": openSheet({ mode: "menu" }); break;
    case "export": doExport(); break;
    case "import": document.getElementById("file").click(); break;
    case "import-go": runImport(); break;
    case "clear-search": qInput.value = ""; setSearch(""); qInput.focus(); break;
  }
});
document.getElementById("file").addEventListener("change", async ev => {
  const f = ev.target.files[0]; ev.target.value = ""; if (!f) return;
  try { const plan = await readImport(f); openSheet({ mode: "import", plan, file: f.name }); }
  catch (e) { openSheet({ mode: "menu", msg: "Ce fichier n'a pas pu être lu. " + (e && e.message && e.message !== "load" ? e.message : "Vérifie que c'est bien un fichier Excel.") }); }
});
document.addEventListener("keydown", ev => {
  if (!S.sheet) return;
  if (ev.key === "Escape" && !S.sheet.busy) closeSheet();
  if (ev.key === "Tab") {  // le focus reste dans la feuille
    const f = [...sheetRoot.querySelectorAll("button:not(:disabled), input:not([type=hidden]), textarea")].filter(e => e.offsetParent);
    const last = f.at(-1);
    if (ev.shiftKey && document.activeElement === f[0]) { ev.preventDefault(); last.focus(); }
    else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); f[0].focus(); }
  }
});

const qInput = document.getElementById("q"), qClear = document.querySelector(".cherche button");
let qTimer;
function setSearch(v) { clearTimeout(qTimer); S.search = v; qClear.hidden = !v; render(); }
qInput.addEventListener("input", () => { clearTimeout(qTimer); qTimer = setTimeout(() => setSearch(qInput.value), 120); });
function showRoute() { clearTimeout(qTimer); qInput.value = ""; S.search = ""; qClear.hidden = true; closeSheet(); render(); window.scrollTo(0, 0); }
// L'onglet déjà ouvert ne change pas le hash : on réaffiche quand même la vue (ex. pour quitter une recherche).
function goTo(v) { if (route() === v) showRoute(); else location.hash = v; }
window.addEventListener("hashchange", showRoute);

try { const t = localStorage.getItem("tri"); if (["ordre", "nom", "qty"].includes(t)) S.sort = t; } catch {}

/* ---------- Démarrage ---------- */
document.querySelectorAll("[data-ic]").forEach(e => { e.innerHTML = line(e.dataset.ic) + e.innerHTML; });
applyTheme();
(async () => {
  const c = window.claude;
  if (!c || !c.use) { S.error = "nodb"; render(); return; }
  c.use("downloads").then(d => { downloads = d; if (S.sheet && S.sheet.mode === "menu") renderSheet(); });
  c.use("user").then(async u => { if (!u) return; const w = await u.can("data.write"); if (w === false) { S.canWrite = false; render(); } });
  db = await c.use("db");
  if (!db) { S.error = "nodb"; render(); return; }
  const timer = setTimeout(() => { if (!S.confirmed) { S.slow = true; render(); } }, 10000);
  db.collection("items").onSnapshot(snap => {
    S.items = new Map(snap.docs.map(d => [d.id, { id: d.id, ...d.data() }]));
    for (const [id, q] of S.pending) { const it = S.items.get(id); if (!it) S.pending.delete(id); }
    S.loaded = true;
    if (!snap.metadata.fromCache) { S.confirmed = true; S.slow = false; clearTimeout(timer); }
    render();
  }, err => { clearTimeout(timer); S.error = err.code || "unavailable"; render(); });
})();
})();
