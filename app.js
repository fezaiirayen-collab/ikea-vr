// Zarkech3D — appli mobile : catalogue, fiche produit en 3D à 360°, « Voir chez moi » en
// réalité augmentée à taille réelle, favoris, panier, et objets scannés par l'utilisateur
// (fichiers .glb gardés sur le téléphone avec IndexedDB).

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const viewer = $("#viewer");
await customElements.whenDefined("model-viewer"); // le composant vient d'un CDN

// ---------- Catalogue ----------
// price : en dinars (DT). null = « Prix sur demande ». Les modèles sont en mètres = taille réelle.
// placement : "floor" (sol ou table) ou "wall" (mur).
const CATEGORIES = [
  { id: "all", label: "Tout" },
  { id: "tables", label: "Tables" },
  { id: "assises", label: "Assises" },
  { id: "rangement", label: "Rangement" },
  { id: "deco", label: "Déco" },
  { id: "hightech", label: "High-tech" },
];

const CATALOG = [
  {
    id: "table-carthage", cat: "tables", name: "Table Carthage", kind: "Table d'appoint", sub: "Blanc laqué",
    price: null, placement: "floor", poster: "models/table-carthage.webp",
    variantLabel: "Format", variants: [{ label: "55 × 55", src: "models/table-carthage.glb" }],
  },
  {
    id: "tabouret-medina", cat: "assises", name: "Tabouret Medina", kind: "Tabouret de bar", sub: "Noir",
    price: null, placement: "floor", poster: "models/tabouret-medina.webp",
    variantLabel: "Format", variants: [{ label: "Unique", src: "models/tabouret-medina.glb" }],
  },
  {
    id: "escabeau-sidi-bou", cat: "assises", name: "Escabeau Sidi Bou", kind: "Escabeau", sub: "Noir",
    price: null, placement: "floor", poster: "models/escabeau-sidi-bou.webp",
    variantLabel: "Modèle", variants: [
      { label: "Modèle 1", src: "models/escabeau-sidi-bou.glb" },
      { label: "Modèle 2", src: "models/escabeau-sidi-bou-2.glb" },
    ],
  },
  {
    id: "caisson-jasmin", cat: "rangement", name: "Caisson Jasmin", kind: "Caisson", sub: "Blanc",
    price: null, placement: "floor", poster: "models/caisson-jasmin.webp",
    variantLabel: "Format", variants: [{ label: "35 × 25 × 35", src: "models/caisson-jasmin.glb" }],
  },
  {
    id: "commode-jasmin", cat: "rangement", name: "Commode Jasmin", kind: "Caisson 2 tiroirs", sub: "Blanc",
    price: null, placement: "floor", poster: "models/commode-jasmin.webp",
    variantLabel: "Format", variants: [{ label: "70 × 35 × 35", src: "models/commode-jasmin.glb" }],
  },
  {
    id: "ordinateur-asus-tuf", cat: "hightech", name: "ASUS TUF Gaming", kind: "Ordinateur portable", sub: "Écran 15,6 pouces",
    price: null, placement: "floor", poster: "models/ordinateur-asus-tuf.webp",
    variantLabel: "Format", variants: [{ label: "15,6 pouces", src: "models/ordinateur-asus-tuf.glb" }],
  },
  {
    id: "tableau-joconde", cat: "deco", name: "Tableau La Joconde", kind: "Tableau encadré", sub: "Cadre doré",
    price: null, placement: "wall", poster: "models/tableau-joconde.webp", defaultVariant: 2,
    variantLabel: "Taille", variants: [
      { label: "S", src: "models/tableau-joconde-s.glb" },
      { label: "M", src: "models/tableau-joconde-m.glb" },
      { label: "L", src: "models/tableau-joconde-l.glb" },
    ],
  },
];
const byId = (id) => CATALOG.find((c) => c.id === id);

