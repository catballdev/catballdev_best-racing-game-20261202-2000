// Player car factory and telemetry helpers for NEON DRIFT.

import { BOOST_CONFIG, TARGET_LAP_MS, TOTAL_LAPS } from './config.js';
import { getSampleAtProgress } from './track.js';

export function createCar(track) {
  // Position car slightly behind the start/finish line on the starting grid.
  const spawn = getSampleAtProgress(track, 0.968);
  const angle = Math.atan2(spawn.ty, spawn.tx);

  return {
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    angle,
    speed: 0,
    forwardSpeed: 0,
    lateralSpeed: 0,
    slipAngle: 0,
    steerVisual: 0,
    isDrifting: false,
    driftDirection: 0,
    driftCharge: 0,
    boostTimer: 0,
    boostTotalDuration: 1,
    throttle: 0,
    braking: false,
    scrapeTimer: 0,
    prevProgress: spawn.s,
    progress: spawn.s,
    lap: 1,
    totalLaps: TOTAL_LAPS,
    nextCheckpoint: 1,
    checkpointsCleared: 0,
    lapStartMs: 0,
    currentLapMs: 0,
    bestLapMs: null,
    targetLapMs: TARGET_LAP_MS,
    totalTimeMs: 0,
    lapTimes: [],
    finished: false,
  };
}

export function getDisplaySpeedKmh(car) {
  return Math.round(Math.hypot(car.vx, car.vy) * BOOST_CONFIG.speedToDisplayKmh);
}
