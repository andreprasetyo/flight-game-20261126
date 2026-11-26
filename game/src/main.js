import { DEFAULT_SEED, FIELD, FLIGHT, FONT, PALETTE, STEP, WORLD, createRandom } from './config.js';
import { createInput } from './input.js';

const params = new URLSearchParams(window.location.search);
const shotParam = params.get('shot');
const shotName = shotParam || 'play';
const shotMode = shotParam === 'start' || shotParam === 'play' || shotParam === 'end';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : DEFAULT_SEED;
const random = createRandom(seed);

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const ctx = canvas.getContext('2d');

const state = {
  speed: FLIGHT.cruiseSpeed,
  heading: FLIGHT.startHeading,
  altitude: FLIGHT.altFeet,
  elapsed: 0,
  distance: 0,
  bank: 0,
  throttle: 0,
  turn: 0,
};

if (shotMode) {
  if (shotName === 'start') {
    state.speed = 108;
    state.heading = 93;
  } else if (shotName === 'play') {
    state.speed = 144;
    state.heading = 86;
  } else {
    state.speed = 178;
    state.heading = 104;
  }
}

window.__sky = {
  status: 'playing',
  shot: shotName,
  seed,
  alt: Math.round(state.altitude),
  spd: Math.round(state.speed),
  hdg: Math.round(state.heading),
};

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function wrapHeading(value) {
  return ((value % 360) + 360) % 360;
}

function headingBasis() {
  const radians = (state.heading * Math.PI) / 180;
  return { sin: Math.sin(radians), cos: Math.cos(radians) };
}

function pointAhead(forward, lateral) {
  const basis = headingBasis();
  return {
    x: forward * basis.sin + lateral * basis.cos,
    z: forward * basis.cos - lateral * basis.sin,
  };
}

function makeIsland(forward, lateral) {
  const point = pointAhead(forward, lateral);
  return {
    x: point.x,
    z: point.z,
    width: 55 + random() * 150,
    height: 14 + random() * 48,
    tone: random(),
    palms: random() < 0.42 ? 1 + Math.floor(random() * 2) : 0,
    phase: random() * Math.PI * 2,
  };
}

const islands = [];
for (let index = 0; index < WORLD.islandCount; index += 1) {
  const forward = 130 + (index + random() * 0.85) * (WORLD.recycleDepth / WORLD.islandCount);
  const lateral = (random() * 2 - 1) * 980;
  islands.push(makeIsland(forward, lateral));
}

function makeCloud(forward, lateral) {
  const point = pointAhead(forward, lateral);
  return {
    x: point.x,
    z: point.z,
    width: 220 + random() * 320,
    height: 42 + random() * 56,
    shade: random(),
    drift: random() * Math.PI * 2,
  };
}

const clouds = [];
for (let index = 0; index < WORLD.cloudCount; index += 1) {
  const forward = 1050 + (index + random() * 0.8) * (WORLD.cloudDepth / WORLD.cloudCount);
  const lateral = (random() * 2 - 1) * 1850;
  clouds.push(makeCloud(forward, lateral));
}

const glints = [];
for (let index = 0; index < 90; index += 1) {
  glints.push({
    u: random(),
    v: random(),
    length: 8 + random() * 42,
    alpha: 0.05 + random() * 0.18,
    speed: 8 + random() * 30,
  });
}

function recycleIsland(island) {
  const point = pointAhead(WORLD.recycleDepth + 160 + random() * 520, (random() * 2 - 1) * 980);
  island.x = point.x;
  island.z = point.z;
  island.width = 55 + random() * 150;
  island.height = 14 + random() * 48;
  island.tone = random();
  island.palms = random() < 0.42 ? 1 + Math.floor(random() * 2) : 0;
  island.phase = random() * Math.PI * 2;
}

function recycleCloud(cloud) {
  const point = pointAhead(1100 + random() * WORLD.cloudDepth, (random() * 2 - 1) * 1850);
  cloud.x = point.x;
  cloud.z = point.z;
  cloud.width = 220 + random() * 320;
  cloud.height = 42 + random() * 56;
  cloud.shade = random();
  cloud.drift = random() * Math.PI * 2;
}

