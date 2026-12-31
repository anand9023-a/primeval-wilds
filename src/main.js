import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { SoundEngine } from './audio.js';
import { initHudEditor } from './hud.js';
import {
  getPackBlob,
  savePackBlob,
  downloadPackWithProgress,
  deletePackBlob,
} from './storage.js';

const EARTH_GRAVITY = 9.81; // m/s^2
const FOREST_PACK_KEY = 'forest_road_v1';
const FOREST_PACK_URL =
  'https://anand9023-a.github.io/primeval-wilds/packs/forest_road.glb';
const GFX_STORAGE_KEY = 'primalx_gfx_preset_v1';
const CUSTOM_MODELS_META_KEY = 'primalx_custom_models_meta_v1';

// Visible safety error reporter
const loadingStatus = document.getElementById('loadingStatus');
window.addEventListener('error', (e) => {
  if (loadingStatus) loadingStatus.textContent = `Err: ${e.message}`;
});

// Try landscape lock immediately if supported
try {
  if (screen.orientation && screen.orientation.lock) {
    screen.orientation.lock('landscape').catch(() => {});
  }
} catch {}

// DOM
const container = document.getElementById('gameContainer');
const splashScreen = document.getElementById('splashScreen');
const lobbyOverlay = document.getElementById('lobbyOverlay');
const loadBarFill = document.getElementById('loadBarFill');
const loadPercent = document.getElementById('loadPercent');
const startBtn = document.getElementById('startBtn');
const lobbyEnvLabel = document.getElementById('lobbyEnvLabel');
const lobbyPacksBtn = document.getElementById('lobbyPacksBtn');
const lobbyHudBtn = document.getElementById('lobbyHudBtn');
const lobbyGfxBtn = document.getElementById('lobbyGfxBtn');
const lobbySoundBtn = document.getElementById('lobbySoundBtn');
const lobbyImportBtn = document.getElementById('lobbyImportBtn');
const lobbyStorageBtn = document.getElementById('lobbyStorageBtn');
const lobbyDownloadBtn = document.getElementById('lobbyDownloadBtn');
const lobbyMapTitle = document.getElementById('lobbyMapTitle');
const lobbyMapSub = document.getElementById('lobbyMapSub');
const packsDot = document.getElementById('packsDot');

const hud = document.getElementById('hud');
const fpsLabel = document.getElementById('fpsLabel');
const statusText = document.getElementById('statusText');
const toastBanner = document.getElementById('toastBanner');
const minimapCanvas = document.getElementById('minimap');
const minimapCtx = minimapCanvas.getContext('2d');

const joystickZone = document.getElementById('joystickZone');
const joystickKnob = document.getElementById('joystickKnob');
const btnSit = document.getElementById('btnSit');
const btnRun = document.getElementById('btnRun');
const btnJump = document.getElementById('btnJump');
const lobbyReturnBtn = document.getElementById('lobbyReturnBtn');
const importBtn = document.getElementById('importBtn');
const packsBtn = document.getElementById('packsBtn');
const settingsBtn = document.getElementById('settingsBtn');
const camBtn = document.getElementById('camBtn');
const soundBtn = document.getElementById('soundBtn');

const packsModal = document.getElementById('packsModal');
const closePacksBtn = document.getElementById('closePacksBtn');
const forestPackMeta = document.getElementById('forestPackMeta');
const forestPackBar = document.getElementById('forestPackBar');
const forestDownloadBtn = document.getElementById('forestDownloadBtn');
const forestDeleteBtn = document.getElementById('forestDeleteBtn');
const packStorageInfo = document.getElementById('packStorageInfo');

const importModal = document.getElementById('importModal');
const closeImportBtn = document.getElementById('closeImportBtn');
const importSlotSelect = document.getElementById('importSlotSelect');
const importSizeInput = document.getElementById('importSizeInput');
const pickGlbBtn = document.getElementById('pickGlbBtn');
const glbFileInput = document.getElementById('glbFileInput');
const customModelsList = document.getElementById('customModelsList');

const settingsModal = document.getElementById('settingsModal');
const closeSettingsBtn = document.getElementById('closeSettingsBtn');
const gfxButtons = Array.from(document.querySelectorAll('.gfx-btn'));

const sound = new SoundEngine();
let toastTimer = null;
function showToast(msg, ms = 2400) {
  toastBanner.textContent = msg;
  toastBanner.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastBanner.classList.add('hidden'), ms);
}

const hudEditor = initHudEditor({ onToast: showToast });

