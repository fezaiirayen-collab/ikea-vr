// Room3D — voir un objet à 360° puis le poser chez soi en AR, à taille réelle.
// Objets du catalogue + objets scannés par l'utilisateur (fichiers .glb importés,
// gardés dans le navigateur avec IndexedDB).

const $ = (s) => document.querySelector(s);
const viewer = $("#viewer");
await customElements.whenDefined("model-viewer"); // le composant vient d'un CDN

// ---------- Catalogue ----------
// placement : "floor" (sol) ou "wall" (mur). Les modèles sont en mètres = taille réelle.
const CATALOG = [
  {
    id: "lack",
    kind: "Meuble IKEA · table",
    name: "LACK",
    sub: "Table d'appoint, blanc",
    placement: "floor",
    poster: "models/meubles/lack.webp",
    variants: [{ label: "55 × 55", src: "models/meubles/lack.glb" }],
    variant: 0,
  },
  {
    id: "dalfred",
    kind: "Meuble IKEA · tabouret",
    name: "DALFRED",
    sub: "Tabouret de bar, noir",
    placement: "floor",
    poster: "models/meubles/dalfred.webp",
    variants: [{ label: "Unique", src: "models/meubles/dalfred.glb" }],
    variant: 0,
  },
  {
    id: "bekvam",
    kind: "Meuble IKEA · escabeau",
    name: "BEKVÄM",
    sub: "Escabeau, noir",
    placement: "floor",
    poster: "models/meubles/bekvam.webp",
    variants: [
      { label: "Standard", src: "models/meubles/bekvam.glb" },
      { label: "Modèle EU", src: "models/meubles/bekvam-eu.glb" },
    ],
    variant: 0,
  },
  {
    id: "eket-small",
    kind: "Meuble IKEA · rangement",
    name: "EKET",
    sub: "Caisson, blanc",
    placement: "floor",
    poster: "models/meubles/eket-35x25x35.webp",
    variants: [{ label: "35 × 25 × 35", src: "models/meubles/eket-35x25x35.glb" }],
    variant: 0,
  },
  {
    id: "eket-large",
    kind: "Meuble IKEA · rangement",
    name: "EKET 2 tiroirs",
    sub: "Caisson avec 2 tiroirs, blanc",
    placement: "floor",
    poster: "models/meubles/eket-70x35x35.webp",
    variants: [{ label: "70 × 35 × 35", src: "models/meubles/eket-70x35x35.glb" }],
    variant: 0,
  },
  {
    id: "asus-tuf",
    kind: "Objet · informatique",
    name: "ASUS TUF Gaming",
    sub: "Ordinateur portable, écran ouvert",
    placement: "floor",
    poster: "models/meubles/asus-tuf-gaming.webp",
    variants: [{ label: "15,6 pouces", src: "models/meubles/asus-tuf-gaming.glb" }],
    variant: 0,
  },
  {
    id: "joconde",
    kind: "Tableau · test",
    name: "La Joconde",
    sub: "Reproduction encadrée, cadre doré",
    placement: "wall",
    poster: "models/joconde-poster.jpg",
    variants: [
      { label: "S", src: "models/joconde-40.glb" },
      { label: "M", src: "models/joconde-60.glb" },
      { label: "L", src: "models/joconde-original.glb" },
    ],
    variant: 2,
  },
];

// ---------- Stockage des objets scannés ----------
const store = await openStore();

