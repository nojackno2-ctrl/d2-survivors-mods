// 純 Node 測試（使用假遊戲物件，不啟動遊戲）：node tests/run.cjs
"use strict";
const pendingTests = [];
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const MODS_ROOT = path.resolve(__dirname, "..");
// 測試需要工具包的 mod 載入器：預設找旁邊的工具包資料夾，也可以用 D2_TOOLKIT 指定
const LOADER_PATH = [process.env.D2_TOOLKIT, "../toolkit", "D:/D2-Survivors/toolkit"].filter(Boolean)
  .map((dir) => path.resolve(MODS_ROOT, dir, "helper/mods.js")).find((file) => fs.existsSync(file));
if (!LOADER_PATH) { console.log("找不到工具包的 mod 載入器，略過測試（用 D2_TOOLKIT 指定工具包資料夾）"); process.exit(0); }
const modsLib = require(LOADER_PATH);
const { bundle } = require("../tools/bundle.cjs");

function readMod(folder) {
  const dir = path.join(MODS_ROOT, "mods", folder);
  return {
    manifest: JSON.parse(fs.readFileSync(path.join(dir, "mod.json"), "utf8")),
    source: bundle(path.join(dir, "main.js")),
  };
}

function makeFakeGame() {
  const spawnedBosses = [];
  const spawnedPacks = [];
  const g = {
    state: "playing",
    camp: null,
    level: 40,
    kills: 0,
    difficulty: "hell",
    tierDone: false,
    save: { gold: 1000, essences: [] },
    world: {
      act: 1,
      time: 0,
      actStart: 0,
      gold: 0,
      kills: 0,
      training: false,
      terror: { tier: 5 },
      player: { x: 0, y: 0, life: 500, maxLife: 500, level: 40, xp: 0 },
      enemies: [],
      corpses: [],
      boss: null,
    },
    director: {
      clearCalls: 0,
      boss(w, monster, name, mods) {
        const b = { kind: monster, monster, name, mods, rank: "boss", life: 1000, maxLife: 1000, damage: 100, dead: false };
        w.boss = b;
        w.enemies.push(b);
        spawnedBosses.push(b);
        return b;
      },
      clearField(w) {
        this.clearCalls++;
        for (const e of w.enemies) if (e && !e.dead && e.rank !== "breakable") e.dead = true;
        w.corpses.length = 0;
      },
      championPack(w) {
        const e = { kind: "fallen", rank: "champion", life: 200, maxLife: 200, damage: 20, dead: false };
        w.enemies.push(e);
        spawnedPacks.push({ kind: "champion", enemy: e });
      },
      elitePack(w) {
        const e = { kind: "zombie", rank: "elite", life: 300, maxLife: 300, damage: 30, dead: false };
        w.enemies.push(e);
        spawnedPacks.push({ kind: "elite", enemy: e });
      },
    },
    _spawnedBosses: spawnedBosses,
    _spawnedPacks: spawnedPacks,
  };
  return g;
}

function makeEnv(game, { dateMs = Date.parse("2026-12-26T12:00:00"), storageMap = new Map() } = {}) {
  let clock = 0;
  let curDateMs = dateMs;
  const banners = [];
  const doc = {
    body: { children: [], appendChild(el) { this.children.push(el); } },
    createElement(tag) {
      const el = {
        tag, style: {}, textContent: "", children: [], firstChild: null,
        attachShadow() {
          const sr = {
            children: [],
            get firstChild() { return this.children[0] || null; },
            appendChild(c) { this.children.push(c); banners.push(c.textContent); },
            removeChild(c) { this.children = this.children.filter((x) => x !== c); },
          };
          el._shadow = sr;
          return sr;
        },
        appendChild(c) { this.children.push(c); this.firstChild = this.children[0] || null; },
        removeChild(c) { this.children = this.children.filter((x) => x !== c); this.firstChild = this.children[0] || null; },
        remove() { doc.body.children = doc.body.children.filter((x) => x !== this); },
      };
      return el;
    },
  };
  const storage = {
    get: (k) => (storageMap.has(k) ? JSON.parse(JSON.stringify(storageMap.get(k))) : null),
    set: (k, v) => { storageMap.set(k, JSON.parse(JSON.stringify(v))); return true; },
  };
  const root = {
    __d2autobotGame: game,
    __d2gameBuild: "20261224.1",
    sessionStorage: { getItem: () => null },
    document: doc,
  };
  const loader = modsLib.createModLoader({
    root,
    storage,
    manualLoop: true,
    now: () => clock,
    dateNow: () => curDateMs,
    tickMs: 0,
  });
  return {
    loader,
    storageMap,
    root,
    banners,
    setClock(ms) { clock = ms; },
    setDate(ms) { curDateMs = ms; },
  };
}

const endless = readMod("endless-mode");
const bossRush = readMod("boss-rush");
const dailyQuests = readMod("daily-quests");
// 玩法說明寫在 mod.json，README 由工具產生：忘了更新就失敗
assert.equal(require("../tools/sync-docs.cjs").checkReadme(), true, "README 的玩法說明和 mod.json 不一致，請跑 node tools/sync-docs.cjs");

// 1. 清單、save 欄位、移除精華設定、allowHardcore 與語系檢查（只含 zh-TW 與 en）
for (const mod of [endless, bossRush, dailyQuests]) {
  const v = modsLib.validateManifest(mod.manifest, "20261224.1");
  assert.equal(v.ok, true, `${mod.manifest.id} 清單驗證失敗：${v.errors.join("; ")}`);
  assert.equal(mod.manifest.save, "shared", `${mod.manifest.id} 必須宣告 save: "shared"`);
  assert.deepEqual(Object.keys(mod.manifest.names).sort(), ["en", "zh-TW"]);
  assert.deepEqual(Object.keys(mod.manifest.descriptions).sort(), ["en", "zh-TW"]);
  assert.equal(
    (mod.manifest.settings || []).some((s) => /essence/i.test(s.key)),
    false,
    `${mod.manifest.id} 不可再有精華獎勵設定`,
  );
  if ((mod.manifest.declares?.hooks || []).includes("runMode")) {
    const hcDef = (mod.manifest.settings || []).find((s) => s.key === "allowHardcore");
    assert.ok(hcDef && hcDef.type === "boolean" && hcDef.default === false, `${mod.manifest.id} 須有 allowHardcore（預設 false）`);
  }
}
console.log("✔ 三個 mod 清單、save: shared、無精華設定、allowHardcore 與語系檢查通過");

// 2. 三個 mod 可以同時啟用：玩法各自從傳送點進場
{
  const g = makeFakeGame();
  const env1 = makeEnv(g);
  const r1 = env1.loader.load([endless, bossRush]);
  assert.equal(r1.ok, true);
  assert.deepEqual(r1.loaded, ["community.endless-mode", "community.boss-rush"]);
  env1.loader.destroy();

  const env2 = makeEnv(g);
  const r2 = env2.loader.load([endless, dailyQuests]);
  assert.equal(r2.ok, true);
  assert.deepEqual(r2.loaded, ["community.endless-mode", "community.daily-quests"]);
  env2.loader.destroy();

  const env3 = makeEnv(g);
  const r3 = env3.loader.load([bossRush, dailyQuests]);
  assert.equal(r3.ok, true);
  assert.deepEqual(r3.loaded, ["community.boss-rush", "community.daily-quests"]);
  env3.loader.destroy();
  console.log("✔ 玩法與每日任務可同時啟用");
}

// 3. 無盡模式：波次、難度曲線、頭目與獎勵、陣亡與離開結算、停用復原
{
  const g = makeFakeGame();
  const env = makeEnv(g);
  env.loader.load([endless]);
  env.loader.pump(100);
  assert.equal(env.loader.activeRunMode().wave, 1);

  // 第 30 秒觸發第一次增援（champion），幕時間維持在 30..330 秒安全區間（不觸發 360 秒幕首領）
  g.world.time = 30;
  g.world.kills = 25;
  env.loader.pump(200);
  assert.equal(g.world.time - g.world.actStart, 30, "第 30 秒幕時間應為 30 秒且不為負值 actStart");
  assert.equal(g.world.actStart, 0, "actStart 應維持非負（0）");
  assert.equal(g._spawnedPacks.length, 1);

  // 第 5 波（240 秒）：hpMult = 1 + 0.12*4 + 0.008*16 = 1.608, dmgMult = 1 + 0.06*4 = 1.24
  g.world.time = 240;
  g.world.kills = 120;
  env.loader.pump(300);
  assert.equal(env.loader.activeRunMode().wave, 5);
  assert.equal(g._spawnedBosses.length, 1, "第 5 波應召喚頭目");
  assert.equal(g._spawnedBosses[0].maxLife, Math.round(1000 * (1 + 0.12 * 4 + 0.008 * 16)));
  assert.ok(Math.abs(g._spawnedBosses[0].damage - 124) < 1e-6);
  assert.equal(g.world.gold, 25000, "第 5 波應發放 5000*5=25000 金幣");

  // 第 10 波（540 秒）：再出頭目、金幣 50000（不再發放精華）
  g.world.time = 540;
  g.world.kills = 300;
  env.loader.pump(400);
  assert.equal(env.loader.activeRunMode().wave, 10);
  assert.equal(g._spawnedBosses.length, 2);
  assert.equal(g.world.gold, 75000);
  assert.equal(g.save.essences.length, 0, "無盡模式不可再發放精華");

  // 陣亡結算紀錄（擬真死亡：life 歸零且 deathTime 啟用）
  g.state = "dead";
  g.deathTime = 0;
  g.world.player.life = 0;
  env.loader.pump(500);
  const rec1 = env.storageMap.get("d2mods:data:community.endless-mode").record;
  assert.equal(rec1.best.wave, 10);
  assert.equal(rec1.best.kills, 300);
  assert.equal(rec1.recent[0].reason, "dead");

  // 新的一局提前離開：應記錄 recent，但不覆蓋更佳的 best
  g.world = { ...g.world, time: 1000, actStart: 1000, kills: 0, gold: 0, player: { ...g.world.player, life: 500 }, enemies: [], corpses: [], boss: null };
  g.deathTime = null;
  g.state = "playing";
  env.loader.pump(600);
  g.world.time = 1065;
  g.world.kills = 40;
  env.loader.pump(700);
  g.state = "camp";
  g.camp = {};
  env.loader.pump(800);
  const rec2 = env.storageMap.get("d2mods:data:community.endless-mode").record;
  assert.equal(rec2.best.wave, 10, "較差紀錄不可覆蓋 best");
  assert.equal(rec2.recent[0].reason, "left");
  assert.equal(rec2.recent[0].wave, 2);

  // 停用復原
  env.loader.unloadAll("停用");
  assert.equal(env.loader.activeRunMode(), null);
  assert.equal(env.root.document.body.children.length, 0);
  env.loader.destroy();
  console.log("✔ 無盡模式（波次、曲線、頭目、獎勵、陣亡/離開結算、復原）通過");
}

