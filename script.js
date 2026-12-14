const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const vib = p => navigator.vibrate && navigator.vibrate(p);

const S = {
  engine: false, gear: "N", steer: 0, rpm: 0, speed: 0, auto: false, ag: 1, shiftT: 0,
  accelerator: 0, brake: 0, clutch: 0,
  left: false, right: false, hazard: false, headlights: false,
  wipers: false, engineBrake: false, parking: true
};
const T = { accelerator: 0, brake: 0, clutch: 0 };      // consigne des pédales
// Vitesse (km/h) à 2000 tr/min pour chaque rapport
const TOP = { R: 6, 1: 6, 2: 9, 3: 12, 4: 16, 5: 21, 6: 27, 7: 34, 8: 42, 9: 52, 10: 63, 11: 76, 12: 90 };

/* ---------- Messages ---------- */
let msgText = "", msgUntil = 0, msgWarn = false;
function say(t, ms = 2500, warn = true) { msgText = t; msgUntil = performance.now() + ms; msgWarn = warn; }

/* ---------- Cadrans ---------- */
const ang = (v, max) => -135 + 270 * clamp(v, 0, max) / max;
function buildGauge(id, max, major, minor, redFrom) {
  let h = "";
  for (let v = 0; v <= max; v += minor) {
    const big = v % major === 0, a = (ang(v, max) - 90) * Math.PI / 180;
    const r1 = big ? 72 : 78, r2 = 86, c = Math.cos(a), s = Math.sin(a);
    h += `<line x1="${100 + r1 * c}" y1="${100 + r1 * s}" x2="${100 + r2 * c}" y2="${100 + r2 * s}" class="${big ? "t1" : "t0"}${v >= redFrom ? " red" : ""}"/>`;
    if (big) h += `<text x="${100 + 56 * c}" y="${104 + 56 * s}">${id === "tRpm" ? v : v}</text>`;
  }
  $(id).innerHTML = h;
}
buildGauge("tSpeed", 120, 20, 10, 999);
buildGauge("tRpm", 25, 5, 1, 22);

/* ---------- Boîte de vitesses ---------- */
function syncGears() {
  document.querySelectorAll("[data-gear]").forEach(b => b.classList.toggle("selected", b.dataset.gear === S.gear));
}
document.querySelectorAll("[data-gear]").forEach(b => b.addEventListener("click", () => {
  const g = b.dataset.gear;
  if (S.auto && Math.abs(S.speed) > 3 && (g === "R" || (g === "D" && S.gear === "R"))) { say("Arrête-toi avant de changer de sens", 2200); vib([60, 40, 60]); return; }
  if (!S.auto && g !== "N" && S.engine && S.clutch < 0.65) {
    b.classList.add("bad"); setTimeout(() => b.classList.remove("bad"), 350);
    say("Craquement ! Enfonce l'embrayage avant de passer le rapport", 2600);
    vib([60, 40, 60]);
    return;
  }
  S.gear = g; if (g === "D") S.ag = 1; syncGears();
}));

/* ---------- Pédales (multi-touch, glisse vers le bas = plus fort) ---------- */
const pedals = [...document.querySelectorAll(".pedal")];
pedals.forEach(p => {
  const k = p.dataset.hold; let id = null;
  const set = e => { const r = p.getBoundingClientRect(); T[k] = clamp(0.12 + 0.88 * (e.clientY - r.top) / r.height, 0, 1); };
  p.addEventListener("pointerdown", e => { e.preventDefault(); id = e.pointerId; p.setPointerCapture(id); p.classList.add("down"); set(e); });
  p.addEventListener("pointermove", e => { if (id === e.pointerId) set(e); });
  const up = e => { if (id !== e.pointerId) return; id = null; T[k] = 0; p.classList.remove("down"); };
  ["pointerup", "pointercancel"].forEach(n => p.addEventListener(n, up));
});

