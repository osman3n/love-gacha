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

  /* ================================================================ draw show
     A tiny film for every lucky draw: a coin drops into the slot, the crank
     turns, a capsule rolls out of the chute onto its little tray, then it
     cracks open. Each tier gets its own colour, pacing, particle schedule,
     shock rings, glow rays, light and camera kick. Everything is written so
     the show reaches its finale before the reveal card opens (the renderer
     pauses once a sheet or the reveal covers it). */

  var DRAW_EXPOSURE = 1.06;
  var DRAW_TIMING = {
    coin: 700, windup: 300, spin: 1450, eject: 800,
    open: { common: 620, rare: 720, epic: 840, legendary: 1000, mythic: 1250 }
  };
  var DRAW_COLORS = {
    common:    [0xf3e3ff, 0xffd166, 0xfff3fb],
    rare:      [0x5ed4ff, 0x7dffcb, 0xffffff],
    epic:      [0xb784ff, 0x5ed4ff, 0xffd166, 0xe6d8ff],
    legendary: [0xffc93c, 0xff7a1a, 0xfff0a8, 0xffe066],
    mythic:    [0xff5ec4, 0xffd166, 0x7dffcb, 0xb784ff, 0x5ed4ff, 0xffffff, 0xff7a1a]
  };
  var DRAW_FX = {
    common: {
      sep: 0.5, glow: 0.8, light: 1.6, kick: 0, flash: 0.04, rays: 0, base: 0.11,
      events: [
        { at: 0.32, n: 10, speed: 1.25, pool: 'spark' },
        { at: 0.52, n: 8, speed: 1.5, pool: 'spark' }
      ],
      rings: [{ at: 0.40, max: 1.45, dur: 0.52 }]
    },
    rare: {
      sep: 0.62, glow: 1.0, light: 2.4, kick: 0.012, flash: 0.07, rays: 0.18, base: 0.125,
      events: [
        { at: 0.30, n: 22, speed: 1.8, pool: 'spark' },
        { at: 0.48, n: 16, speed: 2.1, pool: 'spark' },
        { at: 0.72, n: 12, speed: 2.4, pool: 'spark' }
      ],
      rings: [{ at: 0.36, max: 2.0, dur: 0.58 }, { at: 0.60, max: 2.6, dur: 0.62 }]
    },
    epic: {
      sep: 0.78, glow: 1.16, light: 3.4, kick: 0.034, flash: 0.12, rays: 0.4, base: 0.145,
      events: [
        { at: 0.28, n: 30, speed: 2.2, pool: 'spark' },
        { at: 0.44, n: 26, speed: 2.6, pool: 'spark' },
        { at: 0.60, n: 24, speed: 2.9, pool: 'spark' },
        { at: 0.78, n: 20, speed: 3.2, pool: 'spark' }
      ],
      rings: [{ at: 0.32, max: 2.5, dur: 0.56 }, { at: 0.50, max: 3.1, dur: 0.6 }, { at: 0.72, max: 3.5, dur: 0.66 }]
    },
    legendary: {
      sep: 0.98, glow: 1.38, light: 4.8, kick: 0.052, flash: 0.19, rays: 0.6, base: 0.165,
      events: [
        { at: 0.26, n: 40, speed: 2.5, pool: 'spark' },
        { at: 0.40, n: 34, speed: 2.9, pool: 'spark' },
        { at: 0.54, n: 30, speed: 3.2, pool: 'spark' },
        { at: 0.68, n: 26, speed: 3.5, pool: 'heart' },
        { at: 0.82, n: 24, speed: 3.9, pool: 'heart' }
      ],
      rings: [{ at: 0.30, max: 2.8, dur: 0.55 }, { at: 0.44, max: 3.5, dur: 0.58 }, { at: 0.6, max: 4.1, dur: 0.62 }, { at: 0.78, max: 4.6, dur: 0.68 }, { at: 0.92, max: 5.0, dur: 0.72 }]
    },
    mythic: {
      sep: 1.18, glow: 1.62, light: 6.8, kick: 0.078, flash: 0.32, rays: 0.75, base: 0.175,
      events: [
        { at: 0.22, n: 46, speed: 2.7, pool: 'spark' },
        { at: 0.34, n: 42, speed: 3.1, pool: 'spark' },
        { at: 0.46, n: 38, speed: 3.4, pool: 'heart' },
        { at: 0.58, n: 36, speed: 3.8, pool: 'spark' },
        { at: 0.70, n: 32, speed: 4.1, pool: 'heart' },
        { at: 0.84, n: 36, speed: 4.5, pool: 'spark' },
        { at: 0.94, n: 26, speed: 4.8, pool: 'heart' }
      ],
      rings: [{ at: 0.26, max: 3.1, dur: 0.5 }, { at: 0.38, max: 3.9, dur: 0.54 }, { at: 0.5, max: 4.6, dur: 0.58 }, { at: 0.64, max: 5.1, dur: 0.62 }, { at: 0.8, max: 5.5, dur: 0.66 }, { at: 0.94, max: 5.9, dur: 0.7 }]
    }
  };

  /* -- small procedural textures for the effects ---------------------- */
  function drawGlowTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d');
    var grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.25, 'rgba(255,255,255,0.85)');
    grd.addColorStop(0.55, 'rgba(255,255,255,0.32)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function drawSparkTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var g = c.getContext('2d'); g.translate(32, 32);
    var grd = g.createRadialGradient(0, 0, 0, 0, 0, 30);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.32, 'rgba(255,255,255,0.9)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.beginPath();
    for (var i = 0; i < 16; i++) {
      var a = (i / 16) * Math.PI * 2;
      var r = (i % 2 === 0) ? 30 : 9;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath(); g.fill();
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function drawHeartTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var g = c.getContext('2d'); g.translate(32, 31); g.fillStyle = '#fff';
    drawHeart(g, 0, 0, 15);
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function drawRaysTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var g = c.getContext('2d'); g.translate(128, 128);
    var grd = g.createRadialGradient(0, 0, 10, 0, 0, 126);
    grd.addColorStop(0, 'rgba(255,255,255,0.95)');
    grd.addColorStop(0.3, 'rgba(255,255,255,0.55)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    for (var i = 0; i < 12; i++) {
      var a = (i / 12) * Math.PI * 2;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos(a - 0.06) * 126, Math.sin(a - 0.06) * 126);
      g.lineTo(Math.cos(a + 0.06) * 126, Math.sin(a + 0.06) * 126);
      g.closePath(); g.fill();
    }
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  var texGlow = drawGlowTexture();
  var texSpark = drawSparkTexture();
  var texHeart = drawHeartTexture();
  var texRays = drawRaysTexture();

  var EGG_R = 0.19;
  var EGG_REST = new THREE.Vector3(0, -1.835, 1.23);   // bob-local heart of the prize capsule
  var FX_ORIGIN = new THREE.Vector3(0, -1.80, 1.30);

  /* -- coin ------------------------------------------------------------ */
  var coinGroup = new THREE.Group();
  coinGroup.visible = false;
  bob.add(coinGroup);
  var coinMat = new THREE.MeshStandardMaterial({ color: 0xffd257, roughness: 0.22, metalness: 0.88, envMapIntensity: 1.5, emissive: 0x8a4b00, emissiveIntensity: 0.28 });
  var coinDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.03, 28), coinMat);
  coinDisc.rotation.x = Math.PI / 2;
  coinDisc.castShadow = true;
  coinGroup.add(coinDisc);
  var coinRim = new THREE.Mesh(new THREE.TorusGeometry(0.093, 0.011, 8, 28), new THREE.MeshStandardMaterial({ color: 0xfff1ad, roughness: 0.25, metalness: 0.7 }));
  coinRim.position.z = 0.017;
  coinGroup.add(coinRim);
  var coinMark = new THREE.Mesh(makeHeartGeometry(0.036), new THREE.MeshBasicMaterial({ color: 0xfff3c8, toneMapped: false }));
  coinMark.position.z = 0.019;
  coinGroup.add(coinMark);

  var drawSlotMat = new THREE.SpriteMaterial({ map: texGlow, color: 0xffe6a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false });
  var drawSlotGlow = new THREE.Sprite(drawSlotMat);
  drawSlotGlow.position.set(0.74, -1.04, 1.03);
  drawSlotGlow.scale.set(0.85, 0.85, 1);
  bob.add(drawSlotGlow);

  /* -- prize tray in front of the base ---------------------------------- */
  var trayGroup = new THREE.Group();
  trayGroup.position.set(0, -2.06, 1.23);
  trayGroup.visible = false;
  bob.add(trayGroup);
  var trayDish = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.37, 0.07, 36), matDeep);
  trayDish.castShadow = true;
  trayGroup.add(trayDish);
  var trayRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.02, 8, 40), matGold);
  trayRing.rotation.x = Math.PI / 2;
  trayRing.position.y = 0.035;
  trayGroup.add(trayRing);
  /* top of the tray is at y = -2.025 = EGG_REST.y - EGG_R */

  /* -- the prize capsule (two halves + a surprise inside) --------------- */
  var eggGroup = new THREE.Group();
  eggGroup.visible = false;
  eggGroup.position.copy(EGG_REST);
  bob.add(eggGroup);
  var eggTopMat = new THREE.MeshStandardMaterial({ color: 0xfdf3ff, roughness: 0.22, metalness: 0.05, envMapIntensity: 1.2, transparent: true, emissive: 0xff9bd0, emissiveIntensity: 0.1 });
  var eggBotMat = new THREE.MeshStandardMaterial({ color: 0xffc4e2, roughness: 0.22, metalness: 0.05, envMapIntensity: 1.2, transparent: true, emissive: 0xff9bd0, emissiveIntensity: 0.1 });
  var eggTop = new THREE.Mesh(new THREE.SphereGeometry(EGG_R, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2), eggTopMat);
  var eggBot = new THREE.Mesh(new THREE.SphereGeometry(EGG_R, 28, 18, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), eggBotMat);
  eggTop.castShadow = true; eggBot.castShadow = true;
  eggGroup.add(eggTop);
  eggGroup.add(eggBot);
  var eggSeamMat = new THREE.MeshStandardMaterial({ color: 0xffc247, roughness: 0.26, metalness: 0.75, transparent: true });
  var eggSeam = new THREE.Mesh(new THREE.TorusGeometry(EGG_R * 1.004, 0.011, 8, 32), eggSeamMat);
  eggSeam.rotation.x = Math.PI / 2;
  eggGroup.add(eggSeam);
  var eggMark = new THREE.Sprite(new THREE.SpriteMaterial({ map: (function () {
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var g = c.getContext('2d');
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.font = '900 46px Fredoka, "Arial Rounded MT Bold", Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('?', 32, 35);
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })(), transparent: true, depthWrite: false, toneMapped: false }));
  eggMark.scale.set(0.16, 0.16, 1);
  eggMark.position.set(0, 0.0, EGG_R + 0.03);
  eggGroup.add(eggMark);

  var eggCoreMat = new THREE.MeshStandardMaterial({ color: 0xffe07a, roughness: 0.18, metalness: 0.45, envMapIntensity: 1.6, emissive: 0xffb300, emissiveIntensity: 1.1 });
  var eggCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), eggCoreMat);
  eggCore.visible = false;
  eggGroup.add(eggCore);
  var eggLight = new THREE.PointLight(0xffd166, 0, 4.2, 2);
  eggLight.position.set(0, 0.25, 0.6);
  eggGroup.add(eggLight);
  var eggGlowMat = new THREE.SpriteMaterial({ map: texGlow, color: 0xffd166, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false });
  var eggGlow = new THREE.Sprite(eggGlowMat);
  eggGlow.scale.set(1.5, 1.5, 1);
  eggGlow.position.set(0, 0.02, 0.02);
  eggGlow.renderOrder = 4;
  eggGroup.add(eggGlow);

  var eggRaysMat = new THREE.MeshBasicMaterial({ map: texRays, transparent: true, opacity: 0, color: 0xffd166, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  var eggRays = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), eggRaysMat);
  eggRays.position.set(0, -1.78, 1.04);
  eggRays.renderOrder = 3;
  bob.add(eggRays);

  /* -- spark & heart sprite pools --------------------------------------- */
  function makeSpritePool(count, tex) {
    var pool = [];
    for (var i = 0; i < count; i++) {
      var material = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      var sprite = new THREE.Sprite(material);
      sprite.visible = false;
      bob.add(sprite);
      pool.push({ sprite: sprite, alive: false, age: 0, life: 1, vx: 0, vy: 0, vz: 0, grav: -3, size: 0.1, rot: 0, rotSpeed: 0 });
    }
    return pool;
  }
  var sparkPool = makeSpritePool(150, texSpark);
  var heartPool = makeSpritePool(40, texHeart);

  /* -- expanding rings ---------------------------------------------------- */
  var ringPool = [];
  for (var ri = 0; ri < 6; ri++) {
    var ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    var ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 48), ringMat);
    ringMesh.position.copy(FX_ORIGIN);
    ringMesh.visible = false;
    ringMesh.renderOrder = 5;
    bob.add(ringMesh);
    ringPool.push({ mesh: ringMesh, mat: ringMat, alive: false, age: 0, dur: 0.6, max: 2 });
  }

  /* -- draw state --------------------------------------------------------- */
  var draw = {
    phase: 'idle',        // idle | coin | coinDone | eject | rest | open | done
    t0: 0, restT0: 0, tier: 'common', openDur: 0.62,
    evIdx: 0, ringIdx: 0, firedRings: 0, landed: false, kick2: false, kick3: false
  };
  var camKick = 0;
  var viewing = false;
  var viewBlend = 0;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function smoothstep(a, b, x) { var t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); }

  function setEggColors(tier) {
    var cols = DRAW_COLORS[tier] || DRAW_COLORS.common;
    var a = cols[0], b = cols[cols.length > 1 ? 1 : 0], c = cols[cols.length > 2 ? 2 : 0];
    eggBotMat.color.setHex(a); eggBotMat.emissive.setHex(a);
    eggTopMat.color.setHex(b); eggTopMat.emissive.setHex(c);
    eggGlowMat.color.setHex(c);
    eggRaysMat.color.setHex(c);
    eggLight.color.setHex(c);
    eggCoreMat.emissive.setHex(c);
  }

  function resetEggPose() {
    eggTop.position.set(0, 0, 0); eggTop.rotation.set(0, 0, 0);
    eggBot.position.set(0, 0, 0); eggBot.rotation.set(0, 0, 0);
    eggTopMat.opacity = 1; eggBotMat.opacity = 1; eggSeamMat.opacity = 1;
    eggTopMat.emissiveIntensity = 0.1; eggBotMat.emissiveIntensity = 0.1;
    eggTop.visible = true; eggBot.visible = true; eggSeam.visible = true; eggMark.visible = true;
    eggCore.visible = false; eggCore.scale.setScalar(0.01);
    eggCore.rotation.set(0, 0, 0);
    eggGroup.scale.setScalar(1);
    eggGroup.rotation.set(0, 0, 0);
    eggGroup.position.copy(EGG_REST);
    eggLight.intensity = 0;
    eggGlowMat.opacity = 0;
    eggGlow.scale.set(1.5, 1.5, 1);
    eggRaysMat.opacity = 0;
    eggRays.visible = false;
    eggRays.rotation.z = 0;
  }

  function clearPool(pool) {
    for (var i = 0; i < pool.length; i++) {
      pool[i].alive = false;
      pool[i].sprite.visible = false;
    }
  }

  function drawReset() {
    draw.phase = 'idle'; draw.evIdx = 0; draw.ringIdx = 0; draw.firedRings = 0; draw.landed = false;
    coinGroup.visible = false; drawSlotMat.opacity = 0;
    trayGroup.visible = false;
    eggGroup.visible = false;
    resetEggPose();
    clearPool(sparkPool); clearPool(heartPool);
    for (var i = 0; i < ringPool.length; i++) { ringPool[i].alive = false; ringPool[i].mesh.visible = false; }
    renderer.toneMappingExposure = DRAW_EXPOSURE;
    camKick = 0;
    chuteFlap.position.set(0, -1.65, 0.9);
    chuteFlap.rotation.set(0, 0, 0);
  }

  function drawCoin() {
    if (isReduced()) return;
    drawReset();
    draw.phase = 'coin'; draw.t0 = clock;
    coinGroup.visible = true;
    coinGroup.position.set(1.06, 0.55, 1.75);
    coinGroup.scale.setScalar(1);
    coinGroup.rotation.set(0, 0, 0);
  }

  function drawEject(tier) {
    if (isReduced()) return;
    draw.tier = (DRAW_FX[tier] ? tier : 'common');
    draw.phase = 'eject'; draw.t0 = clock; draw.landed = false;
    setEggColors(draw.tier);
    resetEggPose();
    eggGroup.visible = true;
    trayGroup.visible = true;
    eggGroup.position.set(0, -1.64, 0.98);
    eggGroup.scale.setScalar(0.5);
  }

  function drawOpen(tier) {
    if (isReduced()) return;
    if (DRAW_FX[tier]) { draw.tier = tier; setEggColors(tier); }
    draw.phase = 'open'; draw.t0 = clock;
    draw.openDur = (DRAW_TIMING.open[draw.tier] || 620) / 1000;
    draw.evIdx = 0; draw.firedRings = 0; draw.kick2 = false; draw.kick3 = false;
  }

  function spawnBurst(tier, ev) {
    var fx = DRAW_FX[tier];
    var cols = DRAW_COLORS[tier];
    var pool = ev.pool === 'heart' ? heartPool : sparkPool;
    var made = 0;
    for (var i = 0; i < pool.length && made < ev.n; i++) {
      var p = pool[i];
      if (p.alive) continue;
      p.alive = true; p.age = 0;
      var isHeart = ev.pool === 'heart';
      p.life = rand(0.55, 0.95) * (isHeart ? 1.15 : 1) * (0.86 + (DRAW_TIMING.open[tier] / 1000) * 0.22);
      p.grav = isHeart ? -2.2 : -3.3;
      var vx = rand(-0.85, 0.85), vy = rand(0.25, 1.25), vz = rand(0.15, 1.05);
      var len = Math.sqrt(vx * vx + vy * vy + vz * vz);
      var sp = ev.speed * rand(0.55, 1.18);
      p.vx = (vx / len) * sp; p.vy = (vy / len) * sp; p.vz = (vz / len) * sp;
      p.size = (fx.base * rand(0.55, 1.3)) * (isHeart ? 1.55 : 1);
      p.rot = Math.random() * Math.PI * 2; p.rotSpeed = rand(-7, 7);
      p.sprite.material.color.setHex(cols[Math.floor(Math.random() * cols.length)]);
      p.sprite.position.set(FX_ORIGIN.x + rand(-0.12, 0.12), FX_ORIGIN.y + rand(-0.06, 0.14), FX_ORIGIN.z + rand(-0.05, 0.1));
      p.sprite.material.rotation = p.rot;
      p.sprite.material.opacity = 1;
      p.sprite.scale.setScalar(p.size);
      p.sprite.visible = true;
      made++;
    }
  }

  function spawnRing(tier, spec) {
    var r = ringPool[draw.ringIdx % ringPool.length];
    draw.ringIdx++;
    var cols = DRAW_COLORS[tier];
    r.alive = true; r.age = 0;
    r.dur = spec.dur || 0.62; r.max = spec.max || 2.6;
    r.mat.color.setHex(cols[Math.floor(Math.random() * cols.length)]);
    r.mat.opacity = 0.9;
    r.mesh.position.copy(FX_ORIGIN);
    r.mesh.scale.setScalar(0.2);
    r.mesh.visible = true;
  }

  function drawUpdate(dt, t) {
    renderer.toneMappingExposure = DRAW_EXPOSURE;
    var cols = DRAW_COLORS[draw.tier] || DRAW_COLORS.common;

    if (draw.phase === 'coin') {
      var p = clamp01((clock - draw.t0) / (DRAW_TIMING.coin / 1000 - 0.06));
      var drop = Math.pow(p, 1.55);
      coinGroup.position.set(1.04 + (0.74 - 1.04) * smoothstep(0, 0.55, p), 0.55 + (-1.04 - 0.55) * drop, 1.72 + (0.97 - 1.72) * drop);
      coinGroup.rotation.z = t * 20;
      coinGroup.rotation.y = Math.sin(p * Math.PI) * 0.55;
      coinGroup.scale.setScalar(1 - 0.42 * smoothstep(0.72, 1, p));
      drawSlotMat.opacity = smoothstep(0.72, 0.9, p) * (1 - smoothstep(0.94, 1, p)) * 0.95;
      drawSlotGlow.scale.setScalar(0.7 + 0.3 * Math.sin(p * Math.PI));
      if (p >= 1) {
        coinGroup.visible = false; drawSlotMat.opacity = 0; draw.phase = 'coinDone';
      }
      return;
    }

    if (draw.phase === 'eject') {
      var pe = clamp01((clock - draw.t0) / (DRAW_TIMING.eject / 1000 - 0.02));
      var u = 1 - Math.pow(1 - pe, 2.0);                 // fast out of the chute, then settle
      var v = 1 - u;
      var y = v * v * -1.64 + 2 * u * v * -1.38 + u * u * EGG_REST.y;
      var z = v * v * 0.98 + 2 * u * v * 1.42 + u * u * EGG_REST.z;
      if (pe > 0.82) y += Math.sin(((pe - 0.82) / 0.18) * Math.PI) * 0.045;
      eggGroup.position.set(0, y, z);
      eggGroup.rotation.x = u * Math.PI * 4;
      eggGroup.rotation.z = Math.sin(u * Math.PI) * 0.22;
      eggGroup.scale.setScalar(0.5 + 0.5 * smoothstep(0, 0.24, pe));
      var openF = pe < 0.16 ? pe / 0.16 : Math.max(0, 1 - (pe - 0.16) / 0.6);
      chuteFlap.rotation.x = -1.08 * openF;
      chuteFlap.position.z = 0.9 + 0.12 * openF;
      chuteFlap.position.y = -1.65 - 0.03 * openF;
      eggLight.intensity = 0.5 * smoothstep(0.3, 1, pe);
      eggGlowMat.opacity = 0.22 * smoothstep(0.3, 1, pe);
      if (pe >= 1) {
        eggGroup.position.copy(EGG_REST);
        eggGroup.rotation.set(0, 0, 0); eggGroup.scale.setScalar(1);
        draw.phase = 'rest'; draw.restT0 = clock;
      }
      return;
    }

    if (draw.phase === 'rest') {
      var since = clock - draw.restT0;
      eggGroup.position.y = EGG_REST.y + Math.sin(since * 3.1) * 0.012;
      eggGroup.rotation.z = Math.sin(since * 2.1) * 0.05;
      eggGlowMat.opacity = 0.2 + 0.06 * Math.sin(since * 4);
      return;
    }

    if (draw.phase === 'open') {
      var fx = DRAW_FX[draw.tier];
      var po = clamp01((clock - draw.t0) / draw.openDur);
      var split = smoothstep(0.24, 0.78, po);
      var sep = fx.sep;
      var tremble = (1 - smoothstep(0.02, 0.3, po)) * 0.12;
      eggGroup.rotation.z = Math.sin(clock * 46) * tremble;
      eggGroup.rotation.x = Math.cos(clock * 39) * tremble * 0.6;
      eggGroup.position.y = EGG_REST.y + Math.sin(clock * 58) * 0.014 * tremble + smoothstep(0.2, 0.55, po) * 0.09;
      eggGroup.position.x = Math.sin(clock * 52) * 0.012 * tremble;

      // the two halves butterfly apart, spin a little, and fade at the end
      eggTop.position.set(split * 0.16 * sep, split * 0.98 * sep, 0);
      eggTop.rotation.set(split * 0.35 * sep, split * 0.25 * sep, -split * 1.25 * sep);
      eggBot.position.set(-split * 0.08 * sep, -split * 0.2 * sep, 0);
      eggBot.rotation.set(-split * 0.2 * sep, -split * 0.2 * sep, split * 0.42 * sep);
      var fade = 1 - smoothstep(0.74, 1, po);
      eggTopMat.opacity = fade; eggBotMat.opacity = fade; eggSeamMat.opacity = fade;
      eggMark.visible = split < 0.06;
      var glowUp = smoothstep(0.12, 0.35, po);
      eggTopMat.emissiveIntensity = 0.1 + 0.9 * glowUp * (1 - 0.6 * split);
      eggBotMat.emissiveIntensity = 0.1 + 0.9 * glowUp * (1 - 0.6 * split);
      if (draw.tier === 'mythic') {
        // hue-cycling shell for the rainbow-tier prize
        var hue = (clock * 0.55) % 1;
        eggTopMat.color.setHSL(hue, 0.85, 0.7); eggBotMat.color.setHSL((hue + 0.33) % 1, 0.85, 0.62);
        eggGlowMat.color.setHSL((hue + 0.66) % 1, 0.75, 0.68);
        eggRaysMat.color.setHSL((hue + 0.16) % 1, 0.8, 0.72);
        eggLight.color.setHSL((hue + 0.5) % 1, 0.8, 0.65);
      } else {
        eggGlowMat.color.setHex(cols[Math.min(2, cols.length - 1)]);
        eggRaysMat.color.setHex(cols[Math.min(2, cols.length - 1)]);
        eggLight.color.setHex(cols[Math.min(2, cols.length - 1)]);
      }

      // the surprise inside the capsule pops into the light
      eggCore.visible = split > 0.04 && po < 0.97;
      eggCore.scale.setScalar(Math.max(0.01, smoothstep(0.24, 0.55, po) * (1 + 0.22 * Math.sin(clock * 9))));
      eggCore.rotation.y += dt * 4.2; eggCore.rotation.x += dt * 1.8;
      if (draw.tier === 'mythic') { var hc = (clock * 0.9) % 1; eggCoreMat.color.setHSL(hc, 0.85, 0.68); eggCoreMat.emissive.setHSL(hc, 0.9, 0.55); }
      else eggCoreMat.color.setHex(cols[Math.min(1, cols.length - 1)]);

      var bloom = Math.sin(Math.min(1, po / 0.92) * Math.PI);
      eggGlowMat.opacity = Math.min(1, bloom * 0.85 * fx.glow);
      eggGlow.scale.setScalar(1.15 + 0.65 * fx.glow + 0.25 * Math.sin(clock * 8));
      eggLight.intensity = fx.light * bloom * (0.7 + 0.3 * Math.sin(clock * 9));

      if (fx.rays > 0) {
        eggRays.visible = true;
        eggRaysMat.opacity = fx.rays * bloom;
        eggRays.rotation.z = clock * (0.35 + fx.glow * 0.35);
        var rs = 0.7 + 0.45 * fx.glow + 0.18 * Math.sin(clock * 2.5);
        eggRays.scale.set(rs, rs, 1);
      } else { eggRays.visible = false; }

      // exposure flash timed to the crack moment
      var flash = fx.flash * Math.exp(-Math.pow((po - 0.36) / 0.14, 2));
      if (draw.tier === 'mythic') flash += fx.flash * 0.4 * Math.exp(-Math.pow((po - 0.72) / 0.12, 2));
      renderer.toneMappingExposure = DRAW_EXPOSURE + flash;

      // scheduled bursts and rings
      while (draw.evIdx < fx.events.length && po >= fx.events[draw.evIdx].at) {
        spawnBurst(draw.tier, fx.events[draw.evIdx]);
        var ev = fx.events[draw.evIdx];
        if (ev.at >= 0.5) camKick = Math.max(camKick, fx.kick * (ev.at >= 0.8 ? 0.6 : 0.4));
        draw.evIdx++;
      }
      while (draw.firedRings < fx.rings.length && po >= fx.rings[draw.firedRings].at) {
        spawnRing(draw.tier, fx.rings[draw.firedRings]);
        draw.firedRings++;
      }
      if (po >= 0.3 && !draw.kick2) { draw.kick2 = true; camKick = Math.max(camKick, fx.kick); }
      if (po >= 0.66 && fx.kick > 0.05 && !draw.kick3) { draw.kick3 = true; camKick = Math.max(camKick, fx.kick * 0.7); }
      if (po >= 1) { draw.phase = 'done'; eggLight.intensity = 0; eggRays.visible = false; eggGlowMat.opacity = 0; eggGroup.visible = false; }
    }
  }

  /* Advance the particle pools and rings on every frame (also while the egg
     settles, so bursts keep drifting naturally after the open phase). */
  function drawParticles(dt, t) {
    for (var pi = 0; pi < 2; pi++) {
      var pool = pi === 0 ? sparkPool : heartPool;
      for (var i = 0; i < pool.length; i++) {
        var p = pool[i];
        if (!p.alive) continue;
        p.age += dt;
        if (p.age >= p.life) { p.alive = false; p.sprite.visible = false; continue; }
        p.vy += p.grav * dt;
        var drag = Math.exp(-1.35 * dt);
        p.vx *= drag; p.vy *= drag; p.vz *= drag;
        p.sprite.position.x += p.vx * dt;
        p.sprite.position.y += p.vy * dt;
        p.sprite.position.z += p.vz * dt;
        var q = p.age / p.life;
        var fadeA = Math.min(1, q / 0.08) * (1 - smoothstep(0.62, 1, q));
        p.sprite.material.opacity = fadeA;
        p.sprite.material.rotation = p.rot + p.rotSpeed * p.age;
        p.sprite.scale.setScalar(p.size * (0.7 + 0.55 * Math.sin(Math.min(1, q * 2.2) * Math.PI * 0.5) + 0.15 * Math.sin(p.age * 20 + p.rot)));
        if (pi === 1) p.sprite.material.rotation = p.rot + Math.sin(p.age * 3 + p.rot) * 0.5;
      }
    }
    for (var rj = 0; rj < ringPool.length; rj++) {
      var r = ringPool[rj];
      if (!r.alive) continue;
      r.age += dt;
      var rq = r.age / r.dur;
      if (rq >= 1) { r.alive = false; r.mesh.visible = false; continue; }
      var rs2 = 0.35 + (r.max - 0.35) * (1 - Math.pow(1 - rq, 2.4));
      r.mesh.scale.setScalar(Math.max(0.05, rs2));
      r.mesh.rotation.z = rq * 0.25;
      r.mat.opacity = Math.pow(1 - rq, 1.7) * 0.9;
    }
  }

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
      if (draw.phase === 'idle' || draw.phase === 'done') renderer.toneMappingExposure = DRAW_EXPOSURE;
      hiddenFrames++;
      // Keep the loop alive: a sheet or the reveal card can leave at any time,
      // and the cabinet must already be moving when the player looks back.
      rafId = window.requestAnimationFrame(animate);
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
    root.rotation.y = smooth.x * (0.24 + 0.68 * viewBlend) + Math.sin(t * 0.55) * 0.025 * (1 - viewBlend) + Math.sin(t * 0.35) * 0.12 * viewBlend + Math.sin(t * 11) * 0.045 * spin;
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

    /* Draw film: coin → capsule → cracking open, plus drifting particles */
    drawUpdate(dt, t);
    drawParticles(dt, t);

    /* Camera: gentle 3D-view blend plus a tiny kick on big moments */
    viewBlend += ((viewing ? 1 : 0) - viewBlend) * Math.min(1, dt * 4.5);
    camKick *= Math.exp(-dt * 4.2);
    if (camKick < 0.0004) camKick = 0;
    var shakeX = Math.sin(t * 61) * camKick * 0.06 + Math.sin(t * 43) * camKick * 0.03;
    var shakeY = Math.cos(t * 53) * camKick * 0.045;
    camera.position.set(shakeX, 0.95 + shakeY - viewBlend * 0.05, cameraDistance * (1 - viewBlend * 0.09) - camKick * 0.25);
    camera.lookAt(0, camTargetY - viewBlend * 0.07, 0);

    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(animate);
  }

  function renderOnce(now) {
    clock = clock || 1.0;
    // Evaluate the animation math for a single calm frame without scheduling.
    root.position.y = 0.265 + Math.sin(clock * 1.15) * 0.035;
    root.rotation.set(0, viewing ? -0.35 : 0, 0);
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
      spin = 0; charge = 0; viewBlend = viewing ? 1 : 0;
      renderer.toneMappingExposure = DRAW_EXPOSURE;
      camera.position.set(0, 0.95 - viewBlend * 0.05, cameraDistance * (1 - viewBlend * 0.09));
      camera.lookAt(0, camTargetY - viewBlend * 0.07, 0);
      stop();
      renderOnce(performance.now());
    } else {
      resetPointer();
      start();
    }
  }

  function setViewing(on) {
    viewing = !!on;
    if (host) host.classList.toggle('is-viewing', viewing);
    refitCamera();
    if (!running) {
      viewBlend = viewing ? 1 : 0;
      renderer.toneMappingExposure = DRAW_EXPOSURE;
      camera.position.set(0, 0.95 - viewBlend * 0.05, cameraDistance * (1 - viewBlend * 0.09));
      camera.lookAt(0, camTargetY - viewBlend * 0.07, 0);
      renderOnce(performance.now());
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
    if (!document.hidden) start();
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
    timing: DRAW_TIMING,
    coin: drawCoin,
    eject: drawEject,
    open: drawOpen,
    resetDraw: drawReset,
    setViewing: setViewing,
    phase: function () { return draw.phase; },
    phaseInfo: function () {
      return { phase: draw.phase, tier: draw.tier, camKick: camKick, exposure: renderer.toneMappingExposure,
        liveSparks: sparkPool.filter(function (p) { return p.alive; }).length,
        liveHearts: heartPool.filter(function (p) { return p.alive; }).length };
    },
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
