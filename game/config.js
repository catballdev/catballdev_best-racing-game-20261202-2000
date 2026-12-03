// Central configuration and tuned constants for NEON DRIFT.

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;
export const FIXED_DT = 1 / 60;
export const TOTAL_LAPS = 3;
export const DEFAULT_SEED = 1;
export const TARGET_LAP_MS = 11200;
export const TARGET_TOTAL_MS = TARGET_LAP_MS * TOTAL_LAPS;

export const TRACK_CONFIG = {
  halfWidth: 52,
  sampleCount: 360,
  checkpointCount: 5,
  kerbWidth: 7,
  wallBounce: 0.35,
  wallSpeedRetention: 0.78,
};

export const CAR_CONFIG = {
  length: 34,
  width: 18,
  maxSpeed: 208,
  boostMaxSpeed: 295,
  reverseMaxSpeed: 82,
  accel: 225,
  boostAccel: 440,
  brakeDecel: 340,
  coastDrag: 1.45,
  steerRate: 3.35,
  driftSteerRate: 4.1,
  gripLateralDamping: 15.0,
  driftLateralDamping: 3.85,
  driftForwardDrag: 0.22,
  minSteerSpeed: 18,
  minDriftSpeed: 72,
};

export const BOOST_CONFIG = {
  chargeRate: 1.05,
  minChargeToFire: 0.1,
  maxDuration: 1.45,
  minDuration: 0.42,
  speedToDisplayKmh: 1.12,
};

export const COUNTDOWN_CONFIG = {
  stepSeconds: 0.55,
  goHoldSeconds: 0.65,
};

export const COLORS = {
  bgDeep: '#060913',
  bgGrid: 'rgba(0, 240, 255, 0.055)',
  asphalt: '#111829',
  asphaltInner: '#151f35',
  asphaltStripe: 'rgba(220, 240, 255, 0.14)',
  railOuter: '#00f0ff',
  railInner: '#ff2e88',
  kerbA: '#ff2e88',
  kerbB: '#e8f6ff',
  checkpointLine: 'rgba(0, 240, 255, 0.28)',
  checkpointActive: '#38ff9c',
  carBody: '#ffd23f',
  carTrim: '#ff7b00',
  carCockpit: '#0b1326',
  carHeadlight: 'rgba(255, 246, 196, 0.24)',
  carTail: '#ff2e88',
  boostFlame: '#00f0ff',
  boostHot: '#ff9f1c',
  hudPanel: 'rgba(8, 13, 28, 0.80)',
  hudBorder: 'rgba(0, 240, 255, 0.38)',
  textPrimary: '#f2f8ff',
  textMuted: '#8ca4c8',
  accentCyan: '#00f0ff',
  accentMagenta: '#ff2e88',
  accentGold: '#ffd23f',
  accentGreen: '#38ff9c',
};
