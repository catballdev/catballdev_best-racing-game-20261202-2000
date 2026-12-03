// Visual particle effects, tire skid marks, speed lines, and floating callouts.

import { CANVAS_HEIGHT, CANVAS_WIDTH, COLORS } from './config.js';

export function createParticleSystem() {
  return {
    skidMarks: [],
    particles: [],
    floatingTexts: [],
    speedLines: [],
    ribbonTrail: [],
    shakeIntensity: 0,
  };
}

export function clearParticles(fx) {
  fx.skidMarks.length = 0;
  fx.particles.length = 0;
  fx.floatingTexts.length = 0;
  fx.speedLines.length = 0;
  fx.ribbonTrail.length = 0;
  fx.shakeIntensity = 0;
}

export function addSkidSegment(fx, x1, y1, x2, y2, color = 'rgba(10, 14, 24, 0.72)', width = 3.2) {
  fx.skidMarks.push({ x1, y1, x2, y2, alpha: 0.78, color, width });
  if (fx.skidMarks.length > 420) {
    fx.skidMarks.shift();
  }
}

export function spawnDriftSmoke(fx, x, y, vx, vy, chargeLevel) {
  const hot = chargeLevel >= 0.75;
  const warm = chargeLevel >= 0.35;
  const color = hot ? COLORS.accentMagenta : warm ? COLORS.accentGold : '#b8d4ec';
  fx.particles.push({
    kind: 'smoke',
    x,
    y,
    vx: vx * 0.12 + (Math.random() - 0.5) * 26,
    vy: vy * 0.12 + (Math.random() - 0.5) * 26,
    radius: 4 + Math.random() * 4,
    grow: 18,
    life: 0.38 + Math.random() * 0.18,
    maxLife: 0.56,
    color,
    alpha: hot ? 0.58 : 0.42,
  });
}

export function spawnSpark(fx, x, y, vx, vy, color = COLORS.accentGold) {
  const angle = Math.atan2(vy, vx) + (Math.random() - 0.5) * 1.1;
  const speed = 70 + Math.random() * 140;
  fx.particles.push({
    kind: 'spark',
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: 2 + Math.random() * 1.6,
    grow: -2,
    life: 0.2 + Math.random() * 0.16,
    maxLife: 0.36,
    color,
    alpha: 0.95,
  });
}

export function spawnBoostFlame(fx, x, y, backX, backY, speed) {
  const spread = (Math.random() - 0.5) * 32;
  fx.particles.push({
    kind: 'flame',
    x,
    y,
    vx: backX * (130 + speed * 0.2) + spread,
    vy: backY * (130 + speed * 0.2) + spread,
    radius: 4.5 + Math.random() * 3.5,
    grow: -8,
    life: 0.16 + Math.random() * 0.1,
    maxLife: 0.26,
    color: Math.random() > 0.35 ? COLORS.boostFlame : COLORS.boostHot,
    alpha: 0.92,
  });
}

export function addFloatingText(fx, x, y, text, color = COLORS.accentCyan) {
  fx.floatingTexts.push({
    x,
    y,
    vy: -34,
    text,
    color,
    life: 0.95,
    maxLife: 0.95,
  });
}

export function addRibbonPoint(fx, x, y, color) {
  fx.ribbonTrail.push({ x, y, color, life: 0.36, maxLife: 0.36 });
  if (fx.ribbonTrail.length > 48) {
    fx.ribbonTrail.shift();
  }
}

export function triggerScreenShake(fx, amount) {
  fx.shakeIntensity = Math.min(10, Math.max(fx.shakeIntensity, amount));
}

export function updateParticles(fx, dt, car) {
  fx.shakeIntensity = Math.max(0, fx.shakeIntensity - dt * 24);

  for (let i = fx.skidMarks.length - 1; i >= 0; i--) {
    fx.skidMarks[i].alpha -= dt * 0.035;
    if (fx.skidMarks[i].alpha <= 0.02) fx.skidMarks.splice(i, 1);
  }

  for (let i = fx.particles.length - 1; i >= 0; i--) {
    const p = fx.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.radius = Math.max(0.5, p.radius + p.grow * dt);
    p.life -= dt;
    if (p.life <= 0) fx.particles.splice(i, 1);
  }

  for (let i = fx.floatingTexts.length - 1; i >= 0; i--) {
    const t = fx.floatingTexts[i];
    t.y += t.vy * dt;
    t.life -= dt;
    if (t.life <= 0) fx.floatingTexts.splice(i, 1);
  }

  for (let i = fx.ribbonTrail.length - 1; i >= 0; i--) {
    fx.ribbonTrail[i].life -= dt;
    if (fx.ribbonTrail[i].life <= 0) fx.ribbonTrail.splice(i, 1);
  }

  // Speed lines around screen edges at high velocity or during boost.
  const speedRatio = car.speed / 220;
  const wantLines = car.boostTimer > 0 ? 18 : speedRatio > 0.68 ? Math.floor((speedRatio - 0.68) * 34) : 0;
  while (fx.speedLines.length < wantLines) {
    const edge = Math.floor(Math.random() * 4);
    let x = 0;
    let y = 0;
    if (edge === 0) { x = Math.random() * CANVAS_WIDTH; y = 10; }
    else if (edge === 1) { x = CANVAS_WIDTH - 10; y = Math.random() * CANVAS_HEIGHT; }
    else if (edge === 2) { x = Math.random() * CANVAS_WIDTH; y = CANVAS_HEIGHT - 10; }
    else { x = 10; y = Math.random() * CANVAS_HEIGHT; }
    const cx = CANVAS_WIDTH * 0.5;
    const cy = CANVAS_HEIGHT * 0.5;
    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.hypot(dx, dy) || 1;
    fx.speedLines.push({
      x,
      y,
      dx: dx / dist,
      dy: dy / dist,
      len: 28 + Math.random() * 44,
      life: 0.16 + Math.random() * 0.14,
      color: car.boostTimer > 0 ? COLORS.accentCyan : 'rgba(210, 240, 255, 0.55)',
    });
  }

  for (let i = fx.speedLines.length - 1; i >= 0; i--) {
    const l = fx.speedLines[i];
    l.x += l.dx * 760 * dt;
    l.y += l.dy * 760 * dt;
    l.life -= dt;
    if (l.life <= 0) fx.speedLines.splice(i, 1);
  }
}
