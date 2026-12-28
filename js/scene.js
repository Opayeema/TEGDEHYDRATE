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
  
  camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.2, 180);
  camera.position.set(-1.1, 6.4, 16.0);
  
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.minDistance = 3.6;
  controls.maxDistance = 34;
  controls.target.set(-0.6, 2.25, -0.35);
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
  
  // Horizon Gradient Sky Dome (GLSL shader — zero canvas redraws, no purple/indigo)
  const skyUniforms = {
    uZenith: { value: new THREE.Color(0x1f313b) },
    uMid: { value: new THREE.Color(0x3a4f57) },
    uHorizon: { value: new THREE.Color(0x9b8060) },
    uGround: { value: new THREE.Color(0x101417) },
    uSunDir: { value: new THREE.Vector3(0.55, 0.45, -0.65).normalize() },
    uSunColor: { value: new THREE.Color(0xffdfa8) },
    uSunStrength: { value: 0.7 },
  };
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(95, 28, 20),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uGround;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uSunStrength;
        varying vec3 vWorldDir;
        void main() {
          vec3 d = normalize(vWorldDir);
          float h = d.y;
          vec3 col;
          if (h >= -0.02) {
            float hh = max(0.0, h + 0.02);
            float band1 = smoothstep(0.0, 0.18, hh);
            float band2 = smoothstep(0.14, 0.72, hh);
            col = mix(uHorizon, uMid, band1);
            col = mix(col, uZenith, band2);
          } else {
            col = mix(uHorizon, uGround, smoothstep(-0.02, -0.32, h));
          }
          float sunAmt = max(0.0, dot(d, normalize(uSunDir)));
          float halo = pow(sunAmt, 8.0) * 0.38 * uSunStrength;
          float disc = smoothstep(0.996, 0.999, sunAmt) * 0.9 * uSunStrength;
          col += uSunColor * (halo + disc);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    })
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

  // Subtle dark matte gravel/asphalt noise texture for industrial ground contrast
  function createGroundTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#14181b';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 1800; i++) {
      const v = 16 + Math.floor(Math.random() * 18);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
      ctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(28, 28);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Darker Ground & Industrial Concrete Pad + Steel Skid
  const groundMat = new THREE.MeshStandardMaterial({ map: createGroundTexture(), color: 0x161b1f, roughness: 0.97, metalness: 0.04 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Subtle fog fades far ground into horizon without a dark horizontal seam
  scene.fog = new THREE.FogExp2(0x6c7c80, 0.017);

  const padMat = new THREE.MeshStandardMaterial({ color: 0x20262b, roughness: 0.92, metalness: 0.06 });
  const concretePad = new THREE.Mesh(new THREE.BoxGeometry(24.5, 0.14, 12.8), padMat);
  concretePad.position.set(-0.5, 0.07, -0.6);
  concretePad.receiveShadow = true;
  scene.add(concretePad);

  const skidMat = new THREE.MeshStandardMaterial({ color: 0x2f373e, roughness: 0.54, metalness: 0.72 });
  const skidDeck = new THREE.Mesh(new THREE.BoxGeometry(21.2, 0.24, 9.8), skidMat);
  skidDeck.position.set(-0.6, 0.2, -0.5);
  skidDeck.receiveShadow = true;
  scene.add(skidDeck);

  const skidTrimMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.55, metalness: 0.35 });
  const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(21.24, 0.06, 0.08), skidTrimMat);
  frontTrim.position.set(-0.6, 0.31, 4.4);
  scene.add(frontTrim);
  const backTrim = new THREE.Mesh(new THREE.BoxGeometry(21.24, 0.06, 0.08), skidTrimMat);
  backTrim.position.set(-0.6, 0.31, -5.4);
  scene.add(backTrim);
  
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
  const unitLabelAnchors = {};
  const unitLabelEls = {};
  const labelsLayer = document.getElementById('unit-labels-layer');
  if (labelsLayer) labelsLayer.innerHTML = '';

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

    // Anchor object for fixed-size screen-space HTML label
    const anchor = new THREE.Object3D();
    anchor.position.set(0, beaconY + 0.32, 0);
    group.add(anchor);
    unitLabelAnchors[unitId] = anchor;

    if (labelsLayer) {
      const el = document.createElement('div');
      el.className = 'unit-label';
      el.dataset.unit = unitId;
      el.innerHTML = `<span class="ul-dot"></span><span>${unitId}</span>`;
      labelsLayer.appendChild(el);
      unitLabelEls[unitId] = el;
    }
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

  // Rising gas bubbles inside V-101 absorber trays (clearly visible in X-ray view)
  const bubbleCount = isSoftwareGl ? 60 : 108;
  const bubbleGeo = new THREE.SphereGeometry(0.055, 7, 6);
  const bubbleMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const bubbleInst = new THREE.InstancedMesh(bubbleGeo, bubbleMat, bubbleCount);
  bubbleInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const bubbleMeta = [];
  for (let i = 0; i < bubbleCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 0.08 + Math.random() * 0.44;
    bubbleMeta.push({
      angle,
      radius,
      phase: Math.random(),
      speed: 0.65 + Math.random() * 0.7,
      wobbleFreq: 1.8 + Math.random() * 2.4,
      baseScale: 0.65 + Math.random() * 0.85,
    });
    bubbleInst.setColorAt(i, new THREE.Color(PALETTE.wetGas));
  }
  if (bubbleInst.instanceColor) bubbleInst.instanceColor.needsUpdate = true;
  v101.add(bubbleInst);
  const bubbleColorWet = new THREE.Color(PALETTE.wetGas);
  const bubbleColorDry = new THREE.Color(PALETTE.dryGas);
  const bubbleColorTmp = new THREE.Color();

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
  // Reusable procedural flame ShaderMaterial (turbulent rising tongues, hot core -> orange edge)
  function createFlameMaterial(initialIntensity = 1.0) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: initialIntensity },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        uniform float uTime;
        void main() {
          vUv = uv;
          vec3 p = position;
          float sway = pow(uv.y, 1.5) * 0.14;
          p.x += sin(uTime * 8.5 + uv.y * 5.0) * sway;
          p.z += cos(uTime * 7.2 + uv.y * 4.2) * sway * 0.6;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uIntensity;
        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.05;
            a *= 0.5;
          }
          return v;
        }
        void main() {
          vec2 uv = vUv;
          float xCentered = abs(uv.x - 0.5) * 2.0;
          float n = fbm(vec2(uv.x * 3.8, uv.y * 3.2 - uTime * 3.8));
          float n2 = fbm(vec2(uv.x * 6.5 + 3.1, uv.y * 5.0 - uTime * 5.4));
          float width = mix(0.95, 0.06, pow(uv.y, 0.85));
          float shape = 1.0 - smoothstep(width * 0.25, width + (n - 0.35) * 0.42, xCentered);
          float tipFade = smoothstep(1.0, 0.18, uv.y + (n2 - 0.5) * 0.28);
          float baseFade = smoothstep(0.0, 0.12, uv.y);
          float alpha = clamp(shape * tipFade * baseFade * 1.45, 0.0, 1.0);
          float core = (1.0 - smoothstep(0.0, 0.42, xCentered)) * (1.0 - smoothstep(0.0, 0.55, uv.y));
          vec3 outerCol = vec3(0.96, 0.32, 0.06);
          vec3 midCol = vec3(1.0, 0.68, 0.18);
          vec3 coreCol = vec3(1.0, 0.96, 0.78);
          vec3 col = mix(outerCol, midCol, smoothstep(0.1, 0.75, alpha));
          col = mix(col, coreCol, clamp(core * 1.25, 0.0, 1.0));
          gl_FragColor = vec4(col * (1.1 + 0.5 * uIntensity), alpha);
        }
      `,
    });
  }

  // Soft additive radial glow sprite texture for flare & burner halos
  function createGlowTexture(innerHex, midHex) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0.0, innerHex);
    grad.addColorStop(0.28, midHex);
    grad.addColorStop(0.62, 'rgba(242, 107, 33, 0.16)');
    grad.addColorStop(1.0, 'rgba(242, 107, 33, 0.0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  const flareGlowTex = createGlowTexture('rgba(255, 240, 190, 0.95)', 'rgba(255, 138, 42, 0.55)');

  // Heat shimmer GLSL ShaderMaterial for hot rising plume above flare and flue stack
  function createHeatShimmerMaterial(opacity = 0.22) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: opacity },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        uniform float uTime;
        void main() {
          vUv = uv;
          vec3 p = position;
          float wave = sin(uv.y * 10.0 - uTime * 6.5) * 0.08 * uv.y;
          p.x += wave;
          p.z += cos(uv.y * 8.5 - uTime * 5.2) * 0.06 * uv.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uOpacity;
        void main() {
          float center = 1.0 - smoothstep(0.0, 0.5, abs(vUv.x - 0.5));
          float band1 = sin(vUv.y * 20.0 - uTime * 9.0 + vUv.x * 6.0) * 0.5 + 0.5;
          float band2 = sin(vUv.y * 34.0 - uTime * 13.5 - vUv.x * 8.0) * 0.5 + 0.5;
          float fade = smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.18, vUv.y);
          float alpha = center * fade * (0.35 + 0.65 * band1 * band2) * uOpacity;
          vec3 col = mix(vec3(0.95, 0.72, 0.42), vec3(0.92, 0.90, 0.84), vUv.y);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
  }

  const burnerFlameMat = createFlameMaterial(0.9);
  const burnerFlameGroup = new THREE.Group();
  burnerFlameGroup.position.set(1.22, 1.65, 0);
  burnerFlameGroup.rotation.z = Math.PI / 2;
  for (let i = 0; i < 2; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.88, 1, 8), burnerFlameMat);
    p.position.y = 0.42;
    p.rotation.y = (i * Math.PI) / 2;
    burnerFlameGroup.add(p);
  }
  h101.add(burnerFlameGroup);

  const flueShimmerMat = createHeatShimmerMaterial(0.18);
  const flueShimmer = new THREE.Group();
  flueShimmer.position.set(-1.15, 5.45, -0.35);
  for (let i = 0; i < 2; i++) {
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 2.2, 1, 10), flueShimmerMat);
    sh.rotation.y = (i * Math.PI) / 2;
    flueShimmer.add(sh);
  }
  h101.add(flueShimmer);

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
  // Volumetric crossed animated flame replacing orange cone on FL-101
  const flareFlameMat = createFlameMaterial(1.1);
  const flFlameGroup = new THREE.Group();
  flFlameGroup.position.set(0, 5.38, 0);
  for (let i = 0; i < 3; i++) {
    const fp = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.75, 1, 10), flareFlameMat);
    fp.position.y = 0.85;
    fp.rotation.y = (i * Math.PI) / 3;
    flFlameGroup.add(fp);
  }
  fl101.add(flFlameGroup);

  // Additive radial flare glow halo
  const flGlowMat = new THREE.SpriteMaterial({
    map: flareGlowTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const flGlow = new THREE.Sprite(flGlowMat);
  flGlow.position.set(0, 6.0, 0);
  flGlow.scale.set(2.8, 2.8, 1);
  fl101.add(flGlow);

  // Heat shimmer above flare flame
  const flareShimmerMat = createHeatShimmerMaterial(0.24);
  const flShimmer = new THREE.Group();
  flShimmer.position.set(0, 7.6, 0);
  for (let i = 0; i < 2; i++) {
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.6, 1, 10), flareShimmerMat);
    sh.rotation.y = (i * Math.PI) / 2;
    flShimmer.add(sh);
  }
  fl101.add(flShimmer);

  const flLight = new THREE.PointLight(0xff8c2f, 2.6, 18, 1.5);
  flLight.position.set(0, 6.2, 0);
  fl101.add(flLight);
  scene.add(fl101);
  registerUnit('FL-101', fl101, 7.35);
  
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
  const maxChevronsPerPipe = isSoftwareGl ? 6 : 8;
  const totalChevrons = STREAM_PATHS.length * maxChevronsPerPipe;
  const chevronGeo = new THREE.ConeGeometry(0.125, 0.34, 6);
  chevronGeo.rotateX(Math.PI / 2);
  const chevronMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const chevronInst = new THREE.InstancedMesh(chevronGeo, chevronMat, totalChevrons);
  scene.add(chevronInst);

  STREAM_PATHS.forEach((sp, pipeIdx) => {
    const vectors = sp.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const curve = new THREE.CatmullRomCurve3(vectors, false, 'catmullrom', 0.15);
    const tubeGeo = new THREE.TubeGeometry(curve, 32, sp.radius, 10, false);
    const tubeMat = new THREE.MeshStandardMaterial({
      color: sp.color, roughness: 0.34, metalness: 0.42, transparent: true, opacity: 0.66,
    });
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    tube.castShadow = true;
    scene.add(tube);
    const arrowCount = Math.max(2, Math.min(maxChevronsPerPipe, Math.round(curve.getLength() / 1.45)));
    pipeData.push({ ...sp, curve, pipeIdx, arrowCount, colorObj: new THREE.Color(sp.color) });
    const brightCol = new THREE.Color(sp.color).lerp(new THREE.Color(0xffffff), 0.22);
    for (let k = 0; k < maxChevronsPerPipe; k++) {
      chevronInst.setColorAt(pipeIdx * maxChevronsPerPipe + k, brightCol);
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
  let currentDayFrac = 0.65;
  const cNightZen = new THREE.Color(0x0b1218);
  const cDayZen = new THREE.Color(0x1b3a4b);
  const cNightMid = new THREE.Color(0x142026);
  const cDayMid = new THREE.Color(0x426673);
  const cNightHor = new THREE.Color(0x20272c);
  const cDawnHor = new THREE.Color(0xd98f46);
  const cDayHor = new THREE.Color(0x9aa8a4);
  const cSunWarm = new THREE.Color(0xffb56b);
  const cSunDay = new THREE.Color(0xfff1d6);

  function updateSkyAndShiftLighting(shiftHour) {
    // shiftHour in 0..24 — subtle day/night arc with warm dawn/dusk horizon band
    const t = ((shiftHour % 24) + 24) % 24;
    const rawSin = Math.sin(((t - 6) / 12) * Math.PI); // 1 at noon, -1 at midnight
    const dayFrac = Math.max(0, Math.min(1, rawSin));
    const twilight = Math.max(0, 1 - Math.abs(rawSin) * 2.5); // peaks at sunrise/sunset
    currentDayFrac = dayFrac;

    skyUniforms.uZenith.value.lerpColors(cNightZen, cDayZen, dayFrac);
    skyUniforms.uMid.value.lerpColors(cNightMid, cDayMid, dayFrac);
    skyUniforms.uHorizon.value.lerpColors(cNightHor, cDayHor, dayFrac).lerp(cDawnHor, twilight * 0.58);
    skyUniforms.uGround.value.copy(skyUniforms.uHorizon.value).multiplyScalar(0.28);
    skyUniforms.uSunColor.value.lerpColors(cSunWarm, cSunDay, Math.min(1, dayFrac * 1.4));
    skyUniforms.uSunStrength.value = 0.2 + Math.max(dayFrac, twilight * 0.8) * 0.8;

    const sunAz = ((t - 6) / 12) * Math.PI;
    const sx = Math.cos(sunAz) * 24;
    const sy = Math.max(2.5, Math.sin(sunAz) * 22);
    const sz = -14 + Math.sin(sunAz) * 10;
    sunLight.position.set(sx, sy, sz);
    skyUniforms.uSunDir.value.set(sx, Math.max(0.18, sy - 6), sz).normalize();

    scene.fog.color.copy(skyUniforms.uHorizon.value);
    scene.fog.density = 0.017 + (1 - dayFrac) * 0.004;
    sunLight.color.copy(skyUniforms.uSunColor.value);
    sunLight.intensity = 0.24 + dayFrac * 1.72;
    hemiLight.intensity = 0.28 + dayFrac * 0.48;
    const floodStrength = (1 - dayFrac) * 2.15 + 0.22;
    for (const fl of floodLights) fl.intensity = floodStrength;
    floodMat.color.setHex(dayFrac < 0.35 ? 0xffe4aa : 0xd8cdb2);
  }
  updateSkyAndShiftLighting(state.shiftHour);

  function setCameraPreset(preset) {
    state.cameraPreset = preset;
    const map = {
      overview: { pos: [-1.1, 6.4, 16.0], look: [-0.6, 2.25, -0.35] },
      absorber: { pos: [-2.4, 4.9, 6.6], look: [-6.8, 3.4, 0] },
      regen: { pos: [8.8, 4.8, 7.2], look: [5.4, 2.2, 0.2] },
      pump: { pos: [1.5, 4.0, -6.8], look: [1.5, 0.9, -1.6] },
      flare: { pos: [-2.8, 5.6, -8.2], look: [-6.2, 3.8, -4.0] },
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

  const labelWorldVec = new THREE.Vector3();
  const labelProjVec = new THREE.Vector3();
  const unitIdsList = Object.keys(unitLabelAnchors);

  function rectOverlaps(a, b, pad = 4) {
    return !(a.r + pad < b.l || a.l - pad > b.r || a.b + pad < b.t || a.t - pad > b.b);
  }

  /**
   * Projects fixed-size HTML equipment tags, fades them smoothly as the camera
   * approaches, and hides any label that overlaps another label or open UI panel.
   */
  function updateUnitLabels() {
    if (!labelsLayer) return;
    if (state.screen !== 'playing' || state.cinemaMode || state.hudHiddenIdle) {
      labelsLayer.style.opacity = '0';
      return;
    }
    labelsLayer.style.opacity = '1';

    const w = window.innerWidth;
    const h = window.innerHeight;
    const occupied = [];

    // Reserve HUD chrome rects so labels never collide with chips/drawer/popover
    const blockers = [
      document.getElementById('hud-status-chip'),
      document.getElementById('hud-drygas-chip'),
      document.getElementById('hud-dock'),
      state.activeDrawer ? document.getElementById('hud-drawer') : null,
      state.selectedUnitId ? document.getElementById('unit-popover') : null,
    ];
    for (const bEl of blockers) {
      if (!bEl) continue;
      const br = bEl.getBoundingClientRect();
      if (br.width > 0 && br.height > 0) {
        occupied.push({ l: br.left, r: br.right, t: br.top, b: br.bottom });
      }
    }

    const alarmByUnit = {};
    for (const a of state.metrics.alarms) {
      const prev = alarmByUnit[a.equipmentId];
      if (!prev || a.severity === 'CRIT') alarmByUnit[a.equipmentId] = a.severity;
    }

    const candidates = [];
    for (const uid of unitIdsList) {
      const anchor = unitLabelAnchors[uid];
      const el = unitLabelEls[uid];
      if (!anchor || !el) continue;

      anchor.getWorldPosition(labelWorldVec);
      const dist = camera.position.distanceTo(labelWorldVec);
      labelProjVec.copy(labelWorldVec).project(camera);

      // Hide behind camera, out of bounds, or too close
      const closeAlpha = Math.max(0, Math.min(1, (dist - 3.6) / 3.4));
      if (labelProjVec.z < -1 || labelProjVec.z > 1 || closeAlpha <= 0.04) {
        el.style.opacity = '0';
        el.style.visibility = 'hidden';
        continue;
      }

      const sx = (labelProjVec.x * 0.5 + 0.5) * w;
      const sy = (-labelProjVec.y * 0.5 + 0.5) * h;
      if (sx < 16 || sx > w - 16 || sy < 14 || sy > h - 14) {
        el.style.opacity = '0';
        el.style.visibility = 'hidden';
        continue;
      }

      const sev = alarmByUnit[uid];
      const isSelected = state.selectedUnitId === uid;
      const priority = (isSelected ? 1000 : 0) + (sev === 'CRIT' ? 400 : sev === 'WARN' ? 200 : 0) - dist * 2;
      const estW = uid.length * 6.5 + 18;
      const estH = 18;
      candidates.push({
        uid,
        el,
        sev,
        isSelected,
        priority,
        alpha: closeAlpha,
        sx,
        sy,
        rect: { l: sx - estW / 2, r: sx + estW / 2, t: sy - estH / 2, b: sy + estH / 2 },
      });
    }

    candidates.sort((a, b) => b.priority - a.priority);
    for (const c of candidates) {
      let overlaps = false;
      for (const occ of occupied) {
        if (rectOverlaps(c.rect, occ, 4)) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) {
        c.el.style.opacity = '0';
        c.el.style.visibility = 'hidden';
      } else {
        occupied.push(c.rect);
        c.el.style.visibility = 'visible';
        c.el.style.opacity = c.alpha.toFixed(2);
        c.el.style.transform = `translate3d(${Math.round(c.sx)}px, ${Math.round(c.sy)}px, 0) translate(-50%, -50%)`;
        c.el.classList.toggle('crit', c.sev === 'CRIT');
        c.el.classList.toggle('warn', c.sev === 'WARN');
        c.el.classList.toggle('selected', c.isSelected);
      }
    }
  }

  /**
   * Synchronizes all animated 3D visuals (impeller, GLSL flames, flare glow,
   * heat shimmer, rising absorber bubbles, vessel fluids, tray colors, fault FX,
   * steam puffs, alarm beacons, and flow chevrons).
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

    // Reboiler animated burner flame & fire tube glow
    burnerFlameGroup.visible = !m.burnerOut;
    burnerFlameMat.uniforms.uTime.value = elapsed;
    burnerFlameMat.uniforms.uIntensity.value = m.burnerOut ? 0 : (0.65 + (m.reboilerDutyMMBtuHr / 2.2) * 0.65);
    if (!m.burnerOut) {
      const s = 0.8 + (m.reboilerDutyMMBtuHr / 2.2) * 0.45 + Math.sin(elapsed * 16) * 0.06;
      burnerFlameGroup.scale.set(s, s, s);
    }
    fireTubeMat.emissiveIntensity = m.burnerOut ? 0.04 : (0.35 + Math.max(0, m.effectiveReboilerT - 180) * 0.03);
    reboilerCutawaySync();

    // Heat shimmer above H-101 flue stack and FL-101 flare stack
    flueShimmerMat.uniforms.uTime.value = elapsed;
    flueShimmerMat.uniforms.uOpacity.value = m.burnerOut ? 0.03 : 0.18;
    flareShimmerMat.uniforms.uTime.value = elapsed * 1.15;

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

    // Rising gas bubbles inside V-101 absorber trays (X-ray view)
    const bubbleVisibility = Math.max(0, Math.min(1, (0.94 - state.xrayOpacity) / 0.45));
    bubbleInst.visible = bubbleVisibility > 0.04;
    if (bubbleInst.visible) {
      bubbleMat.opacity = bubbleVisibility * (isFoaming ? 0.92 : 0.72);
      const gasSpeedFactor = Math.max(0.25, m.effectiveGasFlow / 45);
      const yMin = 1.35;
      const ySpan = 4.0;
      for (let i = 0; i < bubbleCount; i++) {
        const bm = bubbleMeta[i];
        const u = (bm.phase + elapsed * 0.24 * bm.speed * gasSpeedFactor) % 1;
        const y = yMin + u * ySpan;
        const wob = Math.sin(elapsed * bm.wobbleFreq + i * 0.7) * 0.045;
        const rx = Math.cos(bm.angle + elapsed * 0.35) * bm.radius + wob;
        const rz = Math.sin(bm.angle + elapsed * 0.35) * bm.radius - wob;
        const foamBoost = isFoaming ? 1.35 : 1.0;
        const sc = bm.baseScale * foamBoost * (0.7 + 0.5 * Math.sin(u * Math.PI));
        dummy.position.set(rx, y, rz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        bubbleInst.setMatrixAt(i, dummy.matrix);
        bubbleColorTmp.copy(bubbleColorWet).lerp(bubbleColorDry, u);
        if (isFoaming) bubbleColorTmp.lerp(bubbleColorDry, 0.2);
        bubbleInst.setColorAt(i, bubbleColorTmp);
      }
      bubbleInst.instanceMatrix.needsUpdate = true;
      if (bubbleInst.instanceColor) bubbleInst.instanceColor.needsUpdate = true;
    }

    // Animated FL-101 flare flame, glow halo & dynamic flickering light
    const flScale = 0.72 + Math.min(2.0, m.ventGasMscfd / 5.5);
    const flicker = 1 + Math.sin(elapsed * 15) * 0.09 + Math.sin(elapsed * 27.3) * 0.05;
    flareFlameMat.uniforms.uTime.value = elapsed;
    flareFlameMat.uniforms.uIntensity.value = 0.9 + flScale * 0.35;
    flFlameGroup.scale.set(flScale * 0.88, flScale * flicker, flScale * 0.88);
    flShimmer.position.y = 5.6 + flScale * 1.65;
    const nightBoost = 1 + (1 - currentDayFrac) * 0.65;
    flGlow.scale.setScalar((2.2 + flScale * 1.25) * flicker);
    flGlowMat.opacity = Math.min(0.92, (0.48 + flScale * 0.14) * nightBoost);
    flLight.intensity = (1.6 + flScale * 1.15) * flicker * nightBoost;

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

    // Instanced pipe flow chevrons (length-based spacing, unmistakable direction)
    pipeData.forEach((pd) => {
      let spd = 0.18;
      if (pd.flowKey === 'gas') spd = (m.effectiveGasFlow / 45) * 0.34;
      else if (pd.flowKey === 'glycol') spd = m.isPumpDead ? 0 : (m.glycolGpm / 5.5) * 0.24;
      else if (pd.flowKey === 'vent') spd = (m.ventGasMscfd / 3.5) * 0.26;
      for (let k = 0; k < maxChevronsPerPipe; k++) {
        if (k >= pd.arrowCount || spd === 0) {
          dummy.scale.set(0.0001, 0.0001, 0.0001);
          dummy.updateMatrix();
          chevronInst.setMatrixAt(pd.pipeIdx * maxChevronsPerPipe + k, dummy.matrix);
          continue;
        }
        const u = ((elapsed * spd + k / pd.arrowCount) % 1 + 1) % 1;
        pd.curve.getPointAt(u, tmpPos);
        pd.curve.getTangentAt(u, tmpTan);
        tmpTarget.copy(tmpPos).add(tmpTan);
        dummy.position.copy(tmpPos);
        dummy.lookAt(tmpTarget);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        chevronInst.setMatrixAt(pd.pipeIdx * maxChevronsPerPipe + k, dummy.matrix);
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
    updateUnitLabels,
    updateSceneVisuals,
    setXrayOpacity,
    showSelectionRing,
    hideSelectionRing,
    stepCameraDamping,
    handleResize,
    renderFrame,
  };
}
