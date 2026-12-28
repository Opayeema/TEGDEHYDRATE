/**
 * @file scene.js
 * @description Three.js WebGL scene controller for the TEG-100 dehydration skid.
 * Builds composite vessels, absorber trays/packing, piping tubes with instanced
 * flow chevrons, fault FX meshes, day/night shift lighting, camera presets, and
 * pointer raycast selection.
 */

import { LECTURER_CONFIG, PALETTE, EQUIPMENT_SPECS, STREAM_PATHS } from './config.js';

/**
 * Displays the full-screen WebGL/CDN fallback notice.
 *
 * @param {string} [msg] - Optional human-readable error message.
 */
export function showFallback(msg) {
  const fb = document.getElementById('webgl-fallback');
  const mEl = document.getElementById('webgl-fallback-msg');
  if (mEl && msg) mEl.textContent = msg;
  if (fb) fb.classList.add('open');
}

/**
 * Dynamically imports Three.js ESM modules from the CDN configured in LECTURER_CONFIG.
 * The service worker caches these modules (CacheFirst) so offline launches succeed
 * after the first visit.
 *
 * @returns {Promise<{THREE: object, OrbitControls: Function, RoomEnvironment: Function}>}
 */
export async function loadThreeEngine() {
  try {
    const [threeMod, orbitMod, roomMod] = await Promise.all([
      import(/* @vite-ignore */ LECTURER_CONFIG.threeCdn.core),
      import(/* @vite-ignore */ LECTURER_CONFIG.threeCdn.orbitControls),
      import(/* @vite-ignore */ LECTURER_CONFIG.threeCdn.roomEnvironment),
    ]);
    return {
      THREE: threeMod,
      OrbitControls: orbitMod.OrbitControls,
      RoomEnvironment: roomMod.RoomEnvironment,
    };
  } catch (err) {
    showFallback('Unable to load Three.js 3D engine from CDN. Check network access and reload.');
    throw err;
  }
}

/**
 * Initializes the Three.js scene, lighting, equipment meshes, piping, and input handlers.
 *
 * @param {{
 *   THREE: object,
 *   OrbitControls: Function,
 *   RoomEnvironment: Function,
 *   state: object,
 *   callbacks: {
 *     onActivity: () => void,
 *     onToggleCinema: (force?: boolean) => void,
 *     onSyncHud: () => void,
 *     onSelectUnit: (unitId: string) => void,
 *     onCloseDrawer: () => void,
 *     onClosePopover: () => void,
 *   }
 * }} ctx - Engine modules, shared state, and UI event callbacks.
 * @returns {object} Scene controller API consumed by ui.js and main.js.
 */
