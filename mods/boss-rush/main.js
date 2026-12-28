// 頭目連戰（community.boss-rush）：每一波同時上場 10 隻頭目（數量可調），從 14 種裡隨機抽；全部打倒後休息幾秒，下一波更強。
const BOSS_LIST = [
  { monster: "corruptrogue3", name: "The Countess", key: "pk1" },
  { monster: "summoner", name: "The Summoner", key: "pk2" },
  { monster: "nihlathakboss", name: "Nihlathak", key: "pk3" },
  { monster: "andariel", name: "Andariel", actBoss: true },
  { monster: "duriel", name: "Duriel", actBoss: true },
  { monster: "mephisto", name: "Mephisto", actBoss: true },
  { monster: "diablo", name: "Diablo", actBoss: true },
  { monster: "baalcrab", name: "Baal", actBoss: true },
  { monster: "uberandariel", name: "Lilith", organ: "dhn" },
  { monster: "uberduriel", name: "Duriel (Uber)", organ: "bey" },
  { monster: "uberizual", name: "Izual", organ: "mbr" },
  { monster: "ubermephisto", name: "Mephisto (Uber)", actBoss: true },
  { monster: "uberdiablo", name: "Diablo (Uber)", actBoss: true },
  { monster: "uberbaal", name: "Baal (Uber)", actBoss: true },
];

const BOSS_NAMES = {
  corruptrogue3: { "zh-TW": "女伯爵", "zh-CN": "女伯爵", en: "The Countess" },
  summoner: { "zh-TW": "召喚師", "zh-CN": "召唤者", en: "The Summoner" },
  nihlathakboss: { "zh-TW": "尼拉塞克", "zh-CN": "尼拉塞克", en: "Nihlathak" },
  andariel: { "zh-TW": "安達莉爾", "zh-CN": "安达莉尔", en: "Andariel" },
  duriel: { "zh-TW": "都瑞爾", "zh-CN": "督瑞尔", en: "Duriel" },
  mephisto: { "zh-TW": "墨菲斯托", "zh-CN": "墨菲斯托", en: "Mephisto" },
  diablo: { "zh-TW": "迪亞布羅", "zh-CN": "迪亚波罗", en: "Diablo" },
  baalcrab: { "zh-TW": "巴爾", "zh-CN": "巴尔", en: "Baal" },
  uberandariel: { "zh-TW": "莉莉絲", "zh-CN": "莉莉丝", en: "Lilith" },
  uberduriel: { "zh-TW": "超級都瑞爾", "zh-CN": "超级督瑞尔", en: "Duriel (Uber)" },
  uberizual: { "zh-TW": "伊卒爾", "zh-CN": "衣卒尔", en: "Izual" },
  ubermephisto: { "zh-TW": "超級墨菲斯托", "zh-CN": "超级墨菲斯托", en: "Mephisto (Uber)" },
  uberdiablo: { "zh-TW": "超級迪亞布羅", "zh-CN": "超级迪亚波罗", en: "Diablo (Uber)" },
  uberbaal: { "zh-TW": "超級巴爾", "zh-CN": "超级巴尔", en: "Baal (Uber)" },
};

function uiLang(api) {
  const raw = String(api?.lang ?? api?.ctx?.lang ?? "zh-TW");
  return raw === "zh-TW" || raw === "zh-CN" ? raw : "en";
}

function tr(api, zhTW, zhCN, en) {
  const lang = uiLang(api);
  if (lang === "zh-TW") return zhTW;
  if (lang === "zh-CN") return zhCN;
  return en;
}

function bossLabel(api, monster, fallback) {
  if (typeof api?.translate === "function") {
    const t = api.translate(monster, "");
    if (t) return t;
  }
  const entry = BOSS_NAMES[monster];
  if (entry) return entry[uiLang(api)] || entry.en;
  return fallback || monster;
}

const HOLD_ACT_SEC = 30;
const CHAMBER_AREA = Object.freeze({ name: "Worldstone Chamber", floor: "worldstone-keep", scenery: "keep" });
const CHAMBER_ACT = 4; // 第 5 章（0-indexed），只給佈景／燈光／環境音用，不改 world.act
const CHAMBER_FALLBACK_LIGHT = (105 << 16) | (105 << 8) | 105; // 同 Pk() 對 worldstone chamber 的計算結果
const WHY = { clear: ["通關", "通关", "Cleared"], dead: ["陣亡", "阵亡", "Defeated"], left: ["離開", "离开", "Left"], worldChanged: ["換局", "换局", "New run"], cleanup: ["停用", "停用", "Turned off"], unload: ["停用", "停用", "Turned off"] };
const title = (api) => tr(api, "頭目連戰", "头目连战", "Boss Rush");

