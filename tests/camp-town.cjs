// 更換營地 mod 純 Node 測試（使用假遊戲與假 fetch，不啟動遊戲）：node tests/camp-town.cjs
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const MODS_ROOT = path.resolve(__dirname, "..");
const TOOLKIT_DIR = [process.env.D2_TOOLKIT, "../D2倖存者", "../d2-int"].filter(Boolean)
  .map((dir) => path.resolve(MODS_ROOT, dir))
  .find((dir) => fs.existsSync(path.join(dir, "helper/mods.js")));
if (!TOOLKIT_DIR) { console.log("找不到工具包的 helper/mods.js，略過測試（用 D2_TOOLKIT 指定）"); process.exit(0); }

const modsLib = require(path.join(TOOLKIT_DIR, "helper/mods.js"));
const hooksKit = require(path.join(TOOLKIT_DIR, "helper/hooks.js"));
const { bundle } = require("../tools/bundle.cjs");

const CAMP_DIR = path.join(MODS_ROOT, "mods/camp-town");
const readJson = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const campManifest = readJson(path.join(CAMP_DIR, "mod.json"));
const campSource = bundle(path.join(CAMP_DIR, "main.js"));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, timeoutMs = 4000, stepMs = 15) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (fn()) return true;
    await sleep(stepMs);
  }
  return false;
}

class FakeRectangle {
  constructor(x, y, width, height) { this.x = x; this.y = y; this.width = width; this.height = height; }
}
class FakeTexture {
  constructor({ source, frame }) { this.source = source; this.frame = frame; }
}

function makeBlockedBase64(width, height, blockFn) {
  const sw = width * 5, sh = height * 5;
  const bytes = new Uint8Array(Math.ceil((sw * sh) / 8));
  for (let sy = 0; sy < sh; sy++) {
    for (let sx = 0; sx < sw; sx++) {
      if (blockFn && blockFn(sx, sy)) {
        const bit = sy * sw + sx;
        bytes[bit >> 3] |= 1 << (bit & 7);
      }
    }
  }
  return Buffer.from(bytes).toString("base64");
}

function makeOrigArt() {
  const pageSrc = { id: "act1-page" };
  const makeLook = (tag, hasGlow = false) => ({
    tag,
    frames: [new FakeTexture({ source: pageSrc, frame: new FakeRectangle(0, 0, 32, 32) })],
    anchorX: 0.5,
    anchorY: 0.8,
    fps: 10,
    glow: hasGlow ? {
      tag: tag + "-glow",
      frames: [new FakeTexture({ source: pageSrc, frame: new FakeRectangle(32, 0, 32, 32) })],
      anchorX: 0.5,
      anchorY: 0.9,
      fps: 10,
      glow: null,
    } : null,
  });
  return {
    manifest: {
      gap: 2,
      file: "Act1/Town/TownE1.ds1",
      width: 10,
      height: 10,
      pages: ["town/camp-0.png"],
      sheets: [{ page: 0, x: 0, y: 0, frameWidth: 32, frameHeight: 32, frames: 1, columns: 1, originX: 16, originY: 16, fps: 0 }],
      pieces: [],
      blocked: makeBlockedBase64(10, 10, () => false),
      objects: [
        { kind: "stash", sheet: 0, x: 100, y: 100 },
        { kind: "waypoint", sheet: 1, x: 200, y: 200 },
        { kind: "bonfire", sheet: 2, x: 300, y: 300 },
      ],
      npcs: [
        { id: "charsi", name: "Charsi", x: 10, y: 10, NU: { file: "town/charsi-NU.png" } },
        { id: "akara", name: "Akara", x: 20, y: 20, NU: { file: "town/akara-NU.png" } },
        { id: "kashya", name: "Kashya", x: 30, y: 30, NU: { file: "town/kashya-NU.png" } },
        { id: "gheed", name: "Gheed", x: 40, y: 40, NU: { file: "town/gheed-NU.png" } },
        { id: "warriv1", name: "Warriv", x: 50, y: 50, NU: { file: "town/warriv1-NU.png" } },
      ],
      waypoint: { background: "ui/wp.png", tabs: [], icons: [] },
      questLog: { tabs: ["a"] },
      questAlert: { fps: 12 },
      ladder: { url: "x" },
      voices: { "charsi.greeting": { file: "v/c.wav" } },
      animalSounds: { cow: { file: "s/cow.wav" } },
      yard: { cells: [[1, 1]], open: [[2, 2]] },
      board: { x: 1, y: 2 },
      graves: [0, 1, 2],
    },
    map: { width: 10, height: 10, blocked: new Uint8Array(Math.ceil(2500 / 8)) },
    grid: { width: 10, height: 10, blocked: new Uint8Array(Math.ceil(2500 / 8)) },
    looks: [makeLook("act1-stash"), makeLook("act1-waypoint", true), makeLook("act1-bonfire")],
    npcs: new Map([
      ["charsi", { tag: "act1-charsi" }],
      ["akara", { tag: "act1-akara" }],
      ["kashya", { tag: "act1-kashya" }],
      ["gheed", { tag: "act1-gheed" }],
      ["warriv1", { tag: "act1-warriv1" }],
    ]),
    animals: new Map([["cow", { tag: "cow" }]]),
    cain: { tag: "cain-look" },
    wanderer: { NU: { tag: "w-nu" }, WL: { tag: "w-wl" } },
    alert: { tag: "alert" },
  };
}