// Three.js Scene — Prehistoric Golden-Hour Atmosphere
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x88b39a);
scene.fog = new THREE.FogExp2(0x88b39a, 0.005);

const camera = new THREE.PerspectiveCamera(
  58,
  window.innerWidth / window.innerHeight,
  0.2,
  480
);
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
container.appendChild(renderer.domElement);

// Lighting
const hemiLight = new THREE.HemisphereLight(0xfff1d6, 0x263829, 1.15);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xffe7b8, 2.2);
sunLight.position.set(42, 68, 34);
sunLight.shadow.camera.left = -55;
sunLight.shadow.camera.right = 55;
sunLight.shadow.camera.top = 55;
sunLight.shadow.camera.bottom = -55;
sunLight.shadow.camera.near = 5;
sunLight.shadow.camera.far = 180;
scene.add(sunLight);

// Subtle campfire glow light in the Lobby clearing
const fireLight = new THREE.PointLight(0xff9f3b, 6.5, 16);
fireLight.position.set(-2.6, 1.2, 10.2);
scene.add(fireLight);

// Safety fallback base ground (sits underneath everything)
const baseGround = new THREE.Mesh(
  new THREE.PlaneGeometry(520, 520),
  new THREE.MeshStandardMaterial({ color: 0x324730, roughness: 0.96, side: THREE.DoubleSide })
);
baseGround.rotation.x = -Math.PI / 2;
baseGround.position.y = 0;
baseGround.receiveShadow = true;
scene.add(baseGround);

// Graphics Presets
let currentGfx = localStorage.getItem(GFX_STORAGE_KEY) || 'medium';
function applyGraphicsPreset(preset) {
  currentGfx = preset;
  localStorage.setItem(GFX_STORAGE_KEY, preset);
  const dpr = window.devicePixelRatio || 1;
  if (preset === 'low') {
    renderer.setPixelRatio(Math.min(dpr, 0.75));
    renderer.shadowMap.enabled = false;
    sunLight.castShadow = false;
    camera.far = 260;
  } else if (preset === 'high') {
    renderer.setPixelRatio(Math.min(dpr, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    camera.far = 650;
  } else {
    renderer.setPixelRatio(Math.min(dpr, 1.0));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(512, 512);
    camera.far = 420;
  }
  camera.updateProjectionMatrix();
  gfxButtons.forEach((b) =>
    b.classList.toggle('active', b.dataset.gfx === preset)
  );
}
applyGraphicsPreset(currentGfx);

// Memory Cleanup Helper (prevents GPU RAM leaks when swapping/deleting models)
function disposeObject3D(group) {
  group.traverse((child) => {
    if (child.isMesh) {
      if (child.geometry) child.geometry.dispose();
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        if (!m) continue;
        for (const key of Object.keys(m)) {
          if (m[key] && m[key].isTexture) m[key].dispose();
        }
        m.dispose();
      }
    }
  });
  group.clear();
}

// Single Reusable Offline GLTF + Draco Loader
const gltfLoader = new GLTFLoader();
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('./vendor/three/jsm/libs/draco/');
gltfLoader.setDRACOLoader(dracoLoader);

// World Groups
const forestGroup = new THREE.Group();
const cabinGroup = new THREE.Group();
const propsGroup = new THREE.Group();
const customCharGroup = new THREE.Group();
scene.add(forestGroup, cabinGroup, propsGroup);

const CABIN_XZ = { x: -12, z: -2 };
cabinGroup.position.set(CABIN_XZ.x, 0, CABIN_XZ.z);

// Exact Ground Height Raycaster (single source of truth for Player, Cabin & Props!)
const groundRaycaster = new THREE.Raycaster();
const rayOrigin = new THREE.Vector3();
const rayDown = new THREE.Vector3(0, -1, 0);
let forestLoaded = false;

function getGroundY(x, z) {
  rayOrigin.set(x, 120, z);
  groundRaycaster.set(rayOrigin, rayDown);

  if (forestLoaded && forestGroup.children.length > 0) {
    const hits = groundRaycaster.intersectObject(forestGroup, true);
    if (hits.length > 0) {
      return hits[0].point.y;
    }
  }
  const baseHits = groundRaycaster.intersectObject(baseGround, false);
  return baseHits.length > 0 ? baseHits[0].point.y : 0;
}

function normalizeModelScale(obj, targetSize) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = new THREE.Vector3();
  box.getSize(size);
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  obj.scale.setScalar(targetSize / maxDim);
  const scaledBox = new THREE.Box3().setFromObject(obj);
  const center = new THREE.Vector3();
  scaledBox.getCenter(center);
  obj.position.x -= center.x;
  obj.position.z -= center.z;
  obj.position.y -= scaledBox.min.y;
}