let state = null;
const activeWorlds = new WeakSet();
let audioModPromise = null;
let audioMod = null;
let hookedGame = null;
let hooksInstalled = false;
let gameHookHandles = [];

function makeChamberStretch() {
  return { area: { name: CHAMBER_AREA.name, floor: CHAMBER_AREA.floor, scenery: CHAMBER_AREA.scenery }, start: 0, end: Infinity, act: CHAMBER_ACT, index: 0 };
}

function gameRaw(api) {
  try { return api?.game?.raw?.() || null; } catch { return null; }
}

function isOwnWorld(world) {
  return !!(world && state && activeWorlds.has(world));
}

function loadAudioMod(api) {
  if (audioMod) return Promise.resolve(audioMod);
  if (audioModPromise) return audioModPromise;
  if (typeof api?.game?.source !== "function" || typeof api?.game?.importModule !== "function") return Promise.resolve(null);
  audioModPromise = api.game.source().then(async (src) => {
    const text = String(src?.text || "");
    const imports = [...text.matchAll(/import\s*\{([^}]*)\}\s*from\s*["'](\.\/[^"']+\.js)["']/g)];
    // 優先從 Game-*.js 匯入的 itemArt 模組找 z_（音樂）與 R_（環境音），不寫死雜湊檔名
    imports.sort((a, b) => (/itemArt/.test(b[2]) ? 1 : 0) - (/itemArt/.test(a[2]) ? 1 : 0));
    for (const m of imports) {
      if (!/\bz_\b/.test(m[1]) && !/\bR_\b/.test(m[1]) && !/itemArt/.test(m[2])) continue;
      try {
        const mod = await api.game.importModule(m[2]);
        if (typeof mod?.z_ === "function" || typeof mod?.R_ === "function") {
          audioMod = { playMusic: typeof mod.z_ === "function" ? mod.z_ : null, setAmbience: typeof mod.R_ === "function" ? mod.R_ : null };
          return audioMod;
        }
      } catch {}
    }
    return null;
  }).catch(() => { audioModPromise = null; return null; });
  return audioModPromise;
}

function playChamberAudio(api, world, worldId) {
  return loadAudioMod(api).then((audio) => {
    if (!audio || !state || !state.active || state.worldId !== worldId) return false;
    const g = gameRaw(api);
    if (!g || g.camp || g.world !== world) return false;
    try { audio.playMusic?.("act5"); } catch {}
    try { audio.setAmbience?.(CHAMBER_AREA.name, CHAMBER_ACT); } catch {}
    return true;
  }).catch(() => false);
}

function restoreAudio(api, act) {
  const audio = audioMod;
  if (!audio) return;
  const g = gameRaw(api);
  if (!g || g.camp) return;
  try { audio.setAmbience?.(null); } catch {}
  try {
    const n = Number.isInteger(act) ? Math.max(0, Math.min(4, act)) : 0;
    audio.playMusic?.(`act${n + 1}`);
  } catch {}
}

function chamberLightFn(g) {
  const lights = g?.scenery?.areaLights;
  const key = CHAMBER_AREA.name.toLowerCase();
  const entry = Array.isArray(lights) ? (lights[CHAMBER_ACT]?.[key] ?? lights.find((e) => e?.[key])?.[key]) : null;
  if (!entry) return () => CHAMBER_FALLBACK_LIGHT;
  const intensity = Math.max(Number(entry.intensity) || 0, 105);
  const ch = (v) => Math.round((Number(v) || 0) * intensity / 255);
  const color = (ch(entry.red) << 16) | (ch(entry.green) << 8) | ch(entry.blue);
  return () => color;
}

function callSceneryWithAct(scenery, method, world, setName, act) {
  if (typeof scenery?.[method] !== "function") return null;
  const prevAct = world.act;
  let changed = false;
  if (prevAct !== act) {
    try { world.act = act; changed = true; } catch {}
  }
  try {
    return scenery[method](world, setName);
  } finally {
    if (changed) { try { world.act = prevAct; } catch {} }
  }
}

function floorNameOf(g, area) {
  try {
    if (typeof g.floorOf === "function") return g.floorOf(area);
  } catch {}
  return area.floor;
}

function captureBackup(g) {
  return {
    world: g.world,
    act: g.world?.act ?? 0,
    terrain: g.terrain ?? null,
    here: g.director?.here ?? null,
    floor: g.ground?.area ?? null,
    sceneryName: g.scenery?.setName ?? null,
    lightTarget: g.lighting?.target ?? null,
    applied: false,
  };
}

