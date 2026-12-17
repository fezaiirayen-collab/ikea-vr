import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";
import { OrbitControls } from "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js";
import { VRButton } from "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/webxr/VRButton.js";

const models = [
  { id: "lack", name: "LACK", subtitle: "Table d’appoint · blanc", description: "Table d’appoint 55 × 55 cm", image: "Dataset/LACK_30449908_55x55/LACK_30449908.jpg", glb: "Dataset/LACK_30449908_55x55/glTF_glb/LACK_30449908_55x55.glb", pdf: "Dataset/LACK_30449908_55x55/pdf_documentation/AA-207276-4.pdf", manual: "AA-207276-4" },
  { id: "eket-small", name: "EKET", subtitle: "Petit caisson · blanc", description: "Caisson 35 × 25 × 35 cm", image: "Dataset/EKET_70332124_35x25x35/EKET_70332124.jpg", glb: "Dataset/EKET_70332124_35x25x35/glTF_glb/EKET_70332124_35x25x35.glb", pdf: "Dataset/EKET_70332124_35x25x35/pdf_documentation/AA-1914763-5.pdf", manual: "AA-1914763-5" },
  { id: "eket-large", name: "EKET", subtitle: "Caisson 2 tiroirs · blanc", description: "Caisson 70 × 35 × 35 cm", image: "Dataset/EKET_00333947_70x35x35/EKET_70332124.jpg", glb: "Dataset/EKET_00333947_70x35x35/glTF_glb/EKET_00333947_70x35x35.glb", pdf: "Dataset/EKET_00333947_70x35x35/pdf_documentation/AA-1914748-7.pdf", manual: "AA-1914748-7" },
  { id: "bekvam-eu", name: "BEKVÄM", subtitle: "Escabeau · noir · EU", description: "Escabeau BEKVÄM, modèle EU", image: "Dataset/BEKVÄM_40463852/BEKVÄM_40463852.jpg", glb: "Dataset/BEKVÄM_40463852/glTF_glb/BEKVÄM_40463852.glb", pdf: "Dataset/BEKVÄM_40463852/pdf_documentation/AA-323406-7.pdf", manual: "AA-323406-7" },
  { id: "bekvam", name: "BEKVÄM", subtitle: "Escabeau · noir", description: "Escabeau BEKVÄM, modèle standard", image: "Dataset/BEKVÄM_30178884/BEKVÄM_30178884.jpg", glb: "Dataset/BEKVÄM_30178884/glTF_glb/BEKVÄM_30178884.glb", pdf: "Dataset/BEKVÄM_30178884/pdf_documentation/AA-323406-7.pdf", manual: "AA-323406-7" },
  { id: "dalfred", name: "DALFRED", subtitle: "Tabouret de bar · noir", description: "Tabouret de bar DALFRED", image: "Dataset/DALFRED_60155602/DALFRED_60155602.jpg", glb: "Dataset/DALFRED_60155602/glTF_glb/DALFRED_60155602.glb", pdf: "Dataset/DALFRED_60155602/pdf_documentation/AA-399492-11.pdf", manual: "AA-399492-11" }
];

const DATASET_SOURCE = "https://raw.githubusercontent.com/IKEA/IKEA3DAssemblyDataset/main/";

const viewer = document.querySelector("#viewer");
const loading = document.querySelector("#loading");
const loadingLabel = document.querySelector("#loading-label");
const errorState = document.querySelector("#error-state");
const errorLabel = document.querySelector("#error-label");
const modelList = document.querySelector("#model-list");
const modelGroup = new THREE.Group();
const loader = new GLTFLoader();
let activeModel = models[0];
let activeAsset = null;
let autoRotate = true;
let gridVisible = true;
let wireframe = false;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111a16);

const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 100);
camera.position.set(2.6, 1.7, 3.2);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.xr.enabled = true;
viewer.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 0.5;
controls.maxDistance = 12;
controls.target.set(0, .7, 0);