// Re-snap Cabin + Player + Props to the REAL terrain height!
function snapWorldToTerrain() {
  // Sample cabin center + 4 corners so it never floats on slopes
  const r = 4.5;
  const cx = CABIN_XZ.x;
  const cz = CABIN_XZ.z;
  const samples = [
    getGroundY(cx, cz),
    getGroundY(cx + r, cz + r),
    getGroundY(cx - r, cz + r),
    getGroundY(cx + r, cz - r),
    getGroundY(cx - r, cz - r),
  ];
  const minH = Math.min(...samples);
  cabinGroup.position.set(cx, minH, cz);

  // Snap player to exact terrain height at current XZ
  const py = getGroundY(playerRoot.position.x, playerRoot.position.z);
  playerRoot.position.y = py;
  lobbyRing.position.set(playerRoot.position.x, py + 0.04, playerRoot.position.z);
  fireLight.position.set(playerRoot.position.x - 2.6, py + 1.2, playerRoot.position.z - 1.8);

  // Snap all custom imported props
  for (const child of propsGroup.children) {
    child.position.y = getGroundY(child.position.x, child.position.z);
  }
}

// Articulated Default Player (no T-pose)
function createDefaultPlayer() {
  const body = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe3b494, roughness: 0.65 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x224a36, roughness: 0.78 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xf5b942, roughness: 0.5 });
  const pantMat = new THREE.MeshStandardMaterial({ color: 0x222830, roughness: 0.9 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.78, 0.34), jacketMat);
  torso.position.y = 1.15;
  torso.castShadow = true;
  body.add(torso);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.18, 0.36), accentMat);
  belt.position.y = 0.94;
  body.add(belt);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), skinMat);
  head.position.y = 1.78;
  head.castShadow = true;
  body.add(head);

  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.14, 0.41), pantMat);
  hair.position.y = 1.97;
  body.add(hair);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.42, 1.48, 0);
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.64, 0.2), skinMat);
  leftArm.position.y = -0.3;
  leftArmPivot.add(leftArm);
  body.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.42, 1.48, 0);
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.64, 0.2), skinMat);
  rightArm.position.y = -0.3;
  rightArmPivot.add(rightArm);
  body.add(rightArmPivot);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.16, 0.78, 0);
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.78, 0.24), pantMat);
  leftLeg.position.y = -0.39;
  leftLegPivot.add(leftLeg);
  body.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.16, 0.78, 0);
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.78, 0.24), pantMat);
  rightLeg.position.y = -0.39;
  rightLegPivot.add(rightLeg);
  body.add(rightLegPivot);

  return { body, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot };
}

const playerRoot = new THREE.Group();
playerRoot.position.set(0, 0, 12);
const defaultRig = createDefaultPlayer();
playerRoot.add(defaultRig.body);
playerRoot.add(customCharGroup);
scene.add(playerRoot);

// Lobby Ring under player
const lobbyRing = new THREE.Mesh(
  new THREE.RingGeometry(1.05, 1.28, 36),
  new THREE.MeshBasicMaterial({ color: 0xf5b942, side: THREE.DoubleSide })
);
lobbyRing.rotation.x = -Math.PI / 2;
lobbyRing.position.set(0, 0.04, 12);
scene.add(lobbyRing);

// Load Built-in Cabin (offline inside APK)
let enteredLobby = false;
function enterLobby() {
  if (enteredLobby) return;
  enteredLobby = true;
  loadBarFill.style.width = '100%';
  loadPercent.textContent = '100%';
  loadingStatus.textContent = 'Welcome to PRIMALX!';
  setTimeout(() => {
    splashScreen.classList.add('hidden');
    lobbyOverlay.classList.remove('hidden');
    refreshForestPackUI();
    renderCustomModelsList();
  }, 450);
}
setTimeout(enterLobby, 4500);

