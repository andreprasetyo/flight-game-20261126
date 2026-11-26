export const FIELD = { width: 1280, height: 720, horizonY: 300 };
export const STEP = 1 / 60;
export const DEFAULT_SEED = 20261126;

export const FLIGHT = {
  minSpeed: 85,
  maxSpeed: 210,
  cruiseSpeed: 138,
  throttleRate: 38,
  turnRate: 40,
  startHeading: 90,
  worldPerKnot: 1.15,
  startAltitude: 40,
  maxAltitude: 150,
  feetPerUnit: 60,
  stallSpeed: 104,
  climbPerKnot: 0.18,
  stallSink: 0.55,
  maxClimb: 11,
  maxSink: -18,
  bankAngle: 22,
  landingSpeed: 175,
  damageLimit: 100,
};

export const WORLD = {
  cameraBack: 60,
  cameraHeight: 30,
  focal: 900,
  islandCount: 140,
  cloudCount: 24,
  worldStartX: -3000,
  worldEndX: 28000,
  worldHalfZ: 7200,
  mainIslandMinX: 1600,
  mainIslandMaxX: 2500,
  runwayLength: 180,
  runwayWidth: 18,
  runwayElevation: 1.2,
  islandLandHeight: 1.4,
};

export const PALETTE = {
  nightSky: '#2d4667',
  skyMid: '#8a6c80',
  skyWarm: '#d98f63',
  skyGlow: '#f4bd7e',
  horizon: '#f8dca6',
  sun: '#fff0c6',
  sunCore: '#ffe4a3',
  seaFar: '#3b8490',
  seaNear: '#155a6b',
  seaDeep: '#0b3b4b',
  foam: '#b9d9cf',
  seaGlint: '#f6d69a',
  islandFar: '#6b6860',
  islandMid: '#75533c',
  islandNear: '#5b3f2d',
  islandSand: '#d9aa6b',
  islandGreen: '#5f6d46',
  sandLight: '#efd39a',
  sandDeep: '#c08a55',
  greenFar: '#6b7058',
  greenMid: '#5f7445',
  greenDeep: '#43543a',
  rock: '#8a6a4f',
  rockDark: '#5b3f2d',
  rockLight: '#a9825f',
  runway: '#4a4238',
  runwayLine: '#f7e8ca',
  warning: '#ffb066',
  danger: '#d94f3a',
  cloud: '#f8dfc0',
  cloudShade: '#d9a97e',
  cream: '#f7e8ca',
  creamDeep: '#e6cca5',
  brown: '#4a3224',
  brownSoft: '#7a5a41',
  orange: '#df7a3c',
  orangeDeep: '#bd5d2b',
  gold: '#f2c46d',
  white: '#fff8e8',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export function createRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