// ---------- Petites aides ----------
const fmtCm = (cm) => (cm < 10 ? cm.toFixed(1).replace(".", ",") : String(Math.round(cm)));
const fmtPrice = (p) => (p == null ? "Prix sur demande" : `${p.toLocaleString("fr-FR")} DT`);
const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage plein ou bloqué */ } };
const icon = {
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
};

let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
}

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
      const r = indexedDB.open("zarkech3d", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("objects", { keyPath: "id" });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
      setTimeout(() => rej(new Error("IndexedDB ne répond pas")), 2500); // l'appli ne doit jamais rester bloquée
    });
    db.onversionchange = () => db.close();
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
let scans = await store.all();
const blobUrls = new Map();
const urlFor = (o) => {
  if (!blobUrls.has(o.id)) blobUrls.set(o.id, URL.createObjectURL(o.blob));
  return blobUrls.get(o.id);
};

// ---------- État ----------
let favs = new Set(load("zk-favs", []));
let cart = load("zk-cart", []); // [{ id, v, qty }]
let reception = load("zk-reception", "delivery");
let category = "all";
let query = "";
let current = null; // { own, item, v }
let measured = null; // { w, h, d } en cm, échelle comprise

const variantOf = (item, v) => item.variants[Math.min(Math.max(v ?? item.defaultVariant ?? 0, 0), item.variants.length - 1)];

// ---------- Cartes produits ----------
function productCard(item, { addable = true } = {}) {
  const wrap = document.createElement("div");
  wrap.className = "card";
  const a = document.createElement("a");
  a.href = `#/p/${item.id}`;
  a.style.textDecoration = "none";
  a.innerHTML = `<div class="thumb"></div><strong></strong><div class="meta"></div>`;
  $(".thumb", a).style.backgroundImage = `url("${item.poster}")`;
  $("strong", a).textContent = item.name;
  $(".meta", a).textContent = fmtPrice(item.price);
  wrap.append(a);
  if (addable) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "add";
    b.setAttribute("aria-label", `Ajouter ${item.name} au panier`);
    b.innerHTML = icon.plus;
    b.addEventListener("click", () => addToCart(item.id, item.defaultVariant ?? 0));
    wrap.append(b);
  }
  return wrap;
}

function scanCard(o) {
  const a = document.createElement("a");
  a.className = "card";
  a.href = `#/scan/${o.id}`;
  a.style.textDecoration = "none";
  a.innerHTML = `<div class="thumb"></div><strong></strong><div class="meta">Mon scan</div>`;
  const t = $(".thumb", a);
  if (o.thumb) t.style.backgroundImage = `url("${o.thumb}")`;
  else { t.classList.add("icon"); t.textContent = "◈"; }
  $("strong", a).textContent = o.name;
  return a;
}

// ---------- Accueil ----------
function renderChips() {
  const box = $("#chips");
  box.innerHTML = "";
  CATEGORIES.forEach((c) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.role = "tab";
    b.textContent = c.label;
    b.setAttribute("aria-selected", String(c.id === category));
    b.addEventListener("click", () => { category = c.id; renderChips(); renderHome(); });
    box.append(b);
  });
}

function renderHome() {
  const q = norm(query.trim());
  const list = CATALOG.filter((c) =>
    (category === "all" || c.cat === category) &&
    (!q || norm(`${c.name} ${c.kind} ${c.sub}`).includes(q)));
  const grid = $("#grid");
  grid.innerHTML = "";
  list.forEach((c) => grid.append(productCard(c)));
  $("#grid-empty").hidden = list.length > 0;
  $("#grid-title").textContent = category === "all" && !q ? "Nouveautés" : (CATEGORIES.find((c) => c.id === category)?.label || "Résultats");
  if (q) $("#grid-title").textContent = "Résultats";
  $("#grid-count").textContent = `${list.length} produit${list.length > 1 ? "s" : ""}`;
}
$("#search").addEventListener("input", (e) => { query = e.target.value; renderHome(); });

