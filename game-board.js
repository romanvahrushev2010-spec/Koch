/* JUICY ZEN — Board Logic, Match Detection, Gravity Physics, Bonuses & Super Combos */
(function (global) {
  "use strict";

  const G_ACCEL = 38;
  const V_INIT = 2;
  const V_MAX = 18;

  class GameBoard {
    constructor(vfx, audio) {
      this.vfx = vfx;
      this.audio = audio;
      this.grid = [];
      this.rows = 8;
      this.cols = 8;
      this.colors = ["strawberry", "blueberry", "lemon", "kiwi", "orange"];
      this.combo = 0;
      this.onGoalProgress = null;
      this.onScore = null;
      this.cellPx = 48;
      this.offsetX = 0;
      this.offsetY = 0;
    }

    init(levelData) {
      this.rows = levelData.gridHeight;
      this.cols = levelData.gridWidth;
      this.colors = levelData.availableFruits.slice();
      this.combo = 0;
      this.grid = [];
      const portalsIn = [];
      const portalsOut = [];

      for (let r = 0; r < this.rows; r++) {
        const rowTokens = levelData.layout[r].split(",");
        const row = [];
        for (let c = 0; c < this.cols; c++) {
          const tok = (rowTokens[c] || "1").trim();
          const cell = {
            r, c, active: tok !== "0",
            honey: tok === "H2" ? 2 : (tok === "H" ? 1 : 0),
            ice: tok === "I" ? 1 : 0,
            crate: tok === "B2" ? 2 : (tok === "B" ? 1 : 0),
            portal: tok === "PI" ? "in" : (tok === "PO" ? "out" : null),
            item: null
          };
          if (cell.portal === "in") portalsIn.push(cell);
          if (cell.portal === "out") portalsOut.push(cell);

          if (cell.active && cell.crate === 0) {
            if (tok === "C") {
              cell.item = this.makeItem("coconut", r, c, null);
            } else if (tok === "BI") {
              cell.ice = 1;
              cell.item = this.makeItem(this.pickSafeColor(r, c), r, c, "bomb");
            } else {
              cell.item = this.makeItem(this.pickSafeColor(r, c), r, c, null);
            }
          }
          row.push(cell);
        }
        this.grid.push(row);
      }

      portalsIn.forEach((pIn, idx) => {
        if (portalsOut[idx]) pIn.portalTarget = { r: portalsOut[idx].r, c: portalsOut[idx].c };
      });

      if (!this.hasValidMoves()) this.shuffle(true);
    }

    makeItem(color, r, c, bonus) {
      return {
        color, bonus,
        x: c, y: r, vy: 0, delay: 0,
        scaleX: 1, scaleY: 1, bounceTimer: 0,
        falling: false
      };
    }

    pickSafeColor(r, c) {
      const forbidden = new Set();
      if (c >= 2) {
        const a = this.grid[r]?.[c - 1]?.item;
        const b = this.grid[r]?.[c - 2]?.item;
        if (a && b && a.color === b.color) forbidden.add(a.color);
      }
      if (r >= 2) {
        const a = this.grid[r - 1]?.[c]?.item;
        const b = this.grid[r - 2]?.[c]?.item;
        if (a && b && a.color === b.color) forbidden.add(a.color);
      }
      const pool = this.colors.filter((col) => !forbidden.has(col));
      const list = pool.length ? pool : this.colors;
      return list[Math.floor(Math.random() * list.length)];
    }

    inBounds(r, c) {
      return r >= 0 && r < this.rows && c >= 0 && c < this.cols;
    }

    getCell(r, c) {
      return this.inBounds(r, c) ? this.grid[r][c] : null;
    }

    canMove(r, c) {
      const cell = this.getCell(r, c);
      return !!(cell && cell.active && cell.crate === 0 && cell.ice === 0 && cell.item);
    }

    cellCenterPx(r, c) {
      return {
        x: this.offsetX + (c + 0.5) * this.cellPx,
        y: this.offsetY + (r + 0.5) * this.cellPx
      };
    }

    findMatches() {
      const visited = Array.from({ length: this.rows }, () => Array(this.cols).fill(false));
      const rawGroups = [];

      // Горизонтальные и вертикальные линии 3+
      for (let r = 0; r < this.rows; r++) {
        let c = 0;
        while (c < this.cols) {
          const it = this.grid[r][c].item;
          if (!it || it.color === "coconut" || it.bonus === "cocktail") { c++; continue; }
          let end = c + 1;
          while (end < this.cols && this.grid[r][end].item?.color === it.color) end++;
          if (end - c >= 3) {
            const cells = [];
            for (let k = c; k < end; k++) cells.push({ r, c: k });
            rawGroups.push({ type: "line_h", len: end - c, color: it.color, cells });
          }
          c = end;
        }
      }

      for (let c = 0; c < this.cols; c++) {
        let r = 0;
        while (r < this.rows) {
          const it = this.grid[r][c].item;
          if (!it || it.color === "coconut" || it.bonus === "cocktail") { r++; continue; }
          let end = r + 1;
          while (end < this.rows && this.grid[end][c].item?.color === it.color) end++;
          if (end - r >= 3) {
            const cells = [];
            for (let k = r; k < end; k++) cells.push({ r: k, c });
            rawGroups.push({ type: "line_v", len: end - r, color: it.color, cells });
          }
          r = end;
        }
      }

      // Квадраты 2x2
      for (let r = 0; r < this.rows - 1; r++) {
        for (let c = 0; c < this.cols - 1; c++) {
          const col = this.grid[r][c].item?.color;
          if (!col || col === "coconut") continue;
          if (
            this.grid[r][c + 1].item?.color === col &&
            this.grid[r + 1][c].item?.color === col &&
            this.grid[r + 1][c + 1].item?.color === col
          ) {
            rawGroups.push({
              type: "square", len: 4, color: col,
              cells: [{ r, c }, { r, c: c + 1 }, { r: r + 1, c }, { r: r + 1, c: c + 1 }]
            });
          }
        }
      }

      // Объединение пересекающихся групп одного цвета (приоритет форм T/L -> bomb, 5 -> cocktail)
      const merged = [];
      const used = Array(rawGroups.length).fill(false);

      for (let i = 0; i < rawGroups.length; i++) {
        if (used[i]) continue;
        used[i] = true;
        const cluster = [rawGroups[i]];
        const cellMap = new Map();
        rawGroups[i].cells.forEach((pt) => cellMap.set(`${pt.r},${pt.c}`, pt));

        let added = true;
        while (added) {
          added = false;
          for (let j = i + 1; j < rawGroups.length; j++) {
            if (used[j] || rawGroups[j].color !== rawGroups[i].color) continue;
            if (rawGroups[j].cells.some((pt) => cellMap.has(`${pt.r},${pt.c}`))) {
              used[j] = true;
              cluster.push(rawGroups[j]);
              rawGroups[j].cells.forEach((pt) => cellMap.set(`${pt.r},${pt.c}`, pt));
              added = true;
            }
          }
        }

        const hasLine5 = cluster.some((g) => g.len >= 5);
        const hasLine4 = cluster.some((g) => g.len === 4);
        const hasH = cluster.some((g) => g.type === "line_h");
        const hasV = cluster.some((g) => g.type === "line_v");
        const hasSq = cluster.some((g) => g.type === "square");

        let bonus = null;
        if (hasLine5) bonus = "cocktail";
        else if (hasH && hasV) bonus = "bomb";
        else if (hasLine4) {
          const line4 = cluster.find((g) => g.len === 4);
          bonus = line4.type === "line_h" ? "rocket_v" : "rocket_h";
        } else if (hasSq) bonus = "drone";

        merged.push({
          color: rawGroups[i].color,
          bonus,
          cells: Array.from(cellMap.values())
        });
      }
      return merged;
    }

    damageAdjacent(r, c) {
      [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dr, dc]) => {
        const adj = this.getCell(r + dr, c + dc);
        if (!adj || !adj.active) return;
        if (adj.crate > 0) {
          adj.crate--;
          this.audio?.playIce?.();
          if (adj.crate === 0 && this.onGoalProgress) this.onGoalProgress("clear_blocker", "crate", 1, this.cellCenterPx(adj.r, adj.c));
        }
      });
    }

    destroyCell(r, c, fromExplosion = false) {
      const cell = this.getCell(r, c);
      if (!cell || !cell.active) return;
      const px = this.cellCenterPx(r, c);

      if (cell.crate > 0) {
        if (fromExplosion) {
          cell.crate--;
          this.audio?.playIce?.();
          if (cell.crate === 0 && this.onGoalProgress) this.onGoalProgress("clear_blocker", "crate", 1, px);
        }
        return;
      }

      if (cell.ice > 0) {
        cell.ice--;
        this.audio?.playIce?.();
        this.vfx?.spawnPop(px.x, px.y, "blueberry", this.cellPx);
        return;
      }

      if (cell.honey > 0) {
        cell.honey--;
        if (cell.honey === 0 && this.onGoalProgress) this.onGoalProgress("clear_underlay", "honey", 1, px);
      }

      const it = cell.item;
      if (!it || it.color === "coconut") return;

      cell.item = null;
      this.vfx?.spawnPop(px.x, px.y, it.color, this.cellPx);
      if (this.onScore) this.onScore(30 * Math.max(1, this.combo));
      if (this.onGoalProgress) this.onGoalProgress("collect_fruit", it.color, 1, px);

      if (it.bonus) this.triggerBonus(r, c, it.bonus, it.color);
    }

    triggerBonus(r, c, bonus, color) {
      const px = this.cellCenterPx(r, c);
      if (bonus === "rocket_h") {
        this.audio?.playRocket?.();
        for (let col = 0; col < this.cols; col++) this.destroyCell(r, col, true);
      } else if (bonus === "rocket_v") {
        this.audio?.playRocket?.();
        for (let row = 0; row < this.rows; row++) this.destroyCell(row, c, true);
      } else if (bonus === "bomb") {
        this.audio?.playBomb?.();
        this.vfx?.triggerShake(4.5, 0.25, 0.05);
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) this.destroyCell(r + dr, c + dc, true);
        }
      } else if (bonus === "drone") {
        this.audio?.playDrone?.();
        [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dr, dc]) => this.destroyCell(r + dr, c + dc, true));
        const target = this.findBestDroneTarget();
        if (target) this.destroyCell(target.r, target.c, true);
      } else if (bonus === "cocktail") {
        this.audio?.playCocktail?.();
        const targetColor = color || this.colors[0];
        for (let row = 0; row < this.rows; row++) {
          for (let col = 0; col < this.cols; col++) {
            if (this.grid[row][col].item?.color === targetColor) this.destroyCell(row, col, true);
          }
        }
      }
    }

    triggerSuperCombo(r1, c1, r2, c2) {
      const a = this.grid[r1][c1].item;
      const b = this.grid[r2][c2].item;
      if (!a || !b) return false;

      // Коктейль + обычный фрукт
      if ((a.bonus === "cocktail") !== (b.bonus === "cocktail") && (!a.bonus || !b.bonus)) {
        const targetColor = a.bonus === "cocktail" ? b.color : a.color;
        this.grid[r1][c1].item = null;
        this.grid[r2][c2].item = null;
        this.triggerBonus(r2, c2, "cocktail", targetColor);
        return true;
      }

      if (!a.bonus || !b.bonus) return false;
      const pair = [a.bonus, b.bonus].sort().join("+");
      this.grid[r1][c1].item = null;
      this.grid[r2][c2].item = null;
      this.vfx?.triggerShake(5.5, 0.35, 0.08);

      if (pair.includes("cocktail+cocktail")) {
        this.audio?.playCocktail?.();
        for (let r = 0; r < this.rows; r++) {
          for (let c = 0; c < this.cols; c++) this.destroyCell(r, c, true);
        }
      } else if (pair.includes("cocktail")) {
        const mod = a.bonus === "cocktail" ? b.bonus : a.bonus;
        const freqColor = this.getMostFrequentColor();
        this.audio?.playCocktail?.();
        for (let r = 0; r < this.rows; r++) {
          for (let c = 0; c < this.cols; c++) {
            const it = this.grid[r][c].item;
            if (it && it.color === freqColor) {
              it.bonus = mod.startsWith("rocket") ? (Math.random() < 0.5 ? "rocket_h" : "rocket_v") : mod;
              this.destroyCell(r, c, true);
            }
          }
        }
      } else if (pair === "bomb+bomb") {
        this.audio?.playBomb?.();
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) this.destroyCell(r2 + dr, c2 + dc, true);
        }
      } else if (pair.includes("bomb") && pair.includes("rocket")) {
        this.audio?.playBomb?.();
        for (let dr = -1; dr <= 1; dr++) {
          for (let col = 0; col < this.cols; col++) this.destroyCell(r2 + dr, col, true);
        }
        for (let dc = -1; dc <= 1; dc++) {
          for (let row = 0; row < this.rows; row++) this.destroyCell(row, c2 + dc, true);
        }
      } else if (pair.includes("rocket_h") && pair.includes("rocket_v")) {
        this.triggerBonus(r2, c2, "rocket_h");
        this.triggerBonus(r2, c2, "rocket_v");
      } else if (pair.includes("drone")) {
        const payload = a.bonus === "drone" ? b.bonus : a.bonus;
        const target = this.findBestDroneTarget() || { r: r2, c: c2 };
        this.triggerBonus(target.r, target.c, payload);
      }
      return true;
    }

    findBestDroneTarget() {
      const candidates = [];
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const cell = this.grid[r][c];
          if (!cell.active) continue;
          if (cell.honey > 0 || cell.ice > 0 || cell.crate > 0) candidates.push({ r, c });
        }
      }
      return candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : null;
    }

    getMostFrequentColor() {
      const counts = {};
      let best = this.colors[0];
      let max = -1;
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const col = this.grid[r][c].item?.color;
          if (col && col !== "coconut") {
            counts[col] = (counts[col] || 0) + 1;
            if (counts[col] > max) { max = counts[col]; best = col; }
          }
        }
      }
      return best;
    }

    applyGravity() {
      let moved = false;
      for (let c = 0; c < this.cols; c++) {
        let waveIdx = 0;
        for (let r = this.rows - 1; r >= 0; r--) {
          const cell = this.grid[r][c];
          if (!cell.active || cell.crate > 0 || cell.ice > 0 || cell.item) continue;

          for (let above = r - 1; above >= 0; above--) {
            const topCell = this.grid[above][c];
            if (!topCell.active) continue;
            if (topCell.crate > 0 || topCell.ice > 0) break;
            if (topCell.item) {
              cell.item = topCell.item;
              topCell.item = null;
              cell.item.falling = true;
              cell.item.vy = V_INIT;
              cell.item.delay = waveIdx * 0.02;
              waveIdx++;
              moved = true;
              break;
            }
          }
        }

        // Генерация новых фруктов сверху
        for (let r = this.rows - 1; r >= 0; r--) {
          const cell = this.grid[r][c];
          if (!cell.active) continue;
          if (cell.crate > 0 || cell.ice > 0) break;
          if (!cell.item) {
            const it = this.makeItem(this.colors[Math.floor(Math.random() * this.colors.length)], -1 - waveIdx * 0.8, c, null);
            it.falling = true;
            it.vy = V_INIT;
            it.delay = waveIdx * 0.02;
            cell.item = it;
            waveIdx++;
            moved = true;
          }
        }
      }

      // Проверка кокосов на нижнем ряду
      for (let c = 0; c < this.cols; c++) {
        for (let r = this.rows - 1; r >= 0; r--) {
          const cell = this.grid[r][c];
          if (cell.active && cell.item?.color === "coconut") {
            const hasActiveBelow = this.grid.slice(r + 1).some((row) => row[c].active);
            if (!hasActiveBelow) {
              const px = this.cellCenterPx(r, c);
              cell.item = null;
              this.vfx?.spawnPop(px.x, px.y, "orange", this.cellPx);
              if (this.onGoalProgress) this.onGoalProgress("drop_item", "coconut", 1, px);
              moved = true;
            }
            break;
          }
        }
      }
      return moved;
    }

    updatePhysics(dt) {
      let anyFalling = false;
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const it = this.grid[r][c].item;
          if (!it) continue;

          if (it.falling) {
            anyFalling = true;
            if (it.delay > 0) {
              it.delay -= dt;
            } else {
              it.vy = Math.min(V_MAX, it.vy + G_ACCEL * dt);
              it.y += it.vy * dt;
              if (it.y >= r) {
                it.y = r;
                it.vy = 0;
                it.falling = false;
                it.scaleX = 1.15;
                it.scaleY = 0.85;
                it.bounceTimer = 0.13;
                this.audio?.playLand?.();
              }
            }
          } else if (it.bounceTimer > 0) {
            it.bounceTimer -= dt;
            const p = Math.max(0, it.bounceTimer / 0.13);
            it.scaleX = 1 + 0.15 * Math.sin(p * Math.PI);
            it.scaleY = 1 - 0.15 * Math.sin(p * Math.PI);
            if (it.bounceTimer <= 0) { it.scaleX = 1; it.scaleY = 1; }
          }
          it.x += (c - it.x) * Math.min(1, dt * 22);
        }
      }
      return anyFalling;
    }

    hasValidMoves() {
      return !!this.findHintMove();
    }

    findHintMove() {
      const dirs = [[0, 1], [1, 0]];
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          if (!this.canMove(r, c)) continue;
          for (const [dr, dc] of dirs) {
            const nr = r + dr, nc = c + dc;
            if (!this.canMove(nr, nc)) continue;
            const a = this.grid[r][c].item;
            const b = this.grid[nr][nc].item;
            if (a.bonus && b.bonus) return [{ r, c }, { r: nr, c: nc }];
            if ((a.bonus === "cocktail" || b.bonus === "cocktail") && a.color !== "coconut" && b.color !== "coconut") {
              return [{ r, c }, { r: nr, c: nc }];
            }
            this.grid[r][c].item = b;
            this.grid[nr][nc].item = a;
            const matched = this.findMatches().length > 0;
            this.grid[r][c].item = a;
            this.grid[nr][nc].item = b;
            if (matched) return [{ r, c }, { r: nr, c: nc }];
          }
        }
      }
      return null;
    }

    shuffle(silent = false) {
      const movable = [];
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          if (this.canMove(r, c) && this.grid[r][c].item.color !== "coconut") {
            movable.push(this.grid[r][c]);
          }
        }
      }
      for (let attempt = 0; attempt < 25; attempt++) {
        const items = movable.map((cell) => cell.item);
        for (let i = items.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [items[i], items[j]] = [items[j], items[i]];
        }
        movable.forEach((cell, idx) => {
          cell.item = items[idx];
          cell.item.x = cell.c;
          cell.item.y = cell.r;
        });
        if (this.findMatches().length === 0 && this.hasValidMoves()) break;
      }
      if (!silent) this.audio?.playSwapBack?.();
    }
  }

  global.GameBoard = GameBoard;
})(window);
