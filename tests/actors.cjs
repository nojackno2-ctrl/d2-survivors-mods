// 隊友引擎（mods/party/actors.js）回歸測試：node tests/actors.cjs（需要旁邊有工具包專案；沒有就略過）
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const MODS_ROOT = path.resolve(__dirname, "..");
const ROOT = [process.env.D2_TOOLKIT, "../D2倖存者"].filter(Boolean).map((d) => path.resolve(MODS_ROOT, d)).find((d) => fs.existsSync(path.join(d, "helper/hooks.js")));
if (!ROOT || !fs.existsSync(path.join(ROOT, "game-bundles"))) { console.log("找不到工具包專案，略過隊友引擎測試"); process.exit(0); }
const hooks = require(path.join(ROOT, "helper/hooks.js"));
const lib = new Function(fs.readFileSync(path.join(MODS_ROOT, "mods/party/actors.js"), "utf8") + "\nreturn actorsLib;")();
// 用工具包 api.game 的同樣介面包住假遊戲
const actorsLib = { ...lib, createActors: ({ root, getGame, gameUrl, readSource, importModule }) => {
  const online = () => ["softcore", "hardcore"].includes(root.sessionStorage?.getItem?.("d2s:online")) || root.__d2guard?.saveMode?.() === "online";
  return lib.createActors({ raw: () => online() ? null : getGame(), wrap: hooks.wrapMethod, inChain: hooks.inChain, source: async () => ({ url: gameUrl, text: await readSource(gameUrl) }), importModule, document: root.document || null, now: () => root.performance?.now?.() ?? Date.now() });
} };

function findLatestGameJs() {
  const dir24 = path.join(ROOT, "game-bundles", "20261224.1", "assets");
  const assetsDir = fs.existsSync(dir24)
    ? dir24
    : (() => {
        const bundles = path.join(ROOT, "game-bundles");
        const list = fs.readdirSync(bundles).filter((n) => fs.statSync(path.join(bundles, n)).isDirectory()).sort();
        return path.join(bundles, list[list.length - 1], "assets");
      })();
  const file = fs.readdirSync(assetsDir).find((f) => /^Game-.*\.js$/.test(f));
  assert.ok(file, "找不到遊戲主程式 Game-*.js");
  return { file, source: fs.readFileSync(path.join(assetsDir, file), "utf8") };
}

function makeSprite() {
  const sprite = {
    destroyed: false,
    zIndex: 0,
    tint: 0,
    alpha: 1,
    visible: true,
    position: { x: 0, y: 0, set(x, y) { this.x = x; this.y = y; } },
    destroy() { this.destroyed = true; },
  };
  sprite.constructor = function FakeSprite() { return makeSprite(); };
  return sprite;
}

function makeValidHero(cls, level = 10, xp = 5000, skillId = "fireball", skillLv = 5) {
  return {
    version: 1,
    cls,
    act: 5,
    time: 123,
    world: { kills: 0 },
    hero: { revives: 0 },
    run: { level, xp, pendingLevelUps: 0, pendingChests: [], buildFullAt: null },
    build: {
      level,
      skills: [{ id: skillId, level: skillLv }],
      history: Array(level - 1).fill("level"),
      attributes: { str: 50, dex: 25, vit: 80, eng: 35 },
    },
    difficulty: "hell",
  };
}

function makeGame({ mode = "sc", online = false } = {}) {
  const addedChildren = [];
  const addedLabels = [];
  const makeWorld = () => ({
    time: 10,
    player: { x: 100, y: 100, speed: 150, life: 500, maxLife: 500, sprite: makeSprite() },
    enemies: [],
    hostiles: [],
    walls: { nearestOpen: (x, y) => ({ x, y }), slide: (x, y, dx, dy) => ({ x: x + dx, y: y + dy }) },
    layer: { addChild(c) { addedChildren.push(c); } },
  });
  const save = {
    mode,
    gold: 1000,
    stash: { pages: [{ items: [{ id: "stash-1" }] }] },
    heroes: {
      amazon: { kept: makeValidHero("amazon", 20, 20000, "multishot", 6) },
      sorceress: { kept: makeValidHero("sorceress", 12, 10000, "fireball", 4), run: makeValidHero("sorceress", 12, 10000, "fireball", 4) },
      paladin: { kept: makeValidHero("paladin", 15, 15000, "zeal", 5) },
    },
    equippedByClass: {
      sorceress: { weapon: { id: "sorc-wand", name: "法杖" } },
      paladin: { weapon: { id: "pala-sword", name: "長劍" } },
    },
    mercs: {},
  };
  const proto = {
    get build() { return this.hero?.build; },
    get xp() { return this.hero?.xp || 0; },
    set xp(v) { if (this.hero) this.hero.xp = v; },
    get level() { return this.hero?.level || 1; },
    set level(v) { if (this.hero) this.hero.level = v; },
    get pendingLevelUps() { return this.hero?.pendingLevelUps || 0; },
    set pendingLevelUps(v) { if (this.hero) this.hero.pendingLevelUps = v; },
    equippedOf(cls) { return this.save.equippedByClass[cls] || {}; },
    charmsFor() { return []; },
    makePlayer(sprite) {
      return { x: 0, y: 0, level: 1, life: 100, maxLife: 100, speed: 160, radius: 12, sprite, resist: {}, facingX: 0, facingY: 1 };
    },
    keepClassArt() {},
    bringMerc() { if (this.world) this.world.merc = { standing: true }; },
    animateHero() {},
    runHost() { return this; },
    stepWorld() { this._stepped = (this._stepped || 0) + 1; },
    draw() {},
    gainXp(amount) {
      this.xp = (this.xp || 0) + amount;
      if (this.hero) this.hero.xp = this.xp;
      const newLevel = Math.min(99, this.level + Math.floor(amount / 1000));
      if (newLevel > this.level) {
        const gained = newLevel - this.level;
        this.pendingLevelUps = (this.pendingLevelUps || 0) + gained;
        this.level = newLevel;
        if (this.hero) { this.hero.level = newLevel; this.hero.pendingLevelUps = this.pendingLevelUps; }
      }
    },
    leaveRun() {},
    updateCamp() {},
  };
  const g = Object.create(proto);
  Object.assign(g, {
    state: "playing",
    camp: null,
    kit: { id: "amazon", name: "Amazon" },
    save,
    world: makeWorld(),
    labels: { addChild(l) { addedLabels.push(l); } },
    classArt: { constructor: function FakeArt() { this.start = async () => {}; } },
    art: {},
    bank: {},
    deathTime: null,
    moving: false,
    castRest: 0,
    drawnLook: null,
    _addedChildren: addedChildren,
    _addedLabels: addedLabels,
    _makeWorld: makeWorld,
  });
  const root = {
    __d2hooksKit: hooks,
    __d2autobotGame: g,
    performance: { now: () => 0 },
    sessionStorage: { getItem: (k) => (online && k === "d2s:online" ? "softcore" : null) },
  };
  return { g, proto, root };
}

function makeStubLoad({ onSnapshot, onLook, heroOf } = {}) {
  const seenSaves = [], kept = [];
  const fnCache = new Map();
  const makeStub = (file, name) => {
    const key = `${file}:${name}`;
    if (!fnCache.has(key)) fnCache.set(key, () => ({}));
    return fnCache.get(key);
  };
  return {
    seenSaves, kept,
    async load(url) {
      if (url.includes("native-test")) {
        return {
          kitOf: (cls) => ({ id: cls, name: cls, setUp() {}, modes: { run: "RN" } }),
          newBuild: () => ({ level: 1, skills: [], passives: {}, history: [], attributes: {} }),
          heroOf: (save, cls) => { seenSaves.push(save); return heroOf ? heroOf(save, cls) : save.heroes?.[cls]?.kept || save.heroes?.[cls]?.run || null; },
          applyRanks: (save, build) => { (globalThis.__ranks ||= []).push([save.ranks ?? null, !!build.skills?.length]); },
          loadBuild: (dst, src) => Object.assign(dst, JSON.parse(JSON.stringify(src))),
          replayHistory: () => {},
          gearTotals: () => ({}),
          activeGear: (gear) => gear,
          classSheets: async () => ({ anims: { idle: {} } }),
          wornLook: async (kit) => onLook ? onLook(kit) : ({ stride: 12, anims: {}, sheets: new Set([kit.id + "/worn"]) }),
          plainLook: () => ({ stride: 12, anims: {} }),
          levelCards: () => [{ type: "skill", id: "fireball" }],
          weaponOf: () => null,
          onlyPoints: () => false,
          bankPoints: () => {},
          placePoints: () => {},
          takeCard: (b, _w, card) => {
            b.history.push("level");
            b.level = b.history.length + 1;
            const hit = b.skills.find((s) => s.id === card.id);
            if (hit) hit.level++;
            else b.skills.push({ id: card.id, level: 1 });
          },
          snapshot: (host) => onSnapshot ? onSnapshot(host) : makeValidHero(host.hero.kit.id, host.level, host.xp, host.build.skills[0]?.id || "fireball", host.build.skills[0]?.level || 1),
          keepLooks: (list) => { kept.length = 0; kept.push(...list); },
          idleLook: async (kit) => ({ stride: 9, sheets: new Set([kit.id + "/walk"]), anims: { RN: {} } }),
          label: (text) => ({ text, zIndex: 0, alpha: 1, visible: true, destroyed: false, position: { set() {} }, destroy() { this.destroyed = true; } }),
        };
      }
      return new Proxy({}, { get: (_, prop) => (prop === "then" || typeof prop !== "string" ? undefined : makeStub(url, prop)) });
    },
  };
}