// ---------- Fiche produit ----------
function openProduct(item, own, v) {
  const placement = item.placement || "floor";
  const scale = own ? item.scale || 1 : 1;
  current = { item, own, v: own ? 0 : item.variants.indexOf(variantOf(item, v)) };
  measured = null;

  $("#loading").hidden = false;
  ["#dim-w", "#dim-d", "#dim-h"].forEach((s) => ($(s).textContent = "—"));
  viewer.setAttribute("ar-placement", placement);
  // Android : Scene Viewer (appli Google) est le plus fiable, mais il lui faut une URL publique.
  // Les objets scannés n'en ont pas : WebXR (Android) et Quick Look (iPhone).
  viewer.setAttribute("ar-modes", own ? "webxr quick-look" : "scene-viewer webxr quick-look");
  viewer.setAttribute("scale", `${scale} ${scale} ${scale}`);
  viewer.cameraOrbit = placement === "wall" ? "0deg 90deg auto" : "35deg 70deg auto";
  viewer.cameraTarget = "auto auto auto";
  if (own) viewer.removeAttribute("poster");
  else viewer.setAttribute("poster", item.poster);
  const src = own ? urlFor(item) : item.variants[current.v].src;
  if (viewer.getAttribute("src") !== src) viewer.setAttribute("src", src);
  else { $("#loading").hidden = true; measure(); }
  viewer.resetTurntableRotation?.();
  viewer.jumpCameraToGoal?.();

  $("#ar-hint-search").textContent = placement === "wall"
    ? "Visez un mur bien éclairé, puis touchez-le pour y poser l'objet"
    : "Bougez doucement le téléphone vers le sol…";

  $("#p-kind").textContent = own ? "Mon objet scanné" : item.kind;
  $("#p-name").textContent = item.name;
  $("#p-sub").textContent = own ? "Importé depuis une appli de scan" : item.sub;
  $("#p-price").hidden = own;
  $("#p-price").textContent = own ? "" : fmtPrice(item.price);

  const vbox = $("#variants-box");
  vbox.hidden = own || item.variants.length < 2;
  if (!vbox.hidden) {
    $("#variants-label").innerHTML = `${item.variantLabel} : <strong></strong>`;
    $("#variants-label strong").textContent = item.variants[current.v].label;
    const box = $("#variants");
    box.innerHTML = "";
    item.variants.forEach((variant, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "variant";
      b.setAttribute("aria-pressed", String(i === current.v));
      b.innerHTML = `<strong></strong><span data-i="${i}"></span>`;
      $("strong", b).textContent = variant.label;
      b.addEventListener("click", () => {
        history.replaceState(history.state, "", `#/p/${item.id}/${i}`); // pas de nouvelle entrée d'historique
        route();
      });
      box.append(b);
    });
  }

  $("#fav").hidden = own;
  $("#fav").setAttribute("aria-pressed", String(!own && favs.has(item.id)));
  $("#add-btn").hidden = own;
  $("#delivery").hidden = own;
  $("#tools").hidden = !own;
  if (own) {
    $("#tool-name").value = item.name;
    $("#tool-height").value = "";
    $$("#tool-placement button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === placement)));
  }
}

function measure() {
  if (!current) return;
  const size = viewer.getDimensions(); // mètres, échelle comprise
  const c = viewer.getBoundingBoxCenter();
  const w = size.x * 100, h = size.y * 100, d = size.z * 100;
  measured = { w, h, d };
  $("#dim-w").textContent = `${fmtCm(w)} cm`;
  $("#dim-d").textContent = `${fmtCm(d)} cm`;
  $("#dim-h").textContent = `${fmtCm(h)} cm`;
  if (!current.own) $("#p-sub").textContent = `${current.item.sub} · ${fmtCm(w)} × ${fmtCm(d)} × ${fmtCm(h)} cm`;

  // Cotes sur le modèle : positions dans le repère du modèle (avant mise à l'échelle)
  const s = current.own ? current.item.scale || 1 : 1;
  const hx = size.x / 2 / s, hy = size.y / 2 / s, hz = size.z / 2 / s;
  const cx = c.x / s, cy = c.y / s, cz = c.z / s;
  const wall = (current.item.placement || "floor") === "wall";
  viewer.updateHotspot({ name: "hotspot-w", position: `${cx}m ${cy - hy}m ${cz + hz}m` });
  viewer.updateHotspot({ name: "hotspot-h", position: `${cx + hx}m ${cy}m ${cz + hz}m` });
  viewer.updateHotspot({ name: "hotspot-d", position: `${cx + hx}m ${cy - hy}m ${cz}m` });
  $('[slot="hotspot-w"]', viewer).textContent = `↔ ${fmtCm(w)} cm`;
  $('[slot="hotspot-h"]', viewer).textContent = `↕ ${fmtCm(h)} cm`;
  const dEl = $('[slot="hotspot-d"]', viewer);
  dEl.textContent = `⤢ ${fmtCm(d)} cm`;
  dEl.style.visibility = wall ? "hidden" : "";

  const span = $(`#variants [data-i="${current.v}"]`);
  if (span && !current.own) span.textContent = `${fmtCm(w)} × ${fmtCm(h)} cm`;

  // Scan sans échelle fiable : on invite à corriger
  if (current.own && (h > 400 || h < 2)) {
    $("#p-sub").textContent = "La taille semble fausse : entrez la vraie hauteur ci-dessous.";
  }
}

viewer.addEventListener("load", () => {
  $("#loading").hidden = true;
  measure();
  if (current?.own && !current.item.thumb) saveThumb(current.item);
});
viewer.addEventListener("error", () => {
  $("#loading").hidden = true;
  $("#p-sub").textContent = "Impossible de lire ce modèle 3D.";
});

async function saveThumb(item) {
  try {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const bmp = await createImageBitmap(await viewer.toBlob({ mimeType: "image/png" }));
    const c = document.createElement("canvas");
    const k = 320 / Math.max(bmp.width, bmp.height);
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#e3f1f6";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    item.thumb = c.toDataURL("image/jpeg", 0.82);
    await store.put(item);
  } catch { /* vignette facultative */ }
}

$("#back").addEventListener("click", () => {
  if (history.state?.inApp) history.back();
  else location.hash = "#/";
});

$("#fav").addEventListener("click", () => {
  if (!current || current.own) return;
  const id = current.item.id;
  if (favs.has(id)) { favs.delete(id); toast("Retiré des favoris"); }
  else { favs.add(id); toast("Ajouté aux favoris"); }
  save("zk-favs", [...favs]);
  $("#fav").setAttribute("aria-pressed", String(favs.has(id)));
});

$("#dims-toggle").addEventListener("click", (e) => {
  const on = e.currentTarget.getAttribute("aria-pressed") !== "true";
  e.currentTarget.setAttribute("aria-pressed", String(on));
  viewer.classList.toggle("show-dims", on);
});

$("#add-btn").addEventListener("click", () => current && !current.own && addToCart(current.item.id, current.v));

// ---------- Réalité augmentée ----------
let arAsked = 0; // l'échec n'est signalé que juste après un appui sur « Voir chez moi »
$("#ar-btn").addEventListener("click", () => {
  if (viewer.canActivateAR) { arAsked = Date.now(); viewer.activateAR(); return; }
  const box = $("#qr-code");
  box.innerHTML = "";
  try {
    const qr = qrcode(0, "M");
    qr.addData(location.href);
    qr.make();
    box.innerHTML = qr.createSvgTag({ cellSize: 5, margin: 0 });
  } catch { box.textContent = location.href; }
  $("#qr-dialog").showModal();
});

viewer.addEventListener("ar-status", (e) => {
  if (e.detail.status === "failed" && Date.now() - arAsked < 60000) {
    arAsked = 0;
    alert("La réalité augmentée n'a pas pu démarrer. Sur Android, installez « Google Play Services for AR » ; sur iPhone, ouvrez la page dans Safari.");
  }
});

// ---------- Réglages d'un objet scanné ----------
$("#tool-name").addEventListener("change", async (e) => {
  if (!current?.own) return;
  current.item.name = e.target.value.trim() || "Mon objet";
  $("#p-name").textContent = current.item.name;
  await store.put(current.item);
});

async function applyHeight() {
  if (!current?.own || !measured) return;
  const target = parseFloat(String($("#tool-height").value).replace(",", "."));
  if (!(target > 0)) return;
  const item = current.item;
  item.scale = (item.scale || 1) * (target / measured.h);
  viewer.setAttribute("scale", `${item.scale} ${item.scale} ${item.scale}`);
  await store.put(item);
  await viewer.updateComplete;
  await viewer.updateFraming?.();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  measure();
  $("#tool-height").value = "";
  toast("Taille corrigée");
}
$("#tool-apply").addEventListener("click", applyHeight);
$("#tool-height").addEventListener("keydown", (e) => { if (e.key === "Enter") applyHeight(); });

$$("#tool-placement button").forEach((b) => b.addEventListener("click", async () => {
  if (!current?.own) return;
  current.item.placement = b.dataset.v;
  await store.put(current.item);
  openProduct(current.item, true);
}));

$("#tool-delete").addEventListener("click", async () => {
  if (!current?.own) return;
  if (!confirm(`Supprimer « ${current.item.name} » de ce téléphone ?`)) return;
  const id = current.item.id;
  await store.del(id);
  if (blobUrls.has(id)) { URL.revokeObjectURL(blobUrls.get(id)); blobUrls.delete(id); }
  scans = scans.filter((o) => o.id !== id);
  current = null;
  viewer.removeAttribute("src");
  location.replace("#/profil");
});

// ---------- Import d'un scan ----------
$("#scan-open").addEventListener("click", () => { $("#scan-error").textContent = ""; $("#scan-dialog").showModal(); });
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
    blob: file, scale: 1, placement: "floor", created: Date.now(),
  };
  try { await store.put(item); }
  catch { toast("Pas assez de place : l'objet ne sera pas gardé"); }
  scans.push(item);
  $("#scan-dialog").close();
  location.hash = `#/scan/${item.id}`;
});