// 4. 頭目連戰：每波 10 隻同時上場不重複、全滅後休息、倍率與血量%、無限波、失敗 25 次跳過、通關獎勵與結算/遷移
{
  const vm = require("node:vm");
  const pumpWaveSpawn = (loader, baseMs, count = 10) => {
    for (let i = 0; i < Math.ceil(count / 2); i++) loader.pump(baseMs + i * 20);
  };
  const livingBosses = (g) => g.world.enemies.filter((e) => !e.dead && e.rank !== "breakable");
  const killAll = (g, bossList) => {
    for (const b of bossList) { b.dead = true; b.life = 0; }
  };

  // (4a) 預設 5 波 × 10 隻：同時上場 10 隻且全部不同、全滅且休息滿才進下一波、每波 1.25 倍血量、金幣總和 900000、10 秒撿裝、ok:false 不中斷
  const g = makeFakeGame();
  const env = makeEnv(g);
  env.loader.load([bossRush]);
  let t = 0;
  for (let w = 1; w <= 5; w++) {
    pumpWaveSpawn(env.loader, t, w === 1 ? 10 : 12);
    t += 200;
    const waveAlive = livingBosses(g);
    assert.equal(waveAlive.length, 10, `第 ${w} 波應同時有 10 隻頭目`);
    assert.equal(new Set(waveAlive.map((b) => b.monster)).size, 10, `第 ${w} 波 10 隻頭目不可重複`);
    const expectLife = Math.round(1000 * Math.pow(1.25, w - 1));
    assert.ok(waveAlive.every((b) => b.maxLife === expectLife), `第 ${w} 波血量應為 ${expectLife}`);

    // 只殺 9 隻不可進入休息或下一波
    killAll(g, waveAlive.slice(0, 9));
    g.world.time += 5;
    env.loader.pump(t += 200);
    assert.equal(env.loader.activeRunMode().resting, false, `第 ${w} 波還剩 1 隻不可進入休息`);
    assert.equal(g._spawnedBosses.length, w * 10, `第 ${w} 波未全滅不可提早召喚下一波`);

    // 殺掉最後 1 隻
    killAll(g, waveAlive.slice(9));
    g.world.time += 5;
    env.loader.pump(t += 200);
    assert.equal(env.loader.activeRunMode().resting, true, `第 ${w} 波全滅後應進入休息或撿裝`);
    if (w < 5) {
      // 休息 5 秒未滿不可進下一波
      g.world.time += 3;
      env.loader.pump(t += 200);
      assert.equal(g._spawnedBosses.length, w * 10, "休息 5 秒未滿不可提早召喚下一波");
      g.world.time += 3;
      t += 200;
    }
  }
  // 第 5 波打完進入 10 秒撿裝倒數（假遊戲缺少原生道具函式，api.reward.item 會回 ok:false，不可報錯中斷）
  assert.equal(env.loader.activeRunMode().resting, true, "通關後撿裝期間應回報 resting: true");
  assert.match(env.banners[env.banners.length - 1] || "", /撿東西|loot/i, "應顯示撿裝倒數橫幅");
  assert.equal(livingBosses(g).length, 0, "撿裝倒數期間不出怪");
  g.world.time += 10;
  env.loader.pump(t += 1000);
  const rec = env.storageMap.get("d2mods:data:community.boss-rush").record;
  assert.equal(rec.clears, 1);
  assert.equal(rec.bestWave, 5);
  assert.equal(rec.bestKills, 50);
  assert.equal(typeof rec.bestClearSec, "number");
  assert.equal(g.world.gold, 60000 * (1 + 2 + 3 + 4 + 5), "5 波金幣總和應為 900000");
  assert.equal(g.save.essences.length, 0, "頭目連戰不可再發放精華");
  env.loader.destroy();

  // (4b) api.reward.item 呼叫參數驗證：通關只呼叫一次 ("unique", { perfect: true, minLevel: 60 })，resolve ok:false 不中斷
  {
    let answer = null;
    const rewardCalls = [];
    const warns = [];
    let finishCalls = 0;
    const modCtx = vm.createContext({ Math, Date, console, Number, Map, Set, Array, Object, String, Promise });
    vm.runInContext(bossRush.source.replace("export default", "globalThis.mod ="), modCtx);
    const mod = modCtx.mod;
    const store = new Map();
    const fakeBosses = new Map();
    let seq = 0;
    let time = 0;
    const settings = { bossesPerWave: 2, waves: 1, bossLife: 200, waveGrowth: 0.25, restSec: 3, clearLootSec: 5, waveGold: 1000, showBanner: true };
    const api = {
      lang: "zh-TW",
      ctx: { elapsedSec: 0 },
      storage: { get: (k, d) => (store.has(k) ? store.get(k) : d), set: (k, v) => store.set(k, JSON.parse(JSON.stringify(v))) },
      settings: { get: (k) => settings[k] },
      log: { info() {}, warn: (m) => warns.push(m) },
      ui: { setBanner() {}, notice() {} },
      onCleanup() {},
      run: {
        clearField() {},
        holdActTime() {},
        setProgress() {},
        finishRun() { finishCalls++; return true; },
      },
      reward: {
        gold() {},
        item(kind, opts) {
          rewardCalls.push([kind, opts]);
          return new Promise((done) => { answer = done; });
        },
      },
      director: {
        spawnBoss(def) {
          const uid = `b-${++seq}`;
          const b = { uid, monster: def.monster, name: def.name, hpMult: def.hpMult, dead: false };
          fakeBosses.set(uid, b);
          return b;
        },
        findBoss: (uid) => fakeBosses.get(uid) || null,
      },
    };
    mod.onLoad(api);
    const mkCtx = (extra = {}) => ({ inRun: true, state: "playing", worldId: 1, elapsedSec: time, playerLife: 500, playerPos: { x: 0, y: 0 }, ...extra });
    mod.onTick(0.2, mkCtx(), api);
    assert.equal(fakeBosses.size, 2);
    for (const b of fakeBosses.values()) assert.equal(b.hpMult, 2, "bossLife: 200 應讓 hpMult 為 2");
    for (const b of fakeBosses.values()) b.dead = true;
    time = 10;
    mod.onTick(0.2, mkCtx(), api);
    assert.equal(rewardCalls.length, 1, "通關應只呼叫一次 api.reward.item");
    assert.equal(rewardCalls[0][0], "unique");
    assert.deepEqual(JSON.parse(JSON.stringify(rewardCalls[0][1])), { perfect: true, minLevel: 60 });
    const settleAll = () => new Promise((r) => setTimeout(r, 5));
    pendingTests.push((async () => {
      time = 60; mod.onTick(0.2, mkCtx(), api);
      assert.equal(finishCalls, 0, "獎勵還沒產生完不可回營地");
      assert.equal(rewardCalls.length, 1, "等待中不可重複要");
      // 途中離場：遊戲回「戰鬥中才能發放」，記著下一場補發
      answer({ ok: false, reason: "戰鬥中才能發放物品", retry: true }); await settleAll();
      assert.equal(store.get("record").owed, 1, "沒拿到要記著");
      mod.onTick(0.2, mkCtx({ inRun: false, state: "camp" }), api);
      time = 0; for (const b of fakeBosses.values()) b.dead = true;
      mod.onWorldStart(mkCtx({ worldId: 2 }), api); mod.onTick(0.2, mkCtx({ worldId: 2 }), api);
      assert.equal(rewardCalls.length, 2, "下一場要補發");
      answer({ ok: true, name: "x", perfect: true }); await settleAll();
      assert.equal(store.get("record").owed, 0); mod.onTick(0.2, mkCtx({ worldId: 2 }), api); assert.equal(rewardCalls.length, 2, "補發只有一次");
      // 真的發不出來：記警告，不擋住回營地
      for (const b of fakeBosses.values()) b.dead = true;
      time = 5; mod.onTick(0.2, mkCtx({ worldId: 2 }), api); assert.equal(rewardCalls.length, 3);
      answer({ ok: false, reason: "no native item fn" }); await settleAll();
      assert.ok(warns.some((w) => w.includes("通關獎勵發不出來")), "ok:false 應記錄警告且不拋錯");
      time = 15; mod.onTick(0.2, mkCtx({ worldId: 2 }), api);
      assert.equal(finishCalls, 1, "ok:false 不可阻止撿裝後 finishRun");
      console.log("✔ 頭目連戰通關獎勵：等到拿到才回營地、提早離開下一場補發通過");
    })());
  }

  // (4c) waves: 0 無限波：打完第 1 波後繼續第 2 波並套用 waveGrowth 與 bossLife%
  {
    const g2 = makeFakeGame();
    const env2 = makeEnv(g2);
    env2.loader.load([{ ...bossRush, settings: { bossesPerWave: 10, waves: 0, bossLife: 150, waveGrowth: 0.25, restSec: 3 } }]);
    pumpWaveSpawn(env2.loader, 0, 10);
    const w1 = livingBosses(g2);
    assert.equal(w1.length, 10);
    assert.ok(w1.every((b) => b.maxLife === 1500), "bossLife: 150 第 1 波血量應為 1500");
    killAll(g2, w1);
    g2.world.time += 5;
    env2.loader.pump(1000);
    g2.world.time += 4;
    pumpWaveSpawn(env2.loader, 1200, 12);
    const w2 = livingBosses(g2);
    assert.equal(w2.length, 10, "waves: 0 應繼續出第 2 波");
    assert.equal(g2._spawnedBosses.length, 20);
    assert.ok(w2.every((b) => b.maxLife === Math.round(1000 * 1.25 * 1.5)), "第 2 波應乘 1.25 且套用 bossLife: 150%");
    env2.loader.destroy();
  }

  // (4d) spawnBoss 連續失敗 25 次跳過一隻，該波仍能結束並發獎進入下一波
  {
    const g3 = makeFakeGame();
    let failCount = 0;
    const origBoss = g3.director.boss.bind(g3.director);
    g3.director.boss = (w, monster, name, mods) => {
      if (failCount < 25) { failCount++; return null; }
      return origBoss(w, monster, name, mods);
    };
    const env3 = makeEnv(g3);
    env3.loader.load([{ ...bossRush, settings: { bossesPerWave: 2, waves: 2, restSec: 3, waveGold: 1000 } }]);
    for (let i = 0; i < 25; i++) env3.loader.pump(i * 10);
    assert.equal(failCount, 25, "應重試滿 25 次");
    assert.equal(g3._spawnedBosses.length, 1, "跳過失敗的那隻後應只召喚出剩下的 1 隻");
    killAll(g3, livingBosses(g3));
    g3.world.time += 2;
    env3.loader.pump(1000);
    assert.equal(g3.world.gold, 1000, "跳過一隻後全滅仍應結算該波金幣");
    assert.equal(env3.loader.activeRunMode().resting, true, "該波應正常結束並進入休息");
    env3.loader.destroy();
  }

  // (4e-0) 打完第 1 波、還在休息時離開：要算完成 1 波
  {
    const g = makeFakeGame(), env = makeEnv(g, { storageMap: new Map() });
    env.loader.load([{ ...bossRush, settings: { bossesPerWave: 3, waves: 5, restSec: 5 } }]);
    pumpWaveSpawn(env.loader, 0, 3); killAll(g, livingBosses(g)); g.world.time += 1; env.loader.pump(200);
    assert.equal(env.loader.activeRunMode().resting, true);
    g.state = "camp"; g.camp = {}; env.loader.pump(400);
    const r = env.storageMap.get("d2mods:data:community.boss-rush").record; assert.equal(r.bestWave, 1, "休息中離開也要記完成的那一波"); assert.equal(r.bestKills, 3);
  }
  // (4e) 陣亡 / 離開 / 換局：各自結算一次，紀錄 bestWave、bestKills、clears 正確；舊紀錄遷移
  {
    const oldStore = new Map([["d2mods:data:community.boss-rush", { record: { bestStreak: 14, roundsCleared: 2 } }]]);
    const g4 = makeFakeGame();
    const env4 = makeEnv(g4, { storageMap: oldStore });
    env4.loader.load([{ ...bossRush, settings: { bossesPerWave: 3, waves: 5, restSec: 3 } }]);
    pumpWaveSpawn(env4.loader, 0, 3);
    // 第 1 波全滅進第 2 波，再殺 1 隻後陣亡
    killAll(g4, livingBosses(g4));
    g4.world.time += 5;
    env4.loader.pump(200);
    g4.world.time += 4;
    pumpWaveSpawn(env4.loader, 400, 5);
    killAll(g4, livingBosses(g4).slice(0, 1));
    g4.world.time += 2;
    env4.loader.pump(600);
    // 換局：只結算一次（完成 1 波、擊殺 4 隻）
    g4.world = { ...g4.world, time: 100, actStart: 100, kills: 0, gold: 0, player: { ...g4.world.player, life: 500 }, enemies: [], corpses: [], boss: null };
    env4.loader.pump(800);
    let rec4 = env4.storageMap.get("d2mods:data:community.boss-rush").record;
    assert.equal(rec4.bestWave, 1, "第 2 波換局應記完成 1 波");
    assert.equal(rec4.bestKills, 14, "舊紀錄 bestStreak: 14 應遷移到 bestKills");
    assert.equal(rec4.clears, 2, "舊紀錄 roundsCleared: 2 應遷移到 clears");

    // 離開結算（未完成第 1 波）
    pumpWaveSpawn(env4.loader, 900, 3);
    g4.state = "camp";
    g4.camp = {};
    env4.loader.pump(1200);
    rec4 = env4.storageMap.get("d2mods:data:community.boss-rush").record;
    assert.equal(rec4.bestWave, 1);
    assert.equal(rec4.clears, 2);

    // 陣亡結算
    g4.state = "playing";
    g4.camp = null;
    g4.world = { ...g4.world, time: 200, actStart: 200, player: { ...g4.world.player, life: 500 }, enemies: [], corpses: [], boss: null };
    pumpWaveSpawn(env4.loader, 1300, 3);
    g4.state = "dead";
    g4.deathTime = 201;
    g4.world.player.life = 0;
    env4.loader.pump(1500);
    rec4 = env4.storageMap.get("d2mods:data:community.boss-rush").record;
    assert.equal(rec4.bestWave, 1);
    assert.equal(rec4.clears, 2);
    env4.loader.destroy();
  }
  console.log("✔ 頭目連戰（10 隻同場、休息、倍率/血量%、無限波、失敗跳過、獎勵與遷移）通過");
}

