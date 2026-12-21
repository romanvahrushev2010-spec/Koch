/* JUICY ZEN — 2.5D Glossy Fruit & Coconut Sprites */
(function (global) {
  "use strict";

  const PALETTE = global.FRUIT_COLORS || {
    strawberry: { main: "#ff3b5c", light: "#ff8fa3", dark: "#b51736" },
    blueberry:  { main: "#3b66ff", light: "#8ca8ff", dark: "#1d39a6" },
    lemon:      { main: "#ffd000", light: "#fff08a", dark: "#cc9900" },
    kiwi:       { main: "#32c759", light: "#98f5ae", dark: "#197a32" },
    orange:     { main: "#ff7b00", light: "#ffbe73", dark: "#b84d00" },
    grape:      { main: "#9b4dff", light: "#d2a8ff", dark: "#5b1fa6" },
    coconut:    { main: "#7a4b2a", light: "#b07d56", dark: "#4a2a14" }
  };

  function makeGrad(ctx, r, c) {
    const g = ctx.createRadialGradient(-r * 0.25, -r * 0.28, r * 0.08, 0, 0, r * 0.95);
    g.addColorStop(0, c.light);
    g.addColorStop(0.55, c.main);
    g.addColorStop(1, c.dark);
    return g;
  }

  function drawGloss(ctx, x, y, rx, ry, rot = -0.5) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = "rgba(255,255,255,0.52)";
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawLeaf(ctx, x, y, scale, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = "#38b000";
    ctx.beginPath();
    ctx.ellipse(scale * 0.5, 0, scale * 0.55, scale * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawFruit(ctx, key, size) {
    const r = size * 0.44;
    const c = PALETTE[key] || PALETTE.strawberry;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.22)";
    ctx.shadowBlur = size * 0.1;
    ctx.shadowOffsetY = size * 0.06;

    if (key === "strawberry") {
      ctx.fillStyle = makeGrad(ctx, r, c);
      ctx.beginPath();
      ctx.moveTo(0, r * 1.05);
      ctx.bezierCurveTo(-r * 1.15, r * 0.3, -r * 1.05, -r * 0.85, 0, -r * 0.65);
      ctx.bezierCurveTo(r * 1.05, -r * 0.85, r * 1.15, r * 0.3, 0, r * 1.05);
      ctx.fill();
      ctx.shadowColor = "transparent";
      drawLeaf(ctx, 0, -r * 0.72, r * 0.55, -0.35);
      drawLeaf(ctx, 0, -r * 0.72, r * 0.55, 3.49);
      ctx.fillStyle = "#ffe66d";
      [[-0.32, -0.15], [0.32, -0.15], [0, 0.12], [-0.22, 0.42], [0.22, 0.42]].forEach(([sx, sy]) => {
        ctx.beginPath();
        ctx.ellipse(sx * r, sy * r, r * 0.055, r * 0.09, 0, 0, Math.PI * 2);
        ctx.fill();
      });
      drawGloss(ctx, -r * 0.34, -r * 0.28, r * 0.22, r * 0.11);
    } else if (key === "blueberry") {
      ctx.fillStyle = makeGrad(ctx, r, c);
      ctx.beginPath();
      ctx.arc(0, r * 0.05, r * 0.92, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.fillStyle = c.dark;
      ctx.beginPath();
      ctx.moveTo(-r * 0.3, -r * 0.78);
      ctx.lineTo(-r * 0.15, -r * 1.02);
      ctx.lineTo(0, -r * 0.82);
      ctx.lineTo(r * 0.15, -r * 1.02);
      ctx.lineTo(r * 0.3, -r * 0.78);
      ctx.closePath();
      ctx.fill();
      drawGloss(ctx, -r * 0.3, -r * 0.26, r * 0.26, r * 0.14);
    } else if (key === "lemon") {
      ctx.rotate(-0.45);
      ctx.fillStyle = makeGrad(ctx, r, c);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.05, r * 0.74, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-r * 1.04, 0, r * 0.16, 0, Math.PI * 2);
      ctx.arc(r * 1.04, 0, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = "transparent";
      drawGloss(ctx, -r * 0.25, -r * 0.25, r * 0.32, r * 0.12, 0);
    } else if (key === "kiwi") {
      ctx.fillStyle = "#6f4e37";
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.fillStyle = makeGrad(ctx, r * 0.86, c);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#eaffd0";
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.36, r * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1b261d";
      for (let i = 0; i < 10; i++) {
        const a = (Math.PI * 2 * i) / 10;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 0.52, Math.sin(a) * r * 0.46, r * 0.045, 0, Math.PI * 2);
        ctx.fill();
      }
      drawGloss(ctx, -r * 0.28, -r * 0.3, r * 0.24, r * 0.11);
    } else if (key === "orange") {
      ctx.fillStyle = makeGrad(ctx, r, c);
      ctx.beginPath();
      ctx.arc(0, r * 0.05, r * 0.94, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = "transparent";
      drawLeaf(ctx, 0, -r * 0.85, r * 0.62, -0.4);
      drawGloss(ctx, -r * 0.3, -r * 0.26, r * 0.28, r * 0.14);
    } else if (key === "grape") {
      ctx.fillStyle = makeGrad(ctx, r, c);
      const berries = [[0, -0.45], [-0.36, -0.18], [0.36, -0.18], [-0.24, 0.24], [0.24, 0.24], [0, 0.62]];
      berries.forEach(([bx, by]) => {
        ctx.beginPath();
        ctx.arc(bx * r, by * r, r * 0.36, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.shadowColor = "transparent";
      drawLeaf(ctx, 0, -r * 0.82, r * 0.55, -0.3);
      berries.slice(0, 4).forEach(([bx, by]) => {
        drawGloss(ctx, bx * r - r * 0.1, by * r - r * 0.1, r * 0.1, r * 0.06);
      });
    } else if (key === "coconut") {
      ctx.fillStyle = makeGrad(ctx, r, c);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.fillStyle = "#3a1f0d";
      [[-0.22, -0.18], [0.2, -0.15], [0, 0.18]].forEach(([ex, ey]) => {
        ctx.beginPath();
        ctx.arc(ex * r, ey * r, r * 0.11, 0, Math.PI * 2);
        ctx.fill();
      });
      drawGloss(ctx, -r * 0.3, -r * 0.3, r * 0.24, r * 0.12);
    }
    ctx.restore();
  }

  global.GameSpritesFruits = { drawFruit, drawGloss, drawLeaf };
})(window);
