// Mode simple « Essayer sur mon mur »
// 1. On prend le mur en photo (caméra du téléphone ou photo existante).
// 2. Le tableau s'affiche dessus : on le déplace du doigt, on règle la taille
//    au curseur ou en pinçant, on choisit S / M / L.
// 3. Optionnel : on cale un cadre pointillé sur une feuille A4 visible sur la
//    photo, ce qui donne l'échelle réelle (pixels par centimètre).
// Toute la mise à l'échelle passe par une seule valeur : pxPerCm.

const A4 = { w: 21, h: 29.7 };
const ZOOM_RANGE = 6; // le curseur va de 1/6 à 6 fois la taille par défaut

const $ = (s) => document.querySelector(s);
const wall = $("#wall");
const stage = $("#wall-stage");
const video = $("#wall-video");
const canvas = $("#wall-canvas");
const artEl = $("#wall-art");
const artImg = $("#wall-img");
const tagEl = $("#wall-tag");
const a4El = $("#wall-a4");
const msgEl = $("#wall-msg");
const zoomInput = $("#wall-zoom");
const a4ZoomInput = $("#wall-a4-zoom");
const chipsEl = $("#wall-sizes");
const mainSizes = [...document.querySelectorAll(".size")];

const state = {
  step: "capture",
  stream: null,
  source: null,        // image du mur (canvas ou <img>)
  fit: "cover",        // cover = comme l'aperçu caméra, contain = photo importée entière
  pxPerCm: 1,
  calibratedPx: null,  // pxPerCm validé avec la feuille A4
  art: { x: 0, y: 0 },
  a4: { x: 0, y: 0, px: 1 },
};

const MESSAGES = {
  capture: "Visez votre mur, puis appuyez sur le bouton blanc",
  noCamera: "Caméra indisponible : choisissez une photo de votre mur",
  place: "Glissez pour déplacer · Touchez pour poser ici · Pincez pour la taille",
  calibrate: "Placez le cadre pointillé sur la feuille A4 de la photo et ajustez sa taille",
};

// ---------- Tailles ----------
function currentSize() {
  const btn = mainSizes.find((b) => b.classList.contains("is-selected")) || mainSizes[mainSizes.length - 1];
  return { w: +btn.dataset.w, h: +btn.dataset.h, label: btn.dataset.dims, btn };
}

function buildChips() {
  chipsEl.innerHTML = "";
  mainSizes.forEach((b) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.innerHTML = b.innerHTML;
    chip.addEventListener("click", () => {
      b.click(); // synchronise la page principale (prix, modèle 3D)
      render();
    });
    chipsEl.appendChild(chip);
  });
}

function syncChips() {
  [...chipsEl.children].forEach((c, i) => c.classList.toggle("is-selected", mainSizes[i].classList.contains("is-selected")));
}

// ---------- Géométrie ----------
const stageW = () => stage.clientWidth;
const stageH = () => stage.clientHeight;
const basePx = () => (Math.min(stageW(), stageH() * 0.75) * 0.45) / 76.71; // taille L par défaut ≈ 45 % de l'écran

function toSlider(px) {
  const t = Math.log(px / basePx()) / Math.log(ZOOM_RANGE); // -1..1
  return Math.round(((t + 1) / 2) * 1000);
}
function fromSlider(v) {
  return basePx() * Math.pow(ZOOM_RANGE, (v / 1000) * 2 - 1);
}
function clampPx(px) {
  const b = basePx();
  return Math.min(b * ZOOM_RANGE, Math.max(b / ZOOM_RANGE, px));
}
function clampPos(p) {
  p.x = Math.min(stageW(), Math.max(0, p.x));
  p.y = Math.min(stageH(), Math.max(0, p.y));
}

function isRealSize() {
  return state.calibratedPx && Math.abs(state.pxPerCm / state.calibratedPx - 1) < 0.005;
}

