import * as THREE from "three";

// ---------- Config ----------
const MAX_MONSTERS = 3;
const SPAWN_EVERY = 4;          // seconds between spawn attempts
const CATCH_CHANCE = 0.65;      // chance a ball succeeds
const SPECIES = [
  { id: "flamby", name: "Flamby", color: 0xff7a3d, accent: 0xffd23d, feature: "flame" },
  { id: "aquip",  name: "Aquip",  color: 0x3da5ff, accent: 0xbfe6ff, feature: "fin" },
  { id: "leafo",  name: "Leafo",  color: 0x57c957, accent: 0x2d8a2d, feature: "leaf" },
  { id: "zapp",   name: "Zapp",   color: 0xffd93d, accent: 0x7a5a00, feature: "ears" },
];

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const video = $("video"), canvas = $("canvas"), toastEl = $("toast"), arrow = $("arrow");

// ---------- Three setup ----------
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 100);
scene.add(camera);
scene.add(new THREE.HemisphereLight(0xffffff, 0x6677aa, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.4);
sun.position.set(3, 6, 2);
scene.add(sun);

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();

// ---------- Orientation ----------
const deviceQuat = new THREE.Quaternion();
const euler = new THREE.Euler();
const q1 = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2); // camera looks out the back of the device
const zee = new THREE.Vector3(0, 0, 1);
let gotOrientation = false;
let orient = null;                // latest deviceorientation event
let yaw = 0, pitch = 0;           // fallback drag-look (desktop)

function onOrientation(e) {
  if (e.alpha == null) return;
  gotOrientation = true;
  orient = e;
}

function updateCamera() {
  if (gotOrientation && orient) {
    const a = THREE.MathUtils.degToRad(orient.alpha || 0);
    const b = THREE.MathUtils.degToRad(orient.beta || 0);
    const g = THREE.MathUtils.degToRad(orient.gamma || 0);
    const o = THREE.MathUtils.degToRad((screen.orientation && screen.orientation.angle) || window.orientation || 0);
    euler.set(b, a, -g, "YXZ");
    deviceQuat.setFromEuler(euler);
    deviceQuat.multiply(q1);
    deviceQuat.multiply(new THREE.Quaternion().setFromAxisAngle(zee, -o));
    camera.quaternion.slerp(deviceQuat, 0.35); // light smoothing
  } else {
    camera.quaternion.setFromEuler(new THREE.Euler(pitch, yaw, 0, "YXZ"));
  }
}

// Desktop drag-look fallback
let drag = null;
canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, moved: false }; });
canvas.addEventListener("pointermove", (e) => {
  if (!drag || gotOrientation) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
  yaw -= dx * 0.005;
  pitch = THREE.MathUtils.clamp(pitch - dy * 0.005, -1.4, 1.4);
  drag.x = e.clientX; drag.y = e.clientY;
});
canvas.addEventListener("pointerup", (e) => {
  const wasDrag = drag && drag.moved;
  drag = null;
  if (!wasDrag) handleTap(e.clientX, e.clientY);
});

// ---------- Monsters ----------
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
const monsters = [];

function buildMonster(sp) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 18), mat(sp.color));
  body.scale.set(1, 1.1, 0.95);
  g.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 14), mat(0xfff3d6));
  belly.position.set(0, -0.12, 0.28);
  belly.scale.set(1, 1.1, 0.6);
  g.add(belly);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), mat(0xffffff));
    eye.position.set(s * 0.18, 0.2, 0.42);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), mat(0x111111));
    pupil.position.set(s * 0.18, 0.2, 0.5);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), mat(sp.accent));
    foot.position.set(s * 0.22, -0.52, 0.12);
    g.add(eye, pupil, foot);
  }
  if (sp.feature === "flame") {
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 12), mat(sp.accent, { emissive: 0xff5500, emissiveIntensity: 0.8 }));
    tail.position.set(0, -0.1, -0.6); tail.rotation.x = -Math.PI / 2.6;
    g.add(tail);
  } else if (sp.feature === "fin") {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 4), mat(sp.accent));
    fin.position.set(0, 0.68, -0.05);
    g.add(fin);
  } else if (sp.feature === "leaf") {
    for (const s of [-1, 1]) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), mat(sp.accent));
      leaf.scale.set(1, 0.25, 0.6);
      leaf.position.set(s * 0.18, 0.62, 0); leaf.rotation.z = -s * 0.5;
      g.add(leaf);
    }
  } else if (sp.feature === "ears") {
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.5, 10), mat(sp.color));
      ear.position.set(s * 0.25, 0.7, 0); ear.rotation.z = -s * 0.3;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.18, 10), mat(sp.accent));
      tip.position.set(s * 0.33, 0.93, 0); tip.rotation.z = -s * 0.3;
      g.add(ear, tip);
    }
  }
  // Generous invisible tap target
  const hit = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 8, 6),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hit.userData.isHit = true;
  g.add(hit);
  return { g, hit };
}

