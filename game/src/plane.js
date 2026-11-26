import { FIELD, FLIGHT, PALETTE } from './config.js';

const TAU = Math.PI * 2;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function wrapHeading(value) {
  return ((value % 360) + 360) % 360;
}

export function createPlane(terrain, options = {}) {
  return {
    x: options.x ?? 0,
    z: options.z ?? 0,
    altitude: options.altitude ?? FLIGHT.startAltitude,
    speed: options.speed ?? FLIGHT.cruiseSpeed,
    heading: options.heading ?? FLIGHT.startHeading,
    bank: 0,
    throttle: 0,
    turn: 0,
    verticalSpeed: 0,
    damage: 0,
    status: 'flying',
    stall: false,
    elapsed: 0,
    distance: 0,
    flash: 0,
    touchdown: 0,
  };
}

export function resetPlane(plane, options = {}) {
  plane.x = options.x ?? 0;
  plane.z = options.z ?? 0;
  plane.altitude = options.altitude ?? FLIGHT.startAltitude;
  plane.speed = options.speed ?? FLIGHT.cruiseSpeed;
  plane.heading = options.heading ?? FLIGHT.startHeading;
  plane.bank = 0;
  plane.throttle = 0;
  plane.turn = 0;
  plane.verticalSpeed = 0;
  plane.damage = 0;
  plane.status = 'flying';
  plane.stall = false;
  plane.elapsed = 0;
  plane.distance = 0;
  plane.flash = 0;
  plane.touchdown = 0;
}

export function updatePlane(plane, dt, input, terrain) {
  plane.elapsed += dt;
  plane.flash = Math.max(0, plane.flash - dt);
  plane.touchdown = Math.max(0, plane.touchdown - dt);

  if (plane.status === 'crashed') {
    plane.speed = Math.max(0, plane.speed - FLIGHT.throttleRate * 1.6 * dt);
    plane.stall = false;
    return;
  }

  const throttle = input ? input.throttle() : 0;
  const turn = input ? input.turn() : 0;
  plane.throttle = throttle;
  plane.turn = turn;

  if (plane.status === 'landed') {
    plane.stall = false;
    plane.verticalSpeed = 0;
    plane.altitude = terrain.heightAt(plane.x, plane.z) + 0.9;
    plane.speed = clamp(
      plane.speed + throttle * FLIGHT.throttleRate * 1.1 * dt - dt * 22,
      18,
      FLIGHT.maxSpeed,
    );
    plane.bank += (0 - plane.bank) * Math.min(1, dt * 4.8);
    plane.heading = wrapHeading(plane.heading + turn * FLIGHT.turnRate * 0.25 * dt);
    if (throttle > 0 && plane.speed > FLIGHT.minSpeed + 12) {
      plane.status = 'flying';
      plane.verticalSpeed = 5.5;
      plane.altitude += 2.4;
      plane.touchdown = 0;
    }
  } else {
    if (throttle !== 0) {
      plane.speed += throttle * FLIGHT.throttleRate * dt;
    } else {
      plane.speed += (FLIGHT.cruiseSpeed - plane.speed) * Math.min(1, dt * 0.45);
    }
    plane.speed = clamp(plane.speed, FLIGHT.minSpeed, FLIGHT.maxSpeed);

    const authority = 0.55 + 0.45 * clamp(plane.speed / FLIGHT.maxSpeed, 0, 1);
    plane.heading = wrapHeading(plane.heading + turn * FLIGHT.turnRate * authority * dt);

    const targetBank = turn * FLIGHT.bankAngle + (plane.stall ? Math.sin(plane.elapsed * 2.4) * 3 : 0);
    plane.bank += (targetBank - plane.bank) * Math.min(1, dt * 4.8);

    plane.stall = plane.speed < FLIGHT.stallSpeed;
    const speedDelta = plane.speed - FLIGHT.cruiseSpeed;
    let climb = clamp(speedDelta * FLIGHT.climbPerKnot, FLIGHT.maxSink * 0.5, FLIGHT.maxClimb);
    if (plane.stall) climb -= (FLIGHT.stallSpeed - plane.speed) * FLIGHT.stallSink;
    climb = clamp(climb, FLIGHT.maxSink, FLIGHT.maxClimb);

    plane.verticalSpeed += (climb - plane.verticalSpeed) * Math.min(1, dt * 2.6);
    plane.altitude += plane.verticalSpeed * dt;
  }

  if (plane.altitude > FLIGHT.maxAltitude) {
    plane.altitude = FLIGHT.maxAltitude;
    plane.verticalSpeed = Math.min(0, plane.verticalSpeed);
  }
  if (plane.altitude < 0) plane.altitude = 0;

  const advance = plane.speed * FLIGHT.worldPerKnot * dt;
  const radians = (plane.heading * Math.PI) / 180;
  plane.x += Math.sin(radians) * advance;
  plane.z += Math.cos(radians) * advance;
  plane.distance += advance;

  const ground = terrain.heightAt(plane.x, plane.z);
  const onRunway = terrain.isOnRunway(plane.x, plane.z);
  const groundClearance = 1.6;

  if (plane.status === 'landed') {
    if (!onRunway) {
      plane.status = 'flying';
      plane.verticalSpeed = 1.5;
    }
  } else if (
    onRunway &&
    plane.altitude <= ground + 2.6 &&
    plane.verticalSpeed > -10 &&
    plane.speed < FLIGHT.landingSpeed
  ) {
    plane.status = 'landed';
    plane.altitude = ground + 0.9;
    plane.verticalSpeed = 0;
    plane.bank *= 0.82;
    plane.touchdown = 2.2;
  } else if (plane.altitude <= ground + groundClearance) {
    const impact = Math.max(1.5, -plane.verticalSpeed * 0.9 + plane.speed * 0.06);
    plane.damage = Math.min(FLIGHT.damageLimit, plane.damage + impact * 2.4);
    plane.flash = 0.9;
    plane.status = plane.damage >= FLIGHT.damageLimit ? 'crashed' : 'damaged';
    if (plane.status === 'crashed') {
      plane.speed = 0;
      plane.verticalSpeed = 0;
      plane.altitude = ground + groundClearance;
      plane.bank = 0;
      plane.stall = false;
    } else {
      plane.altitude = ground + groundClearance + 5.5;
      plane.verticalSpeed = 4.2;
      plane.speed = Math.max(FLIGHT.minSpeed, plane.speed * 0.58);
      plane.bank = 0;
    }
  } else if (plane.status === 'damaged' && plane.altitude > ground + 22) {
    plane.status = 'flying';
  }
}

