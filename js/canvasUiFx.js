export class CanvasUiFx {
  constructor({ container, canvas, trackedIds = [] }) {
    this.container = container;
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.trackedElements = trackedIds
      .map((id) => document.getElementById(id))
      .filter(Boolean);

    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.pointer = { x: 0.5, y: 0.5, active: false };
    this.particles = [];
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    this._resize();
    this._bindEvents();
  }

  _bindEvents() {
    if (!this.container) return;

    this._onResize = () => this._resize();
    window.addEventListener('resize', this._onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(this._onResize);
      this._ro.observe(this.container);
    }

    this.container.addEventListener('pointermove', (e) => {
      const rect = this.container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      this.pointer.x = (e.clientX - rect.left) / rect.width;
      this.pointer.y = (e.clientY - rect.top) / rect.height;
      this.pointer.active = true;
    });

    this.container.addEventListener('pointerleave', () => {
      this.pointer.active = false;
    });
  }

  _resize() {
    if (!this.container || !this.canvas) return;
    const rect = this.container.getBoundingClientRect();
    this.width = Math.max(1, Math.round(rect.width));
    this.height = Math.max(1, Math.round(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  }

  burst(kind = 'star', originNormX = 0.5, originNormY = 0.5) {
    if (this.reducedMotion || !this.width || !this.height) return;

    const cx = originNormX * this.width;
    const cy = originNormY * this.height;

    const palettes = {
      star: ['#f3c978', '#fff4d2', '#ffe09b'],
      unlock: ['#f3c978', '#3de6d8', '#fff6dc'],
      heart: ['#ff8fa3', '#f3c978', '#e04f6b'],
      save: ['#f3c978', '#fff8eb', '#e8ba62'],
    };
    const colors = palettes[kind] || palettes.star;
    const count = kind === 'unlock' ? 28 : 18;

    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const speed = (kind === 'unlock' ? 110 : 80) + Math.random() * 90;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (kind === 'heart' ? 40 : 18),
        size: 1.6 + Math.random() * 2.4,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.45,
        color: colors[i % colors.length],
        isHeart: kind === 'heart' && i % 3 === 0,
      });
    }
  }

  _drawPillSpecular(ctx, rect, containerRect, elapsed) {
    if (rect.width < 10 || rect.height < 10) return;
    const x = rect.left - containerRect.left;
    const y = rect.top - containerRect.top;
    const w = rect.width;
    const h = rect.height;
    const r = h / 2;

    // Subtle Lumen-inspired rotating hairline highlight around CTA pill
    const angle = this.reducedMotion ? 0.6 : elapsed * 1.15;
    const lx = x + w * 0.5 + Math.cos(angle) * (w * 0.36);
    const ly = y + h * 0.5 + Math.sin(angle) * (h * 0.42);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.clip();

    // Specular rim arc
    const rimGrad = ctx.createRadialGradient(lx, ly, 2, lx, ly, w * 0.55);
    rimGrad.addColorStop(0, 'rgba(255, 245, 214, 0.32)');
    rimGrad.addColorStop(0.45, 'rgba(243, 201, 120, 0.12)');
    rimGrad.addColorStop(1, 'rgba(243, 201, 120, 0)');

    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, r);
    ctx.stroke();

    // Pointer-reactive soft metallic sheen across CTA surface
    if (this.pointer.active) {
      const px = this.pointer.x * this.width;
      const py = this.pointer.y * this.height;
      const dist = Math.hypot(px - (x + w * 0.5), py - (y + h * 0.5));
      if (dist < 140) {
        const sheen = ctx.createRadialGradient(px, py, 2, px, py, 75);
        sheen.addColorStop(0, 'rgba(255, 248, 226, 0.22)');
        sheen.addColorStop(1, 'rgba(255, 248, 226, 0)');
        ctx.fillStyle = sheen;
        ctx.fillRect(x, y, w, h);
      }
    }

    ctx.restore();
  }

  render(dt, elapsed) {
    if (!this.ctx || !this.container) return;
    const ctx = this.ctx;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    const containerRect = this.container.getBoundingClientRect();

    // 1. Tracked CTA Specular Hairlines
    for (const el of this.trackedElements) {
      if (!el || el.offsetParent === null) continue;
      const rect = el.getBoundingClientRect();
      this._drawPillSpecular(ctx, rect, containerRect, elapsed);
    }

    // 2. Celebratory Micro-Particles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }

      const progress = p.life / p.maxLife;
      const alpha = (1 - progress) * (1 - progress);
      p.vx *= 0.96;
      p.vy += 85 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.isHeart) {
        ctx.font = `${Math.round(p.size * 4)}px serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('♥', p.x, p.y);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this._ro?.disconnect();
  }
}
