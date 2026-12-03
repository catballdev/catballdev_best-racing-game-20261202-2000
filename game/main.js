// Entry point for NEON DRIFT: fixed-timestep loop, state transitions, and shot handling.

import { createAudioEngine } from './audio.js';
import { createCar } from './car.js';
import { COUNTDOWN_CONFIG, DEFAULT_SEED, FIXED_DT } from './config.js';
import { createInputHandler } from './input.js';
import { clearParticles, createParticleSystem } from './particles.js';
import { stepCountdown, stepRacePhysics } from './physics.js';
import { renderGame } from './render.js';
import { applyShotState, parseShotParams } from './shots.js';
import { createTrack } from './track.js';

function createInitialState(seed) {
  const track = createTrack(seed);
  const car = createCar(track);
  return {
    seed,
    phase: 'title',
    frozen: false,
    countdownTimer: COUNTDOWN_CONFIG.stepSeconds * 3,
    goBannerTimer: 0,
    track,
    car,
    fx: createParticleSystem(),
  };
}

function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) throw new Error('Missing #game-canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');

  const { shot, seed } = parseShotParams();
  const activeSeed = shot ? seed : DEFAULT_SEED;
  const state = createInitialState(activeSeed);
  const audio = createAudioEngine();

  function startRace() {
    audio.unlock();
    state.car = createCar(state.track);
    clearParticles(state.fx);
    state.countdownTimer = COUNTDOWN_CONFIG.stepSeconds * 3;
    state.goBannerTimer = 0;
    state.phase = 'countdown';
    audio.playCountdown(false);
  }

  function restartRace() {
    startRace();
  }

  function handleAction(action) {
    audio.unlock();
    if (action === 'mute') {
      audio.setMuted(!audio.isMuted());
      return;
    }
    if (state.frozen) return;

    if (action === 'pause') {
      if (state.phase === 'racing') state.phase = 'paused';
      else if (state.phase === 'paused') state.phase = 'racing';
      return;
    }
    if (action === 'restart') {
      if (state.phase !== 'title') restartRace();
      return;
    }
    if (action === 'confirm') {
      if (state.phase === 'title') startRace();
      else if (state.phase === 'complete') restartRace();
    }
  }

  const input = createInputHandler(handleAction);

  canvas.addEventListener('pointerdown', () => {
    audio.unlock();
    if (state.frozen) return;
    if (state.phase === 'title') startRace();
    else if (state.phase === 'complete') restartRace();
  });

  if (shot) {
    applyShotState(state, shot);
    renderGame(ctx, state, audio);
    window.__shotReady = true;
    return;
  }

  let lastTime = performance.now();
  let accumulator = 0;

  function frame(now) {
    const rawDt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    if (state.phase === 'countdown' || state.phase === 'racing') {
      accumulator += rawDt;
      const keys = input.read();
      while (accumulator >= FIXED_DT) {
        if (state.phase === 'countdown') {
          stepCountdown(state, FIXED_DT, audio);
        } else if (state.phase === 'racing') {
          stepRacePhysics(state, keys, FIXED_DT, audio);
        }
        accumulator -= FIXED_DT;
      }
      audio.updateContinuous(state.car, state.phase === 'racing');
    } else {
      accumulator = 0;
      audio.updateContinuous(state.car, false);
    }

    renderGame(ctx, state, audio);
    requestAnimationFrame(frame);
  }

  renderGame(ctx, state, audio);
  requestAnimationFrame(frame);
}

bootstrap();