// 4f. 頭目連戰：固定世界之石大殿（地面、佈景、燈光、地名、小地圖、音樂、不改 world.act、其他局不受影響、載入失敗退回、停用還原、避開障礙）
{
  assert.equal(bossRush.manifest.version, "2.1.2");
  assert.ok(bossRush.manifest.permissions.includes("game"));
  for (const [lang, lines] of Object.entries(bossRush.manifest.guide)) {
    assert.ok(lines.length >= 1 && lines.length <= 12, `guide.${lang} 行數超過上限`);
    assert.ok(lines.every((l) => [...l].length <= 200), `guide.${lang} 有超過 200 字的行`);
  }
  assert.ok(bossRush.manifest.guide["zh-TW"].some((l) => l.includes("世界之石大殿")));
  assert.ok(bossRush.manifest.guide.en.some((l) => /Worldstone Chamber/i.test(l)));

  const makeChamberGame = ({ hasFloor = true, hasScenery = true, preloadOk = true, obstacles = [] } = {}) => {
    const calls = { ground: [], scenery: [], sceneryActs: [], lights: [], automap: [], banners: [], music: [], ambience: [], origUpdate: 0, origIntro: 0 };
    const origTerrain = { area: { name: "Blood Moor", floor: "blood-moor", scenery: "moor" }, start: 0, end: 180, act: 0, index: 0 };
    const origLightFn = () => 0xd0d0d0;
    const loadedMap = new Map();
    const setsMap = new Map();
    const g = makeFakeGame();
    g.world.act = 0;
    g.world.merc = { x: 100, y: 100, radius: 14 };
    g.world.player.radius = 14;
    g.terrain = { stretch: origTerrain, here: origTerrain, border: null };
    g.director.here = { name: "Blood Moor", end: 180 };
    g.floorOf = (a) => a.floor;
    g.ground = {
      area: "blood-moor",
      shown: "blood-moor",
      floors: { manifest: hasFloor ? { "blood-moor": {}, "worldstone-keep": {} } : { "blood-moor": {} }, loaded: loadedMap },
      has: (id) => (id === "worldstone-keep" ? hasFloor : true),
      preload(id) { loadedMap.set(id, Promise.resolve(preloadOk ? { id } : null)); },
      setArea(id) {
        calls.ground.push(id);
        this.area = id;
        this.shown = id === "worldstone-keep" && !preloadOk ? "blood-moor" : id;
        return Promise.resolve(this.shown === id);
      },
    };
    g.scenery = {
      setName: "moor",
      act: 0,
      set: { ok: true },
      obstacles,
      assets: { manifest: { sets: hasScenery ? { moor: {}, keep: {} } : { moor: {} } }, sets: setsMap },
      areaLights: [{}, {}, {}, {}, { "worldstone chamber": { intensity: 40, red: 255, green: 255, blue: 255 } }],
      preload(id) { setsMap.set(id, Promise.resolve(preloadOk ? { id } : null)); },
      reset(w, id) { calls.scenery.push(id); calls.sceneryActs.push(w.act); this.setName = id; this.act = w.act; this.set = { id }; return Promise.resolve(); },
      setAct(w, id) { return this.reset(w, id); },
      blocked(x, y, r) { return this.obstacles.some((o) => Math.hypot(x - o.x, (y - o.y) * 2) < (o.kind.block || 0) + r); },
      openSpot(x, y, r) {
        let nx = x;
        while (this.blocked(nx, y, r)) nx += 10;
        return { x: nx, y };
      },
      reachableSpot(x, y, _ref, r) { return this.openSpot(x, y, r); },
    };
    g.world.clearOfProps = (x, y, r, ref) => (ref ? g.scenery.reachableSpot(x, y, ref, r) : g.scenery.openSpot(x, y, r));
    g.lighting = {
      target: origLightFn,
      enter(fn) { this.target = fn; calls.lights.push(typeof fn === "function" ? fn(0) : null); },
    };
    g.automap = { reset(w) { calls.automap.push(w); } };
    g.hud = { banner(text, kind, opts) { calls.banners.push([text, kind, opts]); } };
    g.updateTerrain = () => { calls.origUpdate++; };
    g.introduceAct = () => { calls.origIntro++; };
    g.enterAct = () => origTerrain;
    g._calls = calls;
    g._origTerrain = origTerrain;
    g._origLightFn = origLightFn;
    return g;
  };

  const makeChamberLoader = (g) => {
    const wrapped = [];
    const hooksKit = {
      wrapMethod(obj, name, make) {
        const orig = obj[name];
        const fn = make(orig);
        obj[name] = fn;
        const h = { restore() { if (obj[name] === fn) obj[name] = orig; } };
        wrapped.push(h);
        return h;
      },
      inChain: () => false,
    };
    const root = { __d2autobotGame: g, __d2gameBuild: "20261224.1", __d2hooksKit: hooksKit, sessionStorage: { getItem: () => null }, document: null };
    const loader = modsLib.createModLoader({
      root,
      manualLoop: true,
      gameUrl: "http://local/assets/Game-TEST.js",
      readSource: async () => `import{z_ as _l,R_ as Xn}from"./itemArt-TEST.js";`,
      importModule: async (url) => {
        if (/itemArt-TEST\.js/.test(url)) {
          return {
            z_: (track) => g._calls.music.push(track),
            R_: (area, act) => g._calls.ambience.push([area, act]),
          };
        }
        throw new Error("unexpected import: " + url);
      },
    });
    return { loader, root };
  };

  // (4f-1) 正常切換、音樂環境音、不改 world.act、擋住 updateTerrain/introduceAct、停用完全還原
  pendingTests.push((async () => {
    const tick = () => new Promise((r) => setTimeout(r, 10));
    const obstacles = [{ x: 0, y: 0, kind: { block: 20 } }];
    const g = makeChamberGame({ obstacles });
    const { loader } = makeChamberLoader(g);
    const r = loader.load([{ ...bossRush, settings: { bossesPerWave: 2, waves: 2 } }]);
    assert.equal(r.ok, true);
    loader.pump(10);
    await tick();
    await tick();
    loader.pump(100);
    assert.equal(g.terrain.here.area.name, "Worldstone Chamber");
    assert.equal(g.director.here.name, "Worldstone Chamber");
    assert.equal(g.ground.area, "worldstone-keep");
    assert.equal(g.ground.shown, "worldstone-keep");
    assert.equal(g.scenery.setName, "keep");
    assert.equal(g._calls.sceneryActs[0], 4, "scenery.reset 時須以第 5 章載入火盆與神殿");
    assert.equal(g.world.act, 0, "world.act 不可被修改");
    assert.equal(g._calls.lights.at(-1), (105 << 16) | (105 << 8) | 105);
    assert.ok(g._calls.automap.length >= 1, "應重設小地圖");
    assert.ok(g._calls.banners.some((b) => b[0] === "Worldstone Chamber" && b[2]?.key === "area"));
    assert.deepEqual(g._calls.music.slice(-1), ["act5"]);
    assert.deepEqual(g._calls.ambience.slice(-1), [["Worldstone Chamber", 4]]);
    assert.ok(!g.scenery.blocked(g.world.player.x, g.world.player.y, 14), "玩家不可卡在障礙物內");
    // updateTerrain / introduceAct 在頭目連戰世界不可改回原本的地圖或音樂
    g.updateTerrain(1);
    assert.equal(g._calls.origUpdate, 0);
    g.introduceAct(0);
    assert.equal(g._calls.origIntro, 0);
    // 頭目若出生在障礙物上，須移至走得到的空地
    const trapped = { x: 0, y: 0, radius: 24, dead: false, rank: "boss" };
    g.world.enemies.push(trapped);
    const diag = loader.diagnostics()["community.boss-rush"];
    assert.equal(diag.chamber, "Worldstone Chamber");
    assert.equal(diag.chamberFloor, "worldstone-keep");
    // 停用後完全還原
    loader.unloadAll("test");
    assert.equal(g.terrain.here.area.name, "Blood Moor");
    assert.equal(g.director.here.name, "Blood Moor");
    assert.equal(g.ground.area, "blood-moor");
    assert.equal(g.scenery.setName, "moor");
    assert.equal(g.lighting.target, g._origLightFn);
    assert.deepEqual(g._calls.ambience.slice(-1), [[null, undefined]]);
    assert.deepEqual(g._calls.music.slice(-1), ["act1"]);
    loader.destroy();

    // (4f-2) 素材清單缺漏或載入失敗時維持原本的地圖
    for (const opts of [{ hasFloor: false }, { hasScenery: false }, { preloadOk: false }]) {
      const gf = makeChamberGame(opts);
      const { loader: lf } = makeChamberLoader(gf);
      lf.load([{ ...bossRush, settings: { bossesPerWave: 1, waves: 1 } }]);
      lf.pump(10);
      await tick();
      await tick();
      assert.equal(gf.terrain.here.area.name, "Blood Moor", `失敗條件 ${JSON.stringify(opts)} 應維持原本的地圖`);
      assert.equal(gf.ground.area, "blood-moor");
      assert.equal(gf.scenery.setName, "moor");
      assert.equal(lf.diagnostics()["community.boss-rush"].chamberFailed, true);
      lf.destroy();
    }

    // (4f-3) 其他模式（非頭目連戰世界）不受影響
    const gn = makeChamberGame();
    const { loader: ln, root: rn } = makeChamberLoader(gn);
    rn.__d2waypoint = { isModWorld: () => false };
    ln.load([{ ...bossRush, settings: { bossesPerWave: 1, waves: 1 } }]);
    ln.pump(10);
    await tick();
    gn.updateTerrain(1);
    gn.introduceAct(0);
    assert.equal(gn.terrain.here.area.name, "Blood Moor");
    assert.equal(gn._calls.origUpdate, 1);
    assert.equal(gn._calls.origIntro, 1);
    ln.destroy();
    console.log("✔ 頭目連戰世界之石大殿（切換、音樂、不改 act、失敗退回、停用還原、不影響其他局）通過");
  })());
}

// 隊友台詞：三種語言都有、長度放得進對話框；抱怨裝備時照身上真的空格說
{
  const vm = require("node:vm"), src = readMod("party").source.replace("export default", "globalThis.mod =") + "\n;globalThis.__t={LINES,CLASS_LINES,FIGHT_TALK,CAMP_TALK,SLOTS,CLASSES,gearLines,use:(c)=>{crew=c}};";
  const box = vm.createContext({ Math, Date, Promise, JSON, Map, Set, WeakMap, WeakSet, console, setTimeout, clearTimeout, Intl }); vm.runInContext(src, box); const t = box.__t;
  const all = [...Object.values(t.LINES).flat(), ...Object.values(t.CLASS_LINES).flat(), ...t.FIGHT_TALK.flat(), ...t.CAMP_TALK.flat()];
  assert.ok(all.length > 120); for (const x of all) { assert.equal(x.length, 3, JSON.stringify(x)); assert.ok(x.every((s) => typeof s === "string" && s.trim()) && x[0].length <= 20 && x[1].length <= 20 && x[2].length <= 60, JSON.stringify(x)); }
  assert.ok([...t.FIGHT_TALK, ...t.CAMP_TALK].every((p) => p.length === 2)); assert.deepEqual(Object.keys(t.CLASS_LINES).sort(), Object.keys(t.CLASSES).sort());
  t.use({ bare: () => [] }); assert.equal(t.gearLines("druid"), t.LINES.gear); t.use({ bare: () => ["boots"] });
  const said = t.gearLines("druid"); assert.ok(said.some((x) => x[0].includes("沒有鞋子")) && said.some((x) => x[0].includes("空了 1 格")) && said.some((x) => x[2].includes("boots"))); assert.ok(!JSON.stringify(said).includes("{")); t.use({}); assert.equal(t.gearLines("druid"), t.LINES.gear, "引擎沒有提供時說一般的");
  console.log("✔ 隊友台詞（三語、長度、鬥嘴成對、照實抱怨裝備）通過");
}

