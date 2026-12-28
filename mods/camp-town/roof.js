// 屋頂淡出控制器：
// - 依 roof 層圖塊的大格 (u, v) 做 8 鄰居連通分群，拆成一棟一棟的建築。
// - 初始化時一次建立「大格整數鍵 → 建築清單」查表（含屋頂自身格、屋頂懸挑覆蓋格、
//   以及被屋頂遮蓋的命名 NPC 周圍觸發格）。
// - 執行期只在玩家換格子時 O(1) 查表決定哪些建築要淡出；透明度動畫只更新 fadingSet 內正在變化的建築，
//   靜止或走在戶外時完全不掃描全部屋頂。
// - 呼叫原版 view.update 期間暫時以空陣列替換 view.roofs，避免原版每幀掃描與覆寫 visible。

const ROOF_EMPTY = [];
const ROOF_FADE_OUT_SPEED = 5.0; // 約 0.20 秒淡出至全透明
const ROOF_FADE_IN_SPEED = 3.5;  // 約 0.29 秒淡入恢復
const ROOF_NPC_TRIGGER_PX = 210; // 靠近被屋頂蓋住的 NPC 時提早淡出
const ROOF_KEY_BIAS = 2048;

function roofTileCoords(x, y) {
  return {
    u: Math.round((x / 80 + y / 40) / 2),
    v: Math.round((y / 40 - x / 80) / 2),
  };
}

function roofTileKey(u, v) {
  return ((u + ROOF_KEY_BIAS) * 4096) + (v + ROOF_KEY_BIAS);
}

function roofPieceBounds(r) {
  const s = r?.sprite;
  const tex = s?.texture;
  const w = Number(tex?.frame?.width ?? tex?.width) || 160;
  const h = Number(tex?.frame?.height ?? tex?.height) || 80;
  const ax = Number.isFinite(s?.anchor?.x) ? s.anchor.x : 0.5;
  const ay = Number.isFinite(s?.anchor?.y) ? s.anchor.y : 0.5;
  const left = r.x - ax * w;
  const top = r.y - ay * h;
  return {
    left,
    top,
    right: left + w,
    bottom: top + h,
    z: Number.isFinite(s?.zIndex) ? s.zIndex : r.y + 160,
  };
}

function roofBoxesOverlap(ax0, ay0, ax1, ay1, bx0, by0, bx1, by1) {
  return ax1 > bx0 && ax0 < bx1 && ay1 > by0 && ay0 < by1;
}