function makeFakeBundleEnv(origArt) {
  const calls = {
    music: [],
    area: [],
    sfx: [],
    layCamp: [],
    openTown: [],
    charsiMenu: [],
    weatherRender: [],
    hudUpdate: [],
    groundSetArea: [],
    setTree: [],
    veilDown: 0,
    veilUp: 0,
    notices: [],
    fetches: [],
    npcAnim: [],
  };

  const cainObj = { id: "cain2", name: "Deckard Cain", x: 1520, y: 1920 };
  const wandererObj = { id: "darkwanderer", name: "Dark Wanderer", x: 1072, y: 2032, facing: { x: 1, y: -1 }, walk: { x: 1, y: -1 }, leave: { x: -2, y: -1 } };

  const fakeGameSrc = [
    `import{Da as uu,Rr as Od,zr as $m,Zr as hf,Or as pd,Ar as Xl}from"./report-FAKE.js";`,
    `import{om as ws,z_ as _l,R_ as Xn,L_ as R}from"./itemArt-FAKE.js";`,
    `import{t as X}from"./d2url-FAKE.js";`,
    `function oP(){fetch(X(\`town.json\`));let c=s.map(e=>ws(t.npcs.find(t=>t.id===e).NU));let m={blocked:$m(t.blocked)};return{grid:O()?qu(Od(m,t.file),t.yard?.open):Od(m,t.file)};}`,
    `class V{canWalk=(e,t)=>hf(this.grid,e,t)}`,
  ].join("\n");

  const fakeReportSrc = [
    `async function kc(e){return await Oc.get(e),$t.load(e)}`,
    `var n_={id:\`cain2\`,name:\`Deckard Cain\`,x:1520,y:1920},r_={id:\`darkwanderer\`,name:\`Dark Wanderer\`,x:1072,y:2032,facing:{x:1,y:-1},walk:{x:1,y:-1},leave:{x:-2,y:-1}};`,
    `export{kc as Da,n_ as Or,r_ as Ar,mk as Rr,db as zr,cw as Zr};`,
  ].join("\n");

  const fakeItemArtSrc = [
    `function fn(e){e!==Wt&&(Yt=null),Wt=e,x&&Pn(),e===\`town\`?pn(\`Rogue Encampment\`,0):(!e||e===\`title\`)&&pn(null)}`,
    `function S(e,t={}){try{on(e,t)}catch(t){console.warn(\`Couldn't play \${e}\`,t)}}`,
    `function nn(e){Object.assign(bt,e)}function hte(e){return{[\`\${e}.hit\`]:{max:1}}}`,
    `export{fn as z_,pn as R_,S as L_,om as om,nn as y_};`,
  ].join("\n");

  const reportMod = {
    Da: async (url) => ({ source: { url } }),
    Or: cainObj,
    Ar: wandererObj,
    Rr: (m, file) => ({ ...m, file, builtByMakeGrid: true }),
    zr: (b64) => Uint8Array.from(Buffer.from(b64, "base64")),
    Zr: (grid, x, y) => {
      if (!grid?.blocked) return false;
      const sx = Math.floor(((x / 80 + y / 40) / 2 + 0.5) * 5);
      const sy = Math.floor(((y / 40 - x / 80) / 2 + 0.5) * 5);
      const w = grid.width * 5, h = grid.height * 5;
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) return false;
      const bit = sy * w + sx;
      return (grid.blocked[bit >> 3] & (1 << (bit & 7))) === 0;
    },
  };
  const sfxRules = {};
  const itemArtMod = {
    z_: (name) => calls.music.push(name),
    R_: (area, actIdx) => calls.area.push([area, actIdx]),
    L_: (sfx) => { if (sfxRules[sfx]?.max !== 0) calls.sfx.push(sfx); },
    y_: (rules) => Object.assign(sfxRules, rules),
    om: async (nu) => { calls.npcAnim.push(nu); return { tag: "smith-" + nu.file, frames: [] }; },
  };

  let indexResponse = () => ({ status: 404, ok: false, json: async () => ({}) });
  const townJson = {
    gap: 2,
    file: "Act2/Town/LutE.ds1",
    width: 10,
    height: 10,
    pages: ["d2tk-towns/v1/act2/camp-0.png"],
    sheets: [{ page: 0, x: 0, y: 0, frameWidth: 80, frameHeight: 40, frames: 1, columns: 1, originX: 40, originY: 20, fps: 0 }],
    pieces: [{ layer: "floor", x: 0, y: 0, sheet: 0 }],
    // 子格 (2, 2)（對應世界座標 (0, 0)）設為阻擋，(400, 300) -> (33, 8) 可走
    blocked: makeBlockedBase64(10, 10, (sx, sy) => sx === 2 && sy === 2),
    objects: [
      { kind: "waypoint", sheet: { from: "act1" }, x: 400, y: 300 },
      { kind: "stash", sheet: { from: "act1" }, x: 350, y: 320 },
      { kind: "bonfire", sheet: { from: "act1" }, x: 380, y: 360 },
    ],
    npcs: [],
  };

  const fetchFn = async (url) => {
    const r = await answer(url);
    return r.json && !r.text ? { ...r, text: async () => JSON.stringify(await r.json()) } : r;
  };
  const answer = async (url) => {
    calls.fetches.push(String(url));
    const s = String(url);
    if (s.endsWith("/report-FAKE.js")) return { status: 200, ok: true, text: async () => fakeReportSrc };
    if (s.endsWith("/itemArt-FAKE.js")) return { status: 200, ok: true, text: async () => fakeItemArtSrc };
    if (s.endsWith("/d2tk-towns/index.json")) return indexResponse();
    if (s.endsWith("/d2tk-towns/v1/act2/town.json")) return { status: 200, ok: true, text: async () => JSON.stringify(townJson) };
    if (s.endsWith("/d2/npcs.json")) {
      return {
        status: 200, ok: true,
        text: async () => JSON.stringify({
          fara: { NU: { file: "sprites/npcs/fara-NU.png", directions: 8, framesPerDirection: 12, frameWidth: 42, frameHeight: 78, originX: 21, originY: 70, fps: 7.8 } },
          hratli: { NU: { file: "sprites/npcs/hratli-NU.png" } },
          halbu: { NU: { file: "sprites/npcs/halbu-NU.png" } },
          larzuk: { NU: { file: "sprites/npcs/larzuk-NU.png" } },
        }),
      };
    }
    return { status: 404, ok: false, json: async () => ({}) };
  };

  const origWeatherRender = function (opts) { calls.weatherRender.push(opts); };
  const origHudUpdate = function (opts) { calls.hudUpdate.push(opts); };
  const origLayCamp = function (art, pos, quiet) {
    calls.layCamp.push({ art, pos, quiet, cain: { x: cainObj.x, y: cainObj.y }, wanderer: { x: wandererObj.x, y: wandererObj.y } });
    if (this._throwOnLay) { this._throwOnLay = false; throw new Error("boom in layCamp"); }
    this.camp = {
      art,
      talkTo: null,
      view: { setTree: (t) => calls.setTree.push({ x: t.x, y: t.y }), canWalk: () => true, grid: art.grid, stash: null, waypoint: null, npcs: [] },
    };
    this.christmasTree = { x: 1936, y: 1960 };
    return true;
  };
  const origOpenTown = function (trade) {
    calls.openTown.push(trade);
    calls.music.push("town"); // 模擬原版 openTown 切回 town 音樂
  };
  const origCharsiMenu = function (id) { calls.charsiMenu.push(id); itemArtMod.L_(id + ".greeting"); };

  const game = {
    state: "camp",
    save: { mode: "sc", gold: 12345, items: ["keep"] },
    swapping: false,
    trade: null,
    walkTarget: null,
    christmasTree: { x: 1936, y: 1960 },
    lighting: { setting: { ambient: 14079702, glow: 0.3, player: 0.15 } },
    ground: { setArea: (a) => calls.groundSetArea.push(a) },
    veil: {
      down: async () => { calls.veilDown++; },
      up: async () => { calls.veilUp++; },
    },
    weather: { render: origWeatherRender },
    hud: { skillsOpen: false, questLogOpen: false, campPanelOpen: false, update: origHudUpdate },
    camp: {
      art: origArt,
      talkTo: null,
      view: { setTree: (t) => calls.setTree.push({ x: t.x, y: t.y }), canWalk: () => true, grid: origArt.grid, stash: null, waypoint: null, npcs: [] },
    },
    layCamp: origLayCamp,
    openTown: origOpenTown,
    charsiMenu: origCharsiMenu,
  };

  const makeEl = () => {
    const el = {
      style: {},
      children: [],
      textContent: "",
      firstChild: null,
      appendChild(c) { this.children.push(c); if (!this.firstChild) this.firstChild = c; },
      removeChild(c) { this.children = this.children.filter((x) => x !== c); this.firstChild = this.children[0] || null; },
      remove() {},
      attachShadow() { return this; },
    };
    return el;
  };
  const fakeDoc = {
    createElement: () => makeEl(),
    body: makeEl(),
  };

  const root = {
    document: fakeDoc,
    __d2hooksKit: hooksKit,
    __d2uiLang: "zh-TW",
    __d2emitLog: (_s, _c, type, msg) => { if (type === "mods.warn" || type === "mods.error") calls.notices.push(msg); },
    performance: { now: () => Date.now() },
    fetch: fetchFn,
  };

  const loader = modsLib.createModLoader({
    root,
    getGame: () => game,
    gameBuild: "20261224.1",
    gameUrl: "https://example.local/assets/Game-FAKE.js",
    readSource: async () => fakeGameSrc,
    importModule: async (u) => {
      if (u.includes("report-FAKE.js")) return reportMod;
      if (u.includes("itemArt-FAKE.js")) return itemArtMod;
      throw new Error("unexpected import " + u);
    },
    manualLoop: true,
    tickMs: 0,
  });

  // 攔截 notice 呼叫：直接觀察 ui 層 DOM 變化（避免依賴內部實作）
  const noticeLog = [];
  const origSetBodyAppend = fakeDoc.body.appendChild.bind(fakeDoc.body);
  fakeDoc.body.appendChild = (el) => {
    origSetBodyAppend(el);
    const snap = () => {
      const text = el.children.map((c) => c.textContent).join("\n");
      if (text && noticeLog[noticeLog.length - 1] !== text) noticeLog.push(text);
    };
    snap();
    const origAppend = el.appendChild.bind(el);
    el.appendChild = (c) => { origAppend(c); snap(); };
  };

  return {
    game, root, loader, calls, cainObj, wandererObj, noticeLog,
    origRefs: { origLayCamp, origOpenTown, origCharsiMenu, origWeatherRender, origHudUpdate },
    setIndex: (fn) => { indexResponse = fn; },
    readyIndex: () => ({
      status: 200,
      ok: true,
      json: async () => ({
        version: 1,
        key: "v1",
        state: "ready",
        towns: {
          "2": {
            dir: "act2",
            name: { zh: "魯高因", en: "Lut Gholein" },
            width: 10,
            height: 10,
            waypoint: { x: 400, y: 300 },
            stash: { x: 350, y: 320 },
            bonfire: { x: 380, y: 360 },
            spots: {
              charsi: { x: 210, y: 210 },
              akara: { x: 220, y: 220 },
              kashya: { x: 230, y: 230 },
              gheed: { x: 240, y: 240 },
              warriv1: { x: 250, y: 250 },
              cain: { x: 512, y: 612 },
              wanderer: { x: 612, y: 712 },
              tree: { x: 777, y: 888 },
            },
          },
        },
        failed: {},
      }),
    }),
  };
}

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test("mod.json 通過 validateManifest，多語與 guide 規格齊全，不與其他 mod 衝突", () => {
  const v = modsLib.validateManifest(campManifest, "20261224.1");
  assert.equal(v.ok, true, v.errors.join("; "));
  assert.equal(campManifest.id, "community.camp-town");
  assert.equal(campManifest.names["zh-TW"], "更換營地");
  assert.equal(campManifest.names.en, "Town Camp");
  assert.equal(campManifest.names["zh-CN"], campManifest.names["zh-TW"]);
  assert.deepEqual(campManifest.guide["zh-CN"], campManifest.guide["zh-TW"]);
  for (const lang of ["zh-TW", "zh-CN", "ja", "ko", "en"]) {
    assert.ok(campManifest.names[lang], `缺少 names.${lang}`);
    assert.ok(campManifest.descriptions[lang], `缺少 descriptions.${lang}`);
    const lines = campManifest.guide[lang];
    assert.ok(Array.isArray(lines) && lines.length >= 1 && lines.length <= 12, `guide.${lang} 行數無效`);
    for (const line of lines) assert.ok([...line].length <= 200, `guide.${lang} 超過 200 字`);
  }
  const others = ["party", "daily-quests"]
    .map((dir) => path.join(MODS_ROOT, "mods", dir, "mod.json"))
    .filter((f) => fs.existsSync(f))
    .map((f) => ({ manifest: readJson(f) }));
  const conflicts = modsLib.detectConflicts([{ manifest: campManifest }, ...others]);
  assert.deepEqual(conflicts, []);
});