function restoreChamber(api, backup, { restoreSound = true } = {}) {
  if (!backup) return;
  const g = gameRaw(api);
  if (!g || g.camp || g.world !== backup.world) return;
  if (!backup.applied) return;
  backup.applied = false;
  try { g.terrain = backup.terrain; } catch {}
  try { if (g.director) g.director.here = backup.here; } catch {}
  try { if (backup.floor && typeof g.ground?.setArea === "function") g.ground.setArea(backup.floor); } catch {}
  try {
    if (backup.sceneryName !== undefined && typeof g.scenery?.reset === "function") {
      // 遊戲的 scenery.reset() 不會先銷毀舊圖層精靈，須先 clear() 避免貼圖卸載後出現黑塊與 addressModeU 錯誤
      try { g.scenery.clear?.(); } catch {}
      callSceneryWithAct(g.scenery, "reset", backup.world, backup.sceneryName, backup.act);
    }
  } catch {}
  try {
    if (typeof g.lighting?.enter === "function") {
      if (typeof backup.lightTarget === "function") g.lighting.enter(backup.lightTarget, true);
      else if (backup.terrain?.here && typeof g.lightArea === "function") g.lightArea(backup.terrain.here, true);
      else g.lighting.target = backup.lightTarget;
    }
  } catch {}
  try { if (typeof g.automap?.reset === "function") g.automap.reset(backup.world); } catch {}
  if (restoreSound) restoreAudio(api, backup.act);
}

function hideActCard(g) {
  const root = g?.actCard?.root;
  if (!root || root.classList?.contains?.("hidden")) return;
  try {
    root.classList?.add?.("hidden");
    g.actCard.onHidden?.();
  } catch {}
}

function clearActorFromObstacles(g, actor, radiusFallback = 16) {
  if (!actor || !Number.isFinite(actor.x) || !Number.isFinite(actor.y)) return false;
  const w = g?.world, sc = g?.scenery;
  if (!w || !sc) return false;
  const r = Number.isFinite(actor.radius) && actor.radius > 0 ? actor.radius : radiusFallback;
  const blockedByProps = typeof sc.blocked === "function" ? sc.blocked(actor.x, actor.y, r, true) : false;
  const hitObstacle = Array.isArray(sc.obstacles) && sc.obstacles.some((o) => o?.kind && Math.hypot(actor.x - o.x, (actor.y - o.y) * 2) < (o.kind.block || 0) + r);
  if (!blockedByProps && !hitObstacle) return false;
  const ref = actor === w.player ? null : w.player;
  let spot = null;
  try {
    if (typeof w.clearOfProps === "function") spot = w.clearOfProps(actor.x, actor.y, r, ref);
    else if (typeof sc.reachableSpot === "function" && ref) spot = sc.reachableSpot(actor.x, actor.y, ref, r);
    else if (typeof sc.openSpot === "function") spot = sc.openSpot(actor.x, actor.y, r);
  } catch {}
  if (spot && Number.isFinite(spot.x) && Number.isFinite(spot.y)) {
    actor.x = spot.x; actor.y = spot.y;
    try { actor.sprite?.position?.set?.(spot.x, spot.y); if (actor.sprite) actor.sprite.zIndex = spot.y; } catch {}
    return true;
  }
  return false;
}

function uninstallGameHooks() {
  while (gameHookHandles.length) {
    const h = gameHookHandles.pop();
    try { h?.restore?.(); } catch {}
  }
  hookedGame = null;
  hooksInstalled = false;
}

function installGameHooks(api) {
  const g = gameRaw(api);
  if (!g || typeof api?.game?.wrap !== "function") return false;
  if (hooksInstalled && hookedGame === g) return true;
  uninstallGameHooks();
  hookedGame = g;
  hooksInstalled = true;

  if (typeof g.updateTerrain === "function") {
    const h = api.game.wrap(g, "updateTerrain", (orig) => function (...args) {
      if (isOwnWorld(this?.world) && state?.chamberApplied) return undefined;
      return orig.apply(this, args);
    });
    if (h) gameHookHandles.push(h);
  }
  if (typeof g.introduceAct === "function") {
    const h = api.game.wrap(g, "introduceAct", (orig) => function (...args) {
      if (isOwnWorld(this?.world) && state?.chamberApplied) {
        if (state.active) {
          hideActCard(this);
          playChamberAudio(api, this.world, state.worldId);
          try { this.hud?.banner?.(CHAMBER_AREA.name, "normal", { key: "area" }); } catch {}
        }
        return undefined;
      }
      return orig.apply(this, args);
    });
    if (h) gameHookHandles.push(h);
  }
  if (typeof g.enterAct === "function") {
    const h = api.game.wrap(g, "enterAct", (orig) => function (...args) {
      const res = orig.apply(this, args);
      if (isOwnWorld(this?.world) && state?.chamberApplied) {
        const stretch = makeChamberStretch();
        this.terrain = { stretch, here: stretch, border: null };
        if (this.director) this.director.here = { name: stretch.area.name, end: stretch.end };
        try { this.lighting?.enter?.(chamberLightFn(this), true); } catch {}
        return stretch;
      }
      return res;
    });
    if (h) gameHookHandles.push(h);
  }
  return true;
}

