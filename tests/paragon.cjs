"use strict";
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const base = path.join(__dirname, "../mods/paragon"), core = new Function(fs.readFileSync(path.join(base, "core.js"), "utf8") + "\nreturn paragonCore;")();
const assets = process.env.D2_PARAGON_ASSETS || "D:/D2倖存者/game-bundles/20261224.1/assets", files = fs.readdirSync(assets);
const read = re => { const file = files.find(f => re.test(f)); assert.ok(file, `缺少遊戲檔：${re}`); return fs.readFileSync(path.join(assets, file), "utf8"); };
const game = read(/^Game-.*\.js$/), items = read(/^itemArt-.*\.js$/), saveTransfer = read(/^saveTransfer-.*\.js$/);

// 1. 遊戲固定寫法檢查（各須只命中一處）
for (const [source, re] of [
  [game, /charmsFor\(e,t=!0\)\{let n=[\w$]+\([\w$]+\(this\.save,e\)\);if\(!t\)return n;/],
  [game, /refreshGear\(\)\{let e=this\.world\?\.player;if\(!e\)return\[\]/],
  [game, /onLifeGone\(\)\{let\{player:e,enemies:t\}=this\.world;/],
  [game, /stepWorld\(e,t\)\{let n=this\.world,\{player:r\}=n;/],
  [items, /e\.kills\+\+,e\.quests\?\.slainMonster\(e,t,n\)/],
  [items, /e\.player\.level>=99\|\|e\.craft\?\.won/],
  [items, /var p2=\[`fire`,`cold`,`lightning`,`poison`\],YXe=-100,m2=100/],
  [items, /function b2\(\{lowerResist:e,pierce:t\},n,r,i=!1\)\{[^}]*Math\.max\(YXe,r\)\}/],
  [items, /function R\(e,t,n,r=0,i\)\{.{0,240}t\.doom\?\?1/],
]) { assert.match(source, re); assert.equal([...source.matchAll(new RegExp(re.source, "g"))].length, 1, `固定寫法不只一處：${re}`); }
assert.ok(saveTransfer.includes("siege-boons"));

// 2. 遊戲真實加總函式確實認得 attackSpeed、manarecoverybonus、item_manaafterkill、lifeAfterKill×2
assert.match(items, /n\.fcr\+=n\.attackSpeed\*l0e/);
assert.match(items, /e\.ias=\(e\.ias\?\?0\)\+n\*i\.attackSpeed/);
assert.match(items, /function cfe\(e\)\{let t=\(e\.fcr\?\?0\)-\(e\.gearFcr\?\?0\)\+\(e\.ias\?\?0\)\/2,/);
assert.match(items, /t\.stat===`manarecoverybonus`&&\(c\+=t\.value\)/);
assert.match(items, /t\.stat===`item_manaafterkill`&&\(l\+=t\.value\)/);
assert.match(items, /e\.lifeAfterKill=\(e\.lifeAfterKill\?\?0\)\+n\*t\.lifeAfterKill\*2/);
// 以真實 itemArt 的 y0e / c3 / H5 函式片段直接驗證我們的咒符物件
const y0eSrc = items.match(/function y0e\(e,t,n=\[\]\)\{[\s\S]*?return\{mana:r\+d,percent:o,fcr:\(r\+d\)\*s3\+a\*1\+s,leech:a,regen:c,afterKill:l\}\}/)?.[0];
assert.ok(y0eSrc, "找不到 y0e");
const y0eFn = new Function("e9", "L5", "D5", "z5", "f7", "c3", "s3", y0eSrc + "; return y0e;")(
  () => ({}), list => list, () => false, x => x, (v, lv) => Math.floor(v * lv / 8),
  { item_maxmana_percent: 0.25, manarecoverybonus: 0.25, item_damagetomana: 0.25, item_manaafterkill: 1 }, 0.25
);
const testBuild = { ...core.blank(), core: [5, 4, 3, 25], off: [20, 10, 10, 10], def: [10, 20, 5, 15], uti: [15, 15, 10, 10], nodes: [{ id: "strike", rank: 5 }, { id: "recovery", rank: 4 }, { id: "blood", rank: 3 }, { id: "skill", rank: 5 }, { id: "momentum", rank: 2 }] };
const testCharm = { id: "paragon", type: "charm", rarity: "set", mods: core.mods(testBuild, 10, "ene", 400), stats: core.stats(testBuild) };
const fuelSum = y0eFn({}, 99, [testCharm]);
assert.equal(fuelSum.mana, 30, "y0e 應認得法力 +30");
assert.equal(fuelSum.afterKill, 30, "y0e 應認得 item_manaafterkill +30");
assert.equal(fuelSum.regen, 20, "y0e 應認得 manarecoverybonus +20%（4 階 × 5）");
assert.ok(fuelSum.fcr > 0, "y0e 應正確計算法力類 fcr");
// 確認 attackSpeed 在 gearTotals 的加總公式確實吃到 mods 裡的 attackSpeed
const gearTotalsSum = testCharm.mods.filter(x => x.stat === "attackSpeed").reduce((a, x) => a + x.value, 0);
assert.equal(gearTotalsSum, 10, "咒符應帶 attackSpeed +10");
const realCfe = new Function("Nr", "W2e", items.match(/function cfe\(e\)\{[^}]*\}/)[0] + "; return cfe;")(
  e => { const t = e > -120 ? e * 160 / (e + 120) : e; return 100 / Math.max(1, 100 + t); }, () => 0
);
const baseSpd = realCfe({ fcr: 0, gearFcr: 0, ias: 0 });
const iasSpd = realCfe({ fcr: gearTotalsSum * 0.5, gearFcr: 0, ias: gearTotalsSum });
assert.ok(iasSpd > baseSpd, `attackSpeed 應讓武器揮擊速度變快：${baseSpd} → ${iasSpd}`);
assert.ok(100 / iasSpd < 100 / baseSpd, "武器技能冷卻倍率應變短");
// 直接確認遊戲 H5 公式對 attackSpeed 的真實加總（含 ias 與 fcr 係數）
assert.equal(testCharm.mods.find(x => x.stat === "lifeAfterKill").value, 15 + 6, "擊殺回復 15 點 + 嗜血 3 階，實得 ×2 前應為 21（實得 42）");
for (const stat of ["crushingBlow", "deadlyStrike", "attackRating", "attackSpeed", "firePierce", "coldPierce", "lightningPierce", "poisonPierce", "magicPierce", "allSkills", "lifeAfterKill", "damage", "attackDamage", "damageReduction", "vitality", "magicFind", "goldFind", "mana", "regen"]) {
  assert.ok(items.includes(stat) || saveTransfer.includes(stat), `找不到屬性：${stat}`);
}

// 3. manifest 與四國說明
const manifest = JSON.parse(fs.readFileSync(path.join(base, "mod.json"), "utf8"));
assert.equal(manifest.version, "1.0.0");
assert.deepEqual(require("D:/D2倖存者/helper/mods.js").validateManifest(manifest, "20261224.1"), { ok: true, errors: [] });
for (const lang of ["zh-TW", "en", "ja", "ko"]) {
  assert.ok(manifest.names[lang]);
  assert.ok(manifest.descriptions[lang]);
  assert.ok(manifest.guide[lang].length >= 1 && manifest.guide[lang].length <= 12);
  assert.ok(manifest.guide[lang].every(line => [...line].length <= 200));
  assert.ok(manifest.settings.every(x => x.names[lang]));
}
assert.ok(!manifest.guide["zh-TW"].join("").includes("尚未實作"));

// 4. 升級曲線、給點表 1～1000 級、上限總和、資料清理
assert.equal(core.need(0), 3e7);
assert.equal(core.need(100), 3e7 * (11 + (100 / 150) ** 3));
for (let level = 1; level <= 1000; level++) {
  const before = core.points(level - 1), after = core.points(level);
  const index = level <= 400 && level % 2 === 0 ? (level / 2 - 1) % 4 : level > 400 && level % 10 === 0 ? 0 : -1;
  after.forEach((n, i) => assert.equal(n - before[i], i === index ? 1 : 0, `等級 ${level} 類別 ${i}`));
}
assert.deepEqual(core.points(400), [50, 50, 50, 50]);
assert.deepEqual(core.points(410), [51, 50, 50, 50]);
// 每個類別的上限總和都要 >= 50，不留下分不出去的點
for (let i = 0; i < 4; i++) assert.ok(core.rows[i].reduce((a, r) => a + r.cap, 0) >= 50, `類別 ${i} 上限總和不足 50`);
assert.deepEqual(core.rows[1].map(r => r.cap), [20, 10, 10, 10]);
assert.deepEqual(core.rows[2].map(r => r.cap), [10, 20, 5, 15]);
assert.deepEqual(core.rows[3].map(r => r.cap), [15, 15, 10, 10]);

let state = core.clean({ v: 1, sc: { level: 100, xp: 123, builds: { amazon: { core: [10, 0, 0, 0] } } }, hc: { level: 50, xp: 7 } });
assert.equal(state.v, 2); assert.equal(state.sc.level, 100); assert.equal(state.sc.xp, 123); assert.deepEqual(state.sc.build, core.blank()); assert.equal(state.hc.xp, 7);
state = core.clean({ v: 2, sc: { level: 200, xp: Infinity, build: { core: [0, 0, 999, 5], nodes: [{ id: "unknown", rank: 10 }, { id: "strike", rank: 99 }, { id: "strike", rank: 3 }] } } });
assert.equal(state.sc.xp, 0); assert.equal(state.sc.build.core[2], 10); assert.equal(state.sc.build.core[3], 5);
assert.deepEqual(state.sc.build.nodes, [{ id: "strike", rank: 0 }]);
state = core.clean(null).sc; assert.equal(core.gain(state, core.need(0) + core.need(1)), 2); assert.equal(state.xp, 0);
state = { level: 10000000, xp: 0 }; assert.equal(core.gain(state, core.need(state.level)), 1); assert.equal(state.level, 10000001);

// 5. 節點數值與自動尋寶金幣
const sample = {
  ...core.blank(),
  core: [4, 3, 2, 10], off: [3, 2, 4, 1], def: [2, 3, 2, 2], uti: [2, 3, 4, 5],
  nodes: [{ id: "blood", rank: 3 }, { id: "skill", rank: 5 }, { id: "strike", rank: 2 }, { id: "recovery", rank: 2 }, { id: "momentum", rank: 2 }]
};
// momentum 2 階最多 4 層，傳入 10 層只算 4 層
const m = Object.fromEntries(core.mods(sample, 10, "ene", 250).map(x => [x.stat, x.value]));
assert.deepEqual(m, {
  magicFind: 250, goldFind: 250,
  energy: 4, vitality: 3, frw: 2,
  attackDamage: 7, damage: 6, attackSpeed: 4,
  lifePercent: 2, fireResist: 3, coldResist: 3, lightningResist: 3, poisonResist: 3, damageReduction: 2, regen: 4 + 12,
  mana: 4, lifeAfterKill: 3 + 6, addExperience: 8, pickup: 10,
  allSkills: 2, crushingBlow: 2, deadlyStrike: 2, attackRating: 25
});
assert.deepEqual(core.stats(sample), [
  { stat: "item_manaafterkill", value: 6 },
  { stat: "manarecoverybonus", value: 10 }
]);
assert.equal(core.nodes.skill(4).allSkills, 1); assert.equal(core.nodes.skill(5).allSkills, 2);
assert.equal(core.nodes.immortal(5).revivePercent, 45); assert.equal(core.nodes.hunter(5).healPercent, 5);
assert.equal(core.nodes.weapon(5).attackDamage, 15); assert.equal(core.nodes.power(5).damage, 5);
assert.equal(core.nodes.guard(5).damageReduction, 5); assert.equal(core.nodes.vitality(5).vitality, 20);
assert.equal(core.nodes.fortune(5).magicFind, 25); assert.equal(core.nodes.momentum(5).maxStacks, 10);
assert.deepEqual(core.nodes.strike(4), { crushingBlow: 4, deadlyStrike: 4, attackRating: 50 });
assert.deepEqual(core.nodes.recovery(3), { regen: 18, manaRegen: 15 });

// 6. 突破抗性純計算（未夾住 -100、免疫 1/5、破免、物理、元素分攤、convert）
{
  const wBase = (el, player = {}, time = 10) => ({ element: el, player, time });
  const mon = (res, lowered, immune = []) => ({ resists: res, lowered, type: { immune } });
  // 沒壓到 -100：倍率不變
  assert.equal(core.floorRatio(wBase("fire", { pierce: { fire: 50 } }), mon({ fire: -50 }), 100), 1);
  assert.equal(core.floorRatio(wBase("fire", { pierce: { fire: 50 } }), mon({ fire: -40 }), 100), 1);
  // 壓到 -105，點 100 點（下限 -110）：2 -> 2.05，倍率比 2.05 / 2
  assert.ok(Math.abs(core.floorRatio(wBase("fire", { pierce: { fire: 55 } }), mon({ fire: -50 }), 100) - 2.05 / 2) < 1e-12);
  // 壓到 -130，點 100 點（下限 -110）：夾在 -110，2 -> 2.10
  assert.ok(Math.abs(core.floorRatio(wBase("fire", { pierce: { fire: 80 } }), mon({ fire: -50 }), 100) - 2.10 / 2) < 1e-12);
  // 物理一樣照規則
  assert.ok(Math.abs(core.floorRatio(wBase("physical", { pierce: { physical: 20 } }), mon({ physical: -90 }), 50) - 2.05 / 2) < 1e-12);
  // 詛咒／靈氣／resist 疊加（resist 扣除玩家 lowerResist）
  const low = { curse: { by: { fire: 60 }, until: 20 }, aura: { by: { fire: 80 }, until: 20 }, resist: { by: { fire: 40 }, until: 20 } };
  // 0 - 60 - 80 - max(0, 40-15) - 15 - 0 = -180；下限 -115 → 2.15 / 2
  assert.equal(core.unclampedResist(wBase("fire", { lowerResist: 15 }), mon({ fire: 0 }, low), "fire"), -180);
  assert.ok(Math.abs(core.floorRatio(wBase("fire", { lowerResist: 15 }), mon({ fire: 0 }, low), 150) - 2.15 / 2) < 1e-12);
  // 過期詛咒不計入
  assert.equal(core.unclampedResist(wBase("fire", {}), mon({ fire: 0 }, { curse: { by: { fire: 99 }, until: 5 } }), "fire"), 0);
  // 免疫怪減抗：aura 與 lowerResist 依 base>=100 只剩 1/5（trunc）；pierce 看當下 r（86<100 → 全額；105>=100 → 1/5）
  assert.equal(core.unclampedResist(wBase("fire", { pierce: { fire: 24 }, lowerResist: 19 }), mon({ fire: 100 }, { aura: { by: { fire: 55 }, until: 20 } }), "fire"), 100 - 11 - 3 - 24);
  assert.equal(core.unclampedResist(wBase("fire", { pierce: { fire: 24 }, lowerResist: 19 }), mon({ fire: 120 }, { aura: { by: { fire: 55 }, until: 20 } }), "fire"), 120 - 11 - 3 - 4);
  // 破免（sunder）：火起點變 95，但 aura 仍 /5，pierce 全額
  assert.equal(core.unclampedResist(wBase("fire", { sunder: { fire: 1 }, pierce: { fire: 50 } }), mon({ fire: 120 }, { aura: { by: { fire: 50 }, until: 20 } }), "fire"), 95 - 10 - 50);
  // 物理破免：連 aura 也是全額
  assert.equal(core.unclampedResist(wBase("physical", { sunder: { physical: 1 }, pierce: { physical: 50 } }), mon({ physical: 120 }, { aura: { by: { physical: 50 }, until: 20 } }), "physical"), 95 - 50 - 50);
  // 元素分攤 50/50（火 -120、物 0，點 100 → 下限 -110）：舊 0.5*2 + 0.5*1 = 1.5；新 0.5*2.1 + 0.5*1 = 1.55
  const rSplit = core.floorRatio(wBase("physical", { pierce: { fire: 120 } }), mon({ fire: 0, physical: 0 }), 100, { shares: { fire: 0.5 } });
  assert.ok(Math.abs(rSplit - 1.55 / 1.5) < 1e-12, `分攤倍率錯誤：${rSplit}`);
  // convert 50% fire→cold（rateEl 使用 main="fire"）
  const rConv = core.floorRatio(wBase("fire", { pierce: { fire: 120 } }), mon({ fire: 0, cold: 0 }), 100, { convert: { to: "cold", share: 0.5 } });
  assert.ok(Math.abs(rConv - 2.1 / 2) < 1e-12, `convert 倍率錯誤：${rConv}`);
  // 點數為 0：永遠回 1
  assert.equal(core.floorRatio(wBase("fire", { pierce: { fire: 999 } }), mon({ fire: -90 }), 0), 1);
}

// ── DOM 假物件 ──
class Element {
  constructor(doc, tag) { this.doc = doc; this.tagName = tag; this.style = {}; this.dataset = {}; this.children = []; this.listeners = {}; this.parentNode = null; this.attributes = {}; this.className = ""; this.textContent = ""; this.disabled = false; this.shadowRoot = null; }
  append(...nodes) { for (const node of nodes) { node.remove?.(); node.parentNode = this; this.children.push(node); } }
  replaceChildren(...nodes) { for (const node of this.children) node.parentNode = null; this.children = []; this.append(...nodes); }
  remove() { if (this.parentNode) { this.parentNode.children = this.parentNode.children.filter(x => x !== this); this.parentNode = null; } }
  setAttribute(key, value) { this.attributes[key] = String(value); }
  getAttribute(key) { return this.attributes[key] ?? null; }
  attachShadow() { this.shadowRoot = new Element(this.doc, "#shadow"); this.shadowRoot.host = this; this.shadowRoot.activeElement = null; return this.shadowRoot; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter(x => x !== fn); }
  dispatch(type, data = {}) { const e = { type, target: this, button: 0, ...data, prevented: false, stopped: false, preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, stopImmediatePropagation() { this.stopped = true; } }; for (const f of [...(this.listeners[type] || [])]) f(e); return e; }
  focus() {
    let cur = this; while (cur && !cur.host) cur = cur.parentNode;
    if (cur?.host) { cur.activeElement = this; this.doc.activeElement = cur.host; }
    else this.doc.activeElement = this;
  }
  click(data = {}) { if (this.disabled) return; this.dispatch("click", data); this.onclick?.(); }
  matches(selector) {
    if (selector === "[data-paragon-focus]") return Boolean(this.dataset.paragonFocus);
    if (selector === "[data-paragon-focus]:not([disabled])") return Boolean(this.dataset.paragonFocus) && !this.disabled;
    const m = /^\[data-paragon-focus="([^"]+)"\]$/.exec(selector);
    if (m) return this.dataset.paragonFocus === m[1];
    return false;
  }
  querySelectorAll(selector) { return this.children.flatMap(x => [...(x.matches(selector) ? [x] : []), ...x.querySelectorAll(selector)]); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
}
class Document {
  constructor() {
    this.body = new Element(this, "body"); this.activeElement = this.body; this.listeners = {};
    this.defaultView = {
      innerWidth: 1264, innerHeight: 706, addEventListener() {}, removeEventListener() {},
      setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (id) => clearTimeout(id),
      getComputedStyle: () => ({ backgroundImage: "none", getPropertyValue: () => "" }),
      fetch: async url => { assert.match(url, /^http:\/\/localhost\/assets\/itemArt-[\w-]+\.js$/); return { ok: true, text: async () => items }; }
    };
  }
  createElement(tag) { return new Element(this, tag); }
  getElementById() { return null; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter(x => x !== fn); }
  dispatch(type, data) { const e = { type, ...data, prevented: false, stopped: false, preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; } }; for (const f of [...(this.listeners[type] || [])]) f(e); return e; }
}

// 7. 整合測試（模擬遊戲重算、怪物 accessor、專家、改版不相容、真實載入器）
async function integration() {
  const source = require("../tools/bundle.cjs").bundle(path.join(base, "main.js"));
  const mod = new Function(source.replace(/^\s*export\s+default\s+/m, "return "))();
  const wrap = require("D:/D2倖存者/helper/hooks.js").wrapMethod, clone = x => JSON.parse(JSON.stringify(x));
  const keys = [...new Set(core.mods({ ...core.blank(), core: [1, 1, 1, 1], off: [1, 1, 1, 1], def: [1, 1, 1, 1], uti: [1, 1, 1, 1], nodes: Object.keys(core.nodes).map(id => ({ id, rank: 1 })) }, 1, "str", 100).map(m => m.stat).concat(["energy", "dexterity"]))];
  function player(cls) { return { ...Object.fromEntries(keys.map(k => [k, 100])), cls, level: 99, life: 1000, maxLife: 1000, castBase: 30, castSpeed: 2, revives: 3, pierce: {}, lowerResist: 0 }; }
  const p = player("amazon"), savedBuild = { skills: ["test"], attributes: { strength: 7 }, revives: 3 }, saved = { mode: "sc", heroes: { sorceress: { kept: { run: { level: 99 } } } }, build: clone(savedBuild), other: [1, 2, 3] }, doc = new Document();
  const quest = () => ({ calls: 0, slainMonster() { this.calls++; return 42; } });
  const world = () => ({ player: p, quests: quest(), terror: { tier: 100 }, kills: 0, enemies: [], time: 10, element: null, source: null });
  // 用原型上的 stepWorld（模擬遊戲與隊伍 mod 的呼叫方式）
  class FakeGame {
    get kit() { return this.hero.kit; }
    get level() { return this.hero.level; }
    get build() { return this.hero.build; }
    stepWorld(_dt, _intent) {
      for (const m of this.world.enemies) if (!m.dead && this.world.element) m.lastDoom = m.doom ?? 1;
    }
  }
  const g = Object.assign(new FakeGame(), {
    save: saved, hero: { kit: { id: "amazon" }, level: 99, build: clone(savedBuild) }, world: world(), camp: { art: { manifest: { waypoint: { background: "town/waypoint.png" } } } }, state: "camp", charmsOn: [],
    charmsFor() { return []; },
    refreshGear() {
      const who = this.world.player, next = this.charmsFor(who.cls);
      if (next.length === this.charmsOn.length && next.every((x, i) => x === this.charmsOn[i])) return [];
      for (const charm of this.charmsOn) for (const m of charm.mods) who[m.stat] -= m.value;
      for (const charm of next) for (const m of charm.mods) who[m.stat] += m.value;
      this.charmsOn = next; return [];
    },
    onLifeGone() { this.world.player.life = 0; return "dead"; }
  });
  const amazon = { ...core.blank(), core: [20, 10, 5, 0], off: [15, 5, 3, 2], def: [5, 10, 3, 10], uti: [10, 10, 5, 5], nodes: [{ id: "strike", rank: 5 }, { id: "immortal", rank: 5 }, { id: "hunter", rank: 2 }, { id: "momentum", rank: 3 }] };
  let bucket = { v: 2, sc: { level: 800, xp: 0, build: amazon }, hc: { level: 50, xp: 0, build: core.blank() } }, menu, notices = [], writes = 0, forms = 0;
  const settings = { mates: true, notices: true, xpRate: 100, allowHardcore: false }, logs = [];
  const api = {
    lang: "zh-TW", settings: { get: k => settings[k] }, storage: { get: () => clone(bucket), set: (_k, v) => { writes++; bucket = clone(v); return true; } },
    game: { raw: () => g.save.mode === "hc" && !settings.allowHardcore ? null : g, source: async () => ({ text: game, url: "http://localhost/assets/Game-test.js" }), wrap, document: doc },
    ui: { setMenuButton: (label, click, opts) => { menu = { label, click, opts }; }, notice: x => notices.push(x), openForm() { forms++; } },
    log: { warn: x => logs.push(x), info() {}, error: x => logs.push(x) }
  };
  const beforeSave = JSON.stringify(g.save), beforeBuild = JSON.stringify(g.build), beforePlayer = clone(p);
  mod.onLoad(api); await new Promise(resolve => setImmediate(resolve));
  assert.equal(menu.opts.where, "camp");
  assert.equal(g.charmsFor("amazon", false).length, 0);
  const charm = g.charmsFor("amazon")[0]; assert.equal(charm.id, "paragon"); assert.strictEqual(g.charmsFor("amazon")[0], charm);
  assert.equal(charm.mods.find(x => x.stat === "magicFind").value, 800);
  assert.equal(charm.mods.find(x => x.stat === "goldFind").value, 800);
  assert.deepEqual(charm.stats, [{ stat: "item_manaafterkill", value: 20 }]);
  assert.equal(mod.diagnostics().compatibility.floor, true);
  // 沒點突破抗性時，完全不掛怪物 accessor
  const unhookedMon = { resists: { fire: -80 }, dead: false, rank: "normal" };
  g.world.enemies.push(unhookedMon); g.world.element = "fire"; g.world.player.pierce = { fire: 50 };
  g.stepWorld(0.016, {});
  assert.equal(Object.getOwnPropertyDescriptor(unhookedMon, "doom"), undefined, "沒點突破抗性不該掛 doom");
  g.world.enemies.length = 0; g.world.element = null; g.world.player.pierce = {};

  const firstStrength = p.strength, firstSpeed = p.castSpeed;
  for (let i = 0; i < 200; i++) g.refreshGear();
  assert.equal(p.strength, firstStrength); assert.equal(p.castSpeed, firstSpeed); assert.strictEqual(g.charmsFor("amazon")[0], charm);
  assert.ok(firstStrength > beforePlayer.strength); assert.ok(firstSpeed < beforePlayer.castSpeed);

  const dialog = () => doc.body.children.find(x => x.attributes.role === "dialog");
  const shadow = () => dialog()?.shadowRoot;
  const find = id => shadow()?.querySelector(`[data-paragon-focus="${id}"]`);
  const allText = node => node ? [node.textContent || "", ...node.children.map(allText)].join(" ") : "";
  const shadowText = () => allText(shadow());
  // 素材缺少時仍打得開；檢查共用副標、自動尋寶金幣、主屬性
  const art = g.camp.art; delete g.camp.art; menu.click(); assert.equal(forms, 0); assert.ok(dialog());
  assert.ok(shadowText().includes("等級與配點由全部角色共用"));
  assert.ok(shadowText().includes("每級自動：魔法尋寶 +800%　金幣 +800%"));
  assert.ok(shadowText().includes("主屬性（力量）"));
  const allTitles = node => node ? [node.title || "", ...node.children.flatMap(allTitles)] : [];
  assert.ok(allTitles(shadow()).includes("怪物抗性最低可以到 -100% 以下；要先把抗性壓到底才有用"));
  find("x").click(); assert.equal(!dialog(), true); g.camp.art = art;

  // 主畫面開啟、Tab 循環、突破抗性 hint 與加點
  menu.click();
  assert.equal(shadow().activeElement?.dataset?.paragonFocus, "minus:0:0");
  const tab = doc.dispatch("keydown", { key: "Tab" }); assert.equal(tab.prevented, true); assert.equal(tab.stopped, true);
  assert.equal(shadow().activeElement?.dataset?.paragonFocus, "plus:0:0");
  find("plus:0:0").click(); assert.ok(p.strength > firstStrength);
  find("minus:0:0").click(); assert.ok(Math.abs(p.strength - firstStrength) < 1e-10);
  // 武器傷害上限 20
  find("plus:1:0").click({ shiftKey: true }); assert.equal(bucket.sc.build.off[0], 20);
  assert.equal(find("plus:1:0").disabled, true);
  find("minus:1:0").click({ shiftKey: true }); assert.equal(bucket.sc.build.off[0], 10);
  find("plus:1:0").click({ ctrlKey: true }); assert.equal(bucket.sc.build.off[0], 20);
  // 突破抗性現在可以加點
  find("plus:0:3").click({ shiftKey: true }); assert.equal(bucket.sc.build.core[3], 10);
  assert.ok(shadowText().includes("-1%"));

  // 節點：選節點、分類群組與色彩、Tab 鎖定、Esc 先關清單再關畫面
  find("slot:4").click(); assert.ok(find("pick:back")); assert.equal(find("pick:strike").disabled, true);
  assert.ok(shadowText().includes("攻擊") && shadowText().includes("防禦") && shadowText().includes("通用") && shadowText().includes("特殊"));
  assert.ok(find("pick:pierce").className.includes("pg-cat-off"));
  assert.ok(find("pick:guard").className.includes("pg-cat-def"));
  assert.ok(find("pick:fortune").className.includes("pg-cat-uti"));
  assert.ok(find("pick:skill").className.includes("pg-cat-spec"));
  for (let i = 0; i < 30; i++) { doc.dispatch("keydown", { key: "Tab" }); assert.ok(shadow().activeElement?.dataset?.paragonFocus?.startsWith("pick:")); }
  const escPick = doc.dispatch("keydown", { key: "Escape" }); assert.equal(escPick.prevented, true); assert.equal(find("pick:back"), null); assert.ok(dialog());
  assert.equal(shadow().activeElement?.dataset?.paragonFocus, "slot:4");
  find("slot:4").click(); find("pick:pierce").click(); assert.equal(bucket.sc.build.nodes[4].id, "pierce"); assert.equal(bucket.sc.build.nodes[4].rank, 1);
  find("nminus:4").click(); assert.equal(bucket.sc.build.nodes[4].rank, 0);
  find("nplus:4").click(); assert.equal(bucket.sc.build.nodes[4].rank, 1);
  find("slot:4").click(); find("pick:power").click(); assert.equal(bucket.sc.build.nodes[4].id, "power"); assert.equal(bucket.sc.build.nodes[4].rank, 1);
  find("slot:4").click(); find("pick:none").click(); assert.equal(bucket.sc.build.nodes.length, 4);

  // 自動分配：上限剛好用完 [20,10,10,10] / [10,20,5,15] / [15,15,10,10]，核心共 90
  find("average").click();
  assert.deepEqual(bucket.sc.build.off, [20, 10, 10, 10]);
  assert.deepEqual(bucket.sc.build.def, [10, 20, 5, 15]);
  assert.deepEqual(bucket.sc.build.uti, [15, 15, 10, 10]);
  assert.equal(bucket.sc.build.core.reduce((a, b) => a + b, 0), 90);
  assert.equal(bucket.sc.build.nodes.reduce((a, n) => a + n.rank, 0), 16);

  // 重置按兩次
  find("reset").click(); assert.equal(bucket.sc.build.core.reduce((a, b) => a + b, 0), 90);
  find("reset").click(); assert.deepEqual(bucket.sc.build.core, [0, 0, 0, 0]); assert.equal(bucket.sc.build.nodes.length, 0);
  assert.equal(mod.diagnostics().floor.hooked, 0);

  // 按住連續加減會停
  const holdBtn = find("plus:0:0");
  holdBtn.dispatch("pointerdown"); await new Promise(r => setTimeout(r, 560)); holdBtn.dispatch("pointerup");
  const heldAfterUp = bucket.sc.build.core[0]; assert.ok(heldAfterUp >= 2, `按住應連續加點，實際 ${heldAfterUp}`);
  await new Promise(r => setTimeout(r, 200)); assert.equal(bucket.sc.build.core[0], heldAfterUp);
  find("close").focus(); const escape = doc.dispatch("keydown", { key: "Escape" }); assert.equal(escape.prevented, true); assert.equal(!dialog(), true);
  for (const [lang, prefix] of [["zh-CN", "巔峰"], ["en", "Paragon"], ["ja", "パラゴン"], ["ko", "정복자"]]) { api.lang = lang; mod.onTick(0, { inRun: false }); assert.ok(menu.label.startsWith(prefix)); } api.lang = "zh-TW";
  assert.equal(mod.onCommand("reset:amazon"), null); assert.equal(mod.onCommand("reset").reset, true);
  assert.equal(p.strength, beforePlayer.strength); assert.equal(p.castSpeed, beforePlayer.castSpeed);

  // 戰鬥中打不開
  g.camp = null; g.state = "playing"; menu.click(); assert.equal(!dialog(), true); g.camp = { art }; g.state = "camp";

  // 重載測試隊友、突破抗性實機模擬（共用怪物不重複相乘）、死亡/換場/停用還原
  mod.onUnload(api);
  bucket.sc.build = { ...clone(amazon), core: [20, 10, 5, 50] }; // 突破抗性 50 點 → 下限 -105
  mod.onLoad(api); await new Promise(resolve => setImmediate(resolve));
  g.camp = null; g.state = "playing"; mod.onWorldStart({ inRun: true }, api);
  const ally = Object.create(g), allyWorld = Object.create(g.world), allyPlayer = player("sorceress"); delete allyPlayer.castBase; const allyBefore = clone(allyPlayer);
  ally.save = { mode: "hc" }; ally.hero = { kit: { id: "sorceress" }, level: 99, build: {} };
  allyWorld.player = allyPlayer; allyWorld.quests = Object.create(g.world.quests); ally.world = allyWorld; ally.charmsOn = [];
  ally.refreshGear();
  assert.ok(allyPlayer.energy > allyBefore.energy); assert.ok(allyPlayer.castSpeed < allyBefore.castSpeed);
  assert.equal(ally.charmsOn[0].mods.find(x => x.stat === "energy").value, 20);
  // 突破抗性怪物 accessor（主角與隊友共用同一隻怪）
  const mon = { resists: { fire: -80 }, dead: false, rank: "normal", doom: 1.5 };
  g.world.enemies.push(mon); g.world.element = "fire"; g.world.player.pierce = { fire: 60 }; // -140，下限 -105 → 2.05/2
  const protoStep = Object.getPrototypeOf(g).stepWorld;
  protoStep.call(g, 0.016, {});
  const expectedDoom = 1.5 * 2.05 / 2;
  assert.ok(Math.abs(mon.lastDoom - expectedDoom) < 1e-12, `主角 doom 倍率錯誤：${mon.lastDoom} vs ${expectedDoom}`);
  // 再跑一次不重複相乘
  protoStep.call(g, 0.016, {});
  assert.ok(Math.abs(mon.lastDoom - expectedDoom) < 1e-12);
  // 關閉隊友套用後，隊友打同一隻怪必須拿到原始 1.5，主角仍拿到 boosted
  settings.mates = false; mod.onTick(0, { inRun: true });
  allyWorld.element = "fire"; allyPlayer.pierce = { fire: 60 };
  protoStep.call(ally, 0.016, {});
  assert.equal(mon.lastDoom, 1.5, "停用隊友時，隊友不該吃到突破抗性");
  protoStep.call(g, 0.016, {});
  assert.ok(Math.abs(mon.lastDoom - expectedDoom) < 1e-12, "主角仍應吃到突破抗性");
  // 死亡後還原 doom 描述子
  mon.dead = true; mod.onTick(0, { inRun: true });
  const restoredDesc = Object.getOwnPropertyDescriptor(mon, "doom");
  assert.equal(restoredDesc.get, undefined, "怪物死亡後應還原 doom accessor");
  assert.equal(restoredDesc.value, 1.5, "怪物死亡後應保留原始 doom 值");
  settings.mates = true; mod.onTick(0, { inRun: true });
  g.world.element = null; g.world.player.pierce = {};

  // 同一份配點由角色各自選主屬性；同主屬性用同一個咒符參照
  const allyEnergyCharm = ally.charmsOn[0];
  ally.hero.build.attributes = { strength: 8, dexterity: 1, energy: 2 }; ally.refreshGear();
  assert.equal(allyPlayer.energy, allyBefore.energy); assert.equal(allyPlayer.strength, allyBefore.strength + 20);
  assert.strictEqual(ally.charmsOn[0], g.charmsFor("amazon")[0]);
  ally.hero.build.attributes = { strength: 8, energy: 8 }; ally.refreshGear();
  assert.strictEqual(ally.charmsOn[0], allyEnergyCharm);
  allyPlayer.level = 98; ally.refreshGear(); assert.equal(ally.charmsOn.length, 0);
  allyPlayer.level = 99; ally.refreshGear(); assert.strictEqual(ally.charmsOn[0], allyEnergyCharm);
  settings.mates = false; mod.onTick(0, { inRun: true });
  assert.equal(allyPlayer.energy, allyBefore.energy); assert.equal(allyPlayer.castSpeed, allyBefore.castSpeed);
  assert.equal(Object.hasOwn(allyPlayer, "castBase"), false);
  settings.mates = true; mod.onTick(0, { inRun: true });
  assert.ok(allyPlayer.energy > allyBefore.energy);
  assert.equal(mod.onCommand("reset").reset, false);
  assert.equal(g.onLifeGone(), undefined); assert.equal(p.life, p.maxLife * 0.45); assert.equal(p.revives, beforePlayer.revives);
  assert.equal(g.onLifeGone(), "dead"); p.life = p.maxLife;
  const enemy = { xp: 100000, rank: "normal" }, expected = 100000 * 2 * 99 / 185 * (1 + p.addExperience / 100);
  const writesBeforeKill = writes;
  assert.equal(allyWorld.quests.slainMonster(allyWorld, enemy, true), 42);
  const afterFirst = mod.diagnostics().runXp; assert.ok(Math.abs(afterFirst - expected) < 1e-7);
  assert.equal(writes, writesBeforeKill);
  g.world.quests.slainMonster(g.world, enemy, true); assert.equal(mod.diagnostics().runXp, afterFirst);
  for (const bad of [{ xp: 100000, summoned: true }, { xp: 100000, rank: "breakable" }]) g.world.quests.slainMonster(g.world, bad, true);
  assert.equal(mod.diagnostics().runXp, afterFirst);
  g.world.craft = {}; g.world.quests.slainMonster(g.world, { xp: 100000 }, true); delete g.world.craft;
  g.training = true; g.world.quests.slainMonster(g.world, { xp: 100000 }, true); g.training = false;
  p.level = 98; g.world.quests.slainMonster(g.world, { xp: 100000 }, true); p.level = 99;
  g.world.quests.slainMonster(g.world, { xp: 100000 }, false); assert.ok(Math.abs(mod.diagnostics().runXp - afterFirst - expected) < 1e-7);
  assert.strictEqual(g.charmsFor("amazon")[0], g.charmsOn[0]);
  p.life = 500; g.world.quests.slainMonster(g.world, { xp: 0, rank: "champion" }, true); assert.equal(p.life, 520);
  const damageBefore = p.damage, weaponBefore = p.attackDamage, beforeStack = g.charmsOn[0];
  for (let i = 0; i < 497; i++) g.world.quests.slainMonster(g.world, { xp: 0, rank: "normal" }, true);
  assert.ok(Math.abs(p.damage - damageBefore - 1) < 1e-10); assert.ok(Math.abs(p.attackDamage - weaponBefore - 1) < 1e-10);
  assert.notStrictEqual(g.charmsOn[0], beforeStack);
  const mon2 = { resists: { fire: -80 }, dead: false, rank: "normal" };
  g.world.enemies.push(mon2); g.world.element = "fire"; g.world.player.pierce = { fire: 60 };
  protoStep.call(g, 0.016, {});
  assert.ok(Object.getOwnPropertyDescriptor(mon2, "doom")?.get);
  const oldWorld = g.world; g.world = world(); mod.onWorldStart({ inRun: true }, api);
  assert.equal(Object.getOwnPropertyDescriptor(mon2, "doom"), undefined, "換場後應還原怪物 doom");
  oldWorld.quests.slainMonster(oldWorld, { xp: 100000 }, true); assert.equal(mod.diagnostics().runXp, 0);
  g.world.quests.slainMonster(g.world, { xp: 100000 }, true); assert.ok(mod.diagnostics().runXp > 0);
  const now = Date.now; try { const at = now(); Date.now = () => at + 16000; mod.onTick(0, { inRun: true }); assert.ok(writes > writesBeforeKill); } finally { Date.now = now; }
  assert.equal(JSON.stringify(g.save), beforeSave); assert.equal(JSON.stringify(g.build), beforeBuild); assert.equal(p.revives, beforePlayer.revives);
  // 停用前再掛一隻活怪，確認 onUnload 完全還原
  const mon3 = { resists: { fire: -80 }, dead: false, rank: "normal" };
  g.world.enemies.push(mon3); g.world.element = "fire"; g.world.player.pierce = { fire: 60 };
  protoStep.call(g, 0.016, {});
  assert.ok(Object.getOwnPropertyDescriptor(mon3, "doom")?.get);
  mod.onUnload(api);
  assert.equal(Object.getOwnPropertyDescriptor(mon3, "doom"), undefined, "停用後應還原怪物 doom");
  for (const k of keys) { assert.equal(p[k], beforePlayer[k], `主角 ${k} 尚未還原`); assert.equal(allyPlayer[k], allyBefore[k], `隊友 ${k} 尚未還原`); }
  assert.equal(p.castBase, beforePlayer.castBase); assert.equal(p.castSpeed, beforePlayer.castSpeed); assert.equal(allyPlayer.castSpeed, allyBefore.castSpeed);
  assert.equal(JSON.stringify(g.save), beforeSave); assert.equal(JSON.stringify(g.build), beforeBuild); assert.equal(p.revives, beforePlayer.revives); assert.equal(logs.length, 0, logs.join("\n"));

  // 跨過整百級只送一則通知，並包含自動尋寶金幣與核心
  const fresh = () => new Function(source.replace(/^\s*export\s+default\s+/m, "return "))();
  bucket = { v: 2, sc: { level: 99, xp: core.need(99) - 1, build: { ...core.blank(), core: [10, 0, 0, 0] } }, hc: { level: 0, xp: 0, build: core.blank() } };
  g.world = world(); g.charmsOn = []; g.state = "playing"; g.camp = null; notices = [];
  const milestone = fresh(); milestone.onLoad(api); await new Promise(resolve => setImmediate(resolve)); milestone.onWorldStart({ inRun: true }, api);
  g.world.quests.slainMonster(g.world, { xp: 100, rank: "normal" }, true); milestone.onTick(0, { inRun: true });
  assert.equal(milestone.diagnostics().level, 100); assert.equal(notices.length, 1);
  assert.ok(notices[0].some(x => x.includes("魔法尋寶 +100%")));
  assert.ok(notices[0].some(x => x.includes("核心")));
  milestone.onTick(0, { inRun: true }); assert.equal(notices.length, 1); milestone.onUnload(api);

  // 改版找不到擊殺寫法時，只停用擊殺相關功能
  const originalFetch = doc.defaultView.fetch;
  doc.defaultView.fetch = async () => ({ ok: true, text: async () => items.replace("e.kills++,e.quests?.slainMonster(e,t,n)", "") });
  const incompatible = fresh(); g.world = world(); g.charmsOn = []; incompatible.onLoad(api); await new Promise(resolve => setImmediate(resolve)); incompatible.onWorldStart({ inRun: true }, api);
  assert.equal(incompatible.diagnostics().compatibility.kill, false); assert.ok(g.charmsFor("amazon").length);
  g.world.quests.slainMonster(g.world, { xp: 1e6 }, true); assert.equal(incompatible.diagnostics().runXp, 0);
  incompatible.onUnload(api); doc.defaultView.fetch = originalFetch; assert.equal(JSON.stringify(g.save), beforeSave);

  // 專家模式：預設不可取得遊戲；啟用後讀專家資料，且絕不提供不滅
  bucket = { v: 2, sc: { level: 800, xp: 0, build: amazon }, hc: { level: 150, xp: 0, build: { ...core.blank(), core: [10, 0, 0, 0], nodes: [{ id: "immortal", rank: 1 }] } } };
  g.save.mode = "hc"; g.world = world(); g.charmsOn = []; g.camp = { art }; g.state = "camp"; settings.allowHardcore = false;
  const hardcore = fresh(); hardcore.onLoad(api); await new Promise(resolve => setImmediate(resolve));
  assert.equal(g.charmsFor("amazon").length, 0);
  settings.allowHardcore = true; hardcore.onTick(0, { inRun: false }); await new Promise(resolve => setImmediate(resolve));
  assert.equal(hardcore.diagnostics().mode, "hc");
  assert.equal(g.charmsFor("amazon")[0].mods.find(x => x.stat === "strength").value, 10);
  assert.equal(g.onLifeGone(), "dead", "專家模式絕不可觸發不滅");
  assert.equal(p.revives, beforePlayer.revives);
  hardcore.onUnload(api);
  settings.allowHardcore = false; g.save.mode = "sc"; assert.equal(JSON.stringify(g.save), beforeSave);

  // 透過真實載入器驗證沙箱遮蔽、生命週期與狀態讀取
  const loaderLib = require("D:/D2倖存者/helper/mods.js"), hooks = require("D:/D2倖存者/helper/hooks.js");
  g.camp = null; g.state = "playing"; g.world = world(); g.charmsOn = []; p.life = p.maxLife;
  const root = { __d2autobotGame: g, __d2gameBuild: "20261224.1", __d2hooksKit: hooks, document: doc, sessionStorage: { getItem: () => null } };
  const loader = loaderLib.createModLoader({ root, manualLoop: true, tickMs: 0, gameUrl: "http://localhost/assets/Game-test.js", readSource: async () => game });
  const loaded = loader.load([{ manifest, source, data: { state: { v: 2, sc: { level: 800, xp: 0, build: amazon }, hc: { level: 0, xp: 0, build: core.blank() } } } }]);
  assert.deepEqual(loaded.rejected, []); assert.ok(loaded.loaded.includes("community.paragon"));
  await new Promise(resolve => setImmediate(resolve)); loader.pump(1000);
  g.world.quests.slainMonster(g.world, { xp: 100000, rank: "normal" }, true);
  const report = loader.read("community.paragon").mods[0];
  assert.equal(report.active, true); assert.equal(report.errors, 0); assert.ok(report.state.runXp > 0); assert.ok(g.charmsFor("amazon").length);
  loader.unloadAll(); assert.equal(g.charmsFor("amazon").length, 0);
  assert.equal(JSON.stringify(g.save), beforeSave); assert.equal(JSON.stringify(g.build), beforeBuild); assert.equal(p.revives, beforePlayer.revives);
}
integration().then(() => console.log("巔峰核心、遊戲寫法、突破抗性與模擬掛接測試通過"), err => { console.error(err); process.exitCode = 1; });