const FAKE_NATIVE_SRC = `
import{kitOf,newBuild,heroOf,applyRanks,loadBuild,replayHistory,gearTotals,activeGear,classSheets,wornLook,plainLook,levelCards,weaponOf,onlyPoints,bankPoints,placePoints,takeCard,snapshot,label,keepLooks,idleLook}from"./native-test.js";
class Dummy{
async swapHero(e){let t=this.camp,n=kitOf(e)}
a(){this.build=newBuild(this.kit,\`normal\`)}
b(){let o=heroOf(this.save,this.kit.id);if(o)try{applyRanks(this.save,this.build),loadBuild(this.build,o.build),replayHistory(a,o.build.history,gearTotals(this.gearOn,this.charmsOn))}}
c(){this.gearOn=activeGear(this.equippedOf(this.kit.id))}
d(){Promise.all([classSheets(e),wornLook(e,this.equippedOf(e.id)),this.classArt.start(e)])}
e(){this.heroLook=c??plainLook(Object.keys(x))}
f(){let n=()=>levelCards(t,this.world,e,weaponOf(this.world.player)),r=n();if(onlyPoints(r)){bankPoints(t),ok()&&this.autoPlace(()=>placePoints(t,this.world.player))}}
g(){let x={pick:n=>{takeCard(t,this.world,r[n])},snapshot:()=>snapshot(this.runHost())}}
h(){this.labels=n.map((e,t)=>{let i=label(e,t===0)})}
i(){this.shadows.heroes=e.heroes.map(e=>e.view),keepLooks(i.filter(e=>!!e)),drop(this.heroLook)}
j(){r=this.campLooks.get(n);return r||(r=idleLook(e,t),this.campLooks.set(n,r))}
}
`;