function finalizeChamber(g, api, mine, world, worldId, backup, tries = 0) {
  if (!state || state !== mine || !mine.active || mine.worldId !== worldId || g.world !== world || g.camp) return false;
  const floor = floorNameOf(g, CHAMBER_AREA);
  if (floor !== CHAMBER_AREA.floor) {
    mine.chamberFailed = true;
    api.log.warn(tr(api, "世界之石大殿地面素材載入失敗，維持原本的地圖", "世界之石大殿地面素材载入失败，维持原本的地图", "Worldstone Chamber floor failed to load; keeping the original map"));
    return false;
  }
  // 地面和佈景的圖是另外載入的，剛從別的地圖進來或電腦忙的時候會晚一點才換上；最多等 6 秒，不要馬上當成失敗
  const floorLate = "shown" in g.ground && g.ground.floors && g.ground.shown !== CHAMBER_AREA.floor, sceneryLate = "set" in g.scenery && g.scenery.assets && g.scenery.set === null;
  if ((floorLate || sceneryLate) && tries < 60 && typeof setTimeout === "function") {
    mine.chamberLoading = true;
    setTimeout(() => { if (!finalizeChamber(g, api, mine, world, worldId, backup, tries + 1) && tries + 1 >= 60) mine.chamberLoading = false; }, 100)?.unref?.();
    return false;
  }
  // 檢查非 lockstep 模式下地面是否真的載入成功
  if ("shown" in g.ground && (g.ground.floors ? g.ground.shown !== CHAMBER_AREA.floor : g.ground.shown && g.ground.shown !== CHAMBER_AREA.floor)) {
    mine.chamberFailed = true;
    restoreChamber(api, backup);
    api.log.warn(tr(api, "世界之石大殿地面素材載入失敗，維持原本的地圖", "世界之石大殿地面素材载入失败，维持原本的地图", "Worldstone Chamber floor failed to load; keeping the original map"));
    return false;
  }
  if ("set" in g.scenery && g.scenery.assets && g.scenery.set === null) {
    mine.chamberFailed = true;
    restoreChamber(api, backup);
    api.log.warn(tr(api, "世界之石大殿佈景素材載入失敗，維持原本的地圖", "世界之石大殿布景素材载入失败，维持原本的地图", "Worldstone Chamber scenery failed to load; keeping the original map"));
    return false;
  }
  const stretch = makeChamberStretch();
  g.terrain = { stretch, here: stretch, border: null };
  if (g.director) g.director.here = { name: CHAMBER_AREA.name, end: Infinity };
  try { g.lighting?.enter?.(chamberLightFn(g), true); } catch {}
  try { if (typeof g.automap?.reset === "function") g.automap.reset(world); } catch {}
  hideActCard(g);
  try { g.hud?.banner?.(CHAMBER_AREA.name, "normal", { key: "area" }); } catch {}
  backup.applied = true;
  mine.chamberApplied = true;
  mine.chamberLoading = false;
  mine.chamberBackup = backup;
  mine.spawnCleared = false;
  playChamberAudio(api, world, worldId);
  return true;
}