function render() {
  const size = currentSize();
  const w = size.w * state.pxPerCm;
  const h = size.h * state.pxPerCm;
  artEl.style.width = `${w}px`;
  artEl.style.height = `${h}px`;
  artEl.style.transform = `translate(${state.art.x - w / 2}px, ${state.art.y - h / 2}px)`;
  const real = isRealSize();
  tagEl.textContent = real ? `${size.label} · taille réelle ✓` : size.label;
  tagEl.classList.toggle("is-real", !!real);
  zoomInput.value = toSlider(state.pxPerCm);

  const aw = A4.w * state.a4.px;
  const ah = A4.h * state.a4.px;
  a4El.style.width = `${aw}px`;
  a4El.style.height = `${ah}px`;
  a4El.style.transform = `translate(${state.a4.x - aw / 2}px, ${state.a4.y - ah / 2}px)`;
  a4ZoomInput.value = toSlider(state.a4.px);

  syncChips();
}

// ---------- Photo du mur ----------
function drawBackdrop() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = stageW(), H = stageH();
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const src = state.source;
  if (!src) return;
  const sw = src.naturalWidth || src.width;
  const sh = src.naturalHeight || src.height;
  const scale = (state.fit === "cover" ? Math.max : Math.min)(canvas.width / sw, canvas.height / sh);
  const dw = sw * scale, dh = sh * scale;
  ctx.drawImage(src, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
}

async function startCamera() {
  wall.classList.remove("no-camera");
  setMessage(MESSAGES.capture);
  if (!navigator.mediaDevices?.getUserMedia) return cameraFailed();
  try {
    state.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      audio: false,
    });
    if (!wall.classList.contains("is-open")) return stopCamera(); // fermé entre-temps
    video.srcObject = state.stream;
    await video.play();
  } catch (e) {
    cameraFailed();
  }
}

function cameraFailed() {
  stopCamera();
  wall.classList.add("no-camera");
  setMessage(MESSAGES.noCamera);
}

function stopCamera() {
  state.stream?.getTracks().forEach((t) => t.stop());
  state.stream = null;
  video.srcObject = null;
}

function takePhoto() {
  if (!video.videoWidth) return;
  const c = document.createElement("canvas");
  c.width = video.videoWidth;
  c.height = video.videoHeight;
  c.getContext("2d").drawImage(video, 0, 0);
  usePhoto(c, "cover");
}

function loadFile(file) {
  if (!file) return;
  const img = new Image();
  img.onload = () => {
    usePhoto(img, "contain");
    URL.revokeObjectURL(img.src);
  };
  img.src = URL.createObjectURL(file);
}

function usePhoto(source, fit) {
  stopCamera();
  state.source = source;
  state.fit = fit;
  state.calibratedPx = null; // l'échelle dépend de chaque photo
  state.pxPerCm = basePx();
  state.art = { x: stageW() / 2, y: stageH() * 0.42 };
  drawBackdrop();
  setStep("place");
}

// ---------- Étapes ----------
function setMessage(text) { msgEl.textContent = text; }

function setStep(step) {
  state.step = step;
  wall.dataset.step = step;
  if (step === "place") setMessage(MESSAGES.place);
  if (step === "calibrate") setMessage(MESSAGES.calibrate);
  render();
}

function open() {
  buildChips();
  wall.classList.add("is-open");
  document.documentElement.style.overflow = "hidden";
  history.pushState({ wall: true }, "");
  state.source = null;
  setStep("capture");
  startCamera();
}

function close({ fromHistory = false } = {}) {
  if (!wall.classList.contains("is-open")) return;
  stopCamera();
  wall.classList.remove("is-open");
  document.documentElement.style.overflow = "";
  if (!fromHistory && history.state?.wall) history.back();
}

// ---------- Gestes : glisser, toucher, pincer ----------
const pointers = new Map();
let gesture = null;

function target() {
  return state.step === "calibrate" ? state.a4 : state.art;
}
function getScale() {
  return state.step === "calibrate" ? state.a4.px : state.pxPerCm;
}
function setScale(px) {
  px = clampPx(px);
  if (state.step === "calibrate") state.a4.px = px;
  else state.pxPerCm = px;
}

function startGesture() {
  const pts = [...pointers.values()];
  const t = target();
  if (pts.length === 1) {
    gesture = { type: "drag", sx: pts[0].x, sy: pts[0].y, ox: t.x, oy: t.y, moved: false };
  } else if (pts.length >= 2) {
    gesture = { type: "pinch", dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1, scale: getScale() };
  }
}

stage.addEventListener("pointerdown", (e) => {
  if (state.step === "capture") return;
  stage.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const wasPinch = gesture?.type === "pinch";
  startGesture();
  if (wasPinch || pointers.size > 1) gesture.moved = true;
});