// 5. 每日任務：出題、進度、完成通知、獎勵排隊發放、不可重複領、換日與連續天數、平常不佔畫面
const KEY = "d2mods:data:community.daily-quests";
{
  // 隨便找一天，三個難度各抽到指定的任務
  const pickDay = (want, best, from = "2026-12-26") => {
    for (let n = 0; n < 4000; n++) {
      const ms = Date.parse(from + "T10:00:00") + n * 86400000, g = makeFakeGame(); g.kit = { id: "sorceress" }; g.save.terror = { sorceress: { cleared: best } };
      const env = makeEnv(g, { dateMs: ms }); env.loader.load([dailyQuests]); const st = env.storageMap.get(KEY).state; env.loader.destroy();
      if (st.quests.map((q) => q.id).join() === want) return ms;
    }
    throw new Error("找不到題目 " + want);
  };
  const open = (ms, best, storageMap = new Map()) => {
    const g = makeFakeGame(); g.kit = { id: "sorceress" }; g.save.terror = { sorceress: { cleared: best } }; g.state = "playing"; g.world.player.life = 100;
    g.newWorld = () => { g.world = { ...makeFakeGame().world, gold: g.world.gold }; };
    const env = makeEnv(g, { dateMs: ms, storageMap }); let clock = 0;
    env.loader.load([dailyQuests]);
    return { g, env, pump: (n = 1) => { for (let i = 0; i < n; i++) env.loader.pump(clock += 300); }, st: () => env.loader.diagnostics()["community.daily-quests"], disk: () => storageMap.get(KEY).state, storageMap };
  };
  const seen = new Set();
  for (let n = 0; n < 60; n++) { // 同一天固定、三個難度都有、沒打過恐怖層就不出恐怖層題目
    const ms = Date.parse("2027-01-01T10:00:00") + n * 86400000;
    for (const best of [0, 100]) { const a = open(ms, best), b = open(ms, best), q = a.disk().quests; assert.deepEqual(q, b.disk().quests); assert.deepEqual(q.map((x) => x.tier), ["normal", "hard", "challenge"]); assert.equal(new Set(q.map((x) => x.id)).size >= 2, true); if (!best) assert.ok(q.every((x) => !x.tierPct), "沒打過恐怖層不可出恐怖層題目"); q.forEach((x) => seen.add(x.id)); a.env.loader.destroy(); b.env.loader.destroy(); }
  }
  assert.deepEqual([...seen].sort(), ["boss", "clear", "fast", "gold", "kill", "runKill", "streak"], "每種任務都會出現");

  // 平常不佔畫面；完成時通知；難度要夠（99 級一場約四千隻，不可一場就全部做完）
  const ms = pickDay("kill,runKill,streak", 100), t = open(ms, 100);
  assert.equal(t.disk().quests[0].target >= 2000, true); t.pump(3); assert.equal(t.env.banners.length, 0, "沒完成任務時畫面上不可有東西");
  const goldBefore = t.g.world.gold; t.g.world.kills = 50000; t.pump(2);
  assert.deepEqual(t.st().quests.map((q) => q.done), [true, true, false]); assert.match(t.env.banners.join("\n"), /每日任務完成.*擊殺.*獎勵：.*金幣.*鑰/s, "要寫清楚完成什麼、拿到什麼");
  assert.ok(t.g.world.gold - goldBefore >= 100000, "金幣直接入帳");
  // 連勝：打贏累積，中途離開歸零
  const next = (won) => { if (won) { t.g.won = { tier: 60 }; t.pump(2); } t.g.won = null; t.g.newWorld(); t.g.world.terror = { tier: 60 }; t.g.world.player.life = 100; t.g.world.time = 20; t.pump(1); t.g.world.time = 60; t.pump(2); };
  t.g.world.terror = { tier: 60 }; next(false); next(true); next(true); assert.equal(t.st().quests[2].progress, 2); next(false); assert.equal(t.st().quests[2].progress, 0, "中途離開要重算");
  t.g.world.terror.tier = 49; t.g.won = { tier: 49 }; t.pump(2); assert.equal(t.st().quests[2].progress, 0, "層數不夠不算");
  for (let i = 0; i < 6; i++) next(true);
  assert.equal(t.st().quests[2].done, true); assert.equal(t.disk().allDone, true); assert.equal(t.disk().streak, 1);
  const saved = t.storageMap; t.env.loader.destroy();
  // 同日重開不可再領；隔天連續天數保留，跳過一天歸零；還沒拿到的物品留著
  const again = open(ms, 100, saved), gold = again.g.world.gold; again.g.world.kills = 99999; again.pump(3); assert.equal(again.g.world.gold, gold, "同一天不可重複領"); const waiting = again.st().pending; assert.ok(waiting > 0);
  again.env.setDate(ms + 86400000); again.g.camp = {}; again.pump(1); assert.equal(again.disk().streak, 1); assert.equal(again.st().pending, waiting, "沒拿到的獎勵不可消失"); assert.ok(again.disk().quests.every((q) => !q.done && !q.progress));
  again.env.setDate(ms + 3 * 86400000); again.pump(1); assert.equal(again.disk().streak, 0); again.env.loader.destroy();
  // CLI 重置：進度歸零、可再領一次；當天不多算連續天數；場上原有的擊殺不算；沒掉的獎勵留著
  {
    const id = "community.daily-quests", r = open(ms, 100), enter = () => { r.g.won = null; r.g.newWorld(); r.g.world.terror = { tier: 60 }; r.g.world.player.life = 100; r.g.world.time = 20; r.pump(1); r.g.world.time = 60; r.pump(1); }, win = () => { enter(); r.g.won = { tier: 60 }; r.pump(2); };
    r.pump(3); r.g.world.kills = 50000; r.pump(2); for (let i = 0; i < 6; i++) win();
    assert.equal(r.disk().allDone, true); assert.equal(r.disk().streak, 1); const quests = r.disk().quests.map((q) => [q.id, q.target]), left = r.st().pending; assert.ok(left > 0);
    assert.equal(r.env.loader.command(id, "nope").ok, false); assert.equal(r.disk().allDone, true, "不認得的指令不可動到資料");
    enter(); r.g.world.kills = 30000; r.pump(2); r.g.world.kills = 40000; r.g.world.gold += 500000; r.g.won = { tier: 60 }; // 最後這些還沒被 mod 讀到就重置
    const res = r.env.loader.command(id, "reset"); assert.equal(res.ok, true, res.error); assert.equal(res.quests.length, 3); assert.match(res.quests[0].text, /擊殺/);
    assert.deepEqual(r.disk().quests.map((q) => [q.id, q.target]), quests, "同一天還是同樣的題目"); assert.ok(r.disk().quests.every((q) => !q.done && !q.progress)); assert.equal(r.disk().allDone, false); assert.equal(r.st().pending, left);
    r.pump(3); assert.ok(r.st().quests.every((q) => !q.done && !q.progress), "場上原有的擊殺不可讓任務立刻完成");
    const gold = r.g.world.gold; r.g.world.kills += 9000; r.pump(2); assert.equal(r.st().quests[1].done, true); assert.ok(r.g.world.gold > gold, "重置後可以再領金幣");
    for (let i = 0; i < 6; i++) win(); assert.equal(r.disk().allDone, true); assert.equal(r.disk().streak, 1, "同一天不可多算連續天數"); assert.equal(r.disk().totalDone, 1);
    assert.equal(r.env.loader.command(id, "reset").ok, true); r.g.camp = {}; r.env.setDate(ms + 86400000); r.pump(1); assert.equal(r.disk().streak, 1, "重置後沒打完，隔天連續天數仍保留"); assert.equal(r.disk().counted, undefined);
    r.env.setDate(ms + 2 * 86400000); r.pump(1); assert.equal(r.disk().streak, 0);
    // 換日後、mod 還沒讀到新日期就重置：前一天那一場的擊殺也不算
    r.g.camp = null; enter(); r.g.world.kills = 50000; r.pump(2); r.env.setDate(ms + 3 * 86400000); assert.equal(r.env.loader.command(id, "reset").ok, true); r.g.world.kills += 1; r.pump(2);
    assert.ok(r.st().quests.every((q) => !q.done && q.progress <= 1), JSON.stringify(r.st().quests)); assert.equal(r.disk().counted, false);
    r.env.loader.destroy(); assert.equal(r.env.loader.command(id, "reset").ok, false, "mod 沒載入要回報錯誤");
  }
  // 限時任務：太慢不算
  const fastDay = pickDay("gold,boss,fast", 100), f = open(fastDay, 100); f.g.world.terror = { tier: 60 }; f.g.newWorld(); f.g.world.terror = { tier: 60 }; f.pump(1); f.g.world.time = 400; f.pump(1); f.g.won = { tier: 60 }; f.pump(2); assert.equal(f.st().quests[2].done, false);
  f.g.won = null; f.g.newWorld(); f.g.world.terror = { tier: 60 }; f.pump(1); f.g.world.time = 200; f.pump(1); f.g.won = { tier: 60 }; f.pump(2); assert.equal(f.st().quests[2].done, true);
  f.env.loader.destroy();
  // 金幣＝恰西全部各升一級＋這個角色用最高層打 20 場的收益；用真的 mod 函式算，價格由工具包提供
  {
    const vm = require("node:vm"), src = readMod("daily-quests").source.replace("export default", "globalThis.mod ="), data = new Map(), given = [], notes = []; let form = null;
    const ctxNow = { localDate: "2027-02-01", cls: "sorceress", terrorBest: 100, level: 99, goldGain: 5, worldId: 1, inRun: false, state: "camp", kills: 0, goldTotal: 0, elapsedSec: 0, terrorTier: 0, tierDone: false, training: false, playerLife: 1 };
      const fakeGame = {}; // 沒有對話選單的遊戲：走營地按鈕這條備援
    const api = { get ctx() { return { ...ctxNow }; }, lang: "zh-TW", settings: { get: (k) => (k === "difficulty" ? 100 : false) }, storage: { get: (k) => data.get(k) ?? null, set: (k, v) => data.set(k, JSON.parse(JSON.stringify(v))) }, log: { info() {}, warn() {} }, onCleanup() {}, translate: (k, f) => f,
      reward: { gold: (n) => { given.push(n); ctxNow.goldTotal += n; return { ok: true, added: n }; }, item: async () => ({ ok: true, name: "x" }), upgradeCost: async () => 40000000 }, game: { raw: () => fakeGame }, ui: { setMenuButton: (_l, f) => { form = f; }, notice() {}, setBanner() {}, openForm: (s) => notes.push(s.note) } };
    const box = vm.createContext({ Math, Date, Promise, JSON, Map, Set, console }); vm.runInContext(src, box); const wait = () => new Promise((r) => setTimeout(r, 5)), mod = box.mod, st = () => data.get("state"), total = () => st().quests.reduce((a, q) => a + q.reward.gold, 0);
    pendingTests.push((async () => {
      mod.onLoad(api); await wait(); assert.equal(total(), 40000000, "還沒有收益紀錄時先給升級費用"); assert.equal(JSON.stringify(st()).includes("codex"), false);
      form(); assert.match(notes.at(-1), /恰西全部屬性各升一級 40,000,000/); assert.match(notes.at(-1), /打贏一場恐怖層後/); assert.doesNotMatch(notes.at(-1), /法典/);
      // 打贏一場恐怖 40 層拿 62,000：基礎＝62000/(5+1.2)＝10000；最高 100 層＝10000×(5+1.8)＝68,000／場，20 場 1,360,000
      Object.assign(ctxNow, { inRun: true, state: "playing", worldId: 2, terrorTier: 40 }); mod.onWorldStart(api.ctx, api); mod.onTick(0.2, api.ctx, api); ctxNow.goldTotal += 62000; ctxNow.elapsedSec = 200; mod.onTick(0.2, api.ctx, api); ctxNow.tierDone = true; mod.onTick(0.2, api.ctx, api); await wait(); mod.onTick(0.2, api.ctx, api);
      const open = st().quests.filter((q) => !q.done); assert.ok(open.length); for (const q of open) assert.ok(Math.abs(q.reward.gold - 41360000 * { normal: 0.2, hard: 0.3, challenge: 0.5 }[q.tier]) <= 2000); form(); assert.equal(total(), 41360000, "三題加起來剛好等於總額"); assert.match(notes.at(-1), /今天的金幣共 41,360,000/); assert.match(notes.at(-1), /打 20 場恐怖 100 層 1,360,000/);
      const locked = JSON.stringify(st().price); ctxNow.tierDone = false; Object.assign(ctxNow, { worldId: 3 }); mod.onWorldStart(api.ctx, api); mod.onTick(0.2, api.ctx, api); ctxNow.goldTotal += 900000; mod.onTick(0.2, api.ctx, api); ctxNow.tierDone = true; mod.onTick(0.2, api.ctx, api); await wait(); assert.equal(JSON.stringify(st().price), locked, "當天的金額固定下來，不可一直變");
      // 重置後金額要用現在的收益重算，不可留在舊金額或備用數字
      const before = JSON.parse(locked); mod.onCommand("reset", api.ctx, api); await wait(); assert.ok(st().price.income > before.income); assert.equal(total(), st().price.upgrade + st().price.income, "重置後三題加起來等於新的總額"); assert.ok(st().income.sorceress.n >= 2, "收益紀錄要保留");
      ctxNow.localDate = "2027-02-02"; ctxNow.tierDone = false; mod.onTick(0.2, api.ctx, api); await wait(); assert.ok(st().price.income > 1360000, "收益紀錄跨日保留"); assert.equal(st().quests.every((q) => !q.done), true); mod.onUnload(api);
      console.log("✔ 每日任務金幣（升級費用＋20 場最高層收益）通過");
    })());
  }
  // 舊版資料直接換成新題目
  const old = open(ms, 100, new Map([[KEY, { state: { date: "2026-12-26", quests: [{ id: "kill", target: 100, progress: 100, claimed: true }], streak: 3, totalDone: 5 } }]])); assert.equal(old.disk().format, 2); assert.equal(old.disk().totalDone, 5); old.env.loader.destroy();
  { // 入口在阿卡拉的對話選單：第一頁才加、只加一次、任務對話中也找得到、停用還原；掛不上才退回營地按鈕
    const mod = new Function(require(path.join(__dirname, "../tools/bundle.cjs")).bundle(path.join(__dirname, "../mods/daily-quests/main.js")).replace(/export default/, "return"))();
    const hooks = require(path.join(process.env.D2_TOOLKIT || "D:/D2-Survivors/toolkit", "helper/hooks.js"));
    const run = (withMenus) => {
      const menus = [], buttons = [], forms = [], cleanups = [], data = new Map(), g = { camp: {}, state: "camp", hud: { hideNpcMenu() { g.hidden = true; } } };
      if (withMenus) Object.assign(g, {
        busy: false,
        showCampMenu(id, items) { menus.push([id, items]); this.state = "town"; },
        openAkara(confirm = null, tab = "main") { this.showCampMenu("akara", tab === "main" ? [{ label: "Trade" }, { label: "Reset" }] : [{ label: "Back" }]); },
        talkInCamp(id) { if (id === "akara") { if (!this.busy) this.openAkara(); } else if (id === "kashya") this.showCampMenu("kashya", [{ label: "Hire" }]); },
      });
      const raw = { ...g }, ctx = { state: "camp", inRun: false, level: 99, terrorBest: 100, goldTotal: 0, localDate: "2026-12-28" };
      const api = { lang: "zh-TW", ctx, translate: (k, d) => d, game: { raw: () => g, wrap: (o, k, f) => hooks.wrapMethod(o, k, f) }, storage: { get: (k) => data.get(k), set: (k, v) => data.set(k, v) }, settings: { get: () => false }, log: { warn() {}, info() {}, error() {} }, onCleanup: (f) => cleanups.push(f), reward: { upgradeCost: async () => null, item: async () => ({ ok: true }), gold: () => ({ ok: true }) }, ui: { setMenuButton: (label) => buttons.push(label), openForm: (spec) => forms.push(spec), notice() {}, setBanner() {} } };
      mod.onLoad(api); return { g, raw, api, menus, buttons, forms, cleanups };
    };
    const t = run(true), daily = (items) => items.filter((x) => x._d2daily);
    assert.deepEqual(t.buttons, [], "掛得上對話時不放營地按鈕");
    t.g.talkInCamp("akara"); assert.deepEqual(t.menus.at(-1)[1].map((x) => x.label), ["Trade", "每日任務", "Reset"]); assert.match(t.menus.at(-1)[1][1].note.text, /今天完成 0\/3/);
    assert.equal(t.menus.length, 1, "選單已開就不可再補開");
    t.menus.at(-1)[1][1].run(); assert.equal(t.g.hidden, true); assert.equal(t.g.state, "camp"); assert.equal(t.forms.length, 1); assert.equal(t.forms[0].title, "每日任務");
    t.g.openAkara(null, "earlier"); assert.equal(daily(t.menus.at(-1)[1]).length, 0, "子頁不加"); t.g.state = "camp";
    t.g.talkInCamp("kashya"); assert.equal(daily(t.menus.at(-1)[1]).length, 0, "其他人不加"); t.g.state = "camp";
    t.g.busy = true; t.g.talkInCamp("akara"); assert.deepEqual(t.menus.at(-1)[1].map((x) => x.label), ["每日任務"], "阿卡拉交代任務時也要有入口");
    mod.onCamp(t.api.ctx, t.api); t.g.busy = false; t.g.state = "camp"; t.g.talkInCamp("akara"); assert.equal(daily(t.menus.at(-1)[1]).length, 1, "重進營地不可重複加");
    t.api.game.raw = () => null; mod.onCamp(t.api.ctx, t.api); assert.deepEqual(t.buttons, [], "專家模式拿不到遊戲物件時，已掛上的選單照用、不多放按鈕"); t.api.game.raw = () => t.g;
    t.cleanups.forEach((f) => f()); mod.onUnload(t.api);
    for (const k of ["showCampMenu", "openAkara", "talkInCamp"]) assert.equal(t.g[k], t.raw[k], k + " 停用後要還原");
    assert.ok(readMod("daily-quests").manifest.permissions.includes("game"), "沒有 game 權限就拿不到對話選單");
    const f = run(false); assert.deepEqual(f.buttons, ["每日任務"], "掛不上才退回營地按鈕"); f.cleanups.forEach((x) => x()); assert.equal(f.buttons.at(-1), null); mod.onUnload(f.api);
    console.log("✔ 每日任務在阿卡拉的對話選單裡");
  }
  console.log("✔ 每日任務（出題、連勝、限時、通知、獎勵、換日與舊資料）通過");
}

