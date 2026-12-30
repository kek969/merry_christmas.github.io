// СТОЛ С ХИТБОКСАМИ ЧЕРЕЗ POLY-DECOMP + MATTER.JS (v9, с фолбэками)
const COUNT    = 14;
const TILT     = 0.0012;
const FRICTION = 0.90;
const BOUNCE   = 0.40;

if (window.decomp && Matter.Common) Matter.Common.setDecomp(window.decomp);

const { Engine, Runner, Bodies, Body, Composite, Events, Query, Vertices } = Matter;

const engine = Engine.create();
engine.gravity.x = 0;
engine.gravity.y = 0;
engine.gravity.scale = 0.001;
engine.positionIterations = 20;
engine.velocityIterations = 20;

const world = engine.world;
const runner = Runner.create();

const WHOLE_PATH_D =
  "M91 39 C65 57 57 91 69 121 C81 151 109 170 142 169 " +
  "C174 169 201 149 214 121 C227 92 218 57 192 39 " +
  "C178 29 166 43 157 67 C151 84 147 105 141 105 " +
  "C135 105 130 84 124 67 C116 43 104 29 91 39Z";

function getWholeContour(samples = 72) {
  try {
    const ns = "http://www.w3.org/2000/svg";
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", WHOLE_PATH_D);
    const svg = document.createElementNS(ns, "svg");
    svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    svg.appendChild(path);
    document.body.appendChild(svg);

    const len = path.getTotalLength();
    const pts = [];
    for (let i = 0; i < samples; i++) {
      const p = path.getPointAtLength((len * i) / samples);
      pts.push({ x: p.x + 19 - 160, y: p.y - 110 });
    }
    document.body.removeChild(svg);
    return pts;
  } catch (e) {
    console.error("getWholeContour fallback:", e);
    // Фолбэк: приблизительный контур подковы
    return [
      {x:-50,y:-74},{x:-79,y:-45},{x:-83,y:-6},{x:-69,y:30},{x:-36,y:58},
      {x:0,y:62},{x:36,y:58},{x:69,y:30},{x:83,y:-6},{x:79,y:-45},{x:50,y:-74},
      {x:20,y:-45},{x:0,y:-8},{x:-20,y:-45}
    ];
  }
}

function getCookiePolygon(side) {
  const pts = getWholeContour(72);
  if (side === "whole") return pts;

  const crack = [
    { x: 1.0,  y: -40 },
    { x: -8.0, y: -10 },
    { x: 6.0,  y: 15 },
    { x: -6.0, y: 35 },
    { x: 0.0,  y: 55 }
  ];

  function crackXAt(y) {
    if (y <= crack[0].y) return crack[0].x;
    for (let i = 0; i < crack.length - 1; i++) {
      const a = crack[i], b = crack[i + 1];
      if (y >= a.y && y <= b.y) {
        return a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x);
      }
    }
    return crack[crack.length - 1].x;
  }

  const res = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const inA = side === "left" ? a.x <= crackXAt(a.y) : a.x >= crackXAt(a.y);
    const inB = side === "left" ? b.x <= crackXAt(b.y) : b.x >= crackXAt(b.y);

    if (inA) res.push(a);
    if (inA !== inB) {
      const midY = (a.y + b.y) * 0.5;
      const cx = crackXAt(midY);
      const t = Math.abs(b.x - a.x) > 1e-4 ? (cx - a.x) / (b.x - a.x) : 0.5;
      res.push({ x: cx, y: a.y + (b.y - a.y) * Math.max(0, Math.min(1, t)) });
    }
  }
  return res.length >= 3 ? res : pts;
}

