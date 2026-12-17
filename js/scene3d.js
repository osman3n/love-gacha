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

  /* A detective ... sorry, an IT dog's checked shirt. */
  function plaidTexture() {
    var c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    var g = c.getContext('2d');
    g.fillStyle = '#5d93cf'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = 'rgba(255,255,255,0.55)';
    for (var i = 4; i < 64; i += 16) { g.fillRect(i, 0, 4, 64); g.fillRect(0, i, 64, 4); }
    g.fillStyle = 'rgba(20,30,78,0.55)';
    for (var j = 10; j < 64; j += 16) { g.fillRect(j, 0, 2, 64); g.fillRect(0, j, 64, 2); }
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 1.5);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  /* Staff pass of the IT department: a small cream card with a bold "IT 狗". */
  function badgeTexture() {
    var c = document.createElement('canvas');
    c.width = 256; c.height = 320;
    var g = c.getContext('2d');
    g.clearRect(0, 0, 256, 320);
    g.fillStyle = '#fffdf4';
    g.beginPath();
    var r = 26, x = 8, y = 8, w = 240, h = 304;
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
    g.fill();
    g.fillStyle = '#2f62b8';
    g.fillRect(8, 44, 240, 58);
    g.fillStyle = '#fffdf4';
    g.font = '700 26px Fredoka, "Trebuchet MS", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('IT DEPT.', 128, 74);
    g.fillStyle = '#2a1730';
    g.font = '700 92px "Microsoft JhengHei", "PingFang HK", "Noto Sans HK", sans-serif';
    g.fillText('IT 狗', 128, 188);
    g.fillStyle = '#d2487a';
    g.font = '700 24px Fredoka, "Trebuchet MS", Arial, sans-serif';
    g.fillText('#404 NOT FOUND', 128, 274);
    g.strokeStyle = '#2a1730';
    g.lineWidth = 8;
    g.beginPath(); g.roundRect ? g.roundRect(8, 8, 240, 304, 26) : g.rect(8, 8, 240, 304); g.stroke();
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  /* A glowing signboard for the Hong Kong night. Transparent background so only
     the lit strokes and their halo appear on the frame. */
  function neonTexture() {
    var c = document.createElement('canvas');
    c.width = 512; c.height = 160;
    var g = c.getContext('2d');
    g.clearRect(0, 0, 512, 160);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '700 92px "Microsoft JhengHei", "PingFang HK", "Noto Sans HK", "Heiti TC", sans-serif';
    g.shadowColor = '#ff4fa3';
    g.shadowBlur = 26;
    g.fillStyle = '#ffd9f1';
    g.fillText('香港', 214, 86);
    g.shadowColor = '#25e6ff';
    g.fillStyle = '#d9fbff';
    g.fillText('♥', 384, 86);
    g.shadowBlur = 12;
    g.lineWidth = 3;
    g.strokeStyle = '#ffe6fb';
    g.strokeText('香港', 214, 86);
    g.strokeStyle = '#c8f8ff';
    g.strokeText('♥', 384, 86);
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

  /* ------------------------------------------------------------ 3D themes
     One palette per skin: cabinet colours, light, capsule wrapper pairs. */
  var THEMES = {
    sweet: {
      body: 0xff86b5, deep: 0xef4f8c, cream: 0xfff3dd, gold: 0xffc247, mint: 0x36d9b7, dark: 0x2a1730, glass: 0xe6f7ff,
      hearts: [0xff5ea5, 0xffc247, 0x9a7bff, 0x46e0ba],
      hemiSky: 0xfff6ea, hemiGround: 0xffc4d6, fill: 0xaeeaff, rim: 0xffe0a8,
      capsules: PAIRS
    },
    boyfriend: {
      body: 0x4f8cff, deep: 0x2256c8, cream: 0xeaf1ff, gold: 0xffd35a, mint: 0x35e0c8, dark: 0x0b1530, glass: 0xdff0ff,
      hearts: [0x5ab0ff, 0xffd35a, 0x9d8cff, 0x35e0c8],
      hemiSky: 0xdbe9ff, hemiGround: 0x5679c9, fill: 0x8fd6ff, rim: 0xffe2a0,
      capsules: [['#5ab0ff', '#ffd35a'], ['#7dffd9', '#2bd4b0'], ['#dbe9ff', '#7ab7ff'], ['#b0a2ff', '#6d5cff'], ['#ffe27a', '#ffb020'], ['#c9a7ff', '#8f66ff'], ['#ff8f7a', '#ff4f6e'], ['#ffffff', '#ffe0ef'], ['#9be8ff', '#3fb8ff'], ['#ffd166', '#ff7a1a']]
    },
    christmas: {
      body: 0xe0453e, deep: 0xa51f2b, cream: 0xfff4e6, gold: 0xffd05a, mint: 0x1faf7a, dark: 0x221010, glass: 0xeafaff,
      hearts: [0xff5a52, 0xffd05a, 0x3ccf8e, 0xf6f1e6],
      hemiSky: 0xfff2dd, hemiGround: 0xd58a8a, fill: 0xa9f0d0, rim: 0xffd89c,
      capsules: [['#e8473f', '#1faf7a'], ['#ffd05a', '#e8473f'], ['#fff5e8', '#e8473f'], ['#1faf7a', '#0c6b46'], ['#ffd05a', '#ff5a3c'], ['#b9f6e6', '#1faf7a'], ['#ffffff', '#ffe0e0'], ['#9ce3c2', '#2bd4b0'], ['#ffb347', '#ff6b35'], ['#d1f5a8', '#4ec27a']]
    },
    halloween: {
      body: 0xff8a2b, deep: 0x7b2d9f, cream: 0xfff2d6, gold: 0xffd05a, mint: 0x6fe07d, dark: 0x1a0b26, glass: 0xe9e1ff,
      hearts: [0xff8a2b, 0xffd05a, 0x9d5cff, 0x7cf0a1],
      hemiSky: 0xf5e8ff, hemiGround: 0x8a5fbf, fill: 0xb28cff, rim: 0xffb763,
      capsules: [['#ff8a2b', '#7b2d9f'], ['#7cf0a1', '#2ea35a'], ['#ffd05a', '#ff8a2b'], ['#a06bff', '#5a2ea6'], ['#ffe9b0', '#ffb020'], ['#ff9ad1', '#d34f9c'], ['#b9f6e6', '#36d9b7'], ['#ffffff', '#f0d8ff'], ['#d9d2ff', '#8b62ff'], ['#ffb347', '#ff7a1a']]
    },
    bloody: {
      body: 0xd61b2f, deep: 0x6d0a16, cream: 0xf3e4da, gold: 0xc9b9a8, mint: 0x8f1622, dark: 0x1a0407, glass: 0xffd9d9,
      hearts: [0xff3344, 0xd9c5b3, 0x7a1020, 0xff7a7a],
      hemiSky: 0xffe9e4, hemiGround: 0x9a2a35, fill: 0xff7d7d, rim: 0xff8f8f,
      capsules: [['#e02536', '#5c0810'], ['#ff8a8a', '#b7122a'], ['#f3e4da', '#c9b9a8'], ['#a31b2c', '#520613'], ['#ffd7c9', '#ff6a78'], ['#eab6b0', '#9f4c54'], ['#ff5a5a', '#c20d22'], ['#ffffff', '#f5d6d6'], ['#d54a50', '#7a0d1a'], ['#ffb1a0', '#e03f4a']]
    },
    programmer: {
      body: 0x2f8f6b, deep: 0x145a43, cream: 0xe9f6dc, gold: 0xffcc33, mint: 0x8dff5c, dark: 0x08130d, glass: 0xd8ffe6,
      hearts: [0x7dff5c, 0xffcc33, 0x33d6c4, 0xc6ffb0],
      hemiSky: 0xd9ffe9, hemiGround: 0x3a6b56, fill: 0x7dffab, rim: 0xb7ff8a,
      capsules: [['#7dff5c', '#0f8a45'], ['#33d6c4', '#0a7a6b'], ['#ffcc33', '#ff8a00'], ['#b9f6e6', '#2bd4b0'], ['#d9ffd0', '#4ec27a'], ['#7dffd0', '#1faf7a'], ['#c9ff7a', '#3da82b'], ['#ffffff', '#c8ffd8'], ['#9dffc8', '#35e0c8'], ['#ffe27a', '#ffb020']]
    },
    cat: {
      body: 0xffb38a, deep: 0xc26b4d, cream: 0xfff6e8, gold: 0xffcb63, mint: 0xf6c6d3, dark: 0x4a2a1e, glass: 0xdff4f9,
      hearts: [0xff91a8, 0xffcb63, 0xb98a66, 0xf6c6d3],
      hemiSky: 0xfff5e2, hemiGround: 0xffcbb5, fill: 0xc8f0ff, rim: 0xffe8c4,
      capsules: [['#ff91a8', '#ffd166'], ['#ffd8bd', '#f3b28e'], ['#ffe9b0', '#ffb85c'], ['#c8f0ff', '#7ab7ff'], ['#ffb3c8', '#ff7a9a'], ['#d9b99a', '#a06b4a'], ['#fff3e0', '#ffc7a6'], ['#ffffff', '#ffe6d2'], ['#ffc38f', '#e58c5e'], ['#ffe27a', '#ffb020']]
    },
    hk: {
      body: 0x5a4bc4, deep: 0x261b66, cream: 0xfff3e2, gold: 0xffd166, mint: 0x36d9e8, dark: 0x0e0a2a, glass: 0xd6f6ff,
      hearts: [0xff5fae, 0x3fe3f5, 0xffd166, 0xfff3e2],
      hemiSky: 0xffe3f2, hemiGround: 0x2b2a6b, fill: 0x55ddff, rim: 0xff7ad0,
      capsules: [['#ff5fae', '#ffd166'], ['#3fe3f5', '#1678ff'], ['#ffd166', '#ff8a00'], ['#b39dff', '#5b3cff'], ['#ffffff', '#ffb3e0'], ['#63ffd9', '#0eb8a6'], ['#ffe066', '#ff4f8a'], ['#9ad7ff', '#3d8bff'], ['#ff9c8a', '#ff3d6e'], ['#e0ccff', '#8f66ff']]
    },
    noodle: {
      body: 0xd98a34, deep: 0x7a3415, cream: 0xfff1d6, gold: 0xffd166, mint: 0x4fd1a0, dark: 0x24120c, glass: 0xfff0da,
      hearts: [0xffb347, 0xffe066, 0xff7a59, 0x4fd1a0],
      hemiSky: 0xffe9c8, hemiGround: 0x7a452a, fill: 0xffca8c, rim: 0xffa04d,
      capsules: [['#ffb347', '#ff7a1a'], ['#ffe066', '#ff9f1c'], ['#fff1d6', '#e9a44c'], ['#4fd1a0', '#127a5c'], ['#ff9c8a', '#e0432f'], ['#ffe9b8', '#ffb347'], ['#ffd1a8', '#ff8a5c'], ['#ffffff', '#ffe6c2'], ['#b9f6e6', '#36d9b7'], ['#ffc38f', '#e58c5e']]
    }
  };
  var currentSkin = 'sweet';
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
        if (dx * dx + ddy * ddy + dz * dz < (CAP_R * 2 + 0.012) * (CAP_R * 2 + 0.012)) { ok = false; break; }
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

  /* Heart palette shared by the floating halo, the backdrop mini hearts and
     the draw film. */
  var heartMats = [
    new THREE.MeshStandardMaterial({ color: 0xff5ea5, roughness: 0.22, metalness: 0.05, envMapIntensity: 1.0 }),
    new THREE.MeshStandardMaterial({ color: 0xffc247, roughness: 0.2, metalness: 0.55, envMapIntensity: 1.2 }),
    new THREE.MeshStandardMaterial({ color: 0x9a7bff, roughness: 0.24, metalness: 0.05, envMapIntensity: 1.0 }),
    new THREE.MeshStandardMaterial({ color: 0x46e0ba, roughness: 0.24, metalness: 0.05, envMapIntensity: 1.0 })
  ];

  /* ----------------------------------------------------- floating hearts
     A halo of 3D hearts circling the glass dome. They are parented to `root`,
     so every turntable yaw, tilt and bob of the play screen is applied to the
     cabinet and its halo together: the ring can never swing through the
     machine. Geometry budget (root-local): halo radius 1.56, largest heart
     max bounding radius ≈ 0.285 → inner reach 1.275, which clears the dome
     (radius 1.2 around y 0.62), the rim (outer radius 1.205) and sits above
     the body top (y 0), while the outer reach 1.845 stays inside the camera
     frustum (half-width ≈ 1.95 at z 0). All six share one angular speed, so
     their 60° spacing — a 1.56 chord — never closes. */
  var HEART_SPEED = 0.2;
  var hearts = [];
  var heartSpecs = [
    { angle: 0.42, radius: 1.56, y: 0.46, size: 0.135, mat: 0 },
    { angle: 1.47, radius: 1.56, y: 0.62, size: 0.115, mat: 1 },
    { angle: 2.52, radius: 1.56, y: 0.88, size: 0.12, mat: 0 },
    { angle: 3.56, radius: 1.56, y: 0.99, size: 0.105, mat: 3 },
    { angle: 4.61, radius: 1.56, y: 0.74, size: 0.13, mat: 2 },
    { angle: 5.66, radius: 1.56, y: 0.52, size: 0.11, mat: 1 }
  ];
  heartSpecs.forEach(function (s, i) {
    var mesh = new THREE.Mesh(makeHeartGeometry(s.size), heartMats[s.mat]);
    mesh.castShadow = false;
    root.add(mesh);
    hearts.push(Object.assign({ mesh: mesh, phase: i * 1.3 }, s));
  });

  /* ------------------------------------------------------ floating decor
     A slow carousel of capsules, mini hearts, gem stars and donut rings that
     floats around the lower half of the cabinet. All toys ride one ring of
     radius 1.84 with one angular speed, so neighbour spacing is frozen at a
     0.819 chord — wider than any two toys together. Geometry budget: the
     largest toy bounding radius is ≈ 0.295 → inner reach 1.545, which clears
     the body/corners (max radial 1.467) and every low kit prop (halloween
     wings 1.46, programmer tail 1.465, cat tail 1.56 but below -1.66). The
     whole carousel lives under `root`, so it turns and tilts with the
     cabinet and the clearance holds at any 360° angle. */
  var TOY_RING_RADIUS = 1.84;
  var TOY_SPEED = 0.16;
  var backdropToys = [];
  var backdropGroup = new THREE.Group();
  root.add(backdropGroup);
  (function buildBackdrop() {
    var starGeo = new THREE.OctahedronGeometry(0.13, 0);
    var ringGeo = new THREE.TorusGeometry(0.15, 0.06, 12, 24);
    var count = 14;
    for (var i = 0; i < count; i++) {
      var kind = i % 4; // 0 capsule, 1 mini heart, 2 gem star, 3 donut
      var mesh;
      if (kind === 0) {
        var mat = new THREE.MeshStandardMaterial({ map: capsuleTextures[i % capsuleTextures.length], roughness: 0.3, metalness: 0.0, envMapIntensity: 0.9 });
        mesh = new THREE.Mesh(new THREE.SphereGeometry(0.14 + (i % 3) * 0.03, 20, 14), mat);
        mesh.userData.capsule = true;
        mesh.userData.texIndex = i % capsuleTextures.length;
      } else if (kind === 1) {
        mesh = new THREE.Mesh(makeHeartGeometry(0.11 + (i % 2) * 0.03), heartMats[i % heartMats.length]);
      } else if (kind === 2) {
        mesh = new THREE.Mesh(starGeo, matGold);
        mesh.scale.set(1, 1.35, 0.8);
      } else {
        mesh = new THREE.Mesh(ringGeo, i % 8 === 3 ? matDeep : matMint);
      }
      mesh.castShadow = false;
      backdropGroup.add(mesh);
      var phase = i * 2.39996;
      backdropToys.push({
        mesh: mesh,
        kind: kind,
        angle: (i / count) * Math.PI * 2 + 0.35,
        radius: TOY_RING_RADIUS,
        y: -1.02 + ((i * 5) % count) / (count - 1) * 0.62,
        speed: TOY_SPEED,
        phase: phase,
        bob: 0.04 + (i % 3) * 0.025,
        bobSpeed: 0.75 + (i % 4) * 0.17,
        baseRotX: phase * 0.5,
        baseRotY: phase,
        spinY: 0.2 + (i % 3) * 0.12
      });
    }
  })();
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

  /* ============================================================ skin kits
     Each skin does not just repaint the cabinet: the machine itself is
     rebuilt with its own topper, knob and props. Everything is bolted to
     the machine (or its dome), so no decoration can drift across it. */

  var kitGroups = {};
  var kitKnobs = {};
  var kitTweens = [];
  var kitsReady = false;
  var kitMeshCount = 0;

  function shapeFrom(pts) {
    var s = new THREE.Shape();
    s.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
    s.closePath();
    return s;
  }
  function starShape(outer, inner, points) {
    var s = new THREE.Shape();
    for (var i = 0; i < points * 2; i++) {
      var r = i % 2 ? inner : outer;
      var a = Math.PI / 2 + (i / (points * 2)) * Math.PI * 2;
      var x = Math.cos(a) * r;
      var y = Math.sin(a) * r;
      if (i === 0) s.moveTo(x, y);
      else s.lineTo(x, y);
    }
    s.closePath();
    return s;
  }
  function extrudeFlat(shape, depth, material, bevel) {
    var b = bevel || 0;
    var geo = new THREE.ExtrudeGeometry(shape, {
      depth: depth, steps: 1, bevelEnabled: b > 0,
      bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 14
    });
    geo.translate(0, 0, -depth / 2);
    var mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = false;
    return mesh;
  }
  function ball(r, material, sx, sy, sz) {
    var m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), material);
    if (sx !== undefined) m.scale.set(sx, sy, sz);
    return m;
  }
  function stick(r, h, material, seg) {
    return new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg || 18), material);
  }
  function coneShape(r, h, seg, material) {
    var m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg || 22), material);
    m.castShadow = false;
    return m;
  }
  function ringTorus(r, tube, material, arc) {
    return new THREE.Mesh(new THREE.TorusGeometry(r, tube, 10, 30, arc || Math.PI * 2), material);
  }
  function localMat(hex, rough, metal) {
    return new THREE.MeshStandardMaterial({ color: hex, roughness: rough === undefined ? 0.45 : rough, metalness: metal || 0, envMapIntensity: 0.7 });
  }
  function placed(mesh, x, y, z) {
    mesh.position.set(x || 0, y || 0, z || 0);
    return mesh;
  }
  /* A thin rod joining two points — lanyards, chopsticks, lamp arms. */
  function betweenPoints(ax, ay, az, bx, by, bz, r, material) {
    var a = new THREE.Vector3(ax, ay, az);
    var b = new THREE.Vector3(bx, by, bz);
    var dir = b.clone().sub(a);
    var len = dir.length();
    var m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), material);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return m;
  }

  /* Relaxation: keeps every capsule at least one diameter away from every
     other capsule and inside the glass, every frame (18 tiny bodies). */
  function settleCapsules() {
    var minGap = CAP_R * 2 + 0.006;
    var n = capsules.length;
    for (var it = 0; it < 3; it++) {
      for (var i = 0; i < n; i++) {
        var a = capsules[i];
        for (var j = i + 1; j < n; j++) {
          var b = capsules[j];
          var dx = b.px - a.px;
          var dy = b.py - a.py;
          var dz = b.pz - a.pz;
          var d2 = dx * dx + dy * dy + dz * dz;
          if (d2 >= minGap * minGap) continue;
          var d = Math.sqrt(d2) || 0.0001;
          var push = (minGap - d) / 2 / d;
          var ux = dx * push;
          var uy = dy * push;
          var uz = dz * push;
          a.px -= ux; a.py -= uy; a.pz -= uz;
          b.px += ux; b.py += uy; b.pz += uz;
        }
      }
      for (var k = 0; k < n; k++) {
        var c = capsules[k];
        var ry = c.py - DOME_Y;
        if (ry > R_SAFE) { c.py = DOME_Y + R_SAFE; ry = R_SAFE; }
        if (ry < -R_SAFE) { c.py = DOME_Y - R_SAFE; ry = -R_SAFE; }
        var maxR = Math.sqrt(Math.max(0, R_SAFE * R_SAFE - ry * ry));
        var rr = Math.hypot(c.px, c.pz);
        if (rr > maxR && rr > 0.00001) {
          var s = maxR / rr;
          c.px *= s;
          c.pz *= s;
        }
      }
    }
  }

  function buildKits() {
    kitsReady = true;
    var group;
    var tk;
    var part;

    function kitFor(name) {
      var g = new THREE.Group();
      g.visible = false;
      bob.add(g);
      kitGroups[name] = g;
      return g;
    }

    /* ---------------------------------------------- sweet: candy parlour */
    group = kitFor('sweet');
    tk = new THREE.Group();
    var bowL = ball(0.2, matDeep, 1, 0.66, 0.32); bowL.position.set(-0.19, 0.04, 0); bowL.rotation.z = 0.32;
    var bowR = ball(0.2, matDeep, 1, 0.66, 0.32); bowR.position.set(0.19, 0.04, 0); bowR.rotation.z = -0.32;
    var bowKnot = ball(0.075, matGold, 1, 1, 0.8); bowKnot.position.set(0, 0, 0.06);
    var bowTl = roundedSlab(0.12, 0.28, 0.05, 0.05, 0.015, matDeep); bowTl.position.set(-0.1, -0.19, 0); bowTl.rotation.z = 0.24;
    var bowTr = roundedSlab(0.12, 0.28, 0.05, 0.05, 0.015, matDeep); bowTr.position.set(0.1, -0.19, 0); bowTr.rotation.z = -0.24;
    tk.add(bowL, bowR, bowKnot, bowTl, bowTr);
    tk.position.set(0, 0.2, 1.19);
    group.add(tk);
    group.add(placed(stick(0.03, 0.14, matGold, 12), 0, 1.86, 0));
    var heartFinial = new THREE.Mesh(makeHeartGeometry(0.115), matGold);
    heartFinial.position.set(0, 2.02, 0);
    group.add(heartFinial);
    [[-1.0, 0.12, 0.8], [1.0, 0.12, 0.8], [-0.8, 0.1, 0.96], [0.8, 0.1, 0.96]].forEach(function (p) {
      var dot = ball(0.052, matCream, 1, 1, 0.8);
      dot.position.set(p[0], p[1], p[2]);
      group.add(dot);
    });

    /* ------------------------------------------- boyfriend: star captain */
    group = kitFor('boyfriend');
    var topStar = extrudeFlat(starShape(0.235, 0.1, 5), 0.1, matGold, 0.035);
    topStar.position.set(0, 2.04, 0);
    group.add(topStar);
    group.add(placed(stick(0.035, 0.16, matGold, 12), 0, 1.88, 0));
    var padL = roundedSlab(0.46, 0.17, 0.6, 0.08, 0.02, matGold); padL.position.set(-1.0, 0.05, 0.24);
    var padR = roundedSlab(0.46, 0.17, 0.6, 0.08, 0.02, matGold); padR.position.set(1.0, 0.05, 0.24);
    group.add(padL, padR);
    group.add(placed(roundedSlab(2.28, 0.07, 0.06, 0.03, 0.012, matGold), 0, -2.02, 0.95));
    group.add(placed(roundedSlab(2.28, 0.07, 0.06, 0.03, 0.012, matCream), 0, -2.085, 0.95));
    tk = new THREE.Group();
    var starKnob = extrudeFlat(starShape(0.34, 0.15, 5), 0.09, matGold, 0.03); starKnob.position.z = 0.03;
    var starCap = stick(0.075, 0.06, matCream, 18); starCap.rotation.x = Math.PI / 2; starCap.position.z = 0.1;
    tk.add(starKnob, starCap);
    tk.position.set(0, 0, 0.1);
    kitKnobs.boyfriend = tk;
    knob.add(tk);

    /* ----------------------------------------------- christmas: santa's */
    group = kitFor('christmas');
    tk = new THREE.Group();
    var hatBrim = ringTorus(0.33, 0.085, matCream); hatBrim.rotation.x = Math.PI / 2; tk.add(hatBrim);
    var hatCone = coneShape(0.3, 0.5, 20, matDeep); hatCone.position.y = 0.25; tk.add(hatCone);
    var hatPom = ball(0.105, matCream); hatPom.position.set(0.1, 0.5, 0); tk.add(hatPom);
    tk.position.set(0, 1.735, 0.02);
    tk.rotation.z = 0.16;
    group.add(tk);
    var ribV = roundedSlab(0.24, 0.44, 0.05, 0.06, 0.015, matCream); ribV.position.set(0, -2.14, 0.945); group.add(ribV);
    var ribTop = roundedSlab(0.24, 0.05, 1.88, 0.06, 0.015, matCream); ribTop.position.set(0, -1.925, -0.02); group.add(ribTop);
    tk = new THREE.Group();
    var gbL = ball(0.16, matGold, 1, 0.62, 0.3); gbL.position.set(-0.16, 0.02, 0); gbL.rotation.z = 0.3;
    var gbR = ball(0.16, matGold, 1, 0.62, 0.3); gbR.position.set(0.16, 0.02, 0); gbR.rotation.z = -0.3;
    var gbK = ball(0.06, matCream); gbK.position.z = 0.05;
    tk.add(gbL, gbR, gbK);
    tk.position.set(0, -1.86, 0.98);
    group.add(tk);

    /* ------------------------------------------------ halloween: pumpkin */
    group = kitFor('halloween');
    var stemMat = localMat(0x2f8f3a, 0.6, 0.05);
    var stem = stick(0.075, 0.26, stemMat, 12); stem.position.set(0, 1.94, 0); stem.rotation.z = 0.18; group.add(stem);
    var leafMat = localMat(0x4fbf4a, 0.5, 0.05);
    var leaf = ball(0.14, leafMat, 1.25, 0.2, 0.7); leaf.position.set(0.2, 1.9, 0.08); leaf.rotation.z = -0.3; group.add(leaf);
    var faceMat = new THREE.MeshBasicMaterial({ color: 0x2a0d3a });
    var triShape = shapeFrom([[-0.11, 0.1], [0.11, 0.1], [0, -0.1]]);
    var eyeL = extrudeFlat(triShape, 0.05, faceMat, 0); eyeL.position.set(-0.36, 1.03, 1.085); eyeL.rotation.set(0, -0.34, 0.28); group.add(eyeL);
    var eyeR = extrudeFlat(triShape, 0.05, faceMat, 0); eyeR.position.set(0.36, 1.03, 1.085); eyeR.rotation.set(0, 0.34, -0.28); group.add(eyeR);
    var noseSh = extrudeFlat(shapeFrom([[-0.075, 0.08], [0.075, 0.08], [0, -0.06]]), 0.05, faceMat, 0); noseSh.position.set(0, 0.86, 1.2); group.add(noseSh);
    var mouthPts = [[-0.35, 0.02], [-0.26, -0.04], [-0.18, 0.02], [-0.09, -0.05], [0, 0.02], [0.09, -0.05], [0.18, 0.02], [0.26, -0.04], [0.35, 0.02], [0.28, -0.16], [0.14, -0.2], [0, -0.22], [-0.14, -0.2], [-0.28, -0.16]];
    var mouth = extrudeFlat(shapeFrom(mouthPts), 0.05, faceMat, 0); mouth.position.set(0, 0.88, 1.18); mouth.rotation.x = -0.12; group.add(mouth);
    var wingA = shapeFrom([[0, 0.3], [0.3, 0.1], [0.02, -0.1]]);
    var wingB = shapeFrom([[0, 0.12], [0.24, -0.1], [0.02, -0.28]]);
    var wAL = extrudeFlat(wingA, 0.1, matDeep, 0.02); wAL.position.set(1.16, -0.55, 0.1); group.add(wAL);
    var wBL = extrudeFlat(wingB, 0.1, matDeep, 0.02); wBL.position.set(1.16, -0.66, 0.1); group.add(wBL);
    var wAR = extrudeFlat(wingA, 0.1, matDeep, 0.02); wAR.position.set(-1.16, -0.55, 0.1); wAR.rotation.y = Math.PI; group.add(wAR);
    var wBR = extrudeFlat(wingB, 0.1, matDeep, 0.02); wBR.position.set(-1.16, -0.66, 0.1); wBR.rotation.y = Math.PI; group.add(wBR);

    /* -------------------------------------------------- bloody: gothic */
    group = kitFor('bloody');
    var bloodMat = localMat(0xc20d24, 0.18, 0.15);
    for (var s = 0; s < 8; s++) {
      var sa = (s / 8) * Math.PI * 2;
      var spikeR = 0.46;
      var spikeY = DOME_Y + Math.sqrt(DOME_R * DOME_R - spikeR * spikeR);
      var sp = coneShape(0.07, 0.34 - (s % 2) * 0.08, 10, s % 2 ? matGold : matDark);
      sp.position.set(Math.cos(sa) * spikeR, spikeY + 0.1, Math.sin(sa) * spikeR);
      group.add(sp);
    }
    var dropTip = coneShape(0.1, 0.24, 16, bloodMat); dropTip.rotation.z = Math.PI; dropTip.position.set(0, 2.02, 0); group.add(dropTip);
    group.add(placed(ball(0.1, bloodMat), 0, 1.92, 0));
    function bloodDrip(x, len) {
      var d = new THREE.Group();
      var dStem = stick(0.036, len, bloodMat, 10); dStem.position.y = -len / 2;
      var dBead = ball(0.052, bloodMat); dBead.position.y = -len;
      d.add(dStem, dBead);
      d.position.set(x, 0.09, Math.sqrt(Math.max(0.02, 1.16 * 1.16 - x * x)));
      return d;
    }
    group.add(bloodDrip(-0.62, 0.3), bloodDrip(0.42, 0.22), bloodDrip(0.82, 0.35));
    var fangL = coneShape(0.065, 0.16, 8, matCream); fangL.rotation.z = Math.PI; fangL.position.set(-0.24, -1.57, 0.94); group.add(fangL);
    var fangR = coneShape(0.065, 0.16, 8, matCream); fangR.rotation.z = Math.PI; fangR.position.set(0.24, -1.57, 0.94); group.add(fangR);

    /* -------------------------------------- programmer: the office dog */
    group = kitFor('programmer');
    var tongueMat = localMat(0xff7d9a, 0.35, 0);
    tk = new THREE.Group();
    part = ball(0.25, matCream, 1.15, 0.95, 0.95); tk.add(part);
    part = ball(0.13, matCream, 1.25, 0.85, 1.05); part.position.set(0, -0.07, 0.2); tk.add(part);
    part = ball(0.06, matDark, 1.15, 0.85, 0.9); part.position.set(0, -0.03, 0.325); tk.add(part);
    part = ball(0.038, matDark); part.position.set(-0.095, 0.06, 0.205); tk.add(part);
    part = ball(0.038, matDark); part.position.set(0.095, 0.06, 0.205); tk.add(part);
    part = ball(0.05, tongueMat, 0.9, 0.75, 1.3); part.position.set(0, -0.14, 0.26); part.rotation.x = 0.5; tk.add(part);
    part = ball(0.1, matDeep, 0.55, 1.55, 0.7); part.position.set(-0.24, 0.02, -0.02); part.rotation.z = 0.45; tk.add(part);
    part = ball(0.1, matDeep, 0.55, 1.55, 0.7); part.position.set(0.24, 0.02, -0.02); part.rotation.z = -0.45; tk.add(part);
    tk.position.set(0, 2.1, 0.05);
    group.add(tk);

    /* HK IT 狗: round black glasses, a mop of hair that has seen deadlines,
       a checked shirt collar, and the staff pass round its neck. */
    var frameMat = localMat(0x1c1622, 0.28, 0.25);
    var lensMat = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.22, depthWrite: false });
    tk.add(placed(ringTorus(0.105, 0.022, frameMat), -0.105, 0.06, 0.235));
    tk.add(placed(ringTorus(0.105, 0.022, frameMat), 0.105, 0.06, 0.235));
    tk.add(placed(circularDisc(0.098, 0.008, lensMat, 20), -0.105, 0.06, 0.23));
    tk.add(placed(circularDisc(0.098, 0.008, lensMat, 20), 0.105, 0.06, 0.23));
    tk.add(placed(new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.024, 0.026), frameMat), 0, 0.072, 0.243));
    tk.add(placed(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.024, 0.24), frameMat), -0.235, 0.07, 0.125));
    tk.add(placed(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.024, 0.24), frameMat), 0.235, 0.07, 0.125));
    [[-0.09, 0.2, 0, 0.5], [0, 0.238, 0, 0.06], [0.09, 0.2, 0, -0.5]].forEach(function (h) {
      var tuft = coneShape(0.058, 0.18, 10, matDark);
      tuft.position.set(h[0], h[1], h[2]);
      tuft.rotation.z = h[3];
      tk.add(tuft);
    });
    var plaidMat = new THREE.MeshStandardMaterial({ map: plaidTexture(), roughness: 0.62, side: THREE.DoubleSide });
    var dogCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.335, 0.2, 24, 1, true), plaidMat);
    dogCollar.position.set(0, 1.9, 0.03);
    group.add(dogCollar);
    var badgeMat = new THREE.MeshBasicMaterial({ map: badgeTexture(), transparent: true, toneMapped: false });
    group.add(placed(roundedSlab(0.27, 0.335, 0.035, 0.05, 0.012, matCream), 0, 1.4, 0.94));
    group.add(placed(new THREE.Mesh(new THREE.PlaneGeometry(0.235, 0.295), badgeMat), 0, 1.4, 0.96));
    group.add(betweenPoints(-0.1, 1.84, 0.36, -0.05, 1.46, 0.935, 0.018, matCream));
    group.add(betweenPoints(0.1, 1.84, 0.36, 0.05, 1.46, 0.935, 0.018, matCream));
    /* The obligatory shirt pocket with two pens. */
    group.add(placed(roundedSlab(0.3, 0.2, 0.02, 0.035, 0.008, localMat(0x4a86c8, 0.55, 0.02)), 0.62, -1.34, 0.858));
    group.add(placed(stick(0.016, 0.15, matGold, 8), 0.55, -1.23, 0.866));
    group.add(placed(stick(0.016, 0.13, matDark, 8), 0.69, -1.24, 0.866));
    /* A mug of coffee that has long gone cold. */
    group.add(placed(stick(0.085, 0.16, matCream, 18), -0.84, -1.85, 0.9));
    var mugHandle = ringTorus(0.055, 0.02, matCream);
    mugHandle.position.set(-0.735, -1.85, 0.9);
    group.add(mugHandle);
    group.add(placed(stick(0.07, 0.012, localMat(0x5a2d18, 0.4, 0), 18), -0.84, -1.769, 0.9));
    var dogTail = ringTorus(0.2, 0.065, matDeep, Math.PI * 1.25);
    dogTail.position.set(1.2, -1.35, 0.1);
    dogTail.rotation.set(0.3, 0.4, -0.5);
    group.add(dogTail);
    group.add(placed(ball(0.07, matDeep), 1.36, -1.17, 0.15));
    kitTweens.push({ obj: dogTail, fn: function (t) { dogTail.rotation.z = -0.5 + Math.sin(t * 5) * 0.15; } });
    var cols = [-0.78, -0.52, -0.26, 0, 0.26, 0.52, 0.78];
    for (var kk = 0; kk < cols.length; kk++) {
      var keyM = roundedSlab(0.2, 0.11, 0.05, 0.035, 0.012, kk % 2 ? matCream : matDeep);
      keyM.position.set(cols[kk], -2.12, 0.94);
      group.add(keyM);
    }
    tk = new THREE.Group();
    var padDog = ball(0.17, matCream, 1.02, 0.9, 0.42); tk.add(padDog);
    [[-0.16, 0.15], [-0.055, 0.21], [0.055, 0.21], [0.16, 0.15]].forEach(function (p) {
      var toe = ball(0.06, matCream, 0.95, 1.05, 0.5); toe.position.set(p[0], p[1], 0); tk.add(toe);
    });
    tk.position.set(0, -0.02, 0.19);
    kitKnobs.programmer = tk;
    knob.add(tk);

    /* ----------------------------------------------------- cat: the purr */
    group = kitFor('cat');
    function catEar(x) {
      var outer = coneShape(0.2, 0.42, 4, matBody);
      outer.scale.set(1, 1, 0.55);
      var inner = coneShape(0.11, 0.26, 4, matMint);
      inner.scale.set(1, 1, 0.3);
      inner.position.set(0, 0, 0.075);
      outer.add(inner);
      outer.position.set(x, 1.84, 0);
      outer.rotation.z = x < 0 ? 0.16 : -0.16;
      return outer;
    }
    group.add(catEar(-0.56), catEar(0.56));
    var whiskMat = matCream;
    function whisker(x, y, rz) {
      var w = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.026, 0.026), whiskMat);
      w.position.set(x, y, 0.87);
      w.rotation.z = rz;
      return w;
    }
    group.add(whisker(-0.95, 0.1, 0.14), whisker(-0.98, 0.02, -0.02), whisker(-0.95, -0.06, -0.18));
    group.add(whisker(0.95, 0.1, -0.14), whisker(0.98, 0.02, 0.02), whisker(0.95, -0.06, 0.18));
    var catTail = ringTorus(0.22, 0.07, matBody, Math.PI * 1.35);
    catTail.position.set(1.27, -2.03, 0.28);
    catTail.rotation.set(0.2, 0.5, 0.9);
    group.add(catTail);
    group.add(placed(ball(0.08, matCream), 1.36, -1.87, 0.4));
    kitTweens.push({ obj: catTail, fn: function (t) { catTail.rotation.z = 0.9 + Math.sin(t * 2.4) * 0.12; } });
    tk = new THREE.Group();
    var padCat = ball(0.17, matCream, 1.02, 0.9, 0.42); tk.add(padCat);
    [[-0.16, 0.15], [-0.055, 0.21], [0.055, 0.21], [0.16, 0.15]].forEach(function (p) {
      var toeC = ball(0.06, matMint, 0.95, 1.05, 0.5); toeC.position.set(p[0], p[1], 0); tk.add(toeC);
    });
    tk.position.set(0, -0.02, 0.19);
    kitKnobs.cat = tk;
    knob.add(tk);

    /* ------------------------------------ pass two: signature hardware
       Each skin gets props that change its silhouette, not just its paint:
       toppers, base trim, collar jewellery, shop signs and counter clutter. */

    /* sweet: piped frosting along the base, a lollipop garden either side. */
    group = kitGroups.sweet;
    for (var sw = -3; sw <= 3; sw++) {
      var dollop = ball(0.085, matCream, 1, 0.8, 0.62);
      dollop.position.set(sw * 0.31, -1.928, 0.945);
      group.add(dollop);
    }
    function lollipop(x) {
      var lg = new THREE.Group();
      lg.add(placed(stick(0.03, 0.8, matCream, 10), 0, -0.4, 0));
      lg.add(placed(ball(0.19, matDeep, 1, 1, 0.44), 0, 0.04, 0));
      lg.add(placed(ringTorus(0.11, 0.032, matCream), 0, 0.04, 0.09));
      lg.add(placed(ringTorus(0.045, 0.02, matGold), 0, 0.04, 0.1));
      lg.position.set(x, -1.5, 0.16);
      lg.rotation.z = x < 0 ? 0.2 : -0.2;
      return lg;
    }
    group.add(lollipop(-1.22), lollipop(1.22));

    /* boyfriend: a tilted halo round the collar, rocket fins, porthole lights. */
    group = kitGroups.boyfriend;
    var haloRing = ringTorus(1.29, 0.042, matGold);
    haloRing.rotation.x = Math.PI / 2;
    haloRing.position.y = 0.36;
    group.add(haloRing);
    var finShape = shapeFrom([[0, 0.3], [0.26, 0.12], [0.2, -0.3], [0, -0.22]]);
    var finR = extrudeFlat(finShape, 0.09, matDeep, 0.02);
    finR.position.set(1.15, -1.58, 0.06);
    group.add(finR);
    var finL = extrudeFlat(finShape, 0.09, matDeep, 0.02);
    finL.position.set(-1.15, -1.58, 0.06);
    finL.scale.x = -1;
    group.add(finL);
    [-0.46, 0, 0.46].forEach(function (px, pi) {
      group.add(placed(circularDisc(0.06, 0.03, pi === 1 ? matDeep : matGold, 16), px, -2.14, 0.966));
    });

    /* christmas: a fur collar, wrapped presents under the dome, holly on the plaque. */
    group = kitGroups.christmas;
    var furRing = ringTorus(1.13, 0.06, matCream);
    furRing.rotation.x = Math.PI / 2;
    furRing.position.y = 0.24;
    group.add(furRing);
    function gift(x, y, w, h, d, bodyM, ribbonM) {
      var gg = new THREE.Group();
      var box = roundedSlab(w, h, d, 0.04, 0.015, bodyM);
      gg.add(box);
      var lid = roundedSlab(w + 0.05, 0.06, d + 0.05, 0.04, 0.012, ribbonM);
      lid.position.y = h / 2 - 0.005;
      gg.add(lid);
      var r1 = roundedSlab(0.07, h + 0.06, d + 0.065, 0.02, 0.006, ribbonM);
      gg.add(r1);
      var r2 = roundedSlab(w + 0.055, h + 0.06, 0.07, 0.02, 0.006, ribbonM);
      gg.add(r2);
      gg.position.set(x, y, 0.9);
      return gg;
    }
    group.add(gift(-0.86, -1.8, 0.34, 0.26, 0.3, matDeep, matCream));
    group.add(gift(0.84, -1.82, 0.28, 0.22, 0.26, matGold, matDeep));
    [[-0.6, -0.29], [0.6, -0.29]].forEach(function (hp) {
      var holly = new THREE.Group();
      [[0, 0, 0.5], [-0.09, 0.02, 0.05], [0.09, 0.02, -0.05]].forEach(function (lf) {
        var leaf = ball(0.055, matMint, 1.5, 0.75, 0.35);
        leaf.position.set(lf[0], lf[1], 0);
        leaf.rotation.z = lf[2];
        holly.add(leaf);
      });
      holly.add(placed(ball(0.03, localMat(0xd9384a, 0.3, 0.05)), -0.02, 0.02, 0.03));
      holly.add(placed(ball(0.03, localMat(0xd9384a, 0.3, 0.05)), 0.04, -0.01, 0.03));
      holly.position.set(hp[0], hp[1], 0.862);
      group.add(holly);
    });

    /* halloween: a witch hat on the stem, a ghost and a tiny pumpkin on the base. */
    group = kitGroups.halloween;
    var hatGroup = new THREE.Group();
    var hatBrimH = ringTorus(0.26, 0.045, matDeep);
    hatBrimH.rotation.x = Math.PI / 2;
    hatGroup.add(hatBrimH);
    var hatConeH = coneShape(0.19, 0.28, 16, matDark);
    hatConeH.position.y = 0.16;
    hatGroup.add(hatConeH);
    var hatBand = ringTorus(0.155, 0.036, matGold);
    hatBand.rotation.x = Math.PI / 2;
    hatBand.position.y = 0.07;
    hatGroup.add(hatBand);
    hatGroup.position.set(0.03, 2.04, 0.0);
    hatGroup.rotation.z = 0.2;
    group.add(hatGroup);
    var ghostG = new THREE.Group();
    ghostG.add(ball(0.12, matCream, 1, 1.05, 0.9));
    ghostG.add(placed(ball(0.022, matDark), -0.045, 0.03, 0.105));
    ghostG.add(placed(ball(0.022, matDark), 0.045, 0.03, 0.105));
    ghostG.position.set(-0.86, -1.8, 0.9);
    group.add(ghostG);
    var miniPumpkin = ball(0.12, localMat(0xff8a2b, 0.45, 0.02), 1.15, 0.85, 0.95);
    miniPumpkin.position.set(0.86, -1.81, 0.9);
    group.add(miniPumpkin);
    group.add(placed(stick(0.028, 0.07, stemMat, 8), 0.86, -1.7, 0.9));

    /* bloody: folded black wings, a candelabra pair and velvet swags on the collar. */
    group = kitGroups.bloody;
    var bWingA = extrudeFlat(shapeFrom([[-0.08, 0.32], [0.22, 0.0], [0.04, -0.3], [-0.08, -0.08]]), 0.08, matDark, 0.02);
    var bWingB = extrudeFlat(shapeFrom([[-0.06, 0.16], [0.18, -0.02], [0.02, -0.26], [-0.06, -0.1]]), 0.08, matDark, 0.02);
    var bwr1 = bWingA.clone(); bwr1.position.set(1.16, -0.43, 0.08); group.add(bwr1);
    var bwr2 = bWingB.clone(); bwr2.position.set(1.16, -0.56, 0.09); group.add(bwr2);
    var bwl1 = bWingA.clone(); bwl1.position.set(-1.16, -0.43, 0.08); bwl1.scale.x = -1; group.add(bwl1);
    var bwl2 = bWingB.clone(); bwl2.position.set(-1.16, -0.56, 0.09); bwl2.scale.x = -1; group.add(bwl2);
    function candelabra(x) {
      var cg = new THREE.Group();
      cg.add(placed(stick(0.1, 0.05, matGold, 14), 0, 0, 0));
      cg.add(placed(stick(0.032, 0.34, matCream, 10), 0, 0.19, 0));
      cg.add(placed(coneShape(0.09, 0.08, 12, matGold), 0, 0.37, 0));
      cg.add(placed(coneShape(0.05, 0.14, 10, localMat(0xffb347, 0.25, 0)), 0, 0.48, 0));
      cg.position.set(x, -1.9, 0.9);
      return cg;
    }
    group.add(candelabra(-0.86), candelabra(0.86));
    [-0.9, -0.45, 0, 0.45, 0.9].forEach(function (sx) {
      var sz = Math.sqrt(Math.max(0.02, 1.34 * 1.34 - sx * sx)) + 0.02;
      var swag = coneShape(0.1, 0.3, 10, matDeep);
      swag.rotation.z = Math.PI;
      swag.position.set(sx, 0.02, sz);
      group.add(swag);
    });

    /* cat: a yarn ball, toe beans on the base, a pink heart nose on the collar. */
    group = kitGroups.cat;
    var yarnPos = [-0.78, -1.78, 0.86];
    group.add(placed(ball(0.16, matMint), yarnPos[0], yarnPos[1], yarnPos[2]));
    var wrapA = ringTorus(0.16, 0.02, matDeep);
    wrapA.position.set(yarnPos[0], yarnPos[1], yarnPos[2]);
    wrapA.rotation.x = 1.15;
    group.add(wrapA);
    var wrapB = ringTorus(0.16, 0.018, matGold);
    wrapB.position.set(yarnPos[0], yarnPos[1], yarnPos[2]);
    wrapB.rotation.set(0.35, 0.9, 0.5);
    group.add(wrapB);
    group.add(betweenPoints(-0.66, -1.76, 0.94, -0.42, -1.9, 0.95, 0.014, matGold));
    var catNose = extrudeFlat(shapeFrom([[-0.085, 0.055], [0.085, 0.055], [0, -0.075]]), 0.05, localMat(0xff7d9a, 0.35, 0), 0.012);
    catNose.position.set(0, 0.1, 1.31);
    group.add(catNose);
    [[-0.62, -1.904], [-0.42, -1.896], [0.42, -1.896], [0.62, -1.904]].forEach(function (pb) {
      group.add(placed(ball(0.062, matCream, 1, 0.7, 0.8), pb[0], pb[1], 0.94));
    });

    /* hong kong: a neon signboard, red-white-blue base stripes, a Gwun Tong
       tram on the counter and a glowing ring round the collar. */
    group = kitFor('hk');
    group.add(placed(roundedSlab(2.1, 0.105, 0.05, 0.045, 0.02, localMat(0xff3b4a, 0.5, 0.05)), 0, -2.02, 0.945));
    group.add(placed(roundedSlab(2.1, 0.105, 0.05, 0.045, 0.02, matCream), 0, -2.13, 0.945));
    group.add(placed(roundedSlab(2.1, 0.105, 0.05, 0.045, 0.02, localMat(0x2f6bff, 0.5, 0.05)), 0, -2.24, 0.945));
    var signGroup = new THREE.Group();
    signGroup.add(roundedSlab(1.28, 0.42, 0.08, 0.14, 0.03, matDark));
    var neonFace = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 0.356), new THREE.MeshBasicMaterial({ map: neonTexture(), transparent: true, toneMapped: false }));
    neonFace.position.z = 0.056;
    signGroup.add(neonFace);
    signGroup.add(placed(stick(0.024, 0.18, matDark, 8), -0.38, -0.26, -0.01));
    signGroup.add(placed(stick(0.024, 0.18, matDark, 8), 0.38, -0.26, -0.01));
    signGroup.position.set(0, 2.06, 0.02);
    group.add(signGroup);
    var neonRing = new THREE.Mesh(new THREE.TorusGeometry(1.29, 0.028, 10, 80), new THREE.MeshBasicMaterial({ color: 0x33e6ff, toneMapped: false, transparent: true, opacity: 0.86 }));
    neonRing.rotation.x = Math.PI / 2;
    neonRing.position.y = 0.3;
    group.add(neonRing);
    var tramMat = localMat(0x2fa36b, 0.45, 0.05);
    var tram = new THREE.Group();
    tram.add(placed(roundedSlab(0.58, 0.2, 0.2, 0.06, 0.02, tramMat), 0, 0.02, 0));
    tram.add(placed(roundedSlab(0.54, 0.05, 0.22, 0.04, 0.015, matCream), 0, 0.14, 0));
    for (var twi = -1; twi <= 1; twi++) {
      tram.add(placed(roundedSlab(0.1, 0.085, 0.02, 0.02, 0.005, matDark), twi * 0.16, 0.04, 0.103));
    }
    tram.add(placed(stick(0.014, 0.16, matDark, 6), 0.05, 0.245, -0.02));
    tram.add(placed(roundedSlab(0.09, 0.085, 0.04, 0.03, 0.012, matDark), -0.17, -0.105, 0.05));
    tram.add(placed(roundedSlab(0.09, 0.085, 0.04, 0.03, 0.012, matDark), 0.17, -0.105, 0.05));
    tram.position.set(0.7, -1.82, 0.86);
    group.add(tram);
    group.add(placed(stick(0.04, 0.07, matGold, 10), -0.86, -1.86, 0.9));

    /* noodle: a steaming bowl of wonton noodles on the dome, lanterns, bamboo slats. */
    group = kitFor('noodle');
    var bowlMat = new THREE.MeshStandardMaterial({ color: 0xfff1d6, roughness: 0.34, metalness: 0.02, side: THREE.DoubleSide });
    var bowlPts = [new THREE.Vector2(0.02, 0), new THREE.Vector2(0.2, 0.01), new THREE.Vector2(0.3, 0.06), new THREE.Vector2(0.37, 0.18), new THREE.Vector2(0.4, 0.3), new THREE.Vector2(0.42, 0.32)];
    var bowlMesh = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 32), bowlMat);
    /* Tilted toward the viewer so the toppings actually read from the front. */
    var bowlGroup = new THREE.Group();
    bowlGroup.position.set(0, 1.87, 0.0);
    bowlGroup.rotation.x = 0.52;
    group.add(bowlGroup);
    bowlGroup.add(bowlMesh);
    var noodleMat = localMat(0xffd166, 0.45, 0.04);
    var noodleTop = ringTorus(0.29, 0.045, noodleMat);
    noodleTop.rotation.x = Math.PI / 2;
    noodleTop.position.set(0, 0.255, 0.0);
    bowlGroup.add(noodleTop);
    var swirlA = ringTorus(0.2, 0.035, noodleMat, Math.PI * 1.25);
    swirlA.rotation.set(Math.PI / 2, 0, 0.6);
    swirlA.position.set(0.03, 0.28, 0.02);
    bowlGroup.add(swirlA);
    var swirlB = ringTorus(0.16, 0.032, noodleMat, Math.PI * 1.1);
    swirlB.rotation.set(Math.PI / 2, 0, 3.4);
    swirlB.position.set(0.02, 0.285, 0.03);
    bowlGroup.add(swirlB);
    var eggWhite = ball(0.105, matCream, 1, 0.55, 1.05);
    eggWhite.position.set(0.16, 0.31, 0.05);
    bowlGroup.add(eggWhite);
    var eggYolk = ball(0.055, matGold, 1, 0.72, 1);
    eggYolk.position.set(0.16, 0.34, 0.055);
    bowlGroup.add(eggYolk);
    var fishCake = stick(0.075, 0.03, matCream, 18);
    fishCake.position.set(-0.16, 0.305, 0.04);
    bowlGroup.add(fishCake);
    var fishSwirl = ringTorus(0.038, 0.014, localMat(0xff7d9a, 0.35, 0));
    fishSwirl.rotation.x = Math.PI / 2;
    fishSwirl.position.set(-0.16, 0.325, 0.04);
    bowlGroup.add(fishSwirl);
    var stickMat = localMat(0x9a3418, 0.4, 0.1);
    bowlGroup.add(betweenPoints(0.24, 0.25, -0.06, 0.62, 0.45, 0.16, 0.021, stickMat));
    bowlGroup.add(betweenPoints(0.28, 0.25, 0.01, 0.66, 0.44, 0.2, 0.021, stickMat));
    var puffs = [];
    for (var sp = 0; sp < 3; sp++) {
      var puffMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, depthWrite: false });
      var puff = new THREE.Mesh(new THREE.SphereGeometry(0.06 + sp * 0.012, 12, 8), puffMat);
      puff.position.set(-0.18 + sp * 0.18, 2.21, 0.1 - sp * 0.03);
      group.add(puff);
      puffs.push(puff);
    }
    kitTweens.push({ obj: puffs[0], fn: function (t) {
      for (var q = 0; q < puffs.length; q++) {
        puffs[q].position.y = 2.21 + Math.sin(t * 1.8 + q * 1.3) * 0.035;
        puffs[q].material.opacity = 0.12 + 0.12 * (0.5 + 0.5 * Math.sin(t * 1.5 + q * 2));
      }
    } });
    [-1, 1].forEach(function (side) {
      group.add(betweenPoints(side * 0.46, 1.72, 0.12, side * 0.66, 1.94, 0.1, 0.018, matDark));
      var lantern = ball(0.115, localMat(0xff5a36, 0.5, 0.02), 1, 1.15, 1);
      lantern.position.set(side * 0.66, 1.82, 0.1);
      group.add(lantern);
      group.add(placed(stick(0.04, 0.04, matGold, 10), side * 0.66, 1.955, 0.1));
      group.add(placed(coneShape(0.035, 0.11, 8, matGold), side * 0.66, 1.68, 0.1));
    });
    for (var sl = -3; sl <= 3; sl++) {
      var slat = roundedSlab(0.15, 0.28, 0.05, 0.035, 0.012, sl % 2 ? matCream : matDeep);
      slat.position.set(sl * 0.3, -2.1, 0.945);
      group.add(slat);
    }

    kitMeshCount = 0;
    Object.keys(kitGroups).forEach(function (k) {
      kitGroups[k].traverse(function (o) { if (o.isMesh) kitMeshCount++; });
    });
    Object.keys(kitKnobs).forEach(function (k) {
      kitKnobs[k].traverse(function (o) { if (o.isMesh) kitMeshCount++; });
    });
  }

  /* Re-skin the whole scene: materials, lights, capsule wrappers and the
     matching machine kit (topper, knob, props) for each skin. */
  function applyTheme(name) {
    var t = THEMES[name] || THEMES.sweet;
    currentSkin = THEMES[name] ? name : 'sweet';
    if (!kitsReady) buildKits();
    matBody.color.setHex(t.body);
    matDeep.color.setHex(t.deep);
    matCream.color.setHex(t.cream);
    matGold.color.setHex(t.gold);
    matMint.color.setHex(t.mint);
    matDark.color.setHex(t.dark);
    matGlass.color.setHex(t.glass);
    hemi.color.setHex(t.hemiSky);
    hemi.groundColor.setHex(t.hemiGround);
    fill.color.setHex(t.fill);
    rimLight.color.setHex(t.rim);
    heartMats.forEach(function (m, i) { m.color.setHex(t.hearts[i % t.hearts.length]); });
    capsuleTextures = t.capsules.map(function (p) { return capsuleTexture(p[0], p[1]); });
    for (var i = 0; i < capsules.length; i++) {
      capsules[i].mesh.material.map = capsuleTextures[i % capsuleTextures.length];
      capsules[i].mesh.material.needsUpdate = true;
    }
    for (var b = 0; b < backdropToys.length; b++) {
      var toy = backdropToys[b];
      if (toy.mesh.userData && toy.mesh.userData.capsule) {
        toy.mesh.material.map = capsuleTextures[(b + 3) % capsuleTextures.length];
        toy.mesh.material.needsUpdate = true;
      }
    }
    for (var k in kitGroups) kitGroups[k].visible = (k === currentSkin);
    for (var kk in kitKnobs) kitKnobs[kk].visible = (kk === currentSkin);
    var roundKnob = currentSkin === 'sweet' || currentSkin === 'christmas' || currentSkin === 'halloween' || currentSkin === 'bloody' || currentSkin === 'hk' || currentSkin === 'noodle';
    handleA.visible = roundKnob;
    handleB.visible = roundKnob;
    knobCap.visible = roundKnob;
    knobDisc.visible = currentSkin !== 'boyfriend';
    if (!running) renderOnce(performance.now());
  }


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
    var halfH = 2.36;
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

  /* ---------------------------------------------------------- 360° orbit
     In focus mode the cabinet is a turntable: drag anywhere on the canvas
     to turn it around (yaw is unbounded), or tilt it up / down a little.
     When the player lets go it keeps drifting slowly until they drag again. */
  var orbit = { yaw: 0, pitch: 0, targetYaw: 0, targetPitch: 0, dragging: false, lastX: 0, lastY: 0 };
  function wrapAngle(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
  canvas.addEventListener('pointerdown', function (ev) {
    if (!viewing) return;
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    orbit.dragging = true;
    orbit.lastX = ev.clientX;
    orbit.lastY = ev.clientY;
    try { canvas.setPointerCapture(ev.pointerId); } catch (err) { /* noop */ }
    if (ev.cancelable) ev.preventDefault();
  });
  canvas.addEventListener('pointermove', function (ev) {
    if (!orbit.dragging) return;
    var dx = ev.clientX - orbit.lastX;
    var dy = ev.clientY - orbit.lastY;
    orbit.lastX = ev.clientX;
    orbit.lastY = ev.clientY;
    orbit.targetYaw += dx * 0.0125;
    orbit.targetPitch = Math.max(-0.5, Math.min(0.72, orbit.targetPitch + dy * 0.006));
    if (isReduced()) {
      orbit.yaw = orbit.targetYaw;
      orbit.pitch = orbit.targetPitch;
      renderOnce(performance.now());
    }
    if (ev.cancelable) ev.preventDefault();
  });
  function endOrbit(ev) {
    if (!orbit.dragging) return;
    orbit.dragging = false;
    try { canvas.releasePointerCapture(ev.pointerId); } catch (err) { /* noop */ }
  }
  canvas.addEventListener('pointerup', endOrbit);
  canvas.addEventListener('pointercancel', endOrbit);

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

  /* Floating hearts: a rigid halo around the dome. One shared angular speed
     (plus shared spin/charge surges) keeps the spacing; the radius never
     changes, so the inner reach stays clear of the glass. The backdrop toys
     are a rigid carousel on a lower, wider ring. Both rings live under
     `root`, the cabinet group, so yaw, tilt, bob and the play-screen spin
     move the whole scene as one piece. */
  function placeDecor(t, spinV, chargeV) {
    var haloAngle = t * HEART_SPEED + spinV * Math.sin(t * 3) * 0.14 + chargeV * Math.sin(t * 24) * 0.03;
    for (var hi = 0; hi < hearts.length; hi++) {
      var hh = hearts[hi];
      var ha = hh.angle + haloAngle;
      hh.mesh.position.set(
        Math.cos(ha) * hh.radius,
        hh.y + Math.sin(t * 1.3 + hh.phase) * 0.05 + spinV * Math.sin(t * 9 + hh.phase) * 0.03 + chargeV * Math.sin(t * 22 + hh.phase) * 0.012,
        Math.sin(ha) * hh.radius
      );
      hh.mesh.rotation.y = t * 0.7 + hh.phase;
      hh.mesh.rotation.z = Math.sin(t * 1.1 + hh.phase) * 0.35;
    }
    var ringAngle = t * TOY_SPEED + spinV * Math.sin(t * 2) * 0.07;
    for (var bi = 0; bi < backdropToys.length; bi++) {
      var bt = backdropToys[bi];
      var ba = bt.angle + ringAngle;
      bt.mesh.position.set(
        Math.cos(ba) * bt.radius,
        bt.y + Math.sin(t * bt.bobSpeed + bt.phase) * bt.bob,
        Math.sin(ba) * bt.radius
      );
      bt.mesh.rotation.y = bt.baseRotY + t * bt.spinY;
      bt.mesh.rotation.x = bt.baseRotX + Math.sin(t * 0.6 + bt.phase) * 0.25;
    }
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

    /* Turntable while viewing; eases back to centre when leaving focus. */
    if (viewing) {
      if (!orbit.dragging && !isReduced()) orbit.targetYaw += dt * 0.16;
      var kOrbit = Math.min(1, dt * 9);
      orbit.yaw += (orbit.targetYaw - orbit.yaw) * kOrbit;
      orbit.pitch += (orbit.targetPitch - orbit.pitch) * kOrbit;
    } else {
      var kBack = Math.min(1, dt * 5);
      orbit.yaw += (0 - orbit.yaw) * kBack;
      orbit.pitch += (0 - orbit.pitch) * kBack;
    }

    /* Idle life + charge tremble + spin rock */
    var baseBobY = 0.265;
    root.position.y = baseBobY + Math.sin(t * 1.15) * 0.035 + Math.sin(t * 27) * 0.014 * charge + Math.sin(t * 19) * 0.022 * spin;
    root.rotation.y = (smooth.x * 0.24 + Math.sin(t * 0.55) * 0.025) * (1 - viewBlend) + (orbit.yaw + Math.sin(t * 0.35) * 0.12 + Math.sin(t * 0.6) * 0.03) * viewBlend + Math.sin(t * 11) * 0.045 * spin;
    root.rotation.x = (smooth.y * 0.07 + Math.sin(t * 0.9) * 0.012 - 0.04 * charge) * (1 - viewBlend) + (orbit.pitch + Math.sin(t * 0.5) * 0.02) * viewBlend;
    root.rotation.z = Math.sin(t * 0.8) * 0.012 + Math.sin(t * 15) * 0.03 * spin + Math.sin(t * 30) * 0.012 * charge;
    bob.position.y = spin * Math.sin(t * 22) * 0.012;

    /* Dome breathes a little when charged */
    var squash = 1 + 0.012 * Math.sin(t * 2.1) + 0.014 * charge * Math.sin(t * 25) + 0.01 * spin * Math.sin(t * 17);
    domeGroup.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));

    /* Knob turning */
    knob.rotation.z += dt * (0.25 + spin * 16 + charge * 4.5);

    /* Capsules: home pile + churn when charged or spinning. Each frame the
       pile is proposed, then relaxed by settleCapsules so no two capsules
       share space and none can pierce the dome. */
    for (var i = 0; i < capsules.length; i++) {
      var c = capsules[i];
      var ang = c.angle + t * (0.05 * c.speed + spin * (2.6 * c.speed + 1.4));
      var lift = spin * (0.16 + 0.16 * Math.abs(Math.sin(t * (4.2 + c.speed * 2.4) + c.phase)));
      var y = c.home.y + lift + Math.sin(t * (1.2 + c.speed) + c.phase) * (0.006 + 0.02 * spin) + Math.sin(t * 30 + c.phase) * 0.006 * charge;
      var dy = y - DOME_Y;
      var maxR = Math.sqrt(Math.max(0, R_SAFE * R_SAFE - dy * dy));
      var rad = Math.min(maxR, Math.max(0, c.radius + spin * Math.sin(t * 5.5 + c.phase) * 0.1 + charge * Math.sin(t * 26 + c.phase) * 0.012));
      c.px = Math.cos(ang) * rad;
      c.py = y;
      c.pz = Math.sin(ang) * rad;
      c.mesh.rotation.x += dt * (c.spin * 0.35 + spin * c.spin * 5.5);
      c.mesh.rotation.y += dt * (c.spin * 0.25 + spin * c.spin * 4.2 + charge * 0.4);
    }
    settleCapsules();
    for (var wi = 0; wi < capsules.length; wi++) {
      capsules[wi].mesh.position.set(capsules[wi].px, capsules[wi].py, capsules[wi].pz);
    }
    for (var ti = 0; ti < kitTweens.length; ti++) kitTweens[ti].fn(t);

    placeDecor(t, spin, charge);

    /* Draw film: coin to capsule to cracking open, plus drifting particles */
    drawUpdate(dt, t);
    drawParticles(dt, t);


    /* Camera: gentle 3D-view blend plus a tiny kick on big moments */
    viewBlend += ((viewing ? 1 : 0) - viewBlend) * Math.min(1, dt * 4.5);
    camKick *= Math.exp(-dt * 4.2);
    if (camKick < 0.0004) camKick = 0;
    var shakeX = Math.sin(t * 61) * camKick * 0.06 + Math.sin(t * 43) * camKick * 0.03;
    var shakeY = Math.cos(t * 53) * camKick * 0.045;
    camera.position.set(shakeX, 0.95 + shakeY - viewBlend * 0.05, cameraDistance * (1 + viewBlend * 0.14) - camKick * 0.25);
    camera.lookAt(0, camTargetY - viewBlend * 0.07, 0);

    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(animate);
  }

  function renderOnce(now) {
    clock = clock || 1.0;
    // Evaluate the animation math for a single calm frame without scheduling.
    root.position.y = 0.265 + Math.sin(clock * 1.15) * 0.035;
    root.rotation.set(viewing ? orbit.pitch : 0, viewing ? orbit.yaw : 0, 0);
    domeGroup.scale.set(1, 1, 1);
    for (var i = 0; i < capsules.length; i++) {
      var c = capsules[i];
      c.px = c.home.x; c.py = c.home.y; c.pz = c.home.z;
    }
    settleCapsules();
    for (var j = 0; j < capsules.length; j++) {
      var cj = capsules[j];
      cj.mesh.position.set(cj.px, cj.py, cj.pz);
    }
    placeDecor(clock, 0, 0);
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
      if (viewing) { orbit.yaw = orbit.targetYaw; orbit.pitch = orbit.targetPitch; }
      renderer.toneMappingExposure = DRAW_EXPOSURE;
      camera.position.set(0, 0.95 - viewBlend * 0.05, cameraDistance * (1 + viewBlend * 0.14));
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
    if (!viewing) {
      /* Wrap to the same orientation so the cabinet does not unwind several
         full turns while the focus blend fades back to the play screen. */
      orbit.dragging = false;
      orbit.targetYaw = wrapAngle(orbit.targetYaw);
      orbit.yaw = wrapAngle(orbit.yaw);
      orbit.targetPitch = 0;
    }
    refitCamera();
    if (!running) {
      viewBlend = viewing ? 1 : 0;
      renderer.toneMappingExposure = DRAW_EXPOSURE;
      camera.position.set(0, 0.95 - viewBlend * 0.05, cameraDistance * (1 + viewBlend * 0.14));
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

  /* Tooling diagnostic (never called during play): proves the floating decor
     is clear of the cabinet and of every other floating piece. Each floating
     mesh is measured by its bounding sphere; the cabinet is sampled as its
     actual visible triangles, all in root-local space — the space the decor
     rides in — so yaw, tilt and bob cannot change the answer. Many moments of
     the idle loop plus both spin and charge extremes are tested. Returns the
     tightest clearance found in scene units; <= 0 means an intersection. */
  function auditDecor() {
    root.updateMatrixWorld(true);
    var invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
    var structure = [];
    var excl = [];
    for (var ei = 0; ei < hearts.length; ei++) excl.push(hearts[ei].mesh);
    backdropGroup.traverse(function (o) { if (o.isMesh) excl.push(o); });

    root.traverse(function (o) {
      if (!o.isMesh || excl.indexOf(o) !== -1) return;
      /* Light-only effects (additive ray sheets, rings, glows) are not solid
         things decor could pass through; the audit only judges matter. */
      var away = o.material;
      if (away && away.blending === THREE.AdditiveBlending) return;
      var p = o, hidden = false;
      while (p && p !== root) { if (p.visible === false) { hidden = true; break; } p = p.parent; }
      if (hidden) return;
      var geo = o.geometry;
      if (!geo || !geo.attributes || !geo.attributes.position) return;
      var pos = geo.attributes.position;
      var idx = geo.index;
      var local = new THREE.Matrix4().multiplyMatrices(invRoot, o.matrixWorld);
      var tris = [];
      var lo = new THREE.Vector3(Infinity, Infinity, Infinity);
      var hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
      var count = idx ? idx.count : pos.count;
      for (var t = 0; t < count; t += 3) {
        var a = new THREE.Vector3().fromBufferAttribute(pos, idx ? idx.getX(t) : t).applyMatrix4(local);
        var b = new THREE.Vector3().fromBufferAttribute(pos, idx ? idx.getX(t + 1) : t + 1).applyMatrix4(local);
        var c = new THREE.Vector3().fromBufferAttribute(pos, idx ? idx.getX(t + 2) : t + 2).applyMatrix4(local);
        tris.push(new THREE.Triangle(a, b, c));
        lo.min(a); lo.min(b); lo.min(c);
        hi.max(a); hi.max(b); hi.max(c);
      }
      if (!tris.length) return;
      var center = lo.clone().add(hi).multiplyScalar(0.5);
      var radius = hi.clone().sub(lo).length() * 0.5;
      structure.push({
        tris: tris, center: center, radius: radius,
        label: (o.name || o.geometry.type || 'mesh') + '#' + structure.length +
          (o.parent && o.parent !== root ? ' @' + (o.parent.name || o.parent.type) : '')
      });
    });

    function decorSpheres() {
      var list = [];
      function push(mesh, kind) {
        var g = mesh.geometry;
        if (!g.boundingSphere) g.computeBoundingSphere();
        var sp = g.boundingSphere.clone().applyMatrix4(mesh.matrixWorld);
        sp.center.applyMatrix4(invRoot);
        list.push({ kind: kind, center: sp.center, radius: sp.radius });
      }
      for (var h = 0; h < hearts.length; h++) push(hearts[h].mesh, 'heart');
      for (var b = 0; b < backdropToys.length; b++) push(backdropToys[b].mesh, 'toy');
      return list;
    }

    var closest = new THREE.Vector3();
    var minStructure = Infinity, minPair = Infinity;
    var worst = null;
    var combos = [[0, 0], [1, 0], [0, 1], [1, 1]];
    var samples = 0;
    for (var ci = 0; ci < combos.length; ci++) {
      for (var k = 0; k < 36; k++) {
        var t = k * 2.3 + ci * 0.37;
        placeDecor(t, combos[ci][0], combos[ci][1]);
        root.updateMatrixWorld(true);
        var dec = decorSpheres();
        samples++;
        for (var i = 0; i < dec.length; i++) {
          for (var j = i + 1; j < dec.length; j++) {
            var d = dec[i].center.distanceTo(dec[j].center) - dec[i].radius - dec[j].radius;
            if (d < minPair) minPair = d;
          }
        }
        for (var di = 0; di < dec.length; di++) {
          var s = dec[di];
          for (var si = 0; si < structure.length; si++) {
            var mesh = structure[si];
            var lower = s.center.distanceTo(mesh.center) - mesh.radius - s.radius;
            if (lower >= minStructure) continue;
            for (var ti = 0; ti < mesh.tris.length; ti++) {
              mesh.tris[ti].closestPointToPoint(s.center, closest);
              var gap = closest.distanceTo(s.center) - s.radius;
              if (gap < minStructure) {
                minStructure = gap;
                worst = { kind: s.kind, index: di, time: t, spin: combos[ci][0], charge: combos[ci][1], gap: gap, mesh: mesh.label };
              }
            }
          }
        }
      }
    }
    placeDecor(clock, spin, charge);
    root.updateMatrixWorld(true);
    return {
      samples: samples, hearts: hearts.length, toys: backdropToys.length, meshCount: structure.length,
      minStructure: Number(minStructure.toFixed(4)), minPair: Number(minPair.toFixed(4)),
      clear: minStructure > 0 && minPair > 0, worst: worst
    };
  }

  /* Go */
  applyTheme(document.documentElement.getAttribute('data-skin') || 'sweet');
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
    setTheme: applyTheme,
    themes: function () { return Object.keys(THEMES); },
    theme: function () { return currentSkin; },
    setOrbit: function (yaw, pitch) {
      orbit.targetYaw = Number(yaw) || 0;
      orbit.targetPitch = typeof pitch === 'number' ? pitch : 0;
      orbit.yaw = orbit.targetYaw; orbit.pitch = orbit.targetPitch;
      renderOnce(performance.now());
    },
    orbit: function () { return { yaw: orbit.yaw, targetYaw: orbit.targetYaw, pitch: orbit.pitch, targetPitch: orbit.targetPitch, viewing: viewing, dragging: orbit.dragging }; },
    backdropCount: function () { return kitMeshCount + hearts.length + backdropToys.length; },
    decor: function () {
      return {
        hearts: hearts.length,
        toys: backdropToys.length,
        kits: kitMeshCount,
        heartRing: { radius: 1.56, radiusMin: 1.56, radiusMax: 1.56, speed: HEART_SPEED, count: hearts.length },
        toyRing: { radius: TOY_RING_RADIUS, speed: TOY_SPEED, count: backdropToys.length },
        anchored: hearts.every(function (h) { return h.mesh.parent === root; }) &&
          backdropGroup.parent === root && backdropGroup.children.length === backdropToys.length
      };
    },
    auditDecor: auditDecor,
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