function loadBuiltInCabin() {
  loadingStatus.textContent = 'Loading Base Camp Cabin...';
  gltfLoader.load(
    './assets/models/cabin.glb',
    (gltf) => {
      disposeObject3D(cabinGroup);
      const model = gltf.scene;
      normalizeModelScale(model, 13);
      model.traverse((c) => {
        if (c.isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      cabinGroup.add(model);
      snapWorldToTerrain();
      enterLobby();
    },
    (xhr) => {
      if (xhr.total > 0) {
        const pct = Math.min(95, Math.round((xhr.loaded / xhr.total) * 100));
        loadBarFill.style.width = `${pct}%`;
        loadPercent.textContent = `${pct}%`;
      }
    },
    () => {
      enterLobby();
    }
  );
}
loadBuiltInCabin();

// Forest Terrain Mounting with DoubleSide + Exact Ground Snapping
function mountForestFromBuffer(arrayBuffer) {
  return new Promise((resolve, reject) => {
    gltfLoader.parse(
      arrayBuffer,
      '',
      (gltf) => {
        disposeObject3D(forestGroup);
        const model = gltf.scene;
        normalizeModelScale(model, 180);
        model.traverse((c) => {
          if (c.isMesh) {
            c.receiveShadow = true;
            c.castShadow = false;
            // Ensure downward raycasts always hit terrain faces
            if (c.material) {
              const mats = Array.isArray(c.material) ? c.material : [c.material];
              mats.forEach((m) => { if (m) m.side = THREE.DoubleSide; });
            }
          }
        });
        forestGroup.add(model);
        forestLoaded = true;
        forestGroup.updateMatrixWorld(true);
        // Align forest terrain so player spawn (0, 12) sits cleanly near y=0
        const spawnHitY = getGroundY(0, 12);
        forestGroup.position.y -= spawnHitY;
        forestGroup.updateMatrixWorld(true);
        snapWorldToTerrain();
        lobbyEnvLabel.textContent = 'LVL 1 · FOREST ROAD';
        resolve(true);
      },
      (err) => reject(err)
    );
  });
}

// Forest Pack UI & Downloader
async function refreshForestPackUI() {
  try {
    const cached = await getPackBlob(FOREST_PACK_KEY);
    if (cached) {
      const mb = (cached.size / (1024 * 1024)).toFixed(1);
      forestPackMeta.textContent = `${mb} MB · Saved offline on phone`;
      forestPackBar.style.width = '100%';
      forestDownloadBtn.textContent = forestLoaded ? 'LOADED' : 'LOAD MAP';
      forestDeleteBtn.classList.remove('hidden');
      packsDot.classList.add('hidden');
      lobbyMapTitle.textContent = forestLoaded
        ? 'Forest Road (Active)'
        : 'Forest Road (Ready)';
      lobbyMapSub.textContent = `${mb} MB · Offline ready`;
      lobbyDownloadBtn.textContent = forestLoaded ? 'MAP INSTALLED' : 'ACTIVATE MAP';
    } else {
      forestPackMeta.textContent = '~85.4 MB · Tap Download';
      forestPackBar.style.width = '0%';
      forestDownloadBtn.textContent = 'DOWNLOAD';
      forestDeleteBtn.classList.add('hidden');
      packsDot.classList.remove('hidden');
      lobbyMapTitle.textContent = 'Base Camp (Cabin)';
      lobbyMapSub.textContent = 'Forest Road · 85.4 MB pack';
      lobbyDownloadBtn.textContent = 'DOWNLOAD FOREST MAP';
    }
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      const usedMB = ((est.usage || 0) / (1024 * 1024)).toFixed(1);
      packStorageInfo.textContent = `App storage used: ${usedMB} MB`;
    }
  } catch {}
}

async function triggerForestDownload() {
  try {
    const cached = await getPackBlob(FOREST_PACK_KEY);
    if (cached && !forestLoaded) {
      const buf = await cached.arrayBuffer();
      await mountForestFromBuffer(buf);
      showToast('Forest Road snapped to ground!');
      refreshForestPackUI();
      return;
    }
    if (cached && forestLoaded) {
      showToast('Forest Road is already active');
      return;
    }
    forestDownloadBtn.disabled = true;
    lobbyDownloadBtn.disabled = true;
    const blob = await downloadPackWithProgress(
      FOREST_PACK_URL,
      FOREST_PACK_KEY,
      (received, total) => {
        const recMB = (received / (1024 * 1024)).toFixed(1);
        const totMB = total > 0 ? (total / (1024 * 1024)).toFixed(1) : '85.4';
        const pct = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 50;
        forestPackBar.style.width = `${pct}%`;
        forestPackMeta.textContent = `Downloading ${recMB} / ${totMB} MB...`;
        forestDownloadBtn.textContent = `${pct}%`;
        lobbyDownloadBtn.textContent = `DOWNLOADING ${pct}%`;
      }
    );
    const buf = await blob.arrayBuffer();
    await mountForestFromBuffer(buf);
    showToast('Forest Road downloaded & grounded!');
  } catch {
    showToast('Download failed — check internet');
  } finally {
    forestDownloadBtn.disabled = false;
    lobbyDownloadBtn.disabled = false;
    refreshForestPackUI();
  }
}

forestDownloadBtn.addEventListener('click', triggerForestDownload);
lobbyDownloadBtn.addEventListener('click', triggerForestDownload);
forestDeleteBtn.addEventListener('click', async () => {
  await deletePackBlob(FOREST_PACK_KEY);
  disposeObject3D(forestGroup);
  forestLoaded = false;
  lobbyEnvLabel.textContent = 'LVL 1 · BASE CAMP';
  snapWorldToTerrain();
  showToast('Forest Road removed');
  refreshForestPackUI();
});

// Auto-load cached Forest Map
(async () => {
  try {
    const cached = await getPackBlob(FOREST_PACK_KEY);
    if (cached) {
      const buf = await cached.arrayBuffer();
      await mountForestFromBuffer(buf);
      refreshForestPackUI();
    }
  } catch {}
})();

// ===========================================================
// IN-APP CUSTOM .GLB MODEL UPLOADER (IndexedDB + Ground Snap)
// ===========================================================
function loadCustomMeta() {
  try { return JSON.parse(localStorage.getItem(CUSTOM_MODELS_META_KEY) || '[]'); }
  catch { return []; }
}
function saveCustomMeta(list) {
  localStorage.setItem(CUSTOM_MODELS_META_KEY, JSON.stringify(list));
}

function mountCustomModelBuffer(arrayBuffer, entry) {
  return new Promise((resolve, reject) => {
    gltfLoader.parse(
      arrayBuffer,
      '',
      (gltf) => {
        const model = gltf.scene;
        const size = Number(entry.size) || 6;
        normalizeModelScale(model, size);
        model.traverse((c) => {
          if (c.isMesh) {
            c.castShadow = entry.slot !== 'forest';
            c.receiveShadow = true;
          }
        });

        if (entry.slot === 'forest') {
          disposeObject3D(forestGroup);
          model.traverse((c) => {
            if (c.isMesh && c.material) {
              const mats = Array.isArray(c.material) ? c.material : [c.material];
              mats.forEach((m) => { if (m) m.side = THREE.DoubleSide; });
            }
          });
          forestGroup.add(model);
          forestLoaded = true;
          forestGroup.updateMatrixWorld(true);
          const yOff = getGroundY(0, 12);
          forestGroup.position.y -= yOff;
          snapWorldToTerrain();
        } else if (entry.slot === 'cabin') {
          disposeObject3D(cabinGroup);
          cabinGroup.add(model);
          snapWorldToTerrain();
        } else if (entry.slot === 'character') {
          disposeObject3D(customCharGroup);
          defaultRig.body.visible = false;
          customCharGroup.add(model);
        } else {
          const wrap = new THREE.Group();
          wrap.userData.customId = entry.id;
          wrap.add(model);
          const spawnX = playerRoot.position.x + Math.sin(playerRoot.rotation.y) * 5;
          const spawnZ = playerRoot.position.z + Math.cos(playerRoot.rotation.y) * 5;
          wrap.position.set(spawnX, getGroundY(spawnX, spawnZ), spawnZ);
          propsGroup.add(wrap);
        }
        resolve(true);
      },
      (err) => reject(err)
    );
  });
}

function renderCustomModelsList() {
  const list = loadCustomMeta();
  customModelsList.innerHTML = '';
  if (list.length === 0) {
    customModelsList.innerHTML = '<div class="storage-note">No custom models imported yet.</div>';
    return;
  }
  for (const item of list) {
    const row = document.createElement('div');
    row.className = 'pack-item';
    row.innerHTML = `
      <div>
        <div class="pack-name">${item.name}</div>
        <div class="pack-meta">${item.slot.toUpperCase()} · ${item.size}m</div>
      </div>
      <button class="panel-btn danger" type="button">DEL</button>
    `;
    row.querySelector('button').addEventListener('click', async () => {
      await deletePackBlob(`custom_${item.id}`);
      const updated = loadCustomMeta().filter((x) => x.id !== item.id);
      saveCustomMeta(updated);
      if (item.slot === 'character') {
        disposeObject3D(customCharGroup);
        defaultRig.body.visible = true;
      } else if (item.slot === 'prop') {
        const target = propsGroup.children.find((c) => c.userData.customId === item.id);
        if (target) {
          disposeObject3D(target);
          propsGroup.remove(target);
        }
      }
      renderCustomModelsList();
      showToast('Custom model deleted');
    });
    customModelsList.appendChild(row);
  }
}

pickGlbBtn.addEventListener('click', () => glbFileInput.click());
glbFileInput.addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    const entry = {
      id: Date.now().toString(36),
      name: file.name,
      slot: importSlotSelect.value,
      size: Number(importSizeInput.value) || 6,
    };
    const buf = await file.arrayBuffer();
    await mountCustomModelBuffer(buf, entry);
    await savePackBlob(`custom_${entry.id}`, new Blob([buf], { type: 'model/gltf-binary' }));
    const meta = loadCustomMeta();
    meta.push(entry);
    saveCustomMeta(meta);
    renderCustomModelsList();
    showToast(`Imported & grounded: ${file.name}`);
  } catch (err) {
    showToast('Failed to load .GLB file');
    console.error(err);
  } finally {
    glbFileInput.value = '';
  }
});

