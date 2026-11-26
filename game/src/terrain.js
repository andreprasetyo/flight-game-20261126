import { FIELD, PALETTE, WORLD, createRandom } from './config.js';

const TAU = Math.PI * 2;
const CLOUD_PUFFS = [
  [-0.3, 0.08, 0.38, 0.6],
  [-0.06, -0.12, 0.46, 0.88],
  [0.22, -0.02, 0.42, 0.74],
  [0.02, 0.16, 0.62, 0.56],
];

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function makeHumps(random, primaryOffset, primaryWidth) {
  const count = 2 + Math.floor(random() * 2);
  const humps = [];
  for (let index = 0; index < count; index += 1) {
    const primary = index === 0;
    humps.push({
      offset: primary ? primaryOffset : (random() * 2 - 1) * 0.46,
      width: primary ? primaryWidth : 0.18 + random() * 0.16,
      height: primary ? 0.94 + random() * 0.06 : 0.3 + random() * 0.3,
      lean: (random() * 2 - 1) * 0.1,
      tone: random(),
    });
  }
  humps.sort((a, b) => a.height - b.height);
  return humps;
}

function makeIsland(random, x, z, options = {}) {
  const radius = options.radius ?? 45 + random() * 145;
  const peak = options.peak ?? 12 + random() * 64;
  const peakX = options.peakX ?? x + (random() * 2 - 1) * radius * 0.22;
  const peakZ = options.peakZ ?? z + (random() * 2 - 1) * radius * 0.22;
  const peakRadius = options.peakRadius ?? radius * (0.38 + random() * 0.26);
  return {
    x,
    z,
    radius,
    peak,
    peakX,
    peakZ,
    peakRadius,
    tone: random(),
    green: random(),
    phase: random() * TAU,
    palms: random() < 0.55 ? 1 + Math.floor(random() * 3) : 0,
    humps: makeHumps(random, (peakX - x) / radius, (peakRadius / radius) * 0.7),
    runway: null,
  };
}

function makeMainIsland(random) {
  const x = WORLD.mainIslandMinX + random() * (WORLD.mainIslandMaxX - WORLD.mainIslandMinX);
  const z = (random() * 2 - 1) * 260;
  const radius = 235 + random() * 55;
  const peak = 68 + random() * 30;
  const peakX = x + radius * 0.32;
  const peakZ = z + (random() * 2 - 1) * radius * 0.16;
  const peakRadius = radius * 0.62;
  const island = makeIsland(random, x, z, { radius, peak, peakX, peakZ, peakRadius });
  island.isMain = true;
  island.palms = 5 + Math.floor(random() * 4);
  island.runway = {
    x: x - radius * 0.4,
    z,
    length: WORLD.runwayLength,
    width: WORLD.runwayWidth,
    heading: 90,
    elevation: WORLD.runwayElevation,
  };
  return island;
}

function makeCloud(random, x, z) {
  return {
    x,
    z,
    altitude: 112 + random() * 132,
    width: 210 + random() * 380,
    height: 40 + random() * 62,
    shade: random(),
    phase: random() * TAU,
    drift: 8 + random() * 18,
  };
}

function makeGlints(random) {
  const glints = [];
  for (let index = 0; index < 120; index += 1) {
    glints.push({
      u: random(),
      v: random(),
      length: 8 + random() * 42,
      alpha: 0.05 + random() * 0.16,
      speed: 8 + random() * 30,
    });
  }
  return glints;
}

function generateIslands(random, mainIsland) {
  const islands = [mainIsland];
  const target = WORLD.islandCount;
  let attempts = 0;

  while (islands.length < target && attempts < target * 30) {
    attempts += 1;
    const x = WORLD.worldStartX + random() * (WORLD.worldEndX - WORLD.worldStartX);
    const z = (random() * 2 - 1) * WORLD.worldHalfZ;
    const radius = 45 + random() * 145;
    const peak = 12 + random() * 64;

    if (Math.hypot(x, z) < 430 + radius) continue;
    if (x > mainIsland.x - 1900 && x < mainIsland.x + 520 && Math.abs(z - mainIsland.z) < 360) continue;
    if (Math.hypot(x - mainIsland.x, z - mainIsland.z) < mainIsland.radius + radius + 130) continue;

    let crowded = false;
    for (const other of islands) {
      if (Math.hypot(x - other.x, z - other.z) < (radius + other.radius) * 0.62) {
        crowded = true;
        break;
      }
    }
    if (crowded) continue;

    islands.push(makeIsland(random, x, z, { radius, peak }));
  }

  return islands;
}

