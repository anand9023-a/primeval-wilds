import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { SoundEngine } from './audio.js';
import { initHudEditor } from './hud.js';
import {
  getPackBlob,
  downloadPackWithProgress,
  deletePackBlob,
} from './storage.js';

const FOREST_PACK_KEY = 'forest_road_v1';
const FOREST_PACK_URL =
  'https://anand9023-a.github.io/primeval-wilds/packs/forest_road.glb';
const GFX_STORAGE_KEY = 'primeval_gfx_preset_v1';

// DOM Elements
const container = document.getElementById('gameContainer');
const startOverlay = document.getElementById('startOverlay');
const loadingStatus = document.getElementById('loadingStatus');
const loadBarFill = document.getElementById('loadBarFill');
const loadPercent = document.getElementById('loadPercent');
const startBtn = document.getElementById('startBtn');
const openPacksLobbyBtn = document.getElementById('openPacksLobbyBtn');
const hud = document.getElementById('hud');
const fpsLabel = document.getElementById('fpsLabel');
const statusText = document.getElementById('statusText');
const speedLabel = document.getElementById('speedLabel');
const speedBlurOverlay = document.getElementById('speedBlurOverlay');
const toastBanner = document.getElementById('toastBanner');
const minimapCanvas = document.getElementById('minimap');
const minimapCtx = minimapCanvas.getContext('2d');

const joystickZone = document.getElementById('joystickZone');
const joystickKnob = document.getElementById('joystickKnob');
const btnSit = document.getElementById('btnSit');
const btnRun = document.getElementById('btnRun');
const btnDrive = document.getElementById('btnDrive');
const btnJump = document.getElementById('btnJump');
const camBtn = document.getElementById('camBtn');
const lightsBtn = document.getElementById('lightsBtn');
const soundBtn = document.getElementById('soundBtn');

const packsBtn = document.getElementById('packsBtn');
const packsModal = document.getElementById('packsModal');
const closePacksBtn = document.getElementById('closePacksBtn');
const forestPackMeta = document.getElementById('forestPackMeta');
const forestPackBar = document.getElementById('forestPackBar');
const forestDownloadBtn = document.getElementById('forestDownloadBtn');
const forestDeleteBtn = document.getElementById('forestDeleteBtn');
const packStorageInfo = document.getElementById('packStorageInfo');

const settingsBtn = document.getElementById('settingsBtn');
const settingsModal = document.getElementById('settingsModal');
const closeSettingsBtn = document.getElementById('closeSettingsBtn');
const gfxButtons = Array.from(document.querySelectorAll('.gfx-btn'));

const sound = new SoundEngine();
let toastTimer = null;
function showToast(msg, ms = 2200) {
  toastBanner.textContent = msg;
  toastBanner.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastBanner.classList.add('hidden'), ms);
}

const hudEditor = initHudEditor({ onToast: showToast });

// Three.js Scene & Renderer
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ec5ab);
scene.fog = new THREE.FogExp2(0x9ec5ab, 0.0045);

const camera = new THREE.PerspectiveCamera(
  62,
  window.innerWidth / window.innerHeight,
  0.2,
  450
);
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
container.appendChild(renderer.domElement);

// Lighting
const hemiLight = new THREE.HemisphereLight(0xeef6ff, 0x3b4d3a, 1.05);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.0);
sunLight.position.set(45, 70, 35);
sunLight.shadow.camera.left = -60;
sunLight.shadow.camera.right = 60;
sunLight.shadow.camera.top = 60;
sunLight.shadow.camera.bottom = -60;
sunLight.shadow.camera.near = 5;
sunLight.shadow.camera.far = 180;
scene.add(sunLight);

// Ground Plane (always visible even before Forest Pack downloads)
const groundGeo = new THREE.PlaneGeometry(500, 500);
const groundMat = new THREE.MeshStandardMaterial({
  color: 0x3c5238,
  roughness: 0.95,
  metalness: 0.02,
});
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Subtle Dirt Road Strip (base reference until Forest Road Map Pack is loaded)
const roadMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(10, 360),
  new THREE.MeshStandardMaterial({ color: 0x5d4b37, roughness: 0.98 })
);
roadMesh.rotation.x = -Math.PI / 2;
roadMesh.position.y = 0.03;
roadMesh.receiveShadow = true;
scene.add(roadMesh);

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

// Offline GLTF + Draco Loader
const gltfLoader = new GLTFLoader();
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('./vendor/three/jsm/libs/draco/');
gltfLoader.setDRACOLoader(dracoLoader);