// Restore saved custom models on launch
(async () => {
  for (const entry of loadCustomMeta()) {
    try {
      const blob = await getPackBlob(`custom_${entry.id}`);
      if (blob) {
        await mountCustomModelBuffer(await blob.arrayBuffer(), entry);
      }
    } catch {}
  }
})();

// Game State & Controls
const state = {
  mode: 'lobby',
  isRunning: false,
  isSitting: false,
  isGrounded: true,
  velY: 0,
  camYaw: 0.45,
  camPitch: 0.24,
  camMode: 0,
  soundOn: true,
  joyX: 0,
  joyY: 0,
  walkPhase: 0,
  lobbyTime: 0,
};

function goToGame() {
  state.mode = 'playing';
  lobbyOverlay.classList.add('hidden');
  lobbyRing.visible = false;
  hud.classList.remove('hidden');
  sound.resume();
  try {
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
    if (screen.orientation && screen.orientation.lock) {
      screen.orientation.lock('landscape').catch(() => {});
    }
  } catch {}
}

function goToLobby() {
  state.mode = 'lobby';
  state.isRunning = false;
  state.isSitting = false;
  hud.classList.add('hidden');
  lobbyRing.visible = true;
  lobbyOverlay.classList.remove('hidden');
  snapWorldToTerrain();
  refreshForestPackUI();
}