export function createSceneController({ THREE, OrbitControls, RoomEnvironment, state, callbacks }) {
  const mountEl = document.getElementById('canvas-mount');
  let renderer, scene, camera, controls;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    showFallback('WebGL context could not be initialized on this device.');
    throw e;
  }
  
  const glCtx = renderer.getContext();
  const dbgInfo = glCtx.getExtension('WEBGL_debug_renderer_info');
  const glRendererName = dbgInfo ? String(glCtx.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL)) : '';
  const isSoftwareGl = /SwiftShader|llvmpipe|Software Rasterizer|WARP/i.test(glRendererName);
  
  // Auto-select starter quality tier on first load
  if (isSoftwareGl || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4)) {
    state.qualityTier = isSoftwareGl ? 'light' : 'balanced';
  } else if (window.innerWidth >= 1280) {
    state.qualityTier = 'high';
  }
  
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setSize(window.innerWidth, window.innerHeight);
  mountEl.appendChild(renderer.domElement);
  
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1b2228);
  scene.fog = new THREE.FogExp2(0x1b2228, 0.015);
  
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.65;
  
  camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.2, 160);
  camera.position.set(0.4, 8.9, 19.2);
  
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.minDistance = 4.2;
  controls.maxDistance = 36;
  controls.target.set(-0.4, 2.0, 0);
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  
  // Lights & Day/Night Sky
  const hemiLight = new THREE.HemisphereLight(0xdce6ea, 0x2a2622, 0.72);
  scene.add(hemiLight);
  
  const sunLight = new THREE.DirectionalLight(0xfff1dc, 1.85);
  sunLight.position.set(16, 22, 12);
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 55;
  sunLight.shadow.camera.left = -16;
  sunLight.shadow.camera.right = 16;
  sunLight.shadow.camera.top = 14;
  sunLight.shadow.camera.bottom = -14;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);
  
  const floodLights = [];
  const floodBulbs = [];
  const floodMat = new THREE.MeshBasicMaterial({ color: 0xf4e3b8 });
  const floodPoleMat = new THREE.MeshStandardMaterial({ color: 0x3b4449, metalness: 0.7, roughness: 0.45 });
  [[-11.8, -6.4], [10.6, -6.4], [-11.8, 5.2], [10.6, 5.2]].forEach(([fx, fz]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 7.6, 8), floodPoleMat);
    pole.position.set(fx, 3.8, fz);
    scene.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.35), floodPoleMat);
    head.position.set(fx, 7.65, fz);
    head.lookAt(0, 1.5, 0);
    scene.add(head);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.12), floodMat);
    bulb.position.set(fx * 0.96, 7.55, fz * 0.96);
    bulb.lookAt(0, 1.5, 0);
    scene.add(bulb);
    floodBulbs.push(bulb);
    const pt = new THREE.PointLight(0xffe1aa, 0.6, 24, 1.4);
    pt.position.set(fx * 0.92, 7.3, fz * 0.92);
    scene.add(pt);
    floodLights.push(pt);
  });
  
  // Sky Dome
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 4; skyCanvas.height = 128;
  const skyCtx = skyCanvas.getContext('2d');
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(78, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false, fog: false })
  );
  scene.add(skyDome);
  
  function applyQualityTier(tier) {
    state.qualityTier = tier;
    const effectiveTier = isSoftwareGl ? 'light' : tier;
    if (effectiveTier === 'light') {
      renderer.setPixelRatio(1);
      renderer.shadowMap.enabled = false;
      sunLight.castShadow = false;
    } else if (effectiveTier === 'balanced') {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      sunLight.castShadow = true;
    } else {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      sunLight.castShadow = true;
    }
  }
  applyQualityTier(state.qualityTier);
  
  // Ground & Industrial Concrete/Gravel Pad + Steel Skid
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x24282b, roughness: 0.95, metalness: 0.05 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  
  const padMat = new THREE.MeshStandardMaterial({ color: 0x30363b, roughness: 0.88, metalness: 0.08 });
  const concretePad = new THREE.Mesh(new THREE.BoxGeometry(24.5, 0.14, 12.8), padMat);
  concretePad.position.set(-0.5, 0.07, -0.6);
  concretePad.receiveShadow = true;
  scene.add(concretePad);
  
  const skidMat = new THREE.MeshStandardMaterial({ color: 0x454f55, roughness: 0.52, metalness: 0.68 });
  const skidDeck = new THREE.Mesh(new THREE.BoxGeometry(21.2, 0.24, 9.8), skidMat);
  skidDeck.position.set(-0.6, 0.2, -0.5);
  skidDeck.receiveShadow = true;
  scene.add(skidDeck);
  
  // Perimeter Fence Posts (InstancedMesh)
  const fencePositions = [];
  for (let x = -12; x <= 11; x += 2.3) {
    fencePositions.push([x, -6.8], [x, 5.6]);
  }
  for (let z = -4.6; z <= 3.6; z += 2.2) {
    fencePositions.push([-12, z], [11, z]);
  }
  const fenceGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.35, 6);
  const fenceInst = new THREE.InstancedMesh(fenceGeo, floodPoleMat, fencePositions.length);
  const dummy = new THREE.Object3D();
  fencePositions.forEach(([fx, fz], idx) => {
    dummy.position.set(fx, 0.72, fz);
    dummy.updateMatrix();
    fenceInst.setMatrixAt(idx, dummy.matrix);
  });
  scene.add(fenceInst);
  
  // Materials
  const steelMat = new THREE.MeshStandardMaterial({ color: PALETTE.steel, roughness: 0.38, metalness: 0.74 });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: PALETTE.steelDark, roughness: 0.45, metalness: 0.78 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc29848, roughness: 0.34, metalness: 0.82 });
  const dangerOrangeMat = new THREE.MeshStandardMaterial({ color: PALETTE.flame, roughness: 0.42, metalness: 0.35 });
  const xrayShellMat = new THREE.MeshPhysicalMaterial({
    color: 0x99a6ad, roughness: 0.25, metalness: 0.35, transparent: true, opacity: state.xrayOpacity,
    depthWrite: false, side: THREE.DoubleSide,
  });
  const glassFluidMat = (color) => new THREE.MeshStandardMaterial({
    color, roughness: 0.22, metalness: 0.1, transparent: true, opacity: 0.78,
  });
  
  // Equipment Interactive Registry
  const clickableTargets = [];
  const unitGroups = {};
  const unitBeacons = {};
  const unitSprites = {};
  
  function registerUnit(unitId, group, beaconY = 3.2) {
    unitGroups[unitId] = group;
    group.userData.unitId = unitId;
    group.traverse((obj) => {
      if (obj.isMesh) {
        obj.userData.unitId = unitId;
        obj.castShadow = true;
        obj.receiveShadow = true;
        clickableTargets.push(obj);
      }
    });
  
    // Alarm beacon sphere on top of unit
    const bGeo = new THREE.SphereGeometry(0.14, 10, 10);
    const bMat = new THREE.MeshBasicMaterial({ color: PALETTE.healthy });
    const beacon = new THREE.Mesh(bGeo, bMat);
    beacon.position.set(0, beaconY, 0);
    group.add(beacon);
    unitBeacons[unitId] = beacon;
  
    // Crisp P&ID tag sprite
    const c = document.createElement('canvas');
    c.width = 192; c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#14181B';
    g.fillRect(4, 10, 184, 44);
    g.strokeStyle = '#5FD0C4';
    g.lineWidth = 4;
    g.strokeRect(4, 10, 184, 44);
    g.fillStyle = '#ECE8DF';
    g.font = 'bold 28px monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(unitId, 96, 33);
    const spTex = new THREE.CanvasTexture(c);
    spTex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: spTex, depthTest: false }));
    sp.scale.set(1.25, 0.42, 1);
    sp.position.set(0, beaconY + 0.48, 0);
    sp.userData.unitId = unitId;
    group.add(sp);
    unitSprites[unitId] = sp;
    clickableTargets.push(sp);
  }
  
  // 1. V-101 ABSORBER / CONTACTOR (tallest column at -6.8, 0.26, 0)
  const v101 = new THREE.Group();
  v101.position.set(-6.8, 0.26, 0);
  const v101Shell = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 5.8, 24, 1, true), xrayShellMat);
  v101Shell.position.y = 3.1;
  v101.add(v101Shell);
  const v101TopHead = new THREE.Mesh(new THREE.SphereGeometry(0.68, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), steelMat);
  v101TopHead.position.y = 6.0;
  v101.add(v101TopHead);
  const v101BotHead = new THREE.Mesh(new THREE.SphereGeometry(0.68, 20, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), steelMat);
  v101BotHead.position.y = 0.25;
  v101.add(v101BotHead);
  const v101Skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.72, 0.45, 20), darkSteelMat);
  v101Skirt.position.y = 0.1;
  v101.add(v101Skirt);
  // Mist extractor pad near top
  const mistPad = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.2, 18), new THREE.MeshStandardMaterial({ color: 0xb6bec2, metalness: 0.6, roughness: 0.7 }));
  mistPad.position.y = 5.65;
  v101.add(mistPad);
  // Inlet scrubber liquid boot bottom
  const v101BootFluid = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.55, 18), glassFluidMat(PALETTE.richTeg));
  v101BootFluid.position.y = 0.6;
  v101.add(v101BootFluid);
  // Dynamic Internals group (Trays or Structured Packing)
  const v101Internals = new THREE.Group();
  v101.add(v101Internals);
  const trayFluidMeshes = [];
  function rebuildAbsorberInternals() {
    while (v101Internals.children.length > 0) {
      const ch = v101Internals.children.pop();
      v101Internals.remove(ch);
    }
    trayFluidMeshes.length = 0;
    const n = state.params.numTrays;
    const yMin = 1.65, yMax = 5.05;
    if (state.params.internalsType === 'trays') {
      for (let i = 0; i < n; i++) {
        const y = yMin + ((i + 0.5) / n) * (yMax - yMin);
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.04, 18), darkSteelMat);
        plate.position.y = y;
        v101Internals.add(plate);
        const fluidMat = new THREE.MeshStandardMaterial({ color: PALETTE.leanTeg, transparent: true, opacity: 0.85, roughness: 0.3 });
        const fluid = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.09, 18), fluidMat);
        fluid.position.y = y + 0.065;
        fluid.userData.trayIndex = i + 1;
        v101Internals.add(fluid);
        trayFluidMeshes.push(fluid);
        // Alternating downcomer bar
        const dc = new THREE.Mesh(new THREE.BoxGeometry(0.14, (yMax - yMin) / n * 0.75, 0.42), darkSteelMat);
        dc.position.set(i % 2 === 0 ? 0.42 : -0.42, y - 0.12, 0);
        v101Internals.add(dc);
      }
    } else {
      for (let b = 0; b < 3; b++) {
        const y = 2.1 + b * 1.15;
        const pack = new THREE.Mesh(new THREE.CylinderGeometry(0.61, 0.61, 0.85, 18), new THREE.MeshStandardMaterial({
          color: b === 0 ? PALETTE.richTeg : b === 1 ? 0xcf9448 : PALETTE.leanTeg,
          roughness: 0.65, metalness: 0.35, wireframe: false, transparent: true, opacity: 0.86,
        }));
        pack.position.y = y;
        v101Internals.add(pack);
        trayFluidMeshes.push(pack);
      }
    }
  }
  rebuildAbsorberInternals();
  // Side ladder & top service platform on V-101
  const v101Plat = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.06, 16), darkSteelMat);
  v101Plat.position.y = 5.45;
  v101.add(v101Plat);
  const v101Lad = new THREE.Mesh(new THREE.BoxGeometry(0.08, 5.5, 0.25), brassMat);
  v101Lad.position.set(-0.76, 2.75, 0);
  v101.add(v101Lad);
  scene.add(v101);
  registerUnit('V-101', v101, 6.85);
  
  // 2. E-101 GAS-GLYCOL COOLER (-4.2, 0.26, -2.2)
  const e101 = new THREE.Group();
  e101.position.set(-4.2, 0.26, -2.2);
  const e101Body = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 2.1, 16), steelMat);
  e101Body.rotation.z = Math.PI / 2;
  e101Body.position.y = 1.25;
  e101.add(e101Body);
  const e101Stand = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.95, 0.55), darkSteelMat);
  e101Stand.position.y = 0.48;
  e101.add(e101Stand);
  scene.add(e101);
  registerUnit('E-101', e101, 1.85);
  
  // 3. V-102 FLASH TANK (-2.0, 0.26, 1.6)
  const v102 = new THREE.Group();
  v102.position.set(-2.0, 0.26, 1.6);
  const v102Body = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.65, 18), xrayShellMat);
  v102Body.position.y = 1.1;
  v102.add(v102Body);
  const v102Cap = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), steelMat);
  v102Cap.position.y = 1.92;
  v102.add(v102Cap);
  const v102Fluid = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.9, 16), glassFluidMat(PALETTE.richTeg));
  v102Fluid.position.y = 0.72;
  v102.add(v102Fluid);
  const v102SightMat = new THREE.MeshStandardMaterial({ color: 0xb8642e, roughness: 0.2 });
  const v102Sight = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.95, 10), v102SightMat);
  v102Sight.position.set(0.58, 1.05, 0.12);
  v102.add(v102Sight);
  scene.add(v102);
  registerUnit('V-102', v102, 2.75);
  
  // 4. F-101 SOLIDS & CARBON FILTER (0.6, 0.26, 1.8)
  const f101 = new THREE.Group();
  f101.position.set(0.6, 0.26, 1.8);
  const f101Can = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.45, 16), steelMat);
  f101Can.position.set(-0.22, 0.9, 0);
  f101.add(f101Can);
  const f101Carb = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.25, 16), darkSteelMat);
  f101Carb.position.set(0.34, 0.82, 0);
  f101.add(f101Carb);
  scene.add(f101);
  registerUnit('F-101', f101, 2.2);
  
  // 5. E-102 LEAN-RICH EXCHANGER (2.8, 0.26, 0.8)
  const e102 = new THREE.Group();
  e102.position.set(2.8, 0.26, 0.8);
  const e102Core = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.78, 0.7), steelMat);
  e102Core.position.y = 0.95;
  e102.add(e102Core);
  const e102Stand = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.56, 0.55), darkSteelMat);
  e102Stand.position.y = 0.28;
  e102.add(e102Stand);
  scene.add(e102);
  registerUnit('E-102', e102, 1.9);
  
  // 6. H-101 REBOILER + V-104 SURGE DRUM + V-103 STILL COLUMN (around 6.2, 0.26, 0.2)
  const h101 = new THREE.Group();
  h101.position.set(6.2, 0.26, 0.2);
  const h101Shell = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 2.8, 20), xrayShellMat);
  h101Shell.rotation.z = Math.PI / 2;
  h101Shell.position.y = 1.9;
  h101.add(h101Shell);
  const h101Fluid = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 2.6, 18), glassFluidMat(PALETTE.leanTeg));
  h101Fluid.rotation.z = Math.PI / 2;
  h101Fluid.position.y = 1.72;
  h101.add(h101Fluid);
  const fireTubeMat = new THREE.MeshStandardMaterial({ color: 0x6b452e, emissive: PALETTE.flame, emissiveIntensity: 0.45, roughness: 0.45 });
  const h101Tube = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 2.35, 14), fireTubeMat);
  h101Tube.rotation.z = Math.PI / 2;
  h101Tube.position.y = 1.65;
  h101.add(h101Tube);
  const burnerBox = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.72, 0.72), dangerOrangeMat);
  burnerBox.position.set(1.55, 1.75, 0);
  h101.add(burnerBox);
  const flueStack = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 2.8, 12), darkSteelMat);
  flueStack.position.set(-1.15, 3.25, -0.35);
  h101.add(flueStack);
  const flameCone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 12), new THREE.MeshBasicMaterial({ color: PALETTE.flame }));
  flameCone.rotation.z = Math.PI / 2;
  flameCone.position.set(1.0, 1.65, 0);
  h101.add(flameCone);
  scene.add(h101);
  registerUnit('H-101', h101, 3.3);
  
  // V-104 Surge Accumulator alongside H-101
  const v104 = new THREE.Group();
  v104.position.set(6.2, 0.26, 1.55);
  const v104Body = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 2.4, 18), xrayShellMat);
  v104Body.rotation.z = Math.PI / 2;
  v104Body.position.y = 0.65;
  v104.add(v104Body);
  const v104Fluid = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 2.25, 16), glassFluidMat(PALETTE.leanTeg));
  v104Fluid.rotation.z = Math.PI / 2;
  v104Fluid.position.y = 0.56;
  v104.add(v104Fluid);
  const v104SightMat = new THREE.MeshStandardMaterial({ color: PALETTE.leanTeg, roughness: 0.2 });
  const v104Sight = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.88, 10), v104SightMat);
  v104Sight.position.set(0.3, 0.68, 0.58);
  v104.add(v104Sight);
  scene.add(v104);
  registerUnit('V-104', v104, 1.55);
  
  // V-103 Still Column atop H-101
  const v103 = new THREE.Group();
  v103.position.set(5.6, 0.26, 0.2);
  const v103Col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 2.5, 16), steelMat);
  v103Col.position.y = 3.5;
  v103.add(v103Col);
  const v103Reflux = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.45, 16), darkSteelMat);
  v103Reflux.position.y = 4.45;
  v103.add(v103Reflux);
  scene.add(v103);
  registerUnit('V-103', v103, 5.25);
  
  // 7. P-101 GLYCOL CIRCULATION PUMP (1.6, 0.26, -2.2)
  const p101 = new THREE.Group();
  p101.position.set(1.6, 0.26, -2.2);
  const p101Base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.28, 0.72), darkSteelMat);
  p101Base.position.y = 0.14;
  p101.add(p101Base);
  const p101Motor = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.65, 14), steelMat);
  p101Motor.rotation.z = Math.PI / 2;
  p101Motor.position.set(-0.22, 0.55, 0);
  p101.add(p101Motor);
  const p101Impeller = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.42), brassMat);
  p101Impeller.position.set(0.36, 0.55, 0);
  p101.add(p101Impeller);
  scene.add(p101);
  registerUnit('P-101', p101, 1.35);
  
  // 8. FL-101 FLARE STACK (-6.5, 0.26, -4.4)
  const fl101 = new THREE.Group();
  fl101.position.set(-6.5, 0.26, -4.4);
  const flMast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 5.1, 12), darkSteelMat);
  flMast.position.y = 2.55;
  fl101.add(flMast);
  const flTip = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.14, 0.45, 12), dangerOrangeMat);
  flTip.position.y = 5.2;
  fl101.add(flTip);
  const flFlame = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.1, 12), new THREE.MeshBasicMaterial({ color: PALETTE.flame }));
  flFlame.position.y = 5.85;
  fl101.add(flFlame);
  const flLight = new THREE.PointLight(PALETTE.flame, 1.4, 14, 1.6);
  flLight.position.set(0, 6.0, 0);
  fl101.add(flLight);
  scene.add(fl101);
  registerUnit('FL-101', fl101, 6.6);
  
  // 9. INLINE CONTROL VALVES (LCV-101, LCV-102, PCV-102)
  function createValveUnit(id, x, y, z) {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.4, 10), brassMat);
    body.rotation.z = Math.PI / 2;
    grp.add(body);
    const act = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.2, 12), dangerOrangeMat);
    act.position.y = 0.34;
    grp.add(act);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.32, 8), steelMat);
    stem.position.y = 0.17;
    grp.add(stem);
    scene.add(grp);
    registerUnit(id, grp, 0.72);
    return grp;
  }
  createValveUnit('LCV-101', -4.4, 0.45, 1.6);
  createValveUnit('LCV-102', -0.7, 0.7, 1.8);
  createValveUnit('PCV-102', -3.8, 2.35, -1.8);
  
  // =========================================================================
  // PIPING TUBES & INSTANCED STREAM CHEVRONS
  // =========================================================================
  const pipeData = [];
  const totalChevronsPerPipe = isSoftwareGl ? 6 : 10;
  const totalChevrons = STREAM_PATHS.length * totalChevronsPerPipe;
  const chevronGeo = new THREE.ConeGeometry(0.09, 0.24, 6);
  chevronGeo.rotateX(Math.PI / 2);
  const chevronMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const chevronInst = new THREE.InstancedMesh(chevronGeo, chevronMat, totalChevrons);
  scene.add(chevronInst);
  
  STREAM_PATHS.forEach((sp, pipeIdx) => {
    const vectors = sp.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const curve = new THREE.CatmullRomCurve3(vectors, false, 'catmullrom', 0.15);
    const tubeGeo = new THREE.TubeGeometry(curve, 32, sp.radius, 8, false);
    const tubeMat = new THREE.MeshStandardMaterial({
      color: sp.color, roughness: 0.36, metalness: 0.45, transparent: true, opacity: 0.52,
    });
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    tube.castShadow = true;
    scene.add(tube);
    pipeData.push({ ...sp, curve, pipeIdx, colorObj: new THREE.Color(sp.color) });
    for (let k = 0; k < totalChevronsPerPipe; k++) {
      chevronInst.setColorAt(pipeIdx * totalChevronsPerPipe + k, new THREE.Color(sp.color));
    }
  });
  if (chevronInst.instanceColor) chevronInst.instanceColor.needsUpdate = true;
  
  // =========================================================================
  // FAULT 3D VISUAL FX MESHES (FIRE, GAS LEAK, SPILL, STILL STEAM, FOAM)
  // =========================================================================
  const spillMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.25, 0.03, 18),
    new THREE.MeshStandardMaterial({ color: PALETTE.richTeg, roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.85 })
  );
  spillMesh.position.set(1.6, 0.34, -2.2);
  spillMesh.visible = false;
  scene.add(spillMesh);
  
  const leakCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.55, 1.8, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffe48c, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
  );
  leakCone.position.set(-4.9, 1.8, -3.1);
  leakCone.rotation.z = -Math.PI / 3;
  leakCone.visible = false;
  scene.add(leakCone);
  
  const fireGroup = new THREE.Group();
  fireGroup.position.set(7.4, 2.2, 0.2);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(
      new THREE.ConeGeometry(0.32 + i * 0.06, 1.15 + i * 0.15, 10),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? PALETTE.flame : PALETTE.wetGas })
    );
    f.position.set((i - 1.5) * 0.25, 0.35, ((i % 2) - 0.5) * 0.28);
    fireGroup.add(f);
  }
  fireGroup.visible = false;
  scene.add(fireGroup);
  
  const steamPuffs = [];
  const steamMat = new THREE.MeshBasicMaterial({ color: PALETTE.vapor, transparent: true, opacity: 0.45 });
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.18 + (i % 3) * 0.06, 8, 8), steamMat);
    p.position.set(5.6, 4.9 + i * 0.25, 0.2);
    scene.add(p);
    steamPuffs.push(p);
  }
  
  // Selection Highlight Ring
  const selectRing = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.02, 24),
    new THREE.MeshBasicMaterial({ color: PALETTE.dryGas, side: THREE.DoubleSide })
  );
  selectRing.rotation.x = -Math.PI / 2;
  selectRing.position.y = 0.35;
  selectRing.visible = false;
  scene.add(selectRing);
  
  // =========================================================================
  // DAY / NIGHT CYCLE, CAMERA PRESETS, TAP SELECTION & WORLD-TO-SCREEN ANCHOR
  // =========================================================================
  function updateSkyAndShiftLighting(shiftHour) {
    // shiftHour in 0..24
    const t = ((shiftHour % 24) + 24) % 24;
    const dayFrac = Math.max(0, Math.sin(((t - 6) / 12) * Math.PI)); // 1 at noon, 0 at night
    const topC = new THREE.Color().lerpColors(new THREE.Color(0x0b1014), new THREE.Color(0x283a44), dayFrac);
    const botC = new THREE.Color().lerpColors(new THREE.Color(0x161a1d), new THREE.Color(0x646f73), dayFrac);
    const grad = skyCtx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#' + topC.getHexString());
    grad.addColorStop(0.55, '#' + botC.getHexString());
    grad.addColorStop(1, '#14181B');
    skyCtx.fillStyle = grad;
    skyCtx.fillRect(0, 0, 4, 128);
    skyTex.needsUpdate = true;
  
    scene.fog.color.copy(botC);
    sunLight.intensity = 0.25 + dayFrac * 1.75;
    hemiLight.intensity = 0.35 + dayFrac * 0.45;
    const floodStrength = (1 - dayFrac) * 1.9 + 0.15;
    for (const fl of floodLights) fl.intensity = floodStrength;
  }
  updateSkyAndShiftLighting(state.shiftHour);
  
  function setCameraPreset(preset) {
    state.cameraPreset = preset;
    const map = {
      overview: { pos: [0.4, 8.9, 19.2], look: [-0.4, 2.0, 0] },
      absorber: { pos: [-2.2, 5.2, 7.6], look: [-6.8, 3.4, 0] },
      regen: { pos: [8.8, 5.0, 7.8], look: [5.4, 2.2, 0.2] },
      pump: { pos: [1.5, 4.2, -7.2], look: [1.5, 0.9, -1.6] },
      flare: { pos: [-2.8, 5.8, -8.5], look: [-6.2, 3.6, -4.0] },
    };
    const cfg = map[preset] || map.overview;
    state.camTargetPos = new THREE.Vector3(...cfg.pos);
    state.camTargetLook = new THREE.Vector3(...cfg.look);
  }
  
  function focusUnitCamera(unitId) {
    const spec = EQUIPMENT_SPECS[unitId];
    if (!spec) return;
    const target = new THREE.Vector3(...spec.cam);
    const offset = camera.position.clone().sub(controls.target).normalize().multiplyScalar(spec.dist);
    if (offset.y < 1.8) offset.y = 2.4;
    state.camTargetLook = target;
    state.camTargetPos = target.clone().add(offset);
  }
  
  // Raycast tap vs drag + double-tap restore
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let ptrDown = null;
  let lastTapMs = 0;
  
  renderer.domElement.addEventListener('pointerdown', (e) => {
    callbacks.onActivity();
    ptrDown = { x: e.clientX, y: e.clientY, t: performance.now() };
    state.camTargetPos = null;
    state.camTargetLook = null;
  });
  
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!ptrDown) return;
    const dx = e.clientX - ptrDown.x;
    const dy = e.clientY - ptrDown.y;
    const dist = Math.hypot(dx, dy);
    const dt = performance.now() - ptrDown.t;
    ptrDown = null;
    if (dist > 10 || dt > 2500 || state.screen !== 'playing') return;
  
    const now = performance.now();
    if (now - lastTapMs < 280) {
      if (state.cinemaMode) callbacks.onToggleCinema(false);
      state.hudHiddenIdle = false;
      callbacks.onSyncHud();
    }
    lastTapMs = now;
  
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(clickableTargets, false);
    if (hits.length > 0 && hits[0].object.userData.unitId) {
      callbacks.onSelectUnit(hits[0].object.userData.unitId);
    } else {
      if (state.activeDrawer) callbacks.onCloseDrawer();
      callbacks.onClosePopover();
    }
  });
  
  function updatePopoverScreenAnchor() {
    const pop = document.getElementById('unit-popover');
    if (!state.selectedUnitId || !pop.classList.contains('open')) return;
    const spec = EQUIPMENT_SPECS[state.selectedUnitId];
    if (!spec) return;
    const v = new THREE.Vector3(...spec.anchor).project(camera);
    if (v.z < -1 || v.z > 1) {
      pop.style.opacity = '0.25';
      return;
    }
    pop.style.opacity = '1';
    const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
    const pw = pop.offsetWidth || 236;
    const ph = pop.offsetHeight || 190;
    const left = Math.min(window.innerWidth - pw - 12, Math.max(70, sx + 14));
    const top = Math.min(window.innerHeight - ph - 12, Math.max(54, sy - ph * 0.45));
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  const tmpPos = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpTarget = new THREE.Vector3();
  const tmpMat4 = new THREE.Matrix4();

  /**
   * Synchronizes all animated 3D visuals (impeller, burner flame, vessel fluids,
   * tray colors, flare, fault FX, steam puffs, alarm beacons, and flow chevrons).
   *
   * @param {number} dt - Frame delta time in seconds.
   * @param {number} elapsed - Accumulated simulation time in seconds.
   */
  function updateSceneVisuals(dt, elapsed) {
    const m = state.metrics;
  
    // Pump impeller & cavitation shake
    if (!m.isPumpDead) {
      p101Impeller.rotation.x += dt * (4 + m.glycolGpm * 0.6);
    }
    p101.position.x = 1.6 + (m.pumpCavitate ? Math.sin(elapsed * 42) * 0.035 : 0);
  
    // Reboiler burner flame & fire tube glow
    flameCone.visible = !m.burnerOut;
    if (!m.burnerOut) {
      const s = 0.8 + (m.reboilerDutyMMBtuHr / 2.2) * 0.5 + Math.sin(elapsed * 18) * 0.08;
      flameCone.scale.set(s, s, s);
    }
    fireTubeMat.emissiveIntensity = m.burnerOut ? 0.04 : (0.35 + Math.max(0, m.effectiveReboilerT - 180) * 0.03);
    reboilerCutawaySync();
  
    // Vessel fluids & sight glasses
    v102Fluid.scale.y = Math.max(0.2, state.levels.flashTankLevelPct / 58);
    v104Fluid.scale.x = Math.max(0.25, state.levels.surgeLevelPct / 58);
    const darkSight = state.params.faults.some((f) => ['ctl_sight_fouled', 'gly_solids', 'gly_degradation', 'gly_hydrocarbon'].includes(f));
    v102SightMat.color.setHex(darkSight ? 0x261d17 : PALETTE.richTeg);
    v104SightMat.color.setHex(darkSight ? 0x261d17 : PALETTE.leanTeg);
  
    // Tray fluid color gradient (lean gold -> rich burnt orange)
    const isFoaming = state.params.faults.includes('abs_foaming') || state.params.faults.includes('gly_chemical');
    trayFluidMeshes.forEach((mesh, idx) => {
      const pt = m.trayProfile[idx];
      if (!pt || !mesh.material) return;
      const c = new THREE.Color(PALETTE.leanTeg).lerp(new THREE.Color(PALETTE.richTeg), pt.waterLoadingFrac);
      if (isFoaming) c.lerp(new THREE.Color(0xf4efe6), 0.45);
      mesh.material.color.copy(c);
    });
  
    // Flare stack height
    const flScale = 0.6 + Math.min(2.2, m.ventGasMscfd / 6);
    flFlame.scale.set(flScale * 0.85, flScale + Math.sin(elapsed * 14) * 0.14, flScale * 0.85);
    flLight.intensity = 0.9 + flScale * 0.8;
  
    // Fault FX meshes
    spillMesh.visible = m.spillHazard;
    leakCone.visible = m.gasLeak;
    if (m.gasLeak) leakCone.scale.setScalar(1 + Math.sin(elapsed * 15) * 0.15);
    fireGroup.visible = m.reboilerFire;
    if (m.reboilerFire) {
      fireGroup.children.forEach((f, i) => {
        f.scale.y = 0.85 + Math.sin(elapsed * 16 + i) * 0.25;
      });
    }
  
    // Still overhead steam puffs
    steamPuffs.forEach((p, idx) => {
      const ph = (elapsed * (m.burnerOut ? 0.2 : 0.7) + idx / steamPuffs.length) % 1;
      p.position.y = 4.9 + ph * 2.4;
      p.position.x = 5.6 + Math.sin(elapsed * 2 + idx) * 0.14;
      p.scale.setScalar(0.6 + ph * 1.1);
    });
  
    // Equipment alarm beacons
    Object.keys(unitBeacons).forEach((uid) => {
      const alm = m.alarms.filter((a) => a.equipmentId === uid);
      const col = alm.some((a) => a.severity === 'CRIT') ? PALETTE.alarm : alm.length > 0 ? PALETTE.wetGas : PALETTE.healthy;
      unitBeacons[uid].material.color.setHex(col);
    });
  
    // Instanced pipe flow chevrons
    pipeData.forEach((pd) => {
      let spd = 0.18;
      if (pd.flowKey === 'gas') spd = (m.effectiveGasFlow / 45) * 0.34;
      else if (pd.flowKey === 'glycol') spd = m.isPumpDead ? 0 : (m.glycolGpm / 5.5) * 0.24;
      else if (pd.flowKey === 'vent') spd = (m.ventGasMscfd / 3.5) * 0.26;
      for (let k = 0; k < totalChevronsPerPipe; k++) {
        const u = ((elapsed * spd + k / totalChevronsPerPipe) % 1 + 1) % 1;
        pd.curve.getPointAt(u, tmpPos);
        pd.curve.getTangentAt(u, tmpTan);
        tmpTarget.copy(tmpPos).add(tmpTan);
        dummy.position.copy(tmpPos);
        dummy.lookAt(tmpTarget);
        const sc = spd === 0 ? 0.001 : 1;
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        chevronInst.setMatrixAt(pd.pipeIdx * totalChevronsPerPipe + k, dummy.matrix);
      }
    });
    chevronInst.instanceMatrix.needsUpdate = true;
  }
  
  function reboilerCutawaySync() {
    h101Shell.material = state.cutawayReboiler ? xrayShellMat : steelMat;
  }

  /** Updates the X-ray transparency of the V-101 absorber shell. */
  function setXrayOpacity(opacity) {
    xrayShellMat.opacity = opacity;
  }

  /** Shows the glowing ground selection ring under the given unit tag. */
  function showSelectionRing(unitId) {
    const grp = unitGroups[unitId];
    if (grp) {
      selectRing.position.set(grp.position.x, 0.36, grp.position.z);
      selectRing.visible = true;
    }
  }

  /** Hides the ground selection ring. */
  function hideSelectionRing() {
    selectRing.visible = false;
  }

  /** Smoothly damps the camera toward an active preset or unit target. */
  function stepCameraDamping(rawDt) {
    if (state.camTargetPos && state.camTargetLook) {
      const damp = 1 - Math.exp(-6 * rawDt);
      camera.position.lerp(state.camTargetPos, damp);
      controls.target.lerp(state.camTargetLook, damp);
      if (camera.position.distanceTo(state.camTargetPos) < 0.08) {
        state.camTargetPos = null;
        state.camTargetLook = null;
      }
    }
    controls.update();
  }

  /** Updates camera projection matrix and renderer dimensions on window resize. */
  function handleResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  /** Renders a single WebGL frame. */
  function renderFrame() {
    renderer.render(scene, camera);
  }

  return {
    isSoftwareGl,
    rebuildAbsorberInternals,
    setCameraPreset,
    focusUnitCamera,
    applyQualityTier,
    updateSkyAndShiftLighting,
    updatePopoverScreenAnchor,
    updateSceneVisuals,
    setXrayOpacity,
    showSelectionRing,
    hideSelectionRing,
    stepCameraDamping,
    handleResize,
    renderFrame,
  };
}