function buildCookieBody(side, x, y, angleRad, scale) {
  const poly = getCookiePolygon(side).map(p => ({
    x: p.x * scale,
    y: p.y * scale
  }));

  let body = null;
  try {
    body = Bodies.fromVertices(0, 0, [poly], {
      friction: 0.4,
      frictionStatic: 0.6,
      restitution: BOUNCE,
      frictionAir: 1 - FRICTION,
      density: 0.002,
      slop: 0.01
    }, true);
  } catch (e) {
    console.error("fromVertices failed:", e);
  }

  if (!body || !body.position) {
    // Фолбэк: выпуклая оболочка, чтобы печенька точно появилась
    body = Bodies.fromVertices(0, 0, [Vertices.hull(poly)], {
      friction: 0.4,
      frictionStatic: 0.6,
      restitution: BOUNCE,
      frictionAir: 1 - FRICTION,
      density: 0.002,
      slop: 0.01
    }, true);
  }

  if (!body || !body.position) {
    console.error("Не удалось создать тело для", side);
    return null;
  }

  let minPolyX = Infinity, minPolyY = Infinity;
  for (const p of poly) {
    if (p.x < minPolyX) minPolyX = p.x;
    if (p.y < minPolyY) minPolyY = p.y;
  }
  body._cmOffset = {
    x: body.position.x - (body.bounds.min.x - minPolyX),
    y: body.position.y - (body.bounds.min.y - minPolyY)
  };

  setVisualTransform(body, x, y, angleRad);
  Body.setVelocity(body, { x: (Math.random() - 0.5) * 1.5, y: (Math.random() - 0.5) * 1.5 });
  Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.04);
  return body;
}

function setVisualTransform(body, x, y, angleRad) {
  const off = body._cmOffset || { x: 0, y: 0 };
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  Body.setPosition(body, {
    x: x + (off.x * cos - off.y * sin),
    y: y + (off.x * sin + off.y * cos)
  });
  Body.setAngle(body, angleRad);
}

function getVisualPosition(body) {
  const off = body._cmOffset || { x: 0, y: 0 };
  const cos = Math.cos(body.angle);
  const sin = Math.sin(body.angle);
  return {
    x: body.position.x - (off.x * cos - off.y * sin),
    y: body.position.y - (off.x * sin + off.y * cos)
  };
}

const table = $("table");
let bodies = [];
let crumbs = [];
let activeHero = null;
let isOpened = false;
let heroScale = 1;
let baseScale = 1;

function createBodyElement(clipId, x, y, aDeg, scale, zIndex = 4) {
  const el = document.createElement("div");
  el.className = "table-cookie";
  el.style.zIndex = String(zIndex);
  el.style.transform = `translate(${x - 160}px, ${y - 110}px) rotate(${aDeg}deg) scale(${scale})`;
  if (clipId) {
    el.innerHTML = `<svg viewBox="0 0 320 220" aria-hidden="true"><use href="#whole" clip-path="url(#${clipId})"/></svg>`;
  } else {
    el.innerHTML = `<svg viewBox="0 0 320 220" aria-hidden="true"><use href="#whole"/></svg>`;
  }
  table.appendChild(el);
  return el;
}

function syncDom() {
  for (const item of bodies) {
    const { body, el, scale } = item;
    const vis = getVisualPosition(body);
    const angle = body.angle * 180 / Math.PI;
    el.style.transform =
      `translate(${vis.x - 160}px, ${vis.y - 110}px) rotate(${angle}deg) scale(${scale})`;
  }
}

let walls = [];
function rebuildWalls() {
  for (const w of walls) Composite.remove(world, w);
  walls = [];
  const t = 80;
  const w = innerWidth, h = innerHeight;
  const opts = { isStatic: true, friction: 0.3, restitution: 0.1, label: "wall" };
  walls.push(Bodies.rectangle(w / 2, -t / 2, w + t * 2, t, opts));
  walls.push(Bodies.rectangle(w / 2, h + t / 2, w + t * 2, t, opts));
  walls.push(Bodies.rectangle(-t / 2, h / 2, t, h + t * 2, opts));
  walls.push(Bodies.rectangle(w + t / 2, h / 2, t, h + t * 2, opts));
  Composite.add(world, walls);
}

let tiltX = 0, tiltY = 0, beta0 = null;
function onTilt(e) {
  if (e.gamma === null) return;
  if (beta0 === null) beta0 = e.beta;
  const lim = v => Math.max(-30, Math.min(30, v));
  tiltX = lim(e.gamma);
  tiltY = lim(e.beta - beta0);
  const gx = Math.sin(tiltX * Math.PI / 180);
  const gy = Math.sin(tiltY * Math.PI / 180);
  engine.gravity.x = gx * TILT * 10;
  engine.gravity.y = gy * TILT * 10;
}