startBtn.addEventListener('click', goToGame);
lobbyReturnBtn.addEventListener('click', goToLobby);

lobbyPacksBtn.addEventListener('click', () => { refreshForestPackUI(); packsModal.classList.remove('hidden'); });
packsBtn.addEventListener('click', () => { refreshForestPackUI(); packsModal.classList.remove('hidden'); });
lobbyStorageBtn.addEventListener('click', () => { refreshForestPackUI(); packsModal.classList.remove('hidden'); });
closePacksBtn.addEventListener('click', () => packsModal.classList.add('hidden'));

lobbyImportBtn.addEventListener('click', () => { renderCustomModelsList(); importModal.classList.remove('hidden'); });
importBtn.addEventListener('click', () => { renderCustomModelsList(); importModal.classList.remove('hidden'); });
closeImportBtn.addEventListener('click', () => importModal.classList.add('hidden'));

lobbyGfxBtn.addEventListener('click', () => settingsModal.classList.remove('hidden'));
settingsBtn.addEventListener('click', () => settingsModal.classList.remove('hidden'));
closeSettingsBtn.addEventListener('click', () => settingsModal.classList.add('hidden'));

lobbyHudBtn.addEventListener('click', () => {
  goToGame();
  document.getElementById('hudEditBtn').click();
});

gfxButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    applyGraphicsPreset(btn.dataset.gfx);
    showToast(`Graphics: ${btn.dataset.gfx.toUpperCase()}`);
  });
});

btnRun.addEventListener('click', () => {
  if (hudEditor.isEditing()) return;
  state.isRunning = !state.isRunning;
  state.isSitting = false;
  btnRun.classList.toggle('active', state.isRunning);
  btnSit.classList.remove('active');
});

btnSit.addEventListener('click', () => {
  if (hudEditor.isEditing()) return;
  state.isSitting = !state.isSitting;
  state.isRunning = false;
  btnSit.classList.toggle('active', state.isSitting);
  btnRun.classList.remove('active');
});

