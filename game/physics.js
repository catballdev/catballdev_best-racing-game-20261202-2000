// Fixed-timestep (1/60s) car handling, state-based drift-boost loop, and lap timing.

import { BOOST_CONFIG, CAR_CONFIG, COLORS, COUNTDOWN_CONFIG, TRACK_CONFIG } from './config.js';
import {
  addFloatingText,
  addRibbonPoint,
  addSkidSegment,
  spawnBoostFlame,
  spawnDriftSmoke,
  spawnSpark,
  triggerScreenShake,
  updateParticles,
} from './particles.js';
import { projectPointOnTrack } from './track.js';

function normalizeAngle(a) {
  let angle = a;
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

export function stepCountdown(state, dt, audio) {
  const prevStep = Math.ceil(state.countdownTimer / COUNTDOWN_CONFIG.stepSeconds);
  state.countdownTimer -= dt;
  const nextStep = Math.ceil(state.countdownTimer / COUNTDOWN_CONFIG.stepSeconds);

  if (nextStep !== prevStep && nextStep > 0) {
    audio.playCountdown(false);
  }

  if (state.countdownTimer <= 0) {
    state.phase = 'racing';
    state.goBannerTimer = COUNTDOWN_CONFIG.goHoldSeconds;
    audio.playCountdown(true);
    addFloatingText(state.fx, state.car.x, state.car.y - 28, 'GO!', COLORS.accentGreen);
  }
}

export function stepRacePhysics(state, input, dt, audio) {
  const { car, track, fx } = state;

  if (state.goBannerTimer > 0) {
    state.goBannerTimer = Math.max(0, state.goBannerTimer - dt);
  }

  const prevX = car.x;
  const prevY = car.y;

  const throttleInput = input.up ? 1 : 0;
  const brakeInput = input.down ? 1 : 0;
  const steerInput = (input.right ? 1 : 0) - (input.left ? 1 : 0);

  car.throttle = throttleInput;
  car.braking = brakeInput > 0;
  car.steerVisual += (steerInput - car.steerVisual) * Math.min(1, dt * 16);

  // Boost timer countdown.
  const isBoosting = car.boostTimer > 0;
  if (isBoosting) {
    car.boostTimer = Math.max(0, car.boostTimer - dt);
  }

  // Project existing world velocity onto current heading to check speed & direction.
  const curFx = Math.cos(car.angle);
  const curFy = Math.sin(car.angle);
  const curForward = car.vx * curFx + car.vy * curFy;
  const totalSpeed = Math.hypot(car.vx, car.vy);

  // Drift state machine: engage with Space/Shift while moving and turning, hold through corner, release for boost.
  if (input.drift && totalSpeed > CAR_CONFIG.minDriftSpeed && (Math.abs(steerInput) > 0 || car.isDrifting)) {
    if (!car.isDrifting) {
      car.isDrifting = true;
      car.driftDirection = steerInput || 1;
    } else if (steerInput !== 0) {
      car.driftDirection = steerInput;
    }
  } else if (car.isDrifting) {
    // Releasing drift converts stored charge into a burst of boost!
    if (car.driftCharge >= BOOST_CONFIG.minChargeToFire) {
      const charge = car.driftCharge;
      const duration = BOOST_CONFIG.minDuration + (BOOST_CONFIG.maxDuration - BOOST_CONFIG.minDuration) * charge;
      car.boostTimer = Math.max(car.boostTimer, duration);
      car.boostTotalDuration = duration;
      car.vx += curFx * (52 * charge);
      car.vy += curFy * (52 * charge);
      triggerScreenShake(fx, 4.2 * charge);
      addFloatingText(fx, car.x, car.y - 26, '+BOOST!', charge > 0.7 ? COLORS.accentMagenta : COLORS.accentCyan);
      audio.playBoost();
    }
    car.isDrifting = false;
    car.driftDirection = 0;
    car.driftCharge = 0;
  }

  // Instant, planted steering updates car heading BEFORE velocity decomposition so turning induces real slip.
  if (Math.abs(curForward) > CAR_CONFIG.minSteerSpeed || totalSpeed > CAR_CONFIG.minSteerSpeed) {
    const steerScale = Math.min(1, Math.max(0.45, totalSpeed / 95));
    const reverseSign = curForward < -6 ? -1 : 1;
    const rate = car.isDrifting ? CAR_CONFIG.driftSteerRate : CAR_CONFIG.steerRate;
    car.angle = normalizeAngle(car.angle + steerInput * rate * steerScale * reverseSign * dt);
  }

  // Decompose velocity along the NEW heading so lateral tire friction resists sideways slide naturally.
  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  const nrx = -nfy;
  const nry = nfx;

  let vForward = car.vx * nfx + car.vy * nfy;
  let vLateral = car.vx * nrx + car.vy * nry;

  // Acceleration and braking along car heading.
  const topSpeed = isBoosting ? CAR_CONFIG.boostMaxSpeed : CAR_CONFIG.maxSpeed;
  if (throttleInput > 0) {
    const accel = isBoosting ? CAR_CONFIG.boostAccel : CAR_CONFIG.accel;
    vForward += accel * dt;
  } else if (brakeInput > 0) {
    if (vForward > 10) {
      vForward -= CAR_CONFIG.brakeDecel * dt;
    } else {
      vForward -= CAR_CONFIG.accel * 0.65 * dt;
    }
  } else {
    vForward -= vForward * CAR_CONFIG.coastDrag * dt;
  }

  if (isBoosting) {
    vForward = Math.max(vForward, CAR_CONFIG.maxSpeed * 0.94);
  }

  if (car.isDrifting) {
    vForward -= Math.abs(vForward) * CAR_CONFIG.driftForwardDrag * dt;
  }

  vForward = Math.max(-CAR_CONFIG.reverseMaxSpeed, Math.min(topSpeed, vForward));

  // Lateral tire grip: tight when gripping, controlled slip when drifting.
  const lateralDamping = car.isDrifting ? CAR_CONFIG.driftLateralDamping : CAR_CONFIG.gripLateralDamping;
  vLateral *= Math.exp(-lateralDamping * dt);

  car.vx = nfx * vForward + nrx * vLateral;
  car.vy = nfy * vForward + nry * vLateral;
  car.forwardSpeed = vForward;
  car.lateralSpeed = vLateral;
  car.speed = Math.hypot(car.vx, car.vy);
  car.slipAngle = car.speed > 18 ? Math.atan2(vLateral, Math.abs(vForward) + 1) : 0;

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Drift charge & skid/smoke particles.
  if (car.isDrifting && car.speed > CAR_CONFIG.minDriftSpeed * 0.85) {
    const slipFactor = Math.max(0.55, Math.min(1.4, Math.abs(car.slipAngle) * 2.4 + Math.abs(steerInput) * 0.5));
    car.driftCharge = Math.min(1, car.driftCharge + BOOST_CONFIG.chargeRate * slipFactor * dt);

    const rearX = car.x - nfx * (CAR_CONFIG.length * 0.42);
    const rearY = car.y - nfy * (CAR_CONFIG.length * 0.42);
    const prevRearX = prevX - nfx * (CAR_CONFIG.length * 0.42);
    const prevRearY = prevY - nfy * (CAR_CONFIG.length * 0.42);
    const tireSep = CAR_CONFIG.width * 0.42;

    addSkidSegment(
      fx,
      prevRearX + nrx * tireSep,
      prevRearY + nry * tireSep,
      rearX + nrx * tireSep,
      rearY + nry * tireSep,
    );
    addSkidSegment(
      fx,
      prevRearX - nrx * tireSep,
      prevRearY - nry * tireSep,
      rearX - nrx * tireSep,
      rearY - nry * tireSep,
    );

    if (Math.random() < 0.72) {
      spawnDriftSmoke(fx, rearX + nrx * tireSep, rearY + nry * tireSep, car.vx, car.vy, car.driftCharge);
      spawnDriftSmoke(fx, rearX - nrx * tireSep, rearY - nry * tireSep, car.vx, car.vy, car.driftCharge);
    }
    if (car.driftCharge > 0.25 && Math.random() < 0.45) {
      const sparkColor = car.driftCharge > 0.75 ? COLORS.accentMagenta : COLORS.accentGold;
      spawnSpark(fx, rearX, rearY, -car.vx, -car.vy, sparkColor);
    }
    if (Math.abs(car.slipAngle) > 0.36) {
      triggerScreenShake(fx, 1.4);
    }
  }

  // Boost exhaust flames & neon tail ribbon.
  if (car.boostTimer > 0) {
    const tailX = car.x - nfx * (CAR_CONFIG.length * 0.52);
    const tailY = car.y - nfy * (CAR_CONFIG.length * 0.52);
    spawnBoostFlame(fx, tailX, tailY, -nfx, -nfy, car.speed);
    addRibbonPoint(fx, tailX, tailY, COLORS.accentCyan);
  } else if (car.speed > 230) {
    const tailX = car.x - nfx * (CAR_CONFIG.length * 0.5);
    const tailY = car.y - nfy * (CAR_CONFIG.length * 0.5);
    addRibbonPoint(fx, tailX, tailY, COLORS.accentMagenta);
  }

  // Track boundary collision & tangent slide.
  if (car.scrapeTimer > 0) car.scrapeTimer = Math.max(0, car.scrapeTimer - dt);

  const proj = projectPointOnTrack(track, car.x, car.y);
  const maxOffset = track.halfWidth - CAR_CONFIG.width * 0.55;
  if (Math.abs(proj.signedOffset) > maxOffset) {
    const sign = Math.sign(proj.signedOffset);
    car.x = proj.centerX + proj.nx * sign * maxOffset;
    car.y = proj.centerY + proj.ny * sign * maxOffset;

    const vNormal = car.vx * proj.nx + car.vy * proj.ny;
    const vTangent = car.vx * proj.tx + car.vy * proj.ty;
    if (vNormal * sign > 0) {
      const bouncedNormal = -vNormal * TRACK_CONFIG.wallBounce;
      const keptTangent = vTangent * TRACK_CONFIG.wallSpeedRetention;
      car.vx = proj.tx * keptTangent + proj.nx * bouncedNormal;
      car.vy = proj.ty * keptTangent + proj.ny * bouncedNormal;
    }

    if (car.scrapeTimer <= 0 && car.speed > 75) {
      car.scrapeTimer = 0.14;
      triggerScreenShake(fx, 3.2);
      audio.playScrape();
      for (let i = 0; i < 6; i++) {
        spawnSpark(fx, car.x, car.y, -proj.nx * sign * 80, -proj.ny * sign * 80, '#ff8c42');
      }
    }
  }

  // Lap & sequential checkpoint progression.
  car.prevProgress = car.progress;
  car.progress = proj.s;
  const dtMs = dt * 1000;
  car.currentLapMs += dtMs;
  car.totalTimeMs += dtMs;

  if (car.nextCheckpoint <= track.checkpoints.length) {
    const cp = track.checkpoints[car.nextCheckpoint - 1];
    const crossedForward = car.prevProgress < cp.s && car.progress >= cp.s && Math.abs(car.progress - car.prevProgress) < 0.25;
    const closeGate = Math.hypot(car.x - cp.x, car.y - cp.y) < track.halfWidth + 14;
    if (crossedForward || closeGate) {
      car.checkpointsCleared = car.nextCheckpoint;
      car.nextCheckpoint++;
      audio.playCheckpoint();
      addFloatingText(fx, cp.x, cp.y - 18, `CP ${car.checkpointsCleared}/${track.checkpoints.length}`, COLORS.accentGreen);
    }
  } else {
    // All checkpoints cleared: detect crossing Start/Finish forward.
    const wrappedFinish = car.prevProgress > 0.85 && car.progress < 0.15;
    if (wrappedFinish) {
      const finishedLapTime = car.currentLapMs;
      car.lapTimes.push(finishedLapTime);
      const isNewBest = car.bestLapMs === null || finishedLapTime < car.bestLapMs;
      if (isNewBest) {
        car.bestLapMs = finishedLapTime;
      }

      if (car.lap >= car.totalLaps) {
        car.finished = true;
        state.phase = 'complete';
        audio.playLapComplete(true);
        addFloatingText(fx, car.x, car.y - 30, 'FINISH!', COLORS.accentGold);
      } else {
        car.lap++;
        car.currentLapMs = 0;
        car.nextCheckpoint = 1;
        car.checkpointsCleared = 0;
        audio.playLapComplete(false);
        addFloatingText(
          fx,
          car.x,
          car.y - 30,
          isNewBest ? `NEW BEST! LAP ${car.lap}` : `LAP ${car.lap}/${car.totalLaps}`,
          isNewBest ? COLORS.accentGold : COLORS.accentCyan,
        );
      }
    }
  }

  updateParticles(fx, dt, car);
}