// 6. 擬真遊戲回歸（重現 A/B/C/D）：10× 速、followWaves、events、actCleared、tierClock、同名頭目 uid、結算理由
function makeRealisticGame({ speed = 10, terrorTier = 100 } = {}) {
  const actEvents = [
    { at: 55, monster: "zombie1", name: "Corpsefire" },
    { at: 110, monster: "skeleton1", name: "Bonebreaker" },
    { at: 145, monster: "bloodraven", name: "Blood Raven" },
    { at: 215, monster: "fallen2", name: "Rakanishu" },
    { at: 250, monster: "brute2", name: "Treehead WoodFist" },
  ];
  const firedEvents = [];
  const makeWorld = (startTime = 0) => ({
    act: 0,
    time: startTime,
    actStart: startTime,
    gold: 0,
    kills: 0,
    training: false,
    terror: terrorTier ? { tier: terrorTier } : null,
    player: { x: 0, y: 0, life: 500, maxLife: 500, level: 80, xp: 0 },
    enemies: [{ kind: "fallen1", rank: "normal", life: 100, maxLife: 100, damage: 10, dead: false }],
    corpses: [],
    events: [],
    boss: null,
    actBoss: null,
    clone: {},
  });
  class FakeGame {
    constructor() {
      this.state = "playing";
      this.camp = null;
      this.level = 80;
      this.kills = 0;
      this.difficulty = "hell";
      this.tierDone = false;
      this.clearing = null;
      this.actClearedCalls = 0;
      this.speed = speed;
      this.save = { gold: 1000, essences: [] };
      this.world = makeWorld(0);
      this.tierClock = {
        warned: false,
        step(t) { return t >= 600 ? "over" : null; },
      };
      this.director = this._makeDirector();
    }
    _makeDirector() {
      return {
        next: 0,
        bossSpawned: false,
        cleared: false,
        timeUp: false,
        waves: terrorTier ? { wave: 0, killsAt: 0, done: false, size: 10 } : null,
        firedEvents,
        boss(world, monster, name, mods) {
          const b = { kind: monster, monster, name, mods, rank: "boss", life: 1000, maxLife: 1000, damage: 100, dead: false };
          world.boss = b;
          world.enemies.push(b);
          return b;
        },
        clearField(world) {
          for (const e of world.enemies) if (e && !e.dead && e.rank !== "breakable") e.dead = true;
          world.corpses.length = 0;
        },
        spawnPack(world, monster, count = 3) {
          if (!monster) throw new Error("spawnPack requires monster");
          for (let i = 0; i < count; i++) {
            world.enemies.push({ kind: monster, rank: "normal", life: 100, maxLife: 100, damage: 10, dead: false });
          }
          return count;
        },
        championPack(world, monster) {
          if (!monster) throw new Error("championPack requires monster");
          const c = { kind: monster, rank: "champion", life: 200, maxLife: 200, damage: 20, dead: false };
          world.enemies.push(c);
          return c;
        },
        elitePack(world, phase) {
          if (!phase || typeof phase !== "object") throw new Error("elitePack requires phase");
          const c = { kind: phase.monster || "zombie1", rank: "champion", life: 300, maxLife: 300, damage: 30, dead: false };
          world.enemies.push(c);
          return true;
        },
        guardPack(world) {
          for (let i = 0; i < 3; i++) {
            world.enemies.push({ kind: "fallen1", rank: "champion", life: 220, maxLife: 220, damage: 22, dead: false });
          }
          return true;
        },
        update(world) {
          if (this.waves && !this.cleared) {
            const k = world.kills - this.waves.killsAt;
            if (k >= this.waves.size) {
              this.waves.wave++;
              this.waves.killsAt = world.kills;
              if (this.waves.wave >= 9) this.waves.done = true;
            }
            if (this.waves.done) world.actStart = world.time - 360;
            else world.actStart = world.time - Math.min(359.5, this.waves.wave * 40 + (k / this.waves.size) * 40);
          }
          const i = world.time - world.actStart;
          const living = world.enemies.filter((e) => e && !e.dead && e.rank !== "breakable").length;
          if (living < 12) {
            world.enemies.push({ kind: "fallen1", rank: "normal", life: 100, maxLife: 100, damage: 10, dead: false });
          }
          while (this.next < actEvents.length && actEvents[this.next].at <= i) {
            const ev = actEvents[this.next++];
            firedEvents.push(ev.name);
            const nb = { kind: ev.monster, monster: ev.monster, name: ev.name, rank: "boss", life: 500, maxLife: 500, damage: 40, dead: false };
            world.boss = nb;
            world.enemies.push(nb);
          }
          if (!this.bossSpawned && i >= 360) {
            this.bossSpawned = true;
            const ab = { kind: "andariel", monster: "andariel", name: "Andariel", rank: "actBoss", life: 5000, maxLife: 5000, damage: 150, dead: false };
            world.actBoss = ab;
            world.boss = ab;
            world.enemies.push(ab);
          }
        },
      };
    }
    actCleared() {
      this.actClearedCalls++;
      this.clearing = { at: this.world.time };
      this.director.cleared = true;
    }
    bossFell() { this.bossFellCalls = (this.bossFellCalls || 0) + 1; }
    victory() { this.victoryCalls = (this.victoryCalls || 0) + 1; }
    tierVictory() { this.tierVictoryCalls = (this.tierVictoryCalls || 0) + 1; }
    leaveTier() { this.leaveTierCalls = (this.leaveTierCalls || 0) + 1; }
    leaveRun() {
      this.leaveRunCalls = (this.leaveRunCalls || 0) + 1;
      if (this.state === "paused") {
        if (this.world?.terror && this.save?.terror?.sorceress) {
          this.save.terror.sorceress.left = true;
        }
        this.save.gold += Math.max(0, Math.floor(this.world?.gold || 0));
        this.camp = {};
        this.state = "camp";
      }
    }
    killEnemy(e) {
      e.dead = true;
      e.life = 0;
      this.world.kills++;
      this.kills = this.world.kills;
      if (e.rank === "actBoss") this.world.events.push({ type: "actCleared" });
    }
    newWorld(startTime) {
      this.world = makeWorld(startTime);
      this.director = this._makeDirector();
      this.clearing = null;
      this.state = "playing";
      this.camp = null;
    }
    tick(frameDt) {
      const subDt = frameDt / this.speed;
      for (let s = 0; s < this.speed && this.state === "playing"; s++) {
        this.world.time += subDt;
        this.director.update(this.world, subDt);
        for (const ev of this.world.events.splice(0)) {
          if (ev.type === "actCleared" && !this.clearing) this.actCleared();
        }
        if (this.world.terror && this.tierClock.step(this.world.time) === "over") {
          this.state = "dead";
          this.world.player.life = 0;
        }
      }
    }
    drinkFrom() {}
  }
  return new FakeGame();
}