async function openStore() {
  const memory = new Map(); // repli si IndexedDB est indisponible (navigation privée…)
  const fallback = {
    all: async () => [...memory.values()],
    put: async (o) => void memory.set(o.id, o),
    del: async (id) => void memory.delete(id),
  };
  if (!("indexedDB" in window)) return fallback;
  try {
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open("room3d", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("objects", { keyPath: "id" });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const run = (mode, fn) => new Promise((res, rej) => {
      const r = fn(db.transaction("objects", mode).objectStore("objects"));
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return {
      all: async () => (await run("readonly", (s) => s.getAll())).sort((a, b) => a.created - b.created),
      put: (o) => run("readwrite", (s) => s.put(o)),
      del: (id) => run("readwrite", (s) => s.delete(id)),
    };
  } catch {
    return fallback;
  }
}

let ownObjects = await store.all();
const urls = new Map(); // id -> URL blob:
const urlFor = (o) => {
  if (!urls.has(o.id)) urls.set(o.id, URL.createObjectURL(o.blob));
  return urls.get(o.id);
};

// ---------- État ----------
let current = null; // { own: bool, item }
let measuredCm = null; // { w, h, d } tel qu'affiché (échelle comprise)

const fmt = (cm) => (cm < 10 ? cm.toFixed(1).replace(".", ",") : String(Math.round(cm)));

// ---------- Sélection d'un objet ----------
function select(item, own) {
  current = { item, own };
  const placement = item.placement || "floor";
  const scale = own ? item.scale || 1 : 1;

  $("#loading").hidden = false;
  measuredCm = null;
  viewer.setAttribute("ar-placement", placement);
  // Les objets importés n'ont pas d'URL publique : Scene Viewer (Android) ne peut pas les ouvrir,
  // on passe par WebXR (Android) et Quick Look (iPhone).
  viewer.setAttribute("ar-modes", own ? "webxr quick-look" : "webxr scene-viewer quick-look");
  viewer.setAttribute("scale", `${scale} ${scale} ${scale}`);
  viewer.cameraOrbit = placement === "wall" ? "0deg 90deg auto" : "35deg 70deg auto";
  viewer.cameraTarget = "auto auto auto";
  if (own) viewer.removeAttribute("poster");
  else viewer.setAttribute("poster", item.poster || "");
  viewer.setAttribute("src", own ? urlFor(item) : item.variants[item.variant].src);
  viewer.resetTurntableRotation?.();
  viewer.jumpCameraToGoal?.();

  $("#ar-help-search").textContent = placement === "wall"
    ? "Visez un mur bien éclairé, puis touchez-le pour y poser l'objet"
    : "Bougez doucement le téléphone vers le sol…";

  $("#obj-kind").textContent = own ? "Mon objet scanné" : item.kind;
  $("#obj-name").textContent = item.name;
  $("#obj-sub").textContent = own ? "Importé depuis une appli de scan" : item.sub;

  const vbox = $("#variants-box");
  vbox.hidden = own || !item.variants || item.variants.length < 2;
  if (!vbox.hidden) {
    $("#variants").innerHTML = "";
    item.variants.forEach((v, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "size" + (i === item.variant ? " is-selected" : "");
      b.innerHTML = `<strong>${v.label}</strong><span data-i="${i}">…</span>`;
      b.addEventListener("click", () => { item.variant = i; select(item, false); });
      $("#variants").appendChild(b);
    });
  }

  $("#tools").hidden = !own;
  if (own) {
    $("#tool-name").value = item.name;
    $("#tool-height").value = "";
    document.querySelectorAll("#tool-placement button").forEach((b) => b.classList.toggle("is-selected", b.dataset.v === placement));
  }
  updateQr();
  renderCards();
}

// ---------- Mesures ----------
function measure() {
  const size = viewer.getDimensions(); // mètres, échelle comprise
  const c = viewer.getBoundingBoxCenter();
  const w = size.x * 100, h = size.y * 100, d = size.z * 100;
  measuredCm = { w, h, d };

  $("#dim-w").textContent = `${fmt(w)} cm`;
  $("#dim-h").textContent = `${fmt(h)} cm`;
  $("#dim-d").textContent = `${fmt(d)} cm`;
  $("#badge-dims").textContent = `${fmt(w)} × ${fmt(d)} × ${fmt(h)} cm`;

  // Cotes sur le modèle : positions dans le repère du modèle (avant mise à l'échelle)
  const s = current?.own ? current.item.scale || 1 : 1;
  const hx = size.x / 2 / s, hy = size.y / 2 / s, hz = size.z / 2 / s;
  const cx = c.x / s, cy = c.y / s, cz = c.z / s;
  const wall = (current?.item.placement || "floor") === "wall";
  viewer.updateHotspot({ name: "hotspot-w", position: `${cx}m ${cy - hy}m ${cz + hz}m` });
  viewer.updateHotspot({ name: "hotspot-h", position: `${cx + hx}m ${cy}m ${cz + hz}m` });
  viewer.updateHotspot({ name: "hotspot-d", position: `${cx + hx}m ${cy - hy}m ${cz}m` });
  viewer.querySelector('[slot="hotspot-w"]').textContent = `↔ ${fmt(w)} cm`;
  viewer.querySelector('[slot="hotspot-h"]').textContent = `↕ ${fmt(h)} cm`;
  const dEl = viewer.querySelector('[slot="hotspot-d"]');
  dEl.textContent = `⤢ ${fmt(d)} cm`;
  dEl.style.visibility = wall ? "hidden" : ""; // l'épaisseur d'un tableau n'apporte rien sur la vue

  // Tailles affichées sous S / M / L
  if (!current?.own && current?.item.variants) {
    const span = document.querySelector(`#variants [data-i="${current.item.variant}"]`);
    if (span) span.textContent = `${fmt(w)} × ${fmt(h)}`;
  }

  // Scan sans échelle fiable (photo seule) : on invite à corriger
  if (current?.own && (h > 400 || h < 2)) {
    $("#tool-height").focus({ preventScroll: true });
    $("#obj-sub").textContent = "La taille semble fausse : entrez la vraie hauteur ci-dessous.";
  }
}

viewer.addEventListener("load", async () => {
  $("#loading").hidden = true;
  measure();
  if (current?.own && !current.item.thumb) saveThumb(current.item);
});

viewer.addEventListener("error", () => {
  $("#loading").hidden = true;
  $("#obj-sub").textContent = "Impossible de lire ce modèle 3D.";
});

async function saveThumb(item) {
  try {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const blob = await viewer.toBlob({ mimeType: "image/png" });
    const bmp = await createImageBitmap(blob);
    const c = document.createElement("canvas");
    const k = 240 / Math.max(bmp.width, bmp.height);
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#e2dfd8";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    item.thumb = c.toDataURL("image/jpeg", 0.8);
    await store.put(item);
    renderCards();
  } catch { /* vignette facultative */ }
}

// ---------- Cartes ----------
function card({ title, sub, thumb, selected, onClick, icon }) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "card" + (selected ? " is-selected" : "");
  const t = document.createElement("div");
  t.className = "thumb";
  if (thumb) t.style.backgroundImage = `url("${thumb}")`;
  else t.textContent = icon || "▣";
  const s = document.createElement("strong");
  s.textContent = title;
  const p = document.createElement("span");
  p.textContent = sub;
  b.append(t, s, p);
  b.addEventListener("click", onClick);
  return b;
}

function renderCards() {
  const box = $("#cards");
  box.innerHTML = "";
  const pick = (item, own) => () => {
    select(item, own);
    if (window.matchMedia("(max-width: 820px)").matches) $(".stage").scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const add = document.createElement("button");
  add.type = "button";
  add.className = "card add";
  add.innerHTML = '<span class="plus">+</span><strong>Scanner un objet</strong><span>Table, chaise… en 360°</span>';
  add.addEventListener("click", openScan);
  box.appendChild(add);

  ownObjects.forEach((o) => box.appendChild(card({
    title: o.name, sub: "Mon scan", thumb: o.thumb, icon: "◈",
    selected: current?.own && current.item.id === o.id, onClick: pick(o, true),
  })));
  CATALOG.forEach((c) => box.appendChild(card({
    title: c.name, sub: c.kind, thumb: c.poster,
    selected: !current?.own && current?.item.id === c.id, onClick: pick(c, false),
  })));
}

// ---------- AR ----------
$("#cta").addEventListener("click", () => {
  if (viewer.canActivateAR) {
    viewer.activateAR();
  } else {
    const qr = $("#qr");
    qr.scrollIntoView({ behavior: "smooth", block: "center" });
    qr.animate([{ borderColor: "#d9f57c" }, { borderColor: "rgba(255,255,255,.1)" }], { duration: 1600 });
  }
});

viewer.addEventListener("ar-status", (e) => {
  if (e.detail.status === "failed") {
    alert("La réalité augmentée n'a pas pu démarrer. Sur Android, installez « Services Google Play pour la RA » ; sur iPhone, ouvrez la page dans Safari.");
  }
});

function updateQr() {
  const box = $("#qr");
  // canActivateAR n'est fiable qu'après le premier chargement
  if (viewer.canActivateAR) { box.classList.remove("is-visible"); return; }
  if (!$("#qr-code").firstChild) {
    try {
      const qr = qrcode(0, "M");
      qr.addData(location.href.split("#")[0]);
      qr.make();
      $("#qr-code").innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0 });
    } catch { /* bibliothèque QR indisponible */ }
  }
  box.querySelector("p").innerHTML = current?.own
    ? "<strong>Ouvrez sur votre téléphone</strong>Cet objet est enregistré sur cet ordinateur : importez aussi le fichier .glb sur le téléphone pour le voir en réalité augmentée."
    : "<strong>Ouvrez sur votre téléphone</strong>La réalité augmentée fonctionne sur iPhone (Safari) et Android (Chrome). Scannez ce code avec l'appareil photo.";
  box.classList.add("is-visible");
}
viewer.addEventListener("load", updateQr);

// ---------- Cotes ----------
$("#dims-toggle").addEventListener("click", (e) => {
  const on = e.currentTarget.getAttribute("aria-pressed") !== "true";
  e.currentTarget.setAttribute("aria-pressed", String(on));
  viewer.classList.toggle("show-dims", on);
});
viewer.classList.add("show-dims");

// ---------- Réglages d'un objet scanné ----------
$("#tool-name").addEventListener("change", async (e) => {
  if (!current?.own) return;
  current.item.name = e.target.value.trim() || "Mon objet";
  $("#obj-name").textContent = current.item.name;
  await store.put(current.item);
  renderCards();
});

async function applyHeight() {
  if (!current?.own || !measuredCm) return;
  const target = parseFloat(String($("#tool-height").value).replace(",", "."));
  if (!(target > 0)) return;
  const item = current.item;
  item.scale = (item.scale || 1) * (target / measuredCm.h);
  viewer.setAttribute("scale", `${item.scale} ${item.scale} ${item.scale}`);
  await store.put(item);
  await viewer.updateComplete;
  await viewer.updateFraming?.(); // recadre la vue sur la nouvelle taille
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  measure();
  $("#obj-sub").textContent = "Taille corrigée ✓";
  $("#tool-height").value = "";
}
$("#tool-apply").addEventListener("click", applyHeight);
$("#tool-height").addEventListener("keydown", (e) => { if (e.key === "Enter") applyHeight(); });

document.querySelectorAll("#tool-placement button").forEach((b) => b.addEventListener("click", async () => {
  if (!current?.own) return;
  current.item.placement = b.dataset.v;
  await store.put(current.item);
  select(current.item, true);
}));

$("#tool-delete").addEventListener("click", async () => {
  if (!current?.own) return;
  if (!confirm(`Supprimer « ${current.item.name} » de cet appareil ?`)) return;
  const id = current.item.id;
  await store.del(id);
  if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
  ownObjects = ownObjects.filter((o) => o.id !== id);
  select(CATALOG[0], false);
});

// ---------- Import d'un scan ----------
const dialog = $("#scan-dialog");
function openScan() {
  $("#scan-error").textContent = "";
  dialog.showModal();
}
$("#scan-close").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
$("#scan-import").addEventListener("click", () => $("#scan-file").click());

$("#scan-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (String.fromCharCode(...head) !== "glTF") {
    $("#scan-error").textContent = "Ce fichier n'est pas un .glb. Dans l'appli de scan, choisissez l'export « GLB ».";
    return;
  }
  const item = {
    id: (crypto.randomUUID && crypto.randomUUID()) || String(Date.now()),
    name: file.name.replace(/\.glb$/i, "").slice(0, 40) || "Mon objet",
    blob: file,
    scale: 1,
    placement: "floor",
    created: Date.now(),
  };
  try {
    await store.put(item);
  } catch {
    $("#scan-error").textContent = "Pas assez de place pour enregistrer ce fichier sur l'appareil. Il est affiché mais ne sera pas gardé.";
  }
  ownObjects.push(item);
  dialog.close();
  select(item, true);
  $(".stage").scrollIntoView({ behavior: "smooth", block: "start" });
});

// ---------- Démarrage ----------
// Lien direct depuis la page d'accueil : ?objet=<id>&variante=<n>
const params = new URLSearchParams(location.search);
const linked = CATALOG.find((c) => c.id === params.get("objet"));
if (linked) {
  const v = Number(params.get("variante"));
  if (Number.isInteger(v) && v >= 0 && v < linked.variants.length) linked.variant = v;
  select(linked, false);
} else {
  select(ownObjects.at(-1) ? ownObjects.at(-1) : CATALOG[0], !!ownObjects.length);
}
