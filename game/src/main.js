import { DEFAULT_SEED, FIELD, FLIGHT, FONT, PALETTE, STEP, WORLD } from './config.js';
import { createInput } from './input.js';
import { createTerrain } from './terrain.js';
import { createPlane, drawPlane, resetPlane, updatePlane } from './plane.js';

const params = new URLSearchParams(window.location.search);
const shotParam = params.get('shot');
const shotName = shotParam || 'play';
const shotMode = shotParam === 'start' || shotParam === 'play' || shotParam === 'end';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : DEFAULT_SEED;

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const ctx = canvas.getContext('2d');

const terrain = createTerrain(seed);
const plane = createPlane(terrain);

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function wrapHeading(value) {
  return ((value % 360) + 360) % 360;
}

function headingTo(fromX, fromZ, toX, toZ) {
  return wrapHeading((Math.atan2(toX - fromX, toZ - fromZ) * 180) / Math.PI);
}

function formatNumber(value) {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function placePlane(x, z, heading, altitude, speed) {
  plane.x = x;
  plane.z = z;
  plane.heading = wrapHeading(heading);
  plane.altitude = altitude;
  plane.speed = speed;
  plane.bank = 0;
  plane.verticalSpeed = 0;
  plane.damage = 0;
  plane.status = 'flying';
  plane.stall = false;
  plane.elapsed = 0;
  plane.distance = 0;
  plane.flash = 0;
  plane.touchdown = 0;
}

function prewarm(seconds) {
  const steps = Math.round(seconds / STEP);
  for (let index = 0; index < steps; index += 1) updatePlane(plane, STEP, null, terrain);
}

if (shotMode) {
  const main = terrain.mainIsland;
  if (shotName === 'start') {
    placePlane(main.x - 1050, main.z, 90, 46, 112);
    prewarm(1.2);
    plane.speed = 112;
  } else if (shotName === 'play') {
    placePlane(main.x - 720, main.z, 90, 40, 148);
    prewarm(1.0);
    plane.speed = 148;
  } else {
    const scenic = terrain.scenicIsland;
    const startX = scenic.x - 760;
    const startZ = scenic.z - 320;
    placePlane(startX, startZ, headingTo(startX, startZ, scenic.x, scenic.z), Math.max(34, scenic.peak * 0.42), 176);
    prewarm(1.4);
    plane.speed = 176;
  }
}

window.__sky = {
  status: 'playing',
  shot: shotName,
  seed,
  alt: Math.round(plane.altitude * FLIGHT.feetPerUnit),
  spd: Math.round(plane.speed),
  hdg: Math.round(plane.heading),
  damage: Math.round(plane.damage),
  stall: plane.stall,
  runwayAhead: terrain.runwayAhead(plane.x, plane.z, plane.heading) > 0,
};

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

function sunX() {
  return clamp(470 + (FLIGHT.startHeading - plane.heading) * 7, 120, 1160);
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

const HUD_CARDS = [
  { x: 348, y: 22, width: 184, height: 82, label: 'ALT' },
  { x: 548, y: 22, width: 184, height: 82, label: 'SPD' },
  { x: 748, y: 22, width: 184, height: 82, label: 'HDG' },
];

function drawHud() {
  const altitudeFeet = Math.round(plane.altitude * FLIGHT.feetPerUnit);
  const runwayForward = terrain.runwayAhead(plane.x, plane.z, plane.heading);
  const runwayText = runwayForward > 0 ? 'RWY 09 - AHEAD' : 'RWY 09 - PASSED';

  panel(32, 22, 218, 82, PALETTE.orange, PALETTE.brown, 16);
  label('SKY PARCEL', 50, 61, 21, PALETTE.white, 'left', '700');
  label('ISLAND AIR MAIL', 50, 82, 11, 'rgba(255, 248, 232, 0.84)', 'left', '600');

  panel(1030, 22, 218, 82, 'rgba(247, 232, 202, 0.94)', PALETTE.brown, 16);
  label('FLIGHT 07', 1048, 61, 19, PALETTE.brown, 'left', '700');
  label(runwayText, 1048, 82, 11, PALETTE.brownSoft, 'left', '600');

  const values = [
    `${formatNumber(altitudeFeet)} ft`,
    `${Math.round(plane.speed)} kt`,
    `${String(Math.round(plane.heading) % 360).padStart(3, '0')}°`,
  ];

  for (let index = 0; index < HUD_CARDS.length; index += 1) {
    const card = HUD_CARDS[index];
    panel(card.x, card.y, card.width, card.height, 'rgba(247, 232, 202, 0.94)', PALETTE.brown, 15);
    label(card.label, card.x + card.width / 2, card.y + 24, 13, PALETTE.brownSoft, 'center', '700');
    ctx.fillStyle = PALETTE.orange;
    ctx.fillRect(card.x + card.width / 2 - 18, card.y + 32, 36, 3);
    label(values[index], card.x + card.width / 2, card.y + 65, 26, PALETTE.brown, 'center', '700');
  }

  panel(32, 654, 360, 42, 'rgba(47, 33, 25, 0.64)', 'rgba(247, 232, 202, 0.34)', 12);
  label('W/S THROTTLE   A/D TURN   R RESTART', 50, 681, 13, PALETTE.cream, 'left', '600');

  panel(868, 654, 380, 42, 'rgba(47, 33, 25, 0.64)', 'rgba(247, 232, 202, 0.34)', 12);
  label('DAMAGE', 884, 681, 12, PALETTE.cream, 'left', '700');
  ctx.fillStyle = 'rgba(247, 232, 202, 0.18)';
  ctx.fillRect(948, 669, 90, 10);
  ctx.fillStyle = plane.damage > 60 ? PALETTE.danger : PALETTE.orange;
  ctx.fillRect(948, 669, 90 * clamp(plane.damage / FLIGHT.damageLimit, 0, 1), 10);
  label(`${Math.round(plane.damage)}%`, 1046, 681, 12, PALETTE.cream, 'left', '700');

  const statusText = plane.stall
    ? 'STALL'
    : plane.status === 'landed'
      ? 'LANDED'
      : plane.damage > 0
        ? 'DAMAGED'
        : 'CLEAR';
  const statusColor = plane.stall ? PALETTE.warning : plane.damage > 0 ? PALETTE.danger : PALETTE.gold;
  label(statusText, 1110, 681, 12, statusColor, 'left', '700');

  if (plane.stall || plane.flash > 0 || plane.touchdown > 0) {
    let text = 'TOUCHDOWN - RUNWAY 09';
    let fill = 'rgba(95, 116, 69, 0.94)';
    if (plane.stall) {
      text = 'STALL - ADD THROTTLE';
      fill = 'rgba(189, 93, 43, 0.94)';
    } else if (plane.flash > 0) {
      text = 'IMPACT - HULL DAMAGED';
      fill = 'rgba(217, 79, 58, 0.94)';
    }
    panel(FIELD.width / 2 - 170, 118, 340, 34, fill, PALETTE.cream, 12);
    label(text, FIELD.width / 2, 140, 14, PALETTE.white, 'center', '700');
  }

  if (plane.status === 'crashed') {
    panel(FIELD.width / 2 - 230, 196, 460, 116, 'rgba(47, 33, 25, 0.9)', PALETTE.orange, 18);
    label('AIRCRAFT LOST', FIELD.width / 2, 244, 28, PALETTE.cream, 'center', '700');
    label('Press R to restart the route', FIELD.width / 2, 278, 16, PALETTE.creamDeep, 'center', '600');
  }
}

function updateHook() {
  window.__sky.alt = Math.round(plane.altitude * FLIGHT.feetPerUnit);
  window.__sky.spd = Math.round(plane.speed);
  window.__sky.hdg = Math.round(plane.heading);
  window.__sky.damage = Math.round(plane.damage);
  window.__sky.stall = plane.stall;
  window.__sky.status = plane.status === 'crashed' ? 'crashed' : 'playing';
  window.__sky.runwayAhead = terrain.runwayAhead(plane.x, plane.z, plane.heading) > 0;
}

function draw() {
  const radians = (plane.heading * Math.PI) / 180;
  const camera = {
    x: plane.x,
    z: plane.z,
    altitude: plane.altitude + WORLD.cameraHeight,
    heading: plane.heading,
    sin: Math.sin(radians),
    cos: Math.cos(radians),
    sunX: sunX(),
  };

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, FIELD.width, FIELD.height);
  drawSky();
  drawSun();
  terrain.drawSea(ctx, camera, plane);
  terrain.draw(ctx, camera, plane);
  drawPlane(ctx, plane, plane.elapsed);
  drawHud();
  updateHook();
}

let statusClock = 0;

function update(dt, input) {
  if (input && input.consumeRestart()) {
    if (plane.status === 'crashed' || plane.status === 'landed') {
      resetPlane(plane, {
        x: 0,
        z: 0,
        altitude: FLIGHT.startAltitude,
        speed: FLIGHT.cruiseSpeed,
        heading: FLIGHT.startHeading,
      });
    }
  }

  updatePlane(plane, dt, input, terrain);

  statusClock += dt;
  if (statusClock >= 0.75) {
    statusClock = 0;
    const altitudeFeet = Math.round(plane.altitude * FLIGHT.feetPerUnit);
    const heading = String(Math.round(plane.heading) % 360).padStart(3, '0');
    statusLine.textContent = `Altitude ${formatNumber(altitudeFeet)} feet, speed ${Math.round(plane.speed)} knots, heading ${heading} degrees, damage ${Math.round(plane.damage)} percent.`;
  }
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
    update(STEP, input);
    accumulator -= STEP;
  }
  draw();
}

statusLine.textContent =
  'Sky Parcel is playing. Use W or S for throttle, A or D to turn, and R to restart after a landing or crash.';
requestAnimationFrame(frame);