// 6a. 問題 A & C：頭目連戰 — 幕時間停住、無原生怪與事件、world.boss 被覆蓋與同名原生頭目死亡不誤認、打完 5 波才通關離場
{
  const g = makeRealisticGame({ speed: 10, terrorTier: 100 });
  const env = makeEnv(g);
  env.loader.load([bossRush]);
  for (let i = 0; i < 5; i++) env.loader.pump(i * 20);
  // 跑 120 秒（10× 速）並模擬擊殺數推進：不應觸發原生事件或幕首領，場上只有我們召喚的 10 隻頭目
  g.world.kills = 120;
  for (let i = 0; i < 12; i++) g.tick(10);
  env.loader.pump(200);
  assert.ok(g.world.time - g.world.actStart < 60, `頭目連戰幕時間不應前進到換幕：${g.world.time - g.world.actStart}`);
  assert.equal(g.director.firedEvents.length, 0, "頭目連戰不可觸發原生具名事件");
  assert.equal(g.director.bossSpawned, false, "頭目連戰不可觸發 360 秒幕首領");
  assert.equal(g.clearing, null, "頭目連戰未打完 5 波前不可通關離場");
  const living = g.world.enemies.filter((e) => !e.dead && e.rank !== "breakable");
  assert.equal(living.length, 10, `頭目連戰場上應只有自己召喚的 10 隻頭目（目前 ${living.length}）`);

  // 模擬同名原生頭目被塞進 world.boss 並死掉 → 不可誤認！
  const ourBoss = living[0];
  const fakeNativeSameName = { kind: ourBoss.monster, monster: ourBoss.monster, name: ourBoss.name, rank: "boss", life: 1, maxLife: 100, dead: false };
  g.world.enemies.push(fakeNativeSameName);
  g.world.boss = fakeNativeSameName;
  g.killEnemy(fakeNativeSameName);
  env.loader.pump(400);
  assert.equal(env.loader.activeRunMode().resting, false, "原生同名頭目死亡不可被誤認進入休息");
  assert.equal(env.loader.diagnostics()["community.boss-rush"].kills, 0, "原生同名頭目死亡不可計入擊殺數");

  // 依序打完 5 波，每波 10 隻（含 actBoss/organ）皆不可提前觸發通關
  for (let w = 1; w <= 5; w++) {
    if (w > 1) {
      for (let i = 0; i < 6; i++) env.loader.pump(w * 2000 + i * 20);
    }
    const alive = g.world.enemies.filter((e) => !e.dead && e.rank !== "breakable" && e !== fakeNativeSameName);
    assert.equal(alive.length, 10, `第 ${w} 波應有 10 隻頭目在場上`);
    for (const cur of alive) g.killEnemy(cur);
    g.tick(1);
    env.loader.pump(w * 2000 + 500);
    if (w < 5) {
      assert.equal(g.clearing, null, `第 ${w} 波後不可提前通關離場`);
      assert.equal(env.loader.activeRunMode().resting, true, `第 ${w} 波後應休息`);
      const restLiving = g.world.enemies.filter((e) => !e.dead && e.rank !== "breakable");
      assert.equal(restLiving.length, 0, "休息期間全場應清空");
      g.world.time += 6;
      env.loader.pump(w * 2000 + 800);
    }
  }
  const recA = env.storageMap.get("d2mods:data:community.boss-rush").record;
  assert.equal(recA.clears, 1);
  assert.equal(recA.bestWave, 5);
  assert.equal(recA.bestKills, 50);
  assert.equal(env.loader.activeRunMode().resting, true, "打完 5 波後應先進入 10 秒撿裝倒數");
  assert.equal(g.leaveRunCalls || 0, 0, "10 秒未滿前不可離場");
  g.world.time += 10;
  pendingTests.push((async () => {
  for (let n = 0; n < 100 && !g.leaveRunCalls; n++) { env.loader.pump(20000 + n * 200); await new Promise((r) => setTimeout(r, 5)); } // 獎勵是非同步的，有結果才回營地
  assert.equal(g.leaveRunCalls, 1, "10 秒撿裝倒數結束後應走 leaveRun 回營地");
  assert.equal(g.state, "camp");
  assert.equal(g.actClearedCalls, 0, "不可呼叫 actCleared");
  assert.equal(g.bossFellCalls || 0, 0, "不可呼叫 bossFell");
  assert.equal(g.victoryCalls || 0, 0, "不可呼叫 victory");
  assert.equal(g.tierVictoryCalls || 0, 0, "不可呼叫 tierVictory");
  assert.equal(g.leaveTierCalls || 0, 0, "不可呼叫 leaveTier");
  assert.equal(g.clearing, null, "不可建立 clearing");
  env.loader.destroy();
  console.log("✔ 擬真頭目連戰（A/C：停時、清場、uid、10 秒撿裝、不記通關離場）通過");
  })());
}

// 6b. 問題 B：無盡模式 — 不換幕不通關、時間在 30..330 循環、原生＋增援怪量 60->200、全域新敵人只套一次倍率、每 5 波頭目
{
  const g = makeRealisticGame({ speed: 10, terrorTier: 100 });
  const env = makeEnv(g);
  env.loader.load([endless]);
  env.loader.pump(0);
  // 推 360 秒（含大量擊殺），驗證不會通關、不會超過 330 秒、不會死於 tierClock
  g.world.kills = 200;
  for (let i = 0; i < 36; i++) {
    g.tick(10);
    env.loader.pump((i + 1) * 200);
  }
  assert.equal(g.clearing, null, "無盡模式不可通關離場");
  assert.equal(g.director.bossSpawned, false, "無盡模式不可觸發 360 秒原生幕首領");
  const actElapsed = g.world.time - g.world.actStart;
  assert.ok(actElapsed >= 30 && actElapsed < 331, `無盡模式幕時間應在 30..330s 區間，實際為 ${actElapsed}`);
  assert.ok(env.loader.activeRunMode().wave >= 5, "360 秒應已超過第 5 波");
  const living = g.world.enemies.filter((e) => !e.dead && e.rank !== "breakable");
  assert.ok(living.length >= 20, `無盡模式增援應讓場上夠熱鬧（目前 ${living.length}）`);
  // 驗證有原生怪也被套用波次倍率（maxLife > 100）
  const scaledNative = g.world.enemies.some((e) => e.rank === "normal" && e.maxLife > 100);
  assert.equal(scaledNative, true, "無盡模式應把血量倍率套用到所有新出現的原生敵人");
  // 再跑過 600 秒也不會被 tierClock 判死
  for (let i = 0; i < 30; i++) {
    g.tick(10);
    env.loader.pump(10000 + i * 200);
  }
  assert.equal(g.state, "playing", "無盡模式超過 600 秒不可被 tierClock 判死");
  env.loader.destroy();
  console.log("✔ 擬真無盡模式（B：30..330s 循環、不通關、增援夠量、全域倍率只套一次）通過");
}

// 6c. 問題 D：換局 / 玩家離開 / 陣亡 結算理由分明
{
  const g = makeRealisticGame({ speed: 10, terrorTier: 100 });
  const env = makeEnv(g);
  env.loader.load([endless]);
  env.loader.pump(0);
  g.tick(10);
  env.loader.pump(100);
  // 換局（自動戰鬥重刷同層，直接換新 world）
  g.newWorld(200);
  env.loader.pump(200);
  let rec = env.storageMap.get("d2mods:data:community.endless-mode").record;
  assert.equal(rec.recent[0].reason, "worldChanged", "換局應記為 worldChanged");
  // 傳送門過場（state=dead 但 player.life > 0）應記為 left 而不是 dead
  g.state = "dead";
  g.world.player.life = 500;
  env.loader.pump(300);
  rec = env.storageMap.get("d2mods:data:community.endless-mode").record;
  assert.equal(rec.recent[0].reason, "left", "過場/離場（life>0）不可誤記為陣亡");
  // 真正陣亡（state=dead 且 player.life <= 0）
  g.newWorld(400);
  env.loader.pump(400);
  g.state = "dead";
  g.world.player.life = 0;
  env.loader.pump(500);
  rec = env.storageMap.get("d2mods:data:community.endless-mode").record;
  assert.equal(rec.recent[0].reason, "dead", "真正陣亡應記為 dead");
  env.loader.destroy();
  console.log("✔ 結算理由區分（clear/dead/left/worldChanged）通過");
}

// 6d. 暫停離開回營地：遊戲會換成營地的場景，要記成「玩家離開」，不是「換局」；兩個玩法都一樣
for (const [mod, key] of [[endless, "endless-mode"], [bossRush, "boss-rush"]]) {
  const g = makeRealisticGame({ speed: 10, terrorTier: 100 }), env = makeEnv(g);
  env.root._logs = []; env.root.__d2emitLog = (...x) => env.root._logs.push(JSON.stringify(x));
  env.loader.load([mod]); env.loader.pump(0); g.tick(10); env.loader.pump(200);
  const played = g.world;
  env.root.__d2waypoint = { isModWorld: (world) => world === played };
  g.state = "camp"; g.camp = {}; g.world = { ...played, time: 0, enemies: [], player: { ...played.player } };
  env.loader.pump(400);
  const lines = (env.root._logs || []).join("\n");
  if (key === "boss-rush") {
    assert.match(lines, /頭目連戰結算（離開）/, key + " 要記成離開：" + lines.slice(-300));
    assert.doesNotMatch(lines, /換局|worldChanged/);
  } else {
    assert.match(lines, /\/ left[）)]/, key + " 要記成玩家離開：" + lines.slice(-300));
    assert.doesNotMatch(lines, /worldChanged/);
  }
  env.loader.destroy();
}
console.log("✔ 回營地結算原因正確");

// 7. 雙語提示（zh-TW / zh-CN 中文、en/ja 英文）與頭目連戰通關後重開下一輪
{
  const g = makeRealisticGame({ speed: 10, terrorTier: 100 });
  const env = makeEnv(g);
  env.root.__d2uiLang = "zh-TW";
  env.loader.load([bossRush]);
  for (let i = 0; i < 5; i++) env.loader.pump(i * 20);
  const lastBanner = () => env.banners[env.banners.length - 1] || "";
  assert.match(lastBanner(), /頭目連戰｜第 1\/5 波，剩 10 隻頭目/, "zh-TW 應顯示繁中橫幅");
  env.root.__d2uiLang = "en";
  env.loader.pump(200);
  assert.match(lastBanner(), /Boss Rush｜Wave 1\/5, 10 boss\(es\) left/, "en 應顯示英文橫幅");
  env.root.__d2uiLang = "ja";
  env.loader.pump(300);
  assert.match(lastBanner(), /Boss Rush｜Wave 1\/5, 10 boss\(es\) left/, "非中文語系應顯示英文橫幅");
  env.root.__d2uiLang = "zh-CN";
  env.loader.pump(400);
  assert.match(lastBanner(), /头目连战｜第 1\/5 波，剩 10 只头目/, "zh-CN 應顯示簡中橫幅");

  // 模擬打完 5 波後先進入 10 秒撿裝倒數，再以 leaveRun 回營地，接著換新 world 應能開啟下一場
  for (let w = 1; w <= 5; w++) {
    if (w > 1) {
      for (let i = 0; i < 6; i++) env.loader.pump(w * 2000 + i * 20);
    }
    const alive = g.world.enemies.filter((e) => !e.dead && e.rank !== "breakable");
    for (const cur of alive) g.killEnemy(cur);
    g.tick(1);
    env.loader.pump(w * 2000 + 500);
    if (w < 5) { g.world.time += 6; env.loader.pump(w * 2000 + 800); }
  }
  assert.equal(env.loader.activeRunMode().resting, true);
  g.world.time += 10;
  pendingTests.push((async () => {
  for (let n = 0; n < 100 && !g.leaveRunCalls; n++) { env.loader.pump(16000 + n * 20); await new Promise((r) => setTimeout(r, 5)); }
  assert.equal(g.leaveRunCalls, 1, "頭目連戰打完並等 10 秒後應走 leaveRun 回營地");
  assert.equal(g.clearing, null, "不可進入 clearing 通關畫面");
  assert.equal(g.actClearedCalls, 0);
  g.newWorld(2000);
  for (let i = 0; i < 5; i++) env.loader.pump(20000 + i * 20);
  assert.equal(env.loader.diagnostics()["community.boss-rush"].wave, 1, "回營／重開後應自動開新的一場第 1 波");
  assert.equal(g.world.enemies.filter((e) => !e.dead && e.rank !== "breakable").length, 10, "新一場應重新上場 10 隻頭目");
  env.loader.destroy();
  })());

  const g2 = makeRealisticGame({ speed: 10, terrorTier: 100 });
  const env2 = makeEnv(g2);
  env2.root.__d2uiLang = "en";
  env2.loader.load([endless, dailyQuests]);
  env2.loader.pump(0);
  const recent = env2.banners.slice(-2).join("\n");
  assert.match(recent, /Endless Mode/, "無盡模式 en 應顯示英文");
  env2.loader.destroy();
  console.log("✔ 雙語提示、頭目譯名與頭目連戰再開下一輪通過");
}

