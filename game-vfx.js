/* JUICY ZEN — VFX, Particle Pool, Bezier UI Flight & Screen Shake */
(function (global) {
  "use strict";

  const FRUIT_COLORS = {
    strawberry: { main: "#ff3b5c", light: "#ff8fa3", dark: "#b51736", juice: "#ff4769" },
    blueberry:  { main: "#3b66ff", light: "#8ca8ff", dark: "#1d39a6", juice: "#4d74ff" },
    lemon:      { main: "#ffd000", light: "#fff08a", dark: "#cc9900", juice: "#ffe033" },
    kiwi:       { main: "#32c759", light: "#98f5ae", dark: "#197a32", juice: "#4cd964" },
    orange:     { main: "#ff7b00", light: "#ffbe73", dark: "#b84d00", juice: "#ff9500" },
    grape:      { main: "#9b4dff", light: "#d2a8ff", dark: "#5b1fa6", juice: "#af52de" },
    coconut:    { main: "#7a4b2a", light: "#b07d56", dark: "#4a2a14", juice: "#e8d8c8" }
  };

  class VFXSystem {
    constructor(poolSize = 400) {
      this.pool = Array.from({ length: poolSize }, () => ({
        active: false, kind: "drop", x: 0, y: 0, vx: 0, vy: 0,
        size: 6, color: "#fff", alpha: 1, life: 0, maxLife: 0.4,
        rot: 0, vRot: 0, drag: 0.92, gravity: 280
      }));
      this.flyers = [];
      this.beams = [];
      this.shakeTime = 0;
      this.shakeDuration = 0;
      this.shakeAmp = 0;
      this.hitStop = 0;
    }

    spawnParticle(cfg) {
      for (let i = 0; i < this.pool.length; i++) {
        const p = this.pool[i];
        if (!p.active) {
          p.active = true;
          p.kind = cfg.kind || "drop";
          p.x = cfg.x || 0;
          p.y = cfg.y || 0;
          p.vx = cfg.vx || 0;
          p.vy = cfg.vy || 0;
          p.size = cfg.size || 6;
          p.color = cfg.color || "#ffffff";
          p.alpha = 1;
          p.life = 0;
          p.maxLife = cfg.maxLife || 0.4;
          p.rot = cfg.rot || 0;
          p.vRot = cfg.vRot || 0;
          p.drag = cfg.drag !== undefined ? cfg.drag : 0.92;
          p.gravity = cfg.gravity !== undefined ? cfg.gravity : 260;
          return p;
        }
      }
      return null;
    }

    burstFruit(x, y, fruitKey, cellSize) {
      const palette = FRUIT_COLORS[fruitKey] || FRUIT_COLORS.strawberry;
      // Кольцо ударной волны (0 -> 1.4 клетки за 220 мс)
      this.spawnParticle({
        kind: "ring", x, y, size: cellSize * 1.4,
        color: palette.light, maxLife: 0.22, drag: 1, gravity: 0
      });

      // 8 капель сока с замедлением (drag: 0.92)
      const drops = 8;
      for (let i = 0; i < drops; i++) {
        const ang = (Math.PI * 2 * i) / drops + (Math.random() - 0.5) * 0.4;
        const spd = cellSize * (2.4 + Math.random() * 2.6);
        this.spawnParticle({
          kind: "drop", x, y,
          vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 40,
          size: cellSize * (0.08 + Math.random() * 0.06),
          color: palette.juice, maxLife: 0.36 + Math.random() * 0.14,
          drag: 0.92, gravity: 320
        });
      }

      // 3 вращающихся кусочка мякоти / листика
      for (let i = 0; i < 3; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = cellSize * (1.8 + Math.random() * 2.0);
        this.spawnParticle({
          kind: "pulp", x, y,
          vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 60,
          size: cellSize * 0.13,
          color: i === 0 ? "#52c41a" : palette.main,
          rot: Math.random() * 6.28, vRot: (Math.random() - 0.5) * 14,
          maxLife: 0.45, drag: 0.92, gravity: 360
        });
      }
    }

    spawnBeam(x1, y1, x2, y2, color = "#fff3a1", width = 8) {
      this.beams.push({ x1, y1, x2, y2, color, width, life: 0, maxLife: 0.24 });
    }

    spawnGoalFlyer(startX, startY, targetX, targetY, fruitKey, onArrive) {
      const midX = (startX + targetX) * 0.5 + (Math.random() - 0.5) * 140;
      const midY = Math.min(startY, targetY) - 60 - Math.random() * 50;
      this.flyers.push({
        sx: startX, sy: startY, cx: midX, cy: midY, tx: targetX, ty: targetY,
        fruitKey, t: 0, duration: 0.48, onArrive
      });
    }

    triggerShake(amp = 4.5, duration = 0.24, hitStopSec = 0) {
      this.shakeAmp = Math.max(this.shakeAmp, amp);
      this.shakeDuration = Math.max(this.shakeDuration, duration);
      this.shakeTime = 0;
      if (hitStopSec > 0) this.hitStop = Math.max(this.hitStop, hitStopSec);
    }

    update(dt) {
      if (this.hitStop > 0) {
        this.hitStop = Math.max(0, this.hitStop - dt);
        return;
      }

      if (this.shakeDuration > 0) {
        this.shakeTime += dt;
        if (this.shakeTime >= this.shakeDuration) {
          this.shakeDuration = 0;
          this.shakeAmp = 0;
        }
      }

      const dragFactor = Math.pow(0.92, dt * 60);
      for (let i = 0; i < this.pool.length; i++) {
        const p = this.pool[i];
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          continue;
        }
        if (p.kind !== "ring") {
          p.vx *= dragFactor;
          p.vy = p.vy * dragFactor + p.gravity * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rot += p.vRot * dt;
        }
        p.alpha = 1 - p.life / p.maxLife;
      }

      for (let i = this.beams.length - 1; i >= 0; i--) {
        const b = this.beams[i];
        b.life += dt;
        if (b.life >= b.maxLife) this.beams.splice(i, 1);
      }

      for (let i = this.flyers.length - 1; i >= 0; i--) {
        const f = this.flyers[i];
        f.t += dt / f.duration;
        if (f.t >= 1) {
          if (typeof f.onArrive === "function") f.onArrive();
          this.flyers.splice(i, 1);
        }
      }
    }

    getShakeOffset() {
      if (this.shakeDuration <= 0) return { x: 0, y: 0 };
      const t = this.shakeTime;
      const decay = Math.exp(-9 * t);
      const mag = this.shakeAmp * decay;
      return {
        x: Math.sin(t * 68) * mag,
        y: Math.cos(t * 54) * mag
      };
    }

    render(ctx, drawFruitFn) {
      // Лучи бонусов
      for (let i = 0; i < this.beams.length; i++) {
        const b = this.beams[i];
        const a = 1 - b.life / b.maxLife;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.strokeStyle = b.color;
        ctx.lineWidth = b.width * (0.5 + a * 0.8);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
        ctx.restore();
      }

      // Частицы пула
      for (let i = 0; i < this.pool.length; i++) {
        const p = this.pool[i];
        if (!p.active) continue;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        if (p.kind === "ring") {
          const progress = p.life / p.maxLife;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 3 * (1 - progress);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.5 * progress, 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.kind === "drop") {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size * 0.6, -p.size * 0.35, p.size * 1.2, p.size * 0.7);
        }
        ctx.restore();
      }

      // Летящие в UI цели (Bezier Fly-to-UI)
      for (let i = 0; i < this.flyers.length; i++) {
        const f = this.flyers[i];
        const t = Math.min(1, f.t);
        const inv = 1 - t;
        const x = inv * inv * f.sx + 2 * inv * t * f.cx + t * t * f.tx;
        const y = inv * inv * f.sy + 2 * inv * t * f.cy + t * t * f.ty;
        const scale = 1.15 - 0.35 * t;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(scale, scale);
        drawFruitFn(ctx, f.fruitKey, 34);
        ctx.restore();
      }
    }
  }

  global.FRUIT_COLORS = FRUIT_COLORS;
  global.VFXSystem = VFXSystem;
})(window);