const tiltBtn = $("tiltBtn");
if (tiltBtn) {
  tiltBtn.onclick = async () => {
    try {
      const D = window.DeviceOrientationEvent;
      if (D && D.requestPermission && await D.requestPermission() !== "granted") return;
      window.addEventListener("deviceorientation", onTilt);
      tiltBtn.remove();
    } catch (e) {
      tiltBtn.textContent = "Наклон недоступен";
      setTimeout(() => tiltBtn.remove(), 2000);
    }
  };
}

let drag = null;

function findBodyAt(px, py) {
  for (let i = bodies.length - 1; i >= 0; i--) {
    const item = bodies[i];
    if (item.locked) continue;
    const b = item.body;
    const vis = getVisualPosition(b);
    if (Math.hypot(px - vis.x, py - vis.y) > item.r * 1.6) continue;
    const parts = b.parts.length > 1 ? b.parts.slice(1) : [b];
    if (Query.point(parts, { x: px, y: py }).length) return item;
  }
  return null;
}

function onPointerDown(e) {
  if (e.target.closest("button")) return;
  const hit = findBodyAt(e.clientX, e.clientY);
  if (!hit) return;
  drag = {
    item: hit,
    x: e.clientX, y: e.clientY,
    sx: e.clientX, sy: e.clientY,
    time: performance.now(),
    moved: false, lastVx: 0, lastVy: 0
  };
  Body.setAngularVelocity(hit.body, 0);
  table.style.cursor = "grabbing";
}

function onPointerMove(e) {
  if (!drag) {
    const hover = findBodyAt(e.clientX, e.clientY);
    table.style.cursor = hover ? "grab" : "default";
    return;
  }
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 12) drag.moved = true;
  drag.lastVx = dx;
  drag.lastVy = dy;
  Body.setVelocity(drag.item.body, { x: dx * 0.85, y: dy * 0.85 });
  drag.x = e.clientX;
  drag.y = e.clientY;
}

function onPointerUp(e) {
  if (!drag) return;
  const { item, moved, time, lastVx, lastVy } = drag;
  const dist = Math.hypot((e.clientX ?? drag.x) - drag.sx, (e.clientY ?? drag.y) - drag.sy);
  const dt = performance.now() - time;
  Body.setVelocity(item.body, { x: lastVx * 0.6, y: lastVy * 0.6 });

  if (!isOpened && !activeHero && item.type === "whole" && (dist < 16 || (!moved && dt < 280))) {
    selectCookie(item);
  }
  drag = null;
  table.style.cursor = "default";
}

window.addEventListener("pointerdown", onPointerDown);
window.addEventListener("pointermove", onPointerMove);
window.addEventListener("pointerup", onPointerUp);
window.addEventListener("pointercancel", onPointerUp);

function initTable() {
  try {
    table.innerHTML = "";
    $("tableLabel").style.opacity = "1";
    Composite.clear(world, false, true);
    bodies = []; crumbs = []; activeHero = null; isOpened = false;

    baseScale = Math.min(innerWidth, innerHeight, 750) * 0.00145;
    heroScale = Math.min(innerWidth / 340, 1.02);
    const broadRadius = 90 * baseScale;

    rebuildWalls();

    const cols = Math.max(2, Math.floor(innerWidth / (broadRadius * 2.5)));
    for (let i = 0; i < COUNT; i++) {
      const rawX = broadRadius * 1.5 + (i % cols) * (innerWidth - broadRadius * 3) / Math.max(1, cols - 1);
      const rawY = 120 + Math.floor(i / cols) * broadRadius * 2.4;
      const x = Math.min(innerWidth - broadRadius, Math.max(broadRadius, rawX));
      const y = Math.min(innerHeight - broadRadius, Math.max(100, rawY));
      const a = Math.random() * 360;
      const el = createBodyElement(null, x, y, a, baseScale, 4);
      const body = buildCookieBody("whole", x, y, a * Math.PI / 180, baseScale);
      if (!body) { el.remove(); continue; }
      body.label = "cookie";
      Composite.add(world, body);
      bodies.push({ type: "whole", body, el, scale: baseScale, r: broadRadius, locked: false });
    }

    for (let k = 0; k < 12; k++) Engine.update(engine, 1000 / 60);
    syncDom();
  } catch (e) {
    console.error("initTable error:", e);
  }
}