function applyChamber(ctx, api) {
  if (!state || !state.active || state.chamberApplied || state.chamberLoading || state.chamberFailed) return;
  const g = gameRaw(api);
  if (!g || g.camp || !g.world || !g.ground || !g.scenery) return;
  if (typeof g.ground.setArea !== "function" || (typeof g.scenery.reset !== "function" && typeof g.scenery.setAct !== "function")) return;

  installGameHooks(api);
  const world = g.world, worldId = state.worldId, mine = state;
  activeWorlds.add(world);

  // 先檢查素材清單是否存在；不存在就直接保留原本的地圖
  if (typeof g.ground.has === "function" && !g.ground.has(CHAMBER_AREA.floor)) {
    mine.chamberFailed = true;
    api.log.warn(tr(api, "找不到世界之石大殿地面素材，維持原本的地圖", "找不到世界之石大殿地面素材，维持原本的地图", "Worldstone Chamber floor asset missing; keeping the original map"));
    return;
  }
  if (g.ground.floors?.manifest && !g.ground.floors.manifest[CHAMBER_AREA.floor]) {
    mine.chamberFailed = true;
    api.log.warn(tr(api, "找不到世界之石大殿地面素材，維持原本的地圖", "找不到世界之石大殿地面素材，维持原本的地图", "Worldstone Chamber floor asset missing; keeping the original map"));
    return;
  }
  if (g.scenery.assets?.manifest?.sets && !g.scenery.assets.manifest.sets[CHAMBER_AREA.scenery]) {
    mine.chamberFailed = true;
    api.log.warn(tr(api, "找不到世界之石大殿佈景素材，維持原本的地圖", "找不到世界之石大殿布景素材，维持原本的地图", "Worldstone Chamber scenery asset missing; keeping the original map"));
    return;
  }

  const backup = captureBackup(g);
  mine.chamberBackup = backup;
  mine.chamberLoading = true;

  // 若遊戲支援 preload，先等地面與佈景載入完再切換，載入失敗就完全不動原本的地圖
  const preloadPromises = [];
  if (typeof g.ground.preload === "function" && g.ground.floors?.loaded instanceof Map) {
    try { g.ground.preload(CHAMBER_AREA.floor); } catch {}
    const fp = g.ground.floors.loaded.get(CHAMBER_AREA.floor);
    if (fp && typeof fp.then === "function") preloadPromises.push(fp.then((v) => ({ kind: "floor", ok: !!v }), () => ({ kind: "floor", ok: false })));
  }
  if (typeof g.scenery.preload === "function" && g.scenery.assets?.sets instanceof Map) {
    try { g.scenery.preload(CHAMBER_AREA.scenery); } catch {}
    const sp = g.scenery.assets.sets.get(CHAMBER_AREA.scenery);
    if (sp && typeof sp.then === "function") preloadPromises.push(sp.then((v) => ({ kind: "scenery", ok: !!v }), () => ({ kind: "scenery", ok: false })));
  }

  const commit = () => {
    if (!state || state !== mine || !mine.active || mine.worldId !== worldId || g.world !== world || g.camp) {
      mine.chamberLoading = false;
      return;
    }
    const groundRes = g.ground.setArea(CHAMBER_AREA.floor);
    // 先 clear() 銷毀原本場景的精靈與燈光，避免 scenery.reset() 直接 clear Map 遺留已卸載貼圖造成黑塊與 addressModeU 錯誤
    try { g.scenery.clear?.(); } catch {}
    const scRes = typeof g.scenery.reset === "function"
      ? callSceneryWithAct(g.scenery, "reset", world, CHAMBER_AREA.scenery, CHAMBER_ACT)
      : callSceneryWithAct(g.scenery, "setAct", world, CHAMBER_AREA.scenery, CHAMBER_ACT);
    const waiters = [];
    if (groundRes && typeof groundRes.then === "function") waiters.push(groundRes);
    if (scRes && typeof scRes.then === "function") waiters.push(scRes);
    if (!waiters.length) {
      finalizeChamber(g, api, mine, world, worldId, backup);
      return;
    }
    Promise.all(waiters).then(
      () => { finalizeChamber(g, api, mine, world, worldId, backup); },
      () => {
        mine.chamberLoading = false;
        mine.chamberFailed = true;
        restoreChamber(api, backup);
        api.log.warn(tr(api, "世界之石大殿素材載入失敗，維持原本的地圖", "世界之石大殿素材载入失败，维持原本的地图", "Worldstone Chamber assets failed to load; keeping the original map"));
      },
    );
  };

  if (!preloadPromises.length) {
    commit();
    return;
  }
  Promise.all(preloadPromises).then((results) => {
    if (!state || state !== mine || !mine.active || mine.worldId !== worldId || g.world !== world || g.camp) {
      mine.chamberLoading = false;
      return;
    }
    const bad = results.find((r) => !r.ok);
    if (bad) {
      mine.chamberLoading = false;
      mine.chamberFailed = true;
      api.log.warn(tr(api, "世界之石大殿素材載入失敗，維持原本的地圖", "世界之石大殿素材载入失败，维持原本的地图", "Worldstone Chamber assets failed to load; keeping the original map"));
      return;
    }
    commit();
  }, () => {
    mine.chamberLoading = false;
    mine.chamberFailed = true;
    api.log.warn(tr(api, "世界之石大殿素材載入失敗，維持原本的地圖", "世界之石大殿素材载入失败，维持原本的地图", "Worldstone Chamber assets failed to load; keeping the original map"));
  });
}

function loadRecord(api) {
  const old = api.storage.get("record", null) || {}, n = (v) => (Number.isFinite(v) ? v : 0);
  return { bestWave: n(old.bestWave), bestKills: Math.max(n(old.bestKills), n(old.bestStreak)), bestClearSec: Number.isFinite(old.bestClearSec) && old.bestWave ? old.bestClearSec : null, clears: n(old.clears ?? old.roundsCleared), owed: Math.max(0, Math.min(20, Math.floor(n(old.owed)))) };
}
const waveScale = (api, wave) => Math.pow(1 + Math.max(0, api.settings.get("waveGrowth")), Math.max(0, wave - 1));