test("真實遊戲檔檢查所有固定寫法都找得到", () => {
  const bundleDir = path.join(TOOLKIT_DIR, "game-bundles/20261224.1/assets");
  if (!fs.existsSync(bundleDir)) { console.log("  （略過：找不到 game-bundles/20261224.1/assets）"); return; }
  const files = fs.readdirSync(bundleDir);
  const gameFile = files.find((f) => /^Game-[^.]+\.js$/.test(f));
  const reportFile = files.find((f) => /^report-[^.]+\.js$/.test(f));
  const itemArtFile = files.find((f) => /^itemArt-[^.]+\.js$/.test(f));
  assert.ok(gameFile && reportFile && itemArtFile, "找不到遊戲 bundle 檔案");
  const gameText = fs.readFileSync(path.join(bundleDir, gameFile), "utf8");
  const reportText = fs.readFileSync(path.join(bundleDir, reportFile), "utf8");
  const itemArtText = fs.readFileSync(path.join(bundleDir, itemArtFile), "utf8");

  const exportsOf = (src) => {
    const map = new Map();
    for (const m of src.matchAll(/export\{([^}]*)\}/g)) {
      for (const part of m[1].split(",")) {
        const [local, as] = part.trim().split(/\s+as\s+/);
        if (local) map.set(local, as || local);
      }
    }
    return map;
  };
  const rExp = exportsOf(reportText);
  const iExp = exportsOf(itemArtText);

  const checks = [
    ["assetsLoad", /async function ([\w$]+)\(e\)\{return await [\w$]+\.get\(e\),[\w$]+\.load\(e\)\}/.exec(reportText), rExp],
    ["cain", /([\w$]+)=\{id:`cain2`,name:`Deckard Cain`,x:-?\d+,y:-?\d+\}/.exec(reportText), rExp],
    ["wanderer", /([\w$]+)=\{id:`darkwanderer`,[^}]*x:-?\d+,y:-?\d+/.exec(reportText), rExp],
    ["musicPair", /function ([\w$]+)\(e\)\{e!==[\w$]+&&\([\w$]+=null\),[\w$]+=e,[\w$]+&&[\w$]+\(\),e===`town`\?([\w$]+)\(`Rogue Encampment`,0\)/.exec(itemArtText), iExp],
    ["sfxRules", /function ([\w$]+)\(e\)\{Object\.assign\(([\w$]+),e\)\}function [\w$]+\(e\)\{return\{\[`\$\{e\}\.hit`\]/.exec(itemArtText), iExp],
    ["playSfx", /function ([\w$]+)\(e,t=\{\}\)\{try\{[\w$]+\(e,t\)\}catch\(t\)\{console\.warn\(`Couldn't play /.exec(itemArtText), iExp],
  ];
  for (const [name, match, map] of checks) {
    assert.ok(match && match[1], `固定寫法找不到：${name}`);
    assert.ok(map.get(match[1]), `${name} 未匯出（${match[1]}）`);
    if (name === "musicPair") assert.ok(map.get(match[2]), "areaFn 未匯出");
  }
  for (const [name, re] of [
    ["npcAnimCall", /([\w$]+)\(t\.npcs\.find\(t=>t\.id===e\)\.NU\)/],
    ["makeGridCall", /grid:[\w$]+\(\)\?[\w$]+\(([\w$]+)\(m,t\.file\)/],
    ["decodeBlockedCall", /blocked:([\w$]+)\(t\.blocked\)/],
    ["canWalkCall", /canWalk=\(e,t\)=>([\w$]+)\(this\.grid,e,t\)/],
  ]) {
    assert.ok(re.exec(gameText)?.[1], `Game 固定寫法找不到：${name}`);
  }
});

test("building → ready 自動換上，manifest／物件圖／NPC／後補正／包裝／finally 還原／停用還原皆正確", async () => {
  const origArt = makeOrigArt();
  const env = makeFakeBundleEnv(origArt);
  const saveBefore = JSON.parse(JSON.stringify(env.game.save));
  let callsToIndex = 0;
  env.setIndex(() => {
    callsToIndex++;
    if (callsToIndex === 1) return { status: 200, ok: true, json: async () => ({ state: "building", progress: 42 }) };
    return env.readyIndex();
  });

  const res = env.loader.load([{ manifest: campManifest, source: campSource, settings: { town: "2", weather: true, music: true } }]);
  assert.equal(res.ok, true, JSON.stringify(res.rejected));
  // onCamp / onCampTick 不可同步呼叫 layCamp
  assert.equal(env.calls.layCamp.length, 0);
  env.loader.pump();
  assert.equal(env.calls.layCamp.length, 0);

  // 等待 building 狀態第一次完成（仍維持原營地）
  assert.ok(await waitFor(() => env.loader.read().mods[0]?.state?.indexState === "building"));
  assert.equal(env.game.camp.art, origArt);
  assert.equal(env.calls.layCamp.length, 0);

  // 等 2.5 秒重試拿到 ready 並自動換上
  assert.ok(await waitFor(() => env.game.camp.art !== origArt, 4000));
  const newArt = env.game.camp.art;
  const m = newArt.manifest;

  // manifest 組合正確：保留功能欄位、刪除 yard/board/graves
  assert.deepEqual(m.waypoint, origArt.manifest.waypoint);
  assert.deepEqual(m.questLog, origArt.manifest.questLog);
  assert.deepEqual(m.questAlert, origArt.manifest.questAlert);
  assert.deepEqual(m.ladder, origArt.manifest.ladder);
  assert.deepEqual(m.voices, origArt.manifest.voices);
  assert.deepEqual(m.animalSounds, origArt.manifest.animalSounds);
  assert.equal("yard" in m, false);
  assert.equal("board" in m, false);
  assert.equal("graves" in m, false);
  assert.equal(m.file, "Act2/Town/LutE.ds1");

  // 物件圖（waypoint/stash/bonfire）取自原營地
  const wpObj = m.objects.find((o) => o.kind === "waypoint");
  const stObj = m.objects.find((o) => o.kind === "stash");
  const bfObj = m.objects.find((o) => o.kind === "bonfire");
  assert.equal(newArt.looks[wpObj.sheet], origArt.looks[1]);
  assert.equal(newArt.looks[wpObj.sheet].glow, origArt.looks[1].glow);
  assert.equal(newArt.looks[stObj.sheet], origArt.looks[0]);
  assert.equal(newArt.looks[bfObj.sheet], origArt.looks[2]);

  // NPC id 齊全；charsi 換成法拉外觀與名字但保留 id
  assert.deepEqual(m.npcs.map((n) => n.id), ["charsi", "akara", "kashya", "gheed", "warriv1"]);
  assert.equal(m.npcs.find((n) => n.id === "charsi").name, "法拉");
  assert.equal(newArt.npcs.get("charsi").tag, "smith-sprites/npcs/fara-NU.png");
  assert.equal(m.npcs.find((n) => n.id === "akara").name, "Akara");
  assert.equal(newArt.npcs.get("akara"), origArt.npcs.get("akara"));
  assert.equal(m.npcs.find((n) => n.id === "gheed").x, 240);

  // layCamp 內有套用凱恩／流浪者座標，呼叫結束後已還原
  assert.deepEqual(env.calls.layCamp[0].cain, { x: 512, y: 612 });
  assert.deepEqual(env.calls.layCamp[0].wanderer, { x: 612, y: 712 });
  assert.deepEqual({ x: env.cainObj.x, y: env.cainObj.y }, { x: 1520, y: 1920 });
  assert.deepEqual({ x: env.wandererObj.x, y: env.wandererObj.y }, { x: 1072, y: 2032 });

  // 後補正：聖誕樹、地面、環境光、音樂
  assert.deepEqual(env.calls.setTree[env.calls.setTree.length - 1], { x: 777, y: 888 });
  assert.equal(env.calls.groundSetArea[env.calls.groundSetArea.length - 1], "rocky-waste");
  assert.equal(env.game.lighting.setting.ambient, 14605010);
  assert.equal(env.calls.music[env.calls.music.length - 1], "act2");
  assert.deepEqual(env.calls.area[env.calls.area.length - 1], ["Lut Gholein", 1]);

  // pos 不可走（(0,0) -> 子格 (2,2)）改傳 null；可走時保留
  env.game.layCamp(origArt, { x: 0, y: 0 }, true);
  assert.equal(env.calls.layCamp[env.calls.layCamp.length - 1].pos, null);
  env.game.layCamp(origArt, { x: 400, y: 300 }, true);
  assert.deepEqual(env.calls.layCamp[env.calls.layCamp.length - 1].pos, { x: 400, y: 300 });

  // layCamp 拋錯時，凱恩與流浪者座標仍在 finally 還原
  env.game._throwOnLay = true;
  assert.throws(() => env.game.layCamp(origArt, null, true), /boom in layCamp/);
  assert.deepEqual({ x: env.cainObj.x, y: env.cainObj.y }, { x: 1520, y: 1920 });
  assert.deepEqual({ x: env.wandererObj.x, y: env.wandererObj.y }, { x: 1072, y: 2032 });

  // openTown：換鐵匠 keeper，開關商店後補回音樂
  let backCalled = false;
  env.game.openTown({ only: "store", back: () => { backCalled = true; } });
  const lastTrade = env.calls.openTown[env.calls.openTown.length - 1];
  assert.deepEqual(lastTrade.keeper, { name: "法拉", greeting: "fara.greeting", farewell: "fara.farewell" });
  assert.equal(env.calls.music[env.calls.music.length - 1], "act2");
  env.calls.music.length = 0;
  lastTrade.back();
  assert.equal(backCalled, true);
  assert.equal(env.calls.music[env.calls.music.length - 1], "act2");

  // charsiMenu 補播法拉招呼語音
  env.game.charsiMenu("charsi");
  assert.deepEqual(env.calls.sfx, ["fara.greeting"], "恰西那一句不能一起播");

  // weather.render 與 hud.update
  env.game.weather.render({ place: { area: "Rogue Encampment", act: 0, christmas: false } });
  assert.equal(env.calls.weatherRender[0].place.area, "Lut Gholein");
  assert.equal(env.calls.weatherRender[0].place.act, 1);
  env.game.hud.update({ area: "Rogue Encampment" });
  assert.equal(env.calls.hudUpdate[0].area, "魯高因");

  // 確認執行期沒有任何 mod 錯誤
  assert.equal(env.loader.read().mods[0].errors, 0);

  // 停用：所有包裝還原並重鋪回原營地，且存檔完全沒動
  env.loader.unloadAll("test");
  assert.equal(env.game.camp.art, origArt);
  assert.equal(env.game.layCamp, env.origRefs.origLayCamp);
  assert.equal(env.game.openTown, env.origRefs.origOpenTown);
  assert.equal(env.game.charsiMenu, env.origRefs.origCharsiMenu);
  assert.equal(env.game.weather.render, env.origRefs.origWeatherRender);
  assert.equal(env.game.hud.update, env.origRefs.origHudUpdate);
  assert.deepEqual(env.game.save, saveBefore);
});

test("failed 與 404 維持原營地、通知不洗版、不重複輪詢", async () => {
  for (const mode of ["404", "failed"]) {
    const origArt = makeOrigArt();
    const env = makeFakeBundleEnv(origArt);
    env.setIndex(() => mode === "404"
      ? { status: 404, ok: false, json: async () => ({}) }
      : { status: 200, ok: true, json: async () => ({ state: "failed", reason: "no d2r" }) });
    env.loader.load([{ manifest: campManifest, source: campSource, settings: { town: "2" } }]);
    await waitFor(() => env.noticeLog.length > 0, 1000);
    const fetchesAfterFirst = env.calls.fetches.length;
    const noticesAfterFirst = env.noticeLog.length;
    env.loader.pump(); env.loader.pump(); env.loader.pump();
    await sleep(60);
    assert.equal(env.game.camp.art, origArt);
    assert.equal(env.calls.layCamp.length, 0);
    assert.equal(env.calls.fetches.length, fetchesAfterFirst, `${mode} 不應重複請求`);
    assert.equal(env.noticeLog.length, noticesAfterFirst, `${mode} 通知不應洗版`);
    env.loader.unloadAll("test");
  }
});

test("專家模式一律用原營地", async () => {
  const origArt = makeOrigArt();
  const env = makeFakeBundleEnv(origArt);
  env.game.save.mode = "hc";
  env.setIndex(() => env.readyIndex());
  env.loader.load([{ manifest: campManifest, source: campSource, settings: { town: "2" } }]);
  env.loader.pump();
  await sleep(60);
  assert.equal(env.game.camp.art, origArt);
  assert.equal(env.calls.layCamp.length, 0);
  assert.equal(env.calls.fetches.filter((u) => u.includes("d2tk-towns")).length, 0);
  env.loader.unloadAll("test");
});

test("切換時機的各種禁止條件都會擋住重鋪", async () => {
  const cases = [
    ["state !== camp", (g) => { g.state = "town"; }, (g) => { g.state = "camp"; }],
    ["swapping", (g) => { g.swapping = true; }, (g) => { g.swapping = false; }],
    ["trade open", (g) => { g.trade = { only: "stash" }; }, (g) => { g.trade = null; }],
    ["walkTarget", (g) => { g.walkTarget = { x: 1, y: 1 }; }, (g) => { g.walkTarget = null; }],
    ["camp.talkTo", (g) => { g.camp.talkTo = "charsi"; }, (g) => { g.camp.talkTo = null; }],
    ["skillsOpen", (g) => { g.hud.skillsOpen = true; }, (g) => { g.hud.skillsOpen = false; }],
    ["questLogOpen", (g) => { g.hud.questLogOpen = true; }, (g) => { g.hud.questLogOpen = false; }],
    ["campPanelOpen", (g) => { g.hud.campPanelOpen = true; }, (g) => { g.hud.campPanelOpen = false; }],
    ["cursorItem", (g) => { g.cursorItem = { id: 1 }; }, (g) => { g.cursorItem = null; }],
    ["holdingItem", (g) => { g.holdingItem = { id: 1 }; }, (g) => { g.holdingItem = null; }],
    ["dragging", (g) => { g.dragging = true; }, (g) => { g.dragging = false; }],
  ];
  for (const [label, block, unblock] of cases) {
    const origArt = makeOrigArt();
    const env = makeFakeBundleEnv(origArt);
    env.setIndex(() => env.readyIndex());
    block(env.game);
    env.loader.load([{ manifest: campManifest, source: campSource, settings: { town: "2" } }]);
    await waitFor(() => env.loader.read().mods[0]?.state?.cachedTowns?.length === 1, 1000);
    env.loader.pump();
    await sleep(30);
    assert.equal(env.game.camp.art, origArt, `${label} 應擋住重鋪`);
    assert.equal(env.calls.layCamp.length, 0, `${label} 不應呼叫 layCamp`);

    // 解除禁止條件後會正常換上
    unblock(env.game);
    env.loader.pump();
    assert.ok(await waitFor(() => env.game.camp.art !== origArt, 1000), `${label} 解除後應自動換上`);
    env.loader.unloadAll("test");
  }
});

test("不在營地時停用不會呼叫 layCamp", async () => {
  const origArt = makeOrigArt();
  const env = makeFakeBundleEnv(origArt);
  env.setIndex(() => env.readyIndex());
  env.loader.load([{ manifest: campManifest, source: campSource, settings: { town: "2" } }]);
  assert.ok(await waitFor(() => env.game.camp.art !== origArt, 1000));
  const before = env.calls.layCamp.length;
  env.game.camp = null;
  env.game.state = "playing";
  env.loader.unloadAll("test");
  assert.equal(env.calls.layCamp.length, before);
});

(async () => {
  let failed = 0;
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log(`OK  ${name}`);
    } catch (e) {
      failed++;
      console.error(`FAIL ${name}\n  ${e?.stack || e}`);
    }
  }
  console.log(`\n共 ${tests.length} 項，失敗 ${failed} 項`);
  process.exit(failed ? 1 : 0);
})();