// Articulated Default Player (no T-pose!)
function createArticulatedPlayer() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe2b494, roughness: 0.7 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0x2f6d4a, roughness: 0.85 });
  const pantMat = new THREE.MeshStandardMaterial({ color: 0x2b333d, roughness: 0.9 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.78, 0.32), shirtMat);
  torso.position.y = 1.15;
  torso.castShadow = true;
  body.add(torso);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), skinMat);
  head.position.y = 1.78;
  head.castShadow = true;
  body.add(head);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.42, 1.48, 0);
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.65, 0.2), skinMat);
  leftArm.position.y = -0.3;
  leftArmPivot.add(leftArm);
  body.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.42, 1.48, 0);
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.65, 0.2), skinMat);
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

  return {
    root,
    body,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
  };
}

const playerRig = createArticulatedPlayer();
playerRig.root.position.set(0, 0, 12);
scene.add(playerRig.root);

// World Containers
const cabinGroup = new THREE.Group();
const jeepGroup = new THREE.Group();
const forestGroup = new THREE.Group();
scene.add(cabinGroup, jeepGroup, forestGroup);

jeepGroup.position.set(4.5, 0, 6);
cabinGroup.position.set(-14, 0, -4);

// Headlights for Jeep
const headLightL = new THREE.SpotLight(0xfff4cc, 0, 48, Math.PI / 5, 0.45, 1.2);
headLightL.position.set(-0.6, 1.1, 1.8);
headLightL.target.position.set(-0.6, 0.2, 22);
jeepGroup.add(headLightL, headLightL.target);

const headLightR = new THREE.SpotLight(0xfff4cc, 0, 48, Math.PI / 5, 0.45, 1.2);
headLightR.position.set(0.6, 1.1, 1.8);
headLightR.target.position.set(0.6, 0.2, 22);
jeepGroup.add(headLightR, headLightR.target);

// Helper to normalize & ground a loaded GLB
function fitModelToGround(obj, targetSize, centerOnXZ = true) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const scale = targetSize / maxDim;
  obj.scale.setScalar(scale);

  const scaledBox = new THREE.Box3().setFromObject(obj);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  obj.position.y -= scaledBox.min.y;
  if (centerOnXZ) {
    obj.position.x -= scaledCenter.x;
    obj.position.z -= scaledCenter.z;
  }
}

// Base Pack Loading (offline inside APK!)
const progressMap = { cabin: 0, jeep: 0 };
function updateBaseProgress() {
  const pct = Math.round(((progressMap.cabin + progressMap.jeep) / 2) * 100);
  loadBarFill.style.width = `${pct}%`;
  loadPercent.textContent = `${pct}%`;
  if (pct >= 100) {
    loadingStatus.textContent = 'Base Pack ready! Tap PLAY GAME';
  }
}

function loadLocalGLB(key, url, onSuccess) {
  gltfLoader.load(
    url,
    (gltf) => {
      progressMap[key] = 1;
      updateBaseProgress();
      onSuccess(gltf);
    },
    (xhr) => {
      if (xhr.total > 0) {
        progressMap[key] = Math.min(1, xhr.loaded / xhr.total);
        updateBaseProgress();
      }
    },
    (err) => {
      progressMap[key] = 1;
      updateBaseProgress();
      loadingStatus.textContent = `Loaded with warning (${key})`;
      console.warn(`Failed loading ${url}:`, err);
    }
  );
}

loadLocalGLB('cabin', './assets/models/cabin.glb', (gltf) => {
  const model = gltf.scene;
  fitModelToGround(model, 13, true);
  model.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  cabinGroup.add(model);
});

loadLocalGLB('jeep', './assets/models/jeep.glb', (gltf) => {
  const model = gltf.scene;
  fitModelToGround(model, 4.4, true);
  // Orient jeep headlights forward (+Z)
  let headObj = null;
  model.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
    if (!headObj && c.name && /headlight/i.test(c.name)) headObj = c;
  });
  if (headObj) {
    model.updateMatrixWorld(true);
    const p = new THREE.Vector3();
    headObj.getWorldPosition(p);
    if (p.z < 0) model.rotation.y = Math.PI;
  }
  jeepGroup.add(model);
});

// Forest Road Map Pack Mounting (from IndexedDB or local web folder)
let forestLoaded = false;
function mountForestFromBuffer(arrayBuffer) {
  return new Promise((resolve, reject) => {
    gltfLoader.parse(
      arrayBuffer,
      '',
      (gltf) => {
        forestGroup.clear();
        const model = gltf.scene;
        fitModelToGround(model, 160, true);
        model.traverse((c) => {
          if (c.isMesh) {
            c.receiveShadow = true;
            c.castShadow = false;
          }
        });
        forestGroup.add(model);
        roadMesh.visible = false;
        forestLoaded = true;
        resolve(true);
      },
      (err) => reject(err)
    );
  });
}