// 每一波都重新洗牌，同一波盡量不重複；超過 14 隻才會出現第二隻同名的
function lineup(count) {
  const out = [];
  while (out.length < count) {
    const deck = BOSS_LIST.slice();
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    out.push(...deck.slice(0, count - out.length));
  }
  return out;
}

function begin(ctx, api) {
  Object.assign(state, { active: true, finished: false, settled: false, worldId: ctx.worldId, wave: 0, kills: 0, start: ctx.elapsedSec, queue: [], alive: new Map(), waveSize: 0, restUntil: null, leaveUntil: null, spot: ctx.playerPos ? { x: ctx.playerPos.x, y: ctx.playerPos.y } : null, chamberApplied: false, chamberLoading: false, chamberFailed: false, chamberBackup: null, spawnCleared: false });
  hold(ctx, api);
  api.run.clearField({});
  applyChamber(ctx, api);
}
function hold(ctx, api) {
  if (!ctx.training && !state.finished) api.run.holdActTime(HOLD_ACT_SEC, { suppressNativeSpawns: true, suppressActClear: true, pauseWaves: true });
}
const release = (api) => api.run.holdActTime(null);

function settle(api, reason, now) {
  if (!state || state.settled || !state.active) return;
  state.settled = true; state.active = false;
  const r = state.record, done = reason === "clear" || state.restUntil !== null ? state.wave : Math.max(0, state.wave - 1); // 休息中代表這一波已經打完
  r.bestWave = Math.max(r.bestWave, done); r.bestKills = Math.max(r.bestKills, state.kills);
  if (reason === "clear") { r.clears++; const sec = Math.max(0, Math.round(now - state.start)); if (r.bestClearSec === null || sec < r.bestClearSec) r.bestClearSec = sec; }
  api.storage.set("record", r);
  const why = tr(api, ...(WHY[reason] || [reason, reason, reason]));
  api.log.info(tr(api, `頭目連戰結算（${why}）：完成 ${done} 波，擊敗 ${state.kills} 隻頭目`, `头目连战结算（${why}）：完成 ${done} 波，击败 ${state.kills} 只头目`, `Boss Rush over (${why}): ${done} wave(s), ${state.kills} bosses`));
}

const maxWaves = (api) => Math.round(api.settings.get("waves"));
function nextWave(ctx, api) {
  state.wave++; state.restUntil = null;
  state.waveSize = Math.max(1, Math.min(20, Math.round(api.settings.get("bossesPerWave"))));
  state.queue = lineup(state.waveSize); state.alive = new Map(); state.tries = 0;
  api.log.info(tr(api, `第 ${state.wave} 波：${state.queue.map((b) => bossLabel(api, b.monster, b.name)).join("、")}`, `第 ${state.wave} 波：${state.queue.map((b) => bossLabel(api, b.monster, b.name)).join("、")}`, `Wave ${state.wave}: ${state.queue.map((b) => b.name).join(", ")}`));
}
// 同一瞬間全部上場：分批放的話，前面幾隻會在其他頭目到場前就被打倒
function sendBosses(ctx, api) {
  const hp = waveScale(api, state.wave) * Math.max(0.1, api.settings.get("bossLife") / 100), dmg = 1 + (waveScale(api, state.wave) - 1) * 0.5;
  const g = gameRaw(api);
  for (let n = 0; n < 20 && state.queue.length; n++) {
    const b = state.queue[0], prevLen = Array.isArray(g?.world?.enemies) ? g.world.enemies.length : -1;
    const got = api.director.spawnBoss({ monster: b.monster, name: b.name, hpMult: hp, dmgMult: dmg, ...(b.key && { key: b.key }), ...(b.organ && { organ: b.organ }), ...(b.actBoss && { actBoss: true }) });
    if (!got?.uid) {
      if (++state.tries < 25) return;
      api.log.warn(tr(api, `叫不出 ${bossLabel(api, b.monster, b.name)}，這一波少一隻`, `叫不出 ${bossLabel(api, b.monster, b.name)}，这一波少一只`, `Could not summon ${b.name}; this wave has one fewer`));
      state.waveSize--;
    } else {
      state.alive.set(got.uid, b);
      if (g && state.chamberApplied) {
        const rawBoss = prevLen >= 0 && g.world.enemies.length > prevLen ? g.world.enemies[g.world.enemies.length - 1] : null;
        if (rawBoss && !rawBoss.dead) clearActorFromObstacles(g, rawBoss, 24);
      }
    }
    state.tries = 0; state.queue.shift();
  }
}
// 只認自己叫出來的（uid）；同名的原生頭目不算
function countDead(api) {
  for (const uid of [...state.alive.keys()]) { const b = api.director.findBoss(uid); if (!b || b.dead) { state.alive.delete(uid); state.kills++; } }
}
const left = () => state.alive.size + state.queue.length;