function generateClouds(random, mainIsland) {
  const clouds = [];
  for (let index = 0; index < WORLD.cloudCount; index += 1) {
    const x = -2200 + random() * (WORLD.worldEndX + 2200);
    const z = (random() * 2 - 1) * WORLD.worldHalfZ;
    clouds.push(makeCloud(random, x, z));
  }
  clouds.push(makeCloud(random, mainIsland.x - 950, mainIsland.z - 900));
  clouds.push(makeCloud(random, mainIsland.x + 780, mainIsland.z + 1150));
  return clouds;
}

function pickScenicIsland(islands, mainIsland) {
  let best = null;
  for (const island of islands) {
    if (island === mainIsland) continue;
    const inRange =
      island.x > mainIsland.x + 900 &&
      island.x < mainIsland.x + 6500 &&
      Math.abs(island.z - mainIsland.z) < 3000;
    if (!inRange) continue;
    if (!best || island.peak > best.peak) best = island;
  }
  if (best) return best;
  for (const island of islands) {
    if (island === mainIsland) continue;
    if (!best || island.peak > best.peak) best = island;
  }
  return best ?? mainIsland;
}

function project(camera, x, z, altitude) {
  const dx = x - camera.x;
  const dz = z - camera.z;
  const forward = dx * camera.sin + dz * camera.cos;
  const right = dx * camera.cos - dz * camera.sin;
  const depth = forward + WORLD.cameraBack;
  if (depth < 6) return null;
  const scale = WORLD.focal / depth;
  return {
    x: FIELD.width / 2 + right * scale,
    y: FIELD.horizonY + (camera.altitude - altitude) * scale,
    depth,
    scale,
  };
}

function runwayLocal(runway, x, z) {
  const radians = (runway.heading * Math.PI) / 180;
  const sin = Math.sin(radians);
  const cos = Math.cos(radians);
  const dx = x - runway.x;
  const dz = z - runway.z;
  return {
    along: dx * sin + dz * cos,
    across: dx * cos - dz * sin,
  };
}

function fillQuad(ctx, points, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let index = 1; index < points.length; index += 1) ctx.lineTo(points[index].x, points[index].y);
  ctx.closePath();
  ctx.fill();
}

function drawHill(ctx, cx, baseY, halfWidth, height, colors, lean) {
  if (halfWidth < 1 || height < 1) return;

  ctx.fillStyle = colors.green;
  ctx.beginPath();
  ctx.moveTo(cx - halfWidth, baseY);
  ctx.bezierCurveTo(
    cx - halfWidth * 0.72,
    baseY - height * 0.36,
    cx - halfWidth * 0.36,
    baseY - height * 0.9,
    cx + lean * halfWidth,
    baseY - height,
  );
  ctx.bezierCurveTo(
    cx + halfWidth * 0.4,
    baseY - height * 0.86,
    cx + halfWidth * 0.76,
    baseY - height * 0.34,
    cx + halfWidth,
    baseY,
  );
  ctx.closePath();
  ctx.fill();

  const capBase = baseY - height * 0.46;
  const capHalf = halfWidth * 0.54;
  ctx.fillStyle = colors.brown;
  ctx.beginPath();
  ctx.moveTo(cx - capHalf, capBase);
  ctx.bezierCurveTo(
    cx - capHalf * 0.7,
    baseY - height * 0.7,
    cx - halfWidth * 0.26,
    baseY - height * 0.94,
    cx + lean * halfWidth,
    baseY - height,
  );
  ctx.bezierCurveTo(
    cx + halfWidth * 0.28,
    baseY - height * 0.9,
    cx + capHalf * 0.7,
    baseY - height * 0.68,
    cx + capHalf,
    capBase,
  );
  ctx.closePath();
  ctx.fill();

  const peakBase = baseY - height * 0.77;
  const peakHalf = halfWidth * 0.24;
  ctx.fillStyle = colors.rock;
  ctx.beginPath();
  ctx.moveTo(cx - peakHalf, peakBase);
  ctx.quadraticCurveTo(cx - peakHalf * 0.4, baseY - height * 0.93, cx + lean * halfWidth, baseY - height);
  ctx.quadraticCurveTo(cx + peakHalf * 0.4, baseY - height * 0.9, cx + peakHalf, peakBase);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = colors.highlight;
  ctx.lineWidth = Math.max(0.6, halfWidth * 0.018);
  ctx.beginPath();
  ctx.moveTo(cx - halfWidth * 0.82, baseY - height * 0.04);
  ctx.quadraticCurveTo(cx - halfWidth * 0.5, baseY - height * 0.5, cx + lean * halfWidth - halfWidth * 0.06, baseY - height * 0.94);
  ctx.stroke();
}

