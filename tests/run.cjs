// 純 Node 測試（使用假遊戲物件，不啟動遊戲）：node tests/run.cjs
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const MODS_ROOT = path.resolve(__dirname, "..");
const LOADER_PATH = path.resolve(MODS_ROOT, "../d2-agy-flow/helper/mods.js");
const modsLib = require(LOADER_PATH);

function readMod(folder) {
  const dir = path.join(MODS_ROOT, "mods", folder);
  return {
    manifest: JSON.parse(fs.readFileSync(path.join(dir, "mod.json"), "utf8")),
    source: fs.readFileSync(path.join(dir, "main.js"), "utf8"),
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

// 1. 清單與語系檢查（只含 zh-TW 與 en）
for (const mod of [endless, bossRush, dailyQuests]) {
  const v = modsLib.validateManifest(mod.manifest, "20261224.1");
  assert.equal(v.ok, true, `${mod.manifest.id} 清單驗證失敗：${v.errors.join("; ")}`);
  assert.deepEqual(Object.keys(mod.manifest.names).sort(), ["en", "zh-TW"]);
  assert.deepEqual(Object.keys(mod.manifest.descriptions).sort(), ["en", "zh-TW"]);
}
console.log("✔ 三個 mod 清單驗證與語系（zh-TW / en）檢查通過");

// 2. 互斥檢查：兩個主玩法互斥，每日任務可與任一並存
{
  const g = makeFakeGame();
  const env1 = makeEnv(g);
  const r1 = env1.loader.load([endless, bossRush]);
  assert.equal(r1.ok, false);
  assert.deepEqual(r1.loaded, ["community.endless-mode"]);
  assert.ok(r1.conflicts.some((c) => c.kind === "hook" && c.item === "runMode"));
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
  console.log("✔ 主玩法互斥與每日任務並存檢查通過");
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

  // 第 10 波（540 秒）：再出頭目、金幣 50000、精華 +1
  g.world.time = 540;
  g.world.kills = 300;
  env.loader.pump(400);
  assert.equal(env.loader.activeRunMode().wave, 10);
  assert.equal(g._spawnedBosses.length, 2);
  assert.equal(g.world.gold, 75000);
  assert.equal(g.save.essences.length, 1);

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
  const rec = env.storageMap.get("d2mods:data:community.boss-rush").record;
  assert.equal(rec.roundsCleared, 1);
  assert.equal(rec.bestStreak, 14);
  assert.equal(rec.fastestBoss.name, "The Countess");
  assert.equal(rec.fastestBoss.sec, 3);
  assert.equal(g.world.gold, 100000);
  assert.equal(g.save.essences[0].base, "Burning Essence of Terror");
  assert.equal(g.save.essences[0].count, 2);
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

// 5. 每日任務：同一天決定性相同、完成領獎、防重複領獎、換日重置與連續天數
{
  const storageMap = new Map();
  const g1 = makeFakeGame();
  const env1 = makeEnv(g1, { dateMs: Date.parse("2026-12-26T10:00:00"), storageMap });
  env1.loader.load([dailyQuests]);
  const day1A = env1.storageMap.get("d2mods:data:community.daily-quests").state;
  assert.equal(day1A.quests.length, 3);
  env1.loader.destroy();

  // 同日重新載入：必須產生完全相同任務
  const env2 = makeEnv(g1, { dateMs: Date.parse("2026-12-26T22:00:00"), storageMap: new Map() });
  env2.loader.load([dailyQuests]);
  const day1B = env2.storageMap.get("d2mods:data:community.daily-quests").state;
  assert.deepEqual(
    day1B.quests.map((q) => ({ id: q.id, target: q.target })),
    day1A.quests.map((q) => ({ id: q.id, target: q.target })),
    "同一天重新產生應得到完全相同任務",
  );
  env2.loader.destroy();

  // 模擬完成當日所有任務並領獎
  const env3 = makeEnv(g1, { dateMs: Date.parse("2026-12-26T15:00:00"), storageMap });
  env3.loader.load([dailyQuests]);
  env3.loader.pump(100);
  // 推高所有可能指標以完成全部 3 項
  g1.world.kills = 10000;
  g1.world.gold = 500000;
  g1.world.time = 600;
  g1.tierDone = true;
  for (let i = 0; i < 10; i++) {
    g1.world.boss = { kind: "andariel", name: "Andariel", life: 0, maxLife: 1000, dead: true };
    env3.loader.pump(200 + i * 50);
  }
  const doneDay1 = env3.storageMap.get("d2mods:data:community.daily-quests").state;
  assert.equal(doneDay1.quests.every((q) => q.claimed), true, "3 項任務應全數完成並領獎");
  assert.equal(doneDay1.bonusClaimed, true, "應領取全完成獎勵");
  const goldAfterClaim = g1.world.gold;
  const essAfterClaim = g1.save.essences.reduce((s, e) => s + e.count, 0);
  env3.loader.destroy();

  // 同日再次重開：不可重複領獎
  const env4 = makeEnv(g1, { dateMs: Date.parse("2026-12-26T18:00:00"), storageMap });
  env4.loader.load([dailyQuests]);
  env4.loader.pump(100);
  assert.equal(g1.world.gold, goldAfterClaim, "同日重開不可重複發金幣");
  assert.equal(g1.save.essences.reduce((s, e) => s + e.count, 0), essAfterClaim, "同日重開不可重複發精華");

  // 隔日換日（2026-12-27）：產生新任務且連續天數 +1
  env4.setDate(Date.parse("2026-12-27T09:00:00"));
  env4.loader.pump(500);
  const day2 = env4.storageMap.get("d2mods:data:community.daily-quests").state;
  assert.equal(day2.date, "2026-12-27");
  assert.equal(day2.streak, 1, "前一日全完成且隔日換日應連續天數 +1");
  assert.equal(day2.bonusClaimed, false);
  assert.equal(day2.quests.every((q) => q.progress === 0 && !q.claimed), true);

  // 跳兩天（2026-12-29）：連續天數歸零
  env4.setDate(Date.parse("2026-12-29T09:00:00"));
  env4.loader.pump(600);
  const day4 = env4.storageMap.get("d2mods:data:community.daily-quests").state;
  assert.equal(day4.date, "2026-12-29");
  assert.equal(day4.streak, 0, "跳過一天應重設連續天數");
  env4.loader.destroy();
  console.log("✔ 每日任務（同日決定性、換日、連續天數、防重複領獎）通過");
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
  assert.ok(g.clearing || g.world.events.some((e) => e.type === "actCleared"), "打完 14 隻後應放行通關離場");
  env.loader.destroy();
  console.log("✔ 擬真頭目連戰（A/C：停時、清場、uid、14 隻打完才離場）通過");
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

console.log("全部 D:\\d2-survivors-mods 測試通過");
