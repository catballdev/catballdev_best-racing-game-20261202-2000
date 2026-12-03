// Closed-loop Catmull-Rom spline track generator, checkpoints, and track geometry queries.

import { TARGET_LAP_MS, TRACK_CONFIG } from './config.js';

function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (
      (2 * p1.x) +
      (-p0.x + p2.x) * t +
      (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
      (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3
    ),
    y: 0.5 * (
      (2 * p1.y) +
      (-p0.y + p2.y) * t +
      (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
      (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3
    ),
  };
}

function buildControlPoints(seed) {
  // Asymmetric circuit: long main straight at bottom, sweeping Turn 1, tight hairpin, S-chicane, fast carousel.
  const base = [
    { x: 420, y: 558 },
    { x: 640, y: 560 },
    { x: 865, y: 554 },
    { x: 1050, y: 505 },
    { x: 1118, y: 375 },
    { x: 1055, y: 215 },
    { x: 895, y: 164 },
    { x: 765, y: 244 },
    { x: 648, y: 280 },
    { x: 525, y: 204 },
    { x: 372, y: 164 },
    { x: 210, y: 214 },
    { x: 164, y: 362 },
    { x: 238, y: 514 },
  ];

  if (seed === 1) return base;

  const rng = mulberry32(seed);
  return base.map((pt, idx) => {
    // Keep start/finish straight aligned horizontally.
    if (idx <= 2) return { x: pt.x, y: pt.y };
    const jx = (rng() - 0.5) * 26;
    const jy = (rng() - 0.5) * 22;
    return { x: pt.x + jx, y: pt.y + jy };
  });
}

function resampleClosedSpline(controlPoints, sampleCount) {
  const n = controlPoints.length;
  const dense = [];
  const stepsPerSeg = 24;

  for (let i = 0; i < n; i++) {
    const p0 = controlPoints[(i - 1 + n) % n];
    const p1 = controlPoints[i];
    const p2 = controlPoints[(i + 1) % n];
    const p3 = controlPoints[(i + 2) % n];
    for (let s = 0; s < stepsPerSeg; s++) {
      dense.push(catmullRom(p0, p1, p2, p3, s / stepsPerSeg));
    }
  }

  const cumLen = [0];
  let totalLength = 0;
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    totalLength += Math.hypot(b.x - a.x, b.y - a.y);
    cumLen.push(totalLength);
  }

  const samples = [];
  let denseIdx = 0;
  for (let k = 0; k < sampleCount; k++) {
    const targetDist = (k / sampleCount) * totalLength;
    while (denseIdx < dense.length - 1 && cumLen[denseIdx + 1] < targetDist) {
      denseIdx++;
    }
    const segStart = cumLen[denseIdx];
    const segEnd = cumLen[denseIdx + 1];
    const frac = segEnd > segStart ? (targetDist - segStart) / (segEnd - segStart) : 0;
    const a = dense[denseIdx];
    const b = dense[(denseIdx + 1) % dense.length];
    samples.push({
      x: a.x + (b.x - a.x) * frac,
      y: a.y + (b.y - a.y) * frac,
      s: k / sampleCount,
    });
  }

  for (let k = 0; k < sampleCount; k++) {
    const prev = samples[(k - 1 + sampleCount) % sampleCount];
    const curr = samples[k];
    const next = samples[(k + 1) % sampleCount];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    curr.tx = dx / len;
    curr.ty = dy / len;
    curr.nx = -curr.ty;
    curr.ny = curr.tx;

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const cross = v1x * v2y - v1y * v2x;
    const denom = (Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y)) || 1;
    curr.curvature = cross / denom;
  }

  return { samples, totalLength };
}

function buildTrackDecorations(samples, halfWidth, seed) {
  const rng = mulberry32(seed + 97);
  const kerbs = [];
  const chevrons = [];
  const pylons = [];

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const absCurv = Math.abs(s.curvature);
    if (absCurv > 0.028 && i % 2 === 0) {
      const side = s.curvature > 0 ? 1 : -1;
      kerbs.push({
        x: s.x + s.nx * side * (halfWidth - 2),
        y: s.y + s.ny * side * (halfWidth - 2),
        tx: s.tx,
        ty: s.ty,
        nx: s.nx,
        ny: s.ny,
        alt: Math.floor(i / 2) % 2 === 0,
      });
    }
    if (absCurv > 0.052 && i % 9 === 0) {
      const outside = s.curvature > 0 ? -1 : 1;
      chevrons.push({
        x: s.x + s.nx * outside * (halfWidth + 16),
        y: s.y + s.ny * outside * (halfWidth + 16),
        angle: Math.atan2(s.ty, s.tx),
      });
    }
    if (i % 18 === 0) {
      const side = (i / 18) % 2 === 0 ? 1 : -1;
      pylons.push({
        x: s.x + s.nx * side * (halfWidth + 24 + rng() * 8),
        y: s.y + s.ny * side * (halfWidth + 24 + rng() * 8),
        color: side > 0 ? '#00f0ff' : '#ff2e88',
        radius: 2.5 + rng() * 1.5,
      });
    }
  }

  return { kerbs, chevrons, pylons };
}

export function createTrack(seed = 1) {
  const controlPoints = buildControlPoints(seed);
  const { samples, totalLength } = resampleClosedSpline(controlPoints, TRACK_CONFIG.sampleCount);
  const halfWidth = TRACK_CONFIG.halfWidth;

  // Start/finish is at sample index 30 (middle of the bottom main straight, around x=640, y=560).
  const startIdx = 30;
  const orderedSamples = [];
  for (let i = 0; i < samples.length; i++) {
    const src = samples[(startIdx + i) % samples.length];
    orderedSamples.push({
      ...src,
      s: i / samples.length,
      index: i,
    });
  }

  const checkpoints = [];
  const cpTotal = TRACK_CONFIG.checkpointCount;
  for (let c = 1; c <= cpTotal; c++) {
    const idx = Math.floor((c / (cpTotal + 1)) * orderedSamples.length);
    const sample = orderedSamples[idx];
    checkpoints.push({
      id: c,
      sampleIndex: idx,
      s: sample.s,
      x: sample.x,
      y: sample.y,
      tx: sample.tx,
      ty: sample.ty,
      nx: sample.nx,
      ny: sample.ny,
    });
  }

  const decorations = buildTrackDecorations(orderedSamples, halfWidth, seed);

  return {
    name: 'AZURE CIRCUIT // S-01',
    seed,
    halfWidth,
    totalLength,
    targetLapMs: TARGET_LAP_MS,
    samples: orderedSamples,
    startLine: orderedSamples[0],
    checkpoints,
    ...decorations,
  };
}

export function getSampleAtProgress(track, s) {
  const n = track.samples.length;
  const wrapped = ((s % 1) + 1) % 1;
  const idx = Math.floor(wrapped * n) % n;
  return track.samples[idx];
}

export function projectPointOnTrack(track, x, y) {
  const samples = track.samples;
  let bestIdx = 0;
  let bestDistSq = Infinity;

  for (let i = 0; i < samples.length; i++) {
    const dx = x - samples[i].x;
    const dy = y - samples[i].y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestIdx = i;
    }
  }

  const s = samples[bestIdx];
  const dx = x - s.x;
  const dy = y - s.y;
  const signedOffset = dx * s.nx + dy * s.ny;

  return {
    index: bestIdx,
    s: s.s,
    dist: Math.sqrt(bestDistSq),
    signedOffset,
    centerX: s.x,
    centerY: s.y,
    tx: s.tx,
    ty: s.ty,
    nx: s.nx,
    ny: s.ny,
    curvature: s.curvature,
  };
}