function drawPalm(ctx, x, baseY, height, scale, phase) {
  const topX = x - 4 * scale + Math.sin(phase) * 3 * scale;
  const topY = baseY - height;
  ctx.strokeStyle = PALETTE.brown;
  ctx.lineWidth = Math.max(1, 2.1 * scale);
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.quadraticCurveTo(x - 2 * scale, baseY - height * 0.5, topX, topY);
  ctx.stroke();

  ctx.strokeStyle = PALETTE.islandGreen;
  ctx.lineWidth = Math.max(1, 1.7 * scale);
  for (let leaf = 0; leaf < 4; leaf += 1) {
    const angle = -Math.PI * 0.9 + leaf * Math.PI * 0.32 + phase;
    const lx = topX + Math.cos(angle) * height * 0.42;
    const ly = topY + Math.sin(angle) * height * 0.22;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo((topX + lx) / 2, ly - height * 0.12, lx, ly);
    ctx.stroke();
  }
}

function drawRunway(ctx, island, base, camera) {
  const runway = island.runway;
  if (!runway) return;

  const radians = (runway.heading * Math.PI) / 180;
  const sin = Math.sin(radians);
  const cos = Math.cos(radians);
  const elevation = runway.elevation;

  function point(along, across, altitude) {
    return project(
      camera,
      runway.x + sin * along + cos * across,
      runway.z + cos * along - sin * across,
      altitude,
    );
  }

  const apron = [
    point(-runway.length / 2 - 18, -runway.width / 2 - 10, elevation - 0.2),
    point(runway.length / 2 + 18, -runway.width / 2 - 10, elevation - 0.2),
    point(runway.length / 2 + 18, runway.width / 2 + 10, elevation - 0.2),
    point(-runway.length / 2 - 18, runway.width / 2 + 10, elevation - 0.2),
  ];
  const strip = [
    point(-runway.length / 2, -runway.width / 2, elevation),
    point(runway.length / 2, -runway.width / 2, elevation),
    point(runway.length / 2, runway.width / 2, elevation),
    point(-runway.length / 2, runway.width / 2, elevation),
  ];

  for (const corner of [...apron, ...strip]) {
    if (!corner || corner.depth < 28) return;
  }

  fillQuad(ctx, apron, 'rgba(230, 204, 165, 0.9)');
  fillQuad(ctx, strip, PALETTE.runway);

  const inset = runway.width / 2 - 2.2;
  for (const side of [-1, 1]) {
    const edge = [
      point(-runway.length / 2 + 3, side * inset - 0.7, elevation + 0.05),
      point(runway.length / 2 - 3, side * inset - 0.7, elevation + 0.05),
      point(runway.length / 2 - 3, side * inset + 0.7, elevation + 0.05),
      point(-runway.length / 2 + 3, side * inset + 0.7, elevation + 0.05),
    ];
    if (edge.every(Boolean)) fillQuad(ctx, edge, PALETTE.runwayLine);
  }

  const dashCount = 7;
  for (let index = 0; index < dashCount; index += 1) {
    const along = -runway.length / 2 + 18 + (index * (runway.length - 36)) / (dashCount - 1);
    const dash = [
      point(along - 5, -0.8, elevation + 0.06),
      point(along + 5, -0.8, elevation + 0.06),
      point(along + 5, 0.8, elevation + 0.06),
      point(along - 5, 0.8, elevation + 0.06),
    ];
    if (dash.every(Boolean)) fillQuad(ctx, dash, PALETTE.runwayLine);
  }

  for (let index = 0; index < 4; index += 1) {
    const across = -runway.width / 2 + 3.4 + (index * (runway.width - 6.8)) / 3;
    const bar = [
      point(-runway.length / 2 + 5, across - 0.9, elevation + 0.07),
      point(-runway.length / 2 + 13, across - 0.9, elevation + 0.07),
      point(-runway.length / 2 + 13, across + 0.9, elevation + 0.07),
      point(-runway.length / 2 + 5, across + 0.9, elevation + 0.07),
    ];
    if (bar.every(Boolean)) fillQuad(ctx, bar, PALETTE.runwayLine);
  }

  const lightRadius = Math.max(1, 1.5 * base.scale);
  for (const side of [-1, 1]) {
    for (let index = 0; index < 6; index += 1) {
      const along = -runway.length / 2 + 12 + (index * (runway.length - 24)) / 5;
      const light = point(along, side * (runway.width / 2 + 1.2), elevation + 0.2);
      if (!light) continue;
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(light.x, light.y, lightRadius, 0, TAU);
      ctx.fill();
    }
  }
}

