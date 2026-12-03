// Canvas 2D renderer for NEON DRIFT: track, car, particles, HUD, and overlays.

import { getDisplaySpeedKmh } from './car.js';
import { CANVAS_HEIGHT, CANVAS_WIDTH, CAR_CONFIG, COLORS, COUNTDOWN_CONFIG, TARGET_TOTAL_MS } from './config.js';

export function formatTimeMs(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '--:--.--';
  const clamped = Math.max(0, ms);
  const minutes = Math.floor(clamped / 60000);
  const seconds = Math.floor((clamped % 60000) / 1000);
  const centis = Math.floor((clamped % 1000) / 10);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export function formatDeltaMs(deltaMs) {
  const sign = deltaMs <= 0 ? '-' : '+';
  const absSec = (Math.abs(deltaMs) / 1000).toFixed(2);
  return `${sign}${absSec}s`;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function traceTrackLoop(ctx, samples, offsetFn) {
  ctx.beginPath();
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const pt = offsetFn ? offsetFn(s) : s;
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.closePath();
}

function drawBackdrop(ctx) {
  const grad = ctx.createRadialGradient(
    CANVAS_WIDTH * 0.5,
    CANVAS_HEIGHT * 0.48,
    90,
    CANVAS_WIDTH * 0.5,
    CANVAS_HEIGHT * 0.5,
    760,
  );
  grad.addColorStop(0, '#0f1933');
  grad.addColorStop(0.55, '#080d1e');
  grad.addColorStop(1, COLORS.bgDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  ctx.strokeStyle = COLORS.bgGrid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= CANVAS_WIDTH; x += 40) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, CANVAS_HEIGHT);
  }
  for (let y = 0; y <= CANVAS_HEIGHT; y += 40) {
    ctx.moveTo(0, y);
    ctx.lineTo(CANVAS_WIDTH, y);
  }
  ctx.stroke();
}