function drawSmoke(ctx, plane, time) {
  if (plane.damage <= 0) return;
  const amount = Math.min(1, plane.damage / FLIGHT.damageLimit);
  for (let index = 0; index < 4; index += 1) {
    const t = (time * 0.9 + index * 0.25) % 1;
    const x = -38 - t * 54 + Math.sin(time * 3 + index) * 10;
    const y = -66 - t * 86;
    const radius = 6 + t * 22;
    ctx.fillStyle = `rgba(60, 48, 42, ${((1 - t) * 0.35 * amount).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.fill();
  }
}

function drawPropeller(ctx, plane, time) {
  const alpha = 0.34 + Math.min(0.22, plane.speed / FLIGHT.maxSpeed * 0.2) + Math.sin(time * 36) * 0.05;
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0.2, 0.66);
  ctx.fillStyle = PALETTE.cream;
  ctx.beginPath();
  ctx.ellipse(0, -88, 64, 10, 0, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 0.88;
  ctx.fillStyle = PALETTE.brownSoft;
  ctx.beginPath();
  ctx.ellipse(0, -88, 8, 8, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawWings(ctx) {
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

function drawFloats(ctx) {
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

function drawFuselage(ctx) {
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
  ctx.ellipse(0, -34, 15, 21, 0, 0, TAU);
  ctx.fill();

  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.ellipse(0, -34, 8, 12, 0, 0, TAU);
  ctx.fill();
}

function drawTail(ctx) {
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

function drawFin(ctx) {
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

function drawLights(ctx) {
  ctx.save();
  ctx.shadowBlur = 10;
  ctx.shadowColor = PALETTE.danger;
  ctx.fillStyle = PALETTE.danger;
  ctx.beginPath();
  ctx.arc(-202, -5, 4, 0, TAU);
  ctx.fill();
  ctx.shadowColor = '#7bd18a';
  ctx.fillStyle = '#7bd18a';
  ctx.beginPath();
  ctx.arc(202, -5, 4, 0, TAU);
  ctx.fill();
  ctx.restore();
}

export function drawPlane(ctx, plane, time) {
  const stallShake = plane.stall ? Math.sin(time * 24) * 1.4 : 0;
  const bob = Math.sin(time * 2.1) * 2.2 + (plane.stall ? Math.sin(time * 17) * 1.2 : 0);
  const pitch = clamp(-plane.verticalSpeed * 0.45, -5, 5);

  ctx.save();
  ctx.translate(FIELD.width / 2 + plane.bank * 0.8 + stallShake, 535 + bob + pitch);
  ctx.rotate((plane.bank * Math.PI) / 180);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  drawSmoke(ctx, plane, time);
  drawPropeller(ctx, plane, time);
  drawWings(ctx);
  drawFloats(ctx);
  drawFuselage(ctx);
  drawTail(ctx);
  drawFin(ctx);
  drawLights(ctx);

  ctx.restore();
}