/* ---------- Volant (suit le doigt, jusqu'à 1,5 tour de chaque côté) ---------- */
const wheel = $("wheel"); let wd = null;
const pAngle = e => {
  const r = wheel.getBoundingClientRect();
  return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI;
};
wheel.addEventListener("pointerdown", e => { if (wd) return; wheel.setPointerCapture(e.pointerId); wd = { id: e.pointerId, last: pAngle(e) }; });
wheel.addEventListener("pointermove", e => {
  if (!wd || e.pointerId !== wd.id) return;
  const a = pAngle(e); let d = a - wd.last;
  if (d > 180) d -= 360; if (d < -180) d += 360;
  wd.last = a; S.steer = clamp(S.steer + d, -540, 540);
});
["pointerup", "pointercancel"].forEach(n => wheel.addEventListener(n, e => { if (wd && e.pointerId === wd.id) wd = null; }));

/* ---------- Commandes ---------- */
let arm = null;
function syncExtras() {
  document.querySelectorAll("[data-toggle]").forEach(b => b.classList.toggle("active", S[b.dataset.toggle]));
  document.body.classList.toggle("night", S.headlights);
}
document.querySelectorAll("[data-toggle]").forEach(b => b.addEventListener("click", () => {
  const k = b.dataset.toggle; S[k] = !S[k]; arm = null;
  if (k === "left" && S.left) { S.right = false; S.hazard = false; }
  if (k === "right" && S.right) { S.left = false; S.hazard = false; }
  if (k === "hazard" && S.hazard) { S.left = false; S.right = false; }
  syncExtras();
}));

$("contactBtn").addEventListener("click", () => {
  if (S.engine) { S.engine = false; say("Contact coupé", 1500, false); return; }
  if (S.auto ? S.gear !== "N" : (S.gear !== "N" && S.clutch < 0.6)) { say(S.auto ? "Mets la boîte sur N pour démarrer" : "Débraye ou passe au point mort pour démarrer", 2800); return; }
  S.engine = true; vib(80);
});

/* ---------- Boîte manuelle / automatique ---------- */
$("modeBtn").addEventListener("click", () => {
  S.auto = !S.auto; S.gear = "N"; S.ag = 1;
  document.body.classList.toggle("auto", S.auto);
  $("modeBtn").textContent = S.auto ? "Boîte : Auto" : "Boîte : Manuelle";
  $("modeBtn").classList.toggle("on", S.auto);
  syncGears();
});

/* ---------- Son ---------- */
let ac, osc, filt, gain, soundOn = true, hornNodes = null;
function initAudio() {
  if (ac) return;
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    osc = ac.createOscillator(); osc.type = "sawtooth";
    filt = ac.createBiquadFilter(); filt.type = "lowpass"; filt.frequency.value = 300;
    gain = ac.createGain(); gain.gain.value = 0;
    osc.connect(filt).connect(gain).connect(ac.destination); osc.start();
  } catch (e) { ac = null; }
}
document.addEventListener("pointerdown", initAudio, { once: true });
$("soundBtn").addEventListener("click", e => { soundOn = !soundOn; e.currentTarget.classList.toggle("on", soundOn); });

const horn = $("horn");
function hornStart() {
  S.horn = true; horn.classList.add("active");
  if (!ac || !soundOn || hornNodes) return;
  const g = ac.createGain(); g.gain.value = 0.12; g.connect(ac.destination);
  hornNodes = [420, 525].map(f => { const o = ac.createOscillator(); o.type = "square"; o.frequency.value = f; o.connect(g); o.start(); return o; });
  hornNodes.g = g;
}
function hornStop() {
  S.horn = false; horn.classList.remove("active");
  if (hornNodes) { hornNodes.forEach(o => o.stop()); hornNodes = null; }
}
horn.addEventListener("pointerdown", hornStart);
["pointerup", "pointercancel", "pointerleave"].forEach(n => horn.addEventListener(n, hornStop));

/* ---------- Plein écran + paysage ---------- */
$("fsBtn").addEventListener("click", async () => {
  try {
    await document.documentElement.requestFullscreen();
    if (screen.orientation && screen.orientation.lock) await screen.orientation.lock("landscape");
    if (navigator.wakeLock) await navigator.wakeLock.request("screen");
  } catch (e) { /* non supporté : on reste en mode normal */ }
});
document.addEventListener("contextmenu", e => e.preventDefault());