// ---------- Favoris ----------
function renderFavs() {
  const list = CATALOG.filter((c) => favs.has(c.id));
  const grid = $("#fav-grid");
  grid.innerHTML = "";
  list.forEach((c) => grid.append(productCard(c)));
  $("#fav-empty").hidden = list.length > 0;
}

// ---------- Panier ----------
function addToCart(id, v) {
  const line = cart.find((l) => l.id === id && l.v === v);
  if (line) line.qty += 1;
  else cart.push({ id, v, qty: 1 });
  saveCart();
  toast(`${byId(id).name} ajouté au panier`);
}

function saveCart() {
  cart = cart.filter((l) => byId(l.id) && l.qty > 0);
  save("zk-cart", cart);
  const n = cart.reduce((s, l) => s + l.qty, 0);
  $("#cart-badge").hidden = n === 0;
  $("#cart-badge").textContent = n;
}

function cartTotal() {
  if (cart.some((l) => byId(l.id).price == null)) return null;
  return cart.reduce((s, l) => s + byId(l.id).price * l.qty, 0);
}

function renderCart() {
  const list = $("#cart-list");
  list.innerHTML = "";
  cart.forEach((l) => {
    const item = byId(l.id);
    const li = document.createElement("li");
    li.innerHTML = `
      <a class="thumb" href="#/p/${item.id}/${l.v}" aria-hidden="true" tabindex="-1"></a>
      <a href="#/p/${item.id}/${l.v}"><strong></strong><small></small><div class="price"></div></a>
      <div class="stepper"><button type="button" data-d="-1" aria-label="Retirer un">−</button><span></span><button type="button" data-d="1" aria-label="Ajouter un">+</button></div>`;
    $(".thumb", li).style.backgroundImage = `url("${item.poster}")`;
    $("strong", li).textContent = item.name;
    $("small", li).textContent = item.variants.length > 1 ? `${item.sub} · ${item.variants[l.v].label}` : item.sub;
    $(".price", li).textContent = fmtPrice(item.price);
    $(".stepper span", li).textContent = l.qty;
    $$(".stepper button", li).forEach((b) => b.addEventListener("click", () => {
      l.qty += Number(b.dataset.d);
      saveCart();
      renderCart();
    }));
    list.append(li);
  });
  const n = cart.reduce((s, l) => s + l.qty, 0);
  $("#cart-count").textContent = n ? `(${n})` : "";
  $("#cart-empty").hidden = cart.length > 0;
  $("#cart-footer").hidden = cart.length === 0;
  $$("#reception button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === reception)));
  const total = cartTotal();
  $("#subtotal").textContent = total == null ? "Sur demande" : fmtPrice(total);
  $("#total").textContent = total == null ? "Sur demande" : fmtPrice(total);
}

$$("#reception button").forEach((b) => b.addEventListener("click", () => {
  reception = b.dataset.v;
  save("zk-reception", reception);
  renderCart();
}));

$("#order-btn").addEventListener("click", () => {
  const ul = $("#order-lines");
  ul.innerHTML = "";
  cart.forEach((l) => {
    const item = byId(l.id);
    const li = document.createElement("li");
    li.innerHTML = "<strong></strong><span></span>";
    $("strong", li).textContent = `${l.qty} × ${item.name}${item.variants.length > 1 ? ` (${item.variants[l.v].label})` : ""}`;
    $("span", li).textContent = fmtPrice(item.price == null ? null : item.price * l.qty);
    ul.append(li);
  });
  $("#order-mode").textContent = reception === "pickup" ? "Retrait à l'atelier (gratuit)" : "Livraison à domicile";
  $("#order-dialog").showModal();
});

// ---------- Profil ----------
function renderProfile() {
  const grid = $("#scan-grid");
  grid.innerHTML = "";
  scans.forEach((o) => grid.append(scanCard(o)));
  $("#scan-empty").textContent = scans.length
    ? "Vos scans restent enregistrés sur ce téléphone."
    : "Aucun objet scanné pour l'instant. Vos scans restent enregistrés sur ce téléphone.";
}
$("#credits-open").addEventListener("click", () => $("#credits-dialog").showModal());

// ---------- Fenêtres ----------
$$("dialog").forEach((d) => {
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  $$("[data-close]", d).forEach((b) => b.addEventListener("click", () => d.close()));
});

// ---------- Navigation ----------
let lastView = "";
function show(screen, tab, view = screen) {
  $$(".screen").forEach((s) => (s.hidden = s.dataset.screen !== screen));
  $$(".tabbar a").forEach((a) => a.classList.toggle("is-active", a.dataset.tab === tab));
  if (view !== lastView) window.scrollTo(0, 0); // un changement de variante garde la position
  lastView = view;
}

function route() {
  const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  const [page, id, v] = parts;
  if (page === "p" && byId(id)) {
    show("product", "home", `p/${id}`);
    openProduct(byId(id), false, v === undefined ? undefined : Number(v));
    return;
  }
  if (page === "scan") {
    const o = scans.find((s) => s.id === id);
    if (o) { show("product", "profile", `scan/${id}`); openProduct(o, true); return; }
  }
  if (page === "favoris") { renderFavs(); show("favs", "favs"); return; }
  if (page === "panier") { renderCart(); show("cart", "cart"); return; }
  if (page === "profil") { renderProfile(); show("profile", "profile"); return; }
  renderHome();
  show("home", "home");
}

// Marque les pages ouvertes depuis l'appli, pour que « Retour » revienne à la page d'avant.
window.addEventListener("hashchange", () => {
  if (!history.state?.inApp) history.replaceState({ inApp: true }, "");
  route();
});

renderChips();
saveCart();
route();