function selectCookie(item) {
  isOpened = true; activeHero = item;
  const hero = item.body;
  Body.setStatic(hero, true);
  item.el.classList.add("hero");
  item.el.style.zIndex = "6";
  $("tableLabel").style.opacity = "0";

  const text = LIST[Math.floor(Math.random() * LIST.length)];
  try { localStorage.setItem("fortune-v1", text); } catch (e) {}

  const vis0 = getVisualPosition(hero);
  const startVis = { x: vis0.x, y: vis0.y };
  const startAngle = hero.angle;
  const startScale = item.scale;
  const targetX = innerWidth / 2;
  const targetY = innerHeight / 2;

  animateValue(750, easeInOutCubic, p => {
    const x = startVis.x + (targetX - startVis.x) * p;
    const y = startVis.y + (targetY - startVis.y) * p;
    let a = ((startAngle * 180 / Math.PI) % 360 + 540) % 360 - 180;
    a = a * (1 - p);
    item.scale = startScale + (heroScale - startScale) * p;
    item.r = 90 * item.scale;
    setVisualTransform(hero, x, y, a * Math.PI / 180);
  }, () => {
    const svg = item.el.querySelector("svg");
    animateValue(260, t => t, p => {
      const shakeRot = Math.sin(p * Math.PI * 6) * 3.5;
      const squeezeX = 1 - Math.sin(p * Math.PI) * 0.06;
      const squeezeY = 1 + Math.sin(p * Math.PI) * 0.04;
      svg.style.transform = `scale(${squeezeX}, ${squeezeY}) rotate(${shakeRot}deg)`;
    }, () => {
      svg.style.transform = "none";
      const vis = getVisualPosition(hero);
      const cx = vis.x, cy = vis.y;

      placePaperOnTable(cx, cy, item.scale, text);
      spawnTableCrumbs(cx, cy, item.scale);
      if (navigator.vibrate) navigator.vibrate(55);

      Composite.remove(world, hero);
      item.el.remove();
      bodies = bodies.filter(b => b !== item);

      const leftEl  = createBodyElement("cl", cx, cy, 0, item.scale, 5);
      const rightEl = createBodyElement("cr", cx, cy, 0, item.scale, 5);

      const leftBody  = buildCookieBody("left",  cx, cy, 0, item.scale);
      const rightBody = buildCookieBody("right", cx, cy, 0, item.scale);
      if (!leftBody || !rightBody) { return; }
      leftBody.label = "half"; rightBody.label = "half";
      Body.setStatic(leftBody, true); Body.setStatic(rightBody, true);
      Composite.add(world, [leftBody, rightBody]);

      const leftItem  = { type: "half", body: leftBody,  el: leftEl,  scale: item.scale, r: 76 * item.scale, locked: true };
      const rightItem = { type: "half", body: rightBody, el: rightEl, scale: item.scale, r: 76 * item.scale, locked: true };
      bodies.push(leftItem, rightItem);
      const sc = item.scale;

      animateValue(S.time * 1000, easeOutQuart, p => {
        const offset = S.distance * sc * p;
        const dropY = 8 * sc * p;
        const rot = S.turn * p;
        setVisualTransform(leftBody,  cx - offset, cy + dropY, -rot * Math.PI / 180);
        setVisualTransform(rightBody, cx + offset, cy + dropY,  rot * Math.PI / 180);
      }, () => {
        Body.setStatic(leftBody, false);
        Body.setStatic(rightBody, false);
        leftItem.locked = false; rightItem.locked = false;
        Body.setVelocity(leftBody,  { x: -0.8, y: 0 });
        Body.setVelocity(rightBody, { x:  0.8, y: 0 });
        activeHero = null;
        const againBtn = $("again");
        againBtn.style.opacity = "1";
        againBtn.style.pointerEvents = "auto";
      });
    });
  });
}