/* ---------- Connexion au jeu (optionnelle : ?ws=ws://IP:PORT) ---------- */
const qs = new URLSearchParams(location.search).get("ws");
const wsUrl = qs || (location.protocol === "http:" && location.hostname ? `ws://${location.host}/ws` : null);
let ws = null;
function link(ok) {
  $("connection").textContent = ok ? "Connecté au jeu" : wsUrl ? "Recherche du PC…" : "Mode démo";
  $("connection").parentElement.classList.toggle("live", ok);
}
function connect() {
  if (!wsUrl) return link(false);
  try {
    ws = new WebSocket(wsUrl);
    ws.onopen = () => link(true);
    ws.onclose = () => { link(false); setTimeout(connect, 1500); };
    ws.onerror = () => ws.close();
  } catch (e) { setTimeout(connect, 3000); }
}
connect();
setInterval(() => {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify({
    steering: +(S.steer / 540).toFixed(3), throttle: +S.accelerator.toFixed(3), brake: +S.brake.toFixed(3),
    clutch: +S.clutch.toFixed(3), gear: S.gear, mode: S.auto ? "auto" : "manual", engine: S.engine, left: S.left, right: S.right, hazard: S.hazard,
    headlights: S.headlights, wipers: S.wipers, engineBrake: S.engineBrake, parking: S.parking, horn: S.horn
  }));
}, 50);

/* ---------- Simulation ---------- */
function sim(dt) {
  for (const k in T) S[k] += (T[k] - S[k]) * (1 - Math.exp(-dt * (T[k] > S[k] ? 14 : 9)));

  const g = S.auto && S.gear === "D" ? String(S.ag) : S.gear, n = g === "N" ? 0 : g === "R" ? 1 : +g, top = TOP[g] || 1, dir = g === "R" ? -1 : 1;
  const eng = g === "N" ? 0 : S.auto ? 1 : clamp((0.75 - S.clutch) / 0.45, 0, 1);   // embrayage : point de patinage
  const wr = g === "N" ? 0 : Math.abs(S.speed) / top * 2000;            // régime imposé par les roues
  const held = S.brake > 0.6 || S.parking;

  // Boîte automatique : passage des rapports selon le régime des roues
  S.shiftT -= dt;
  if (S.auto && S.gear === "D" && S.engine && S.shiftT <= 0) {
    if (S.ag < 12 && (wr > 1900 || (wr > 1650 && S.accelerator < 0.3))) { S.ag++; S.shiftT = 0.7; }
    else if (S.ag > 1 && wr < (S.accelerator > 0.7 ? 1150 : 850)) { S.ag--; S.shiftT = 0.7; }
  }

  // Calage : trop haut rapport, ou roues bloquées, embrayage relâché
  if (!S.auto && S.engine && eng > 0.9 && wr < 400 && (n >= 3 || held)) {
    S.engine = false; say("Moteur calé — remets le contact", 3500); vib(200);
  }

  let drive = 0;
  if (S.engine) {
    const tq = S.rpm > 2200 ? 0 : clamp((S.rpm - 500) / 700, 0.35, 1);
    const mult = g === "R" ? 3 : 4.5 * (1.1 - 0.85 * n / 12);
    drive = eng * (S.accelerator * tq * mult + clamp((700 - wr) / 700, 0, 1) * 1.2);
    let tr = 700 + S.accelerator * 1500;
    if (eng > 0) { const e = S.auto ? Math.min(eng, 0.4 + 0.5 * clamp(wr / 1500, 0, 1)) : eng; tr = Math.max(700, tr * (1 - e) + wr * e); }
    tr = Math.min(tr, 2400);
    S.rpm += (tr - S.rpm) * (1 - Math.exp(-dt * (eng > 0.6 ? 10 : 5)));
  } else S.rpm *= Math.exp(-dt * 4);

  let res = 0.15 + 0.00008 * S.speed * S.speed + S.brake * 28 + (S.parking ? 25 : 0);
  if (eng > 0) {
    const f = eng * (wr / 1500) * (1 + (12 - n) / 12);
    if (!S.engine) res += eng * (0.4 + f * 0.5);
    else if (S.accelerator < 0.05) res += f * (S.engineBrake ? 1.4 : 0.4);
    if (S.rpm > 2250) res += 3;
  }
  S.speed += drive * dir * dt;
  const dv = res * dt;
  S.speed = Math.abs(S.speed) <= dv ? 0 : S.speed - Math.sign(S.speed) * dv;

  // Volant : rappel automatique, plus fort quand on roule
  if (!wd) { S.steer *= Math.exp(-dt * (0.25 + Math.abs(S.speed) / 18)); if (Math.abs(S.steer) < 0.3) S.steer = 0; }

  // Clignotant qui s'annule après le virage
  if (S.left && S.steer < -150) arm = "L";
  if (S.right && S.steer > 150) arm = "R";
  if (arm === "L" && S.steer > -30) { S.left = false; arm = null; syncExtras(); }
  if (arm === "R" && S.steer < 30) { S.right = false; arm = null; syncExtras(); }
}