// 通關獎勵要等遊戲產生（非同步）：加速時撿東西的時間可能不到一秒，所以拿到才回營地；提早離開就記著，下一場補發
function giveReward(ctx, api) {
  const mine = state, r = mine.record;
  if (mine.giving || !(r.owed > 0)) return;
  mine.giving = true;
  const save = () => api.storage.set("record", r);
  r.owed--; save(); // 先記成已發再請遊戲產生：中途關遊戲頂多少一件，不會重複領
  Promise.resolve(api.reward.item("unique", { perfect: true, minLevel: 60 })).catch((e) => ({ ok: false, reason: String(e?.message || e) })).then((x) => {
    mine.giving = false;
    if (x.ok) {
      if (state === mine && mine.leaveUntil !== null) mine.leaveUntil = Math.max(mine.leaveUntil, api.ctx.elapsedSec + 5); // 掉下來後留時間撿
      api.ui.notice([tr(api, "頭目連戰通關！", "头目连战通关！", "Boss Rush cleared!"), tr(api, "獎勵：", "奖励：", "Reward: ") + x.name + (x.perfect ? tr(api, "（屬性全滿）", "（属性全满）", " (perfect rolls)") : ""), tr(api, "掉在你腳邊，記得撿。", "掉在你脚边，记得捡。", "It dropped at your feet, so pick it up.")], 9);
    } else if (x.retry) { r.owed++; save(); }
    else api.log.warn(tr(api, "通關獎勵發不出來：", "通关奖励发不出来：", "Could not give the clear reward: ") + x.reason);
  });
}

function waveCleared(ctx, api) {
  const gold = Math.round(api.settings.get("waveGold") * state.wave), last = maxWaves(api) > 0 && state.wave >= maxWaves(api);
  if (gold > 0) api.reward.gold(gold);
  if (last) {
    settle(api, "clear", ctx.elapsedSec);
    state.leaveUntil = ctx.elapsedSec + Math.max(3, api.settings.get("clearLootSec"));
    state.record.owed = Math.min(20, state.record.owed + 1); state.rewardBy = Date.now() + 20000; api.storage.set("record", state.record);
    giveReward(ctx, api);
  } else state.restUntil = ctx.elapsedSec + Math.max(3, api.settings.get("restSec"));
}

function progress(ctx, api) {
  const total = maxWaves(api), of = total > 0 ? `${state.wave}/${total}` : String(state.wave);
  const count = (until) => Math.max(0, Math.ceil(until - ctx.elapsedSec));
  if (state.leaveUntil !== null) return { rest: true, text: tr(api, `通關！撿東西，${count(state.leaveUntil)} 秒後回營地`, `通关！捡东西，${count(state.leaveUntil)} 秒后回营地`, `Cleared! Loot now, back to camp in ${count(state.leaveUntil)}s`) };
  if (state.restUntil !== null) return { rest: true, text: tr(api, `第 ${of} 波完成，${count(state.restUntil)} 秒後下一波`, `第 ${of} 波完成，${count(state.restUntil)} 秒后下一波`, `Wave ${of} done, next in ${count(state.restUntil)}s`) };
  return { rest: false, text: tr(api, `第 ${of} 波，剩 ${left()} 隻頭目`, `第 ${of} 波，剩 ${left()} 只头目`, `Wave ${of}, ${left()} boss(es) left`) };
}

