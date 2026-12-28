const paragonCore = (() => {
  const groups = ["core", "off", "def", "uti"], milestones = [50, 150, 300, 500, 800];
  // 每列的上限、顯示倍率與實際加成都以此表為準（畫面、說明、計算共用）。
  const rows = [
    [{ cap: Infinity, rate: 1, stat: "primary" }, { cap: Infinity, rate: 1, stat: "vitality" }, { cap: 10, rate: 1, stat: "frw" }, { cap: Infinity, rate: -0.1, stat: "floor" }],
    [{ cap: 20, rate: 1, stat: "attackDamage" }, { cap: 10, rate: 1, stat: "damage" }, { cap: 10, rate: 1, stat: "attackSpeed" }, { cap: 10, rate: 1, stat: "castBase" }],
    [{ cap: 10, rate: 1, stat: "lifePercent" }, { cap: 20, rate: 1, stat: "resists" }, { cap: 5, rate: 1, stat: "damageReduction" }, { cap: 15, rate: 2, stat: "regen" }],
    [{ cap: 15, rate: 2, stat: "mana" }, { cap: 15, rate: 2, stat: "afterKill" }, { cap: 10, rate: 2, stat: "addExperience" }, { cap: 10, rate: 2, stat: "pickup" }]
  ];
  const nodeGroups = {
    off: ["strike", "pierce", "power", "weapon"],
    def: ["guard", "vitality", "recovery", "immortal", "blood"],
    uti: ["fortune", "hunter"],
    spec: ["skill", "momentum"]
  };
  const nodeCategory = id => {
    for (const [cat, ids] of Object.entries(nodeGroups)) if (ids.includes(id)) return cat;
    return "spec";
  };
  const nodes = {
    strike: r => ({ crushingBlow: r, deadlyStrike: r, attackRating: 12.5 * r }),
    pierce: r => Object.fromEntries(["fire", "cold", "lightning", "poison", "magic"].map(x => [x + "Pierce", r])),
    power: r => ({ damage: r }),
    weapon: r => ({ attackDamage: 3 * r }),
    guard: r => ({ damageReduction: r }),
    vitality: r => ({ vitality: 4 * r }),
    recovery: r => ({ regen: 6 * r, manaRegen: 5 * r }),
    immortal: r => ({ revivePercent: 20 + 5 * r }),
    blood: r => ({ lifeAfterKill: 2 * r }), // 遊戲會把 lifeAfterKill ×2，實得 +4R
    fortune: r => ({ magicFind: 5 * r }),
    hunter: r => ({ healPercent: r }),
    skill: r => ({ allSkills: r >= 5 ? 2 : 1 }),
    momentum: r => ({ maxStacks: 2 * r })
  };
  const LR_ELEMS = new Set(["fire", "cold", "lightning", "poison"]);
  const NON_MOD_NODE_KEYS = new Set(["revivePercent", "healPercent", "maxStacks", "manaRegen"]);
  const integer = (x, max = Number.MAX_SAFE_INTEGER) => Number.isFinite(x) ? Math.max(0, Math.min(max, Math.floor(x))) : 0;
  const need = n => 3e7 * (1 + n / 10 + (n / 150) ** 3);
  function cost(n, m) { const s1 = m * (m - 1) / 2, s2 = m * (m - 1) * (2 * m - 1) / 6; return 3e7 * (m + (m * n + s1) / 10 + (m * n ** 3 + 3 * n * n * s1 + 3 * n * s2 + s1 * s1) / 150 ** 3); }
  const points = n => { n = integer(n); const p = Math.floor(Math.min(n, 400) / 2); return groups.map((_, i) => Math.max(0, Math.floor((p + 3 - i) / 4)) + (i ? 0 : Math.floor(Math.max(0, n - 400) / 10))); };
  const blank = () => ({ core: [0, 0, 0, 0], off: [0, 0, 0, 0], def: [0, 0, 0, 0], uti: [0, 0, 0, 0], nodes: [] });
  function cleanBuild(src, level) {
    const b = blank(), limits = points(level), input = src && typeof src === "object" ? src : {};
    let excess = false;
    groups.forEach((g, i) => { b[g] = b[g].map((_, j) => integer(input[g]?.[j], rows[i][j].cap)); if (b[g].reduce((a, v) => a + v, 0) > limits[i]) excess = true; });
    if (excess) return blank();
    const seen = new Set();
    for (const n of Array.isArray(input.nodes) ? input.nodes : []) { if (!n || !Object.hasOwn(nodes, n.id) || seen.has(n.id) || b.nodes.length >= milestones.filter(x => level >= x).length) continue; seen.add(n.id); b.nodes.push({ id: n.id, rank: integer(n.rank, 5) }); }
    if (b.nodes.reduce((a, n) => a + n.rank, 0) > Math.floor(level / 50)) b.nodes.forEach(n => { n.rank = 0; });
    return b;
  }
  function clean(src) {
    const out = { v: 2 };
    for (const mode of ["sc", "hc"]) { const s = src?.[mode] && typeof src[mode] === "object" ? src[mode] : {}, level = integer(s.level); out[mode] = { level, xp: Number.isFinite(s.xp) ? Math.max(0, s.xp) : 0, build: cleanBuild(src?.v === 2 ? s.build : null, level) }; }
    return out;
  }
  function gain(s, xp) {
    if (!Number.isFinite(xp) || xp <= 0) return 0;
    s.xp = Math.min(Number.MAX_VALUE, s.xp + xp); const max = Number.MAX_SAFE_INTEGER - s.level; let lo = 0, hi = Math.min(1, max);
    while (hi < max && cost(s.level, hi) <= s.xp) { lo = hi; hi = Math.min(max, hi * 2); }
    while (lo < hi) { const mid = lo + Math.ceil((hi - lo) / 2); if (cost(s.level, mid) <= s.xp) lo = mid; else hi = mid - 1; }
    s.xp = Math.max(0, s.xp - cost(s.level, lo)); s.level += lo; return lo;
  }
  function mods(b, stacks = 0, attr = "str", level = 0) {
    const result = {}, add = (k, v) => { if (v) result[k] = (result[k] || 0) + v; };
    const lv = integer(level);
    if (lv > 0) { add("magicFind", lv); add("goldFind", lv); }
    groups.forEach((g, i) => b[g].forEach((n, j) => {
      if (!n) return;
      const row = rows[i][j], v = n * row.rate;
      if (row.stat === "primary") add(({ str: "strength", dex: "dexterity", ene: "energy" })[attr], v);
      else if (row.stat === "resists") for (const k of ["fireResist", "coldResist", "lightningResist", "poisonResist"]) add(k, v);
      else if (row.stat === "afterKill") add("lifeAfterKill", n); // 遊戲會把 lifeAfterKill ×2，每點實得 +2
      else if (row.stat !== "floor" && row.stat !== "castBase") add(row.stat, v);
    }));
    for (const n of b.nodes) {
      if (!n.rank || !nodes[n.id]) continue;
      for (const [k, v] of Object.entries(nodes[n.id](n.rank))) if (!NON_MOD_NODE_KEYS.has(k)) add(k, v);
    }
    const momentum = b.nodes.find(n => n.id === "momentum");
    if (momentum?.rank && stacks > 0) { const bonus = Math.min(2 * momentum.rank, Math.floor(stacks)); if (bonus > 0) { add("damage", bonus); add("attackDamage", bonus); } }
    return Object.entries(result).map(([stat, value]) => ({ stat, value }));
  }
  // 遊戲的法力回復速度與擊殺回法讀 charm.stats（itemArt y0e），不是 mods。
  function stats(b) {
    const result = {}, add = (k, v) => { if (v) result[k] = (result[k] || 0) + v; };
    if (b?.uti?.[1]) add("item_manaafterkill", b.uti[1] * rows[3][1].rate);
    const rec = b?.nodes?.find(n => n.id === "recovery");
    if (rec?.rank) add("manarecoverybonus", nodes.recovery(rec.rank).manaRegen);
    return Object.entries(result).map(([stat, value]) => ({ stat, value }));
  }
  // 鏡像遊戲的抗性計算（_2 / b2），回傳未夾住 -100 下限的最終抗性。
  function baseResist(monster, el) {
    const table = monster?.resists ?? monster?.type?.resists;
    return table ? (table[el] ?? 0) : (monster?.type?.immune?.includes(el) ? 100 : 0);
  }
  function unclampedResist(world, monster, el, rateEl = el) {
    const player = world?.player; if (!player || !monster || !el) return 0;
    const base = baseResist(monster, el);
    const sunder = ((player.owner ?? player).sunder?.[el] ?? 0) > 0;
    const sundered = base >= 100 && sunder;
    const reduced = base >= 100 && !(sundered && el === "physical");
    const scale = v => reduced ? Math.trunc((v || 0) / 5) : (v || 0);
    let r = sundered ? 95 : base;
    const lowered = monster.lowered, time = world.time ?? 0;
    const lr = LR_ELEMS.has(rateEl) ? (player.lowerResist ?? 0) : 0;
    if (lowered) {
      if (lowered.curse && lowered.curse.until > time) r -= scale(lowered.curse.by?.[el]);
      if (lowered.aura && lowered.aura.until > time) r -= scale(lowered.aura.by?.[el]);
      if (lowered.resist && lowered.resist.until > time) r -= scale(Math.max(0, (lowered.resist.by?.[el] ?? 0) - lr));
    }
    const pierce = player.pierce?.[rateEl] ?? 0;
    if (lr) r -= base >= 100 ? Math.trunc(lr / 5) : lr;
    if (pierce) r -= r >= 100 && !sundered ? Math.trunc(pierce / 5) : pierce;
    return r;
  }
  const resistMult = (unclamped, floor = -100) => 1 - Math.min(100, Math.max(floor, unclamped)) / 100;
  function splitScale(minPhys, shares) {
    if (minPhys === undefined || !shares) return 1;
    let total = 0;
    for (const k in shares) total += shares[k];
    return total > 1 - minPhys ? (1 - minPhys) / total : 1;
  }
  function evalSplit(world, monster, main, shares, weaponShares, convert, floor, scale = 1) {
    const w = (el, rateEl = el) => resistMult(unclampedResist(world, monster, el, rateEl), floor);
    if (convert) {
      const baseMix = convert.share * w(convert.to, main) + (1 - convert.share) * w(main, main);
      let total = 0, rem = 1;
      for (const k in shares) { const s = shares[k]; total += s * w(k); rem -= s; }
      for (const k in weaponShares) { const s = weaponShares[k] * scale; total += s * Math.max(w(k), baseMix); rem -= s; }
      return total + Math.max(0, rem) * baseMix;
    }
    if (shares) {
      let total = 0, rem = 1;
      for (const k in shares) { const s = shares[k] * scale; total += s * w(k); rem -= s; }
      return total + Math.max(0, rem) * w(main);
    }
    if (weaponShares) {
      let total = 0, rem = 1;
      for (const k in weaponShares) { const s = weaponShares[k] * scale; total += s * w(k); rem -= s; }
      return total + Math.max(0, rem) * w(main);
    }
    return w(main);
  }
  function floorRatio(world, monster, pts, split = null) {
    const points = integer(pts);
    const main = world?.element;
    if (!points || !main || !monster) return 1;
    const floor = -(100 + 0.1 * points);
    if (!split || (!split.convert && !split.shares && !split.weaponShares)) {
      const u = unclampedResist(world, monster, main, main);
      if (!Number.isFinite(u) || u >= -100) return 1;
      return (1 + Math.min(-u, 100 + 0.1 * points) / 100) / 2;
    }
    const { shares, weaponShares, convert, minPhys } = split;
    const scale = weaponShares ? splitScale(minPhys, weaponShares) : 1;
    const calc = f => {
      const v = evalSplit(world, monster, main, shares, weaponShares, convert, f, scale);
      if (scale < 1) {
        const full = evalSplit(world, monster, main, shares, weaponShares, convert, f, 1);
        return Math.max(v, full);
      }
      return v;
    };
    const oldM = calc(-100), newM = calc(floor);
    if (!(oldM > 0) || !Number.isFinite(oldM) || !Number.isFinite(newM) || newM <= oldM) return 1;
    return newM / oldM;
  }
  return { groups, milestones, rows, nodeGroups, nodeCategory, nodes, need, points, blank, cleanBuild, clean, gain, mods, stats, baseResist, unclampedResist, resistMult, floorRatio };
})();