stage.addEventListener("pointermove", (e) => {
  if (!pointers.has(e.pointerId) || !gesture) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const pts = [...pointers.values()];
  const t = target();
  if (gesture.type === "drag") {
    const dx = pts[0].x - gesture.sx;
    const dy = pts[0].y - gesture.sy;
    if (Math.abs(dx) + Math.abs(dy) > 6) gesture.moved = true;
    if (gesture.moved) {
      t.x = gesture.ox + dx;
      t.y = gesture.oy + dy;
      clampPos(t);
    }
  } else if (pts.length >= 2) {
    const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    setScale(gesture.scale * (d / gesture.dist));
  }
  render();
});

function endPointer(e) {
  if (!pointers.has(e.pointerId)) return;
  const rect = stage.getBoundingClientRect();
  const wasTap = gesture?.type === "drag" && !gesture.moved && pointers.size === 1;
  pointers.delete(e.pointerId);
  if (wasTap && e.type === "pointerup") {
    // Toucher = poser le tableau à cet endroit
    const t = target();
    t.x = e.clientX - rect.left;
    t.y = e.clientY - rect.top;
    clampPos(t);
    render();
  }
  if (pointers.size) {
    startGesture();
    gesture.moved = true; // fin de pincement : pas de « toucher » parasite
  } else {
    gesture = null;
  }
}
stage.addEventListener("pointerup", endPointer);
stage.addEventListener("pointercancel", endPointer);

stage.addEventListener("wheel", (e) => {
  if (state.step === "capture") return;
  e.preventDefault();
  setScale(getScale() * Math.exp(-e.deltaY * 0.0015));
  render();
}, { passive: false });

// ---------- Boutons ----------
$("#try-wall").addEventListener("click", open);
$("#wall-close").addEventListener("click", () => close());
window.addEventListener("popstate", () => close({ fromHistory: true }));
$("#wall-shoot").addEventListener("click", takePhoto);
$("#wall-file").addEventListener("change", (e) => {
  loadFile(e.target.files[0]);
  e.target.value = "";
});
$("#wall-retake").addEventListener("click", () => {
  state.source = null;
  setStep("capture");
  startCamera();
});

zoomInput.addEventListener("input", () => {
  state.pxPerCm = fromSlider(+zoomInput.value);
  render();
});
a4ZoomInput.addEventListener("input", () => {
  state.a4.px = fromSlider(+a4ZoomInput.value);
  render();
});

$("#wall-calib").addEventListener("click", () => {
  state.a4 = { x: state.art.x, y: state.art.y, px: state.calibratedPx || state.pxPerCm };
  clampPos(state.a4);
  setStep("calibrate");
});
$("#wall-calib-cancel").addEventListener("click", () => setStep("place"));
$("#wall-calib-ok").addEventListener("click", () => {
  state.calibratedPx = state.a4.px;
  state.pxPerCm = state.a4.px;
  setStep("place");
});

$("#wall-save").addEventListener("click", async () => {
  drawBackdrop();
  const dpr = canvas.width / stageW();
  const out = document.createElement("canvas");
  out.width = canvas.width;
  out.height = canvas.height;
  const ctx = out.getContext("2d");
  ctx.drawImage(canvas, 0, 0);
  const size = currentSize();
  const w = size.w * state.pxPerCm * dpr;
  const h = size.h * state.pxPerCm * dpr;
  ctx.shadowColor = "rgba(0,0,0,.5)";
  ctx.shadowBlur = 16 * dpr;
  ctx.shadowOffsetY = 12 * dpr;
  ctx.drawImage(artImg, state.art.x * dpr - w / 2, state.art.y * dpr - h / 2, w, h);

  const blob = await new Promise((r) => out.toBlob(r, "image/jpeg", 0.92));
  const file = new File([blob], "joconde-sur-mon-mur.jpg", { type: "image/jpeg" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: "La Joconde sur mon mur" }); return; }
    catch (e) { if (e.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});

window.addEventListener("resize", () => {
  if (!wall.classList.contains("is-open")) return;
  if (state.source) drawBackdrop();
  clampPos(state.art);
  clampPos(state.a4);
  render();
});