export default {
  onLoad(api) {
    state = { record: loadRecord(api), active: false, finished: false, settled: true, worldId: 0, wave: 0, kills: 0, queue: [], alive: new Map(), restUntil: null, leaveUntil: null, chamberApplied: false, chamberLoading: false, chamberFailed: false, chamberBackup: null, spawnCleared: false };
    installGameHooks(api);
    api.onCleanup(() => { uninstallGameHooks(); restoreChamber(api, state?.chamberBackup); release(api); settle(api, "cleanup", api.ctx.elapsedSec); api.ui.setBanner([]); });
  },
  onWorldStart(ctx, api) {
    if (state.worldId !== ctx.worldId) { restoreChamber(api, state.chamberBackup, { restoreSound: false }); settle(api, "worldChanged", ctx.elapsedSec); }
    if (ctx.inRun) begin(ctx, api); else release(api);
  },
  onTick(_dt, ctx, api) {
    const busy = state.active || state.leaveUntil !== null;
    if (busy && ctx.inRun && ctx.worldId !== state.worldId) { restoreChamber(api, state.chamberBackup, { restoreSound: false }); settle(api, "worldChanged", ctx.elapsedSec); begin(ctx, api); }
    else if (busy && !ctx.inRun) {
      restoreChamber(api, state.chamberBackup);
      state.leaveUntil = null; release(api);
      settle(api, ctx.state === "dead" && (Number.isFinite(ctx.deathTime) || ctx.playerLife <= 0) ? "dead" : "left", ctx.elapsedSec);
      return api.ui.setBanner([]);
    }
    if (!ctx.inRun || ctx.state !== "playing") return;
    if (state.finished && state.worldId === ctx.worldId) return; // 已經通關的那一局不再開打
    if (!busy) begin(ctx, api);
    else if (!state.chamberApplied && !state.chamberLoading && !state.chamberFailed) applyChamber(ctx, api);
    hold(ctx, api);
    if (!ctx.training) giveReward(ctx, api);
    if (state.chamberApplied && !state.spawnCleared) {
      const g = gameRaw(api);
      if (g?.scenery && Array.isArray(g.scenery.obstacles) && g.scenery.obstacles.length > 0) {
        state.spawnCleared = true;
        clearActorFromObstacles(g, g.world?.player, 16);
        const mercActor = g.world?.merc?.player || g.world?.merc;
        if (mercActor && Number.isFinite(mercActor.x)) clearActorFromObstacles(g, mercActor, 16);
        if (Array.isArray(g.world?.enemies)) {
          for (const e of g.world.enemies) if (e && !e.dead && (e.rank === "boss" || e.rank === "actBoss")) clearActorFromObstacles(g, e, 24);
        }
        if (state.spot && g.world?.player) state.spot = { x: g.world.player.x, y: g.world.player.y };
      }
    }

    if (state.leaveUntil !== null) {
      api.run.clearField({});
      if (ctx.elapsedSec >= state.leaveUntil && (!(state.giving || state.record.owed > 0) || Date.now() > state.rewardBy)) {
        state.leaveUntil = null; state.finished = true;
        api.ui.setBanner([]);
        if (!api.run.finishRun()) release(api); // 以「不記通關的離場」回營地
        return;
      }
    } else if (state.restUntil !== null) {
      api.run.clearField({});
      if (ctx.elapsedSec >= state.restUntil) nextWave(ctx, api);
    } else {
      if (!state.wave) nextWave(ctx, api);
      sendBosses(ctx, api);
      countDead(api);
      if (!left()) waveCleared(ctx, api);
    }
    const p = progress(ctx, api);
    api.run.setProgress(state.kills, `${title(api)} ${p.text}`, { resting: p.rest });
    api.ui.setBanner(api.settings.get("showBanner") ? [`${title(api)}｜${p.text}`] : []);
  },
  diagnostics: () => state && { wave: state.wave, alive: state.alive.size, waiting: state.queue.length, kills: state.kills, chamber: state.chamberApplied ? CHAMBER_AREA.name : null, chamberFloor: state.chamberApplied ? CHAMBER_AREA.floor : null, chamberFailed: !!state.chamberFailed, record: { ...state.record } },
  autoModes: {
    duel: {
      plan(ctx, api) {
        const name = tr(api, "頭目連戰：", "头目连战：", "Boss Rush: "), label = (tw, cn, en) => name + tr(api, tw, cn, en);
        if (!state || state.finished || state.leaveUntil !== null) return { goal: "loot", leave: null, label: label("撿取掉落物", "捡取掉落物", "looting") };
        if (state.restUntil !== null) {
          if (state.restUntil - ctx.elapsedSec > 2 || !state.spot) return { goal: "loot", leave: null, label: label("休息撿東西", "休息捡东西", "looting between waves") };
          return { goal: { ...state.spot }, leave: null, label: label("回到開闊處等下一波", "回到开阔处等下一波", "back to open ground") };
        }
        // 十隻一起上：打離自己最近的，邊打邊保持距離，不要衝進中間
        const me = ctx.playerPos, near = [...state.alive.keys()].map((uid) => api.director.findBoss(uid)).filter((b) => b && !b.dead && Number.isFinite(b.x)).sort((a, b) => (me ? Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y) : 0))[0];
        if (!near) return { goal: "auto", leave: null, label: label("等待頭目上場", "等待头目上场", "waiting for bosses") };
        const who = bossLabel(api, state.alive.get(near.uid)?.monster, near.name);
        return { goal: { x: near.x, y: near.y }, keepDistance: 260, leave: null, label: label(`打 ${who}，剩 ${left()} 隻`, `打 ${who}，剩 ${left()} 只`, `${who}, ${left()} left`) };
      },
    },
  },
  onUnload(api) { uninstallGameHooks(); restoreChamber(api, state?.chamberBackup); release(api); settle(api, "unload", api.ctx.elapsedSec); api.ui.setBanner([]); state = null; },
};