scene.add(modelGroup);
scene.add(new THREE.HemisphereLight(0xe4f3de, 0x27372f, 2.3));
const keyLight = new THREE.DirectionalLight(0xfff5df, 3.2);
keyLight.position.set(3, 5, 4);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight(0xa7c7ff, 1.1);
fillLight.position.set(-4, 2, -2);
scene.add(fillLight);

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(4.5, 96),
  new THREE.MeshStandardMaterial({ color: 0x17231e, roughness: .92, metalness: 0 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.015;
ground.receiveShadow = true;
scene.add(ground);

const grid = new THREE.GridHelper(8, 32, 0x718e71, 0x34463b);
grid.material.opacity = .3;
grid.material.transparent = true;
scene.add(grid);

const vrButton = VRButton.createButton(renderer);
vrButton.textContent = "Entrer en VR";
document.querySelector("#vr-slot").appendChild(vrButton);

function makeUrl(path) {
  return DATASET_SOURCE + path.split("/").map(encodeURIComponent).join("/");
}

function createModelList() {
  modelList.innerHTML = models.map((model) => `
    <button class="model-option${model.id === activeModel.id ? " is-selected" : ""}" type="button" data-model-id="${model.id}" aria-pressed="${model.id === activeModel.id}">
      <span class="model-thumb"><img src="${makeUrl(model.image)}" alt="" loading="lazy" /></span>
      <span><strong>${model.name}</strong><span>${model.subtitle}</span></span>
    </button>
  `).join("");
  modelList.querySelectorAll("[data-model-id]").forEach((button) => {
    button.addEventListener("click", () => selectModel(button.dataset.modelId));
  });
}

function updateDetails(model) {
  document.querySelector("#topbar-title").textContent = `${model.name} · ${model.subtitle}`;
  document.querySelector("#model-name").textContent = model.name;
  document.querySelector("#model-description").textContent = model.description;
  document.querySelector("#model-image").src = makeUrl(model.image);
  document.querySelector("#model-image").alt = `${model.name} — ${model.subtitle}`;
  document.querySelector("#manual-link").href = makeUrl(model.pdf);
  document.querySelector("#manual-number").textContent = model.manual;
}

function setLoading(isLoading, label = "Chargement du modèle…") {
  loading.hidden = !isLoading;
  loadingLabel.textContent = label;
}

function disposeAsset() {
  if (!activeAsset) return;
  activeAsset.traverse((node) => {
    if (!node.isMesh) return;
    node.geometry?.dispose();
    if (Array.isArray(node.material)) node.material.forEach((material) => material.dispose());
    else node.material?.dispose();
  });
  modelGroup.remove(activeAsset);
  activeAsset = null;
}

function frameAsset(asset) {
  const box = new THREE.Box3().setFromObject(asset);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDimension = Math.max(size.x, size.y, size.z);
  const scale = 1.85 / maxDimension;
  asset.scale.setScalar(scale);
  asset.position.x = -center.x * scale;
  asset.position.z = -center.z * scale;
  asset.position.y = -box.min.y * scale;
  const normalizedBox = new THREE.Box3().setFromObject(asset);
  const normalizedCenter = normalizedBox.getCenter(new THREE.Vector3());
  controls.target.set(normalizedCenter.x, Math.max(.55, normalizedCenter.y), normalizedCenter.z);
  controls.maxDistance = 7;
  controls.minDistance = .35;
  controls.update();
}

function applyMaterialMode() {
  modelGroup.traverse((node) => {
    if (!node.isMesh) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    materials.forEach((material) => { material.wireframe = wireframe; });
  });
}

function selectModel(id) {
  const next = models.find((model) => model.id === id);
  if (!next) return;
  activeModel = next;
  createModelList();
  updateDetails(activeModel);
  errorState.hidden = true;
  setLoading(true);
  disposeAsset();
  loader.load(makeUrl(activeModel.glb), (gltf) => {
    activeAsset = gltf.scene;
    activeAsset.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = true;
      node.receiveShadow = true;
    });
    modelGroup.add(activeAsset);
    frameAsset(activeAsset);
    applyMaterialMode();
    setLoading(false);
  }, (progress) => {
    if (progress.total) setLoading(true, `Chargement ${Math.round(progress.loaded / progress.total * 100)} %`);
  }, (error) => {
    console.error(error);
    setLoading(false);
    errorLabel.textContent = `Le fichier ${activeModel.glb} est probablement un pointeur Git LFS. Récupère les objets LFS pour afficher le modèle.`;
    errorState.hidden = false;
  });
}

document.querySelector("#toggle-rotate").addEventListener("click", (event) => {
  autoRotate = !autoRotate;
  event.currentTarget.classList.toggle("is-active", autoRotate);
  event.currentTarget.setAttribute("aria-pressed", String(autoRotate));
});
document.querySelector("#toggle-grid").addEventListener("click", (event) => {
  gridVisible = !gridVisible;
  grid.visible = gridVisible;
  event.currentTarget.classList.toggle("is-active", gridVisible);
  event.currentTarget.setAttribute("aria-pressed", String(gridVisible));
});
document.querySelector("#toggle-wireframe").addEventListener("click", (event) => {
  wireframe = !wireframe;
  applyMaterialMode();
  event.currentTarget.classList.toggle("is-active", wireframe);
  event.currentTarget.setAttribute("aria-pressed", String(wireframe));
});
document.querySelector("#reset-view").addEventListener("click", () => {
  camera.position.set(2.6, 1.7, 3.2);
  frameAsset(activeAsset);
});
document.querySelector("#fullscreen").addEventListener("click", () => {
  document.querySelector("#viewer-shell").requestFullscreen?.();
});

function resize() {
  const width = viewer.clientWidth;
  const height = viewer.clientHeight;
  camera.aspect = width / Math.max(height, 1);
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}
window.addEventListener("resize", resize);
resize();
createModelList();
updateDetails(activeModel);
selectModel(activeModel.id);

renderer.setAnimationLoop(() => {
  if (autoRotate && !renderer.xr.isPresenting) modelGroup.rotation.y += 0.0025;
  controls.update();
  renderer.render(scene, camera);
});