// 8. 存檔不變形測試：以帶 data 欄位的載入器跑完三個 mod 完整流程，比對 save 前後與 localStorage
{
  function makeSharedCheckEnv(game) {
    const ls = new Map();
    const doc = {
      body: { children: [], appendChild(el) { this.children.push(el); } },
      createElement(tag) {
        const el = {
          tag, style: {}, textContent: "", children: [], firstChild: null,
          attachShadow() {
            const sr = {
              children: [],
              get firstChild() { return this.children[0] || null; },
              appendChild(c) { this.children.push(c); },
              removeChild(c) { this.children = this.children.filter((x) => x !== c); },
            };
            el._shadow = sr;
            return sr;
          },
          appendChild(c) { this.children.push(c); this.firstChild = this.children[0] || null; },
          removeChild(c) { this.children = this.children.filter((x) => x !== c); this.firstChild = this.children[0] || null; },
          remove() { doc.body.children = doc.body.children.filter((x) => x !== this); },
        };
        return el;
      },
    };
    let clock = 0;
    const root = {
      __d2autobotGame: game,
      __d2gameBuild: "20261224.1",
      sessionStorage: { getItem: () => null },
      localStorage: { getItem: (k) => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, v), removeItem: (k) => ls.delete(k) },
      document: doc,
    };
    const loader = modsLib.createModLoader({
      root,
      manualLoop: true,
      now: () => clock,
      dateNow: () => Date.parse("2026-12-26T12:00:00"),
      tickMs: 0,
    });
    return { loader, ls, advanceClock(ms) { clock += ms; } };
  }

  function makeFullSave() {
    return {
      mode: "sc",
      gold: 1000,
      essences: [{ id: "e-orig", base: "Larzuk's Essence", type: "essence", count: 1 }],
      items: [{ id: "i-orig", base: "shako" }],
      unlocked: { sorceress: "hell" },
      bestTimes: { normal: 1200, nightmare: 1800, hell: 2400 },
      terror: { sorceress: { cleared: 10, open: 10, playing: 0, offers: [{ tier: 10 }] } },
    };
  }

  // (a) 無盡模式 + 每日任務
  const gA = makeRealisticGame({ speed: 10, terrorTier: 100 });
  gA.save = makeFullSave();
  const saveBeforeA = JSON.parse(JSON.stringify(gA.save));
  const envA = makeSharedCheckEnv(gA);
  envA.loader.load([{ ...endless, data: {} }, { ...dailyQuests, data: {} }]);
  envA.loader.pump(0);
  gA.world.time = 600;
  gA.world.kills = 5000;
  gA.world.gold = 500000;
  gA.world.boss = { kind: "andariel", name: "Andariel", dead: true, life: 0, maxLife: 1000 };
  envA.loader.pump(100);
  gA.state = "paused";
  gA.leaveRun();
  const saveAfterA = JSON.parse(JSON.stringify(gA.save));
  const { gold: _gA0, terror: _tA0, ...restBeforeA } = saveBeforeA;
  const { gold: _gA1, terror: _tA1, ...restAfterA } = saveAfterA;
  assert.deepEqual(restAfterA, restBeforeA, "無盡＋每日任務後，除金幣（及正常離場的 terror.left）外不可變動任何存檔欄位");
  assert.ok(saveAfterA.gold > saveBeforeA.gold, "金幣應有增加");
  const jsonA = JSON.stringify(saveAfterA);
  assert.equal(jsonA.includes("d2mod"), false, "存檔不可含 d2mod");
  assert.equal(jsonA.includes("community."), false, "存檔不可含 community.");
  assert.equal(envA.ls.size, 0, "有 data 欄位時 localStorage 不可新增任何鍵");
  assert.ok(envA.loader.exportData().rev > 0, "exportData().rev 應大於 0");
  envA.loader.destroy();

  // (b) 頭目連戰（完整 5 波 × 10 隻 + 10 秒撿裝 + 不記通關離場）
  const gB = makeRealisticGame({ speed: 10, terrorTier: 100 });
  gB.save = makeFullSave();
  const saveBeforeB = JSON.parse(JSON.stringify(gB.save));
  const envB = makeSharedCheckEnv(gB);
  envB.loader.load([{ ...bossRush, data: {} }]);
  for (let w = 1; w <= 5; w++) {
    for (let i = 0; i < (w === 1 ? 5 : 6); i++) envB.loader.pump(w * 2000 + i * 20);
    const alive = gB.world.enemies.filter((e) => !e.dead && e.rank !== "breakable");
    for (const cur of alive) gB.killEnemy(cur);
    gB.tick(1);
    envB.loader.pump(w * 2000 + 500);
    if (w < 5) { gB.world.time += 6; envB.loader.pump(w * 2000 + 800); }
  }
  gB.world.time += 10;
  pendingTests.push((async () => {
  for (let n = 0; n < 100 && !gB.leaveRunCalls; n++) { envB.loader.pump(20000 + n * 20); await new Promise((r) => setTimeout(r, 5)); }
  assert.equal(gB.leaveRunCalls, 1);
  assert.equal(gB.actClearedCalls, 0);
  assert.equal(gB.bossFellCalls || 0, 0);
  assert.equal(gB.victoryCalls || 0, 0);
  assert.equal(gB.tierVictoryCalls || 0, 0);
  assert.equal(gB.leaveTierCalls || 0, 0);
  const saveAfterB = JSON.parse(JSON.stringify(gB.save));
  const { gold: _gB0, terror: _tB0, ...restBeforeB } = saveBeforeB;
  const { gold: _gB1, terror: _tB1, ...restAfterB } = saveAfterB;
  assert.deepEqual(restAfterB, restBeforeB, "頭目連戰後，除金幣與正常 leaveRun 標記外不可變動任何存檔欄位");
  assert.deepEqual(
    saveAfterB.terror,
    { sorceress: { ...saveBeforeB.terror.sorceress, left: true } },
    "頭目連戰離場應只比照手動 leaveRun 標記 terror.left",
  );
  const jsonB = JSON.stringify(saveAfterB);
  assert.equal(jsonB.includes("d2mod"), false, "存檔不可含 d2mod");
  assert.equal(jsonB.includes("community."), false, "存檔不可含 community.");
  assert.equal(envB.ls.size, 0, "有 data 欄位時 localStorage 不可新增任何鍵");
  envB.loader.destroy();
  })());

  // (c) 專家模式預設不啟動無盡與頭目連戰，每日任務不受影響
  const gHC = makeRealisticGame({ speed: 10, terrorTier: 100 });
  gHC.save = { ...makeFullSave(), mode: "hc" };
  const envHC = makeSharedCheckEnv(gHC);
  const resHC = envHC.loader.load([{ ...endless, data: {} }, { ...dailyQuests, data: {} }]);
  assert.deepEqual(resHC.loaded, ["community.daily-quests"]);
  assert.equal(resHC.rejected.find((r) => r.id === "community.endless-mode").hardcoreBlocked, true);
  const resHC2 = envHC.loader.load([{ ...bossRush, data: {} }]);
  assert.deepEqual(resHC2.loaded, []);
  assert.equal(resHC2.rejected[0].hardcoreBlocked, true);
  envHC.loader.destroy();
  console.log("✔ 存檔不變形、無 localStorage 殘留、專家模式預設不啟動通過");
}

// 9. autoModes 宣告與專屬模式決策表（endless-mode/survive、boss-rush/duel、daily-quests 無模式）
{
  assert.equal(endless.manifest.autoModes?.length, 1);
  assert.equal(endless.manifest.autoModes[0].id, "survive");
  assert.equal(endless.manifest.autoModes[0].base, "fixedTier");
  assert.deepEqual(endless.manifest.autoModes[0].settings, ["leaveAtWave", "leaveWhenNoPotions"]);

  assert.equal(bossRush.manifest.autoModes?.length, 1);
  assert.equal(bossRush.manifest.autoModes[0].id, "duel");
  assert.equal(bossRush.manifest.autoModes[0].base, "fixedTier");
  assert.deepEqual(bossRush.manifest.autoModes[0].settings, ["bossesPerWave", "waves", "restSec"]);

  assert.equal(dailyQuests.manifest.autoModes, undefined, "每日任務不可宣告 autoModes"); assert.equal(dailyQuests.manifest.kind, "feature");

  // (a) survive 決策表
  const gE = makeFakeGame();
  gE.world.player = { x: 0, y: 0, life: 1000, maxLife: 1000, level: 50, xp: 0 };
  gE.world.belt = { rows: 4, columns: [["healing"], [], [], []] };
  const envE = makeEnv(gE, { tickMs: 0 });
  let autoE = { progressEnabled: true, modMode: "community.endless-mode/survive" };
  const loaderE = modsLib.createModLoader({
    root: envE.root, manualLoop: true, now: () => envE._clock || 0, dateNow: () => Date.parse("2026-12-26T12:00:00"),
    tickMs: 0, getAutobotState: () => autoE,
  });
  const setClockE = (ms) => { envE._clock = ms; };
  setClockE(0);
  loaderE.load([{ ...endless, data: {}, settings: { leaveAtWave: 3, leaveWhenNoPotions: true } }]);
  loaderE.pump(0);

  // 正常無頭目少量怪
  const pNorm = loaderE.planAutoMode("community.endless-mode/survive");
  assert.equal(pNorm.goal, "auto");
  assert.equal(pNorm.leave, null);

  // 小怪多：拉大距離
  for (let i = 0; i < 10; i++) gE.world.enemies.push({ kind: "fallen", rank: "normal", x: 100, y: 100, life: 100, maxLife: 100, damage: 10, dead: false });
  setClockE(300);
  const pCrowd = loaderE.planAutoMode("community.endless-mode/survive");
  assert.ok(pCrowd.keepDistance >= 300, `小怪多時應保持距離，實際 ${pCrowd.keepDistance}`);

  // 有頭目：優先打頭目
  gE.world.boss = { kind: "diablo", rank: "actBoss", x: 250, y: 0, life: 5000, maxLife: 5000, damage: 100, dead: false };
  gE.world.enemies.push(gE.world.boss);
  setClockE(600);
  const pBoss = loaderE.planAutoMode("community.endless-mode/survive");
  assert.equal(pBoss.goal, "boss");
  assert.equal(pBoss.leave, null);

  // 血量低但還有藥水：拉開距離，不離場
  gE.world.player.life = 400;
  setClockE(900);
  const pLowHp = loaderE.planAutoMode("community.endless-mode/survive");
  assert.ok(pLowHp.keepDistance >= 340, "低血量應先拉開距離");
  assert.equal(pLowHp.leave, null, "還有藥水不可離場");

  // 沒治療藥水且血量低於 50%：離場結算
  gE.world.belt.columns = [[], [], ["mana"], []];
  setClockE(1200);
  const pNoPot = loaderE.planAutoMode("community.endless-mode/survive");
  assert.ok(pNoPot.leave && pNoPot.leave.reason, "沒藥水且低血應回傳 leave");
  gE.state = "camp";
  gE.camp = {};
  loaderE.pump(1300);
  const recNoPot = loaderE.exportData().data["community.endless-mode"].record;
  assert.equal(recNoPot.recent[0].reason, "noPotions");

  // 達到 leaveAtWave：離場結算
  gE.world = { ...gE.world, time: 500, actStart: 500, player: { x: 0, y: 0, life: 1000, maxLife: 1000 }, belt: { rows: 4, columns: [["healing"]] }, enemies: [], boss: null };
  gE.state = "playing";
  gE.camp = null;
  loaderE.pump(1400);
  gE.world.time = 630; // elapsedSec = 130 -> wave 3
  loaderE.pump(1500);
  setClockE(1600);
  const pWave = loaderE.planAutoMode("community.endless-mode/survive");
  assert.ok(pWave.leave && pWave.leave.reason, "達 leaveAtWave 應回傳 leave");
  gE.state = "camp";
  gE.camp = {};
  loaderE.pump(1700);
  const recWave = loaderE.exportData().data["community.endless-mode"].record;
  assert.equal(recWave.recent[0].reason, "targetWave");
  assert.equal(recWave.recent[0].wave, 3);
  loaderE.destroy();

  // (b) duel 決策表
  const gB = makeFakeGame();
  gB.world.player = { x: 12, y: 34, life: 1000, maxLife: 1000, level: 50, xp: 0 };
  const envB = makeEnv(gB, { tickMs: 0 });
  const loaderB = modsLib.createModLoader({
    root: envB.root, manualLoop: true, now: () => envB._clock || 0, dateNow: () => Date.parse("2026-12-26T12:00:00"),
    tickMs: 0, getAutobotState: () => ({ progressEnabled: true, modMode: "community.boss-rush/duel" }),
  });
  const setClockB = (ms) => { envB._clock = ms; };
  setClockB(0);
  loaderB.load([{ ...bossRush, data: {}, settings: { bossesPerWave: 2, waves: 2, restSec: 5, clearLootSec: 10 } }]);
  loaderB.pump(0);
  // 同時有兩隻召喚頭目，且 world.boss 被原生頭目覆蓋 → 應鎖定離自己最近的活著的召喚頭目並 keepDistance: 260
  const [farBoss, nearBoss] = gB._spawnedBosses;
  farBoss.x = 800; farBoss.y = 900;
  nearBoss.x = 120; nearBoss.y = 140;
  gB.world.boss = { kind: "zombie", rank: "boss", x: 12, y: 34, life: 100, maxLife: 100, dead: false };
  setClockB(100);
  const dBoss = loaderB.planAutoMode("community.boss-rush/duel");
  assert.deepEqual(dBoss.goal, { x: 120, y: 140 }, "duel 應鎖定離自己最近的召喚頭目");
  assert.equal(dBoss.keepDistance, 260, "duel 應保持距離 260");

  // 殺掉較近的那隻後，應改鎖定剩下那隻
  nearBoss.dead = true;
  nearBoss.life = 0;
  setClockB(400);
  const dNextBoss = loaderB.planAutoMode("community.boss-rush/duel");
  assert.deepEqual(dNextBoss.goal, { x: 800, y: 900 }, "duel 應改鎖定剩下的活著的召喚頭目");
  assert.equal(dNextBoss.keepDistance, 260);

  // 全滅進入 5 秒休息：前段撿物，後段回到開闊處等待
  farBoss.dead = true;
  farBoss.life = 0;
  loaderB.pump(500);
  setClockB(700);
  const dRestLoot = loaderB.planAutoMode("community.boss-rush/duel");
  assert.equal(dRestLoot.goal, "loot", "休息前段應撿東西");

  gB.world.time += 4; // 剩 1 秒
  setClockB(1000);
  const dRestWait = loaderB.planAutoMode("community.boss-rush/duel");
  assert.deepEqual(dRestWait.goal, { x: 12, y: 34 }, "休息後段應回到開闊處等待");

  // 打完第 2 波進入 10 秒撿裝：plan 回 loot
  gB.world.time += 2;
  loaderB.pump(1200);
  loaderB.pump(1300);
  for (const cur of gB._spawnedBosses.slice(2)) { cur.dead = true; cur.life = 0; }
  loaderB.pump(1400);
  setClockB(5000);
  const dFinalLoot = loaderB.planAutoMode("community.boss-rush/duel");
  assert.equal(dFinalLoot.goal, "loot", "打完所有波次撿裝期間應回 loot");
  loaderB.destroy();
  console.log("✔ 無盡 survive 與頭目 duel 專屬模式決策表通過");
}