async function refreshForestPackUI() {
  try {
    const cached = await getPackBlob(FOREST_PACK_KEY);
    if (cached) {
      const mb = (cached.size / (1024 * 1024)).toFixed(1);
      forestPackMeta.textContent = `${mb} MB · Saved offline on phone`;
      forestPackBar.style.width = '100%';
      forestDownloadBtn.textContent = forestLoaded ? 'LOADED' : 'LOAD MAP';
      forestDeleteBtn.classList.remove('hidden');
    } else {
      forestPackMeta.textContent = '~85.4 MB · Tap Download (saves offline)';
      forestPackBar.style.width = '0%';
      forestDownloadBtn.textContent = 'DOWNLOAD';
      forestDeleteBtn.classList.add('hidden');
    }
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      const usedMB = ((est.usage || 0) / (1024 * 1024)).toFixed(1);
      packStorageInfo.textContent = `App storage used: ${usedMB} MB`;
    }
  } catch (e) {
    console.warn('Storage UI check error:', e);
  }
}

async function tryAutoLoadForestPack() {
  try {
    const cached = await getPackBlob(FOREST_PACK_KEY);
    if (cached) {
      const buf = await cached.arrayBuffer();
      await mountForestFromBuffer(buf);
      showToast('Forest Road Map loaded from offline storage');
      refreshForestPackUI();
    }
  } catch (e) {
    console.warn('Auto forest load skipped:', e);
  }
}
tryAutoLoadForestPack();
refreshForestPackUI();

forestDownloadBtn.addEventListener('click', async () => {
  try {
    const cached = await getPackBlob(FOREST_PACK_KEY);
    if (cached && !forestLoaded) {
      forestDownloadBtn.textContent = 'LOADING...';
      const buf = await cached.arrayBuffer();
      await mountForestFromBuffer(buf);
      showToast('Forest Road Map activated!');
      refreshForestPackUI();
      return;
    }
    if (cached && forestLoaded) {
      showToast('Forest Road Map is already active');
      return;
    }

    forestDownloadBtn.disabled = true;
    forestDownloadBtn.textContent = '0%';
    const blob = await downloadPackWithProgress(
      FOREST_PACK_URL,
      FOREST_PACK_KEY,
      (received, total) => {
        const recMB = (received / (1024 * 1024)).toFixed(1);
        const totMB = total > 0 ? (total / (1024 * 1024)).toFixed(1) : '?';
        const pct = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 50;
        forestPackBar.style.width = `${pct}%`;
        forestPackMeta.textContent = `Downloading ${recMB} / ${totMB} MB...`;
        forestDownloadBtn.textContent = `${pct}%`;
      }
    );
    forestPackMeta.textContent = 'Loading 3D map into scene...';
    const buf = await blob.arrayBuffer();
    await mountForestFromBuffer(buf);
    showToast('Forest Road Map downloaded & saved!');
  } catch (err) {
    forestPackMeta.textContent = 'Download failed (push forest_road.glb to packs/ first)';
    showToast('Map download failed — check internet/GitHub packs');
    console.error(err);
  } finally {
    forestDownloadBtn.disabled = false;
    refreshForestPackUI();
  }
});

forestDeleteBtn.addEventListener('click', async () => {
  await deletePackBlob(FOREST_PACK_KEY);
  forestGroup.clear();
  roadMesh.visible = true;
  forestLoaded = false;
  showToast('Forest Road Map removed from storage');
  refreshForestPackUI();
});

// Game State
const state = {
  started: false,
  isRunning: false,
  isSitting: false,
  isDriving: false,
  isJumping: false,
  velY: 0,
  speed: 0,
  camYaw: Math.PI,
  camPitch: 0.28,
  camMode: 0,
  lightsOn: false,
  soundOn: true,
  joyX: 0,
  joyY: 0,
  walkPhase: 0,
  stamina: 100,
};

// Always start cleanly & show HUD immediately
startBtn.addEventListener('click', () => {
  state.started = true;
  startOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  sound.resume();
  showToast('Ready! Use Joystick + action buttons');
});

openPacksLobbyBtn.addEventListener('click', () => {
  refreshForestPackUI();
  packsModal.classList.remove('hidden');
});
packsBtn.addEventListener('click', () => {
  refreshForestPackUI();
  packsModal.classList.remove('hidden');
});
closePacksBtn.addEventListener('click', () => packsModal.classList.add('hidden'));

