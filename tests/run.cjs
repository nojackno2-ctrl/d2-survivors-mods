// 純 Node 測試（使用假遊戲物件，不啟動遊戲）：node tests/run.cjs
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const MODS_ROOT = path.resolve(__dirname, "..");
// 測試需要工具包的 mod 載入器：預設找旁邊的工具包資料夾，也可以用 D2_TOOLKIT 指定
const LOADER_PATH = [process.env.D2_TOOLKIT, "../D2倖存者", "../d2-int"].filter(Boolean)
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

// 4. 頭目連戰：14 隻順序、休息倒數、完成輪次獎勵、無限輪戰與停用復原
{
  const g = makeFakeGame();
  const env = makeEnv(g);
  env.loader.load([bossRush]);
  const expectedOrder = [
    "corruptrogue3", "summoner", "nihlathakboss",
    "andariel", "duriel", "mephisto", "diablo", "baalcrab",
    "uberandariel", "uberduriel", "uberizual",
    "ubermephisto", "uberdiablo", "uberbaal",
  ];
  for (let i = 0; i < expectedOrder.length; i++) {
    env.loader.pump(i * 1000);
    assert.equal(g._spawnedBosses.length, i + 1, `第 ${i + 1} 隻應已召喚`);
    assert.equal(g._spawnedBosses[i].monster, expectedOrder[i], `順序 #${i + 1} 不符`);
    // 擊殺頭目（第 1 隻 3 秒，其餘 10 秒）
    g.world.time += i === 0 ? 3 : 10;
    g.world.boss.dead = true;
    g.world.boss.life = 0;
    env.loader.pump(i * 1000 + 200);
    if (i < expectedOrder.length - 1) {
      assert.equal(env.loader.activeRunMode().resting, true, "擊殺後應進入休息狀態");
      // 休息尚未結束不可召喚下一隻
      g.world.time += 3;
      env.loader.pump(i * 1000 + 400);
      assert.equal(g._spawnedBosses.length, i + 1, "休息 5 秒未滿不可提早召喚");
      // 滿 5 秒後進入下一隻
      g.world.time += 3;
    }
  }
  // 第 14 隻死後進入 8 秒撿裝倒數：橫幅倒數、不出怪、resting: true，期間不離開
  assert.equal(env.loader.activeRunMode().resting, true, "撿裝倒數期間應回報 resting: true");
  assert.match(env.banners[env.banners.length - 1] || "", /撿取掉落物|loot/i, "應顯示撿裝倒數橫幅");
  assert.equal(g.world.enemies.filter((e) => !e.dead).length, 0, "撿裝倒數期間不出怪");
  g.world.time += 8;
  env.loader.pump(15000);
  const rec = env.storageMap.get("d2mods:data:community.boss-rush").record;
  assert.equal(rec.roundsCleared, 1);
  assert.equal(rec.bestStreak, 14);
  assert.equal(rec.fastestBoss.name, "The Countess");
  assert.equal(rec.fastestBoss.sec, 3);
  assert.equal(g.world.gold, 150000);
  assert.equal(g.save.essences.length, 0, "頭目連戰不可再發放精華");
  env.loader.destroy();

  // 無限輪戰（rounds: 0）：第 1 輪打完後應繼續第 2 輪並乘 1.25
  const g2 = makeFakeGame();
  const env2 = makeEnv(g2);
  env2.loader.load([{ ...bossRush, settings: { rounds: 0, restSec: 3 } }]);
  for (let i = 0; i < 14; i++) {
    env2.loader.pump(i * 100);
    g2.world.time += 5;
    g2.world.boss.dead = true;
    g2.world.boss.life = 0;
    env2.loader.pump(i * 100 + 20);
    g2.world.time += 4;
  }
  env2.loader.pump(5000); // 進入第 2 輪第 1 隻
  assert.equal(g2._spawnedBosses.length, 15);
  assert.equal(g2._spawnedBosses[14].monster, "corruptrogue3");
  assert.equal(g2._spawnedBosses[14].maxLife, 1250, "第 2 輪第 1 隻應乘 1.25");
  env2.loader.destroy();
  console.log("✔ 頭目連戰（14 隻順序、休息倒數、獎勵與無限輪戰）通過");
}

