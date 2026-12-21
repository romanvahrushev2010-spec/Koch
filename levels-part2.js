/* ==========================================================================
   JUICY ZEN: ORCHARD BLAST — Архитектура уровней (Часть 2: Биомы 4–5, ур. 61–100 + API)
   ========================================================================== */
(function (global) {
  "use strict";

  const { BIOMES, ALL_FRUITS, createGrid, applySymmetry, sawtoothProfile, buildPart1Level } = global.LevelBuilders;

  function buildPart2Level(id) {
    const prof = sawtoothProfile(id);
    const w = id >= 86 ? 9 : 8;
    const h = id >= 86 ? 9 : 8;
    const grid = createGrid(w, h, "1");
    const cx = (w - 1) / 2;
    const cy = (h - 1) / 2;
    const goals = [];
    const portals = [];
    const presetBombs = [];
    const bombSpawners = [];

    if (id <= 70) {
      // Биом 4 (61–70): Падающие кокосы (Drop Down Goal) + лед и ящики
      let cocoCount = id >= 66 ? 4 : 3;
      let honeyCount = 0;
      applySymmetry(grid, w, h, (x, y) => {
        if ((x === 0 || x === w - 1) && y < 2) return "0";
        if (y === 0 && (x === 1 || x === 3 || x === 4 || (cocoCount === 4 && x === 6))) return "C";
        if (y === 3 && (x === 1 || x === 6)) return "B2";
        if (y === 5 && x >= 2 && x <= 5) return "I";
        if (y >= 6 && x >= 2 && x <= 5) { honeyCount++; return "H"; }
        return "1";
      });
      goals.push({ type: "drop_coconut", target: "coconut", count: cocoCount });
      if (honeyCount > 0) goals.push({ type: "clear_underlay", target: "honey", count: honeyCount });
    } else if (id <= 85) {
      // Биом 4–5 (71–85): Фигурные поля из двух островков и порталы
      let honeyCount = 0;
      let iceCount = 0;
      applySymmetry(grid, w, h, (x, y) => {
        // Разделительный канал посередине (строка 3 или колонки 3-4)
        if (id % 2 === 1) {
          if (y === 3 && x !== 1 && x !== 6) return "0";
        } else {
          if ((x === 3 || x === 4) && y >= 2 && y <= 5) return "0";
        }
        if (y >= 4 && (x + y) % 2 === 0) { honeyCount++; return "H"; }
        if (y === 2 && (x === 1 || x === 6)) { iceCount++; return "I"; }
        return "1";
      });

      if (id % 2 === 1) {
        portals.push(
          { from: { x: 2, y: 2 }, to: { x: 5, y: 4 } },
          { from: { x: 5, y: 2 }, to: { x: 2, y: 4 } }
        );
      } else {
        portals.push(
          { from: { x: 1, y: 7 }, to: { x: 6, y: 0 } }
        );
      }
      goals.push({ type: "clear_underlay", target: "honey", count: Math.max(10, honeyCount) });
      goals.push({ type: "clear_overlay", target: "ice", count: Math.max(4, iceCount) });
    } else {
      // Биом 5 (86–100): Мастер сада (9x9, комбинированные пазлы и эпический 100-й уровень)
      let honeyCount = 0;
      let boxCount = 0;
      applySymmetry(grid, w, h, (x, y) => {
        const dx = Math.abs(x - cx);
        const dy = Math.abs(y - cy);
        if (id < 100 && dx + dy > 6.5) return "0";
        if (dx <= 1 && dy <= 1) { honeyCount++; return "H2"; }
        if ((x === 1 || x === w - 2) && (y === 3 || y === 5)) { boxCount++; return "B2"; }
        if ((x + y) % 4 === 0 && y >= 2 && y <= h - 3) return "H_I";
        return "1";
      });

      if (id === 100) {
        // Праздничный 100-й уровень 9x9 с генераторами бомб сверху
        bombSpawners.push({ x: 2, y: 0 }, { x: 4, y: 0 }, { x: 6, y: 0 });
        presetBombs.push(
          { x: 4, y: 4, kind: "blender", ice: false },
          { x: 3, y: 4, kind: "bomb", ice: true },
          { x: 5, y: 4, kind: "bomb", ice: true }
        );
      }

      goals.push({ type: "clear_underlay", target: "honey", count: Math.max(14, honeyCount) });
      if (boxCount > 0) goals.push({ type: "clear_blocker", target: "box", count: boxCount });
      goals.push({ type: "collect_fruit", target: ALL_FRUITS[id % prof.colors], count: id === 100 ? 45 : 30 });
    }

    if (prof.tier === "catharsis" && id < 100) {
      presetBombs.push(
        { x: 2, y: 2, kind: "bomb", ice: true },
        { x: w - 3, y: 2, kind: "bomb", ice: true },
        { x: Math.floor(w / 2), y: 1, kind: "blender", ice: true }
      );
    }

    const baseMoves = id === 100 ? 35 : Math.max(20, Math.min(34, 24 + (id % 4) + prof.moveBonus));
    const baseScore = 1500 + id * 115;

    return {
      levelId: id,
      biome: BIOMES[Math.floor((id - 1) / 20)],
      tier: prof.tier,
      moves: baseMoves,
      colorsCount: prof.colors,
      availableFruits: ALL_FRUITS.slice(0, prof.colors),
      starThresholds: [baseScore, Math.round(baseScore * 1.8), Math.round(baseScore * 2.6)],
      goals,
      gridWidth: w,
      gridHeight: h,
      layout: grid.map(row => row.join(",")),
      portals,
      presetBombs,
      bombSpawners,
      tutorialTip: id === 71 ? "Порталы переносят падающие фрукты между островками!" :
                   id === 100 ? "Финал Хрустальной оранжереи! Сверху падают бонус-бомбочки!" : null
    };
  }

  // Генерируем и кэшируем все 100 уровней
  const LEVELS = [];
  for (let id = 1; id <= 100; id++) {
    LEVELS.push(id <= 60 ? buildPart1Level(id) : buildPart2Level(id));
  }

  const LevelManager = {
    TOTAL_LEVELS: 100,
    BIOMES,
    ALL_FRUITS,
    LEVELS,

    getLevel(levelId) {
      const idx = Math.max(1, Math.min(this.TOTAL_LEVELS, Number(levelId) || 1)) - 1;
      return JSON.parse(JSON.stringify(this.LEVELS[idx]));
    },

    getBiomeForLevel(levelId) {
      const idx = Math.min(BIOMES.length - 1, Math.max(0, Math.floor((levelId - 1) / 20)));
      return BIOMES[idx];
    }
  };

  global.LevelManager = LevelManager;
})(window);
