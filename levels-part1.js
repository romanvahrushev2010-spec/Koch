/* ==========================================================================
   JUICY ZEN: ORCHARD BLAST — Архитектура уровней (Часть 1: Биомы 1–3, ур. 1–60)
   ========================================================================== */
(function (global) {
  "use strict";

  const ALL_FRUITS = ["strawberry", "blueberry", "lemon", "kiwi", "orange", "grape"];

  const BIOMES = [
    { id: 1, name: "Ягодная поляна", range: [1, 20], bg: "#68b664", accent: "#ff5a79" },
    { id: 2, name: "Цитрусовая роща", range: [21, 40], bg: "#79be58", accent: "#ffaa2b" },
    { id: 3, name: "Тропический пляж", range: [41, 60], bg: "#49b8a8", accent: "#ffd447" },
    { id: 4, name: "Вечерний персиковый сад", range: [61, 80], bg: "#d97a6c", accent: "#ff9e7d" },
    { id: 5, name: "Хрустальная оранжерея", range: [81, 100], bg: "#5c9ed6", accent: "#8be9fd" }
  ];

  function createGrid(w, h, fill = "1") {
    return Array.from({ length: h }, () => Array(w).fill(fill));
  }

  function applySymmetry(grid, w, h, fn) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const res = fn(x, y, w, h);
        if (res !== null && res !== undefined) grid[y][x] = res;
      }
    }
    return grid;
  }

  function sawtoothProfile(id) {
    const mod = id % 10;
    if (id <= 10) return { tier: "intro", colors: id <= 4 ? 4 : 5, moveBonus: 6, mult: 0.75 };
    if (mod === 1 || mod === 2) return { tier: "relax", colors: 5, moveBonus: 6, mult: 0.85 };
    if (mod === 3 || mod === 6 || mod === 8) return { tier: "medium", colors: 5, moveBonus: 2, mult: 1.0 };
    if (mod === 4 || mod === 7 || mod === 9) return { tier: "hard", colors: 6, moveBonus: 0, mult: 1.18 };
    return { tier: "catharsis", colors: 5, moveBonus: 3, mult: 1.05 };
  }

  function buildPart1Level(id) {
    const prof = sawtoothProfile(id);
    const w = id <= 5 ? 7 : 8;
    const h = id <= 5 ? 7 : 8;
    const grid = createGrid(w, h, "1");
    const cx = (w - 1) / 2;
    const cy = (h - 1) / 2;
    const shape = id % 5;

    applySymmetry(grid, w, h, (x, y) => {
      const dx = Math.abs(x - cx);
      const dy = Math.abs(y - cy);
      if (shape === 1 && dx + dy > w * 0.78) return "0";
      if (shape === 2 && dx > cx - 0.6 && dy > cy - 0.6) return "0";
      if (shape === 3 && (y === 0 || y === h - 1) && (x === 0 || x === w - 1)) return "0";
      return "1";
    });

    const goals = [];
    const presetBombs = [];
    let tutorialTip = null;

    if (id === 1) tutorialTip = "Собери 3 клубники в ряд, меняя соседние фрукты местами.";
    if (id === 2) tutorialTip = "Собери 4 фрукта в линию, чтобы получить Соковую ракету!";
    if (id === 4) tutorialTip = "Собери квадрат 2x2 из одного цвета — появится Фруктовый шмель!";
    if (id === 6) tutorialTip = "Фигура T или L из 5 фруктов создаёт мощную Ягодную бомбу!";
    if (id === 8) tutorialTip = "5 фруктов в прямую линию создают Радужный коктейль!";
    if (id === 10) tutorialTip = "Соедини две бомбочки друг с другом для Супер-комбо!";

    if (id <= 10) {
      const f1 = ALL_FRUITS[(id - 1) % 4];
      const f2 = ALL_FRUITS[id % 4];
      goals.push({ type: "collect_fruit", target: f1, count: 12 + id * 2 });
      if (id >= 5) goals.push({ type: "collect_fruit", target: f2, count: 10 + id });
      if (id === 10) {
        presetBombs.push({ x: 3, y: 3, kind: "rocket_h", ice: false }, { x: 4, y: 3, kind: "bomb", ice: false });
      }
    } else if (id <= 25) {
      // Биом 1–2: Медовое желе (Underlay H / H2)
      let honeyCount = 0;
      applySymmetry(grid, w, h, (x, y) => {
        if (grid[y][x] === "0") return null;
        const dist = Math.abs(x - cx) + Math.abs(y - cy);
        if (dist <= (id % 3 === 0 ? 3.5 : 2.6)) {
          honeyCount++;
          return id >= 19 && dist <= 1.5 ? "H2" : "H";
        }
        return null;
      });
      goals.push({ type: "clear_underlay", target: "honey", count: honeyCount });
      goals.push({ type: "collect_fruit", target: ALL_FRUITS[id % prof.colors], count: Math.round(18 * prof.mult) });
    } else if (id <= 40) {
      // Биом 2: Сахарная глазурь / Лед (Overlay I)
      let iceCount = 0;
      applySymmetry(grid, w, h, (x, y) => {
        if (grid[y][x] === "0") return null;
        if ((x + y + id) % 3 === 0 && y >= 1 && y <= h - 2) {
          iceCount++;
          return (id >= 33 && (x === 3 || x === 4)) ? "H_I" : "I";
        }
        return (id % 4 === 0 && Math.abs(x - cx) <= 1.5 && Math.abs(y - cy) <= 1.5) ? "H" : null;
      });
      goals.push({ type: "clear_overlay", target: "ice", count: Math.max(8, iceCount) });
      goals.push({ type: "collect_fruit", target: ALL_FRUITS[(id + 1) % prof.colors], count: Math.round(22 * prof.mult) });
    } else {
      // Биом 3 (41–60): Деревянные ящики (Blocker B/B2) и падающие кокосы (C)
      let boxCount = 0;
      applySymmetry(grid, w, h, (x, y) => {
        if (grid[y][x] === "0") return null;
        if (id <= 55) {
          if ((y === 3 || y === 4) && (x >= 1 && x <= w - 2) && (x + id) % 2 === 0) {
            boxCount++;
            return id >= 48 ? "B2" : "B";
          }
          if (y >= 5 && (x === 2 || x === 5)) return "H";
        } else {
          // Уровни 56-60: знакомство с кокосами
          if (y === 0 && (x === 2 || x === 5 || (id >= 58 && x === 3))) return "C";
          if (y === 4 && (x === 2 || x === 5)) { boxCount++; return "B"; }
        }
        return null;
      });
      if (id <= 55) {
        goals.push({ type: "clear_blocker", target: "box", count: Math.max(6, boxCount) });
        goals.push({ type: "collect_fruit", target: ALL_FRUITS[id % prof.colors], count: Math.round(24 * prof.mult) });
      } else {
        const cocoCount = id >= 58 ? 3 : 2;
        goals.push({ type: "drop_coconut", target: "coconut", count: cocoCount });
        if (boxCount > 0) goals.push({ type: "clear_blocker", target: "box", count: boxCount });
      }
    }

    // Катарсис-уровни (кратные 5 и 10): стартовые замороженные бомбы на поле
    if (prof.tier === "catharsis" && id > 10) {
      presetBombs.push(
        { x: 2, y: 2, kind: "bomb", ice: true },
        { x: w - 3, y: 2, kind: "rocket_v", ice: true },
        { x: Math.floor(w / 2), y: Math.floor(h / 2), kind: "drone", ice: true }
      );
    }

    const baseMoves = Math.max(16, Math.min(34, Math.round(20 + (id % 5) + prof.moveBonus)));
    const baseScore = 1200 + id * 95;

    return {
      levelId: id,
      biome: BIOMES[Math.floor((id - 1) / 20)],
      tier: prof.tier,
      moves: baseMoves,
      colorsCount: prof.colors,
      availableFruits: ALL_FRUITS.slice(0, prof.colors),
      starThresholds: [baseScore, Math.round(baseScore * 1.85), Math.round(baseScore * 2.7)],
      goals,
      gridWidth: w,
      gridHeight: h,
      layout: grid.map(row => row.join(",")),
      portals: [],
      presetBombs,
      bombSpawners: [],
      tutorialTip
    };
  }

  global.LevelBuilders = global.LevelBuilders || {};
  global.LevelBuilders.BIOMES = BIOMES;
  global.LevelBuilders.ALL_FRUITS = ALL_FRUITS;
  global.LevelBuilders.createGrid = createGrid;
  global.LevelBuilders.applySymmetry = applySymmetry;
  global.LevelBuilders.sawtoothProfile = sawtoothProfile;
  global.LevelBuilders.buildPart1Level = buildPart1Level;
})(window);