// 所有 mod 與範例的清單都要合格，而且有中英文玩法說明
{
  const root = { document: null };
  const check = modsLib.validateManifest || modsLib.createModLoader({ root, manualLoop: true }).validateManifest;
  for (const base of ["mods", "examples"]) for (const dir of fs.readdirSync(path.join(MODS_ROOT, base))) {
    const manifest = JSON.parse(fs.readFileSync(path.join(MODS_ROOT, base, dir, "mod.json"), "utf8"));
    const result = check(manifest);
    assert.deepEqual(result.errors, [], `${base}/${dir} 的 mod.json 不合格`);
    assert.ok(manifest.guide["zh-TW"].length && manifest.guide.en.length, dir);
    assert.ok(fs.existsSync(path.join(MODS_ROOT, base, dir, manifest.entry)));
    assert.equal(manifest.save, "shared");
  }
  console.log("✔ 所有 mod 與範例清單合格");
}
// 範例 mod：時間到發金幣並回營地
{
  const g = makeFakeGame();
  const dir = path.join(MODS_ROOT, "examples/gold-rush");
  const loader = modsLib.createModLoader({ root: { __d2autobotGame: g }, manualLoop: true });
  let left = 0;
  g.leaveRun = () => { left++; g.camp = {}; g.state = "camp"; };
  assert.equal(loader.load([{ manifest: JSON.parse(fs.readFileSync(path.join(dir, "mod.json"), "utf8")), source: bundle(path.join(dir, "main.js")), data: {} }]).ok, true);
  loader.pump(1000);
  g.world.kills = 40; g.kills = 40; g.world.time = 60; loader.pump(2000);
  assert.equal(left, 0);
  g.world.time = 200; loader.pump(3000);
  assert.equal(left, 1, "時間到要回營地");
  assert.equal(loader.exportData().data["example.gold-rush"].best > 0, true);
  loader.destroy();
  console.log("✔ 範例 mod（限時搶金）通過");
}

// 隊伍：分身不參與隨機，全員優先其他職業，舊的目前職業名稱不佔位
{
  const vm = require("node:vm"), src = readMod("party").source.replace("export default", "globalThis.setCrew = (x) => { crew = x; }; globalThis.mod =");
  const ctx = vm.createContext({ Math, Date, console }); vm.runInContext(src, ctx);
  const list = [{ cls: "paladin", level: 10 }, { cls: "sorceress", level: 9 }, { cls: "amazon", self: true, level: 20 }];
  const choose = vm.runInContext("choose", ctx); for (let i = 0; i < 20; i++) assert.ok(!choose(list, ["random", "random", "random"]).some((x) => x.self));
  let saved = { members: ["amazon", "paladin", "random", "random", "random", "random", "random"], mode: "normal" }, model, handlers;
  const api = { game: { raw: () => ({ kit: { id: "amazon" }, camp: {}, level: 20 }) }, storage: { get: () => saved, set: (_k, v) => { saved = v; } }, lang: "zh-TW" };
  ctx.setCrew({ roster: (opts) => opts.includeSelf ? list.slice() : list.filter((x) => !x.self), status: () => ({ members: [{ cls: "amazon", self: true, down: null }] }), face: () => null, setStances() {} });
  vm.runInContext("partyPanel.create = () => ({ open(m, h) { globalThis.capture(m, h); return true; }, update(m) { globalThis.capture(m); }, isOpen() { return false; } })", ctx);
  ctx.capture = (m, h) => { model = m; if (h) handlers = h; }; vm.runInContext("openScreen", ctx)(api);
  assert.equal(model.mapSize, 6); assert.match(model.self.status, /分身出戰中/); handlers.toggle("self"); assert.ok(saved.members.includes("self")); assert.equal(model.mapSize, 7);
  handlers.all(); assert.equal(JSON.stringify(saved.members.slice(0, 3)), JSON.stringify(["paladin", "sorceress", "self"]));
  handlers.setMode("training"); assert.ok(saved.members.includes("self"));
  list.splice(0, list.length, ...["paladin", "sorceress", "necromancer", "barbarian", "druid", "assassin", "warlock"].map((cls) => ({ cls, level: 10 })), { cls: "amazon", self: true, level: 20 }); handlers.all(); assert.equal(saved.members.length, 7); assert.ok(!saved.members.includes("self"), "七名其他職業已滿時不可擠掉他們");
  console.log("✔ 分身選擇、隨機、全員順序與人數");
}

// 隊伍：換幕、開角色畫面、陣亡後接續都還是同一局，怪物倍率要保留；回營地才清掉
{
  const vm = require("node:vm"), src = readMod("party").source.replace("export default", "globalThis.setCrew = (x) => { crew = x; }; globalThis.mod =");
  const ctx = vm.createContext({ Math, Date, console }); vm.runInContext(src, ctx);
  const scales = [], counts = [], kept = { get: () => null, set() {} };
  const panelGame = { state: "playing", camp: null, world: {}, hud: {} };
  const api = {
    game: { raw: () => panelGame, wrap: (o, k, make) => { const old = o[k]; o[k] = make(old); return { restore() { o[k] = old; } }; } },
    storage: kept, settings: { get: (k) => ({ enemyLifePerMate: 0.5, enemyDamagePerMate: 0.0625, enemyCountPerMate: 0.1, normalXpShare: 0.5 })[k] }, log: { info() {}, warn() {} }, ui: { setBanner() {}, setBannerLeft() {} }, onCleanup() {},
    party: { roster: () => [{ cls: "paladin", level: 9 }], assemble: async () => ({ ok: true, members: ["paladin"] }), status: () => ({ members: [] }), say() {}, dismiss() {}, stopCamp() {}, leadMerc() {}, campFaces() {}, setStances() {} },
    run: { setEnemyScale: (x) => scales.push(x), setSpawnScale: (x) => counts.push(x) },
  };
  const at = (state, worldId = 1) => ({ state, worldId, inRun: ["playing", "levelUp", "paused"].includes(state), playerLifeRatio: 1 });
  ctx.setCrew(api.party);
  let here = 0; api.party.status = () => ({ members: Array.from({ length: here }, () => ({ cls: "paladin", level: 9, life: 1, maxLife: 1, down: null })) }); let world = 1; Object.defineProperty(api, "ctx", { get: () => ({ worldId: world }) });
  const step = (state = "playing") => ctx.mod.onTick(0.2, at(state, world), api);
  // 隊友真的到場才增強，來幾個算幾個；第一場有、直接重刷的第二場沒有，就要復原（2026-12-27 使用者要求）
  ctx.mod.onWorldStart(at("playing"), api); step(); assert.equal(scales.at(-1), null, "還在集合時不可先增強");
  here = 3; step(); assert.equal(scales.at(-1).hpMult, 2.5); assert.equal(scales.at(-1).live, true); here = 7; step(); assert.equal(scales.at(-1).hpMult, 4.5); assert.equal(+counts.at(-1).toFixed(2), 1.7, "七名隊友，怪物多 70%");
  world = 2; here = 0; ctx.mod.onWorldStart(at("playing", 2), api); assert.equal(scales.at(-1), null, "第二場一開始就要復原"); assert.equal(counts.at(-1), null, "數量也要復原"); for (let i = 0; i < 5; i++) step(); assert.equal(scales.at(-1), null);
  here = 2; step(); assert.equal(scales.at(-1).hpMult, 2); here = 0; step(); assert.equal(scales.at(-1), null, "中途解散要復原");
  world = 1; here = 1; ctx.mod.onWorldStart(at("playing"), api); step(); assert.equal(scales.at(-1).hpMult, 1.5); scales.length = 0; scales.push(true);
  for (const s of ["travel", "playing", "character", "playing", "dead", "travel", "playing"]) ctx.mod.onTick(0.2, at(s), api);
  assert.ok(scales.every(Boolean), "同一局不可清掉怪物倍率");
  here = 0; world = 2; ctx.mod.onTick(0.2, at("camp", 2), api); assert.equal(scales.at(-1), null, "回營地要清掉"); world = 3;
  // 進營地時其他角色還沒載入完：要再試，成功後就不再重複
  let tries = 0; const banners = []; api.party.startCamp = () => ++tries >= 3; api.ui.setBanner = (x) => banners.push(x);
  const get = api.settings.get; api.settings.get = (k) => k === "campWalk" ? true : k === "chat" ? "off" : get(k); ctx.setTimeout = () => 0;
  ctx.mod.onCamp({}, api); for (let i = 0; i < 6; i++) ctx.mod.onCampTick({}, api); assert.equal(tries, 3); assert.equal(banners.length, 0);
  // 遊戲原本的「隊伍」按鈕改開選單：戰鬥中先暫停、關掉繼續；傭兵畫面仍打得開；停用時還原
  {
    let mercs = 0, forms = [], greys = []; const el = { onclick: () => mercs++ }, vanilla = el.onclick, panel = { partyButton: el, hideHover() {}, partyReady(x) { greys.push(x); } };
    panelGame.hud.d2 = panel; api.lang = "zh-TW"; api.ui.openForm = (spec, act) => { forms.push({ spec, act }); return {}; }; const ends = []; api.onCleanup = (f) => ends.push(f);
    ctx.mod.onWorldStart(at("playing", 3), api); assert.notEqual(el.onclick, vanilla); panel.partyReady(false); assert.equal(greys.at(-1), true, "沒有傭兵也要能按");
    el.onclick(); assert.equal(panelGame.state, "paused"); assert.match(forms[0].spec.note, /下一場/); assert.equal(forms[0].act("full", {}, { set() {} }), true); assert.equal(panelGame.state, "paused", "還在選就不能繼續");
    forms[0].act("cancel", {}); assert.equal(panelGame.state, "playing"); el.onclick(); forms[1].act("merc", {}); assert.deepEqual([mercs, panelGame.state], [1, "playing"]);
    // 戰鬥設定：沒選過是智慧；可以一次全部改；存下來下次還在，壞資料不採用
    { let saved = null; api.storage = { get: () => saved, set: (_k, v) => { saved = JSON.parse(JSON.stringify(v)); } }; const f = forms[0].spec.fields, val = Object.fromEntries(f.map((x) => [x.key, x.value])); assert.equal(val.stance, "keep"); el.onclick(); const form = forms.pop(); form.act("go", { ...val, stance: "defensive" }); assert.equal(vm.runInContext("readPick", ctx)(api).stance.paladin, "defensive"); el.onclick(); forms.pop().act("go", val); assert.equal(vm.runInContext("readPick", ctx)(api).stance.paladin, "defensive", "維持目前設定");
      api.storage.set("pick", { ...api.storage.get("pick"), stance: { paladin: "nope", dragon: "smart", amazon: "aggressive" } }); assert.equal(JSON.stringify(vm.runInContext("readPick", ctx)(api).stance), '{"amazon":"aggressive"}'); api.storage = kept; }
    panelGame.camp = {}; panelGame.state = "camp"; el.onclick(); assert.equal(panelGame.state, "camp"); assert.doesNotMatch(forms[2].spec.note, /下一場/);
    const wrapped = panel.partyReady; vm.runInContext("unhookButton()", ctx); assert.equal(el.onclick, vanilla); assert.notEqual(panel.partyReady, wrapped);
  }
  console.log("✔ 隊伍：換幕保留倍率、回營地清除、營地重試通過");
}
// 隊伍：引擎在 mod 裡，只靠 api.game；在真正的載入器裡進出營地不出錯
{
  const { manifest, source } = readMod("party"); assert.ok(source.includes("const actorsLib") && !/^\/\/ @include/m.test(source)); assert.ok(manifest.permissions.includes("game")); assert.equal(manifest.kind, "feature"); assert.equal(manifest.waypoint, undefined);
  const g = makeFakeGame(); let clock = 0;
  const loader = modsLib.createModLoader({ root: {}, getGame: () => g, manualLoop: true, now: () => clock, tickMs: 0 });
  assert.deepEqual(loader.load([{ manifest, source, settings: {}, data: {} }]).loaded, ["community.party"]);
  g.camp = { heroes: [] }; g.state = "camp"; for (let i = 0; i < 3; i++) loader.pump(clock += 1000); g.camp = null; g.state = "playing"; loader.pump(clock += 1000);
  assert.deepEqual([loader.state().mods[0].active, loader.state().mods[0].errors || 0], [true, 0]); loader.destroy();
  console.log("✔ 隊伍：自帶引擎載入與進出營地通過");
}
for (const f of ["actors.cjs", "panel.cjs"]) require("node:child_process").execFileSync(process.execPath, [path.join(__dirname, f)], { stdio: "inherit" });
Promise.all(pendingTests).then(() => console.log("全部測試通過"), (e) => { console.error(e); process.exit(1); });