/* ---------- Affichage ---------- */
let last = performance.now(), boot = 0;
function render(now) {
  const sweep = boot < 1.3 ? Math.sin(Math.PI * boot / 1.3) : 0;     // test des aiguilles au démarrage
  const sp = Math.max(Math.abs(S.speed), sweep * 120), rp = Math.max(S.rpm, sweep * 2500);
  $("needleS").setAttribute("transform", `rotate(${ang(sp, 120)} 100 100)`);
  $("needleR").setAttribute("transform", `rotate(${ang(rp / 100, 25)} 100 100)`);
  $("speed").textContent = Math.round(Math.abs(S.speed));
  $("rpm").textContent = Math.round(S.rpm / 10) * 10;
  $("gearDisplay").textContent = S.auto && S.gear === "D" ? "D" + S.ag : S.gear;
  wheel.style.transform = `rotate(${S.steer}deg)`;
  $("steerValue").textContent = Math.round(S.steer) + "°";
  wheel.setAttribute("aria-valuenow", Math.round(S.steer));
  pedals.forEach(p => p.style.setProperty("--p", S[p.dataset.hold].toFixed(3)));

  const blink = Math.floor(now / 330) % 2 === 0;
  const L = { left: (S.left || S.hazard) && blink, right: (S.right || S.hazard) && blink, high: S.headlights,
    park: S.parking, eb: S.engineBrake, over: S.rpm > 2200, off: !S.engine };
  document.querySelectorAll("[data-lamp]").forEach(l => l.classList.toggle("on", !!L[l.dataset.lamp]));
  $("contactBtn").classList.toggle("on", S.engine);

  const m = $("msg");
  if (now < msgUntil) { m.textContent = msgText; m.classList.toggle("warn", msgWarn); }
  else {
    m.classList.remove("warn");
    if (!S.engine) m.textContent = "Contact coupé";
    else if (S.rpm > 2200) { m.textContent = "Surrégime — passe un rapport supérieur"; m.classList.add("warn"); }
    else if (S.parking) m.textContent = "Frein à main serré";
    else m.textContent = "Moteur en marche";
  }

  if (ac && osc) {
    const on = soundOn && S.engine;
    osc.frequency.setTargetAtTime(Math.max(20, S.rpm / 20), ac.currentTime, 0.05);
    filt.frequency.setTargetAtTime(180 + S.rpm / 5 + S.accelerator * 200, ac.currentTime, 0.05);
    gain.gain.setTargetAtTime(on ? 0.05 + 0.08 * S.accelerator : 0, ac.currentTime, 0.08);
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; boot += dt;
  sim(dt); render(now); requestAnimationFrame(frame);
}
syncExtras(); syncGears();
requestAnimationFrame(frame);