function spawnMonster() {
  if (monsters.length >= MAX_MONSTERS) return;
  const sp = SPECIES[Math.floor(Math.random() * SPECIES.length)];
  const { g, hit } = buildMonster(sp);
  const az = Math.random() * Math.PI * 2;
  const dist = 3 + Math.random() * 3;
  const baseY = -0.4 + Math.random() * 1.8;
  const m = {
    sp, g, hit, az, dist, baseY,
    t: Math.random() * 10,
    state: "idle", st: 0,
    scale: 0.01,
    ball: null,
    life: 40 + Math.random() * 20,
  };
  hit.userData.monster = m;
  placeMonster(m);
  g.scale.setScalar(m.scale);
  scene.add(g);
  monsters.push(m);
  toast(`A wild ${sp.name} appeared!`);
}

function placeMonster(m) {
  m.g.position.set(Math.sin(m.az) * m.dist, m.baseY + Math.sin(m.t * 2) * 0.12, -Math.cos(m.az) * m.dist);
}

function removeMonster(m) {
  scene.remove(m.g);
  if (m.ball) scene.remove(m.ball);
  monsters.splice(monsters.indexOf(m), 1);
}

// ---------- Ball ----------
function buildBall() {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xe03030));
  const bot = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat(0xffffff));
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.02, 8, 24), mat(0x111111));
  band.rotation.x = Math.PI / 2;
  const btn = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), mat(0xffffff));
  btn.position.z = 0.2;
  g.add(top, bot, band, btn);
  return g;
}

// ---------- Tap handling ----------
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

function handleTap(x, y) {
  if (!running) return;
  ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const targets = monsters.filter((m) => m.state === "idle").map((m) => m.hit);
  const hits = raycaster.intersectObjects(targets, false);
  if (!hits.length) return;
  throwBall(hits[0].object.userData.monster);
}

function throwBall(m) {
  m.state = "throwing";
  m.st = 0;
  m.ball = buildBall();
  m.ballStart = new THREE.Vector3(0, -0.5, -1).applyMatrix4(camera.matrixWorld);
  m.ball.position.copy(m.ballStart);
  scene.add(m.ball);
}

// ---------- State machine ----------
function updateMonster(m, dt) {
  m.t += dt;
  m.life -= dt;

  if (m.state === "idle") {
    m.az += Math.sin(m.t * 0.6) * dt * 0.08;           // slow wander
    m.scale = Math.min(1, m.scale + dt * 2);
    m.g.scale.setScalar(m.scale);
    placeMonster(m);
    faceOrigin(m);
    m.g.rotation.z = Math.sin(m.t * 3) * 0.05;
    if (m.life <= 0) { m.state = "fleeing"; m.st = 0; }
  } else if (m.state === "throwing") {
    m.st += dt;
    const k = Math.min(1, m.st / 0.5);
    m.ball.position.lerpVectors(m.ballStart, m.g.position, k);
    m.ball.position.y += Math.sin(k * Math.PI) * 0.6;
    m.ball.rotation.x += dt * 12;
    if (k >= 1) { m.state = "capturing"; m.st = 0; m.ballRest = m.g.position.clone(); }
  } else if (m.state === "capturing") {
    m.st += dt;
    m.g.scale.setScalar(Math.max(0.001, 1 - m.st / 0.35));   // shrink into the ball
    m.g.visible = m.st < 0.35;
    m.ball.rotation.set(0, 0, 0);
    const fall = Math.min(1, m.st / 0.6);
    m.ball.position.y = m.ballRest.y - fall * 0.5;
    if (m.st > 0.6) { m.state = "shaking"; m.st = 0; m.ballRest = m.ball.position.clone(); }
  } else if (m.state === "shaking") {
    m.st += dt;
    // three shakes over ~2.4s
    const phase = m.st / 0.8;
    const inShake = phase % 1 < 0.5 ? Math.sin((phase % 1) * Math.PI * 4) * 0.5 : 0;
    m.ball.rotation.z = inShake;
    if (m.st > 2.4) {
      m.ball.rotation.z = 0;
      if (Math.random() < CATCH_CHANCE) { m.state = "caught"; m.st = 0; onCaught(m); }
      else { m.state = "escaped"; m.st = 0; m.g.visible = true; scene.remove(m.ball); m.ball = null; toast(`${m.sp.name} broke free!`); }
    }
  } else if (m.state === "caught") {
    m.st += dt;
    m.ball.scale.setScalar(1 + Math.sin(m.st * 14) * 0.15 * Math.max(0, 1 - m.st));
    if (m.st > 1.2) removeMonster(m);
  } else if (m.state === "escaped") {
    m.st += dt;
    const k = Math.min(1, m.st / 0.4);
    m.g.scale.setScalar(Math.max(0.001, k));             // pop back out
    if (m.st > 0.4) { m.state = "fleeing"; m.st = 0; }
  } else if (m.state === "fleeing") {
    m.st += dt;
    m.dist += dt * 3;
    m.baseY += dt * 0.8;
    m.g.scale.setScalar(Math.max(0.001, 1 - m.st / 1.2));
    placeMonster(m);
    faceOrigin(m);
    if (m.st > 1.2) removeMonster(m);
  }
}