function drawTrack(ctx, track, car, state) {
  const { samples, halfWidth } = track;

  // Ambient neon track aura.
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  traceTrackLoop(ctx, samples);
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.14)';
  ctx.lineWidth = halfWidth * 2 + 26;
  ctx.stroke();

  // Outer shoulder & asphalt surface.
  ctx.strokeStyle = '#0c1222';
  ctx.lineWidth = halfWidth * 2 + 10;
  ctx.stroke();

  ctx.strokeStyle = COLORS.asphalt;
  ctx.lineWidth = halfWidth * 2;
  ctx.stroke();

  ctx.strokeStyle = COLORS.asphaltInner;
  ctx.lineWidth = halfWidth * 1.62;
  ctx.stroke();

  // Subtle center racing line.
  ctx.save();
  ctx.setLineDash([14, 18]);
  ctx.strokeStyle = COLORS.asphaltStripe;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Apex kerbs on sharp corners.
  for (const k of track.kerbs) {
    ctx.save();
    ctx.translate(k.x, k.y);
    ctx.rotate(Math.atan2(k.ty, k.tx));
    ctx.fillStyle = k.alt ? COLORS.kerbA : COLORS.kerbB;
    ctx.fillRect(-5, -3.5, 10, 7);
    ctx.restore();
  }

  // Twin neon rails: outer cyan, inner magenta.
  ctx.shadowBlur = 12;
  ctx.shadowColor = COLORS.railOuter;
  ctx.strokeStyle = COLORS.railOuter;
  ctx.lineWidth = 3;
  traceTrackLoop(ctx, samples, (s) => ({
    x: s.x + s.nx * halfWidth,
    y: s.y + s.ny * halfWidth,
  }));
  ctx.stroke();

  ctx.shadowColor = COLORS.railInner;
  ctx.strokeStyle = COLORS.railInner;
  traceTrackLoop(ctx, samples, (s) => ({
    x: s.x - s.nx * halfWidth,
    y: s.y - s.ny * halfWidth,
  }));
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Trackside corner chevrons.
  for (const ch of track.chevrons) {
    ctx.save();
    ctx.translate(ch.x, ch.y);
    ctx.rotate(ch.angle);
    ctx.strokeStyle = 'rgba(255, 46, 136, 0.72)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-6, -5);
    ctx.lineTo(1, 0);
    ctx.lineTo(-6, 5);
    ctx.moveTo(1, -5);
    ctx.lineTo(8, 0);
    ctx.lineTo(1, 5);
    ctx.stroke();
    ctx.restore();
  }

  // Trackside glowing pylons.
  for (const py of track.pylons) {
    ctx.fillStyle = py.color;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(py.x, py.y, py.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Sector checkpoints.
  for (const cp of track.checkpoints) {
    const isNext = cp.id === car.nextCheckpoint;
    const isCleared = cp.id < car.nextCheckpoint;
    ctx.save();
    ctx.translate(cp.x, cp.y);
    ctx.rotate(Math.atan2(cp.ty, cp.tx));
    ctx.strokeStyle = isNext ? COLORS.accentGreen : isCleared ? 'rgba(56, 255, 156, 0.28)' : COLORS.checkpointLine;
    ctx.lineWidth = isNext ? 3 : 1.5;
    if (isNext) {
      ctx.shadowBlur = 10;
      ctx.shadowColor = COLORS.accentGreen;
    }
    ctx.beginPath();
    ctx.moveTo(0, -halfWidth + 4);
    ctx.lineTo(0, halfWidth - 4);
    ctx.stroke();
    ctx.restore();
  }

  // Checkered Start / Finish line and overhead neon gantry.
  const start = track.startLine;
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(Math.atan2(start.ty, start.tx));

  const squaresY = 12;
  const squareSize = (halfWidth * 2 - 8) / squaresY;
  for (let row = 0; row < squaresY; row++) {
    for (let col = 0; col < 2; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#f4f8ff' : '#0b1020';
      ctx.fillRect(
        -squareSize + col * squareSize,
        -(halfWidth - 4) + row * squareSize,
        squareSize,
        squareSize,
      );
    }
  }

  // Gantry arch & start lights.
  ctx.strokeStyle = '#d7ecff';
  ctx.lineWidth = 3;
  ctx.strokeRect(-4, -halfWidth - 6, 8, halfWidth * 2 + 12);

  const lightsLit = state.phase === 'countdown'
    ? Math.max(1, 4 - Math.ceil(state.countdownTimer / COUNTDOWN_CONFIG.stepSeconds))
    : 3;
  const lightColor = state.phase === 'countdown' ? '#ff2e55' : COLORS.accentGreen;

  for (let i = -1; i <= 1; i++) {
    const active = state.phase !== 'countdown' || (i + 2) <= lightsLit;
    ctx.fillStyle = active ? lightColor : '#28324a';
    ctx.shadowBlur = active ? 10 : 0;
    ctx.shadowColor = lightColor;
    ctx.beginPath();
    ctx.arc(0, i * 16, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.restore();
  ctx.restore();
}

function drawParticles(ctx, fx) {
  // Tire skid marks on the asphalt.
  ctx.lineCap = 'round';
  for (const s of fx.skidMarks) {
    ctx.strokeStyle = s.color;
    ctx.globalAlpha = Math.max(0, s.alpha);
    ctx.lineWidth = s.width;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Neon ribbon trail.
  if (fx.ribbonTrail.length > 1) {
    for (let i = 1; i < fx.ribbonTrail.length; i++) {
      const a = fx.ribbonTrail[i - 1];
      const b = fx.ribbonTrail[i];
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = (b.life / b.maxLife) * 0.55;
      ctx.lineWidth = 3.5 * (b.life / b.maxLife);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Smoke, sparks, and boost flames.
  for (const p of fx.particles) {
    const t = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = p.alpha * t;
    ctx.fillStyle = p.color;
    if (p.kind !== 'smoke') {
      ctx.shadowBlur = 8;
      ctx.shadowColor = p.color;
    } else {
      ctx.shadowBlur = 0;
    }
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}

function drawCar(ctx, car) {
  const L = CAR_CONFIG.length;
  const W = CAR_CONFIG.width;

  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);

  // Soft drop shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  drawRoundedRect(ctx, -L * 0.48 + 2, -W * 0.48 + 4, L, W, 5);
  ctx.fill();

  // Headlight cones illuminating the road ahead.
  const beamGrad = ctx.createLinearGradient(L * 0.4, 0, L * 2.5, 0);
  beamGrad.addColorStop(0, COLORS.carHeadlight);
  beamGrad.addColorStop(1, 'rgba(255, 246, 196, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(L * 0.42, -W * 0.34);
  ctx.lineTo(L * 2.5, -W * 1.15);
  ctx.lineTo(L * 2.5, W * 1.15);
  ctx.lineTo(L * 0.42, W * 0.34);
  ctx.closePath();
  ctx.fill();

  // Underglow reflects drift charge or active boost.
  let glowColor = COLORS.accentCyan;
  if (car.boostTimer > 0) glowColor = COLORS.accentCyan;
  else if (car.isDrifting) glowColor = car.driftCharge > 0.7 ? COLORS.accentMagenta : COLORS.accentGold;
  ctx.shadowBlur = car.boostTimer > 0 ? 22 : car.isDrifting ? 16 : 10;
  ctx.shadowColor = glowColor;

  // Main sleek racer silhouette: pointed nose, sculpted waist, wide rear wing.
  ctx.fillStyle = COLORS.carBody;
  ctx.beginPath();
  ctx.moveTo(L * 0.54, 0);
  ctx.lineTo(L * 0.25, -W * 0.46);
  ctx.lineTo(-L * 0.34, -W * 0.52);
  ctx.lineTo(-L * 0.5, -W * 0.46);
  ctx.lineTo(-L * 0.5, W * 0.46);
  ctx.lineTo(-L * 0.34, W * 0.52);
  ctx.lineTo(L * 0.25, W * 0.46);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;

  // Racing stripe trim.
  ctx.fillStyle = COLORS.carTrim;
  ctx.beginPath();
  ctx.moveTo(L * 0.48, 0);
  ctx.lineTo(L * 0.1, -W * 0.18);
  ctx.lineTo(-L * 0.42, -W * 0.18);
  ctx.lineTo(-L * 0.42, W * 0.18);
  ctx.lineTo(L * 0.1, W * 0.18);
  ctx.closePath();
  ctx.fill();

  // Cockpit canopy.
  ctx.fillStyle = COLORS.carCockpit;
  drawRoundedRect(ctx, -L * 0.16, -W * 0.26, L * 0.36, W * 0.52, 4);
  ctx.fill();

  // Rear wing spoiler.
  ctx.fillStyle = '#182238';
  ctx.strokeStyle = glowColor;
  ctx.lineWidth = 1.4;
  drawRoundedRect(ctx, -L * 0.52, -W * 0.56, 5.5, W * 1.12, 1.5);
  ctx.fill();
  ctx.stroke();

  // Tail lights (brighter when braking).
  ctx.fillStyle = car.braking ? '#ff5c7c' : COLORS.carTail;
  ctx.shadowBlur = car.braking ? 12 : 6;
  ctx.shadowColor = COLORS.carTail;
  ctx.fillRect(-L * 0.5, -W * 0.38, 3, 4.5);
  ctx.fillRect(-L * 0.5, W * 0.38 - 4.5, 3, 4.5);
  ctx.shadowBlur = 0;

  ctx.restore();
}

function drawSpeedLinesAndTexts(ctx, fx) {
  for (const l of fx.speedLines) {
    ctx.strokeStyle = l.color;
    ctx.globalAlpha = Math.min(0.8, l.life * 3.5);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(l.x, l.y);
    ctx.lineTo(l.x - l.dx * l.len, l.y - l.dy * l.len);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.font = '800 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const t of fx.floatingTexts) {
    ctx.globalAlpha = Math.min(1, (t.life / t.maxLife) * 1.4);
    ctx.fillStyle = t.color;
    ctx.shadowBlur = 8;
    ctx.shadowColor = t.color;
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}

function drawHudPanel(ctx, x, y, w, h, borderColor = COLORS.hudBorder) {
  ctx.fillStyle = COLORS.hudPanel;
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

function drawHUD(ctx, state, audio) {
  const { car, track } = state;
  const speedKmh = getDisplaySpeedKmh(car);
  const mutedLabel = '#acc4e6';

  // Top-left: Lap counter, checkpoints, and target comparison.
  drawHudPanel(ctx, 18, 16, 256, 80);
  ctx.fillStyle = mutedLabel;
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LAP', 32, 36);

  ctx.fillStyle = COLORS.textPrimary;
  ctx.font = '900 28px system-ui, sans-serif';
  ctx.fillText(`${car.lap}`, 32, 67);
  ctx.fillStyle = mutedLabel;
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText(`/ ${car.totalLaps}`, 55, 67);

  // Sector dots.
  ctx.fillStyle = mutedLabel;
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText('SECTORS', 112, 36);
  for (let i = 1; i <= track.checkpoints.length; i++) {
    const cleared = i <= car.checkpointsCleared;
    const isNext = i === car.nextCheckpoint;
    ctx.fillStyle = cleared ? COLORS.accentGreen : isNext ? COLORS.accentCyan : '#23314f';
    ctx.beginPath();
    ctx.arc(118 + (i - 1) * 21, 57, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Target delta.
  const bestRef = car.bestLapMs ?? car.targetLapMs;
  const deltaLabel = car.bestLapMs ? `BEST ${formatTimeMs(bestRef)}` : `TARGET ${formatTimeMs(car.targetLapMs)}`;
  ctx.fillStyle = car.bestLapMs && car.bestLapMs <= car.targetLapMs ? COLORS.accentGreen : COLORS.accentGold;
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.fillText(deltaLabel, 112, 83);

  // Top-right: Lap timers + audio/pause hints.
  drawHudPanel(ctx, CANVAS_WIDTH - 274, 16, 256, 80);
  ctx.textAlign = 'right';
  ctx.fillStyle = mutedLabel;
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText('CURRENT LAP', CANVAS_WIDTH - 32, 35);

  ctx.fillStyle = COLORS.accentCyan;
  ctx.font = '900 26px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(formatTimeMs(car.currentLapMs), CANVAS_WIDTH - 32, 62);

  ctx.fillStyle = mutedLabel;
  ctx.font = '700 11px system-ui, sans-serif';
  const muteLabel = audio.isMuted() ? 'M: MUTED' : 'M: SOUND';
  ctx.fillText(`TOTAL ${formatTimeMs(car.totalTimeMs)}  |  P: PAUSE  ${muteLabel}`, CANVAS_WIDTH - 32, 83);

  // Bottom-left: Drift-Boost charge & active bar.
  const boosting = car.boostTimer > 0;
  const boostRatio = boosting ? car.boostTimer / Math.max(0.1, car.boostTotalDuration) : car.driftCharge;
  const boostBorder = boosting ? COLORS.accentCyan : car.driftCharge > 0.65 ? COLORS.accentMagenta : COLORS.hudBorder;
  drawHudPanel(ctx, 18, CANVAS_HEIGHT - 90, 260, 74, boostBorder);

  ctx.textAlign = 'left';
  ctx.fillStyle = boosting ? COLORS.accentCyan : car.isDrifting ? COLORS.accentGold : mutedLabel;
  ctx.font = '800 12px system-ui, sans-serif';
  const boostTitle = boosting
    ? 'BOOST ACTIVE!'
    : car.isDrifting
      ? 'CHARGING BOOST...'
      : 'DRIFT BOOST (SPACE)';
  ctx.fillText(boostTitle, 32, CANVAS_HEIGHT - 65);

  ctx.textAlign = 'right';
  ctx.fillStyle = boosting ? COLORS.accentCyan : car.driftCharge > 0.1 ? COLORS.accentGold : mutedLabel;
  ctx.font = '800 12px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`${Math.round(Math.min(1, boostRatio) * 100)}%`, 262, CANVAS_HEIGHT - 65);

  // Bar background + glowing fill.
  const barX = 32;
  const barY = CANVAS_HEIGHT - 52;
  const barW = 232;
  const barH = 19;
  ctx.fillStyle = '#091022';
  drawRoundedRect(ctx, barX, barY, barW, barH, 5);
  ctx.fill();

  if (boostRatio > 0.01) {
    const fillGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    if (boosting) {
      fillGrad.addColorStop(0, COLORS.accentCyan);
      fillGrad.addColorStop(1, COLORS.accentGreen);
    } else {
      fillGrad.addColorStop(0, COLORS.accentGold);
      fillGrad.addColorStop(1, COLORS.accentMagenta);
    }
    ctx.fillStyle = fillGrad;
    drawRoundedRect(ctx, barX + 2, barY + 2, Math.max(6, (barW - 4) * Math.min(1, boostRatio)), barH - 4, 4);
    ctx.fill();
  }

  // Bottom-right: Digital Speedometer.
  drawHudPanel(ctx, CANVAS_WIDTH - 248, CANVAS_HEIGHT - 90, 230, 74, boosting ? COLORS.accentCyan : COLORS.hudBorder);
  ctx.textAlign = 'left';
  ctx.fillStyle = boosting ? COLORS.accentCyan : mutedLabel;
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.fillText(boosting ? 'TURBO' : 'SPEED', CANVAS_WIDTH - 234, CANVAS_HEIGHT - 65);

  ctx.textAlign = 'right';
  ctx.fillStyle = boosting ? COLORS.accentCyan : COLORS.textPrimary;
  ctx.font = '900 36px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(String(speedKmh).padStart(3, ' '), CANVAS_WIDTH - 86, CANVAS_HEIGHT - 42);

  ctx.textAlign = 'left';
  ctx.fillStyle = mutedLabel;
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText('KM/H', CANVAS_WIDTH - 78, CANVAS_HEIGHT - 44);

  // Speed gauge bar.
  const spdRatio = Math.min(1, speedKmh / 330);
  ctx.fillStyle = '#091022';
  drawRoundedRect(ctx, CANVAS_WIDTH - 234, CANVAS_HEIGHT - 30, 202, 7, 3);
  ctx.fill();
  ctx.fillStyle = boosting ? COLORS.accentCyan : spdRatio > 0.72 ? COLORS.accentMagenta : COLORS.accentGold;
  drawRoundedRect(ctx, CANVAS_WIDTH - 234, CANVAS_HEIGHT - 30, Math.max(4, 202 * spdRatio), 7, 3);
  ctx.fill();
}

function drawCountdownOverlay(ctx, state) {
  let label = '';
  let color = COLORS.accentGold;
  if (state.phase === 'countdown') {
    const step = Math.ceil(state.countdownTimer / COUNTDOWN_CONFIG.stepSeconds);
    label = String(Math.max(1, step));
    color = step === 1 ? COLORS.accentGold : COLORS.accentMagenta;
  } else if (state.goBannerTimer > 0) {
    label = 'GO!';
    color = COLORS.accentGreen;
  } else {
    return;
  }

  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '900 72px system-ui, sans-serif';
  ctx.shadowBlur = 24;
  ctx.shadowColor = color;
  ctx.fillStyle = color;
  ctx.fillText(label, CANVAS_WIDTH * 0.5, CANVAS_HEIGHT * 0.44);
  ctx.restore();
}

function drawTitleOverlay(ctx) {
  // Positioned cleanly in the center infield clear of both the S-chicane and Start/Finish gantry.
  const cardW = 500;
  const cardH = 182;
  const cardX = (CANVAS_WIDTH - cardW) * 0.5;
  const cardY = 306;

  ctx.save();
  ctx.fillStyle = 'rgba(7, 11, 24, 0.90)';
  ctx.strokeStyle = COLORS.accentCyan;
  ctx.lineWidth = 2;
  ctx.shadowBlur = 22;
  ctx.shadowColor = 'rgba(0, 240, 255, 0.35)';
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 12);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.accentCyan;
  ctx.shadowBlur = 16;
  ctx.shadowColor = COLORS.accentCyan;
  ctx.font = '900 42px system-ui, sans-serif';
  ctx.fillText('NEON DRIFT', CANVAS_WIDTH * 0.5, cardY + 50);
  ctx.shadowBlur = 0;

  ctx.fillStyle = COLORS.accentMagenta;
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.fillText(`3-LAP TIME ATTACK  •  AZURE CIRCUIT  •  TARGET ${formatTimeMs(TARGET_TOTAL_MS)}`, CANVAS_WIDTH * 0.5, cardY + 73);

  ctx.fillStyle = COLORS.textPrimary;
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText('W / ↑  Drive     S / ↓  Brake     A / D / ← / →  Steer     R  Restart', CANVAS_WIDTH * 0.5, cardY + 104);
  ctx.fillStyle = COLORS.accentGold;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('Hold SPACE / SHIFT in turns to charge BOOST — release on straights!', CANVAS_WIDTH * 0.5, cardY + 127);

  ctx.fillStyle = COLORS.accentGreen;
  ctx.font = '900 15px system-ui, sans-serif';
  ctx.fillText('PRESS SPACE OR ENTER TO RACE', CANVAS_WIDTH * 0.5, cardY + 162);
  ctx.restore();
}

function drawPauseOverlay(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(5, 8, 18, 0.65)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  const w = 360;
  const h = 164;
  const x = (CANVAS_WIDTH - w) * 0.5;
  const y = (CANVAS_HEIGHT - h) * 0.5;
  drawHudPanel(ctx, x, y, w, h, COLORS.accentCyan);

  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.accentCyan;
  ctx.font = '900 32px system-ui, sans-serif';
  ctx.fillText('PAUSED', CANVAS_WIDTH * 0.5, y + 56);

  ctx.fillStyle = COLORS.textPrimary;
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText('P / ESC  Resume     R  Restart     M  Mute', CANVAS_WIDTH * 0.5, y + 102);

  ctx.fillStyle = COLORS.textMuted;
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText('Hold SPACE or SHIFT in turns to charge Boost', CANVAS_WIDTH * 0.5, y + 132);
  ctx.restore();
}

function drawCompleteOverlay(ctx, state) {
  const { car } = state;

  ctx.save();
  ctx.fillStyle = 'rgba(5, 8, 18, 0.52)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  const w = 486;
  const h = 264;
  const x = (CANVAS_WIDTH - w) * 0.5;
  const y = 218;

  ctx.fillStyle = 'rgba(8, 13, 28, 0.94)';
  ctx.strokeStyle = COLORS.accentGold;
  ctx.lineWidth = 2;
  ctx.shadowBlur = 24;
  ctx.shadowColor = 'rgba(255, 210, 63, 0.32)';
  drawRoundedRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.accentGold;
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText('RACE COMPLETE', CANVAS_WIDTH * 0.5, y + 40);

  const deltaTarget = car.totalTimeMs - TARGET_TOTAL_MS;
  const beatTarget = deltaTarget <= 0;
  ctx.fillStyle = beatTarget ? COLORS.accentGreen : COLORS.accentCyan;
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.fillText(
    beatTarget
      ? `TARGET BEATEN (${formatDeltaMs(deltaTarget)})  •  GOLD RANK`
      : `TARGET ${formatTimeMs(TARGET_TOTAL_MS)} (${formatDeltaMs(deltaTarget)})`,
    CANVAS_WIDTH * 0.5,
    y + 62,
  );

  // Framed stat pods for Total Time and Best Lap so numbers pop at thumbnail scale.
  drawHudPanel(ctx, x + 22, y + 76, 212, 66, 'rgba(255, 255, 255, 0.16)');
  drawHudPanel(ctx, x + w - 234, y + 76, 212, 66, 'rgba(0, 240, 255, 0.35)');

  ctx.fillStyle = '#acc4e6';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText('TOTAL TIME', x + 128, y + 95);
  ctx.fillText('BEST LAP', x + w - 128, y + 95);

  ctx.fillStyle = COLORS.textPrimary;
  ctx.font = '900 28px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(formatTimeMs(car.totalTimeMs), x + 128, y + 128);

  ctx.fillStyle = COLORS.accentCyan;
  ctx.fillText(formatTimeMs(car.bestLapMs), x + w - 128, y + 128);

  // Lap split rows.
  ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  for (let i = 0; i < car.lapTimes.length; i++) {
    const ly = y + 166 + i * 21;
    const isBest = car.lapTimes[i] === car.bestLapMs;
    ctx.fillStyle = isBest ? COLORS.accentGreen : '#acc4e6';
    ctx.fillText(
      `LAP ${i + 1}    ${formatTimeMs(car.lapTimes[i])}${isBest ? '  ★ BEST' : ''}`,
      CANVAS_WIDTH * 0.5,
      ly,
    );
  }

  ctx.fillStyle = COLORS.accentGreen;
  ctx.font = '900 14px system-ui, sans-serif';
  ctx.fillText('PRESS R OR ENTER TO RACE AGAIN', CANVAS_WIDTH * 0.5, y + 244);
  ctx.restore();
}

export function renderGame(ctx, state, audio) {
  ctx.save();
  if (state.fx.shakeIntensity > 0.1 && !state.frozen) {
    const sx = (Math.random() - 0.5) * state.fx.shakeIntensity * 2;
    const sy = (Math.random() - 0.5) * state.fx.shakeIntensity * 2;
    ctx.translate(sx, sy);
  }

  drawBackdrop(ctx);
  drawTrack(ctx, state.track, state.car, state);
  drawParticles(ctx, state.fx);
  drawCar(ctx, state.car);
  drawSpeedLinesAndTexts(ctx, state.fx);
  ctx.restore();

  drawHUD(ctx, state, audio);

  if (state.phase === 'title') {
    drawTitleOverlay(ctx);
  } else if (state.phase === 'countdown' || state.goBannerTimer > 0) {
    drawCountdownOverlay(ctx, state);
  } else if (state.phase === 'paused') {
    drawPauseOverlay(ctx);
  } else if (state.phase === 'complete') {
    drawCompleteOverlay(ctx, state);
  }
}