// 5. 每日任務：出題、進度、完成通知、獎勵排隊發放、不可重複領、換日與連續天數、平常不佔畫面
const KEY = "d2mods:data:community.daily-quests";
const pendingTests = [];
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
  // 限時任務：太慢不算
  const fastDay = pickDay("gold,boss,fast", 100), f = open(fastDay, 100); f.g.world.terror = { tier: 60 }; f.g.newWorld(); f.g.world.terror = { tier: 60 }; f.pump(1); f.g.world.time = 400; f.pump(1); f.g.won = { tier: 60 }; f.pump(2); assert.equal(f.st().quests[2].done, false);
  f.g.won = null; f.g.newWorld(); f.g.world.terror = { tier: 60 }; f.pump(1); f.g.world.time = 200; f.pump(1); f.g.won = { tier: 60 }; f.pump(2); assert.equal(f.st().quests[2].done, true);
  f.env.loader.destroy();
  // 舊版資料直接換成新題目
  const old = open(ms, 100, new Map([[KEY, { state: { date: "2026-12-26", quests: [{ id: "kill", target: 100, progress: 100, claimed: true }], streak: 3, totalDone: 5 } }]])); assert.equal(old.disk().format, 2); assert.equal(old.disk().totalDone, 5); old.env.loader.destroy();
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

// 6a. 問題 A & C：頭目連戰 — 幕時間停住、無原生怪與事件、world.boss 被覆蓋與同名原生頭目死亡不誤認、打完 14 隻才通關離場
{
  const g = makeRealisticGame({ speed: 10, terrorTier: 100 });
  const env = makeEnv(g);
  env.loader.load([bossRush]);
  env.loader.pump(0);
  // 跑 120 秒（10× 速）並模擬擊殺數推進：不應觸發原生事件或幕首領，場上只有我們召喚的那一隻頭目
  g.world.kills = 120;
  for (let i = 0; i < 12; i++) g.tick(10);
  env.loader.pump(200);
  assert.ok(g.world.time - g.world.actStart < 60, `頭目連戰幕時間不應前進到換幕：${g.world.time - g.world.actStart}`);
  assert.equal(g.director.firedEvents.length, 0, "頭目連戰不可觸發原生具名事件");
  assert.equal(g.director.bossSpawned, false, "頭目連戰不可觸發 360 秒幕首領");
  assert.equal(g.clearing, null, "頭目連戰未打完 14 隻前不可通關離場");
  const living = g.world.enemies.filter((e) => !e.dead && e.rank !== "breakable");
  assert.equal(living.length, 1, `頭目連戰場上應只有自己召喚的頭目（目前 ${living.length}）`);

  // 模擬同名原生頭目被塞進 world.boss 並死掉 → 不可誤認！
  const ourBoss = living[0];
  const fakeNativeSameName = { kind: ourBoss.monster, monster: ourBoss.monster, name: ourBoss.name, rank: "boss", life: 1, maxLife: 100, dead: false };
  g.world.enemies.push(fakeNativeSameName);
  g.world.boss = fakeNativeSameName;
  g.killEnemy(fakeNativeSameName);
  env.loader.pump(400);
  assert.equal(env.loader.activeRunMode().resting, false, "原生同名頭目死亡不可被誤認進入休息");

  // 殺死真正的頭目（第 1..14 隻），中間第 4..13 隻含 actBoss/organ 也不可觸發通關
  for (let idx = 0; idx < 14; idx++) {
    const alive = g.world.enemies.filter((e) => !e.dead && e.rank !== "breakable" && e !== fakeNativeSameName);
    assert.ok(alive.length >= 1, `第 ${idx + 1} 隻頭目應在場上`);
    const cur = alive[alive.length - 1];
    g.killEnemy(cur);
    g.tick(1);
    env.loader.pump(1000 + idx * 1000);
    if (idx < 13) {
      assert.equal(g.clearing, null, `第 ${idx + 1} 隻死後不可提前通關離場`);
      assert.equal(env.loader.activeRunMode().resting, true, `第 ${idx + 1} 隻死後應休息`);
      const restLiving = g.world.enemies.filter((e) => !e.dead && e.rank !== "breakable");
      assert.equal(restLiving.length, 0, "休息期間全場應清空");
      g.world.time += 6;
      env.loader.pump(1500 + idx * 1000);
    }
  }
  assert.equal(env.storageMap.get("d2mods:data:community.boss-rush").record.roundsCleared, 1);
  assert.equal(env.loader.activeRunMode().resting, true, "打完 14 隻後應先進入 8 秒撿裝倒數");
  assert.equal(g.leaveRunCalls || 0, 0, "8 秒未滿前不可離場");
  g.world.time += 8;
  env.loader.pump(20000);
  assert.equal(g.leaveRunCalls, 1, "8 秒撿裝倒數結束後應走 leaveRun 回營地");
  assert.equal(g.state, "camp");
  assert.equal(g.actClearedCalls, 0, "不可呼叫 actCleared");
  assert.equal(g.bossFellCalls || 0, 0, "不可呼叫 bossFell");
  assert.equal(g.victoryCalls || 0, 0, "不可呼叫 victory");
  assert.equal(g.tierVictoryCalls || 0, 0, "不可呼叫 tierVictory");
  assert.equal(g.leaveTierCalls || 0, 0, "不可呼叫 leaveTier");
  assert.equal(g.clearing, null, "不可建立 clearing");
  env.loader.destroy();
  console.log("✔ 擬真頭目連戰（A/C：停時、清場、uid、8 秒撿裝、不記通關離場）通過");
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
  assert.match(lines, /\/ left[）)]/, key + " 要記成玩家離開：" + lines.slice(-300)); assert.doesNotMatch(lines, /worldChanged/);
  env.loader.destroy();
}
console.log("✔ 回營地結算原因正確");