function drawIsland(ctx, island, base, camera, plane) {
  const width = island.radius * 2 * base.scale;
  if (width < 2) return;

  const peakHeight = island.peak * base.scale;
  const sandRy = Math.max(2, island.radius * base.scale * 0.26);
  const far = clamp((base.depth - 320) / 18000, 0, 1);
  const alpha = clamp(1.08 - far * 0.6, 0.4, 1);

  ctx.save();
  ctx.globalAlpha = alpha;

  ctx.fillStyle = `rgba(8, 44, 54, ${(0.22 * (1 - far)).toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(base.x, base.y + sandRy * 0.18, width * 0.46, Math.max(2, sandRy * 0.44), 0, 0, TAU);
  ctx.fill();

  ctx.fillStyle = `rgba(185, 217, 207, ${(0.26 * (1 - far * 0.5)).toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(base.x, base.y + sandRy * 0.04, width * 0.52, Math.max(2, sandRy * 0.58), 0, 0, TAU);
  ctx.fill();

  const sand = far > 0.62 ? '#c9a87a' : far > 0.3 ? PALETTE.islandSand : PALETTE.sandLight;
  ctx.fillStyle = sand;
  ctx.beginPath();
  ctx.ellipse(base.x, base.y, width * 0.48, sandRy, 0, 0, TAU);
  ctx.fill();

  const land = far > 0.62 ? PALETTE.greenFar : island.green > 0.55 ? PALETTE.greenMid : PALETTE.greenDeep;
  ctx.fillStyle = land;
  ctx.beginPath();
  ctx.ellipse(base.x, base.y - sandRy * 0.04, width * 0.4, sandRy * 0.76, 0, 0, TAU);
  ctx.fill();

  const colors =
    far > 0.55
      ? {
          green: PALETTE.greenFar,
          brown: '#6f6a60',
          rock: '#7a756a',
          highlight: 'rgba(255, 240, 200, 0.08)',
        }
      : {
          green: island.tone > 0.5 ? PALETTE.greenMid : '#6b7d4a',
          brown: PALETTE.islandMid,
          rock: PALETTE.rock,
          highlight: 'rgba(255, 240, 200, 0.16)',
        };

  const hillBase = base.y - sandRy * 0.18;
  for (const hump of island.humps) {
    const cx = base.x + hump.offset * island.radius * base.scale;
    const halfWidth = hump.width * island.radius * base.scale;
    const height = hump.height * peakHeight;
    drawHill(ctx, cx, hillBase, halfWidth, height, colors, hump.lean);
  }

  if (island.palms > 0 && base.depth < 1500 && width > 58) {
    for (let palm = 0; palm < island.palms; palm += 1) {
      const side = palm % 2 === 0 ? -1 : 1;
      const px = base.x + side * width * (0.27 + (palm % 3) * 0.055) + Math.sin(island.phase + palm) * width * 0.03;
      const palmHeight = Math.max(8, Math.min(peakHeight * 0.48, 64 * base.scale));
      drawPalm(ctx, px, base.y - sandRy * 0.06, palmHeight, base.scale, island.phase + palm * 1.7);
    }
  }

  if (island.runway) drawRunway(ctx, island, base, camera);

  ctx.restore();
}

function drawCloud(ctx, cloud, base, plane) {
  const width = cloud.width * base.scale;
  const height = cloud.height * base.scale;
  if (width < 4) return;
  const fade = clamp(0.92 - base.depth / 24000, 0.28, 0.88);
  const sway = Math.sin(plane.elapsed * 0.6 + cloud.phase) * height * 0.03;

  ctx.fillStyle = `rgba(217, 169, 126, ${(fade * 0.48).toFixed(3)})`;
  for (const puff of CLOUD_PUFFS) {
    ctx.beginPath();
    ctx.ellipse(
      base.x + puff[0] * width,
      base.y + puff[1] * height + height * 0.14 + sway,
      Math.max(1, puff[2] * width),
      Math.max(1, puff[3] * height * 0.72),
      0,
      0,
      TAU,
    );
    ctx.fill();
  }

  ctx.fillStyle = `rgba(248, 223, 192, ${fade.toFixed(3)})`;
  for (const puff of CLOUD_PUFFS) {
    ctx.beginPath();
    ctx.ellipse(
      base.x + puff[0] * width,
      base.y + puff[1] * height + sway,
      Math.max(1, puff[2] * width),
      Math.max(1, puff[3] * height * 0.7),
      0,
      0,
      TAU,
    );
    ctx.fill();
  }
}

function drawHaze(ctx) {
  const haze = ctx.createLinearGradient(0, FIELD.horizonY - 90, 0, FIELD.horizonY + 130);
  haze.addColorStop(0, 'rgba(248, 220, 166, 0)');
  haze.addColorStop(0.48, 'rgba(248, 220, 166, 0.34)');
  haze.addColorStop(1, 'rgba(248, 220, 166, 0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, FIELD.horizonY - 90, FIELD.width, 220);
}

export function createTerrain(seed) {
  const random = createRandom((seed ^ 0x9e3779b9) >>> 0);
  const mainIsland = makeMainIsland(random);
  const islands = generateIslands(random, mainIsland);
  const clouds = generateClouds(random, mainIsland);
  const glints = makeGlints(random);
  const scenicIsland = pickScenicIsland(islands, mainIsland);

  function heightAt(x, z) {
    let height = 0;
    for (const island of islands) {
      const dx = x - island.x;
      const dz = z - island.z;
      const reach = island.radius * 1.05;
      if (dx * dx + dz * dz > reach * reach) continue;

      if (island.runway) {
        const local = runwayLocal(island.runway, x, z);
        if (
          Math.abs(local.along) <= island.runway.length / 2 + 2 &&
          Math.abs(local.across) <= island.runway.width / 2 + 2
        ) {
          if (island.runway.elevation > height) height = island.runway.elevation;
          continue;
        }
      }

      if (WORLD.islandLandHeight > height) height = WORLD.islandLandHeight;

      const pdx = x - island.peakX;
      const pdz = z - island.peakZ;
      const peakRadius = island.peakRadius;
      if (pdx * pdx + pdz * pdz < peakRadius * peakRadius) {
        const t = 1 - Math.sqrt(pdx * pdx + pdz * pdz) / peakRadius;
        const mountain = island.peak * Math.pow(t, 1.35);
        if (mountain > height) height = mountain;
      }
    }
    return height;
  }

  function isOnRunway(x, z) {
    const runway = mainIsland.runway;
    if (!runway) return false;
    const local = runwayLocal(runway, x, z);
    return Math.abs(local.along) <= runway.length / 2 && Math.abs(local.across) <= runway.width / 2;
  }

  function runwayAhead(x, z, heading) {
    const runway = mainIsland.runway;
    if (!runway) return 0;
    const dx = runway.x - x;
    const dz = runway.z - z;
    const radians = (heading * Math.PI) / 180;
    const forward = dx * Math.sin(radians) + dz * Math.cos(radians);
    return forward > 0 ? forward : 0;
  }

  function drawSea(ctx, camera, plane) {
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

    const reflection = ctx.createLinearGradient(0, top, 0, FIELD.height);
    reflection.addColorStop(0, 'rgba(255, 231, 174, 0.5)');
    reflection.addColorStop(0.28, 'rgba(242, 196, 109, 0.2)');
    reflection.addColorStop(1, 'rgba(242, 196, 109, 0)');
    ctx.fillStyle = reflection;
    ctx.beginPath();
    ctx.moveTo(camera.sunX - 30, top);
    ctx.lineTo(camera.sunX + 30, top);
    ctx.lineTo(camera.sunX + 195, FIELD.height);
    ctx.lineTo(camera.sunX - 195, FIELD.height);
    ctx.closePath();
    ctx.fill();

    const baseDepth = Math.max(70, (camera.altitude * WORLD.focal) / (FIELD.height - top + 40));
    const phase = (plane.distance * 0.035 + plane.elapsed * 0.35) % 1;
    const count = 30;
    for (let index = 0; index < count; index += 1) {
      const t = (index + 1 - phase) / count;
      if (t <= 0 || t >= 1) continue;
      const depth = baseDepth * Math.pow(55, t);
      const y = top + (camera.altitude * WORLD.focal) / depth;
      if (y < top + 2 || y > FIELD.height + 24) continue;
      const near = 1 - t;
      ctx.strokeStyle = `rgba(185, 217, 207, ${(0.035 + near * 0.15).toFixed(3)})`;
      ctx.lineWidth = 1 + near * 2.2;
      ctx.beginPath();
      for (let px = 0; px <= FIELD.width; px += 40) {
        const wave =
          Math.sin(px * 0.011 + plane.elapsed * (0.7 + near * 1.6) + index * 0.9 + plane.heading * 0.01) *
          (0.8 + near * 4.5);
        const py = y + wave;
        if (px === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top, FIELD.width, FIELD.height - top);
    ctx.clip();
    const span = FIELD.height - top;
    for (const glint of glints) {
      const y = top + 10 + Math.pow(glint.v, 1.6) * (span - 12);
      const x = (glint.u * FIELD.width + plane.elapsed * glint.speed + plane.heading * 0.25) % FIELD.width;
      const length = glint.length * (0.35 + glint.v * 1.5);
      const alpha = glint.alpha * (0.4 + glint.v * 0.9);
      ctx.fillStyle = `rgba(255, 235, 190, ${alpha.toFixed(3)})`;
      ctx.fillRect(x, y, length, Math.max(1, 1.5 + glint.v * 2.5));
    }
    ctx.restore();
  }

  function draw(ctx, camera, plane) {
    const features = [];

    for (const island of islands) {
      const base = project(camera, island.x, island.z, 0);
      if (!base || base.depth < 30 || base.depth > 24000) continue;
      const width = island.radius * 2 * base.scale;
      if (base.x + width < -220 || base.x - width > FIELD.width + 220) continue;
      const height = island.peak * base.scale;
      if (base.y + height < FIELD.horizonY - 260 || base.y - height > FIELD.height + 220) continue;
      features.push({ kind: 'island', depth: base.depth, base, object: island });
    }

    for (const cloud of clouds) {
      const drift = Math.sin(plane.elapsed * 0.07 + cloud.phase) * cloud.drift;
      const base = project(camera, cloud.x + drift, cloud.z, cloud.altitude);
      if (!base || base.depth < 120 || base.depth > 26000) continue;
      const width = cloud.width * base.scale;
      if (base.x + width < -260 || base.x - width > FIELD.width + 260) continue;
      const height = cloud.height * base.scale;
      if (base.y + height < -120 || base.y - height > FIELD.height + 160) continue;
      features.push({ kind: 'cloud', depth: base.depth, base, object: cloud });
    }

    features.sort((a, b) => b.depth - a.depth);
    for (const feature of features) {
      if (feature.kind === 'island') drawIsland(ctx, feature.object, feature.base, camera, plane);
      else drawCloud(ctx, feature.object, feature.base, plane);
    }

    drawHaze(ctx);
  }

  return {
    islands,
    clouds,
    mainIsland,
    scenicIsland,
    heightAt,
    isOnRunway,
    runwayAhead,
    drawSea,
    draw,
  };
}