settingsBtn.addEventListener('click', () => settingsModal.classList.remove('hidden'));
closeSettingsBtn.addEventListener('click', () => settingsModal.classList.add('hidden'));
gfxButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    applyGraphicsPreset(btn.dataset.gfx);
    showToast(`Graphics: ${btn.dataset.gfx.toUpperCase()}`);
  });
});

// Action Buttons
btnRun.addEventListener('click', () => {
  if (hudEditor.isEditing() || state.isDriving) return;
  state.isRunning = !state.isRunning;
  state.isSitting = false;
  btnRun.classList.toggle('active', state.isRunning);
  btnSit.classList.remove('active');
});

btnSit.addEventListener('click', () => {
  if (hudEditor.isEditing() || state.isDriving) return;
  state.isSitting = !state.isSitting;
  state.isRunning = false;
  btnSit.classList.toggle('active', state.isSitting);
  btnRun.classList.remove('active');
});

btnJump.addEventListener('click', () => {
  if (hudEditor.isEditing() || state.isDriving || state.isJumping) return;
  state.isJumping = true;
  state.isSitting = false;
  btnSit.classList.remove('active');
  state.velY = 7.6;
});

btnDrive.addEventListener('click', () => {
  if (hudEditor.isEditing()) return;
  if (state.isDriving) {
    state.isDriving = false;
    playerRig.root.visible = true;
    playerRig.root.position.set(
      jeepGroup.position.x + Math.cos(jeepGroup.rotation.y) * 2.6,
      0,
      jeepGroup.position.z - Math.sin(jeepGroup.rotation.y) * 2.6
    );
    btnDrive.textContent = 'DRIVE';
    btnDrive.classList.remove('active');
    speedLabel.classList.add('hidden');
    showToast('Exited Jeep');
  } else {
    const dist = playerRig.root.position.distanceTo(jeepGroup.position);
    if (dist > 8.5) {
      showToast('Go closer to the Jeep to drive!');
      return;
    }
    state.isDriving = true;
    state.isSitting = false;
    state.isRunning = false;
    btnSit.classList.remove('active');
    btnRun.classList.remove('active');
    playerRig.root.visible = false;
    btnDrive.textContent = 'EXIT';
    btnDrive.classList.add('active');
    speedLabel.classList.remove('hidden');
    showToast('Driving 4x4 Jeep');
  }
});

camBtn.addEventListener('click', () => {
  state.camMode = (state.camMode + 1) % 3;
  showToast(['Chase Cam', 'Wide Cam', 'Close Cam'][state.camMode]);
});

lightsBtn.addEventListener('click', () => {
  state.lightsOn = !state.lightsOn;
  const power = state.lightsOn ? 85 : 0;
  headLightL.intensity = power;
  headLightR.intensity = power;
  lightsBtn.classList.toggle('accent', state.lightsOn);
  showToast(state.lightsOn ? 'Headlights ON' : 'Headlights OFF');
});

soundBtn.addEventListener('click', () => {
  state.soundOn = !state.soundOn;
  sound.setMuted(!state.soundOn);
  showToast(state.soundOn ? 'Sound ON' : 'Sound MUTED');
});

// Virtual Joystick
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

// Right-Side Touch Look Swipe
let lookPointerId = null;
let lastLookX = 0;
let lastLookY = 0;
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (hudEditor.isEditing() || e.clientX < window.innerWidth * 0.35) return;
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
  state.camYaw -= dx * 0.006;
  state.camPitch = THREE.MathUtils.clamp(state.camPitch + dy * 0.004, 0.08, 0.85);
});
window.addEventListener('pointerup', (e) => {
  if (e.pointerId === lookPointerId) lookPointerId = null;
});