function roofInstall(view) {
  if (!view || typeof view.update !== "function" || !Array.isArray(view.roofs) || view.roofs.length === 0) {
    return null;
  }
  const roofs = view.roofs;
  const coords = roofs.map((r) => roofTileCoords(r.x, r.y));
  const byTile = new Map();
  for (let i = 0; i < roofs.length; i++) {
    const k = roofTileKey(coords[i].u, coords[i].v);
    let list = byTile.get(k);
    if (!list) { list = []; byTile.set(k, list); }
    list.push(i);
  }

  // 8 鄰居連通分群：相鄰屋頂塊歸為同一棟
  const assigned = new Int32Array(roofs.length);
  assigned.fill(-1);
  const buildings = [];
  for (let i = 0; i < roofs.length; i++) {
    if (assigned[i] !== -1) continue;
    const id = buildings.length;
    const pieces = [];
    const queue = [i];
    assigned[i] = id;
    while (queue.length > 0) {
      const cur = queue.pop();
      const { u, v } = coords[cur];
      const r = roofs[cur];
      const b = roofPieceBounds(r);
      r.building = String(id);
      pieces.push({ ref: r, u, v, bounds: b });
      for (let du = -1; du <= 1; du++) {
        for (let dv = -1; dv <= 1; dv++) {
          if (du === 0 && dv === 0) continue;
          const neighbors = byTile.get(roofTileKey(u + du, v + dv));
          if (!neighbors) continue;
          for (let j = 0; j < neighbors.length; j++) {
            const ni = neighbors[j];
            if (assigned[ni] === -1) {
              assigned[ni] = id;
              queue.push(ni);
            }
          }
        }
      }
    }
    buildings.push({ id, pieces, alpha: 1, target: 1 });
  }

  // 建立「大格整數鍵 → 建築清單」查表
  const tileMap = new Map();
  const addTrigger = (u, v, b) => {
    const k = roofTileKey(u, v);
    let list = tileMap.get(k);
    if (!list) {
      tileMap.set(k, [b]);
      return;
    }
    if (!list.includes(b)) list.push(b);
  };

  for (const b of buildings) {
    for (const p of b.pieces) {
      // 1) 屋頂自身所在格
      addTrigger(p.u, p.v, b);
      // 2) 屋頂懸挑／抬高視覺包圍盒蓋住的大格
      const { left, top, right, bottom, z } = p.bounds;
      const c0 = roofTileCoords(left, top);
      const c1 = roofTileCoords(right, top);
      const c2 = roofTileCoords(left, bottom);
      const c3 = roofTileCoords(right, bottom);
      const uMin = Math.min(c0.u, c1.u, c2.u, c3.u) - 1;
      const uMax = Math.max(c0.u, c1.u, c2.u, c3.u) + 1;
      const vMin = Math.min(c0.v, c1.v, c2.v, c3.v) - 1;
      const vMax = Math.max(c0.v, c1.v, c2.v, c3.v) + 1;
      for (let u = uMin; u <= uMax; u++) {
        for (let v = vMin; v <= vMax; v++) {
          const px = (u - v) * 80;
          const py = (u + v) * 40;
          // 只有站在屋頂後方／底下（未超過繪製 zIndex）且身體中心在屋頂縮進範圍內才觸發淡出
          if (py <= z + 16 && px >= left + 14 && px <= right - 14 && py - 24 >= top + 6 && py - 24 <= bottom - 6) {
            addTrigger(u, v, b);
          }
        }
      }
    }
  }

  // 3) 被屋頂蓋住的命名 NPC（含艾席拉、艾柯、亞特瑪、吉格拉許等背景 NPC）：靠近時該棟淡出
  const coveredNpcs = [];
  const viewNpcs = Array.isArray(view.npcs) ? view.npcs : [];
  for (const n of viewNpcs) {
    if (!n?.name || !Number.isFinite(n.x) || !Number.isFinite(n.y)) continue;
    const { u: nu, v: nv } = roofTileCoords(n.x, n.y);
    const nx0 = n.x - 22, ny0 = n.y - 72, nx1 = n.x + 22, ny1 = n.y + 8;
    const matched = [];
    for (const b of buildings) {
      let covers = false;
      for (const p of b.pieces) {
        if (p.u === nu && p.v === nv) { covers = true; break; }
        const { left, top, right, bottom, z } = p.bounds;
        if (n.y <= z + 20 && roofBoxesOverlap(nx0, ny0, nx1, ny1, left, top, right, bottom)) {
          covers = true;
          break;
        }
      }
      if (covers) matched.push(b);
    }
    if (matched.length === 0) continue;
    coveredNpcs.push({ id: n.id, name: n.name, buildings: matched.map((b) => b.id) });
    for (let du = -3; du <= 3; du++) {
      for (let dv = -3; dv <= 3; dv++) {
        const u = nu + du, v = nv + dv;
        const px = (u - v) * 80, py = (u + v) * 40;
        if (Math.hypot(px - n.x, py - n.y) <= ROOF_NPC_TRIGGER_PX) {
          for (const b of matched) addTrigger(u, v, b);
        }
      }
    }
  }

  const activeSet = new Set();
  const fadingSet = new Set();
  let lastKey = NaN;
  let restored = false;

  const applyBuilding = (b) => {
    const visible = b.alpha > 0.01;
    for (let i = 0; i < b.pieces.length; i++) {
      const s = b.pieces[i].ref?.sprite;
      if (!s || s.destroyed) continue;
      s.alpha = b.alpha;
      s.visible = visible;
    }
  };

  const evaluateTile = (hero) => {
    if (!hero || !Number.isFinite(hero.x) || !Number.isFinite(hero.y)) return;
    const { u, v } = roofTileCoords(hero.x, hero.y);
    const key = roofTileKey(u, v);
    if (key === lastKey) return;
    lastKey = key;
    const next = tileMap.get(key) || null;
    for (const b of activeSet) {
      if (!next || !next.includes(b)) {
        b.target = 1;
        activeSet.delete(b);
        fadingSet.add(b);
      }
    }
    if (next) {
      for (let i = 0; i < next.length; i++) {
        const b = next[i];
        if (b.target !== 0) {
          b.target = 0;
          activeSet.add(b);
          fadingSet.add(b);
        }
      }
    }
  };

  const stepFades = (dt) => {
    if (fadingSet.size === 0) return;
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0.016;
    for (const b of fadingSet) {
      if (b.target < b.alpha) {
        b.alpha = Math.max(b.target, b.alpha - safeDt * ROOF_FADE_OUT_SPEED);
      } else {
        b.alpha = Math.min(b.target, b.alpha + safeDt * ROOF_FADE_IN_SPEED);
      }
      applyBuilding(b);
      if (b.alpha === b.target) fadingSet.delete(b);
    }
  };

  const origUpdate = view.update;
  view.update = function (hero, dt, hover) {
    if (restored) return origUpdate.call(this, hero, dt, hover);
    const savedRoofs = this.roofs;
    this.roofs = ROOF_EMPTY;
    let res;
    try {
      res = origUpdate.call(this, hero, dt, hover);
    } finally {
      this.roofs = savedRoofs;
    }
    evaluateTile(hero);
    stepFades(dt);
    return res;
  };

  return {
    restore() {
      if (restored) return;
      restored = true;
      view.update = origUpdate;
      for (const b of buildings) {
        b.alpha = 1;
        b.target = 1;
        applyBuilding(b);
      }
      activeSet.clear();
      fadingSet.clear();
    },
    stats() {
      return {
        buildings: buildings.length,
        roofPieces: roofs.length,
        activeCount: activeSet.size,
        fadingCount: fadingSet.size,
        coveredNpcs,
        fadedBuildings: [...activeSet].map((b) => ({ id: b.id, alpha: Math.round(b.alpha * 100) / 100 })),
      };
    },
  };
}