btnJump.addEventListener('click', () => {
  if (hudEditor.isEditing() || !state.isGrounded) return;
  state.isGrounded = false;
  state.isSitting = false;
  btnSit.classList.remove('active');
  // Realistic Earth jump velocity (~1.3m height under 9.81 m/s^2 gravity)
  state.velY = 5.1;
});

camBtn.addEventListener('click', () => {
  state.camMode = (state.camMode + 1) % 3;
  showToast(['Chase Cam', 'Wide Cam', 'Close Cam'][state.camMode]);
});

function toggleSound() {
  state.soundOn = !state.soundOn;
  sound.setMuted(!state.soundOn);
  showToast(state.soundOn ? 'Sound ON' : 'Sound MUTED');
}
soundBtn.addEventListener('click', toggleSound);
lobbySoundBtn.addEventListener('click', toggleSound);

// Joystick
let joyPointerId = null;
function updateJoystick(clientX, clientY) {
  const rect = joystickZone.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const maxR = rect.width * 0.36;
  let dx = clientX - cx;
  let dy = clientY - cy;
  const len = Math.hypot(dx, dy);
  if (len > maxR) {
    dx = (dx / len) * maxR;
    dy = (dy / len) * maxR;
  }
  joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  state.joyX = dx / maxR;
  state.joyY = dy / maxR;
}
joystickZone.addEventListener('pointerdown', (e) => {
  if (hudEditor.isEditing()) return;
  joyPointerId = e.pointerId;
  joystickZone.setPointerCapture(e.pointerId);
  updateJoystick(e.clientX, e.clientY);
});
joystickZone.addEventListener('pointermove', (e) => {
  if (e.pointerId !== joyPointerId || hudEditor.isEditing()) return;
  updateJoystick(e.clientX, e.clientY);
});
function resetJoystick(e) {
  if (e.pointerId !== joyPointerId) return;
  joyPointerId = null;
  state.joyX = 0;
  state.joyY = 0;
  joystickKnob.style.transform = 'translate(0px, 0px)';
}
joystickZone.addEventListener('pointerup', resetJoystick);
joystickZone.addEventListener('pointercancel', resetJoystick);

// Swipe Rotate / Camera Look
let lookPointerId = null;
let lastLookX = 0;
let lastLookY = 0;
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (hudEditor.isEditing()) return;
  if (state.mode === 'playing' && e.clientX < window.innerWidth * 0.35) return;
  lookPointerId = e.pointerId;
  lastLookX = e.clientX;
  lastLookY = e.clientY;
});
window.addEventListener('pointermove', (e) => {
  if (e.pointerId !== lookPointerId || hudEditor.isEditing()) return;
  const dx = e.clientX - lastLookX;
  const dy = e.clientY - lastLookY;
  lastLookX = e.clientX;
  lastLookY = e.clientY;
  if (state.mode === 'lobby') {
    playerRoot.rotation.y += dx * 0.012;
  } else {
    state.camYaw -= dx * 0.006;
    state.camPitch = THREE.MathUtils.clamp(state.camPitch + dy * 0.004, 0.08, 0.85);
  }
});
window.addEventListener('pointerup', (e) => {
  if (e.pointerId === lookPointerId) lookPointerId = null;
});

function drawMinimap() {
  const ctx = minimapCtx;
  const w = minimapCanvas.width;
  const h = minimapCanvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#0e1610';
  ctx.fillRect(0, 0, w, h);

  const px = playerRoot.position.x;
  const pz = playerRoot.position.z;
  const scale = 1.4;
  const toMap = (x, z) => [w / 2 + (x - px) * scale, h / 2 + (z - pz) * scale];

  const [cx, cz] = toMap(cabinGroup.position.x, cabinGroup.position.z);
  ctx.fillStyle = '#d4a373';
  ctx.fillRect(cx - 4, cz - 4, 8, 8);

  ctx.fillStyle = '#4ae57d';
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
}