// 7. 雙語提示（zh-TW / zh-CN 中文、en/ja 英文）與頭目譯名、頭目連戰通關後重開下一輪
{
  const g = makeRealisticGame({ speed: 10, terrorTier: 100 });
  const env = makeEnv(g);
  env.root.__d2uiLang = "zh-TW";
  env.loader.load([bossRush]);
  env.loader.pump(0);
  const lastBanner = () => env.banners[env.banners.length - 1] || "";
  assert.match(lastBanner(), /女伯爵/, "zh-TW 應顯示官方頭目譯名女伯爵");
  env.root.__d2uiLang = "en";
  env.loader.pump(100);
  assert.match(lastBanner(), /The Countess/, "en 應顯示英文頭目名");
  assert.match(lastBanner(), /Boss Rush/, "en 應顯示英文提示");
  env.root.__d2uiLang = "ja";
  env.loader.pump(200);
  assert.match(lastBanner(), /Boss Rush/, "非中文語系應顯示英文提示");
  env.root.__d2uiLang = "zh-CN";
  env.loader.pump(300);
  assert.match(lastBanner(), /头目连战/, "zh-CN 應顯示簡中提示");

  // 模擬打完 14 隻後先進入 8 秒撿裝倒數，再以 leaveRun 回營地，接著換新 world 應能開啟第二輪
  for (let idx = 0; idx < 14; idx++) {
    const alive = g.world.enemies.filter((e) => !e.dead && e.rank !== "breakable");
    g.killEnemy(alive[alive.length - 1]);
    g.tick(1);
    env.loader.pump(1000 + idx * 1000);
    if (idx < 13) { g.world.time += 6; env.loader.pump(1500 + idx * 1000); }
  }
  assert.equal(env.loader.activeRunMode().resting, true);
  g.world.time += 8;
  env.loader.pump(16000);
  assert.equal(g.leaveRunCalls, 1, "頭目連戰打完並等 8 秒後應走 leaveRun 回營地");
  assert.equal(g.clearing, null, "不可進入 clearing 通關畫面");
  assert.equal(g.actClearedCalls, 0);
  g.newWorld(2000);
  env.loader.pump(20000);
  assert.equal(env.loader.activeRunMode().wave, 1, "回營／重開後應自動開下一輪");
  assert.ok(g.world.enemies.some((e) => !e.dead && e.monster === "corruptrogue3"), "新一輪應從第 1 隻頭目重新開始");
  env.loader.destroy();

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

  // (b) 頭目連戰（完整 14 隻 + 8 秒撿裝 + 不記通關離場）
  const gB = makeRealisticGame({ speed: 10, terrorTier: 100 });
  gB.save = makeFullSave();
  const saveBeforeB = JSON.parse(JSON.stringify(gB.save));
  const envB = makeSharedCheckEnv(gB);
  envB.loader.load([{ ...bossRush, data: {} }]);
  envB.loader.pump(0);
  for (let idx = 0; idx < 14; idx++) {
    const alive = gB.world.enemies.filter((e) => !e.dead && e.rank !== "breakable");
    gB.killEnemy(alive[alive.length - 1]);
    gB.tick(1);
    envB.loader.pump(1000 + idx * 1000);
    if (idx < 13) { gB.world.time += 6; envB.loader.pump(1500 + idx * 1000); }
  }
  gB.world.time += 8;
  envB.loader.pump(20000);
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
  assert.deepEqual(bossRush.manifest.autoModes[0].settings, ["rounds", "restSec", "clearLootSec"]);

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
  loaderB.load([{ ...bossRush, data: {}, settings: { rounds: 1, restSec: 5, clearLootSec: 8 } }]);
  loaderB.pump(0);
  // 召喚第 1 隻頭目並賦予座標，即使 world.boss 被覆蓋也鎖定召喚頭目
  const summoned = gB._spawnedBosses[0];
  summoned.x = 400;
  summoned.y = 500;
  gB.world.boss = { kind: "zombie", rank: "boss", x: 1, y: 1, life: 100, maxLife: 100, dead: false };
  setClockB(100);
  const dBoss = loaderB.planAutoMode("community.boss-rush/duel");
  assert.deepEqual(dBoss.goal, { x: 400, y: 500 }, "duel 應鎖定目前召喚的頭目座標");

  // 擊殺頭目進入 5 秒休息：前段撿物，後段回到開闊處等待
  summoned.dead = true;
  summoned.life = 0;
  loaderB.pump(200);
  setClockB(400);
  const dRestLoot = loaderB.planAutoMode("community.boss-rush/duel");
  assert.equal(dRestLoot.goal, "loot", "休息前段應撿東西");

  gB.world.time += 4; // 剩 1 秒
  setClockB(700);
  const dRestWait = loaderB.planAutoMode("community.boss-rush/duel");
  assert.deepEqual(dRestWait.goal, { x: 12, y: 34 }, "休息後段應回到開闊處等待");

  // 打完 14 隻進入 8 秒撿裝：plan 回 loot
  for (let idx = 1; idx < 14; idx++) {
    gB.world.time += 6;
    loaderB.pump(1000 + idx * 100);
    const cur = gB._spawnedBosses[idx];
    cur.dead = true;
    cur.life = 0;
    loaderB.pump(1050 + idx * 100);
  }
  setClockB(5000);
  const dFinalLoot = loaderB.planAutoMode("community.boss-rush/duel");
  assert.equal(dFinalLoot.goal, "loot", "打完一輪撿裝期間應回 loot");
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

// 隊伍：換幕、開角色畫面、陣亡後接續都還是同一局，怪物倍率要保留；回營地才清掉
{
  const vm = require("node:vm"), src = readMod("party").source.replace("export default", "globalThis.setCrew = (x) => { crew = x; }; globalThis.mod =");
  const ctx = vm.createContext({ Math, Date, console }); vm.runInContext(src, ctx);
  const scales = [], kept = { get: () => null, set() {} };
  const panelGame = { state: "playing", camp: null, world: {}, hud: {} };
  const api = {
    game: { raw: () => panelGame, wrap: (o, k, make) => { const old = o[k]; o[k] = make(old); return { restore() { o[k] = old; } }; } },
    storage: kept, settings: { get: (k) => ({ enemyLifePerMate: 0.5, enemyDamagePerMate: 0.0625, normalXpShare: 0.5 })[k] }, log: { info() {}, warn() {} }, ui: { setBanner() {}, setBannerLeft() {} }, onCleanup() {},
    party: { roster: () => [{ cls: "paladin", level: 9 }], assemble: async () => ({ ok: true, members: ["paladin"] }), status: () => ({ members: [] }), say() {}, dismiss() {}, stopCamp() {} },
    run: { setEnemyScale: (x) => scales.push(x) },
  };
  const at = (state, worldId = 1) => ({ state, worldId, inRun: ["playing", "levelUp", "paused"].includes(state), playerLifeRatio: 1 });
  ctx.setCrew(api.party);
  ctx.mod.onWorldStart(at("playing"), api); assert.equal(scales.at(-1).hpMult, 1.5);
  for (const s of ["travel", "playing", "character", "playing", "dead", "travel", "playing"]) ctx.mod.onTick(0.2, at(s), api);
  assert.ok(scales.every(Boolean), "同一局不可清掉怪物倍率");
  ctx.mod.onTick(0.2, at("camp", 2), api); assert.equal(scales.at(-1), null, "回營地要清掉");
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
require("node:child_process").execFileSync(process.execPath, [path.join(__dirname, "actors.cjs")], { stdio: "inherit" });
console.log("全部測試通過");