let statusClock = 0;

function update(dt, throttle, turn) {
  state.throttle = throttle;
  state.turn = turn;
  state.speed = clamp(state.speed + throttle * FLIGHT.throttleRate * dt, FLIGHT.minSpeed, FLIGHT.maxSpeed);
  state.heading = wrapHeading(state.heading + turn * FLIGHT.turnRate * dt);
  state.bank += (turn * 15 - state.bank) * Math.min(1, dt * 5.5);
  state.elapsed += dt;
  state.altitude = FLIGHT.altFeet + Math.sin(state.elapsed * 0.55) * FLIGHT.altBobFeet;

  const advance = state.speed * FLIGHT.worldPerKnot * dt;
  state.distance += advance;

  const basis = headingBasis();
  const vx = basis.sin * advance;
  const vz = basis.cos * advance;

  for (const island of islands) {
    island.x -= vx;
    island.z -= vz;
    const forward = island.x * basis.sin + island.z * basis.cos;
    const right = island.x * basis.cos - island.z * basis.sin;
    if (forward < -220 || forward > WORLD.recycleDepth + 900 || Math.abs(right) > 4300) recycleIsland(island);
  }

  for (const cloud of clouds) {
    cloud.x -= vx;
    cloud.z -= vz;
    const forward = cloud.x * basis.sin + cloud.z * basis.cos;
    const right = cloud.x * basis.cos - cloud.z * basis.sin;
    if (forward < 1000 || forward > WORLD.cloudDepth + 1500 || Math.abs(right) > 5200) recycleCloud(cloud);
  }

  statusClock += dt;
  if (statusClock >= 0.75) {
    statusClock = 0;
    statusLine.textContent = `Altitude ${Math.round(state.altitude)} feet, speed ${Math.round(state.speed)} knots, heading ${Math.round(state.heading)} degrees.`;
  }
}

function prewarm(seconds) {
  const steps = Math.round(seconds / STEP);
  for (let index = 0; index < steps; index += 1) update(STEP, 0, 0);
}

if (shotMode) prewarm(shotName === 'start' ? 2.2 : shotName === 'play' ? 9 : 21);

function fitCanvas() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  canvas.style.width = `${Math.floor(FIELD.width * scale)}px`;
  canvas.style.height = `${Math.floor(FIELD.height * scale)}px`;
}

window.addEventListener('resize', fitCanvas);
fitCanvas();

function roundRectPath(x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function panel(x, y, width, height, fill, stroke, radius = 16) {
  ctx.save();
  ctx.shadowColor = 'rgba(38, 24, 15, 0.24)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = fill;
  roundRectPath(x, y, width, height, radius);
  ctx.fill();
  ctx.restore();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    roundRectPath(x, y, width, height, radius);
    ctx.stroke();
  }
}

function label(value, x, y, size, color, align = 'left', weight = '400') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(value, x, y);
}

function formatNumber(value) {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function sunX() {
  return clamp(470 + (FLIGHT.startHeading - state.heading) * 7, 120, 1160);
}

function drawSky() {
  const sky = ctx.createLinearGradient(0, 0, 0, FIELD.horizonY);
  sky.addColorStop(0, PALETTE.nightSky);
  sky.addColorStop(0.38, PALETTE.skyMid);
  sky.addColorStop(0.7, PALETTE.skyWarm);
  sky.addColorStop(0.9, PALETTE.skyGlow);
  sky.addColorStop(1, PALETTE.horizon);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, FIELD.width, FIELD.horizonY);
}