// Main Loop
const clock = new THREE.Clock();
let fpsFrames = 0;
let fpsAccum = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());

  fpsFrames++;
  fpsAccum += dt;
  if (fpsAccum >= 0.6) {
    fpsLabel.textContent = `${Math.round(fpsFrames / fpsAccum)} FPS`;
    fpsFrames = 0;
    fpsAccum = 0;
  }

  // Subtle campfire flicker
  fireLight.intensity = 5.5 + Math.sin(performance.now() * 0.012) * 1.1;

  if (state.mode === 'lobby') {
    state.lobbyTime += dt;
    defaultRig.body.position.y = Math.sin(state.lobbyTime * 2.1) * 0.032;
    defaultRig.leftArmPivot.rotation.x = Math.sin(state.lobbyTime * 1.4) * 0.06;
    defaultRig.rightArmPivot.rotation.x = -Math.sin(state.lobbyTime * 1.4) * 0.06;
    defaultRig.leftLegPivot.rotation.x = 0;
    defaultRig.rightLegPivot.rotation.x = 0;

    const py = getGroundY(playerRoot.position.x, playerRoot.position.z);
    playerRoot.position.y = py;
    const desired = new THREE.Vector3(
      playerRoot.position.x + Math.sin(state.lobbyTime * 0.14) * 0.6 + 0.5,
      py + 2.1,
      playerRoot.position.z + 4.3
    );
    camera.position.lerp(desired, Math.min(1, dt * 4));
    camera.lookAt(playerRoot.position.x, py + 1.35, playerRoot.position.z);
  } else {
    const mag = Math.hypot(state.joyX, state.joyY);
    if (mag > 0.08 && !state.isSitting) {
      const moveSpeed = state.isRunning ? 8.2 : 4.2;
      const forward = new THREE.Vector3(-Math.sin(state.camYaw), 0, -Math.cos(state.camYaw));
      const right = new THREE.Vector3(Math.cos(state.camYaw), 0, -Math.sin(state.camYaw));
      const moveDir = new THREE.Vector3()
        .addScaledVector(forward, -state.joyY)
        .addScaledVector(right, state.joyX)
        .normalize();

      playerRoot.position.addScaledVector(moveDir, moveSpeed * mag * dt);
      playerRoot.rotation.y = Math.atan2(moveDir.x, moveDir.z);

      state.walkPhase += dt * (state.isRunning ? 12 : 7.5);
      const swing = Math.sin(state.walkPhase) * (state.isRunning ? 0.7 : 0.42);
      defaultRig.leftArmPivot.rotation.x = swing;
      defaultRig.rightArmPivot.rotation.x = -swing;
      defaultRig.leftLegPivot.rotation.x = -swing;
      defaultRig.rightLegPivot.rotation.x = swing;
      defaultRig.body.position.y = Math.abs(Math.sin(state.walkPhase)) * 0.05;
      statusText.textContent = state.isRunning ? 'Running · 9.81 m/s²' : 'Walking · 9.81 m/s²';
    } else if (state.isSitting) {
      defaultRig.leftArmPivot.rotation.x = -0.35;
      defaultRig.rightArmPivot.rotation.x = -0.35;
      defaultRig.leftLegPivot.rotation.x = -1.25;
      defaultRig.rightLegPivot.rotation.x = -1.25;
      defaultRig.body.position.y = -0.45;
      statusText.textContent = 'Sitting';
    } else {
      defaultRig.leftArmPivot.rotation.x *= 0.85;
      defaultRig.rightArmPivot.rotation.x *= 0.85;
      defaultRig.leftLegPivot.rotation.x *= 0.85;
      defaultRig.rightLegPivot.rotation.x *= 0.85;
      defaultRig.body.position.y *= 0.85;
      statusText.textContent = forestLoaded ? 'Forest Grounded · Ready' : 'Base Camp · Ready';
    }

    // Real Earth Gravity & Downward Terrain Raycast!
    const groundY = getGroundY(playerRoot.position.x, playerRoot.position.z);
    if (!state.isGrounded || playerRoot.position.y > groundY + 0.05) {
      state.velY -= EARTH_GRAVITY * dt;
      playerRoot.position.y += state.velY * dt;
      if (playerRoot.position.y <= groundY) {
        playerRoot.position.y = groundY;
        state.velY = 0;
        state.isGrounded = true;
      }
    } else {
      // Smoothly hug terrain slopes
      playerRoot.position.y = THREE.MathUtils.lerp(
        playerRoot.position.y,
        groundY,
        Math.min(1, dt * 16)
      );
      state.velY = 0;
      state.isGrounded = true;
    }

    const target = playerRoot.position;
    const dist = state.camMode === 1 ? 13 : state.camMode === 2 ? 5.2 : 8.5;
    const desired = new THREE.Vector3(
      target.x + Math.sin(state.camYaw) * dist * Math.cos(state.camPitch),
      target.y + 3.0 + Math.sin(state.camPitch) * dist * 0.6,
      target.z + Math.cos(state.camYaw) * dist * Math.cos(state.camPitch)
    );
    camera.position.lerp(desired, Math.min(1, dt * 8));
    camera.lookAt(target.x, target.y + 1.5, target.z);
    drawMinimap();
  }

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
