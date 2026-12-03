// Deterministic frozen screenshot states for ?shot=start|play|end&seed=1.

import { CAR_CONFIG, COLORS, TOTAL_LAPS } from './config.js';
import { addFloatingText, addRibbonPoint, addSkidSegment } from './particles.js';
import { getSampleAtProgress } from './track.js';

export function parseShotParams() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const rawSeed = Number(params.get('seed'));
  const seed = Number.isInteger(rawSeed) && rawSeed > 0 ? rawSeed : 1;
  return {
    shot: shot === 'start' || shot === 'play' || shot === 'end' ? shot : null,
    seed,
  };
}

function populateDriftScene(state) {
  const { car, track, fx } = state;
  state.phase = 'racing';
  state.goBannerTimer = 0;

  // Position car mid-drift sweeping around the dramatic top-right hairpin (s ≈ 0.34).
  const sNow = 0.345;
  const pt = getSampleAtProgress(track, sNow);
  const heading = Math.atan2(pt.ty, pt.tx) - 0.38; // Nose tucked cleanly toward the inner apex.

  car.x = pt.x + pt.nx * 8;
  car.y = pt.y + pt.ny * 8;
  car.angle = heading;
  car.vx = pt.tx * 176;
  car.vy = pt.ty * 176;
  car.speed = Math.hypot(car.vx, car.vy);
  car.forwardSpeed = 170;
  car.lateralSpeed = 42;
  car.slipAngle = 0.25;
  car.isDrifting = true;
  car.driftDirection = -1;
  car.driftCharge = 0.68;
  car.throttle = 1;
  car.lap = 2;
  car.nextCheckpoint = 3;
  car.checkpointsCleared = 2;
  car.lapTimes = [11480];
  car.bestLapMs = 11480;
  car.currentLapMs = 4320;
  car.totalTimeMs = 15800;
  car.progress = sNow;
  car.prevProgress = sNow - 0.01;

  // Lay down realistic twin tire skid marks along the hairpin entry.
  const tireSep = CAR_CONFIG.width * 0.42;
  for (let i = 0; i < 24; i++) {
    const sA = sNow - 0.06 + i * 0.0024;
    const sB = sA + 0.0024;
    const pA = getSampleAtProgress(track, sA);
    const pB = getSampleAtProgress(track, sB);
    const offsetA = 8 - Math.sin((i / 24) * Math.PI) * 14;
    const offsetB = 8 - Math.sin(((i + 1) / 24) * Math.PI) * 14;
    addSkidSegment(
      fx,
      pA.x + pA.nx * (offsetA + tireSep),
      pA.y + pA.ny * (offsetA + tireSep),
      pB.x + pB.nx * (offsetB + tireSep),
      pB.y + pB.ny * (offsetB + tireSep),
      'rgba(8, 12, 22, 0.85)',
      3.4,
    );
    addSkidSegment(
      fx,
      pA.x + pA.nx * (offsetA - tireSep),
      pA.y + pA.ny * (offsetA - tireSep),
      pB.x + pB.nx * (offsetB - tireSep),
      pB.y + pB.ny * (offsetB - tireSep),
      'rgba(8, 12, 22, 0.85)',
      3.4,
    );
  }

  // Deterministic drift smoke puffs & charge sparks behind the rear wheels.
  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  const rearX = car.x - nfx * (CAR_CONFIG.length * 0.48);
  const rearY = car.y - nfy * (CAR_CONFIG.length * 0.48);

  for (let i = 0; i < 12; i++) {
    const t = i / 12;
    fx.particles.push({
      kind: 'smoke',
      x: rearX - pt.tx * i * 6 + ((i % 3) - 1) * 5,
      y: rearY - pt.ty * i * 6 + (((i + 1) % 3) - 1) * 5,
      vx: 0,
      vy: 0,
      radius: 5 + t * 9,
      grow: 0,
      life: 0.45 * (1 - t * 0.6),
      maxLife: 0.45,
      color: i < 4 ? COLORS.accentGold : '#c3d9ef',
      alpha: 0.55,
    });
  }
  for (let i = 0; i < 8; i++) {
    fx.particles.push({
      kind: 'spark',
      x: rearX - pt.tx * (4 + i * 4),
      y: rearY - pt.ty * (4 + i * 4) + ((i % 2 === 0 ? 1 : -1) * (3 + i * 1.4)),
      vx: 0,
      vy: 0,
      radius: 2.8 - i * 0.18,
      grow: 0,
      life: 0.3,
      maxLife: 0.35,
      color: i % 2 === 0 ? COLORS.accentMagenta : COLORS.accentGold,
      alpha: 0.95,
    });
  }

  // Deterministic edge speed lines.
  const lineAnchors = [
    { x: 60, y: 150, dx: -0.9, dy: -0.4 },
    { x: 1210, y: 160, dx: 0.9, dy: -0.4 },
    { x: 1220, y: 550, dx: 0.9, dy: 0.4 },
    { x: 90, y: 540, dx: -0.9, dy: 0.4 },
    { x: 640, y: 40, dx: 0.1, dy: -0.98 },
    { x: 640, y: 685, dx: -0.1, dy: 0.98 },
  ];
  for (const l of lineAnchors) {
    fx.speedLines.push({
      x: l.x,
      y: l.y,
      dx: l.dx,
      dy: l.dy,
      len: 44,
      life: 0.2,
      color: COLORS.accentCyan,
    });
  }

  addFloatingText(fx, car.x + 10, car.y - 34, 'DRIFT +BOOST', COLORS.accentGold);
}

function populateEndScene(state) {
  const { car, track, fx } = state;
  state.phase = 'complete';
  state.goBannerTimer = 0;

  const finishPt = getSampleAtProgress(track, 0.04);
  car.x = finishPt.x;
  car.y = finishPt.y;
  car.angle = Math.atan2(finishPt.ty, finishPt.tx);
  car.vx = finishPt.tx * 246;
  car.vy = finishPt.ty * 246;
  car.speed = Math.hypot(car.vx, car.vy);
  car.boostTimer = 0.72;
  car.boostTotalDuration = 1.1;
  car.lap = TOTAL_LAPS;
  car.checkpointsCleared = track.checkpoints.length;
  car.nextCheckpoint = track.checkpoints.length + 1;
  car.lapTimes = [11480, 10920, 10540];
  car.bestLapMs = 10540;
  car.currentLapMs = 10540;
  car.totalTimeMs = 32940;
  car.finished = true;

  for (let i = 0; i < 16; i++) {
    const p = getSampleAtProgress(track, 0.04 - i * 0.0028);
    addRibbonPoint(fx, p.x, p.y, COLORS.accentCyan);
  }
}

export function applyShotState(state, shot) {
  state.frozen = true;
  if (shot === 'start') {
    state.phase = 'title';
  } else if (shot === 'play') {
    populateDriftScene(state);
  } else if (shot === 'end') {
    populateEndScene(state);
  }
}