function placePaperOnTable(cx, cy, scale, text) {
  const paper = document.createElement("div");
  paper.className = "paper";
  paper.textContent = text;
  const w = 320 * (S.paperWidth / 100) * scale;
  paper.style.width = w + "px";
  paper.style.left = (cx - w / 2) + "px";
  paper.style.top = (cy + (S.paperTop - 50) * 2.2 * scale) + "px";
  paper.style.opacity = "0";
  paper.style.transform = `scaleX(0.15) rotate(${S.paperTilt}deg)`;
  table.appendChild(paper);
  requestAnimationFrame(() => {
    paper.style.opacity = "1";
    paper.style.transform = `scaleX(1) rotate(${S.paperTilt}deg)`;
  });
}

function spawnTableCrumbs(cx, cy, scale) {
  for (let i = 0; i < 24; i++) {
    const el = document.createElement("i");
    el.className = "crumb";
    const x = cx + (Math.random() - 0.5) * 26;
    const y = cy + (Math.random() - 0.5) * 26;
    const a = Math.random() * 360;
    const s = (0.6 + Math.random() * 0.8) * scale;
    el.style.transform = `translate(${x}px, ${y}px) rotate(${a}deg) scale(${s})`;
    table.appendChild(el);
    const angle = Math.random() * Math.PI * 2;
    const speed = (3 + Math.random() * 10) * scale;
    crumbs.push({ el, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, a, va: (Math.random() - 0.5) * 18, s });
  }
}

function animateValue(durationMs, easeFn, onUpdate, onDone) {
  const start = performance.now();
  function frame(now) {
    const t = Math.min(1, (now - start) / durationMs);
    onUpdate(easeFn(t), t);
    if (t < 1) requestAnimationFrame(frame);
    else if (onDone) onDone();
  }
  requestAnimationFrame(frame);
}
const easeInOutCubic = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOutQuart = t => 1 - Math.pow(1 - t, 4);

function stepCrumbs() {
  for (const c of crumbs) {
    c.vx *= 0.90; c.vy *= 0.90; c.x += c.vx; c.y += c.vy;
    c.va *= 0.90; c.a += c.va;
    if (c.x < 6 || c.x > innerWidth - 6) { c.x = Math.max(6, Math.min(innerWidth - 6, c.x)); c.vx *= -0.6; }
    if (c.y < 6 || c.y > innerHeight - 6) { c.y = Math.max(6, Math.min(innerHeight - 6, c.y)); c.vy *= -0.6; }
    for (const item of bodies) {
      const b = item.body;
      const vis = getVisualPosition(b);
      if (Math.hypot(c.x - vis.x, c.y - vis.y) > item.r) continue;
      const parts = b.parts.length > 1 ? b.parts.slice(1) : [b];
      if (Query.point(parts, { x: c.x, y: c.y }).length) {
        const dx = c.x - vis.x, dy = c.y - vis.y;
        const d = Math.hypot(dx, dy) || 1;
        const nx = dx / d, ny = dy / d;
        c.x += nx * 5; c.y += ny * 5;
        c.vx += nx * 2.0 + b.velocity.x * 0.4;
        c.vy += ny * 2.0 + b.velocity.y * 0.4;
        c.va += (Math.random() - 0.5) * 12;
        break;
      }
    }
    c.el.style.transform = `translate(${c.x}px, ${c.y}px) rotate(${c.a}deg) scale(${c.s})`;
  }
}

Events.on(engine, "afterUpdate", () => { syncDom(); stepCrumbs(); });
window.addEventListener("resize", () => { rebuildWalls(); });

initTable();
Runner.run(runner, engine);

$("again").addEventListener("click", () => {
  try { localStorage.removeItem("fortune-v1"); } catch (e) {}
  const againBtn = $("again");
  againBtn.style.opacity = "0";
  againBtn.style.pointerEvents = "none";
  initTable();
});