function faceOrigin(m) {
  m.g.rotation.y = Math.atan2(-m.g.position.x, -m.g.position.z);
}

// ---------- Collection ----------
const store = {
  load() { try { return JSON.parse(localStorage.getItem("arcatch") || "{}"); } catch { return {}; } },
  save(d) { try { localStorage.setItem("arcatch", JSON.stringify(d)); } catch {} },
};
let caught = store.load();

function totalCaught() { return Object.values(caught).reduce((a, b) => a + b, 0); }
function renderCount() { $("count").textContent = `Caught: ${totalCaught()}`; }
function renderDex() {
  $("dexList").innerHTML = SPECIES.map((s) => {
    const n = caught[s.id] || 0;
    const hex = "#" + s.color.toString(16).padStart(6, "0");
    return `<div class="row"><div class="dot" style="background:${n ? hex : "#555"}"></div><div style="flex:1">${n ? s.name : "???"}</div><div>x${n}</div></div>`;
  }).join("");
}
function onCaught(m) {
  caught[m.sp.id] = (caught[m.sp.id] || 0) + 1;
  store.save(caught);
  renderCount(); renderDex();
  toast(`Gotcha! ${m.sp.name} was caught!`);
  if (navigator.vibrate) navigator.vibrate(200);
}
$("dexBtn").onclick = () => $("dex").classList.add("open");
$("dexClose").onclick = () => $("dex").classList.remove("open");
renderCount(); renderDex();

// ---------- Toast ----------
let toastTimer;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 1800);
}

// ---------- Off-screen indicator ----------
const tmp = new THREE.Vector3();
function updateArrow() {
  const idle = monsters.filter((m) => m.state === "idle");
  if (!idle.length) { arrow.style.display = "none"; return; }
  camera.updateMatrixWorld();
  let best = null, bestD = Infinity;
  for (const m of idle) { const d = m.g.position.length(); if (d < bestD) { bestD = d; best = m; } }
  tmp.copy(best.g.position).project(camera);
  let { x, y } = tmp;
  const behind = tmp.z > 1;
  if (!behind && Math.abs(x) < 0.9 && Math.abs(y) < 0.9) { arrow.style.display = "none"; return; }
  if (behind) { x = -x; y = -y; }
  const ang = Math.atan2(y * innerHeight, x * innerWidth);
  const r = 0.42;
  arrow.style.display = "block";
  arrow.style.left = `${50 + Math.cos(ang) * r * 100}%`;
  arrow.style.top = `${50 - Math.sin(ang) * r * 100}%`;
  arrow.style.transform = `rotate(${-ang}rad)`;
}

// ---------- Main loop ----------
let running = false;
let spawnTimer = 0;
const clock = new THREE.Clock();

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.1);
  updateCamera();
  camera.updateMatrixWorld();
  if (running) {
    spawnTimer += dt;
    if (spawnTimer > SPAWN_EVERY) { spawnTimer = 0; spawnMonster(); }
    for (const m of [...monsters]) updateMonster(m, dt);
    updateArrow();
  }
  renderer.render(scene, camera);
}

// ---------- Start ----------
async function start() {
  // iOS needs the motion permission requested from a user gesture
  try {
    if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
      const res = await DeviceOrientationEvent.requestPermission();
      if (res !== "granted") toast("Motion access denied. Drag to look around.");
    }
  } catch (err) { console.warn("Orientation permission:", err); }
  addEventListener("deviceorientation", onOrientation, true);

  try {
    video.srcObject = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } }, audio: false,
    });
    await video.play();
  } catch (err) {
    console.warn("Camera unavailable:", err);
    toast("Camera unavailable. Using plain background.");
  }

  $("start").style.display = "none";
  running = true;
  spawnMonster();
  setTimeout(() => {
    if (!gotOrientation) toast("No motion sensor found. Drag to look around.");
  }, 1500);
}
$("startBtn").onclick = start;
frame();
