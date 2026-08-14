// ============================================================
// src/fx.js — 粒子特效 + WebAudio 音效
// ============================================================

// ---------- 背景粒子（浮动金尘） ----------
export function initBackground(canvas) {
  const ctx = canvas.getContext('2d');
  let w, h, particles = [];

  function resize() {
    w = canvas.width = canvas.offsetWidth || window.innerWidth;
    h = canvas.height = canvas.offsetHeight || window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  const COUNT = 60;
  for (let i = 0; i < COUNT; i++) {
    particles.push({
      x: Math.random() * w,
      y: Math.random() * h,
      r: Math.random() * 2 + 0.5,
      vy: -Math.random() * 0.4 - 0.05,
      vx: (Math.random() - 0.5) * 0.15,
      a: Math.random() * 0.35 + 0.1,
      hue: Math.random() < 0.75 ? 45 : 15,
    });
  }

  function frame() {
    ctx.clearRect(0, 0, w, h);
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
      if (p.x < -10) p.x = w + 10;
      if (p.x > w + 10) p.x = -10;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${p.hue}, 80%, 65%, ${p.a})`;
      ctx.shadowColor = `hsla(${p.hue}, 90%, 60%, 0.8)`;
      ctx.shadowBlur = 6;
      ctx.fill();
    }
    requestAnimationFrame(frame);
  }
  frame();
}

// ---------- 前景特效粒子系统 ----------
export class Fx {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.running = false;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    this.canvas.width = this.canvas.offsetWidth || window.innerWidth;
    this.canvas.height = this.canvas.offsetHeight || window.innerHeight;
  }

  // 在指定屏幕坐标爆炸粒子
  burst(x, y, opts = {}) {
    const {
      count = 18,
      colors = ['#ffd75e', '#ff9f43', '#ff6b6b', '#fff'],
      speed = 6,
      size = 4,
      gravity = 0.12,
    } = opts;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = speed * (0.4 + Math.random() * 0.9);
      this.particles.push({
        x, y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - 2,
        life: 1,
        decay: 0.015 + Math.random() * 0.02,
        size: size * (0.6 + Math.random() * 0.8),
        color: colors[Math.floor(Math.random() * colors.length)],
        gravity,
        spin: (Math.random() - 0.5) * 0.3,
      });
    }
    if (!this.running) this.start();
  }

  // 胜利烟花
  fireworks() {
    let shots = 12;
    const timer = setInterval(() => {
      if (shots-- <= 0) { clearInterval(timer); return; }
      this.burst(
        Math.random() * this.canvas.width,
        Math.random() * this.canvas.height * 0.7,
        { count: 40, speed: 9, size: 5, colors: ['#ffd75e', '#ff8a5c', '#7ae0ff', '#ff7ab8', '#b3ff7a'] },
      );
    }, 260);
  }

  // 落子涟漪（在棋盘元素坐标）
  ripple(el, x, y) {
    const r = document.createElement('div');
    r.className = 'ripple';
    r.style.left = x + 'px';
    r.style.top = y + 'px';
    el.appendChild(r);
    setTimeout(() => r.remove(), 650);
  }

  frame() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.particles = this.particles.filter(p => p.life > 0);
    for (const p of this.particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.vx *= 0.99;
      p.vy *= 0.99;
      p.life -= p.decay;
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.01, p.size * p.life), 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 12;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (this.particles.length) requestAnimationFrame(() => this.frame());
    else this.running = false;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.frame();
  }
}

// ---------- WebAudio 音效 ----------
let audioCtx = null;

function getCtx() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch (e) { audioCtx = null; }
  }
  return audioCtx;
}

export function resumeAudio() {
  const c = getCtx();
  if (c && c.state === 'suspended') c.resume();
}

function tone(freq, dur, type = 'sine', vol = 0.15, when = 0) {
  const c = getCtx();
  if (!c) return;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, c.currentTime + when);
  gain.gain.setValueAtTime(0, c.currentTime + when);
  gain.gain.linearRampToValueAtTime(vol, c.currentTime + when + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + when + dur);
  osc.connect(gain).connect(c.destination);
  osc.start(c.currentTime + when);
  osc.stop(c.currentTime + when + dur + 0.05);
}

export const sfx = {
  select() { tone(660, 0.06, 'triangle', 0.08); },
  move() { tone(320, 0.09, 'triangle', 0.18); tone(480, 0.05, 'sine', 0.08, 0.02); },
  capture() { tone(140, 0.16, 'sawtooth', 0.14); tone(90, 0.2, 'square', 0.1, 0.02); },
  check() { tone(880, 0.12, 'square', 0.12); tone(1100, 0.12, 'square', 0.12, 0.13); },
  win() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.16, i * 0.16));
  },
  lose() {
    [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.15, i * 0.2));
  },
};
