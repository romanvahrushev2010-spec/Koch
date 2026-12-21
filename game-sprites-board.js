/* JUICY ZEN — 2.5D Bonuses, Cell Layers (Honey, Ice, Crates, Portals) */
(function (global) {
  "use strict";

  const drawFruit = (...args) => global.GameSpritesFruits.drawFruit(...args);
  const drawGloss = (...args) => global.GameSpritesFruits.drawGloss(...args);

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function drawUnderlay(ctx, cell, x, y, size) {
    const pad = 2;
    const w = size - pad * 2;
    const isEven = (cell.r + cell.c) % 2 === 0;
    ctx.save();
    ctx.fillStyle = isEven ? "rgba(255, 255, 255, 0.36)" : "rgba(232, 245, 226, 0.48)";
    roundRect(ctx, x + pad, y + pad, w, w, size * 0.18);
    ctx.fill();

    if (cell.honey > 0) {
      const g = ctx.createLinearGradient(x, y, x, y + size);
      g.addColorStop(0, cell.honey === 2 ? "#ff9e00" : "#ffd166");
      g.addColorStop(1, cell.honey === 2 ? "#d96b00" : "#f4a261");
      ctx.fillStyle = g;
      roundRect(ctx, x + pad + 1, y + pad + 1, w - 2, w - 2, size * 0.16);
      ctx.fill();
      ctx.strokeStyle = cell.honey === 2 ? "#8c3b00" : "#e07a00";
      ctx.lineWidth = cell.honey === 2 ? 2.5 : 1.5;
      ctx.stroke();
    }

    if (cell.portal) {
      const cx = x + size * 0.5;
      const cy = y + size * 0.5;
      ctx.strokeStyle = cell.portal === "in" ? "#00b4d8" : "#ff7b00";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.38, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBonus(ctx, bonus, colorKey, size, time) {
    const r = size * 0.44;
    ctx.save();

    if (bonus === "rocket_h" || bonus === "rocket_v") {
      drawFruit(ctx, colorKey || "strawberry", size * 0.94);
      if (bonus === "rocket_v") ctx.rotate(Math.PI * 0.5);
      ctx.fillStyle = "rgba(255,255,255,0.88)";
      [-r * 0.42, 0, r * 0.42].forEach((offset) => {
        ctx.fillRect(-r * 0.72, offset - r * 0.08, r * 1.44, r * 0.16);
      });
      // Наконечники стрел
      ctx.fillStyle = "#fff3b0";
      ctx.beginPath();
      ctx.moveTo(r * 0.98, 0);
      ctx.lineTo(r * 0.62, -r * 0.28);
      ctx.lineTo(r * 0.62, r * 0.28);
      ctx.closePath();
      ctx.moveTo(-r * 0.98, 0);
      ctx.lineTo(-r * 0.62, -r * 0.28);
      ctx.lineTo(-r * 0.62, r * 0.28);
      ctx.closePath();
      ctx.fill();
    } else if (bonus === "drone") {
      const hover = Math.sin(time * 7) * (size * 0.04);
      ctx.translate(0, hover);
      const wingFlap = Math.sin(time * 28) * 0.35;
      ctx.fillStyle = "rgba(255,255,255,0.82)";
      ctx.save();
      ctx.rotate(-0.4 + wingFlap);
      ctx.beginPath();
      ctx.ellipse(-r * 0.55, -r * 0.25, r * 0.45, r * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.rotate(0.4 - wingFlap);
      ctx.beginPath();
      ctx.ellipse(r * 0.55, -r * 0.25, r * 0.45, r * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawFruit(ctx, colorKey || "blueberry", size * 0.86);
    } else if (bonus === "bomb") {
      const g = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
      g.addColorStop(0, "#6c757d");
      g.addColorStop(0.5, "#2b2d42");
      g.addColorStop(1, "#11131c");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, r * 0.08, r * 0.92, 0, Math.PI * 2);
      ctx.fill();
      drawGloss(ctx, -r * 0.3, -r * 0.24, r * 0.25, r * 0.12);
      // Фитиль-листик и искра
      ctx.strokeStyle = "#d4a373";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.82);
      ctx.quadraticCurveTo(r * 0.2, -r * 1.12, r * 0.42, -r * 1.02);
      ctx.stroke();
      const spark = 3 + Math.sin(time * 18) * 1.8;
      ctx.fillStyle = "#ffbe0b";
      ctx.beginPath();
      ctx.arc(r * 0.44, -r * 1.02, spark, 0, Math.PI * 2);
      ctx.fill();
    } else if (bonus === "cocktail") {
      const colors = ["#ff3b5c", "#ffd000", "#32c759", "#3b66ff", "#9b4dff"];
      const step = (Math.PI * 2) / colors.length;
      for (let i = 0; i < colors.length; i++) {
        ctx.fillStyle = colors[i];
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, r * 0.94, i * step + time * 1.5, (i + 1) * step + time * 1.5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
      ctx.stroke();
      drawGloss(ctx, -r * 0.25, -r * 0.28, r * 0.32, r * 0.15);
    }
    ctx.restore();
  }

  function drawOverlay(ctx, cell, x, y, size) {
    const pad = 3;
    const w = size - pad * 2;
    ctx.save();
    if (cell.crate > 0) {
      ctx.fillStyle = cell.crate === 2 ? "#8d5524" : "#b07d48";
      roundRect(ctx, x + pad, y + pad, w, w, size * 0.14);
      ctx.fill();
      ctx.strokeStyle = "#5c3310";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + pad + 4, y + pad + 4);
      ctx.lineTo(x + size - pad - 4, y + size - pad - 4);
      if (cell.crate === 2) {
        ctx.moveTo(x + size - pad - 4, y + pad + 4);
        ctx.lineTo(x + pad + 4, y + size - pad - 4);
      }
      ctx.stroke();
    } else if (cell.ice > 0) {
      ctx.fillStyle = "rgba(186, 238, 255, 0.46)";
      roundRect(ctx, x + pad, y + pad, w, w, size * 0.18);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.88)";
      ctx.lineWidth = 2;
      ctx.stroke();
      drawGloss(ctx, x + size * 0.32, y + size * 0.28, size * 0.16, size * 0.06, -0.6);
    }
    ctx.restore();
  }

  global.GameSpritesBoard = { drawUnderlay, drawBonus, drawOverlay };
})(window);
