// Procedural WebAudio synthesizer for NEON DRIFT (fail-safe when audio is blocked or muted).

export function createAudioEngine() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let driftGain = null;
  let muted = false;
  let initialized = false;

  function ensureStarted() {
    if (initialized || muted) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      // Continuous engine hum (sawtooth filtered down).
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 64;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 260;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();

      // Continuous drift tire hiss (filtered white noise).
      const bufferSize = ctx.sampleRate * 1;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;
      const driftFilter = ctx.createBiquadFilter();
      driftFilter.type = 'bandpass';
      driftFilter.frequency.value = 1350;
      driftFilter.Q.value = 2.2;
      driftGain = ctx.createGain();
      driftGain.gain.value = 0;
      noiseSource.connect(driftFilter);
      driftFilter.connect(driftGain);
      driftGain.connect(ctx.destination);
      noiseSource.start();

      initialized = true;
    } catch {
      ctx = null;
      initialized = false;
    }
  }

  function playTone(freq, duration, type = 'sine', volume = 0.12, slideTo = null) {
    if (muted || !ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
      }
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore audio errors when context is unavailable.
    }
  }

  return {
    unlock() {
      ensureStarted();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    },
    setMuted(nextMuted) {
      muted = nextMuted;
      if (muted && ctx) {
        if (engineGain) engineGain.gain.value = 0;
        if (driftGain) driftGain.gain.value = 0;
      }
    },
    isMuted() {
      return muted;
    },
    updateContinuous(car, active) {
      if (!initialized || !ctx || muted) return;
      try {
        const now = ctx.currentTime;
        if (!active) {
          engineGain.gain.setTargetAtTime(0, now, 0.06);
          driftGain.gain.setTargetAtTime(0, now, 0.04);
          return;
        }
        const ratio = Math.min(1.4, car.speed / 208);
        const targetFreq = 58 + ratio * 138 + (car.boostTimer > 0 ? 45 : 0);
        engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.05);
        engineGain.gain.setTargetAtTime(0.025 + ratio * 0.032, now, 0.06);
        const wantDrift = car.isDrifting && car.speed > 68 ? Math.min(0.06, Math.abs(car.slipAngle) * 0.1 + 0.02) : 0;
        driftGain.gain.setTargetAtTime(wantDrift, now, 0.04);
      } catch {
        // Safe fallback.
      }
    },
    playCheckpoint() {
      playTone(660, 0.11, 'triangle', 0.1, 880);
    },
    playBoost() {
      playTone(220, 0.28, 'sawtooth', 0.11, 640);
    },
    playCountdown(isGo) {
      playTone(isGo ? 880 : 440, isGo ? 0.25 : 0.12, 'square', 0.08);
    },
    playLapComplete(isFinal) {
      if (isFinal) {
        playTone(523.25, 0.16, 'triangle', 0.12);
        setTimeout(() => playTone(659.25, 0.16, 'triangle', 0.12), 110);
        setTimeout(() => playTone(783.99, 0.28, 'triangle', 0.14), 220);
      } else {
        playTone(587.33, 0.14, 'triangle', 0.11, 880);
      }
    },
    playScrape() {
      playTone(125, 0.08, 'sawtooth', 0.08, 70);
    },
  };
}