let finished = false;
process.on("exit", (code) => { if (code === 0 && !finished) { console.error("mod-actors 測試未完成"); process.exitCode = 1; } });
(async () => {
  // 引擎直接呼叫的遊戲方法：改版後不見要先知道
  { const text = findLatestGameJs().source, gone = ["equippedOf", "charmsFor", "makePlayer", "keepClassArt", "bringMerc", "animateHero", "runHost", "stepWorld", "draw", "gainXp", "updateCamp", "bankGold", "leaveRun", "noteRaven"].filter((n) => !new RegExp("[};]" + n + "\\(").test(text)); assert.deepEqual(gone, [], "遊戲已沒有這些方法"); }
  // 1. resolveNative 對真實遊戲檔（game-bundles/20261224.1）找齊所有必要與選填函式（import 用替身，不執行遊戲）
  {
    const { file, source } = findLatestGameJs();
    const stub = makeStubLoad();
    const res = await actorsLib.resolveNative(source, `https://example.test/assets/${file}`, stub.load);
    assert.deepEqual(res.missing, [], `真實遊戲檔缺少函式：${res.missing.join(", ")}`);
    for (const k of ["kitOf", "newBuild", "heroOf", "applyRanks", "loadBuild", "replayHistory", "gearTotals", "activeGear", "classSheets", "wornLook", "plainLook", "levelCards", "weaponOf", "onlyPoints", "bankPoints", "placePoints", "takeCard", "snapshot", "label", "idleLook", "campStep"]) {
      assert.equal(typeof res.native[k], "function", `應解析出函式 ${k}`);
    }
    for (const k of ["gearCasts", "gearPassives", "castReady", "shoutEnds", "addAura", "dropAura", "dropItem", "dropKinds"]) assert.ok(res.native[k], "副手武器用的 " + k + " 找不到");
    console.log("✔ resolveNative 對真實遊戲檔找齊全部 29 個函式");
  }

  // 2. chooseCard 規則
  {
    const build = { skills: [{ id: "main", level: 10 }, { id: "side", level: 2 }], passives: { p1: 1 } };
    assert.equal(actorsLib.chooseCard([{ type: "attribute" }, { type: "evolve" }, { type: "mastery" }], build), 1, "evolve 最優先");
    assert.equal(actorsLib.chooseCard([{ type: "respec" }, { type: "attribute" }], build), 1, "attribute 高於 respec");
    assert.equal(actorsLib.chooseCard([{ type: "tree" }, { type: "passive", id: "p1" }, { type: "passive", id: "p2" }], build), 1, "已學被動高於未學與 tree");
    assert.equal(actorsLib.chooseCard([{ type: "skill", id: "main" }, { type: "skill", id: "side" }], build, "balanced"), 1, "balanced 優先補較低等級技能");
    assert.equal(actorsLib.chooseCard([{ type: "skill", id: "main" }, { type: "skill", id: "side" }], build, "focused"), 0, "focused 優先升級主力技能");
    assert.equal(actorsLib.chooseCard([{ type: "skill", id: "new1" }, { type: "mastery" }], build), 1, "mastery 高於新技能");
    console.log("✔ chooseCard 規則通過");
  }

  // 3. heroFault 規則
  {
    const ok = makeValidHero("sorceress", 12, 10000);
    assert.equal(actorsLib.heroFault(ok, "sorceress"), "");
    assert.notEqual(actorsLib.heroFault(null, "sorceress"), "");
    assert.notEqual(actorsLib.heroFault({ ...ok, version: 2 }, "sorceress"), "");
    assert.notEqual(actorsLib.heroFault(ok, "paladin"), "", "職業不符");
    assert.notEqual(actorsLib.heroFault({ ...ok, act: 4 }, "sorceress"), "", "act 不是 5");
    assert.notEqual(actorsLib.heroFault({ ...ok, time: -1 }, "sorceress"), "", "time 負數");
    assert.notEqual(actorsLib.heroFault({ ...ok, world: { kills: 1 } }, "sorceress"), "", "kills 非 0");
    assert.notEqual(actorsLib.heroFault({ ...ok, hero: { revives: 1 } }, "sorceress"), "", "revives 非 0");
    assert.notEqual(actorsLib.heroFault({ ...ok, run: { ...ok.run, level: 100 } }, "sorceress"), "", "等級超限");
    assert.notEqual(actorsLib.heroFault({ ...ok, run: { ...ok.run, pendingChests: [1] } }, "sorceress"), "", "有未開寶箱");
    assert.notEqual(actorsLib.heroFault({ ...ok, build: { ...ok.build, level: 11 } }, "sorceress"), "", "build.level 不符");
    assert.notEqual(actorsLib.heroFault({ ...ok, build: { ...ok.build, history: [] } }, "sorceress"), "", "history 次數不符");
    assert.notEqual(actorsLib.heroFault({ ...ok, build: { ...ok.build, skills: [{ id: "a", level: 1 }, { id: "a", level: 2 }] } }, "sorceress"), "", "重複技能");
    assert.notEqual(actorsLib.heroFault({ ...ok, build: { ...ok.build, skills: [{ id: "a", level: 0 }] } }, "sorceress"), "", "技能等級 0");
    assert.notEqual(actorsLib.heroFault({ ...ok, build: { ...ok.build, attributes: { str: -1 } } }, "sorceress"), "", "屬性點負數");
    console.log("✔ heroFault 規則通過");
  }

  // 4. 假遊戲物件驗證：複本 save.mode 相反、代理不污染正式 g/world、離開自動收隊、掛接完全還原
  {
    const { g, root } = makeGame({ mode: "sc" });
    const origStep = g.stepWorld, origDraw = g.draw, origGainXp = g.gainXp, origLeave = g.leaveRun;
    const origCamp = g.updateCamp;
    const origWorldTime = g.world.time, origPlayerX = g.world.player.x, origSaveMode = g.save.mode;
    const stub = makeStubLoad();
    const actors = actorsLib.createActors({ root, getGame: () => g, gameUrl: "https://example.test/assets/Game-fake.js", readSource: async () => FAKE_NATIVE_SRC, importModule: stub.load });

    assert.deepEqual(actors.roster().map((r) => r.cls), ["paladin", "sorceress"], "roster 應排除主角並依等級排序");

    const res = await actors.assemble([{ cls: "sorceress" }, { cls: "amazon" }], { xpShare: 1 });
    assert.equal(res.ok, true, JSON.stringify(res));
    assert.deepEqual(res.members, ["sorceress"], "不可把主角職業加進隊伍");
    assert.equal(stub.seenSaves.length >= 1, true);
    assert.equal(stub.seenSaves[0].mode, "hc", "複本 save.mode 必須與正式相反（sc -> hc）");
    assert.equal(g.save.mode, origSaveMode, "正式 save.mode 不可被修改");
    assert.notEqual(g.stepWorld, origStep, "應已掛接 stepWorld");
    assert.notEqual(g.draw, origDraw, "應已掛接 draw");
    assert.notEqual(g.gainXp, origGainXp, "應已掛接 gainXp");
    assert.notEqual(g.leaveRun, origLeave, "應已掛接 leaveRun");

    // 執行 stepWorld 與 gainXp，代理不可污染正式 g/world
    g.stepWorld(0.05, { x: 0, y: 0 });
    g.gainXp(2500);
    assert.equal(g.world.time, origWorldTime);
    assert.equal(g.world.player.x, origPlayerX);
    assert.equal(g.deathTime, null);
    assert.equal(g.moving, false);
    assert.equal(g.world.merc, undefined, "隊友傭兵不可寫到正式 world.merc");
    const st = actors.status();
    assert.equal(st.members[0].level, 14);
    assert.equal(st.members[0].xp, 12500);

    // commit 只寫 heroes[cls] 的 kept/run（等級、經驗、build），不動裝備與倉庫，不動主角
    const stashBefore = JSON.stringify(g.save.stash);
    const equipBefore = JSON.stringify(g.save.equippedByClass);
    const amazonBefore = JSON.stringify(g.save.heroes.amazon);
    const saved = actors.commit();
    assert.deepEqual(saved, [{ cls: "sorceress", level: 14, xp: 12500 }]);
    assert.equal(g.save.heroes.sorceress.kept.run.level, 14);
    assert.equal(g.save.heroes.sorceress.kept.run.xp, 12500);
    assert.equal(g.save.heroes.sorceress.run.run.level, 14);
    assert.equal(g.save.heroes.sorceress.run.build.level, 14);
    assert.equal(JSON.stringify(g.save.stash), stashBefore, "不可動倉庫");
    assert.equal(JSON.stringify(g.save.equippedByClass), equipBefore, "不可動裝備");
    assert.equal(JSON.stringify(g.save.heroes.amazon), amazonBefore, "不可動主角存檔");

    // 離開該局（world 換成新物件）呼叫 draw 會自動收隊並完全還原掛接
    g.world = g._makeWorld();
    g.draw();
    assert.equal(actors.status(), null, "離開該局應自動收隊");
    assert.equal(g.stepWorld, origStep, "stepWorld 應完全還原");
    assert.equal(g.draw, origDraw, "draw 應完全還原");
    assert.equal(g.gainXp, origGainXp, "gainXp 應完全還原");
    assert.equal(g.leaveRun, origLeave, "leaveRun 應完全還原");
    assert.equal(g.updateCamp, origCamp, "updateCamp 應完全還原");

    actors.destroy();
    console.log("✔ 代理隔離、複本 mode 反轉、commit 限制、自動收隊與掛接還原通過");
  }

  // 5b. 通關事件、擊殺數、滿級代練、待選升級卡、存檔時機、經驗加成不重複
  {
    const { g, proto, root } = makeGame({ mode: "sc" });
    g.save.heroes.barbarian = { kept: { ...makeValidHero("barbarian", 40, 9000) } }; g.save.heroes.barbarian.kept.run.pendingLevelUps = 2;
    g.hero = { level: 99, xp: 0, kit: g.kit };
    for (const key of ["level", "xp"]) { delete g[key]; Object.defineProperty(proto, key, { get() { return this.hero[key]; }, set(v) { this.hero[key] = v; }, configurable: true }); }
    Object.defineProperty(proto, "pendingLevelUps", { get() { return this.hero.pendingLevelUps || 0; }, set(v) { this.hero.pendingLevelUps = v; }, configurable: true }); delete g.pendingLevelUps;
    let given = 0; proto.gainXp = function (amount) { if (this !== g) given += amount; this.hero.xp += amount; };
    g.world.events = []; g.world.kills = 7; g.world.enemies = [{ x: 0, y: 0, life: 10, xp: 50, rank: "normal" }, { x: 0, y: 0, life: 10, xp: 70, rank: "normal", summoned: true }];
    // 隊友的那一步打死頭目：事件與擊殺數要回到正式的場景
    proto.stepWorld = function () { if (this !== g) { this.world.events.push({ type: "actCleared" }, { type: "banner", text: "x" }); this.world.kills++; } };
    const load = makeStubLoad().load, mk = () => actorsLib.createActors({ root, getGame: () => g, gameUrl: "https://example.test/assets/Game-fake.js", readSource: async () => FAKE_NATIVE_SRC, importModule: load });
    const actors = mk(); let disk = null; proto.bankGold = function () { disk = JSON.stringify(this.save); };
    delete g.stepWorld; delete g.gainXp;
    assert.equal((await actors.assemble([{ cls: "barbarian" }], { xpShare: 1 })).ok, true);
    g.stepWorld(0.016);
    assert.deepEqual(g.world.events, [{ type: "actCleared" }], "只有場景事件送回正式場景"); assert.equal(g.world.kills, 8);
    // 工欲善其事原版不給經驗；血鴉獎勵由正式的遊戲判定
    {
      const xp = g.hero.xp, dead = () => g.world.enemies.forEach((e) => { e.dead = true; e.life = 0; }), alive = () => g.world.enemies.forEach((e) => { e.dead = false; e.life = 10; });
      let ravens = 0; g.noteRaven = () => { ravens++; }; const was = proto.stepWorld; proto.stepWorld = function () { if (this !== g) this.frameGuard.run("blood raven", () => { throw new Error("不可用隊友的複本判定"); }); }; delete g.stepWorld;
      actors.dismiss(); assert.equal((await actors.assemble([{ cls: "barbarian" }], { xpShare: 1 })).ok, true);
      g.world.craft = { won: false }; g.stepWorld(0.016); dead(); g.stepWorld(0.016); assert.equal(given, 0, "工欲善其事不可給隊友經驗"); assert.equal(g.hero.xp, xp); assert.equal(ravens, 2);
      delete g.world.craft; alive(); delete g.noteRaven; actors.dismiss(); proto.stepWorld = was; delete g.stepWorld; assert.equal((await actors.assemble([{ cls: "barbarian" }], { xpShare: 1 })).ok, true);
      g.world.kills = 7; g.world.events.length = 0; g.stepWorld(0.016);
    }
    // 原版關卡：任務擊殺照算、頭目技能占比只看主角、掉落物照撿拾篩選、換幕全員跟上
    {
      const seen = [], from = []; class Quests { slainMonster() { seen.push("slain"); } bossDealt() { seen.push("dealt"); } bossHit() { seen.push("hit"); } }
      g.world.quests = new Quests(); g.world.loot = (x) => { from.push(x); return "hide"; }; g.world.remains = [1, 2]; g.world.act = 0;
      const was = proto.stepWorld; proto.stepWorld = function () { if (this === g) return; const w = this.world; w.quests.slainMonster(); w.quests.bossDealt("x", 5); w.quests.bossHit(); assert.equal(w.loot("item"), "hide"); assert.equal(w.carry("item"), false); w.remains = w.remains.slice(1); from.push([w.player.x, w.player.y]); };
      delete g.stepWorld; actors.dismiss(); assert.equal((await actors.assemble([{ cls: "barbarian" }], { xpShare: 1 })).ok, true);
      g.stepWorld(0.016); assert.deepEqual(seen, ["slain"]); assert.equal(from[0], "item"); assert.deepEqual(g.world.remains, [2]);
      g.world.player.x += 500; g.world.act = 1; from.length = 0; g.stepWorld(0.016);
      assert.ok(Math.hypot(from[1][0] - g.world.player.x, from[1][1] - g.world.player.y) < 200, "換幕後隊友要在主角身邊");
      proto.stepWorld = was; delete g.stepWorld; actors.dismiss(); given = 0; delete g.world.quests; assert.equal((await actors.assemble([{ cls: "barbarian" }], { xpShare: 1 })).ok, true); g.stepWorld(0.016);
    }
    g.world.terror = { tier: 0 }; g.world.enemies.forEach((e) => { e.dead = true; e.life = 0; }); g.stepWorld(0.016);
    assert.equal(given, 75, "主角滿級時，怪物死亡的經驗分給隊友（召喚出來的不算）；兩人隊伍經驗 1.5 倍");
    g.gainXp(750); assert.equal(given, 75, "滿級時不可再由經驗球重複計算");
    g.bankGold(); const kept = JSON.parse(disk).heroes.barbarian.kept;
    assert.equal(kept.run.xp, 9075, "遊戲存檔當下就要含隊友經驗"); assert.equal(kept.run.pendingLevelUps, 0, "待選的升級卡由隊友選完，不是直接歸零");
    assert.equal(kept.build.history.length, g.save.heroes.barbarian.kept.build.history.length);
    actors.dismiss(); assert.equal(Object.hasOwn(g, "bankGold"), false);
    // 局中收隊：隊友的傭兵圖不再有人更新，要藏起來；正式場景還在用的投射物不可動
    {
      const mercArt = { visible: true, destroyed: false }, shot = { visible: true, destroyed: false }, own = { visible: true, destroyed: false }, before = proto.stepWorld;
      g.hero.level = 50; await actors.assemble([{ cls: "barbarian" }], { xpShare: 0 });
      proto.stepWorld = function () { if (this !== g) { this.world.layer.addChild(mercArt); this.world.layer.addChild(shot); } };
      g.world.projectiles = [{ sprite: shot }]; g.stepWorld(0.016); g.world.layer.addChild(own); proto.stepWorld = before; actors.dismiss();
      assert.deepEqual([mercArt.visible, shot.visible, own.visible], [false, true, true]); g.world.projectiles = []; g.hero.level = 99;
    }
    // 恐怖層倍率；滿級隊友直接打死的怪要補給還沒滿級的主角
    g.world.terror = { tier: 100 }; g.world.enemies = [{ x: 0, y: 0, life: 10, xp: 50, rank: "normal" }]; given = 0;
    await actors.assemble([{ cls: "barbarian" }], { xpShare: 1 }); given = 0; g.stepWorld(0.016); g.world.enemies[0].dead = true; g.world.enemies[0].life = 0; g.stepWorld(0.016); assert.equal(given, 150, "第 100 層經驗是 2 倍"); actors.dismiss();
    g.save.heroes.barbarian.kept = makeValidHero("barbarian", 99, 0); g.hero.level = 40; g.hero.xp = 0; g.world.enemies = [{ x: 0, y: 0, life: 10, xp: 50, rank: "normal" }];
    await actors.assemble([{ cls: "barbarian" }], { xpShare: 1 }); g.stepWorld(0.016); assert.equal(g.hero.xp, 0);
    const plain = proto.stepWorld; proto.stepWorld = function (...args) { if (this !== g) { g.world.enemies[0].dead = true; g.world.enemies[0].life = 0; } return plain.apply(this, args); }; // 隊友那一步打死
    g.stepWorld(0.016); assert.equal(g.hero.xp, 150, "滿級隊友打死的怪，經驗補給主角"); g.stepWorld(0.016); assert.equal(g.hero.xp, 150, "同一隻只算一次");
    proto.stepWorld = plain; actors.dismiss(); g.save.heroes.barbarian.kept = JSON.parse(disk).heroes.barbarian.kept; g.world.terror = null;
    // 別人在外面包一層（經驗加成）拆不掉時，不可每局多分一次
    g.hero.level = 50; given = 0;
    for (let i = 0; i < 3; i++) { await actors.assemble([{ cls: "barbarian" }], { xpShare: 1 }); if (!i) { const inner = g.gainXp, outer = function (a) { return inner.call(this, a); }; root.__d2hooksKit.markInner(outer, inner); g.gainXp = outer; } actors.dismiss(); }
    await actors.assemble([{ cls: "barbarian" }], { xpShare: 1 }); given = 0; g.gainXp(100); assert.equal(given, 100, "多局之後仍只分一次");
    actors.destroy(); console.log("✔ 通關事件、擊殺數、滿級代練、待選卡與存檔時機通過");
  }

  // 5a. 遊戲的經驗是「這一級內」的數字，升級後會歸小：升級後每次都要寫得回去
  {
    assert.equal(actorsLib.ahead({ level: 41, xp: 5 }, { level: 40, xp: 9000 }), true);
    assert.equal(actorsLib.ahead({ level: 40, xp: 9001 }, { level: 40, xp: 9000 }), true);
    assert.equal(actorsLib.ahead({ level: 40, xp: 9000 }, { level: 40, xp: 9000 }), false);
    const { g, proto, root } = makeGame({ mode: "sc" });
    g.save.heroes.barbarian = { kept: makeValidHero("barbarian", 40, 9000) };
    // 和遊戲一樣：等級與經驗都是讀寫 hero 的存取器
    g.hero = { level: 90, xp: 0, kit: g.kit };
    for (const key of ["level", "xp"]) { delete g[key]; Object.defineProperty(proto, key, { get() { return this.hero[key]; }, set(v) { this.hero[key] = v; }, configurable: true }); }
    proto.gainXp = function (amount) { this.hero.xp += amount; while (this.hero.xp >= 10000) { this.hero.xp -= 10000; this.hero.level++; } };
    const actors = actorsLib.createActors({ root, getGame: () => g, gameUrl: "https://example.test/assets/Game-fake.js", readSource: async () => FAKE_NATIVE_SRC, importModule: makeStubLoad().load });
    assert.equal((await actors.assemble([{ cls: "barbarian" }], { xpShare: 1 })).ok, true);
    const kept = () => g.save.heroes.barbarian.kept.run;
    g.gainXp(1500); actors.commit();
    assert.deepEqual([kept().level, kept().xp], [41, 500], "升級後經驗變小也要寫回");
    g.gainXp(10000); actors.commit();
    assert.deepEqual([kept().level, kept().xp], [42, 500], "同一場第二次升級要寫回");
    g.gainXp(200); actors.dismiss();
    assert.deepEqual([kept().level, kept().xp], [42, 700], "同級增加的經驗在收隊時寫回");
    // 第二場接著練
    assert.equal((await actors.assemble([{ cls: "barbarian" }], { xpShare: 1 })).ok, true);
    g.gainXp(9500); actors.dismiss();
    assert.deepEqual([kept().level, kept().xp], [43, 200], "下一場從上次的等級繼續");
    actors.destroy();
    console.log("✔ 升級後的經驗每次都能寫回");
  }

  // 目前職業分身使用即時角色，經驗只留在這一場，換職業後也不可寫回
  {
    const { g, root } = makeGame(), stub = makeStubLoad();
    g.hero = { kit: g.kit, level: 30, xp: 1234, build: { level: 30, skills: [{ id: "live", level: 8 }], history: Array(29).fill("level"), attributes: {} }, pendingLevelUps: 0 };
    const a = actorsLib.createActors({ root, getGame: () => g, gameUrl: "https://example.test/assets/Game-fake.js", readSource: async () => FAKE_NATIVE_SRC, importModule: stub.load });
    assert.ok(!a.roster().some((x) => x.cls === "amazon")); assert.equal(a.roster({ includeSelf: true }).find((x) => x.self).level, 30);
    assert.equal((await a.assemble([{ cls: "amazon" }])).ok, false);
    const before = JSON.stringify(g.save), build = JSON.stringify(g.build);
    assert.equal((await a.assemble([{ cls: "amazon", self: true }, { cls: "amazon", self: true }, { cls: "sorceress" }], { xpShare: 0 })).ok, true);
    assert.deepEqual(a.status().members.map((x) => [x.cls, x.self, x.level]), [["amazon", true, 30], ["sorceress", false, 12]]);
    assert.equal(stub.seenSaves.at(-1).heroes.amazon.run.build.skills[0].id, "live");
    g.gainXp(2000); assert.deepEqual(a.status().members.map((x) => x.gained), [2000, 0]); assert.equal(a.status().members[0].level, 32);
    g.kit = { id: "paladin" }; assert.deepEqual(a.commit(), []); assert.equal(JSON.stringify(g.save), before); a.dismiss(); assert.equal(JSON.stringify(g.save), before); assert.notEqual(JSON.stringify(g.build), "");
    assert.equal(JSON.stringify(g.build), build);
    g.kit = g.hero.kit; assert.equal((await a.assemble([{ cls: "amazon", self: true }, { cls: "sorceress" }], { xpShare: 1 })).ok, true);
    const selfSave = JSON.stringify(g.save.heroes.amazon); g.gainXp(1000); g.kit = { id: "paladin" }; assert.deepEqual(a.commit().map((x) => x.cls), ["sorceress"]); assert.equal(JSON.stringify(g.save.heroes.amazon), selfSave); a.dismiss(); assert.equal(JSON.stringify(g.save.heroes.amazon), selfSave); a.destroy();
    console.log("✔ 分身即時資料、獨立經驗與換職業後的存檔隔離");
  }

  // 能量護盾的法力池在場景上：隊友（尤其同是魔法使的分身）要有自己的一份，不可加減主角的
  {
    const { g, root } = makeGame(), stub = makeStubLoad(), proto = Object.getPrototypeOf(g), step = proto.stepWorld, seen = [];
    g.hero = { kit: g.kit, level: 30, xp: 0, build: { level: 30, skills: [], history: Array(29).fill("level"), attributes: {} }, pendingLevelUps: 0 };
    // 和遊戲相同的寫法：沒有就建立，有就回復
    proto.stepWorld = function () { if (this !== g) { const w = this.world; w.shield ??= { mana: 10, max: 100 }; w.shield.mana += 7; seen.push(w.shield); } };
    const a = actorsLib.createActors({ root, getGame: () => g, gameUrl: "https://example.test/assets/Game-fake.js", readSource: async () => FAKE_NATIVE_SRC, importModule: stub.load });
    try {
      g.world.shield = { mana: 5, max: 50 };
      assert.equal((await a.assemble([{ cls: "amazon", self: true }, { cls: "sorceress" }])).ok, true);
      for (let i = 0; i < 3; i++) g.stepWorld(0.05, { x: 0, y: 0 });
      assert.ok(seen.length >= 2, "隊友有執行"); assert.deepEqual(g.world.shield, { mana: 5, max: 50 }, "主角的法力不可被隊友改動");
      assert.equal(new Set(seen).size, 2, "每名隊友各自一份"); assert.ok(!seen.includes(g.world.shield));
      a.dismiss(); assert.deepEqual(g.world.shield, { mana: 5, max: 50 });
    } finally { proto.stepWorld = step; a.destroy(); }
    console.log("✔ 每名隊友有自己的能量護盾法力");
  }
  {
    const { g, root } = makeGame(), look = { stride: 12, anims: {}, sheets: new Set(["共用"]) };
    g.drawnLook = look; g.hero = { kit: g.kit, level: 1, xp: 0, build: { level: 1, skills: [], history: [], attributes: {} } };
    const stub = makeStubLoad({ onLook: () => look, heroOf: (save, cls) => { const h = save.heroes?.[cls], r = h?.run ?? h?.kept; return r?.run?.level > 1 ? r : null; } });
    const a = actorsLib.createActors({ root, getGame: () => g, gameUrl: "https://example.test/assets/Game-fake.js", readSource: async () => FAKE_NATIVE_SRC, importModule: stub.load });
    assert.equal((await a.assemble([{ cls: "amazon", self: true }])).ok, true, "一級分身應當成新角色"); a.dismiss(); assert.ok(stub.kept.includes(look), "共用外觀收隊後仍由主角使用");
    const fail = makeStubLoad({ onSnapshot: () => { throw new Error("快照失敗"); } });
    const b = actorsLib.createActors({ root, getGame: () => g, gameUrl: "https://example.test/assets/Game-fake.js", readSource: async () => FAKE_NATIVE_SRC, importModule: fail.load });
    assert.equal((await b.assemble([{ cls: "amazon", self: true }])).ok, true); assert.equal(b.status().members[0].level, 20, "快照失敗時使用原存檔複本"); b.destroy(); a.destroy();
    console.log("✔ 一級分身、快照失敗與共用外觀");
  }

  // 4c. 隊友與營地走動的外觀要登記成使用中：沒登記會被遊戲回收，還在畫面上就會讓整個遊戲停住（2026-12-27）
  {
    const { g, root } = makeGame({ mode: "sc" }), stub = makeStubLoad(), sheets = () => stub.kept.flatMap((x) => [...x.sheets]).sort();
    g.save.heroes.barbarian = { kept: makeValidHero("barbarian", 40, 9000) }; g.save.heroes.druid = { kept: makeValidHero("druid", 40, 9000) };
    let artReady; const slow = new Promise((r) => { artReady = r; }); g.classArt = { constructor: function SlowArt() { this.start = () => slow; } };
    const actors = actorsLib.createActors({ root, getGame: () => g, gameUrl: "https://example.test/assets/Game-fake.js", readSource: async () => FAKE_NATIVE_SRC, importModule: stub.load });
    const going = actors.assemble([{ cls: "barbarian" }, { cls: "druid" }], {});
    for (let i = 0; i < 50 && !sheets().length; i++) await new Promise((r) => setTimeout(r, 2));
    assert.deepEqual(sheets(), ["barbarian/worn"], "外觀一載入就要登記，不可等技能圖載完");
    artReady(); assert.equal((await going).ok, true);
    assert.deepEqual(sheets(), ["barbarian/worn", "druid/worn"], "出戰中的隊友都要登記");
    actors.dismiss(); assert.deepEqual(sheets(), [], "收隊後要放開，不可一直佔記憶體");
    // 營地：遊戲登記的角色要留著，走路動作另外加上
    const hero = (cls) => ({ cls, x: 0, y: 0, idle: "NU", fire: { x: 0, y: 0 }, labels: [], look: { anims: {}, sheets: new Set([cls + "/camp"]) }, view: { destroyed: false, zIndex: 0, position: { set() {} } } });
    g.camp = { heroes: [hero("barbarian"), hero("druid")], view: { obstacles: [], npcs: [], canWalk: () => true } }; Object.getPrototypeOf(g).updateCamp ||= function () {};
    assert.equal(actors.startCamp({ mercs: false }), true);
    for (let i = 0; i < 50 && sheets().length < 4; i++) await new Promise((r) => setTimeout(r, 2));
    assert.deepEqual(sheets(), ["barbarian/camp", "barbarian/walk", "druid/camp", "druid/walk"], "營地角色的走路動作要登記");
    actors.stopCamp(); assert.deepEqual(sheets(), ["barbarian/camp", "druid/camp"], "停止走動後只留遊戲自己的");
    actors.destroy();
    console.log("✔ 隊友與營地角色的外觀都登記成使用中，用完放開");
  }

  // 4c. 輸出要和本人一樣：飛行物與延遲命中用自己的清單、記得是誰放的；恰西屬性先套用、以真正的模式算數值；裝備技能要載入素材
  {
    const { g, root, proto } = makeGame({ mode: "sc" }), stub = makeStubLoad(), seen = []; let made = null, borrowed = 0, steps = [];
    Object.assign(g.world, { projectiles: [], rings: [], zones: [], flashes: [], missiles: [], timers: [], corpses: [], pickups: [] }); g.save.ranks = { strength: 3 };
    const make = proto.makePlayer; proto.makePlayer = function (...x) { made = this.save.mode; return make.apply(this, x); }; proto.refreshGear = () => seen.push("refresh"); proto.borrowGearArt = () => borrowed++;
    globalThis.__ranks = [];
    const LABELS = ["skills", "attack", "projectiles", "timers", "merc", "enemies", "pickups"];
    proto.stepWorld = function (dt) { if (this === g) return; const ran = LABELS.filter((l) => this.frameGuard.run(l, () => { if (l === "merc") steps.merc = { x: this.world.player.x, y: this.world.player.y }; return true; })); steps.push({ dt, ran, w: this.world }); };
    const a = actorsLib.createActors({ root, getGame: () => g, gameUrl: "https://example.test/assets/Game-fake.js", readSource: async () => FAKE_NATIVE_SRC, importModule: stub.load });
    assert.equal((await a.assemble([{ cls: "paladin" }], {})).ok, true);
    assert.equal(made, "sc", "算數值時要用真正的模式，專家模式不套用恰西升級"); assert.notEqual(stub.seenSaves.at(-1).mode, "sc", "算完要換回相反的模式，才不會被寫成正式存檔");
    assert.deepEqual(globalThis.__ranks.at(-1), [{ strength: 3 }, false], "恰西屬性要在還原技能之前套用"); assert.deepEqual(seen, ["refresh"]); assert.ok(borrowed >= 1, "裝備與傭兵觸發的技能要載入素材");
    g.stepWorld(0.016); const s = steps.at(-1), W = s.w;
    assert.deepEqual(s.ran, ["skills", "attack", "projectiles", "timers", "merc"], "飛行物與延遲命中由隊友自己結算；怪物與撿東西不可重複執行");
    for (const k of ["projectiles", "rings", "zones", "flashes", "missiles", "timers"]) assert.notEqual(W[k], g.world[k], k + " 不可和主角共用"); assert.equal(W.corpses, g.world.corpses); assert.equal(W.acting, W.player, "要記得是誰放的");
    // 傭兵：隊友附近有怪就上前打離傭兵最近的；那一步結束後隊友位置要還原
    W.merc.player = { x: W.player.x + 10, y: W.player.y, life: 100, maxLife: 100 }; const foe = { x: W.player.x + 220, y: W.player.y, life: 9, radius: 12, dead: false, rank: "normal" }; g.world.enemies.push(foe); g.world.time += 1; g.stepWorld(0.016);
    assert.ok(Math.hypot(steps.merc.x - foe.x, steps.merc.y - foe.y) < 60, "近戰傭兵要能打到怪：" + JSON.stringify(steps.merc)); assert.ok(Math.hypot(W.player.x - foe.x, W.player.y - foe.y) > 100, "隊友自己的位置不可被改掉");
    // CLI 讀取的狀態：隊友、傭兵、主角的傷害分開列，而且能轉成 JSON
    W.meter = { list: [{ key: "zeal", damage: 30 }, { key: "merc", damage: 5 }, { key: "aura", damage: 0 }] }; g.world.meter = { list: [{ key: "fireball", damage: 7 }] };
    const rep = JSON.parse(JSON.stringify(a.report())); assert.deepEqual(rep.members[0].damage, { own: 30, merc: 5, top: [{ skill: "zeal", damage: 30 }, { skill: "merc", damage: 5 }] }); assert.equal(rep.hero.own, 7); assert.equal(rep.seconds, 1); assert.equal(a.status().hero, undefined, "每一步都會用到的狀態不可多算傷害");
    foe.dead = true; g.world.time += 1; g.stepWorld(0.016);
    { // 傭兵獨立行動：沒怪時在附近自己走動，不貼著主人；重傷或離太遠才回到主人身邊
      const gap = () => Math.hypot(steps.merc.x - W.player.x, steps.merc.y - W.player.y), first = { ...steps.merc };
      assert.ok(gap() > 60 && gap() <= 240, "沒有怪就在附近走動：" + gap()); g.world.time += 1; g.stepWorld(0.016); assert.deepEqual(steps.merc, first, "短時間內不換位置");
      g.world.time += 8; g.stepWorld(0.016); assert.notDeepEqual(steps.merc, first, "過一陣子換地方"); assert.ok(gap() <= 240);
      W.merc.player.life = 20; g.world.time += 1; g.stepWorld(0.016); assert.ok(gap() < 1, "重傷回到主人身邊"); W.merc.player.life = 50; g.world.time += 1; g.stepWorld(0.016); assert.ok(gap() < 1, "還沒養好傷不出去"); W.merc.player.life = 90; g.world.time += 1; g.stepWorld(0.016); assert.ok(gap() > 60);
      const at = W.merc.player.x; W.merc.player.x = W.player.x + 500; g.world.time += 1; g.stepWorld(0.016); assert.ok(gap() < 1, "落後太多先趕回來"); W.merc.player.x = at; g.world.time += 1; g.stepWorld(0.016); assert.ok(gap() > 60);
      // 主角自己的傭兵也一樣，而且主角的位置只在那一步內借用
      const hero = g.world.player, spot = []; g.frameGuard ??= { run: (label, fn) => fn(), fail() {} }; const raw = g.frameGuard.run;
      g.world.merc = { standing: true, player: { x: hero.x + 5, y: hero.y, life: 9, maxLife: 9 } }; Object.assign(hero, { facingX: 1, facingY: 0 });
      assert.equal(a.leadMerc(true), true); const was = { x: hero.x, y: hero.y };
      const lead = (label) => { g.world.time += 1; g.frameGuard.run(label, () => spot.push({ x: hero.x, y: hero.y })); return Math.hypot(spot.at(-1).x - was.x, spot.at(-1).y - was.y); };
      assert.ok(lead("merc") > 60 && lead("merc") <= 240); assert.equal(lead("skills"), 0, "只有傭兵那一步"); assert.deepEqual([hero.x, hero.y, hero.facingX, hero.facingY], [was.x, was.y, 1, 0]);
      const prey = { x: was.x + 200, y: was.y, life: 9, radius: 12, dead: false, rank: "normal" }, other = { ...prey, x: was.x + 215, y: was.y + 20 }; g.world.enemies.push(prey, other); lead("merc"); assert.ok(Math.hypot(spot.at(-1).x - prey.x, spot.at(-1).y - prey.y) < 70, "上前打附近的怪");
      prey.dead = other.dead = true; a.leadMerc(false); assert.equal(lead("merc"), 0, "關掉就跟原版一樣"); assert.equal(g.frameGuard.run, raw); g.world.merc = undefined;
    }
    // 換地圖與收隊：飛在半空的東西要收掉
    const fly = { sprite: { visible: true, destroyed: false }, dead: false }; W.projectiles.push(fly); g.world.act = 1; g.stepWorld(0.016); assert.equal(fly.dead, true); assert.equal(fly.sprite.visible, false); assert.equal(W.projectiles.length, 0);
    a.destroy(); console.log("✔ 隊友輸出和本人一致的條件、傭兵上前作戰與換地圖清理通過");
  }

  // 4d. 戰鬥設定：好戰跑出去、防禦待在玩家旁邊躲怪、智慧看情況切換；戰鬥中改馬上生效
  {
    const { g, root, proto } = makeGame({ mode: "sc" }), stub = makeStubLoad(); proto.stepWorld = function () {}; const luck = Math.random; let seed = Number(process.env.SEED) || 7; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647; // 巡邏方向固定，測試不看運氣
    Object.assign(g.world, { projectiles: [], rings: [], zones: [], flashes: [], missiles: [], timers: [], corpses: [], pickups: [], kills: 0 });
    const a = actorsLib.createActors({ root, getGame: () => g, gameUrl: "https://example.test/assets/Game-fake.js", readSource: async () => FAKE_NATIVE_SRC, importModule: stub.load });
    g.hero = makeValidHero("amazon", 20, 20000, "multishot", 6); // 主角等級和隊友相近
    assert.equal((await a.assemble([{ cls: "paladin" }], { stance: { paladin: "aggressive" }, damageTaken: 1, reviveSec: 5 })).ok, true);
    const me = g.world.player, one = () => a.status().members[0], run = (sec) => { for (let i = 0; i < sec * 20; i++) { g.world.time += 0.05; g.stepWorld(0.05); } }, gap = () => Math.hypot(one().x, one().y);
    const foe = (x, y, more) => ({ x: me.x + x, y: me.y + y, life: 9, radius: 12, dead: false, rank: "normal", damage: 0, ...more });
    // 420 外的怪：平常不理，好戰會自己跑過去
    g.world.enemies.push(foe(430, 0)); run(5); assert.equal(one().stance, "aggressive"); assert.ok(gap() > 330, "好戰要跑出去打：" + gap());
    a.setStances({ paladin: "defensive" }); run(6); assert.equal(one().mood, "defensive"); assert.ok(gap() < 190, "防禦要回到玩家旁邊：" + gap());
    g.world.enemies.length = 0; g.world.enemies.push(foe(120, 0), foe(130, 30), foe(125, -30)); run(3);
    assert.ok(g.world.enemies.every((e) => Math.hypot(e.x - me.x - one().x, e.y - me.y - one().y) > 125) && gap() < 190, "防禦要離怪遠一點：" + JSON.stringify([one().x, one().y]));
    const p0 = one(); run(1); assert.ok(Math.hypot(one().x - p0.x, one().y - p0.y) < 20, "安全的位置不可一直換");
    // 智慧：沒設定就是智慧；打得贏就上，快死就退，倒過之後先待在玩家身邊
    a.setStances({}); g.world.enemies.length = 0; g.world.enemies.push(foe(430, 0)); run(8); assert.equal(one().stance, "smart"); assert.equal(one().mood, "aggressive"); assert.ok(gap() > 330, "打得贏要上前：" + gap());
    g.world.enemies[0].damage = 60; let fled = false; for (let i = 0; i < 40 && !fled; i++) { g.world.enemies[0].x = me.x + one().x + 20; g.world.enemies[0].y = me.y + one().y; run(0.1); fled = one().mood === "defensive"; } assert.ok(fled && one().down === null, "掉血太快要在倒地前就退"); g.world.enemies[0].damage = 0; run(6); assert.ok(one().down !== null || gap() < 200, "要退回玩家身邊：" + gap());
    g.world.enemies.length = 0; run(1); for (let i = 0; i < 40 && one().down === null; i++) { g.world.enemies[0] = foe(one().x, one().y, { damage: 1e5 }); run(0.1); } g.world.enemies.length = 0; assert.notEqual(one().down, null); run(6); assert.equal(one().down, null); assert.equal(one().mood, "defensive", "剛復活先防禦"); run(130); assert.notEqual(one().mood, "defensive", "過一陣子要再上前");
    // 怪物的 damage 已經含強度倍率 might，不可再乘一次（高層數會變成一碰就死）
    { a.setStances({ paladin: "aggressive" }); run(2); let least = 1; for (let i = 0; i < 20; i++) { g.world.enemies[0] = foe(one().x + 20, one().y, { damage: 4, might: 5000 }); run(0.1); least = Math.min(least, one().life / one().maxLife); } assert.ok(least > 0.8 && least <= 1 && one().down === null, "傷害被多乘一次：" + least); g.world.enemies.length = 0; a.setStances({}); run(30); }
    // 還沒受傷就看得出打不過：近戰先防禦；好戰殘血退回來要養到過半才再出去；換地圖重新判斷
    g.world.enemies.length = 0; g.world.enemies.push(foe(300, 0, { damage: 300 })); run(3); assert.equal(one().mood, "defensive", "幾下就會打死自己的怪不可硬上"); assert.equal(one().life, one().maxLife); g.world.enemies.length = 0; run(30); assert.notEqual(one().mood, "defensive");
    a.setStances({ paladin: "aggressive" }); g.world.enemies.push(foe(430, 0)); run(5); const near0 = gap(); assert.ok(near0 > 330);
    g.world.enemies[0].damage = 40; let low = 1; for (let i = 0; i < 200 && low > 0.2; i++) { g.world.enemies[0].x = me.x + one().x + 20; g.world.enemies[0].y = me.y + one().y; run(0.1); low = one().life / one().maxLife; } g.world.enemies[0].damage = 0; g.world.enemies[0].x = me.x + 430; g.world.enemies[0].y = me.y;
    assert.ok(low <= 0.2 && one().down === null, "low " + low); run(8); assert.ok(one().life / one().maxLife < 0.55 && gap() < 250, "殘血要待在玩家身邊養血：" + JSON.stringify([one().life, gap()])); run(50); assert.ok(gap() > 330, "養好再出去"); a.setStances({}); g.world.enemies.length = 0; run(3);
    // 隔著牆的位置不選
    a.setStances({ paladin: "defensive" }); run(3); const seen = [], x0 = one().x, side = x0 > 0 ? 1 : -1; g.world.walls.clearWay = (_x, _y, x) => { const good = (x - me.x - x0) * side >= 0; seen.push(good); return good; }; g.world.enemies.push(foe(x0 + 15 * side, one().y)); run(3); assert.ok(seen.includes(false) && (one().x - x0) * side >= -5, "牆另一邊不去：" + x0 + "→" + one().x); delete g.world.walls.clearWay; g.world.enemies.length = 0; a.setStances({}); run(3);
    g.hero.level = 60; run(1); assert.equal(one().mood, "defensive", "等級差太多（代練小隻）要待在玩家身邊");
    a.destroy(); Math.random = luck; console.log("✔ 好戰、防禦、智慧三種戰鬥設定通過");
  }

  // 4e. 副手武器：戰嘯快到期才換過去，放完馬上換回主武器；沒放成也會換回；玩家存檔裡的武器組不變
  {
    const { g, root, proto } = makeGame({ mode: "sc" }), stub = makeStubLoad(), ready = {}, ends = { battleOrders: -Infinity }; let fires = true, wearing = [];
    Object.assign(g.world, { projectiles: [], rings: [], zones: [], flashes: [], missiles: [], timers: [], corpses: [], pickups: [] });
    g.save.weaponSets = { paladin: { active: 1, weapon: { id: "cta", name: "戰爭召喚" } }, sorceress: { active: 2, weapon: { id: "main-wand" } } }; const before = JSON.stringify([g.save.weaponSets, g.save.equippedByClass]);
    const src = FAKE_NATIVE_SRC.replace("import{kitOf,", "import{gearCasts,gearPassives,castReady,shoutEnds,kitOf,") + "x.autoSwapSources={...r,sources:gearCasts(gearTotals(r),e=>Object.hasOwn(aj,e),t=>Object.hasOwn(e,t),e=>Object.hasOwn(gearPassives,e))};l=(t,n,r)=>a[t].reduce((t,r)=>n(t,castReady(e,r)??0),r);aj={battleOrders:{kind:`buff`,ends:e=>shoutEnds(e).battleOrders}};";
    const load = async (url) => { const m = await stub.load(url); return url.includes("native-test") ? { ...m, gearCasts: (gear, can) => (can("battleOrders") && gear.weapon?.id === "cta" ? { battleOrders: ["oskill:battleOrders"] } : {}), gearTotals: (x) => x, gearPassives: {}, castReady: (_w, s) => ready[s], shoutEnds: () => ends } : m; };
    proto.stepWorld = function () { if (this === g) return; const id = this.equippedOf(this.hero.kit.id).weapon.id; wearing.push(this.hero.kit.id + ":" + id); if (id === "cta" && fires) { ready["oskill:battleOrders"] = this.world.time + 3; ends.battleOrders = this.world.time + 60; } };
    const a = actorsLib.createActors({ root, getGame: () => g, gameUrl: "https://example.test/assets/Game-fake.js", readSource: async () => src, importModule: load });
    assert.equal((await a.assemble([{ cls: "paladin" }, { cls: "sorceress" }], {})).ok, true);
    const run = (sec) => { wearing = []; for (let i = 0; i < sec * 20; i++) { g.world.time += 0.05; g.stepWorld(0.05); } return wearing.filter((x) => x.startsWith("paladin")).map((x) => x.slice(8)); }, set = () => a.report().members[0].secondSet;
    let seen = run(3); assert.ok(seen.includes("cta"), "要換到副手放戰嘯"); assert.ok(seen.filter((x) => x === "cta").length <= 3, "放完馬上換回：" + seen.filter((x) => x === "cta").length); assert.equal(seen.at(-1), "pala-sword"); assert.deepEqual(set(), { casts: ["battleOrders"], used: 1, inHand: false });
    assert.ok(wearing.filter((x) => x.startsWith("sorc")).every((x) => x === "sorceress:main-wand"), "存檔停在第二組時也用主武器"); assert.equal(a.report().members[1].secondSet, null);
    assert.ok(!run(40).includes("cta"), "戰嘯還在就不換"); assert.ok(run(20).includes("cta"), "快到期再放一次"); assert.equal(set().used, 2);
    fires = false; ends.battleOrders = -Infinity; seen = run(5); const held = seen.filter((x) => x === "cta").length; assert.ok(held > 30 && held < 50 && seen.at(-1) === "pala-sword", "放不出來兩秒就換回，而且先不再試：" + held);
    assert.equal(JSON.stringify([g.save.weaponSets, g.save.equippedByClass]), before, "玩家存檔的武器組不可變"); a.destroy(); console.log("✔ 隊友使用副手武器並換回主武器通過");
  }

  // 4f. 照原版多人：靈氣、戰嘯、靈魂互相照到，弱的不蓋掉強的；經驗與掉寶依人數增加；收隊全部還原
  {
    const { g, root, proto } = makeGame({ mode: "sc" }), stub = makeStubLoad(), auras = new Map(), states = new Map(), drops = []; proto.stepWorld = function () {};
    Object.assign(g.world, { projectiles: [], rings: [], zones: [], flashes: [], missiles: [], timers: [], corpses: [], pickups: [] });
    const own = (W) => { const c = W === g.world ? "hero" : W.player.cls0; return ({ paladin: [["defiance", 20]], amazon: [["defiance", 5]] })[c] || []; }, bag = (W) => { if (!auras.has(W)) auras.set(W, []); return auras.get(W); };
    const state = (W, name) => { const k = states.get(W) || states.set(W, {}).get(W); return k[name] ||= name === "barbarian" ? { buffs: {}, commandUntil: -Infinity } : name === "druid" ? { spirit: null } : { borne: new Map() }; };
    const src = FAKE_NATIVE_SRC.replace("import{kitOf,", "import{gearCasts,gearPassives,castReady,shoutEnds,addAura,dropAura,dropItem,dropKinds,kitOf,") + "aj={battleOrders:{kind:`buff`,ends:e=>shoutEnds(e).battleOrders}};i={caster:{player:t.player,synergy:25}},addAura(e,i),iF.set(e,i);i&&i.id!==r?.id&&(dropAura(e,i),iF.delete(e));n=dropItem(this.world,t.x,t.y+8,{...e?dropKinds.superUnique:dropKinds.champion});";
    // 內容要認得出來：aurasOf 靠 from 的三種字串，skillStates 靠 keys().sort().map
    const kl = new Map([["barbarian", (W) => states.get(W)?.barbarian], ["druid", (W) => states.get(W)?.druid], ["paladin", (W) => states.get(W)?.paladin], ["merc", (W) => states.get(W)?.merc], ["curses", (W) => states.get(W)?.curses]]);
    const aurasOf = (W) => { const out = own(W).map(([id, level]) => ({ id, level, from:`own` })); if (W.none) out.push({ from:`gear` }); for (const s of bag(W)) out.push({ id: s.id, level: s.level, from:`mercenary` }); return out; };
    const extra = { shoutEnds: () => ({}), castReady: () => 0, gearCasts: () => ({}), gearPassives: {}, aurasOf, skillStates: e=>[...kl.keys()].sort().map((t) => [t, kl.get(t)(e)]),
      addAura: (W, s) => { bag(W).push(s); state(W, "paladin"); }, dropAura: (W, s) => auras.set(W, bag(W).filter((x) => x !== s)), dropKinds: { horde: { source: "horde" }, actBoss: { source: "actBoss" } }, dropItem: (_w, _x, _y, o) => drops.push(o) };
    const load = async (url) => { const m = await stub.load(url); return url.includes("native-test") ? { ...m, ...extra, kitOf: (c) => ({ ...m.kitOf(c), skills: { battleOrders: { cast: (W) => state(W, "barbarian") }, oakSage: { cast: (W) => { state(W, "druid").spirit = { kind: "oakSage" }; } } } }) } : m; };
    const make = proto.makePlayer; proto.makePlayer = function (s, cls, ...x) { return Object.assign(make.call(this, s, cls, ...x), { cls0: cls }); };
    let worlds = []; proto.stepWorld = function () { if (this !== g && !worlds.includes(this.world)) worlds.push(this.world); };
    const foe = { x: 300, y: 100, life: 9, radius: 12, dead: false, rank: "normal", xp: 100, damage: 0 }; g.world.enemies.push(foe);
    const a = actorsLib.createActors({ root, getGame: () => g, gameUrl: "https://example.test/assets/Game-fake.js", readSource: async () => src, importModule: load });
    assert.equal((await a.assemble([{ cls: "paladin" }, { cls: "sorceress" }], {})).ok, true); const run = (sec) => { for (let i = 0; i < sec * 20; i++) { g.world.time += 0.05; g.stepWorld(0.05); } };
    run(1); const [P, S] = worlds; assert.deepEqual(bag(g.world).map((s) => [s.id, s.level, s.centre === P.player]), [["defiance", 20, true]], "主角要得到聖騎士的靈氣"); assert.equal(bag(S).length, 1, "其他隊友也要"); assert.equal(bag(P).length, 0, "不可照回自己，也不可轉手別人給的"); run(3); assert.equal(bag(g.world).length, 1, "不可越疊越多");
    const shout = { until: g.world.time + 60, life: 0.35, guard: 0.3, skill: "battleOrders", mod: "warBanner" }; state(P, "barbarian").buffs.orders = shout; run(1); const got = state(g.world, "barbarian").buffs.orders; assert.equal(got.life, 0.35); assert.equal(got.mod, undefined); assert.notEqual(got, shout);
    state(S, "barbarian").buffs.orders = { until: g.world.time + 60, life: 0.1, guard: 0, skill: "battleOrders" }; run(1); assert.equal(state(g.world, "barbarian").buffs.orders, got, "弱的戰嘯不可蓋掉強的");
    state(P, "druid").spirit = { kind: "heartOfWolverine", level: 3 }; run(1); assert.equal(state(g.world, "druid").spirit.kind, "heartOfWolverine"); assert.equal(state(g.world, "druid").spirit.sprite, null, "靈魂只畫一隻");
    assert.equal(foe.xp, 200, "三人：經驗兩倍"); let items = 0; const log = g.world.dropLog, gold = { kind: "gold", value: 100, dead: false }; g.world.pickups.push(gold); for (let i = 0; i < 400; i++) log.push({ source: "actBoss", name: "x", ilvl: 90 }); log.push({ source: "essence", name: "y" }); run(0.1); items = drops.length;
    assert.ok(items > 370 && items < 440, "三人約兩倍掉落：" + items); assert.equal(drops[0].itemLevel, 90); assert.ok(drops.every((d) => d.source === "actBoss"), "精華等特殊掉落不變"); assert.equal(gold.value, 202); run(1); assert.equal(gold.value, 202, "金幣只加一次"); assert.equal(foe.xp, 200);
    assert.deepEqual([a.report().rewards.xp, a.report().rewards.loot], [2, 2.02]);
    { // 怪物易傷：每個場景各記一份，寫回時用自己那份整個蓋掉（遊戲的做法）。合併後同種取最強、不同種相加
      const reg = (W) => { const k = states.get(W) || states.set(W, {}).get(W); return k.curses ||= new Map(); }, write = (e, rec) => { let n = 0; for (const c of rec.curses.values()) n += c.amplify; e.damageTaken = 1 + n; };
      const lay = (W, key, amplify, left) => { const m = reg(W), rec = m.get(foe) || m.set(foe, { curses: new Map() }).get(foe); rec.curses.set(key, { amplify, left }); write(foe, rec); return rec.curses.get(key); };
      lay(g.world, "innerSight", 0.4, 1e9); run(0.2); assert.equal(foe.damageTaken, 1.4, "主角傭兵的內視");
      lay(P, "innerSight", 0.16, 1e9); assert.equal(+foe.damageTaken.toFixed(2), 1.16, "遊戲自己會蓋掉"); run(0.2); assert.equal(foe.damageTaken, 1.4, "弱的不可蓋掉強的");
      const cry = lay(S, "battleCry", 0.2, 2); run(0.2); assert.equal(+foe.damageTaken.toFixed(2), 1.6, "不同種相加");
      const stepWas = proto.stepWorld, seenAt = []; proto.stepWorld = function () { if (this === g) return; seenAt.push(+foe.damageTaken.toFixed(2)); write(foe, reg(this.world).get(foe) || { curses: new Map() }); }; run(0.05); assert.deepEqual(seenAt, [1.6, 1.6], "每名隊友出手時都要看到完整的易傷"); proto.stepWorld = stepWas;
      run(4); assert.ok(!reg(S).get(foe).curses.has("battleCry") && !(cry.left > 0), "沒有人倒數的要自己消失"); assert.equal(foe.damageTaken, 1.4);
      reg(g.world).get(foe).curses.clear(); run(0.2); assert.equal(+foe.damageTaken.toFixed(2), 1.16, "強的消失就換次強的"); lay(g.world, "innerSight", 0.4, 1e9); run(0.2);
      a.dismiss(); assert.equal(foe.damageTaken, 1.4, "收隊後只剩主角自己的"); reg(g.world).clear(); foe.damageTaken = 1;
      worlds = []; assert.equal((await a.assemble([{ cls: "paladin" }, { cls: "sorceress" }], {})).ok, true); run(1);
      // 冰霜暴躁怪的狼獾之心：主人以外的人也要有，等級照傭兵；主人不重複給
      states.get(g.world).merc = { picks: ["heartOfWolverine"], dead: false, body: { standing: true }, stats: { level: 90, skills: [{ id: "maul", d2Level: 20 }] }, player: { x: g.world.player.x, y: g.world.player.y, allSkills: 5 } };
      state(g.world, "druid").spirit = null; run(1); assert.deepEqual([worlds[1]].map((W) => { const x = states.get(W).druid.spirit; return [x.kind, x.d2, x.gear, x.sprite]; }), [["heartOfWolverine", 25, true, null]]); assert.equal(states.get(g.world).druid.spirit, null, "主人已經有了");
      states.get(g.world).merc.dead = true; run(1); assert.equal(states.get(worlds[1]).druid.spirit, null, "傭兵倒地就沒有");
      foe.xp = 200;
    }
    a.dismiss(); assert.equal(bag(g.world).length, 0, "收隊要收回靈氣"); assert.equal(state(g.world, "barbarian").buffs.orders, undefined); assert.equal(state(g.world, "druid").spirit, null); assert.equal(foe.xp, 100); assert.equal(Object.hasOwn(g.world, "dropLog"), false);
    g.hero = { kit: g.kit, level: 20, xp: 0, build: { level: 20, skills: [], history: Array(19).fill("level"), attributes: {} } }; const ownBuff = { until: g.world.time + 100, life: 2, guard: 2, skill: "battleOrders" }; state(g.world, "barbarian").buffs.orders = ownBuff;
    assert.equal((await a.assemble([{ cls: "amazon", self: true }, { cls: "paladin" }])).ok, true); run(1); assert.equal(bag(g.world).length, 2, "分身與其他隊友的靈氣各自保留"); a.dismiss(); assert.equal(state(g.world, "barbarian").buffs.orders, ownBuff, "收隊不可清除主角自己的戰嘯");
    a.destroy(); console.log("✔ 靈氣、戰嘯、靈魂互相影響，經驗與掉寶依人數增加，收隊還原");
  }

  // 4b. 營地找路：繞過牆、走不到就回 null、不穿牆角、時間有上限
  {
    const t = makeGame({ mode: "sc" }), stub = makeStubLoad(), a = actorsLib.createActors({ root: t.root, getGame: () => t.g, gameUrl: "https://example.test/assets/Game-fake.js", readSource: async () => FAKE_NATIVE_SRC, importModule: stub.load });
    const from = { x: 0, y: 0 }, to = { x: 200, y: 0 };
    assert.deepEqual(a.route(() => true, from, to), [to], "沒有牆就直走");
    const wall = (x, y) => !(Math.abs(x - 100) < 12 && y > -160 && y < 160), path = a.route(wall, from, to);
    assert.ok(path?.length >= 2 && path.at(-1).x === 200, JSON.stringify(path)); let p = from;
    for (const q of path) { for (let k = 0; k <= 60; k++) { const x = p.x + (q.x - p.x) * k / 60, y = p.y + (q.y - p.y) * k / 60; assert.ok(!(Math.abs(x - 100) < 9 && y > -157 && y < 157), "路線不可穿牆"); }; p = q; }
    assert.ok(path.length <= 6, "路線要拉直：" + path.length);
    const box = (x, y) => !(Math.max(Math.abs(x - 200), Math.abs(y)) > 60 && Math.max(Math.abs(x - 200), Math.abs(y)) < 80);
    const t0 = performance.now(); assert.equal(a.route(box, from, to), null, "關起來的地方走不到"); assert.equal(a.route((x) => x < 150, from, to), null, "目標在牆裡"); assert.ok(performance.now() - t0 < 400, "找不到路時要很快放棄");
    a.destroy(); console.log("✔ 營地找路（繞牆、不穿牆、走不到就放棄）通過");
  }

  // 5. 專家模式不寫、主角職業不寫、格式不合不寫、線上拒用
  {
    // 專家模式：save.mode === "hc" -> 複本為 "sc"，commit 不寫回
    const hc = makeGame({ mode: "hc" });
    const stubHc = makeStubLoad();
    const aHc = actorsLib.createActors({ root: hc.root, getGame: () => hc.g, gameUrl: "https://example.test/assets/Game-fake.js", readSource: async () => FAKE_NATIVE_SRC, importModule: stubHc.load });
    const rHc = await aHc.assemble([{ cls: "sorceress" }], { xpShare: 1 });
    assert.equal(rHc.ok, true);
    assert.equal(stubHc.seenSaves[0].mode, "sc", "專家模式複本必須反轉為 sc");
    hc.g.gainXp(3000);
    const beforeHc = JSON.stringify(hc.g.save);
    assert.deepEqual(aHc.commit(), [], "專家模式不可寫回");
    assert.equal(JSON.stringify(hc.g.save), beforeHc);
    aHc.destroy();

    // 格式不合不寫回
    const bad = makeGame({ mode: "sc" });
    const stubBad = makeStubLoad({ onSnapshot: () => ({ version: 1, cls: "sorceress", act: 4 }) });
    const aBad = actorsLib.createActors({ root: bad.root, getGame: () => bad.g, gameUrl: "https://example.test/assets/Game-fake.js", readSource: async () => FAKE_NATIVE_SRC, importModule: stubBad.load });
    await aBad.assemble([{ cls: "sorceress" }], { xpShare: 1 });
    bad.g.gainXp(3000);
    const beforeBad = JSON.stringify(bad.g.save);
    assert.deepEqual(aBad.commit(), [], "格式不合不可寫回");
    assert.equal(JSON.stringify(bad.g.save), beforeBad);
    aBad.destroy();

    // paused 狀態 leaveRun 也會自動收隊並還原
    const lv = makeGame({ mode: "sc" });
    const origLeave = lv.g.leaveRun;
    const aLv = actorsLib.createActors({ root: lv.root, getGame: () => lv.g, gameUrl: "https://example.test/assets/Game-fake.js", readSource: async () => FAKE_NATIVE_SRC, importModule: makeStubLoad().load });
    await aLv.assemble([{ cls: "sorceress" }], { xpShare: 0 });
    lv.g.state = "paused";
    lv.g.leaveRun();
    assert.equal(aLv.status(), null, "paused leaveRun 應自動收隊");
    assert.equal(lv.g.leaveRun, origLeave);
    aLv.destroy();

    // 線上模式：roster 為空、assemble 拒絕
    const on = makeGame({ mode: "sc", online: true });
    const aOn = actorsLib.createActors({ root: on.root, getGame: () => on.g, gameUrl: "https://example.test/assets/Game-fake.js", readSource: async () => FAKE_NATIVE_SRC, importModule: makeStubLoad().load });
    assert.deepEqual(aOn.roster(), []);
    assert.equal((await aOn.assemble([{ cls: "sorceress" }])).ok, false);
    aOn.destroy();
    console.log("✔ 專家模式、格式不合、paused 離場、線上拒用通過");
  }

  // 自動地圖標記單元測試（mods/party/automap.js）
  {
    const amLib = new Function(fs.readFileSync(path.join(MODS_ROOT, "mods/party/automap.js"), "utf8") + "\nreturn partyAutomapLib;")();
    const mkEl = (tag) => ({
      tagName: tag, id: "", style: {}, attrs: {}, children: [], parentNode: null, textContent: "",
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
      replaceChildren(...ns) { for (const c of this.children) c.parentNode = null; this.children = []; for (const n of ns) this.appendChild(n); },
      remove() { if (this.parentNode) { this.parentNode.children = this.parentNode.children.filter((x) => x !== this); this.parentNode = null; } },
      querySelectorAll() { return []; },
    });
    const body = mkEl("body");
    const doc = {
      body,
      createElement: (t) => mkEl(t),
      createElementNS: (_ns, t) => mkEl(t),
      getElementById: (id) => { const walk = (n) => { for (const c of n.children || []) { if (c.id === id) return c; const h = walk(c); if (h) return h; } return null; }; return walk(body); },
    };
    const fakeGame = {
      camp: null,
      world: { player: { x: 100, y: 100 } },
      app: { screen: { width: 800, height: 600 } },
      automap: {
        open: true, shown: true, mode: "overlay", scale: 1 / 6, drawScale: 1 / 6,
        view: { visible: true },
        map: { position: { x: 400 - 100 / 6, y: 300 - 100 / 6 }, scale: { x: 1 } },
        render() {},
      },
    };
    const origRender = fakeGame.automap.render;
    let enabled = true, items = [
      { id: "sorceress", kind: "teammate", name: "魔法使", x: 160, y: 100 },
      { id: "paladin", kind: "teammate-down", name: "聖騎士", x: 220, y: 100 },
      { id: "merc:player", kind: "merc", name: "不該顯示", x: 140, y: 130 },
      { id: "far", kind: "teammate", name: "遠方", x: 99999, y: 99999 },
    ];
    const overlay = amLib.createOverlay(
      { raw: () => fakeGame, wrap: hooks.wrapMethod, document: doc, now: () => 500 },
      { isEnabled: () => enabled, getItems: () => items }
    );
    assert.equal(overlay.ensureHook(), true);
    const rep = overlay.refresh(true);
    assert.equal(rep.active, true);
    assert.equal(rep.count, 3, "超出地圖範圍的遠方隊友不可畫");
    const sorc = rep.markers.find((m) => m.id === "sorceress");
    const pala = rep.markers.find((m) => m.id === "paladin");
    const merc = rep.markers.find((m) => m.id === "merc:player");
    assert.equal(sorc.color, "#00ff00");
    assert.equal(sorc.name, "魔法使");
    assert.equal(sorc.sx, 410);
    assert.equal(pala.color, "#ff5555");
    assert.equal(merc.name, "", "傭兵不可顯示名字");
    assert.ok(merc.size < sorc.size, "傭兵十字應比隊友小");
    assert.notEqual(merc.color, sorc.color);

    // 停用開關立即清空隱藏
    enabled = false;
    overlay.refresh(true);
    assert.equal(doc.getElementById("d2-automap-party-layer").style.display, "none");
    assert.equal(doc.getElementById("d2-automap-party-layer").getAttribute("data-count"), "0");

    // 銷毀：移除 DOM 並還原 automap.render
    overlay.destroy();
    assert.equal(doc.getElementById("d2-automap-party-layer"), null);
    assert.equal(fakeGame.automap.render, origRender);
    console.log("✔ 隊伍自動地圖標記測試通過");
  }

  finished = true;
  console.log("mod-actors：全部檢查通過");
})().catch((e) => { console.error(e); process.exit(1); });
