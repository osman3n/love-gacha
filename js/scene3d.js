/*!
 * Love Gacha — the real 3D capsule machine.
 *
 * A self-contained WebGL scene (vendored three.js, no network, no build step)
 * that draws the gachapon cabinet in <canvas id="scene3d">:
 *   • glossy glass dome with a pile of two-tone capsules
 *   • pink rounded cabinet, cream front plate, gold coin ring, mint base
 *   • floating 3D hearts, soft shadows and an image-based environment
 *
 * The controller is reactive to the markup app.js already owns:
 *   #machine.is-charged   → cabinet crouches and trembles while winding up
 *   #machine.is-spinning  → knob spins, capsule pile churns, cabinet rocks
 * It also listens to pointer movement for a gentle parallax.
 *
 * When WebGL is unavailable it degrades to a small DOM cabinet and tells the
 * app via a window event so the emoji prizes still render.
 */
import * as THREE from '../vendor/three.module.min.js';

(function () {
  'use strict';

  var host = document.getElementById('machine');
  var canvas = document.getElementById('scene3d');
  if (!host || !canvas) return;

  var reduceQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function isReduced() {
    return document.body.classList.contains('reduce-motion') || !!(reduceQuery && reduceQuery.matches);
  }

  function fallback() {
    try { document.body.classList.add('no-webgl'); } catch (err) { /* noop */ }
    var box = document.getElementById('machineFallback');
    if (!box) return;
    if (!box.firstElementChild) {
      box.innerHTML =
        '<div class="fallback-dome dome-caps" id="domeCaps" aria-hidden="true"></div>' +
        '<div class="fallback-body">' +
          '<span class="fallback-slot slot-hole__text" id="slotText">READY</span>' +
          '<span class="fallback-dial dial" id="dial" aria-hidden="true">🎰</span>' +
        '</div>' +
        '<div class="fallback-chute chute__ball" id="chuteBall" aria-hidden="true">💝</div>';
    }
    try { window.dispatchEvent(new Event('lovegacha:scene-ready')); } catch (err) { /* noop */ }
    window.LoveGachaScene = { active: false, kind: 'dom' };
  }

  /* ------------------------------------------------------------- textures */

  function makeEnvironmentTexture() {
    var c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    var g = c.getContext('2d');
    var grd = g.createLinearGradient(0, 0, 0, 128);
    grd.addColorStop(0, '#fffdf6');
    grd.addColorStop(0.36, '#ffe9d6');
    grd.addColorStop(0.56, '#ffd4e3');
    grd.addColorStop(0.82, '#e4f7ff');
    grd.addColorStop(1, '#bff0e0');
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = 'rgba(255,255,255,0.95)';
    g.beginPath(); g.ellipse(64, 32, 30, 16, -0.3, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(186, 38, 20, 12, 0.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.beginPath(); g.ellipse(128, 96, 60, 10, 0, 0, Math.PI * 2); g.fill();
    var t = new THREE.CanvasTexture(c);
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function capsuleTexture(hexA, hexB) {
    var c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    var g = c.getContext('2d');
    g.fillStyle = hexA; g.fillRect(0, 0, 64, 32);
    g.fillStyle = hexB; g.fillRect(0, 32, 64, 32);
    g.fillStyle = 'rgba(42,23,48,0.22)';
    g.fillRect(0, 30.5, 64, 2);
    var shade = g.createLinearGradient(0, 0, 64, 0);
    shade.addColorStop(0, 'rgba(255,255,255,0.28)');
    shade.addColorStop(0.32, 'rgba(255,255,255,0)');
    shade.addColorStop(1, 'rgba(0,0,0,0.1)');
    g.fillStyle = shade; g.fillRect(0, 0, 64, 64);
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 2;
    return t;
  }

  function drawHeart(g, x, y, s) {
    g.beginPath();
    g.moveTo(x, y + s * 0.4);
    g.bezierCurveTo(x - s * 1.1, y - s * 0.35, x - s * 0.5, y - s * 1.1, x, y - s * 0.45);
    g.bezierCurveTo(x + s * 0.5, y - s * 1.1, x + s * 1.1, y - s * 0.35, x, y + s * 0.4);
    g.closePath();
    g.fill();
  }

  function sheenTexture() {
    var c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    var g = c.getContext('2d');
    var grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grd.addColorStop(0, 'rgba(255,255,255,0.95)');
    grd.addColorStop(0.45, 'rgba(255,255,255,0.55)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function plaqueTexture() {
    var c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    var g = c.getContext('2d');
    g.clearRect(0, 0, 512, 128);
    g.fillStyle = '#fff8ec';
    g.beginPath();
    var r = 30, x = 6, y = 12, w = 500, h = 104;
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
    g.fill();
    g.lineWidth = 8; g.strokeStyle = '#2a1730'; g.stroke();
    g.fillStyle = '#ff3f86';
    g.font = '700 66px Fredoka, "Arial Rounded MT Bold", "Trebuchet MS", Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('LOVE GACHA', 256, 68);
    g.fillStyle = '#ff5c9e';
    drawHeart(g, 48, 66, 15);
    drawHeart(g, 464, 66, 15);
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  /* ------------------------------------------------------------- geometry */

  function roundedRectShape(w, h, r) {
    var x = -w / 2, y = -h / 2;
    var s = new THREE.Shape();
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }

  function roundedSlab(w, h, depth, r, bevel, material) {
    var b = Math.min(bevel, depth * 0.3, w * 0.2, h * 0.2);
    var shape = roundedRectShape(w - 2 * b, h - 2 * b, Math.max(0.02, r - b));
    var inner = Math.max(0.01, depth - 2 * b);
    var geo = new THREE.ExtrudeGeometry(shape, {
      depth: inner,
      bevelEnabled: true,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 4,
      curveSegments: 8
    });
    geo.translate(0, 0, -inner / 2);
    var mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    return mesh;
  }

  function circularDisc(radius, depth, material, segments) {
    var geo = new THREE.CylinderGeometry(radius, radius, depth, segments || 40);
    geo.rotateX(Math.PI / 2);
    var mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    return mesh;
  }

  function makeHeartGeometry(size) {
    var s = new THREE.Shape();
    var x = 0, y = 0;
    s.moveTo(x, y - size * 1.25);
    s.bezierCurveTo(x - size * 1.5, y - size * 0.35, x - size * 1.05, y + size * 0.95, x, y + size * 0.3);
    s.bezierCurveTo(x + size * 1.05, y + size * 0.95, x + size * 1.5, y - size * 0.35, x, y - size * 1.25);
    var geo = new THREE.ExtrudeGeometry(s, {
      depth: size * 0.5,
      bevelEnabled: true,
      bevelThickness: size * 0.16,
      bevelSize: size * 0.16,
      bevelSegments: 3,
      curveSegments: 10
    });
    geo.center();
    return geo;
  }

  /* ----------------------------------------------------------------- scene */

  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    if (!renderer || !renderer.getContext()) throw new Error('WebGL context unavailable');
  } catch (err) {
    fallback();
    return;
  }

  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  var scene = new THREE.Scene();
  scene.environment = makeEnvironmentTexture();

  var camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);

  /* Materials */
  var matBody = new THREE.MeshStandardMaterial({ color: 0xff86b5, roughness: 0.42, metalness: 0.0, envMapIntensity: 0.7 });
  var matDeep = new THREE.MeshStandardMaterial({ color: 0xef4f8c, roughness: 0.5, metalness: 0.0 });
  var matCream = new THREE.MeshStandardMaterial({ color: 0xfff3dd, roughness: 0.55, metalness: 0.0 });
  var matGold = new THREE.MeshStandardMaterial({ color: 0xffc247, roughness: 0.22, metalness: 0.8, envMapIntensity: 1.25 });
  var matMint = new THREE.MeshStandardMaterial({ color: 0x36d9b7, roughness: 0.4, metalness: 0.05, envMapIntensity: 0.7 });
  var matDark = new THREE.MeshStandardMaterial({ color: 0x2a1730, roughness: 0.5 });
  var matGlass = new THREE.MeshPhysicalMaterial({
    color: 0xe6f7ff,
    roughness: 0.03,
    metalness: 0.0,
    transparent: true,
    opacity: 0.24,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    envMapIntensity: 2.2,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  var root = new THREE.Group();
  root.position.y = 0.265;
  scene.add(root);

  var bob = new THREE.Group();
  root.add(bob);

  /* Base */
  var base = roundedSlab(2.72, 0.42, 1.86, 0.22, 0.09, matMint);
  base.position.set(0, -2.14, 0);
  bob.add(base);

  var baseTrim = roundedSlab(2.5, 0.08, 1.7, 0.12, 0.02, matDeep);
  baseTrim.position.set(0, -1.93, 0);
  bob.add(baseTrim);

  /* Cabinet body */
  var body = roundedSlab(2.46, 2.0, 1.6, 0.34, 0.14, matBody);
  body.position.set(0, -1.0, 0);
  bob.add(body);

  /* Front cream plate */
  var plate = roundedSlab(2.06, 1.56, 0.1, 0.26, 0.04, matCream);
  plate.position.set(0, -1.04, 0.79);
  bob.add(plate);

  /* Plaque */
  var plaqueMat = new THREE.MeshBasicMaterial({ map: plaqueTexture(), transparent: true, toneMapped: false });
  var plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.375), plaqueMat);
  plaque.position.set(0, -0.46, 0.848);
  bob.add(plaque);

  /* Knob (coin ring) */
  var knobGroup = new THREE.Group();
  knobGroup.position.set(0, -1.04, 0.855);
  bob.add(knobGroup);

  var ring = circularDisc(0.42, 0.1, matGold, 48);
  ring.position.z = 0.05;
  knobGroup.add(ring);

  var knob = new THREE.Group();
  knobGroup.add(knob);

  var knobDisc = circularDisc(0.32, 0.13, matBody, 40);
  knobDisc.position.z = 0.11;
  knob.add(knobDisc);

  var knobCap = circularDisc(0.1, 0.06, matCream, 24);
  knobCap.position.z = 0.18;
  knob.add(knobCap);

  var handleA = roundedSlab(0.8, 0.115, 0.1, 0.055, 0.025, matMint);
  handleA.position.z = 0.17;
  knob.add(handleA);

  var handleB = roundedSlab(0.115, 0.8, 0.1, 0.055, 0.025, matMint);
  handleB.position.z = 0.165;
  knob.add(handleB);

  /* Coin slot on the right */
  var slotPlate = roundedSlab(0.22, 0.4, 0.06, 0.08, 0.02, matGold);
  slotPlate.position.set(0.74, -1.04, 0.87);
  bob.add(slotPlate);
  var slotSlit = roundedSlab(0.05, 0.24, 0.03, 0.024, 0.01, matDark);
  slotSlit.position.set(0.74, -1.04, 0.905);
  bob.add(slotSlit);

  /* Prize chute */
  var chuteFrame = roundedSlab(0.84, 0.3, 0.07, 0.12, 0.025, matDark);
  chuteFrame.position.set(0, -1.65, 0.865);
  bob.add(chuteFrame);
  var chuteFlap = roundedSlab(0.68, 0.2, 0.05, 0.08, 0.02, matCream);
  chuteFlap.position.set(0, -1.65, 0.9);
  bob.add(chuteFlap);

  /* Collar + gold rim under the dome */
  var collar = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.36, 0.28, 48), matDeep);
  collar.position.y = 0.05;
  collar.castShadow = true;
  bob.add(collar);

  var rim = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.085, 16, 72), matGold);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.17;
  bob.add(rim);

  /* Glass dome */
  var DOME_Y = 0.62, DOME_R = 1.2;
  var domeGroup = new THREE.Group();
  domeGroup.position.y = DOME_Y;
  bob.add(domeGroup);

  var domeGeo = new THREE.SphereGeometry(DOME_R, 48, 32, 0, Math.PI * 2, 0, 1.95);
  var dome = new THREE.Mesh(domeGeo, matGlass);
  dome.renderOrder = 10;
  domeGroup.add(dome);

  /* Painted window reflections: a tall streak + a round catch light */
  var sheenMat = new THREE.MeshBasicMaterial({ map: sheenTexture(), transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
  var streak = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 1.25), sheenMat);
  streak.position.set(-0.56, 0.52, 0.93);
  streak.rotation.set(-0.08, -0.52, 0.42);
  streak.renderOrder = 11;
  domeGroup.add(streak);
  var catchLight = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), sheenMat);
  catchLight.position.set(0.6, 0.5, 0.9);
  catchLight.rotation.set(-0.1, 0.6, 0);
  catchLight.renderOrder = 11;
  domeGroup.add(catchLight);

  /* Capsules inside the dome */
  var capsuleGroup = new THREE.Group();
  bob.add(capsuleGroup);

  var PAIRS = [
    ['#ff5c9e', '#ffd166'], ['#7dffcf', '#2bd4b0'], ['#ffb3d9', '#ff7ab8'],
    ['#9ad7ff', '#5a8bff'], ['#ffe27a', '#ffb020'], ['#c9a7ff', '#8f66ff'],
    ['#ff9c8a', '#ff5c7a'], ['#ffffff', '#ffe0ef'], ['#b9f6e6', '#36d9b7'],
    ['#ffd166', '#ff7a1a']
  ];
  var capsuleTextures = PAIRS.map(function (p) { return capsuleTexture(p[0], p[1]); });
  var CAP_N = 18;
  var CAP_R = 0.165;
  var capsules = [];
  var R_SAFE = DOME_R - CAP_R - 0.04;

  function placeCapsules() {
    var tries = 0;
    while (capsules.length < CAP_N && tries < 4000) {
      tries++;
      var y = 0.36 + Math.random() * 0.42;              // world y of capsule centre
      var dy = y - DOME_Y;
      var maxR = Math.sqrt(Math.max(0, R_SAFE * R_SAFE - dy * dy));
      var rr = maxR * Math.sqrt(Math.random());
      var ang = Math.random() * Math.PI * 2;
      var x = Math.cos(ang) * rr, z = Math.sin(ang) * rr;
      var ok = true;
      for (var i = 0; i < capsules.length; i++) {
        var c = capsules[i];
        var dx = c.home.x - x, ddy = c.home.y - y, dz = c.home.z - z;
        if (dx * dx + ddy * ddy + dz * dz < 0.3 * 0.3) { ok = false; break; }
      }
      if (!ok) continue;
      var tex = capsuleTextures[Math.floor(Math.random() * capsuleTextures.length)];
      var mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.24, metalness: 0.0, envMapIntensity: 0.85 });
      var mesh = new THREE.Mesh(new THREE.SphereGeometry(CAP_R, 18, 12), mat);
      mesh.position.set(x, y, z);
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      mesh.castShadow = false;
      capsuleGroup.add(mesh);
      capsules.push({
        mesh: mesh,
        home: new THREE.Vector3(x, y, z),
        radius: Math.hypot(x, z),
        angle: Math.atan2(z, x),
        phase: Math.random() * Math.PI * 2,
        speed: 0.55 + Math.random() * 0.8,
        spin: 0.6 + Math.random() * 1.4
      });
    }
  }
  placeCapsules();

  /* Floating 3D hearts around the cabinet */
  var hearts = [];
  var heartMats = [
    new THREE.MeshStandardMaterial({ color: 0xff5ea5, roughness: 0.22, metalness: 0.05, envMapIntensity: 1.0 }),
    new THREE.MeshStandardMaterial({ color: 0xffc247, roughness: 0.2, metalness: 0.55, envMapIntensity: 1.2 }),
    new THREE.MeshStandardMaterial({ color: 0x9a7bff, roughness: 0.24, metalness: 0.05, envMapIntensity: 1.0 }),
    new THREE.MeshStandardMaterial({ color: 0x46e0ba, roughness: 0.24, metalness: 0.05, envMapIntensity: 1.0 })
  ];
  var heartSpecs = [
    { angle: 0.5, radius: 1.42, y: 0.52, size: 0.2, z: 0.22, speed: 0.22, mat: 0 },
    { angle: 1.9, radius: 1.45, y: -0.42, size: 0.17, z: -0.5, speed: -0.17, mat: 1 },
    { angle: 3.0, radius: 1.4, y: 0.12, size: 0.15, z: 0.5, speed: 0.19, mat: 2 },
    { angle: 4.1, radius: 1.42, y: -0.95, size: 0.18, z: 0.12, speed: -0.2, mat: 3 },
    { angle: 5.2, radius: 1.4, y: 0.88, size: 0.13, z: -0.32, speed: 0.24, mat: 0 }
  ];
  heartSpecs.forEach(function (s, i) {
    var mesh = new THREE.Mesh(makeHeartGeometry(s.size), heartMats[s.mat]);
    mesh.castShadow = false;
    root.add(mesh);
    hearts.push(Object.assign({ mesh: mesh, phase: i * 1.3 }, s));
  });

  /* Soft contact shadow under the cabinet */
  var ground = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 7),
    new THREE.ShadowMaterial({ opacity: 0.16, color: 0x4a1836 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -2.24;
  ground.receiveShadow = true;
  scene.add(ground);

  /* Lights */
  var hemi = new THREE.HemisphereLight(0xfff6ea, 0xffc4d6, 1.15);
  scene.add(hemi);

  var key = new THREE.DirectionalLight(0xffffff, 2.3);
  key.position.set(3.2, 5.4, 4.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -5.5;
  key.shadow.camera.right = 5.5;
  key.shadow.camera.top = 6.5;
  key.shadow.camera.bottom = -5.5;
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 26;
  key.shadow.bias = -0.0009;
  key.shadow.radius = 6;
  scene.add(key);

  var fill = new THREE.DirectionalLight(0xaeeaff, 0.85);
  fill.position.set(-4.5, 1.2, 3.4);
  scene.add(fill);

  var rimLight = new THREE.PointLight(0xffe0a8, 16, 12, 2);
  rimLight.position.set(0, 2.6, -2.2);
  scene.add(rimLight);

  /* --------------------------------------------------------------- camera */

  var camTargetY = 0.0;
  var cameraDistance = 9.4;

  function refitCamera() {
    var w = host.clientWidth || 1;
    var h = host.clientHeight || 1;
    var aspect = w / h;
    camera.aspect = aspect;

    var vfov = THREE.MathUtils.degToRad(30);
    var halfH = 2.18;
    var halfW = 1.62;
    var byHeight = halfH / Math.tan(vfov / 2);
    var byWidth = halfW / (Math.tan(vfov / 2) * aspect);
    cameraDistance = Math.max(byHeight, byWidth) + 0.95;
    camera.position.set(0, 0.95, cameraDistance);
    camera.lookAt(0, camTargetY, 0);
    camera.updateProjectionMatrix();
  }

  function resize() {
    var w = host.clientWidth || 0;
    var h = host.clientHeight || 0;
    if (w < 10 || h < 10) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    refitCamera();
  }

  /* ---------------------------------------------------------- interaction */

  var pointer = { x: 0, y: 0 };
  var smooth = { x: 0, y: 0 };
  var hasPointer = false;

  function onPointer(ev) {
    if (isReduced()) return;
    if (ev.pointerType === 'touch' && ev.buttons === 0) return;
    var w = window.innerWidth || 1, h = window.innerHeight || 1;
    pointer.x = Math.max(-1, Math.min(1, (ev.clientX / w) * 2 - 1));
    pointer.y = Math.max(-1, Math.min(1, (ev.clientY / h) * 2 - 1));
    hasPointer = true;
  }
  function resetPointer() { pointer.x = 0; pointer.y = 0; hasPointer = false; }
  window.addEventListener('pointermove', onPointer, { passive: true });
  window.addEventListener('pointercancel', resetPointer, { passive: true });
  window.addEventListener('blur', resetPointer);

  /* ------------------------------------------------------------ spin state */

  var charging = false;
  var spinning = false;
  var spin = 0;      // smoothed 0..1
  var charge = 0;    // smoothed 0..1
  var wasSpinning = false;

  function readClasses() {
    var list = host.classList;
    charging = list.contains('is-charged');
    spinning = list.contains('is-spinning');
    if (!spinning) wasSpinning = false;
  }

  function onMutation() {
    readClasses();
    if (!running) renderOnce(performance.now());
  }

  var observer = null;
  if (window.MutationObserver) {
    observer = new MutationObserver(onMutation);
    observer.observe(host, { attributes: true, attributeFilter: ['class'] });
  }
  readClasses();

  /* ------------------------------------------------------------- renderer */

  var running = false;
  var rafId = 0;
  var lastTime = 0;
  var clock = 0;
  var hiddenFrames = 0;

  function covered() {
    var reveal = document.getElementById('reveal');
    if (reveal && reveal.classList.contains('is-open')) return true;
    if (document.querySelector && document.querySelector('.sheet.is-open')) return true;
    return false;
  }

  function animate(now) {
    var dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
    lastTime = now;

    var targetSpin = spinning ? 1 : 0;
    var targetCharge = charging ? 1 : 0;
    spin += (targetSpin - spin) * Math.min(1, dt * (spinning ? 5 : 3.2));
    charge += (targetCharge - charge) * Math.min(1, dt * 4.5);
    if (!spinning && spin < 0.005) spin = 0;
    if (!charging && charge < 0.005) charge = 0;

    var hide = document.hidden || covered();
    if (hide) {
      // Don't burn GPU behind an opaque overlay; keep the state decay so the
      // cabinet is already calm when the player returns to it.
      if (!spinning) spin = 0;
      if (!charging) charge = 0;
      hiddenFrames++;
      return;
    }
    if (hiddenFrames > 0) { hiddenFrames = 0; lastTime = now; }

    clock += dt;
    var t = clock;

    smooth.x += (pointer.x - smooth.x) * Math.min(1, dt * 4);
    smooth.y += (pointer.y - smooth.y) * Math.min(1, dt * 4);

    /* Idle life + charge tremble + spin rock */
    var baseBobY = 0.265;
    root.position.y = baseBobY + Math.sin(t * 1.15) * 0.035 + Math.sin(t * 27) * 0.014 * charge + Math.sin(t * 19) * 0.022 * spin;
    root.rotation.y = smooth.x * 0.24 + Math.sin(t * 0.55) * 0.025 + Math.sin(t * 11) * 0.045 * spin;
    root.rotation.x = smooth.y * 0.07 + Math.sin(t * 0.9) * 0.012 - 0.04 * charge;
    root.rotation.z = Math.sin(t * 0.8) * 0.012 + Math.sin(t * 15) * 0.03 * spin + Math.sin(t * 30) * 0.012 * charge;
    bob.position.y = spin * Math.sin(t * 22) * 0.012;

    /* Dome breathes a little when charged */
    var squash = 1 + 0.012 * Math.sin(t * 2.1) + 0.014 * charge * Math.sin(t * 25) + 0.01 * spin * Math.sin(t * 17);
    domeGroup.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));

    /* Knob turning */
    knob.rotation.z += dt * (0.25 + spin * 16 + charge * 4.5);

    /* Capsules: home pile + churn when charged/spinning */
    for (var i = 0; i < capsules.length; i++) {
      var c = capsules[i];
      var ang = c.angle + t * (0.05 * c.speed + spin * (2.6 * c.speed + 1.4));
      var lift = spin * (0.16 + 0.16 * Math.abs(Math.sin(t * (4.2 + c.speed * 2.4) + c.phase)));
      var y = c.home.y + lift + Math.sin(t * (1.2 + c.speed) + c.phase) * (0.006 + 0.02 * spin) + Math.sin(t * 30 + c.phase) * 0.006 * charge;
      var dy = y - DOME_Y;
      var maxR = Math.sqrt(Math.max(0, R_SAFE * R_SAFE - dy * dy));
      var rad = Math.min(maxR, Math.max(0, c.radius + spin * Math.sin(t * 5.5 + c.phase) * 0.1 + charge * Math.sin(t * 26 + c.phase) * 0.012));
      c.mesh.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
      c.mesh.rotation.x += dt * (c.spin * 0.35 + spin * c.spin * 5.5);
      c.mesh.rotation.y += dt * (c.spin * 0.25 + spin * c.spin * 4.2 + charge * 0.4);
    }

    /* Hearts orbit and bob */
    for (var h = 0; h < hearts.length; h++) {
      var hh = hearts[h];
      var a = hh.angle + t * hh.speed + spin * Math.sin(t * 3 + hh.phase) * 0.1;
      hh.mesh.position.set(Math.cos(a) * hh.radius, hh.y + Math.sin(t * 1.3 + hh.phase) * 0.1 + spin * Math.sin(t * 9 + hh.phase) * 0.16 + charge * Math.sin(t * 22 + hh.phase) * 0.04, Math.sin(a) * hh.radius * 0.6 + hh.z);
      hh.mesh.rotation.y = t * 0.7 + hh.phase;
      hh.mesh.rotation.z = Math.sin(t * 1.1 + hh.phase) * 0.35 + spin * Math.sin(t * 12 + hh.phase) * 0.25;
    }

    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(animate);
  }

  function renderOnce(now) {
    clock = clock || 1.0;
    // Evaluate the animation math for a single calm frame without scheduling.
    root.position.y = 0.265 + Math.sin(clock * 1.15) * 0.035;
    root.rotation.set(0, 0, 0);
    domeGroup.scale.set(1, 1, 1);
    for (var i = 0; i < capsules.length; i++) {
      var c = capsules[i];
      c.mesh.position.copy(c.home);
    }
    for (var h = 0; h < hearts.length; h++) {
      var hh = hearts[h];
      var a = hh.angle + clock * hh.speed;
      hh.mesh.position.set(Math.cos(a) * hh.radius, hh.y + Math.sin(clock * 1.3 + hh.phase) * 0.1, Math.sin(a) * hh.radius * 0.6 + hh.z);
      hh.mesh.rotation.y = clock * 0.7 + hh.phase;
    }
    renderer.render(scene, camera);
  }

  function start() {
    if (running) return;
    running = true;
    lastTime = 0;
    rafId = window.requestAnimationFrame(animate);
  }

  function stop() {
    running = false;
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function syncMotion() {
    if (isReduced()) {
      spin = 0; charge = 0;
      stop();
      renderOnce(performance.now());
    } else {
      resetPointer();
      start();
    }
  }

  /* Resize handling */
  if (window.ResizeObserver) {
    var ro = new ResizeObserver(function () {
      resize();
      if (!running) renderOnce(performance.now());
    });
    ro.observe(host);
  }
  window.addEventListener('resize', function () {
    resize();
    if (!running) renderOnce(performance.now());
  });

  if (reduceQuery) {
    var onReduceChange = function () { syncMotion(); };
    if (reduceQuery.addEventListener) reduceQuery.addEventListener('change', onReduceChange);
    else if (reduceQuery.addListener) reduceQuery.addListener(onReduceChange);
  }
  document.addEventListener('visibilitychange', function () {
    lastTime = 0;
  });

  canvas.addEventListener('webglcontextlost', function (ev) {
    ev.preventDefault();
    stop();
    fallback();
  });

  /* Go */
  resize();
  renderOnce(performance.now());
  syncMotion();
  window.LoveGachaScene = {
    active: true,
    kind: 'webgl',
    // Called by tests / tooling; not required for normal play.
    renderOnce: function () { renderOnce(performance.now()); },
    /* Renders synchronously and reads a 56×56 thumbnail straight from the
       live buffer, so callers can prove the scene is actually painted without
       forcing preserveDrawingBuffer on every phone. */
    snapshot: function () {
      renderer.render(scene, camera);
      var c = document.createElement('canvas');
      c.width = 56; c.height = 56;
      var g = c.getContext('2d');
      g.drawImage(canvas, 0, 0, 56, 56);
      var d = g.getImageData(0, 0, 56, 56).data;
      var opaque = 0, sum = 0, hash = 0;
      for (var i = 0; i < d.length; i += 4) {
        if (d[i + 3] > 12) opaque++;
        hash = (hash * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7 + d[i + 3] * 11) >>> 0;
        sum += d[i] + d[i + 1] + d[i + 2];
      }
      return { opaque: opaque, hash: hash, sum: sum };
    }
  };
  try { window.dispatchEvent(new Event('lovegacha:scene-ready')); } catch (err) { /* noop */ }
})();
