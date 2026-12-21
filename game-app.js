/* JUICY ZEN — Main Game App, Input Buffering, FSM Loop, Juice Fiesta & UI */
(function (global) {
  "use strict";

  const GOAL_ICONS = {
    strawberry: "🍓", blueberry: "🫐", lemon: "🍋",
    kiwi: "🥝", orange: "🍊", grape: "🍇",
    honey: "🍯", ice: "🧊", crate: "📦", coconut: "🥥"
  };

  class JuicyZenApp {
    constructor() {
      this.canvas = document.getElementById("game-canvas");
      this.ctx = this.canvas.getContext("2d");
      this.vfx = new global.VFXSystem();
      this.audio = global.AudioEngine;
      this.vk = global.VKService;
      this.levels = global.LevelManager;
      this.board = new global.GameBoard(this.vfx, this.audio);

      this.state = "IDLE";
      this.stateTimer = 0;
      this.idleTimer = 0;
      this.hintPair = null;
      this.selectedCell = null;
      this.dragStart = null;
      this.bufferedMove = null;
      this.activeBooster = null;
      this.lastSwapPos = { r: 0, c: 0 };

      this.currentLevelId = 1;
      this.levelData = null;
      this.movesLeft = 25;
      this.score = 0;
      this.goals = [];
      this.fiestaSpeed = 1;
      this.rewardDoubled = false;
      this.time = 0;
      this.lastFrame = performance.now();

      this.board.onScore = (pts) => {
        this.score += pts;
        this.updateHud();
      };
      this.board.onGoalProgress = (type, target, amount, px) => {
        const g = this.goals.find((item) => item.type === type && item.target === target && item.remaining > 0);
        if (!g) return;
        g.remaining = Math.max(0, g.remaining - amount);
        const badge = document.querySelector(`.goal-pill[data-goal-key="${type}:${target}"]`);
        if (badge && px) {
          const rect = badge.getBoundingClientRect();
          const cRect = this.canvas.getBoundingClientRect();
          this.vfx.spawnFlyGoal(px.x, px.y, rect.left - cRect.left + rect.width * 0.5, rect.top - cRect.top + rect.height * 0.5, target, () => {
            badge.classList.remove("pulse");
            void badge.offsetWidth;
            badge.classList.add("pulse");
            this.renderGoalsBar();
          });
        } else {
          this.renderGoalsBar();
        }
      };
    }

    async boot() {
      this.setLoader(25, "Подключение к VK Играм...");
      await this.vk.init();
      this.setLoader(70, "Загрузка сочного сада...");
      this.bindUI();
      this.bindCanvasInput();
      this.syncUserProfile();
      this.renderMap();
      this.setLoader(100, "Готово!");
      setTimeout(() => this.showScreen("screen-map"), 250);
      requestAnimationFrame((t) => this.loop(t));
    }

    setLoader(pct, text) {
      const bar = document.getElementById("loader-bar");
      const st = document.getElementById("loader-status");
      if (bar) bar.style.width = `${pct}%`;
      if (st) st.textContent = text;
    }

    showScreen(id) {
      document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
      document.getElementById(id)?.classList.add("active");
      if (id === "screen-game") this.resizeCanvas();
    }

    syncUserProfile() {
      const u = this.vk.user;
      const p = this.vk.progress;
      document.getElementById("player-name").textContent = `${u.first_name} ${u.last_name}`.trim();
      if (u.photo_100) document.getElementById("player-avatar").src = u.photo_100;
      document.getElementById("coins-count").textContent = p.coins;
      document.getElementById("total-stars-label").textContent = `⭐ ${this.vk.getTotalStars()} / 300`;
      document.getElementById("play-btn-level").textContent = p.unlockedLevel;
      document.getElementById("toggle-music").checked = p.musicEnabled;
      document.getElementById("toggle-sfx").checked = p.sfxEnabled;
      this.audio.setSettings(p.musicEnabled, p.sfxEnabled);
    }

    renderMap() {
      const container = document.getElementById("levels-path");
      container.innerHTML = "";
      const unlocked = this.vk.progress.unlockedLevel;
      const friendsByLvl = new Map();
      (this.vk.friends || []).forEach((fr) => {
        const lvl = fr.level || 1;
        if (!friendsByLvl.has(lvl)) friendsByLvl.set(lvl, []);
        friendsByLvl.get(lvl).push(fr);
      });

      let currentBiome = null;
      for (let i = 1; i <= 100; i++) {
        const biome = this.levels.getBiome(i);
        if (!currentBiome || currentBiome.id !== biome.id) {
          currentBiome = biome;
          const div = document.createElement("div");
          div.className = "biome-divider";
          div.innerHTML = `<span>Биом ${biome.id}</span><strong>${biome.title}</strong>`;
          container.appendChild(div);
        }

        const node = document.createElement("button");
        node.type = "button";
        const isLocked = i > unlocked;
        const isCurrent = i === unlocked;
        const stars = this.vk.getLevelStars(i);
        node.className = `level-node ${isLocked ? "locked" : ""} ${isCurrent ? "current" : ""}`;
        node.style.marginLeft = `${Math.sin(i * 0.75) * 68}px`;
        node.innerHTML = `
          <span class="lvl-num">${i}</span>
          <span class="lvl-stars">${isLocked ? "🔒" : "⭐".repeat(stars) + "☆".repeat(3 - stars)}</span>
        `;

        const friendsHere = friendsByLvl.get(i);
        if (friendsHere?.length) {
          const av = document.createElement("img");
          av.className = "friend-pin";
          av.src = friendsHere[0].photo_100;
          av.title = friendsHere[0].first_name;
          node.appendChild(av);
        }

        if (!isLocked) {
          node.addEventListener("click", () => this.openStartModal(i));
        }
        container.appendChild(node);
      }

      const activeBiome = this.levels.getBiome(unlocked);
      document.querySelector(".biome-tag").textContent = `Биом ${activeBiome.id}`;
      document.getElementById("current-biome-title").textContent = activeBiome.title;
      setTimeout(() => {
        container.querySelector(".level-node.current")?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 60);
    }

    openStartModal(levelId) {
      this.audio.unlock();
      this.currentLevelId = levelId;
      const lvl = this.levels.getLevel(levelId);
      const biome = this.levels.getBiome(levelId);
      document.getElementById("start-modal-title").textContent = `Уровень ${levelId}`;
      document.getElementById("start-modal-biome").textContent = biome.title;
      const list = document.getElementById("start-modal-goals");
      list.innerHTML = lvl.goals.map((g) => `
        <div class="goal-chip">
          <span>${GOAL_ICONS[g.target] || "🍓"}</span>
          <strong>${g.count}</strong>
        </div>
      `).join("");
      this.openModal("modal-level-start");
    }

    startLevel(levelId) {
      this.closeModals();
      this.audio.unlock();
      this.audio.startMusic();
      this.currentLevelId = levelId;
      this.levelData = this.levels.getLevel(levelId);
      this.movesLeft = this.levelData.moves;
      this.score = 0;
      this.rewardDoubled = false;
      this.fiestaSpeed = 1;
      this.activeBooster = null;
      this.selectedCell = null;
      this.hintPair = null;
      this.idleTimer = 0;

      this.goals = this.levelData.goals.map((g) => ({
        type: g.type, target: g.target, total: g.count, remaining: g.count
      }));

      this.showScreen("screen-game");
      this.resizeCanvas();
      this.board.init(this.levelData);
      this.state = "IDLE";

      document.getElementById("hud-level-label").textContent = `Уровень ${levelId}`;
      document.getElementById("btn-skip-fiesta").classList.add("hidden");
      this.updateBoosterCounts();
      this.renderGoalsBar();
      this.updateHud();

      const toast = document.getElementById("tutorial-toast");
      if (this.levelData.tutorialText) {
        toast.textContent = this.levelData.tutorialText;
        toast.classList.remove("hidden");
        setTimeout(() => toast.classList.add("hidden"), 4500);
      } else {
        toast.classList.add("hidden");
      }
    }

    resizeCanvas() {
      const wrap = document.getElementById("canvas-wrapper");
      if (!wrap || !this.levelData) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      this.canvas.width = w * dpr;
      this.canvas.height = h * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const pad = 12;
      const maxCellW = (w - pad * 2) / this.levelData.gridWidth;
      const maxCellH = (h - pad * 2) / this.levelData.gridHeight;
      this.board.cellPx = Math.floor(Math.min(maxCellW, maxCellH));
      this.board.offsetX = Math.floor((w - this.board.cellPx * this.levelData.gridWidth) * 0.5);
      this.board.offsetY = Math.floor((h - this.board.cellPx * this.levelData.gridHeight) * 0.5);
    }

    renderGoalsBar() {
      const bar = document.getElementById("goals-bar");
      bar.innerHTML = this.goals.map((g) => `
        <div class="goal-pill ${g.remaining === 0 ? "done" : ""}" data-goal-key="${g.type}:${g.target}">
          <span class="goal-ico">${GOAL_ICONS[g.target] || "🍓"}</span>
          <span class="goal-cnt">${g.remaining === 0 ? "✅" : g.remaining}</span>
        </div>
      `).join("");
    }

    updateHud() {
      document.getElementById("hud-score-value").textContent = this.score;
      const maxStar = this.levelData?.starThresholds?.[2] || 3000;
      const pct = Math.min(100, (this.score / maxStar) * 100);
      document.getElementById("hud-score-fill").style.width = `${pct}%`;

      const movesEl = document.getElementById("hud-moves-count");
      const boxEl = document.getElementById("moves-box");
      movesEl.textContent = this.movesLeft;
      if (this.movesLeft <= 5) boxEl.classList.add("low-moves");
      else boxEl.classList.remove("low-moves");
    }

    updateBoosterCounts() {
      const b = this.vk.progress.boosters;
      document.getElementById("count-booster-spoon").textContent = b.spoon;
      document.getElementById("count-booster-glove").textContent = b.glove;
      document.getElementById("count-booster-breeze").textContent = b.breeze;
      document.querySelectorAll(".booster-btn[data-booster]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.booster === this.activeBooster);
      });
    }

    screenToCell(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const x = clientX - rect.left - this.board.offsetX;
      const y = clientY - rect.top - this.board.offsetY;
      const c = Math.floor(x / this.board.cellPx);
      const r = Math.floor(y / this.board.cellPx);
      return this.board.inBounds(r, c) ? { r, c } : null;
    }

    bindCanvasInput() {
      const onDown = (e) => {
        this.audio.unlock();
        const pt = e.touches ? e.touches[0] : e;
        const cell = this.screenToCell(pt.clientX, pt.clientY);
        if (!cell) return;

        if (this.activeBooster === "spoon") {
          this.useSpoonBooster(cell.r, cell.c);
          return;
        }

        const it = this.board.getCell(cell.r, cell.c)?.item;
        if (it) {
          it.scaleX = 1.12;
          it.scaleY = 1.12;
          this.audio.playTap();
        }
        this.dragStart = { x: pt.clientX, y: pt.clientY, cell };
      };

      const onMove = (e) => {
        if (!this.dragStart) return;
        const pt = e.touches ? e.touches[0] : e;
        const dx = pt.clientX - this.dragStart.x;
        const dy = pt.clientY - this.dragStart.y;
        const thresh = this.board.cellPx * 0.25;
        if (Math.hypot(dx, dy) >= thresh) {
          const { r, c } = this.dragStart.cell;
          const target = Math.abs(dx) > Math.abs(dy)
            ? { r, c: c + (dx > 0 ? 1 : -1) }
            : { r: r + (dy > 0 ? 1 : -1), c };
          this.dragStart = null;
          this.selectedCell = null;
          this.queueSwap({ r, c }, target);
        }
      };

      const onUp = () => {
        if (!this.dragStart) return;
        const clicked = this.dragStart.cell;
        this.dragStart = null;
        if (!this.selectedCell) {
          this.selectedCell = clicked;
        } else {
          const dr = Math.abs(this.selectedCell.r - clicked.r);
          const dc = Math.abs(this.selectedCell.c - clicked.c);
          if (dr + dc === 1) {
            const from = this.selectedCell;
            this.selectedCell = null;
            this.queueSwap(from, clicked);
          } else {
            this.selectedCell = clicked;
          }
        }
      };

      this.canvas.addEventListener("pointerdown", onDown);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    }

    useSpoonBooster(r, c) {
      const cell = this.board.getCell(r, c);
      if (!cell || !cell.active) return;
      if (this.vk.progress.boosters.spoon <= 0) return;
      this.vk.progress.boosters.spoon--;
      this.activeBooster = null;
      this.updateBoosterCounts();
      this.vk.saveProgress();
      this.board.destroyCell(r, c, true);
      this.board.applyGravity();
      this.state = "GRAVITY";
    }

    queueSwap(a, b) {
      if (!this.board.inBounds(b.r, b.c)) return;
      if (this.state !== "IDLE") {
        this.bufferedMove = { a, b };
        return;
      }
      this.executeSwap(a, b);
    }

    executeSwap(a, b) {
      const freeGlove = this.activeBooster === "glove" && this.vk.progress.boosters.glove > 0;
      if (!freeGlove && (!this.board.canMove(a.r, a.c) || !this.board.canMove(b.r, b.c))) return;

      this.idleTimer = 0;
      this.hintPair = null;
      this.lastSwapPos = { r: b.r, c: b.c };

      const cellA = this.board.grid[a.r][a.c];
      const cellB = this.board.grid[b.r][b.c];
      [cellA.item, cellB.item] = [cellB.item, cellA.item];

      if (freeGlove) {
        this.vk.progress.boosters.glove--;
        this.activeBooster = null;
        this.updateBoosterCounts();
        this.vk.saveProgress();
        this.board.combo = 1;
        if (!this.board.triggerSuperCombo(a.r, a.c, b.r, b.c)) {
          this.resolveMatches();
        }
        return;
      }

      if (this.board.triggerSuperCombo(a.r, a.c, b.r, b.c)) {
        this.movesLeft = Math.max(0, this.movesLeft - 1);
        this.updateHud();
        this.board.applyGravity();
        this.state = "GRAVITY";
        return;
      }

      const matches = this.board.findMatches();
      if (matches.length === 0) {
        [cellA.item, cellB.item] = [cellB.item, cellA.item];
        this.audio.playSwapBack();
        return;
      }

      this.movesLeft = Math.max(0, this.movesLeft - 1);
      this.updateHud();
      this.board.combo = 0;
      this.resolveMatches(matches);
    }

    resolveMatches(precomputed = null) {
      const matches = precomputed || this.board.findMatches();
      if (matches.length === 0) {
        this.checkTurnEnd();
        return;
      }

      this.board.combo++;
      this.audio.playMatch(this.board.combo);

      matches.forEach((group) => {
        let spawnCell = group.cells.find((pt) => pt.r === this.lastSwapPos.r && pt.c === this.lastSwapPos.c) || group.cells[0];
        group.cells.forEach((pt) => {
          this.board.damageAdjacent(pt.r, pt.c);
          this.board.destroyCell(pt.r, pt.c, false);
        });
        if (group.bonus && spawnCell) {
          const targetCell = this.board.grid[spawnCell.r][spawnCell.c];
          targetCell.item = this.board.makeItem(group.color, spawnCell.r, spawnCell.c, group.bonus);
        }
      });

      this.board.applyGravity();
      this.state = "GRAVITY";
    }

    checkTurnEnd() {
      const allDone = this.goals.every((g) => g.remaining === 0);
      if (allDone) {
        this.startJuiceFiesta();
        return;
      }
      if (this.movesLeft <= 0) {
        this.state = "GAMEOVER";
        this.showOutOfMoves();
        return;
      }
      if (!this.board.hasValidMoves()) {
        this.board.shuffle(false);
      }
      this.state = "IDLE";
      if (this.bufferedMove) {
        const next = this.bufferedMove;
        this.bufferedMove = null;
        this.executeSwap(next.a, next.b);
      }
    }

    startJuiceFiesta() {
      this.state = "FIESTA";
      this.stateTimer = 0.25;
      document.getElementById("btn-skip-fiesta").classList.remove("hidden");
    }

    stepFiesta(dt) {
      this.stateTimer -= dt * this.fiestaSpeed;
      if (this.stateTimer > 0) return;

      if (this.movesLeft > 0) {
        this.movesLeft--;
        this.score += 150;
        this.updateHud();
        const pool = [];
        for (let r = 0; r < this.board.rows; r++) {
          for (let c = 0; c < this.board.cols; c++) {
            const it = this.board.grid[r][c].item;
            if (it && it.color !== "coconut" && !it.bonus) pool.push({ r, c });
          }
        }
        if (pool.length) {
          const pick = pool[Math.floor(Math.random() * pool.length)];
          const bonusType = Math.random() < 0.5 ? "rocket_h" : "bomb";
          this.board.triggerBonus(pick.r, pick.c, bonusType, "strawberry");
          this.board.applyGravity();
        }
        this.stateTimer = 0.22;
      } else {
        document.getElementById("btn-skip-fiesta").classList.add("hidden");
        this.finishVictory();
      }
    }

    finishVictory() {
      this.state = "VICTORY";
      const [s1, s2, s3] = this.levelData.starThresholds;
      const stars = this.score >= s3 ? 3 : (this.score >= s2 ? 2 : 1);
      const rewardCoins = 40 + stars * 15;

      this.vk.progress.coins += rewardCoins;
      this.vk.setLevelStars(this.currentLevelId, stars);
      this.vk.unlockNextLevel(this.currentLevelId);
      this.vk.saveProgress(true);
      this.syncUserProfile();

      if (this.currentLevelId === 5) this.vk.requestNotifications();

      document.getElementById("victory-stars").textContent = "⭐".repeat(stars) + "☆".repeat(3 - stars);
      document.getElementById("victory-score-val").textContent = this.score;
      document.getElementById("victory-coins-val").textContent = rewardCoins;
      document.getElementById("btn-double-reward").disabled = false;
      this.openModal("modal-victory");
    }

    showOutOfMoves() {
      const preview = document.getElementById("fail-goals-preview");
      preview.innerHTML = this.goals.filter((g) => g.remaining > 0).map((g) => `
        <div class="goal-chip">
          <span>${GOAL_ICONS[g.target] || "🍓"}</span>
          <strong>Осталось: ${g.remaining}</strong>
        </div>
      `).join("");
      this.openModal("modal-out-of-moves");
    }

    loop(now) {
      const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
      this.lastFrame = now;
      this.time += dt;

      const hitStopped = this.vfx.update(dt);
      if (!hitStopped) {
        const falling = this.board.updatePhysics(dt);
        if (this.state === "GRAVITY" && !falling) {
          if (this.board.applyGravity()) {
            // Продолжаем падение
          } else {
            this.resolveMatches();
          }
        } else if (this.state === "FIESTA") {
          this.stepFiesta(dt);
        } else if (this.state === "IDLE") {
          this.idleTimer += dt;
          if (this.idleTimer >= 4 && !this.hintPair) {
            this.hintPair = this.board.findHintMove();
          }
        }
      }

      this.render();
      requestAnimationFrame((t) => this.loop(t));
    }

    render() {
      const ctx = this.ctx;
      const w = this.canvas.clientWidth;
      const h = this.canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);

      if (!this.levelData) return;
      ctx.save();
      ctx.translate(this.vfx.shakeOffset.x, this.vfx.shakeOffset.y);

      const sz = this.board.cellPx;
      for (let r = 0; r < this.board.rows; r++) {
        for (let c = 0; c < this.board.cols; c++) {
          const cell = this.board.grid[r][c];
          if (!cell.active) continue;
          const x = this.board.offsetX + c * sz;
          const y = this.board.offsetY + r * sz;
          global.GameSpritesBoard.drawUnderlay(ctx, cell, x, y, sz);

          if (this.selectedCell && this.selectedCell.r === r && this.selectedCell.c === c) {
            ctx.strokeStyle = "#fff3b0";
            ctx.lineWidth = 3;
            ctx.strokeRect(x + 3, y + 3, sz - 6, sz - 6);
          }
        }
      }

      for (let r = 0; r < this.board.rows; r++) {
        for (let c = 0; c < this.board.cols; c++) {
          const cell = this.board.grid[r][c];
          const it = cell.item;
          if (!cell.active || !it) continue;

          const cx = this.board.offsetX + (it.x + 0.5) * sz;
          const cy = this.board.offsetY + (it.y + 0.5) * sz;
          const isHint = this.hintPair?.some((p) => p.r === r && p.c === c);
          const pulse = isHint ? 1 + Math.sin(this.time * 7) * 0.08 : 1;

          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(it.scaleX * pulse, it.scaleY * pulse);
          if (it.bonus) {
            global.GameSpritesBoard.drawBonus(ctx, it.bonus, it.color, sz, this.time);
          } else {
            global.GameSpritesFruits.drawFruit(ctx, it.color, sz);
          }
          ctx.restore();
        }
      }

      for (let r = 0; r < this.board.rows; r++) {
        for (let c = 0; c < this.board.cols; c++) {
          const cell = this.board.grid[r][c];
          if (!cell.active) continue;
          const x = this.board.offsetX + c * sz;
          const y = this.board.offsetY + r * sz;
          global.GameSpritesBoard.drawOverlay(ctx, cell, x, y, sz);
        }
      }

      this.vfx.draw(ctx);
      ctx.restore();
    }

    openModal(id) {
      document.getElementById("modal-overlay").classList.remove("hidden");
      document.querySelectorAll(".modal-card").forEach((m) => m.classList.add("hidden"));
      document.getElementById(id)?.classList.remove("hidden");
    }

    closeModals() {
      document.getElementById("modal-overlay").classList.add("hidden");
      document.querySelectorAll(".modal-card").forEach((m) => m.classList.add("hidden"));
    }

    bindUI() {
      document.querySelectorAll("[data-close-modal]").forEach((btn) => {
        btn.addEventListener("click", () => this.closeModals());
      });

      document.getElementById("btn-play-current").addEventListener("click", () => {
        this.openStartModal(this.vk.progress.unlockedLevel);
      });

      document.getElementById("btn-confirm-start").addEventListener("click", () => {
        this.startLevel(this.currentLevelId);
      });

      document.getElementById("btn-next-level").addEventListener("click", async () => {
        this.closeModals();
        await this.vk.tryShowInterstitial(this.currentLevelId);
        const nextId = Math.min(100, this.currentLevelId + 1);
        this.openStartModal(nextId);
      });

      document.getElementById("btn-double-reward").addEventListener("click", async (e) => {
        if (this.rewardDoubled) return;
        const ok = await this.vk.showRewardedAd();
        if (ok) {
          this.rewardDoubled = true;
          const extra = Number(document.getElementById("victory-coins-val").textContent) || 50;
          this.vk.progress.coins += extra;
          this.vk.saveProgress(true);
          this.syncUserProfile();
          document.getElementById("victory-coins-val").textContent = extra * 2;
          e.currentTarget.disabled = true;
        }
      });

      document.getElementById("btn-ad-extra-moves").addEventListener("click", async () => {
        const ok = await this.vk.showRewardedAd();
        if (ok) {
          this.movesLeft += 5;
          this.updateHud();
          this.closeModals();
          this.state = "IDLE";
        }
      });

      document.getElementById("btn-buy-extra-moves").addEventListener("click", () => {
        if (this.vk.progress.coins >= 100) {
          this.vk.progress.coins -= 100;
          this.vk.saveProgress();
          this.syncUserProfile();
          this.movesLeft += 5;
          this.updateHud();
          this.closeModals();
          this.state = "IDLE";
        }
      });

      document.getElementById("btn-retry-level").addEventListener("click", () => {
        this.startLevel(this.currentLevelId);
      });

      document.getElementById("btn-exit-to-map").addEventListener("click", () => {
        this.closeModals();
        this.renderMap();
        this.showScreen("screen-map");
      });

      document.getElementById("btn-skip-fiesta").addEventListener("click", () => {
        this.fiestaSpeed = 3;
      });

      document.querySelectorAll(".booster-btn[data-booster]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const key = btn.dataset.booster;
          if (this.vk.progress.boosters[key] <= 0) {
            this.openModal("modal-shop");
            return;
          }
          if (key === "breeze") {
            this.vk.progress.boosters.breeze--;
            this.updateBoosterCounts();
            this.vk.saveProgress();
            this.board.shuffle(false);
            return;
          }
          this.activeBooster = this.activeBooster === key ? null : key;
          this.updateBoosterCounts();
        });
      });

      document.getElementById("btn-free-booster-ad").addEventListener("click", async () => {
        const ok = await this.vk.showRewardedAd();
        if (ok) {
          const keys = ["spoon", "glove", "breeze"];
          const pick = keys[Math.floor(Math.random() * keys.length)];
          this.vk.progress.boosters[pick]++;
          this.vk.saveProgress();
          this.updateBoosterCounts();
        }
      });

      document.getElementById("btn-pause").addEventListener("click", () => {
        document.getElementById("settings-modal-title").textContent = "Пауза";
        document.getElementById("pause-extra-actions").classList.remove("hidden");
        this.openModal("modal-settings");
      });

      document.getElementById("btn-map-settings").addEventListener("click", () => {
        document.getElementById("settings-modal-title").textContent = "Настройки";
        document.getElementById("pause-extra-actions").classList.add("hidden");
        this.openModal("modal-settings");
      });

      document.getElementById("btn-resume-game").addEventListener("click", () => this.closeModals());
      document.getElementById("btn-pause-restart").addEventListener("click", () => this.startLevel(this.currentLevelId));
      document.getElementById("btn-pause-map").addEventListener("click", () => {
        this.closeModals();
        this.renderMap();
        this.showScreen("screen-map");
      });

      document.getElementById("toggle-music").addEventListener("change", (e) => {
        this.vk.progress.musicEnabled = e.target.checked;
        this.audio.setSettings(this.vk.progress.musicEnabled, this.vk.progress.sfxEnabled);
        this.vk.saveProgress();
      });

      document.getElementById("toggle-sfx").addEventListener("change", (e) => {
        this.vk.progress.sfxEnabled = e.target.checked;
        this.audio.setSettings(this.vk.progress.musicEnabled, this.vk.progress.sfxEnabled);
        this.vk.saveProgress();
      });

      document.getElementById("btn-open-shop").addEventListener("click", () => this.openModal("modal-shop"));
      document.querySelectorAll("[data-buy-item]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const item = btn.dataset.buyItem;
          const prices = { spoon: 120, glove: 150, breeze: 100 };
          const price = prices[item] || 100;
          if (this.vk.progress.coins >= price) {
            this.vk.progress.coins -= price;
            this.vk.progress.boosters[item] += 2;
            this.vk.saveProgress();
            this.syncUserProfile();
            this.updateBoosterCounts();
          }
        });
      });

      document.getElementById("btn-shop-free-coins").addEventListener("click", async () => {
        const ok = await this.vk.showRewardedAd();
        if (ok) {
          this.vk.progress.coins += 100;
          this.vk.saveProgress();
          this.syncUserProfile();
        }
      });

      document.getElementById("btn-share-result").addEventListener("click", () => {
        this.vk.shareResult(this.currentLevelId, this.score);
      });
      document.getElementById("btn-leaderboard").addEventListener("click", () => {
        this.vk.showLeaderboard(this.score);
      });
      document.getElementById("btn-vk-invite").addEventListener("click", () => {
        this.vk.shareResult(this.vk.progress.unlockedLevel, 0);
      });
      document.getElementById("btn-vk-fav").addEventListener("click", () => {
        this.vk.addToFavorites();
      });

      window.addEventListener("resize", () => this.resizeCanvas());
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    global.GameApp = new JuicyZenApp();
    global.GameApp.boot();
  });
})(window);