// Minimap Draw
function drawMinimap() {
  const ctx = minimapCtx;
  const w = minimapCanvas.width;
  const h = minimapCanvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#0e1a12';
  ctx.fillRect(0, 0, w, h);

  const px = state.isDriving ? jeepGroup.position.x : playerRig.root.position.x;
  const pz = state.isDriving ? jeepGroup.position.z : playerRig.root.position.z;
  const scale = 1.4;

  const toMap = (x, z) => [w / 2 + (x - px) * scale, h / 2 + (z - pz) * scale];

  // Cabin dot
  const [cx, cz] = toMap(cabinGroup.position.x, cabinGroup.position.z);
  ctx.fillStyle = '#d4a373';
  ctx.fillRect(cx - 4, cz - 4, 8, 8);

  // Jeep dot
  const [jx, jz] = toMap(jeepGroup.position.x, jeepGroup.position.z);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(jx, jz, 4, 0, Math.PI * 2);
  ctx.fill();

  // Player dot (center)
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
    const fps = Math.round(fpsFrames / fpsAccum);
    fpsLabel.textContent = `${fps} FPS`;
    fpsFrames = 0;
    fpsAccum = 0;
  }

  if (state.isDriving) {
    const throttle = -state.joyY;
    const steer = -state.joyX;
    state.speed += throttle * 22 * dt;
    state.speed *= Math.pow(0.28, dt);
    state.speed = THREE.MathUtils.clamp(state.speed, -10, 26);

    if (Math.abs(state.speed) > 0.25) {
      const dir = state.speed >= 0 ? 1 : -1;
      jeepGroup.rotation.y += steer * 1.9 * dir * dt;
    }

    jeepGroup.position.x += Math.sin(jeepGroup.rotation.y) * state.speed * dt;
    jeepGroup.position.z += Math.cos(jeepGroup.rotation.y) * state.speed * dt;

    const kmh = Math.round(Math.abs(state.speed) * 4.2);
    speedLabel.textContent = `${kmh} km/h · 4x4`;
    speedBlurOverlay.style.opacity = kmh > 45 ? String(Math.min(0.75, (kmh - 45) / 80)) : '0';
    statusText.textContent = 'Driving Jeep';
  } else {
    speedBlurOverlay.style.opacity = '0';
    const mag = Math.hypot(state.joyX, state.joyY);
    if (mag > 0.08 && !state.isSitting) {
      const moveSpeed = state.isRunning ? 10.5 : 5.2;
      const forward = new THREE.Vector3(-Math.sin(state.camYaw), 0, -Math.cos(state.camYaw));
      const right = new THREE.Vector3(Math.cos(state.camYaw), 0, -Math.sin(state.camYaw));
      const moveDir = new THREE.Vector3()
        .addScaledVector(forward, -state.joyY)
        .addScaledVector(right, state.joyX)
        .normalize();

      playerRig.root.position.addScaledVector(moveDir, moveSpeed * mag * dt);
      playerRig.root.rotation.y = Math.atan2(moveDir.x, moveDir.z);

      state.walkPhase += dt * (state.isRunning ? 13 : 8);
      const swing = Math.sin(state.walkPhase) * (state.isRunning ? 0.75 : 0.45);
      playerRig.leftArmPivot.rotation.x = swing;
      playerRig.rightArmPivot.rotation.x = -swing;
      playerRig.leftLegPivot.rotation.x = -swing;
      playerRig.rightLegPivot.rotation.x = swing;
      playerRig.body.position.y = Math.abs(Math.sin(state.walkPhase)) * 0.06;
      statusText.textContent = state.isRunning ? 'Running' : 'Walking';
    } else if (state.isSitting) {
      playerRig.leftArmPivot.rotation.x = -0.35;
      playerRig.rightArmPivot.rotation.x = -0.35;
      playerRig.leftLegPivot.rotation.x = -1.25;
      playerRig.rightLegPivot.rotation.x = -1.25;
      playerRig.body.position.y = -0.45;
      statusText.textContent = 'Sitting';
    } else {
      playerRig.leftArmPivot.rotation.x *= 0.85;
      playerRig.rightArmPivot.rotation.x *= 0.85;
      playerRig.leftLegPivot.rotation.x *= 0.85;
      playerRig.rightLegPivot.rotation.x *= 0.85;
      playerRig.body.position.y *= 0.85;
      statusText.textContent = forestLoaded ? 'Forest Active · Ready' : 'Base Map · Ready';
    }

    // Jump Physics
    if (state.isJumping) {
      playerRig.root.position.y += state.velY * dt;
      state.velY -= 19.6 * dt;
      if (playerRig.root.position.y <= 0) {
        playerRig.root.position.y = 0;
        state.velY = 0;
        state.isJumping = false;
      }
    }
  }

  // Camera Follow
  const target = state.isDriving ? jeepGroup.position : playerRig.root.position;
  const dist = state.camMode === 1 ? 14 : state.camMode === 2 ? 5.5 : 9;
  const height = state.camMode === 1 ? 6.5 : 3.2;
  const desiredCam = new THREE.Vector3(
    target.x + Math.sin(state.camYaw) * dist * Math.cos(state.camPitch),
    target.y + height + Math.sin(state.camPitch) * dist * 0.65,
    target.z + Math.cos(state.camYaw) * dist * Math.cos(state.camPitch)
  );
  camera.position.lerp(desiredCam, Math.min(1, dt * 8));
  camera.lookAt(target.x, target.y + 1.6, target.z);

  if (state.started) drawMinimap();
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