function drawSun() {
  const x = sunX();
  const y = FIELD.horizonY - 66;
  const glow = ctx.createRadialGradient(x, y, 6, x, y, 250);
  glow.addColorStop(0, 'rgba(255, 243, 207, 0.92)');
  glow.addColorStop(0.22, 'rgba(255, 217, 156, 0.46)');
  glow.addColorStop(0.58, 'rgba(245, 182, 118, 0.16)');
  glow.addColorStop(1, 'rgba(245, 182, 118, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 250, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.sun;
  ctx.beginPath();
  ctx.arc(x, y, 38, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.sunCore;
  ctx.beginPath();
  ctx.arc(x - 5, y - 5, 27, 0, Math.PI * 2);
  ctx.fill();
}

const CLOUD_PUFFS = [
  [-0.3, 0.08, 0.38, 0.6],
  [-0.06, -0.12, 0.46, 0.88],
  [0.22, -0.02, 0.42, 0.74],
  [0.02, 0.16, 0.62, 0.56],
];

function drawClouds(sin, cos) {
  for (const cloud of clouds) {
    const forward = cloud.x * sin + cloud.z * cos;
    const right = cloud.x * cos - cloud.z * sin;
    const depth = forward + WORLD.cameraBack;
    if (depth < 260) continue;
    const scale = WORLD.focal / depth;
    const x = FIELD.width / 2 + right * scale;
    const y = FIELD.horizonY - (WORLD.cloudAltitude - WORLD.cameraHeight) * scale;
    const width = cloud.width * scale;
    const height = cloud.height * scale;
    if (x + width < -120 || x - width > FIELD.width + 120 || y > FIELD.horizonY + 30) continue;

    const fade = clamp(0.9 - depth / 5200, 0.22, 0.82);
    ctx.fillStyle = `rgba(217, 169, 126, ${(fade * 0.5).toFixed(3)})`;
    for (const puff of CLOUD_PUFFS) {
      ctx.beginPath();
      ctx.ellipse(x + puff[0] * width, y + puff[1] * height + height * 0.14, puff[2] * width, puff[3] * height * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = `rgba(248, 223, 192, ${fade.toFixed(3)})`;
    for (const puff of CLOUD_PUFFS) {
      ctx.beginPath();
      ctx.ellipse(x + puff[0] * width, y + puff[1] * height, puff[2] * width, puff[3] * height * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawSea() {
  const top = FIELD.horizonY;
  const sea = ctx.createLinearGradient(0, top, 0, FIELD.height);
  sea.addColorStop(0, '#efc68c');
  sea.addColorStop(0.06, '#7fa9a0');
  sea.addColorStop(0.18, PALETTE.seaFar);
  sea.addColorStop(0.52, PALETTE.seaNear);
  sea.addColorStop(1, PALETTE.seaDeep);
  ctx.fillStyle = sea;
  ctx.fillRect(0, top, FIELD.width, FIELD.height - top);

  const haze = ctx.createLinearGradient(0, top, 0, top + 70);
  haze.addColorStop(0, 'rgba(248, 220, 166, 0.82)');
  haze.addColorStop(1, 'rgba(248, 220, 166, 0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, top, FIELD.width, 70);

  const x = sunX();
  const reflection = ctx.createLinearGradient(0, top, 0, FIELD.height);
  reflection.addColorStop(0, 'rgba(255, 231, 174, 0.5)');
  reflection.addColorStop(0.28, 'rgba(242, 196, 109, 0.2)');
  reflection.addColorStop(1, 'rgba(242, 196, 109, 0)');
  ctx.fillStyle = reflection;
  ctx.beginPath();
  ctx.moveTo(x - 30, top);
  ctx.lineTo(x + 30, top);
  ctx.lineTo(x + 195, FIELD.height);
  ctx.lineTo(x - 195, FIELD.height);
  ctx.closePath();
  ctx.fill();

  const phase = (state.distance * 0.03) % 1;
  const count = 26;
  for (let index = 0; index < count; index += 1) {
    const t = (index + 1 - phase) / count;
    if (t <= 0 || t >= 1) continue;
    const depth = 60 * Math.pow(48, t);
    const y = top + (WORLD.cameraHeight * WORLD.focal) / depth;
    if (y < top + 2 || y > FIELD.height + 24) continue;
    const near = 1 - t;
    ctx.strokeStyle = `rgba(185, 217, 207, ${(0.04 + near * 0.16).toFixed(3)})`;
    ctx.lineWidth = 1 + near * 2;
    ctx.beginPath();
    for (let px = 0; px <= FIELD.width; px += 40) {
      const wave = Math.sin(px * 0.011 + state.elapsed * (0.7 + near * 1.6) + index * 0.9 + state.heading * 0.01) * (0.8 + near * 4.5);
      const py = y + wave;
      if (px === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
}

function drawSeaGlints() {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, FIELD.horizonY, FIELD.width, FIELD.height - FIELD.horizonY);
  ctx.clip();
  const span = FIELD.height - FIELD.horizonY;
  for (const glint of glints) {
    const y = FIELD.horizonY + 10 + Math.pow(glint.v, 1.6) * (span - 12);
    const x = (glint.u * FIELD.width + state.elapsed * glint.speed + state.heading * 0.25) % FIELD.width;
    const length = glint.length * (0.35 + glint.v * 1.5);
    const alpha = glint.alpha * (0.4 + glint.v * 0.9);
    ctx.fillStyle = `rgba(255, 235, 190, ${alpha.toFixed(3)})`;
    ctx.fillRect(x, y, length, Math.max(1, 1.5 + glint.v * 2.5));
  }
  ctx.restore();
}

function drawIslands(sin, cos) {
  for (const island of islands) {
    const forward = island.x * sin + island.z * cos;
    const right = island.x * cos - island.z * sin;
    const depth = forward + WORLD.cameraBack;
    if (depth < 46) continue;
    const scale = WORLD.focal / depth;
    const x = FIELD.width / 2 + right * scale;
    const y = FIELD.horizonY + WORLD.cameraHeight * scale;
    const width = island.width * scale;
    const height = island.height * scale;
    if (x + width < -120 || x - width > FIELD.width + 120 || y < FIELD.horizonY - 160) continue;

    const far = clamp((depth - 240) / (WORLD.recycleDepth - 240), 0, 1);
    const body = far > 0.66 ? PALETTE.islandFar : far > 0.3 ? PALETTE.islandMid : PALETTE.islandNear;

    ctx.save();
    ctx.globalAlpha = clamp(1 - far * 0.18, 0.72, 1);

    ctx.fillStyle = `rgba(8, 44, 54, ${(0.2 * (1 - far)).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(x, y + Math.max(1, height * 0.04), width * 0.56, Math.max(2, height * 0.13), 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.islandSand;
    ctx.beginPath();
    ctx.ellipse(x, y, width * 0.5, Math.max(2, height * 0.15), 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(x - width * 0.5, y);
    ctx.bezierCurveTo(x - width * 0.36, y - height * 1.02, x - width * 0.12, y - height * 1.26, x, y - height * 0.96);
    ctx.bezierCurveTo(x + width * 0.16, y - height * 1.24, x + width * 0.38, y - height * 0.82, x + width * 0.5, y);
    ctx.closePath();
    ctx.fill();

    if (far < 0.55) {
      ctx.fillStyle = `rgba(95, 109, 70, ${(0.62 - far * 0.5).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(x - width * 0.1, y - height * 0.62, width * 0.28, height * 0.3, -0.12, 0, Math.PI * 2);
      ctx.fill();
    }

    if (island.palms > 0 && depth < 880 && width > 54) {
      for (let palm = 0; palm < island.palms; palm += 1) {
        const px = x + (palm - (island.palms - 1) / 2) * width * 0.16 + Math.sin(island.phase + palm) * width * 0.04;
        const base = y - height * 0.12;
        const tall = height * 0.68;
        ctx.strokeStyle = PALETTE.brown;
        ctx.lineWidth = Math.max(1, 2.2 * scale);
        ctx.beginPath();
        ctx.moveTo(px, base);
        ctx.quadraticCurveTo(px - 2 * scale, base - tall * 0.5, px - 4 * scale, base - tall);
        ctx.stroke();
        ctx.strokeStyle = PALETTE.islandGreen;
        ctx.lineWidth = Math.max(1, 1.8 * scale);
        for (let leaf = 0; leaf < 4; leaf += 1) {
          const angle = -Math.PI * 0.9 + leaf * Math.PI * 0.32 + island.phase;
          const lx = px - 4 * scale + Math.cos(angle) * width * 0.15;
          const ly = base - tall + Math.sin(angle) * height * 0.12;
          ctx.beginPath();
          ctx.moveTo(px - 4 * scale, base - tall);
          ctx.quadraticCurveTo((px - 4 * scale + lx) / 2, ly - height * 0.06, lx, ly);
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }
}

function drawPropeller() {
  ctx.save();
  ctx.globalAlpha = 0.42;
  ctx.fillStyle = PALETTE.cream;
  ctx.beginPath();
  ctx.ellipse(0, -88, 64, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = PALETTE.brownSoft;
  ctx.beginPath();
  ctx.ellipse(0, -88, 8, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWings() {
  ctx.fillStyle = PALETTE.cream;
  ctx.strokeStyle = PALETTE.brown;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-206, -4);
  ctx.quadraticCurveTo(-122, -32, -38, -22);
  ctx.lineTo(38, -22);
  ctx.quadraticCurveTo(122, -32, 206, -4);
  ctx.quadraticCurveTo(150, 12, 70, 8);
  ctx.lineTo(-70, 8);
  ctx.quadraticCurveTo(-150, 12, -206, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = PALETTE.orange;
  ctx.beginPath();
  ctx.moveTo(-206, -4);
  ctx.quadraticCurveTo(-184, -14, -162, -17);
  ctx.lineTo(-150, 4);
  ctx.quadraticCurveTo(-176, 9, -206, -4);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(206, -4);
  ctx.quadraticCurveTo(184, -14, 162, -17);
  ctx.lineTo(150, 4);
  ctx.quadraticCurveTo(176, 9, 206, -4);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = PALETTE.brownSoft;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-96, 4);
  ctx.lineTo(-80, 44);
  ctx.moveTo(96, 4);
  ctx.lineTo(80, 44);
  ctx.stroke();
}

function drawFloats() {
  ctx.strokeStyle = PALETTE.brown;
  ctx.lineWidth = 3;
  for (const side of [-1, 1]) {
    const x = side * 82;
    ctx.fillStyle = PALETTE.creamDeep;
    ctx.beginPath();
    ctx.moveTo(x - 12, 48);
    ctx.quadraticCurveTo(x - 18, 82, x - 8, 96);
    ctx.quadraticCurveTo(x, 102, x + 8, 96);
    ctx.quadraticCurveTo(x + 18, 82, x + 12, 48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.orange;
    ctx.fillRect(x - 11, 72, 22, 5);

    ctx.beginPath();
    ctx.moveTo(x - 14, 58);
    ctx.lineTo(x - 6, 10);
    ctx.moveTo(x + 14, 58);
    ctx.lineTo(x + 6, 10);
    ctx.stroke();
  }
}

function drawFuselage() {
  ctx.fillStyle = PALETTE.cream;
  ctx.strokeStyle = PALETTE.brown;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-30, -82);
  ctx.bezierCurveTo(-44, -34, -40, 18, -20, 64);
  ctx.quadraticCurveTo(0, 76, 20, 64);
  ctx.bezierCurveTo(40, 18, 44, -34, 30, -82);
  ctx.quadraticCurveTo(0, -96, -30, -82);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(122, 90, 65, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -80);
  ctx.lineTo(0, 62);
  ctx.stroke();

  ctx.fillStyle = PALETTE.orange;
  ctx.beginPath();
  ctx.ellipse(0, -34, 15, 21, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.ellipse(0, -34, 8, 12, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawTail() {
  ctx.fillStyle = PALETTE.creamDeep;
  ctx.strokeStyle = PALETTE.brown;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-94, 48);
  ctx.quadraticCurveTo(-52, 37, -14, 39);
  ctx.lineTo(14, 39);
  ctx.quadraticCurveTo(52, 37, 94, 48);
  ctx.quadraticCurveTo(52, 62, 0, 62);
  ctx.quadraticCurveTo(-52, 62, -94, 48);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawFin() {
  ctx.fillStyle = PALETTE.orange;
  ctx.strokeStyle = PALETTE.brown;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-3, 26);
  ctx.quadraticCurveTo(-16, -20, -8, -80);
  ctx.quadraticCurveTo(0, -90, 8, -80);
  ctx.quadraticCurveTo(16, -20, 3, 26);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = PALETTE.cream;
  ctx.beginPath();
  ctx.moveTo(-4, -18);
  ctx.quadraticCurveTo(0, -26, 4, -18);
  ctx.lineTo(3, 8);
  ctx.quadraticCurveTo(0, 14, -3, 8);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = PALETTE.brown;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-6, -62, 12, 12);
  ctx.beginPath();
  ctx.moveTo(-6, -56);
  ctx.lineTo(6, -56);
  ctx.moveTo(0, -62);
  ctx.lineTo(0, -50);
  ctx.stroke();
}

function drawPlane() {
  const bob = Math.sin(state.elapsed * 2.1) * 2.2;
  ctx.save();
  ctx.translate(FIELD.width / 2 + state.bank * 0.8, 535 + bob);
  ctx.rotate((state.bank * Math.PI) / 180);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  drawPropeller();
  drawWings();
  drawFloats();
  drawFuselage();
  drawTail();
  drawFin();
  ctx.restore();
}

const HUD_CARDS = [
  { x: 348, y: 22, width: 184, height: 82, label: 'ALT' },
  { x: 548, y: 22, width: 184, height: 82, label: 'SPD' },
  { x: 748, y: 22, width: 184, height: 82, label: 'HDG' },
];

function drawHud() {
  panel(32, 22, 218, 82, PALETTE.orange, PALETTE.brown, 16);
  label('SKY PARCEL', 50, 61, 21, PALETTE.white, 'left', '700');
  label('ISLAND AIR MAIL', 50, 82, 11, 'rgba(255, 248, 232, 0.84)', 'left', '600');

  panel(1030, 22, 218, 82, 'rgba(247, 232, 202, 0.94)', PALETTE.brown, 16);
  label('FLIGHT 07', 1048, 61, 19, PALETTE.brown, 'left', '700');
  label('COASTAL ROUTE', 1048, 82, 11, PALETTE.brownSoft, 'left', '600');

  const values = [
    `${formatNumber(Math.round(state.altitude))} ft`,
    `${Math.round(state.speed)} kt`,
    `${String(Math.round(state.heading) % 360).padStart(3, '0')}°`,
  ];

  for (let index = 0; index < HUD_CARDS.length; index += 1) {
    const card = HUD_CARDS[index];
    panel(card.x, card.y, card.width, card.height, 'rgba(247, 232, 202, 0.94)', PALETTE.brown, 15);
    label(card.label, card.x + card.width / 2, card.y + 24, 13, PALETTE.brownSoft, 'center', '700');
    ctx.fillStyle = PALETTE.orange;
    ctx.fillRect(card.x + card.width / 2 - 18, card.y + 32, 36, 3);
    label(values[index], card.x + card.width / 2, card.y + 65, 26, PALETTE.brown, 'center', '700');
  }

  panel(32, 654, 330, 42, 'rgba(47, 33, 25, 0.64)', 'rgba(247, 232, 202, 0.34)', 12);
  label('W / S  THROTTLE     A / D  TURN', 50, 681, 14, PALETTE.cream, 'left', '600');
}

function draw() {
  const basis = headingBasis();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, FIELD.width, FIELD.height);
  drawSky();
  drawSun();
  drawClouds(basis.sin, basis.cos);
  drawSea();
  drawSeaGlints();
  drawIslands(basis.sin, basis.cos);
  drawPlane();
  drawHud();

  window.__sky.alt = Math.round(state.altitude);
  window.__sky.spd = Math.round(state.speed);
  window.__sky.hdg = Math.round(state.heading);
}

const input = shotMode ? null : createInput();
let last = performance.now();
let accumulator = 0;
let paintCount = 0;

if (shotMode) window.__shotReady = false;

function frame(now) {
  requestAnimationFrame(frame);
  if (shotMode) {
    draw();
    paintCount += 1;
    if (paintCount >= 2) window.__shotReady = true;
    return;
  }
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  accumulator += dt;
  while (accumulator >= STEP) {
    update(STEP, input.throttle(), input.turn());
    accumulator -= STEP;
  }
  draw();
}

statusLine.textContent = 'Sky Parcel is playing. Use W or S for throttle and A or D to turn.';
requestAnimationFrame(frame);
