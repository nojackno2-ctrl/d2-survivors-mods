// 單機 Mod 用的「其他角色」：把存檔裡的其他職業放進戰局與營地。
// 做法：每個隊友有一個代理遊戲物件（繼承正式的 Game）和一個分身場景（繼承正式的 world），
// 再交給遊戲自己的 stepWorld 執行，只放行技能、攻擊、傭兵等步驟，所以技能、裝備效果、傭兵都是原版的。
// 隊友只用存檔的複本；要保存的只有經驗、等級與技能，而且只寫回該職業原本就有的欄位。
// 這份引擎跟著隊伍 mod 更新，不屬於工具包核心；只靠 api.game 的通用功能（見工具包官網的 mod 規範）。
const actorsLib = (() => {
  "use strict";

  const REVIVE_SEC = 30, MAX_ACTORS = 7, STEP_BUDGET_MS = 4, MAX_LEVEL = 99;
  const STAGE_EVENTS = new Set(["actCleared", "cloneSlain", "primeSlain"]);
  const CORPSE_SEC = 40, CORPSE_UNDER = 30; // 屍體留多久（秒）、畫在活人下面
  // 隊友自己放出去的東西：各自一份、在自己的場景結算。放進主角的清單的話，延遲命中與飛行物會用主角的身分結算，
  // 技能變體、碎骨打擊等加成全部消失（近戰職業輸出只剩幾成），傷害還會算進主角的傷害統計（2026-12-27 實測）
  const FLYING = ["projectiles", "rings", "zones", "flashes", "missiles", "timers"];
  const CLASSES = ["amazon", "sorceress", "necromancer", "paladin", "barbarian", "druid", "assassin", "warlock"];
  const MELEE = new Set(["barbarian", "paladin", "assassin", "druid"]);
  const ZERO = Object.freeze({ x: 0, y: 0 });
  const own = (o, k, v) => Object.defineProperty(o, k, { value: v, writable: true, configurable: true, enumerable: true });
  const finite = Number.isFinite;
  const clone = (v) => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const hypot = Math.hypot;
  // 遊戲的經驗是「這一級內」的數字，升級後會歸小：要先比等級，同級才比經驗
  const ahead = (a, b) => a.level > b.level || (a.level === b.level && a.xp > b.xp);

  // 從遊戲原始碼的固定寫法找出需要的函式；壓縮後的名稱每版不同，不可寫死。找不到就回報缺哪一個。
  const PATTERNS = [
    [/async swapHero\(e\)\{let t=this\.camp,n=([\w$]+)\(e\)/, ["kitOf"]],
    [/this\.build=([\w$]+)\(this\.kit,`normal`\)/, ["newBuild"]],
    [/let o=([\w$]+)\(this\.save,this\.kit\.id\);if\(o\)try\{([\w$]+)\(this\.save,this\.build\),([\w$]+)\(this\.build,o\.build\),([\w$]+)\(a,o\.build\.history,([\w$]+)\(this\.gearOn,this\.charmsOn\)\)/, ["heroOf", "applyRanks", "loadBuild", "replayHistory", "gearTotals"]],
    [/this\.gearOn=([\w$]+)\(this\.equippedOf\(this\.kit\.id\)/, ["activeGear"]],
    [/Promise\.all\(\[([\w$]+)\(e\),([\w$]+)\(e,this\.equippedOf\(e\.id\)\),this\.classArt\.start\(/, ["classSheets", "wornLook"]],
    [/this\.heroLook=c\?\?([\w$]+)\(Object\.keys\(/, ["plainLook"]],
    [/n=\(\)=>([\w$]+)\(t,this\.world,e,([\w$]+)\(this\.world\.player\)\),r=n\(\);if\(([\w$]+)\(r\)\)\{([\w$]+)\(t\),[\w$]+\(\)&&this\.autoPlace\(\(\)=>([\w$]+)\(t,this\.world\.player\)\)/, ["levelCards", "weaponOf", "onlyPoints", "bankPoints", "placePoints"]],
    [/pick:n=>\{([\w$]+)\(t,this\.world,r\[n\]\)/, ["takeCard"]],
    [/snapshot:\(\)=>([\w$]+)\(this\.runHost\(\)\)/, ["snapshot"]],
    // 登記使用中的外觀。必要：沒登記的外觀會被遊戲回收，還在畫面上就會讓整個遊戲停住
    [/this\.shadows\.heroes=e\.heroes\.map\(e=>e\.view\),([\w$]+)\(/, ["keepLooks"]],
  ];
  const OPTIONAL = [
    [/this\.labels=n\.map\(\(e,t\)=>\{let i=([\w$]+)\(e,t===0/, ["label"]],
    [/r=\(?this\.campLooks\.get\(n\);return r\|\|\(r=([\w$]+)\(e,t\)/, ["idleLook"]],
    [/let t=([\w$]+)\(r\.grid,n\.x,n\.y,/, ["campStep"]],
    // 副手武器：哪些裝備技能要換過去才能放、好了沒、戰嘯剩多久
    [/sources:([\w$]+)\([\w$]+\(r\),e=>Object\.hasOwn\([\w$]+,e\),t=>Object\.hasOwn\(e,t\),e=>Object\.hasOwn\(([\w$]+),e\)\)/, ["gearCasts", "gearPassives"]],
    [/a\[t\]\.reduce\(\(t,r\)=>n\(t,([\w$]+)\(e,r\)\?\?0\),r\)/, ["castReady"]],
    [/battleOrders:\{kind:`buff`,ends:e=>([\w$]+)\(e\)\.battleOrders\}/, ["shoutEnds"]],
    // 隊伍共享加成：遊戲把傭兵的靈氣照到主角身上用的兩個函式
    [/caster:\{player:t\.player,synergy:25\}\},([\w$]+)\(e,i\)/, ["addAura"]],
    [/i&&i\.id!==r\?\.id&&\(([\w$]+)\(e,i\),/, ["dropAura"]],
    // 多人獎勵：遊戲自己掉裝備的函式與各種怪物的掉落規則
    [/n=([\w$]+)\(this\.world,t\.x,t\.y\+8,\{\.\.\.e\?([\w$]+)\.superUnique:/, ["dropItem", "dropKinds"]],
  ];

  // 遊戲主程式沒有引用、只能從函式內容認出來的（和 shoutEnds 在同一個檔案）
  const BY_BODY = [
    [/from:[`"']own[`"'][^]*from:[`"']gear[`"'][^]*from:[`"']mercenary[`"']/, "aurasOf"], // 這個角色身上有哪些靈氣、從哪裡來
    [/^\(?\w+\)?=>\[\.\.\.[\w$]+\.keys\(\)\]\.sort\(\)\.map\(/, "skillStates"], // 各職業技能的執行狀態（戰嘯、靈魂）
  ];

  async function resolveNative(source, url, load) {
    const imports = new Map();
    for (const m of source.matchAll(/import\{([^}]*)\}from["'`]([^"'`]+)["'`]/g))
      for (const part of m[1].split(",")) { const [name, local] = part.trim().split(/\s+as\s+/); imports.set(local || name, { name, file: m[2] }); }
    const out = {}, missing = [];
    const pick = async (list, required) => {
      for (const [re, keys] of list) {
        const m = re.exec(source);
        for (let i = 0; i < keys.length; i++) {
          let fn = null;
          const from = m && imports.get(m[i + 1]);
          if (from) { try { fn = (await load(new URL(from.file, url).href))?.[from.name]; } catch {} }
          if (typeof fn === "function" || (fn && !required && typeof fn === "object")) out[keys[i]] = fn; else if (required) missing.push(keys[i]);
        }
      }
    };
    await pick(PATTERNS, true); await pick(OPTIONAL, false);
    const at = /battleOrders:\{kind:`buff`,ends:e=>([\w$]+)\(e\)/.exec(source), home = at && imports.get(at[1]);
    if (home) try {
      const all = Object.values(await load(new URL(home.file, url).href)).filter((f) => typeof f === "function").map((f) => [f, String(f)]);
      for (const [re, key] of BY_BODY) { const hit = [...new Set(all.filter(([, text]) => re.test(text)).map(([f]) => f))]; if (hit.length === 1) out[key] = hit[0]; }
    } catch {}
    return { native: out, missing };
  }

  // 選技能卡：先升級已有的，再補新的；專精＝把主力技能優先升滿。
  function chooseCard(cards, build, policy = "balanced") {
    const skills = build?.skills || [], main = [...skills].sort((a, b) => (b.level || 0) - (a.level || 0))[0]?.id;
    const score = (c) => {
      switch (c?.type) {
        case "evolve": return 120;
        case "mastery": return 90;
        case "skill": {
          const have = skills.find((s) => s.id === c.id);
          if (!have) return policy === "focused" ? (skills.length < 3 ? 70 : 35) : (skills.length < 6 ? 72 : 45);
          return policy === "focused" ? (c.id === main ? 110 : 55) : 65 - (have.level || 0);
        }
        case "passive": return 50 + ((build?.passives?.[c.id] || 0) > 0 ? 8 : 0);
        case "tree": return 40;
        case "respec": return 1;
        case "attribute": return 5;
        default: return 10;
      }
    };
    let best = 0;
    for (let i = 1; i < cards.length; i++) if (score(cards[i]) > score(cards[best])) best = i;
    return best;
  }

  // 遊戲讀檔時對保留角色的規則（saveTransfer 的 tF／BP／kP）：不合就會整筆丟掉，所以寫回前先檢查。
  function heroFault(hero, cls) {
    const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi, num = (v, lo) => typeof v === "number" && finite(v) && v >= lo;
    if (!hero || hero.version !== 1 || hero.cls !== cls) return "角色資料格式不符";
    if (hero.act !== 5 || !num(hero.time, 0) || hero.world?.kills !== 0 || hero.hero?.revives !== 0) return "角色狀態不是可保留的狀態";
    const r = hero.run, b = hero.build;
    if (!int(r?.level, 1, MAX_LEVEL) || !num(r.xp, 0) || !Array.isArray(r.pendingChests) || r.pendingChests.length) return "等級或經驗不正確";
    if (!b || b.level !== r.level || !Array.isArray(b.skills) || !Array.isArray(b.history)) return "技能資料不正確";
    if (b.history.filter((x) => x === "level").length !== r.level - 1) return "升級紀錄和等級對不上";
    if (new Set(b.skills.map((s) => s.id)).size !== b.skills.length || !b.skills.every((s) => typeof s.id === "string" && int(s.level, 1, 99))) return "技能等級不正確";
    if (!Object.values(b.attributes || {}).every((v) => num(v, 0))) return "屬性點不正確";
    return "";
  }

  // access＝api.game；log(level, 訊息)
  function createActors(access, log = () => {}) {
    const getGame = () => access.raw(); // 線上、專家模式未允許或 mod 已停用時是 null
    const emit = (level, msg) => { try { log(level, msg); } catch {} };
    const online = () => !getGame();
    let native = null, resolving = null, alive = true, hooks = [], gainHook = null, acting = null, party = null, campers = null;

    async function prepare() {
      if (native) return { ok: true };
      resolving ??= (async () => {
        const { url, text } = await access.source();
        const r = await resolveNative(text, url, access.importModule);
        if (r.missing.length) return { ok: false, reason: "這個遊戲版本不支援隊友（缺少 " + r.missing.join("、") + "）" };
        native = r.native;
        return { ok: true };
      })().catch((e) => ({ ok: false, reason: String(e?.message || e) }));
      const res = await resolving;
      if (!res.ok) resolving = null;
      return res;
    }

    // 營地裡站著哪些職業，就是這份遊戲檔有哪些職業（沒有資料片的玩家不會有術士）
    let seenClasses = null;
    function knownClasses(g) {
      const list = (g.camp?.heroes || []).map((h) => h.cls);
      if (list.length) seenClasses = [...new Set([...list, g.kit?.id].filter(Boolean))];
      return seenClasses || CLASSES.filter((c) => c !== "warlock");
    }
    /** 存檔裡能當隊友的職業（不含目前操作的）。fresh＝還沒練過，只有代練時可用。 */
    function roster({ includeFresh = false, includeSelf = false } = {}) {
      const g = getGame(), save = g?.save;
      if (!save || online()) return [];
      const ids = [...new Set([...Object.keys(save.heroes || {}), ...(includeFresh ? knownClasses(g) : [])])];
      const out = [];
      for (const cls of ids) {
        if (cls === g.kit?.id) continue;
        const hero = save.heroes?.[cls], rec = hero?.run?.run?.level > 1 ? hero.run : hero?.kept || null, merc = save.mercs?.[cls];
        if (!rec && !includeFresh) continue;
        out.push({ cls, level: rec?.run?.level || 1, xp: rec?.run?.xp || 0, fresh: !rec, gear: Object.values(save.equippedByClass?.[cls] || {}).filter(Boolean).length, merc: merc?.active && !merc.hired?.[merc.active]?.dead ? merc.active : null });
      }
      out.sort((a, b) => b.level - a.level);
      if (includeSelf && g.kit?.id) { const cls = g.kit.id, merc = save.mercs?.[cls]; out.push({ cls, self: true, fresh: false, level: g.level ?? g.world?.player?.level ?? 1, gear: Object.values(save.equippedByClass?.[cls] || {}).filter(Boolean).length, merc: merc?.active && !merc.hired?.[merc.active]?.dead ? merc.active : null }); }
      return out;
    }

    // ── 外觀登記 ──
    // 遊戲在換裝、開場、進營地時，會銷毀所有「不屬於主角、也不在登記名單」的外觀貼圖。
    // 隊友和營地走動用的外觀是這裡另外載入的，用到收隊為止都要在名單上；名單只有一份，所以連同營地角色的一起交。
    const looks = new Set();
    function syncLooks() {
      const g = getGame();
      if (!native?.keepLooks || !g) return;
      const list = new Set(looks);
      if (g.drawnLook) list.add(g.drawnLook);
      for (const h of g.camp?.heroes || []) list.add(h.look);
      try { native.keepLooks([...list].filter((x) => typeof x?.sheets?.has === "function")); } catch (e) { emit("error", "外觀登記失敗：" + (e?.message || e)); }
    }
    // 一載入完就登記，不可等到要用時：同時載入的其他東西還沒好之前，主角就可能換裝
    const holdLook = (look) => { if (look?.sheets) { looks.add(look); syncLooks(); } return look; };
    function freeLooks(list) { let n = 0; for (const x of list) if (x && looks.delete(x)) n++; if (n) syncLooks(); }

    // ── 建立隊友 ──
    const quietHud = new Proxy({}, { get: (_, k) => k === "skillsOpen" || k === "questLogOpen" ? false : () => undefined, set: () => true });
    function copySave(g) {
      const save = clone(g.save);
      // 遊戲的存檔函式會拒寫「模式和目前不同」的存檔：讓複本永遠不可能被寫成正式存檔。
      save.mode = g.save.mode === "hc" ? "sc" : "hc";
      return save;
    }
    async function build(g, w, cls, opts, save) {
      const n = native, kit = n.kitOf(cls);
      if (!kit) throw new Error("沒有這個職業：" + cls);
      const rec = n.heroOf(save, cls), F = Object.create(g), W = Object.create(w);
      if (!rec && !opts.fresh) throw new Error("這個職業還沒有角色");
      const level = rec?.run?.level || 1;
      own(F, "save", save); own(F, "world", W); own(F, "hud", quietHud); own(F, "steps", { tread: () => null, stop() {} });
      own(F, "hero", { kit, build: n.newBuild(kit, "normal"), xp: rec?.run?.xp || 0, level, pendingLevelUps: rec ? Math.max(0, Math.floor(rec.run?.pendingLevelUps) || 0) : 1, pendingChests: [], slotPicks: [], walkTarget: null });
      // 這兩份是遊戲的計算暫存，不可和主角共用
      own(F, "manaShown", { ...g.manaShown, gear: null, charms: null, fuel: { ...g.manaShown?.fuel } }); own(F, "vitalityShown", { ...g.vitalityShown, player: null, gear: null, charms: null });
      own(F, "deathTime", null); own(F, "moving", false); own(F, "castRest", Infinity); own(F, "drawnLook", null); own(F, "won", null); own(F, "clearing", null); own(F, "deposits", { arrive: () => 0, deposit: () => false });
      Object.defineProperty(W, "time", { get: () => w.time, set() {}, configurable: true });
      // 擊殺數與經驗球數量是整場共用的（怪量、精英群、畫面上的擊殺數都看它）
      for (const k of ["kills", "gemCount", "remains"]) Object.defineProperty(W, k, { get: () => w[k], set(v) { w[k] = v; }, configurable: true });
      // 隊友打死幕頭目時，通關事件要送回正式的場景，否則這一局永遠不會通關
      const events = [];
      Object.defineProperty(events, "push", { value(...list) { for (const e of list) { if (STAGE_EVENTS.has(e?.type)) w.events.push(e); else Array.prototype.push.call(this, e); } return this.length; } });
      for (const [k, v] of Object.entries({ events, training: true, merc: null, mana: undefined, held: [], heldPassives: {}, gearHeld: [], synergy: 1, source: null, element: null, ally: true, acting: null, meter: undefined, dealt: { elements: {}, curse: {}, aura: {} }, clone: undefined, carry: () => false, loot: (item) => w.loot?.(item) })) own(W, k, v); // 掉落物照主角的撿拾篩選標記；隊友自己不撿
      own(W, "shield", undefined); // 能量護盾的法力池：各自一份，遊戲第一次用到時才建立。沿用主角的話，隊友的回復與偷取會加到主角身上
      for (const k of FLYING) own(W, k, []);
      // 隊友打死的怪照樣算任務進度，但「頭目傷害的技能占比」「沒被頭目打到」只看主角，否則那幾個任務會永遠過不了
      let quests = null, questsOf = null;
      Object.defineProperty(W, "quests", { get() {
        if (w.quests !== questsOf) { questsOf = w.quests; quests = questsOf ? Object.create(questsOf, { bossDealt: { value() {} }, bossHit: { value() {} } }) : questsOf; }
        return quests;
      }, set() {}, configurable: true });
      const allow = new Set(["passives", "mana", "skills", "attack", "cast art", cls + " upkeep", "gear skills", ...FLYING]);
      if (opts.merc !== false) { allow.add("merc"); allow.add("merc gear skills"); }
      const errors = new Map(), rest = { down: false };
      own(F, "frameGuard", { run(label, fn) {
        // 血鴉的獎勵要趁屍體還在時判定；隊友這一步結束就會清掉屍體，所以在這裡請正式的遊戲判定
        if (label === "blood raven") { try { g.noteRaven?.(); } catch {} return undefined; }
        if (!allow.has(label) || (rest.down && !label.startsWith("merc") && !FLYING.includes(label))) return undefined; // 倒地時只剩傭兵和已經放出去的東西會動
        if (rest.only && FLYING.includes(label) !== (rest.only === "fly")) return undefined; // 合併步數時分兩段跑
        try { return label === "merc" && self && party?.opts.freeMercs !== false ? asLeader(player, mercSpot(self), fn) : fn(); } catch (e) {
          const c = (errors.get(label) || 0) + 1; errors.set(label, c);
          if (c === 1) emit("error", `隊友 ${cls} 的「${label}」出錯：${e?.message || e}`);
          if (c >= 20) allow.delete(label);
          return undefined;
        }
      }, fail() {} });
      let self = null, player = null;
      if (save.weaponSets?.[cls]?.active === 2) switchHands(save, cls); // 平常一律拿主武器
      const gear = F.equippedOf(cls) || {}, charms = F.charmsFor(cls, false);
      // 複本的模式是相反的（防止被寫成正式存檔），但專家模式不套用恰西升級：算角色數值時要用真正的模式
      const asReal = (fn) => { const flipped = save.mode; save.mode = g.save.mode; try { return fn(); } finally { save.mode = flipped; } };
      player = asReal(() => F.makePlayer(new w.player.sprite.constructor(), cls, gear, charms));
      // 和遊戲開局相同的順序：先以剛建立的等級算身上的裝備，還原等級後再由 refreshGear 重新套用一次
      const worn = n.activeGear(gear, player.level || 1, cls);
      n.applyRanks(save, F.build); // 恰西買的力量、敏捷、體力、能量：遊戲在還原技能前先加，漏掉的話隊友會比本人弱
      if (rec) { n.loadBuild(F.build, rec.build); n.replayHistory(player, rec.build.history, n.gearTotals(worn, charms)); }
      player.level = F.build.level = level; player.life = player.maxLife;
      own(F, "gearOn", worn); own(F, "charmsOn", charms); own(F, "gearOnTotals", n.gearTotals(worn, charms)); own(F, "gearOnSockets", "");
      own(W, "player", player);
      own(W, "acting", player); // 飛彈、範圍技、延遲效果會記下「誰放的」：沒記的話，命中時會套用主角的加成
      const spot = nearSpot(w, party?.actors.length || 0);
      player.x = spot.x; player.y = spot.y; player.facingX = 0; player.facingY = 1;
      own(F, "classArt", new g.classArt.constructor(g.art, g.bank));
      kit.setUp?.(W);
      asReal(() => F.refreshGear?.());
      player.life = player.maxLife;
      let look = null, joined = false;
      try {
      const [sheets] = await Promise.all([n.classSheets(kit), n.wornLook(kit, gear).then((x) => { look = holdLook(x); }), F.classArt.start?.(kit, [])]);
      const anims = look || (Object.keys(sheets?.anims || {}).length ? n.plainLook(sheets.anims, cls) : null);
      if (!anims) throw new Error("載入外觀失敗");
      F.drawnLook = anims;
      F.keepClassArt();
      try { F.borrowGearArt?.(); } catch (e) { emit("error", `隊友 ${cls} 的裝備技能無法載入：${e?.message || e}`); } // 裝備與傭兵觸發的技能：素材沒載入，遊戲就不會施放
      if (getGame()?.world !== w) { player.sprite.destroy(); return null; } // 載入期間已經離開這一局
      w.layer.addChild(player.sprite);
      if (opts.merc !== false) { try { F.bringMerc(); } catch (e) { emit("error", `隊友 ${cls} 的傭兵無法出場：${e?.message || e}`); } }
      const melee = opts.melee ?? MELEE.has(cls);
      const actor = { look, rest, drawn: new Set(), corpse: null, cls, self: !!opts.self, name: opts.name || kit.name, F, W, w, player, melee, down: null, moving: false, aiAt: 0, goal: null, turn: Math.random() < 0.5 ? -1 : 1, range: 170 + Math.random() * 70, shiftAt: 0, wander: 0, target: null, hits: new WeakSet(), hurtAt: 0, owed: 0, errors, startXp: F.xp, startLevel: level, gained: 0, kills: 0, fresh: !rec, label: null };
      nameTag(g, actor, level);
      actor.asReal = asReal; actor.reserve = reserveCasts(actor);
      self = actor; joined = true;
      return actor;
      } finally { if (!joined) freeLooks([look]); }
    }
    // ── 副手武器：和遊戲的自動換手相同，戰嘯快到期就換過去放，放完馬上換回。只動這一場的存檔複本，玩家的武器組不變 ──
    const HANDS = ["weapon", "shield"], SHOUTS = new Set(["battleOrders", "battleCommand", "shout"]), SWAP_SEC = 2;
    const SWAP_CASTS = new Set([...SHOUTS, "holyShield", "frozenArmor", "shiverArmor", "chillingArmor", "enchant", "venom", "fade", "quickness", "boneArmor", "cycloneArmor", "battleCry", "amplifyDamage", "weaken", "dimVision", "ironMaiden", "terror", "lifeTap", "decrepify", "confuse", "attract",
      "valkyrie", "shadowWarrior", "shadowMaster", "raven", "plaguePoppy", "summonSpiritWolf", "summonFenris", "summonGrizzly", "raiseSkeleton", "raiseSkeletalMage", "clayGolem", "bloodGolem", "ironGolem", "fireGolem", "revive", "grimWard"]);
    function switchHands(save, cls) {
      const sets = save.weaponSets?.[cls], worn = (save.equippedByClass ??= {})[cls] ??= {};
      if (!sets) return false;
      const next = { active: sets.active === 2 ? 1 : 2 };
      for (const k of HANDS) { if (worn[k]) next[k] = worn[k]; if (sets[k]) worn[k] = sets[k]; else delete worn[k]; }
      save.weaponSets = { ...save.weaponSets, [cls]: next };
      return true;
    }
    // 副手上有哪些技能值得換過去放：{ 技能: [裝備屬性…] }；沒有就回 null，永遠不換手
    function reserveCasts(a) {
      const n = native, set = a.F.save.weaponSets?.[a.cls];
      if (!n.gearCasts || !n.castReady || !n.shoutEnds || !set) return null;
      try {
        const hands = {}; for (const k of HANDS) if (set[k]) hands[k] = set[k];
        const own = a.F.hero.kit.skills || {}, casts = n.gearCasts(n.gearTotals(n.activeGear(hands, a.F.level || 1, a.cls), []), (id) => SWAP_CASTS.has(id), (id) => Object.hasOwn(own, id), (id) => Object.hasOwn(n.gearPassives || {}, id));
        return Object.keys(casts).length ? casts : null;
      } catch (e) { emit("error", `隊友 ${a.cls} 的副手武器無法使用：${e?.message || e}`); return null; }
    }
    function changeHands(a) {
      if (!switchHands(a.F.save, a.cls)) return;
      a.asReal(() => a.F.refreshGear?.());
      try { a.F.keepClassArt(); a.F.borrowGearArt?.(); } catch {}
      a.player.life = Math.min(a.player.life, a.player.maxLife);
    }
    function backToMain(a) { if (a.swap) { a.swap = null; changeHands(a); } }
    function weaponTurn(a, w) {
      if (!a.reserve) return;
      const n = native, now = w.time, at = (id, pick, none) => a.reserve[id].reduce((t, src) => pick(t, n.castReady(a.W, src) ?? 0), none), rest = a.swapRest ??= {};
      if (a.swap) {
        const cast = (id) => at(id, Math.max, 0) > a.swap.mark[id];
        if (!a.swap.wanted.every(cast) && now - a.swap.at < SWAP_SEC) return;
        for (const id of a.swap.wanted) { if (!cast(id)) rest[id] = now + 15; else { a.swapCasts = (a.swapCasts || 0) + 1; if (!SHOUTS.has(id)) rest[id] = now + 20; } }
        a.swapAt = now + 1; backToMain(a);
        return;
      }
      if (now < (a.swapAt || 0)) return;
      a.swapAt = now + 0.5;
      const ends = n.shoutEnds(a.W) || {}, wanted = Object.keys(a.reserve).filter((id) => !(rest[id] > now) && !a.F.build.skills.some((s) => s.id === id || (id === "battleOrders" && s.id === "battleCommand")) && !a.player.restedGear?.includes(id)
        && at(id, Math.min, Infinity) <= now && (SHOUTS.has(id) ? !(ends[id] - now >= 5) : !!a.target));
      if (!wanted.length) return;
      const mark = Object.fromEntries(wanted.map((id) => [id, at(id, Math.max, 0)]));
      changeHands(a); a.swap = { at: now, wanted, mark };
    }
    // ── 隊伍共享加成：照《暗黑破壞神 2》多人遊戲。隊友和主角互相照到靈氣，傭兵的靈氣也算；戰嘯給喊的當下在附近的人；德魯伊的靈魂照到附近的人 ──
    // 同一種只取最強的（遊戲原本就這樣算），不同種可以同時有。審判、神聖冰凍這類對怪物的效果記在怪物身上，本來就全隊共用。
    const PARTY_AURAS = new Set(["might", "blessedAim", "thorns", "concentration", "fanaticism", "prayer", "defiance", "vigor", "meditation", "resistFire", "resistCold", "resistLightning", "salvation", "cleansing"]);
    const SHOUT_RANGE = 450, SPIRIT_RANGE = 680, SILENT = { update() {}, remove() {} };
    const stateOf = (W, name) => native.skillStates(W).find(([key]) => key === name)?.[1] || null;
    const everyone = () => [{ W: party.world, player: party.world.player, hero: true, down: null }, ...party.actors];
    const alive_ = (x) => x.down === null && x.player.life > 0;
    function shareAuras(all) {
      const n = native, given = [];
      for (const a of all) {
        const lent = a.lent ??= new Map();
        for (const s of lent.values()) n.dropAura(a.W, s); // 先拿掉別人給的，才看得出哪些是他自己和他傭兵的
        if (alive_(a)) for (const x of n.aurasOf(a.W)) {
          const from = x.from === "mercenary" ? a.W.merc?.standing !== false && a.W.merc?.player : a.player;
          if (from && PARTY_AURAS.has(x.id)) given.push({ to: a, centre: from, id: x.id, level: x.level, d2Level: x.d2, caster: a.W, key: (a.hero ? "hero" : a.self ? "self" : a.cls) + (from === a.player ? ":" : ":merc:") + x.id });
        }
      }
      for (const b of all) {
        const old = b.lent, next = b.lent = new Map();
        for (const g of given) {
          if (g.to === b) continue;
          const s = old.get(g.key) || {};
          Object.assign(s, { centre: g.centre, id: g.id, level: g.level, d2Level: g.d2Level, caster: g.caster });
          next.set(g.key, s); n.addAura(b.W, s);
        }
        const drawn = next.size ? stateOf(b.W, "paladin")?.borne : null; // 靈氣的光圈只由本人畫一次
        if (drawn) for (const s of next.values()) if (drawn.get(s)?.[0] !== SILENT) drawn.set(s, [SILENT, SILENT, SILENT, SILENT]);
      }
    }
    // 對方還沒有這類技能的狀態時，用遊戲自己的技能建立，再換成別人給的內容
    function ensureState(b, name, cls, skill) {
      let s = stateOf(b.W, name);
      if (s) return s;
      const W = b.W, source = W.source, d2 = W.castD2;
      try { W.source = skill; W.castD2 = undefined; native.kitOf(cls)?.skills?.[skill]?.cast?.(W, 1); } finally { W.source = source; W.castD2 = d2; }
      s = stateOf(W, name);
      if (s?.buffs) s.buffs = {};
      if (s?.spirit) { s.spirit.sprite?.destroy?.(); s.spirit = null; }
      return s;
    }
    const power = (x) => (x.life || 0) * 100 + (x.guard || 0) * 100 + (x.defense || 0);
    function shareShouts(all, now) {
      for (const a of all) {
        const s = stateOf(a.W, "barbarian"), seen = a.shouts ??= {};
        if (!s) continue;
        for (const slot of ["shout", "orders", "command"]) {
          const x = slot === "command" ? (s.commandUntil > now ? s.commandUntil : null) : s.buffs?.[slot];
          if (!x || x === seen[slot] || party.lentBuffs.has(x) || (slot === "command" && a.lentCommand === x)) continue;
          seen[slot] = x; // 新喊的一次：只給現在在附近的人
          if (slot !== "command" && !(x.until > now)) continue;
          for (const b of all) {
            if (b === a || !alive_(b) || hypot(b.player.x - a.player.x, b.player.y - a.player.y) > SHOUT_RANGE) continue;
            const t = ensureState(b, "barbarian", "barbarian", "battleOrders");
            if (!t) continue;
            const until = slot === "command" ? x : x.skill === "battleCommand" ? x.until : 0;
            if (until > (t.commandUntil > now ? t.commandUntil : now)) { t.commandUntil = until; b.lentCommand = until; }
            if (slot === "command") continue;
            const mine = t.buffs[slot];
            if (mine && mine.until > now && power(mine) > power(x)) continue; // 弱的不蓋掉強的
            const copy = { ...x }; delete copy.mod;
            t.buffs[slot] = copy; party.lentBuffs.add(copy);
          }
        }
      }
    }
    const RANK = { oakSage: 0, heartOfWolverine: 1, spiritOfBarbs: 2 };
    function shareSpirits(all) {
      const given = [];
      for (const a of all) {
        const s = stateOf(a.W, "druid")?.spirit; if (s && s !== a.lentSpirit && alive_(a)) given.push({ a, s, at: a.player });
        // 冰霜暴躁怪的狼獾之心遊戲只加給主人：換成同等級的靈魂照給其他人（有德魯伊的靈魂時以德魯伊為先）
        const m = stateOf(a.W, "merc");
        if (m?.picks?.includes("heartOfWolverine") && !m.dead && m.body?.standing && m.stats?.level >= 18) {
          const lv = (m.stats.skills?.find((x) => x.id === "maul")?.d2Level ?? 1) + (m.player.allSkills || 0);
          given.push({ a, merc: true, at: m.player, s: { kind: "heartOfWolverine", level: lv, gear: true, d2: lv } });
        }
      }
      for (const b of all) {
        const t = stateOf(b.W, "druid"), ours = !!t?.spirit && t.spirit === b.lentSpirit;
        const best = given.filter((g) => g.a !== b && hypot(g.at.x - b.player.x, g.at.y - b.player.y) <= SPIRIT_RANGE).sort((x, y) => !!x.merc - !!y.merc || RANK[y.s.kind] - RANK[x.s.kind] || y.s.level - x.s.level)[0]?.s;
        if (t?.spirit && !ours) { b.lentSpirit = null; continue; } // 自己有靈魂就用自己的
        if (!best) { if (ours) t.spirit = null; b.lentSpirit = null; continue; }
        const state = t || ensureState(b, "druid", "druid", "oakSage");
        if (!state) continue;
        const { kind, level, gear, d2 } = best;
        if (ours && t.spirit.kind === kind) Object.assign(t.spirit, { level, gear, d2 });
        else state.spirit = b.lentSpirit = { kind, level, sprite: null, x: b.player.x, y: b.player.y, time: 0, moving: false, gear, d2 };
      }
    }
    // ── 怪物身上的易傷（弓手與亞馬遜的內視、戰吼等）全隊共用 ──
    // 遊戲每個場景各記一份，更新時用自己那份整個蓋掉怪物的 damageTaken；隊友各有一個場景，不合併就會互相蓋掉。
    // 同一種只取最強，不同種相加（和遊戲自己的算法相同）。
    function foldMarks(w, now) {
      const marks = new Map(), was = party.marks;
      for (const x of party.everyone) {
        const reg = stateOf(x.W, "curses");
        if (typeof reg?.forEach !== "function") continue;
        reg.forEach((rec, e) => {
          if (!e || e.dead || !rec?.curses?.size) return;
          let sum = marks.get(e); if (!sum) marks.set(e, sum = {});
          rec.curses.forEach((c, key) => {
            // 有些職業自己的步驟不會倒數這份清單：超過一秒沒動就由這裡倒數，不然永遠不會消失
            const old = party.markLeft.get(c);
            if (!old || c.left !== old.left || now < old.t) party.markLeft.set(c, { left: c.left, t: now });
            else if (!x.hero && now - old.t >= 1) { c.left -= now - old.t; if (!(c.left > 0)) { rec.curses.delete(key); return; } party.markLeft.set(c, { left: c.left, t: now }); }
            sum[key] = Math.max(sum[key] || 0, c.amplify || 0);
          });
        });
      }
      party.markAt = now; party.marks = new Map();
      for (const [e, sum] of marks) party.marks.set(e, 1 + Object.values(sum).reduce((t, v) => t + v, 0));
      for (const e of was?.keys() || []) if (!party.marks.has(e) && !e.dead) e.damageTaken = 1;
      for (const [e, v] of party.marks) if (!e.dead) e.damageTaken = v;
    }
    // 每名隊友動完就補回來：他那一步可能剛用自己的清單蓋掉
    function keepMarks() { if (party.marks) for (const [e, v] of party.marks) if (!e.dead && !(e.damageTaken >= v)) e.damageTaken = v; }
    function dropMarks(w) {
      if (!party?.marks) return;
      const reg = stateOf(w, "curses");
      for (const e of party.marks.keys()) { let v = 1; reg?.get?.(e)?.curses?.forEach((c) => { v += c.amplify || 0; }); if (!e.dead) e.damageTaken = v; }
      party.marks = null;
    }
    function shareMarks(w) {
      if (party.noMarks || !native.skillStates) return;
      try {
        const all = party.everyone ??= everyone(); if (all.length !== party.actors.length + 1) party.everyone = [all[0], ...party.actors];
        if (!party.marks || w.time >= party.markAt + 0.1 || w.time < party.markAt) foldMarks(w, w.time); else keepMarks();
      } catch (e) { party.noMarks = true; try { dropMarks(w); } catch {} emit("error", "怪物易傷無法共用：" + (e?.message || e)); }
    }
    function shareBuffs(w) {
      const n = native;
      if (party.noShare || !n.aurasOf || !n.skillStates || !n.addAura || !n.dropAura || w.time < (party.shareAt || 0)) return;
      party.shareAt = w.time + 0.5;
      const all = party.everyone ??= everyone();
      if (all.length !== party.actors.length + 1 || party.actors.some((a, i) => all[i + 1] !== a)) { const hero = all[0]; party.everyone = [hero, ...party.actors]; }
      try { shareAuras(party.everyone); shareShouts(party.everyone, w.time); shareSpirits(party.everyone); }
      catch (e) { stopSharing(); emit("error", "隊伍加成無法共享：" + (e?.message || e)); }
    }
    // ── 多人獎勵：怪物變強，經驗和掉寶也要跟著變多 ──
    // 原版多人規則：每多一人經驗 +50%；怪物「什麼都沒掉」的機率依人數連乘（一般怪 100／160），所以 2 人約 1.6 倍、3 人約 2 倍、8 人約 2.6 倍。
    // 這個遊戲把寶物集中在幕頭目，所以幕頭目也照這個倍數。鑰匙、精華、法典等特殊掉落不變。
    const NO_DROP = 100 / 160, BONUS_KINDS = new Set(["horde", "champion", "actBoss", "actBossQuest"]);
    const lootFactor = (mates) => (1 - NO_DROP ** (mates + 1)) / (1 - NO_DROP);
    function openRewards(w) {
      if (party.opts.rewards === false || party.rewards) return;
      const r = party.rewards = { foes: new WeakMap(), gold: new WeakSet(w.pickups || []), queue: [], extra: 0, busy: false, log: null, had: Object.getOwnPropertyDescriptor(w, "dropLog") };
      const before = w.dropLog;
      r.log = { push(x) { before?.push?.(x); if (!r.busy && BONUS_KINDS.has(x?.source)) r.queue.push(x); } };
      w.dropLog = r.log; // 遊戲每掉一件裝備都會記在這裡（平常是空的）
    }
    function reward(w) {
      openRewards(w);
      const r = party.rewards, n = native, mates = party.actors.length;
      if (!r || !mates) return;
      for (const e of w.enemies) if (e && !e.dead && e.xp > 0 && !r.foes.has(e)) { r.foes.set(e, e.xp); e.xp *= 1 + 0.5 * mates; }
      const more = lootFactor(mates) - 1;
      for (const p of w.pickups || []) if (p.kind === "gold" && !p.dead && !r.gold.has(p)) { r.gold.add(p); p.value = Math.round(p.value * (1 + more)); }
      if (!r.queue.length) return;
      const list = r.queue.splice(0);
      if (!n.dropItem || !n.dropKinds) return;
      r.busy = true;
      try {
        for (const x of list) {
          const kind = n.dropKinds[x.source === "actBossQuest" ? "actBoss" : x.source], from = w.pickups?.findLast((p) => p.item && !p.dead && p.item.name === x.name) || w.player;
          if (kind) for (let left = more; left > 0; left--) if (left >= 1 || Math.random() < left) {
            const ang = Math.random() * Math.PI * 2;
            n.dropItem(w, from.x + Math.cos(ang) * 34, from.y + Math.sin(ang) * 22, { ...kind, ...(x.ilvl > 0 ? { itemLevel: x.ilvl } : {}) }); r.extra++;
          }
        }
      } catch (e) { n.dropItem = null; emit("error", "多人掉寶加成失敗：" + (e?.message || e)); } finally { r.busy = false; }
    }
    function closeRewards() {
      const r = party?.rewards, w = party?.world;
      if (!r) return;
      party.rewards = null; party.opts.rewards = false;
      if (w.dropLog === r.log) { if (r.had) Object.defineProperty(w, "dropLog", r.had); else delete w.dropLog; }
      for (const e of w.enemies || []) if (r.foes.has(e)) e.xp = r.foes.get(e);
    }
    // 收隊或停用時，把給主角的加成收回來
    function stopSharing() {
      if (!party || party.noShare) return;
      party.noShare = true;
      for (const x of party.everyone || []) try {
        for (const s of x.lent?.values() || []) native.dropAura(x.W, s);
        x.lent = new Map();
        const b = stateOf(x.W, "barbarian"), d = stateOf(x.W, "druid");
        for (const slot of ["shout", "orders"]) if (b?.buffs?.[slot] && party.lentBuffs.has(b.buffs[slot])) delete b.buffs[slot];
        if (b && x.lentCommand && b.commandUntil === x.lentCommand) b.commandUntil = -Infinity;
        if (d?.spirit && d.spirit === x.lentSpirit) d.spirit = null;
      } catch {}
    }
    // 頭上的名字是點陣圖，等級變了要重做一張
    function nameTag(g, a, level) {
      if (!native.label || !g?.labels?.addChild) return;
      try { a.label?.destroy?.(); a.label = native.label(`${a.name} Lv.${level}`, "white"); a.label.zIndex = 1e6; a.label.visible = false; g.labels.addChild(a.label); } catch { a.label = null; }
    }
    function nearSpot(w, index) {
      const a = (index * 2 + 1) * Math.PI / MAX_ACTORS, p = w.player, x = p.x + Math.cos(a) * 125, y = p.y + Math.sin(a) * 85;
      try { return w.walls?.nearestOpen?.(x, y) || { x, y }; } catch { return { x, y }; }
    }

    // ── 左上角頭像：和官方傭兵一樣的大小、血條與位置，接在傭兵頭像下面 ──
    const FACE = { w: 46, h: 41, bar: 4, gap: 4, top: 56 };
    let strip = null;
    // 各職業沒有現成的頭像圖：從角色本人的站立畫面截取頭部，所以看得到他實際穿戴的樣子
    function facePicture(g, a) {
      try { a.F.moving = false; a.F.animateHero(a.player); } catch {}
      return spriteFace(g, a.player.sprite);
    }
    // 隊伍畫面用的頭像：出戰中的隊友、營地裡站著的角色，或玩家自己；都不在就沒有
    const faces = new Map();
    function face(cls) {
      const g = getGame();
      if (!g) return null;
      const who = (g.kit?.id === cls ? g.world?.player?.sprite : null) || party?.actors.find((a) => a.cls === cls)?.player.sprite || g.camp?.heroes?.find((h) => h.cls === cls)?.view;
      if (who && !who.destroyed) { const pic = spriteFace(g, who); if (pic) faces.set(cls, pic); }
      return faces.get(cls) || null;
    }
    function spriteFace(g, sprite) {
      // 光環、充能這類發光特效會把頭像蓋成一片白，截圖時先藏起來
      const glow = [], hide = (node, depth) => { for (const x of node?.children || []) { if (x.visible && x.blendMode === "add") { x.visible = false; glow.push(x); } else if (depth < 4) hide(x, depth + 1); } };
      try {
        hide(sprite, 0);
        const doc = access.document;
        const box = sprite.getLocalBounds(), full = g.app.renderer.extract.canvas({ target: sprite, resolution: 1 });
        const out = doc.createElement("canvas"); out.width = FACE.w * 2; out.height = FACE.h * 2;
        const c = out.getContext("2d"); c.imageSmoothingEnabled = false; c.fillStyle = "#000"; c.fillRect(0, 0, out.width, out.height);
        // 每個職業和裝備的頭部高度不同：從身體中線往下找第一個有畫面的位置
        const ox = Math.round(-box.x), oy = Math.round(-box.y), px = full.getContext("2d").getImageData(0, 0, full.width, full.height).data;
        let head = -66;
        scan: for (let y = Math.max(0, oy - 96); y < Math.min(full.height, oy - 30); y++) {
          let solid = 0; // 法杖、長矛只有一兩個像素寬，要連續夠寬才是頭
          for (let x = ox - 7; x <= ox + 7; x++) { solid = px[(y * full.width + x) * 4 + 3] > 60 ? solid + 1 : 0; if (solid >= 6) { head = y - oy; break scan; } }
        }
        c.drawImage(full, ox - 14, oy + head - 3, 28, 25, 0, 0, out.width, out.height);
        return out;
      } catch { return null; } finally { for (const x of glow) x.visible = true; }
    }
    // 一直排頭像放在官方傭兵頭像同一層，跟著介面縮放；戰鬥中和營地各用一份
    function newStrip() {
      const doc = access.document, hud = doc?.getElementById?.("hud") || doc?.body;
      if (!doc?.createElement || !hud?.appendChild) return null;
      const el = doc.createElement("div");
      Object.assign(el.style, { position: "absolute", margin: "0", left: "6px", right: "auto", top: FACE.top + "px", bottom: "auto", width: FACE.w + "px", transform: "none", display: "flex", flexDirection: "column", gap: FACE.gap + "px", pointerEvents: "none", zIndex: "3" });
      (doc.getElementById?.("merc")?.parentElement || hud).appendChild(el);
      return el;
    }
    function faceBox(into, name, pic) {
      const doc = access.document;
      const box = doc.createElement("div"), face = doc.createElement("div"), bar = doc.createElement("div"), fill = doc.createElement("div"), text = doc.createElement("div");
      Object.assign(box.style, { width: FACE.w + "px", position: "relative" });
      Object.assign(face.style, { width: FACE.w + "px", height: FACE.h + "px", background: "#000", overflow: "hidden", boxShadow: "inset 0 0 0 1px #5a4a32", position: "relative" });
      Object.assign(bar.style, { width: FACE.w + "px", height: FACE.bar + "px", background: "#000", position: "relative" });
      Object.assign(fill.style, { position: "absolute", left: "1px", top: "1px", height: "2px", background: "#18c018" });
      Object.assign(text.style, { position: "absolute", inset: "0", display: "flex", alignItems: "flex-end", justifyContent: "flex-end", padding: "0 3px 1px", font: "bold 11px/1 sans-serif", color: "#f0e2c0", textShadow: "0 0 2px #000,0 0 2px #000" });
      if (pic) { Object.assign(pic.style, { width: "100%", height: "100%", imageRendering: "pixelated", display: "block" }); face.appendChild(pic); }
      else { const t = doc.createElement("div"); t.textContent = name.slice(0, 2); Object.assign(t.style, { font: "15px/41px sans-serif", color: "#e7d4a8", textAlign: "center" }); face.appendChild(t); }
      face.appendChild(text); bar.appendChild(fill); box.appendChild(face); box.appendChild(bar); into.appendChild(box);
      return { box, face, fill, text, shown: "" };
    }
    function addFace(g, a) {
      if (!(strip ||= newStrip())) return;
      a.face = faceBox(strip, a.name, facePicture(g, a));
    }
    // 營地：已邀請的隊友也顯示頭像。list：[{cls,name,level}]，空的就收掉；內容沒變不重畫。
    // 截一張圖要好幾毫秒，工具包限制 mod 每次執行的時間：先放好框，再一張一張在背景補上
    let campStrip = null, campSign = "", campBoxes = [], campTimer = null;
    const campPics = new Map(); // 職業 -> 這次回營地截到的圖
    function campFaces(list, fresh = false) {
      const g = getGame();
      if (fresh) { campPics.clear(); campSign = ""; }
      if (!g?.camp || !list?.length) { try { campStrip?.remove?.(); } catch {} if (campTimer) clearTimeout(campTimer); campStrip = campTimer = null; campSign = ""; campBoxes = []; return 0; }
      const sign = JSON.stringify(list);
      if (campStrip && sign === campSign) { alignStrip(campStrip); return list.length; }
      try { campStrip?.remove?.(); } catch {}
      if (!(campStrip = newStrip())) return 0;
      campSign = sign;
      campBoxes = list.map((m) => { const f = faceBox(campStrip, m.name, null); f.fill.style.width = FACE.w - 2 + "px"; f.text.textContent = String(m.level); f.cls = m.cls; const pic = campPics.get(m.cls); if (pic) setPic(f, pic); return f; });
      alignStrip(campStrip); fillCamp(20);
      return list.length;
    }
    function setPic(f, src) {
      const pic = access.document.createElement("canvas"); pic.width = src.width; pic.height = src.height;
      try { pic.getContext("2d").drawImage(src, 0, 0); } catch { return; }
      Object.assign(pic.style, { width: "100%", height: "100%", imageRendering: "pixelated", display: "block" });
      f.face.replaceChildren(pic, f.text); f.done = true;
    }
    function fillCamp(wait) {
      if (campTimer) clearTimeout(campTimer);
      campTimer = setTimeout(() => {
        campTimer = null;
        try {
          if (!alive || !campStrip || !getGame()?.camp) return;
          // 走路中截到的姿勢會歪：先放上去，等他站定再換一張
          const walks = (cls) => !!campers?.list.find((c) => c.h.cls === cls)?.goal;
          const f = campBoxes.find((x) => !x.done && !x.tried) || campBoxes.find((x) => x.moving && !walks(x.cls)) || campBoxes.find((x) => !x.done);
          if (f) {
            const moving = walks(f.cls), pic = face(f.cls);
            if (pic) { campPics.set(f.cls, pic); setPic(f, pic); f.moving = moving; } else f.tried = true; // 外觀還沒載入完：稍後再試
          }
          if (campBoxes.some((x) => !x.done && !x.tried)) fillCamp(60); else if (campBoxes.some((x) => !x.done || x.moving)) fillCamp(1500);
        } catch {}
      }, wait);
    }
    // 遊戲的介面層是置中縮放的 800×600：量實際位置，靠到和官方傭兵頭像同一直線
    let lastAlignEl = null, lastAlignW = 0, lastAlignH = 0;
    function alignStrip(el) {
      if (!el) return;
      const win = access.document?.defaultView;
      const vw = win?.innerWidth || 0, vh = win?.innerHeight || 0;
      if (el === lastAlignEl && vw > 0 && vw === lastAlignW && vh === lastAlignH) return;
      const at = el.getBoundingClientRect?.();
      if (!(at?.width > 0)) return;
      lastAlignEl = el; lastAlignW = vw; lastAlignH = vh;
      const scale = at.width / FACE.w, want = 6 * scale;
      if (Math.abs(at.left - want) > 1) el.style.left = (parseFloat(el.style.left) || 0) + (want - at.left) / scale + "px";
    }
    function paintFaces() {
      if (party.actors.length && (party.paints = (party.paints || 0) + 1) % 30 === 1) alignStrip(strip);
      for (const a of party.actors) {
        const f = a.face;
        if (!f) continue;
        const share = a.down === null ? Math.max(0, Math.min(1, a.player.life / a.player.maxLife)) : 0, label = a.down === null ? String(a.F.level) : Math.max(1, Math.ceil(party.opts.reviveSec - a.down)) + "s", shown = Math.round(share * 44) + label;
        if (f.shown === shown) continue;
        f.shown = shown;
        f.fill.style.width = Math.round(share * 44) + "px"; f.fill.style.background = share > 0.66 ? "#18c018" : share > 0.33 ? "#d8b020" : "#d02818";
        f.face.style.filter = a.down === null ? "" : "brightness(.35)"; f.text.textContent = label;
      }
    }
    // ── 對話泡泡：畫在戰鬥特效上面，才看得清楚；用真實時間計，加速時也一樣 ──
    const talk = new Map(); // 角色 -> { el, until }
    let talkHost = null;
    const clock = () => access.now();
    function hush(who) {
      const t = talk.get(who);
      if (!t) return;
      talk.delete(who);
      try { t.el.remove(); } catch {}
      if (!talk.size && talkHost) { try { talkHost.remove(); } catch {} talkHost = null; }
    }
    function speak(who, line, seconds) {
      const doc = access.document;
      if (!doc?.createElement || !doc.body?.appendChild || typeof line !== "string" || !line.trim()) return false;
      hush(who);
      if (!talkHost) {
        talkHost = doc.createElement("div");
        Object.assign(talkHost.style, { position: "fixed", inset: "0", overflow: "hidden", pointerEvents: "none", zIndex: "2" });
        doc.body.appendChild(talkHost);
      }
      const el = doc.createElement("div");
      el.textContent = line.trim().slice(0, 60);
      Object.assign(el.style, { position: "absolute", left: "0", top: "0", visibility: "hidden", maxWidth: "240px", padding: "3px 10px", font: "14px/1.45 'Microsoft JhengHei','Noto Sans TC',sans-serif", color: "#f4e6c4", background: "rgba(20,15,9,.9)", border: "1px solid #8a744a", borderRadius: "9px", textAlign: "center", whiteSpace: "normal", width: "max-content" });
      talkHost.appendChild(el);
      const ms = Math.max(1, Math.min(10, Number(seconds) || 4)) * 1000;
      talk.set(who, { el, until: clock() + ms });
      // 離開營地或關卡後不再逐格重畫，到時間一樣要收掉
      const timer = setTimeout(() => { if (talk.get(who)?.el === el) hush(who); }, ms + 300); timer?.unref?.();
      return true;
    }
    function paintTalk(g, list) {
      if (!talk.size) return;
      const now = clock(), layer = g.layer?.position, scale = g.scale || 1;
      for (const { who, x, y } of list) {
        const t = talk.get(who);
        if (!t) continue;
        if (now >= t.until || !layer) { hush(who); continue; }
        t.el.style.transform = `translate(${Math.round(x * scale + layer.x)}px,${Math.round(y * scale + layer.y)}px) translate(-50%,-100%)`;
        t.el.style.visibility = "visible";
      }
    }
    /** 讓某個職業說一句話：戰鬥中的隊友，或站在營地的角色。 */
    function say(cls, line, seconds = 4) {
      const g = getGame();
      if (!alive || online() || !g) return false;
      const a = party?.world === g.world && party.actors.find((x) => x.cls === cls);
      if (a) return speak(a, line, seconds);
      const c = campers?.camp === g.camp && campers?.list.find((x) => x.h.cls === cls);
      return c ? speak(c, line, seconds) : false;
    }
    function dropFaces() { try { strip?.remove?.(); } catch {} strip = null; }

    // ── 每一步 ──
    // 隊友自己走位：各打各的目標、邊打邊繞、閃開投射物和怪群，沒怪時在附近巡邏；離玩家超過 LEASH 就跑回來。
    const PAIN_SEC = 3; // 最近掉血速度的觀察時間
    // 戰鬥設定（每名隊友各自選）：好戰＝自己跑出去找怪，快倒了才退；防禦＝待在玩家旁邊躲怪；智慧＝看情況在兩者之間切換。
    const TACTICS = {
      aggressive: { leash: 640, sight: 560, keep: 70, weak: 0.2 },
      balanced: { leash: 430, sight: 400, keep: 105, weak: 0.35 },
      defensive: { leash: 240, guard: true },
    };
    const STANCES = ["smart", "aggressive", "defensive"];
    const stanceOf = (a) => STANCES.includes(party?.opts.stance?.[a.cls]) ? party.opts.stance[a.cls] : "smart";
    // 附近的怪每秒大約能打掉自己幾成血（三隻貼身，或一發最痛的投射物）：還沒受傷就先知道打不打得過
    function peril(a, w) {
      const p = a.player, me = w.player; let shot = 0; const top = [0, 0, 0];
      for (const e of w.enemies) if (e && !e.dead && e.rank !== "breakable" && hypot(e.x - me.x, e.y - me.y) < 640) { const d = e.damage || 0; if (d > top[0]) { top[0] = d; top.sort((x, y) => x - y); } } // 最痛的三隻
      if (w.hostiles.length < 400) for (const h of w.hostiles) if (h && !h.dead) shot = Math.max(shot, h.damage || 0);
      const cut = 1 - Math.min(50, p.damageReduced || 0) / 100;
      return Math.max((top[0] + top[1] + top[2]) * 0.5 * cut, shot * 0.5) * (p.damageTaken || 1) * party.opts.damageTaken / (p.maxLife || 1);
    }
    // 智慧：等級差太多、剛倒過、血少、掉血太快，或近戰碰到幾下就會打死自己的怪就防禦；血多又打得贏才好戰；玩家危險時回來幫忙；其他時候照平常打
    function moodOf(a, w) {
      const stance = stanceOf(a);
      if (stance !== "smart") return a.mood = stance;
      const p = a.player, me = w.player, now = w.time, life = p.life / (p.maxLife || 1), rate = (a.pain || 0) / PAIN_SEC, left = rate > 0 ? life / rate : Infinity;
      if (now >= (a.perilAt || 0)) { a.perilAt = now + 1; a.peril = Math.max(peril(a, w), (a.peril || 0) * 0.9); } // 慢慢忘，不會因為怪剛好死光就衝出去
      const bad = now < (a.guardUntil || 0) || (a.melee && a.peril > (a.mood === "defensive" ? 0.7 : 1)) || a.F.level + 25 < (getGame()?.level || 0) || life < 0.45 || left < 3.5;
      if (bad) { a.moodAt = now + 2; return a.mood = "defensive"; } // 危險時馬上退，不必等
      if (a.mood && now < (a.moodAt || 0)) return a.mood;
      if (a.mood === "defensive" && (life < 0.8 || left < 10)) return a.mood; // 養好再上，不會在門檻上來回跑
      a.moodAt = now + 2;
      // 進出的門檻要錯開，才不會跑出去又馬上折返
      const hero = me.maxLife > 0 ? me.life / me.maxLife : 1, on = a.mood === "aggressive";
      return a.mood = life > (on ? 0.5 : 0.8) && left > (on ? 6 : 15) && hero > (on ? 0.35 : 0.6) && a.peril < (on ? 0.6 : 0.35) ? "aggressive" : "balanced";
    }
    // 防禦：在玩家身邊挑最安全的位置（離怪遠、不在彈道上、不和其他隊友疊在一起）
    function guard(a, w) {
      const p = a.player, me = w.player, foes = [], shots = [];
      for (const e of w.enemies) if (e && !e.dead && e.rank !== "breakable" && hypot(e.x - me.x, e.y - me.y) < 420) foes.push(e);
      if (w.hostiles.length < 400) for (const h of w.hostiles) { const v = h && !h.dead ? hypot(h.vx || 0, h.vy || 0) : 0; if (v >= 1 && hypot(h.x - me.x, h.y - me.y) < 420) shots.push([h, h.vx / v, h.vy / v]); }
      const danger = (x, y) => {
        let n = hypot(x - p.x, y - p.y) * 0.0015;
        for (const e of foes) { const d = hypot(e.x - x, e.y - y) - (e.radius || 12); if (d < 170) { const f = 1 - Math.max(0, d) / 170; n += f * f * (e.rank === "boss" || e.rank === "actBoss" ? 2.5 : 1); } }
        for (const [h, ux, uy] of shots) { const dx = x - h.x, dy = y - h.y, along = dx * ux + dy * uy; if (along > 0 && along < 260 && Math.abs(dx * uy - dy * ux) < 30) n += 0.9; }
        for (const o of party.actors) if (o !== a && o.down === null && hypot(o.player.x - x, o.player.y - y) < 34) n += 0.12;
        return n;
      };
      let best = null, low = Infinity;
      const near = hypot(p.x - me.x, p.y - me.y) < 190;
      if (near) { best = { x: p.x, y: p.y }; low = danger(p.x, p.y) * 1.4 - 0.08; } // 目前的位置夠安全就不亂動
      for (const r of [70, 140, 210]) for (let i = 0; i < 12; i++) {
        const ang = (i + (r === 140 ? 0.5 : 0)) * Math.PI / 6, x = me.x + Math.cos(ang) * r, y = me.y + Math.sin(ang) * r * 0.8, n = danger(x, y) + danger((x + p.x) / 2, (y + p.y) / 2) * 0.4; // 也看路上危不危險
        if (n >= low) continue;
        const open = w.walls?.nearestOpen?.(x, y); // 牆裡面的點不能選
        if (open && hypot(open.x - x, open.y - y) > 12 || w.walls?.clearWay && !w.walls.clearWay(p.x, p.y, x, y)) continue; // 隔著牆的也不選，會卡在牆邊
        low = n; best = { x, y };
      }
      a.goal = best && hypot(best.x - p.x, best.y - p.y) >= 6 ? best : near ? null : { x: me.x, y: me.y };
    }
    function think(a, w) {
      const p = a.player, me = w.player, now = w.time, gap = hypot(me.x - p.x, me.y - p.y);
      const tactic = TACTICS[moodOf(a, w)], LEASH = tactic.leash;
      if (tactic.guard) { a.target = null; a.wander = 0; guard(a, w); return; }
      if (p.life < p.maxLife * tactic.weak) a.retreat = true; else if (p.life > p.maxLife * 0.55) a.retreat = false; // 退下來就養到過半再上
      const weak = !!a.retreat;
      const inLeash = (x, y) => { // 目的地一律拉回玩家附近
        const dx = x - me.x, dy = y - me.y, d = hypot(dx, dy) || 1, max = LEASH * 0.9;
        return d > max ? { x: me.x + dx / d * max, y: me.y + dy / d * max } : { x, y };
      };
      // 威脅：貼身的怪和快打到自己的投射物，往反方向退
      let ax = 0, ay = 0, crowd = 0;
      const keep = a.melee ? 0 : tactic.keep;
      let best = Infinity, target = null;
      for (const e of w.enemies) {
        if (!e || e.dead || e.rank === "breakable") continue;
        const dx = p.x - e.x, dy = p.y - e.y, d = hypot(dx, dy) || 1;
        if (d < keep + (e.radius || 12)) { const f = 1 - d / (keep + 40); ax += dx / d * f; ay += dy / d * f; crowd++; }
        if (hypot(e.x - me.x, e.y - me.y) > tactic.sight) continue;
        const taken = party.actors.reduce((n, o) => n + (o !== a && o.target === e && o.down === null ? 1 : 0), 0);
        const big = e.rank === "boss" || e.rank === "actBoss";
        // 打過的目標稍微優先（不來回換），別人在打的往後排（才會散開），頭目大家一起打
        const cost = d - (e === a.target ? 70 : 0) + (big ? -240 : taken * 130 - (e.rank && e.rank !== "normal" ? 80 : 0));
        if (cost < best) { best = cost; target = e; }
      }
      if (w.hostiles.length < 400) for (const h of w.hostiles) {
        if (!h || h.dead) continue;
        const dx = p.x - h.x, dy = p.y - h.y, d = hypot(dx, dy) || 1, v = hypot(h.vx || 0, h.vy || 0);
        if (d > 130 || v < 1 || (dx * h.vx + dy * h.vy) <= 0) continue;
        const side = Math.sign(dx * h.vy - dy * h.vx) || a.turn, miss = Math.abs(dx * h.vy - dy * h.vx) / v;
        if (miss < 34) { ax += h.vy / v * side * 0.9; ay -= h.vx / v * side * 0.9; } // 往彈道側面閃
      }
      a.target = target;
      if (gap > LEASH) { a.goal = { x: me.x + (p.x - me.x) / gap * 170, y: me.y + (p.y - me.y) / gap * 170 }; a.wander = 0; return; }
      const flee = hypot(ax, ay);
      if (flee > 0.25 && (!a.melee || weak)) { a.goal = inLeash(p.x + ax / flee * 110, p.y + ay / flee * 110); return; }
      if (weak) { // 受重傷：躲到玩家後面，離怪遠一點
        const e = target, dx = e ? me.x - e.x : -(me.steerX || 0), dy = e ? me.y - e.y : -(me.steerY || 1), d = hypot(dx, dy) || 1;
        a.goal = { x: me.x + dx / d * 130, y: me.y + dy / d * 95 };
        return;
      }
      if (target) {
        const dx = p.x - target.x, dy = p.y - target.y, d = hypot(dx, dy) || 1, reach = (a.melee ? 40 : a.range) + (target.radius || 0);
        if (d > reach * 1.25) { a.goal = inLeash(target.x + dx / d * reach * 0.85, target.y + dy / d * reach * 0.85); return; }
        // 在射程內：每隔一下換位置，遠程繞圈、近戰繞到側面，不站著不動
        if (now >= a.shiftAt) {
          a.shiftAt = now + (a.melee ? 1.1 : 0.7) + Math.random() * 0.9;
          if (Math.random() < 0.25) a.turn = -a.turn;
          const ang = Math.atan2(dy, dx) + a.turn * (a.melee ? 0.9 : 0.5) * (0.6 + Math.random() * 0.8);
          a.goal = inLeash(target.x + Math.cos(ang) * reach * 0.9, target.y + Math.sin(ang) * reach * 0.9);
        }
        return;
      }
      // 沒有怪：在玩家四周巡邏，玩家在移動就偏向前方
      const onRoad = hypot(me.x - (a.sawX ?? me.x), me.y - (a.sawY ?? me.y)) > 6;
      a.sawX = me.x; a.sawY = me.y;
      if (now >= a.wander || (onRoad && gap > 260)) {
        a.wander = now + 1.2 + Math.random() * 2.2;
        const ang = onRoad ? Math.atan2(me.steerY || 0, me.steerX || 1) + (Math.random() - 0.5) * 2.4 : Math.random() * Math.PI * 2, r = 110 + Math.random() * 190;
        a.goal = { x: me.x + Math.cos(ang) * r, y: me.y + Math.sin(ang) * r * 0.75 };
      }
    }
    function walk(a, w, dt) {
      const p = a.player, me = w.player;
      const far = hypot(me.x - p.x, me.y - p.y);
      if (far > 900) { const s = nearSpot(w, party.actors.indexOf(a)); p.x = s.x; p.y = s.y; a.goal = null; return; }
      a.moving = false;
      if (!a.goal) { p.stillFor = (p.stillFor || 0) + dt; return; }
      const dx = a.goal.x - p.x, dy = a.goal.y - p.y, d = hypot(dx, dy);
      if (d < 6) { a.goal = null; return; }
      const speed = Math.max(p.speed || 150, far > 220 ? (me.speed || 150) * 1.15 : 0), len = Math.min(d, speed * dt), ux = dx / d, uy = dy / d, x0 = p.x, y0 = p.y;
      const parts = w.walls?.slide ? Math.max(1, Math.ceil(len / 6)) : 1;
      for (let i = 0; i < parts; i++) {
        const next = w.walls?.slide ? w.walls.slide(p.x, p.y, ux * len / parts, uy * len / parts) : { x: p.x + ux * len, y: p.y + uy * len };
        p.x = next.x; p.y = next.y;
      }
      const mx = p.x - x0, my = p.y - y0, m = hypot(mx, my);
      if (m > 0.01) { a.moving = true; p.facingX = p.steerX = mx / m; p.facingY = p.steerY = my / m; p.stride = (p.stride || 0) + dt * (a.F.drawnLook?.stride || 14); p.stillFor = 0; }
    }
    function hurt(a, amount, type) {
      const p = a.player;
      if (!(amount > 0) || a.down !== null) return;
      const cut = type ? Math.min(75, p.resist?.[type] || 0) : Math.min(50, p.damageReduced || 0);
      if (!type && (p.block || 0) > 0 && Math.random() * 100 < Math.min(50, p.block)) return;
      const lost = amount * (p.damageTaken || 1) * (1 - cut / 100) * party.opts.damageTaken;
      p.life -= lost; a.pain = (a.pain || 0) + lost / (p.maxLife || 1);
      p.hurtFlash = 0.15;
    }
    // 敵人的目標清單不對外開放，所以隊友承受的傷害用簡化方式算：碰到的投射物，以及貼身的敵人。
    function takeHits(a, w, dt) {
      const p = a.player;
      if (w.hostiles.length < 500) for (const h of w.hostiles) {
        if (!h || h.dead || !(h.damage > 0) || a.hits.has(h)) continue;
        if (hypot(h.x - p.x, h.y - p.y) <= (h.radius || 6) + (p.radius || 12)) { a.hits.add(h); hurt(a, h.damage, h.effect?.type && { cold: "cold", fire: "fire", ltng: "lightning", pois: "poison" }[h.effect.type]); }
      }
      a.hurtAt += dt;
      if (a.hurtAt < 0.5) return;
      let n = 0;
      for (const e of w.enemies) {
        if (n >= 3) break;
        if (!e || e.dead || e.rank === "breakable" || hypot(e.x - p.x, e.y - p.y) > (e.radius || 12) + 34) continue;
        n++; hurt(a, (e.damage || 0) * 0.5 * a.hurtAt, null); // damage 已經含怪物的強度倍率（might），不可再乘一次
      }
      a.hurtAt = 0;
    }
    function fall(a) {
      const now = party.world.time; a.falls = now - (a.fellAt ?? -Infinity) > 180 ? 1 : a.falls + 1; a.fellAt = now; a.pain = 0; a.retreat = false; // 三分鐘沒倒就重新算
      backToMain(a);
      a.down = 0; a.rest.down = true; a.moving = false; a.goal = null; a.player.life = 0; a.player.action = null; a.F.deathTime = 0;
      // 記下最後一格死亡動作，復活後原地留下屍體用
      const s = a.player.sprite;
      try { own(s, "show", function (...args) { a.shown = args; return Object.getPrototypeOf(s).show.apply(this, args); }); } catch {}
      party.opts.onDown?.(a.cls);
    }
    // 復活後屍體留在原地，最後幾秒淡出；每個隊友最多一具
    function clearCorpse(a) { const c = a.corpse; a.corpse = null; try { if (c && !c.sprite.destroyed) c.sprite.destroy({ children: true }); } catch {} }
    function leaveCorpse(a, w) {
      clearCorpse(a);
      const s = a.player.sprite;
      try { delete s.show; } catch {}
      if (!a.shown) return;
      try {
        const body = new s.constructor();
        body.worn = s.worn; body.show(...a.shown);
        body.position.set(a.player.x, a.player.y); body.zIndex = a.player.y - CORPSE_UNDER;
        w.layer.addChild(body); a.corpse = { sprite: body, age: 0 };
      } catch {}
      a.shown = null;
    }
    function rise(a, w) {
      const s = nearSpot(w, party.actors.indexOf(a));
      leaveCorpse(a, w);
      a.down = null; a.rest.down = false; a.player.x = s.x; a.player.y = s.y; a.player.life = a.player.maxLife; a.player.action = null; a.F.deathTime = null;
      a.guardUntil = w.time + Math.min(120, 8 * 2 ** (a.falls || 1)); // 智慧：倒過越多次，復活後越久才再上前
      party.opts.onRise?.(a.cls);
    }
    function regroup(w) {
      party.actors.forEach((a, i) => {
        const s = nearSpot(w, i), p = a.player;
        a.falls = a.pain = a.peril = a.guardUntil = a.perilAt = a.moodAt = 0; a.fellAt = undefined; a.mood = null; a.retreat = false; // 換地圖重新判斷
        clearFlying(a); clearCorpse(a); p.x = s.x; p.y = s.y; p.action = null; a.goal = a.target = null; if (a.mind) a.mind.target = a.mind.post = null; a.aiAt = 0; a.hits = new WeakSet();
        if (a.down === null) p.life = p.maxLife;
        const s0 = p.sprite; if (s0 && !s0.destroyed && !s0.parent) w.layer?.addChild?.(s0);
        const m = a.W.merc?.player; if (m) { m.x = s.x + 20; m.y = s.y + 20; }
      });
    }
    function stepParty(g, dt) {
      const w = g.world;
      if (!party || party.world !== w || g.camp || g.state === "dead" || !(dt > 0)) return;
      const t0 = access.now(), step = Object.getPrototypeOf(g).stepWorld;
      party.steps++; shareMarks(w);
      // 換幕、進出農場或崔斯特姆時場景物件沿用同一個：全員跟到主角身邊，丟掉上一張地圖的目標
      const place = [w.act, !!w.farm, !!w.tristram, g.difficulty].join();
      if (party.place !== place) { if (party.place !== undefined) regroup(w); party.place = place; }
      for (const a of party.actors) {
        const p = a.player;
        p.animTime = (p.animTime || 0) + dt; p.hurtFlash = Math.max(0, (p.hurtFlash || 0) - dt);
        if (a.corpse) { a.corpse.age += dt; if (a.corpse.sprite.destroyed || a.corpse.age >= CORPSE_SEC) clearCorpse(a); else a.corpse.sprite.alpha = Math.min(1, (CORPSE_SEC - a.corpse.age) / 5); }
        if (a.down !== null) {
          a.down += dt; a.F.deathTime = a.down;
          if (a.down >= party.opts.reviveSec) { rise(a, w); continue; }
          if (a.W.merc) { a.F.moving = false; acting = a; try { step.call(a.F, dt, ZERO); } catch {} acting = null; p.life = 0; a.F.deathTime = a.down; }
          continue;
        }
        a.pain = (a.pain || 0) * Math.exp(-dt / PAIN_SEC);
        takeHits(a, w, dt);
        if (p.life <= 0) { fall(a); continue; }
        p.life = Math.min(p.maxLife, p.life + ((p.regen || 0) + p.maxLife * 0.01) * dt);
        a.aiAt -= dt;
        if (a.aiAt <= 0) { a.aiAt = (a.mood === "defensive" ? 0.1 : 0.16) + Math.random() * 0.08; think(a, w); }
        walk(a, w, dt);
        try { weaponTurn(a, w); } catch (e) { a.reserve = null; try { backToMain(a); } catch {} emit("error", `隊友 ${a.cls} 換副手武器失敗：${e?.message || e}`); }
        a.owed += dt;
        // 負擔過重時合併步長（冷卻時間不會少算），隊友輪流分攤。飛行物最多隔一步就要動，不然看起來一頓一頓
        const turn = party.steps + party.actors.indexOf(a);
        if (party.every > 2 && turn % party.every) {
          a.flyOwed = (a.flyOwed || 0) + dt;
          if (turn % 2 === 0) { a.rest.only = "fly"; acting = a; try { step.call(a.F, a.flyOwed, ZERO); } catch {} acting = null; a.rest.only = null; a.flown = (a.flown || 0) + a.flyOwed; a.flyOwed = 0; }
          continue;
        }
        if (party.every === 2 && turn % 2) continue;
        const d = a.owed, fly = d - (a.flown || 0); a.owed = a.flown = a.flyOwed = 0; a.F.moving = a.moving;
        // 滿級隊友直接打死的怪不會掉經驗球：主角還沒滿級時補給主角（隊友由既有的分享一起拿到）
        const owed = a.F.level >= MAX_LEVEL && (g.level || 0) < MAX_LEVEL ? (party.watch || []).filter((e) => !e.dead) : null;
        acting = a;
        if (fly < d - 1e-6) { a.rest.only = "fly"; try { step.call(a.F, fly, ZERO); } catch {} a.rest.only = "act"; }
        try { step.call(a.F, d, ZERO); } catch (e) { if (!a.failed) { a.failed = String(e?.stack || e).slice(0, 300); emit("error", `隊友 ${a.cls} 更新失敗：${e?.message || e}`); } }
        acting = null; a.rest.only = null; keepMarks();
        p.life = Math.min(p.life, p.maxLife);
        if (owed) { let xp = 0; for (const e of owed) xp += killXp(e); if (xp > 0) try { g.gainXp(xp * tierXp(w)); } catch {} }
      }
      if (party) { shareKills(g, w); reward(w); shareBuffs(w); }
      party.ms += (access.now()) - t0;
      if (party.steps % 120 === 0) {
        party.avg = party.ms / 120; party.ms = 0;
        if (party.avg > STEP_BUDGET_MS) party.every = Math.min(4, party.every + 1); else if (party.avg < STEP_BUDGET_MS / 3) party.every = Math.max(1, party.every - 1);
      }
      party.saveAt += dt;
      if (party.saveAt >= 60) { party.saveAt = 0; commit(); }
    }
    function drawParty(g) {
      if (!party || party.world !== g.world) return;
      for (const a of party.actors) {
        const p = a.player, s = p.sprite;
        if (!s || s.destroyed) continue;
        s.position.set(p.x, p.y); s.zIndex = a.down === null ? p.y : p.y - CORPSE_UNDER; s.tint = p.hurtFlash > 0 && a.down === null ? 16736352 : 16777215;
        a.F.moving = a.moving;
        try { a.F.animateHero(p); } catch {}
        if (a.label && !a.label.destroyed) { a.label.position.set(p.x, p.y - (a.down === null ? 96 : 44)); a.label.visible = true; a.label.alpha = a.down === null ? 1 : 0.45; }
      }
      paintFaces();
      paintTalk(g, party.actors.map((a) => ({ who: a, x: a.player.x, y: a.player.y - 104 })));
    }

    // ── 經驗與升級 ──
    function levelUps(a) {
      const n = native, F = a.F, b = F.build, p = a.player;
      for (let i = 0; i < 60 && F.pendingLevelUps > 0; i++) {
        F.pendingLevelUps--;
        const cards = n.levelCards(b, a.W, undefined, n.weaponOf(p));
        if (!cards?.length || n.onlyPoints(cards)) n.bankPoints(b); else n.takeCard(b, a.W, cards[chooseCard(cards, b, party.opts.skills)]);
        try { n.placePoints(b, p); } catch {}
      }
      try { F.keepClassArt(); F.borrowGearArt?.(); } catch {}
    }
    function shareXp(g, amount) {
      if (!party || party.world !== g.world || !(amount > 0)) return;
      const gain = Object.getPrototypeOf(g).gainXp;
      for (const a of party.actors) {
        const share = a.self ? 1 : party.opts.xpShare;
        if (a.down !== null || a.F.level >= MAX_LEVEL || !(share > 0)) continue;
        const before = a.F.level;
        a.gained += amount * share;
        try { gain.call(a.F, amount * share); if (a.F.pendingLevelUps > 0) levelUps(a); } catch (e) { if (!a.xpFailed) { a.xpFailed = true; emit("error", `隊友 ${a.cls} 取得經驗失敗：${e?.message || e}`); } }
        if (a.F.level > before) { a.player.life = a.player.maxLife; a.dirty = true; nameTag(g, a, a.F.level); party.opts.onLevel?.(a.cls, a.F.level); }
      }
    }
    const killXp = (e) => e.dead && e.life <= 0 && !e.summoned && e.rank !== "breakable" && e.xp > 0 ? e.xp : 0;
    // 遊戲的恐怖層經驗倍率（20261224.1：1＋層數/100），擊殺時就乘進經驗球
    // 工欲善其事原版不給經驗：隊友和主角都不可因此得到
    const tierXp = (w) => w.craft ? 0 : 1 + (Number(w.terror?.tier) || 0) / 100;
    /** 主角滿級時遊戲不會掉經驗球：改看這一步裡新死掉的怪，把牠們的經驗分給隊友。 */
    function shareKills(g, w) {
      if (!(party.opts.xpShare > 0) && !party.actors.some((a) => a.self) || !Array.isArray(w.enemies)) return;
      const watch = party.watch ??= [];
      if ((g.level || 0) >= MAX_LEVEL && !party.actors.some((a) => (a.F?.level || 0) < MAX_LEVEL)) {
        if (watch.length) watch.length = 0;
        return;
      }
      if ((g.level || 0) >= MAX_LEVEL) {
        let xp = 0;
        for (const e of watch) xp += killXp(e);
        if (xp > 0) shareXp(g, xp * tierXp(w));
      }
      watch.length = 0;
      for (const e of w.enemies) if (e && !e.dead) watch.push(e);
    }
    /** 把隊友得到的經驗、等級、技能寫回該職業原本的欄位；裝備、倉庫、進度一律不碰。 */
    function commit() {
      const g = getGame(), done = [];
      if (!party || !g?.save || online() || party.opts.xpShare <= 0 || party.hardcore) return done;
      for (const a of party.actors) {
        const mine = { level: a.F.level, xp: a.F.xp };
        if (a.self || a.cls === g.kit?.id || !(a.gained > 0) || !ahead(mine, a.saved)) continue;
        try {
          const shot = clone(native.snapshot(a.F.runHost()));
          const fault = heroFault(shot, a.cls);
          if (fault) throw new Error(fault);
          const heroes = g.save.heroes ??= {}, hero = heroes[a.cls] ??= {};
          let wrote = false;
          for (const key of ["kept", "run"]) {
            const old = hero[key];
            if (!old?.run || ahead(old.run, shot.run)) continue; // 存檔裡的已經比較高就不動
            hero[key] = { ...old, run: { ...old.run, xp: shot.run.xp, level: shot.run.level, pendingLevelUps: Math.max(0, a.F.pendingLevelUps || 0) }, build: clone(shot.build) };
            wrote = true;
          }
          if (!wrote && a.fresh && !hero.kept && !hero.run) { hero.kept = { ...shot, difficulty: "normal", time: 0, run: { xp: shot.run.xp, level: shot.run.level, pendingLevelUps: 0, pendingChests: [], buildFullAt: null } }; wrote = true; }
          if (wrote) { a.saved = mine; done.push({ cls: a.cls, level: shot.run.level, xp: shot.run.xp }); }
        } catch (e) { emit("error", `隊友 ${a.cls} 的經驗沒有寫回：${e?.message || e}`); }
      }
      return done;
    }

    // ── 掛接與生命週期 ──
    function hook(g) {
      if (hooks.length) return true;
      const kit = { wrapMethod: access.wrap, inChain: access.inChain };
      hooks = [
        kit.wrapMethod(g, "stepWorld", (original) => function (dt, intent) { const r = original.call(this, dt, intent); try { stepParty(this, dt); } catch (e) { emit("error", "隊伍更新失敗：" + (e?.message || e)); dismiss(); } return r; }),
        kit.wrapMethod(g, "draw", (original) => function (...args) {
          // 不論從哪條路離開（傳送門、結算、換場），一離開這一局就收隊並寫回經驗
          try { if (party && this.world !== party.world) dismiss(); else drawParty(this); } catch {}
          return original.apply(this, args);
        }),
        // 通關與陣亡時遊戲先在這裡存檔、之後才換場：先把隊友的經驗寫回，硬碟上才會有
        typeof g.bankGold === "function" ? kit.wrapMethod(g, "bankGold", (original) => function (...args) { try { if (party && party.world === this.world) commit(); } catch {} return original.apply(this, args); }) : null,
        kit.wrapMethod(g, "leaveRun", (original) => function (...args) { if (this.state === "paused") dismiss(); return original.apply(this, args); }),
        // 記下隊友那一步加進畫面的圖（傭兵、召喚物），中途收隊時才收得掉
        typeof g.world?.layer?.addChild === "function" ? kit.wrapMethod(g.world.layer, "addChild", (original) => function (...list) {
          if (acting) { const drawn = acting.drawn; for (const x of list) drawn.add(x); if (drawn.size > 600) for (const x of drawn) if (x.destroyed) drawn.delete(x); }
          return original.apply(this, list);
        }) : null,
      ].filter(Boolean);
      // 經驗加成（遊戲修改）可能在外面再包一層而拆不掉：同一個遊戲只裝一次，沒有隊伍時直接放行
      if (!gainHook || gainHook.object !== g || !kit.inChain?.(g.gainXp, gainHook.wrapper)) {
        gainHook = kit.wrapMethod(g, "gainXp", (original) => function (amount) {
          const r = original.call(this, amount);
          if (!((this.level || 0) >= MAX_LEVEL)) shareXp(this, amount); // 滿級時改由擊殺計算（shareKills）
          return r;
        });
      }
      return true;
    }
    function unhook() {
      for (const h of [...hooks].reverse()) { try { h.restore(); } catch {} } hooks = [];
      try { if (gainHook?.restore()) gainHook = null; } catch {}
    }
    // ── 傭兵獨立行動 ──
    // 遊戲的傭兵每一步都看主人的位置：離主人 180 以上就丟掉目標跟回去，沒事就站到主人背後。
    // 所以傭兵那一步把主人換成他自己的「據點」：有怪就在目標旁邊，沒怪就在主人附近走動；據點永遠離主人不遠。
    // 離得太遠或受了重傷時不給據點，照原版回到主人背後（太遠時遊戲會直接拉回來）。
    const MERC_LEASH = 380, MERC_ROAM = 240, MERC_FAR = 420, MERC_REACH = 400, MERC_SHOOT = 210, MERC_RANGED = new Set(["rogue", "ironWolf"]);
    const minds = new Set(); // 所有傭兵正在盯的目標：盡量分頭打
    function mercPost(m, w, body, center, ranged) {
      const p = body?.player, now = w.time;
      if (!p || !(p.life > 0)) { m.target = m.post = null; return null; }
      const share = p.life / (p.maxLife || 1);
      m.tired = m.tired ? share < 0.6 : share < 0.3;
      const away = hypot(p.x - center.x, p.y - center.y);
      m.back = m.back ? away > MERC_ROAM : away > MERC_FAR; // 落後太多就先趕回來，回到附近才再自己行動
      if (m.tired || m.back) { m.target = m.post = null; return null; }
      const near = (e) => e && !e.dead && e.life > 0 && e.rank !== "breakable" && hypot(e.x - center.x, e.y - center.y) < MERC_LEASH && hypot(e.x - p.x, e.y - p.y) < MERC_REACH; // 據點離傭兵 440 以上遊戲會直接瞬移
      if (!near(m.target) || now >= (m.at || 0) || now < (m.at || 0) - 1) { // 每半秒重選一次
        m.at = now + 0.5; let best = Infinity, pick = null;
        for (const e of w.enemies) {
          if (!near(e)) continue;
          let d = hypot(e.x - p.x, e.y - p.y) - (e === m.target ? 40 : 0);
          for (const o of minds) if (o !== m && o.target === e) d += 90;
          if (d < best) { best = d; pick = e; }
        }
        m.target = pick;
      }
      const e = m.target;
      if (e) {
        m.post = null;
        const dx = p.x - e.x, dy = p.y - e.y, d = hypot(dx, dy), ux = d > 1 ? dx / d : 1, uy = d > 1 ? dy / d : 0;
        if (!ranged) { const gap = Math.min(d, (e.radius || 12) + 30); return { x: e.x + ux * gap, y: e.y + uy * gap }; }
        if (d > 120 && d < 270) return { x: p.x, y: p.y }; // 射得到就站定
        const x = e.x + ux * MERC_SHOOT, y = e.y + uy * MERC_SHOOT, far = hypot(x - center.x, y - center.y), k = far > MERC_LEASH ? MERC_LEASH / far : 1;
        return { x: center.x + (x - center.x) * k, y: center.y + (y - center.y) * k };
      }
      if (!m.post || now >= m.postAt || now < m.postAt - 10 || hypot(m.post.x - center.x, m.post.y - center.y) > MERC_ROAM) {
        const ang = Math.random() * Math.PI * 2, far = 90 + Math.random() * 120, x = center.x + Math.cos(ang) * far, y = center.y + Math.sin(ang) * far;
        try { m.post = w.walls?.nearestOpen?.(x, y) || { x, y }; } catch { m.post = { x, y }; }
        m.postAt = now + 2.5 + Math.random() * 4;
      }
      return m.post;
    }
    /** 傭兵那一步期間把主人移到據點；面向固定，主人轉身時傭兵才不會跟著換位置。 */
    function asLeader(player, at, fn) {
      if (!at) return fn();
      const { x, y, facingX, facingY } = player;
      player.x = at.x; player.y = at.y; player.facingX = 0; player.facingY = 1;
      try { return fn(); } finally { player.x = x; player.y = y; player.facingX = facingX; player.facingY = facingY; }
    }
    const rangedMerc = (W, save, cls) => { let kind = null; try { kind = native?.skillStates ? stateOf(W, "merc")?.kind : null; } catch {} return kind ? !kind.melee : MERC_RANGED.has(save?.mercs?.[cls]?.active); };
    function mercSpot(a) {
      const m = a.mind ||= {}; minds.add(m);
      return mercPost(m, a.W, a.W.merc, a.down === null ? a.player : a.w.player, a.ranged ??= rangedMerc(a.W, a.F.save, a.cls)); // 主人倒地時改跟著主角
    }
    // 主角自己的傭兵：沒帶隊友時也一樣獨立行動
    let lead = null;
    function leadMerc(on) {
      const g = getGame();
      if (lead && (!on || lead.guard !== g?.frameGuard)) { try { lead.hook.restore(); } catch {} minds.delete(lead.mind); lead = null; }
      if (!on || lead || typeof g?.frameGuard?.run !== "function") return !!lead;
      const mind = {}, mine = lead = { guard: g.frameGuard, mind, hook: null };
      mine.hook = access.wrap(g.frameGuard, "run", (original) => function (label, fn, ...rest) {
        const w = g.world;
        if (label !== "merc" || lead !== mine || g.camp || !w?.merc?.standing || !w.player || online()) return original.call(this, label, fn, ...rest);
        let at = null; try { at = mercPost(mind, w, w.merc, w.player, rangedMerc(w, g.save, g.kit?.id)); } catch (e) { emit("error", "傭兵無法獨立行動：" + (e?.message || e)); leadMerc(false); }
        minds.add(mind);
        return original.call(this, label, () => asLeader(w.player, at, fn), ...rest);
      });
      return true;
    }
    // 換地圖時丟掉還在飛的東西（遊戲會清主角的，隊友這一份要自己清）
    function clearFlying(a) {
      for (const k of FLYING) for (const o of a.W[k].splice(0)) { if (!o || typeof o !== "object") continue; o.dead = true; try { const s = o.sprite || o.gfx; if (s && !s.destroyed) s.visible = false; } catch {} }
    }
    // 只藏起沒有人在管的圖。不可銷毀：怪物身上的特效也可能是隊友那一步加的，正式場景之後還會用到。
    function hideOrphans(a) {
      const w = a.w, held = new Set();
      for (const k of ["projectiles", "rings", "zones", "flashes", "missiles", "hostiles", "pickups", "corpses", "enemies", "remains"]) for (const o of Array.isArray(w[k]) ? w[k] : []) if (o?.sprite) held.add(o.sprite);
      for (const x of a.drawn) if (!x.destroyed && !held.has(x)) x.visible = false;
      a.drawn.clear();
    }
    function drop(a) {
      hush(a); clearCorpse(a); minds.delete(a.mind); try { clearFlying(a); } catch {}
      try { if (getGame()?.world === a.w) hideOrphans(a); } catch {}
      try { a.label?.destroy?.(); } catch {}
      try { if (a.W.merc) a.W.merc.standing = false; } catch {}
      try { a.player.sprite?.destroy?.({ children: true }); } catch {}
      freeLooks([a.look]); // 圖先收掉才放開
    }
    /** 帶隊友進場。members：[{cls,name?,fresh?}]，最多七人（連自己一場八人）。 */
    async function assemble(members, opts = {}) {
      if (!alive || online()) return { ok: false, reason: "只能在單機使用" };
      const ready = await prepare();
      if (!ready.ok) return ready;
      dismiss();
      const g = getGame(), w = g?.world;
      if (!w || g.camp) return { ok: false, reason: "還沒進入關卡" };
      const mine = party = { world: w, lentBuffs: new WeakSet(), markLeft: new WeakMap(), since: w.time, actors: [], opts: { xpShare: 0, skills: "balanced", reviveSec: REVIVE_SEC, damageTaken: 0.5, merc: true, ...opts }, steps: 0, ms: 0, avg: 0, every: 1, saveAt: 0, hardcore: g.save.mode === "hc" };
      if (!hook(g)) { party = null; return { ok: false, reason: "遊戲版本不支援" }; }
      const save = copySave(g), failed = [];
      for (const m of members.slice(0, MAX_ACTORS)) {
        if (!m?.cls || (m.cls === g.kit?.id) !== (m.self === true) || mine.actors.some((a) => a.cls === m.cls)) continue;
        try {
          if (m.self) try { const shot = clone(native.snapshot(g.runHost())); if (shot?.run && shot?.build) (save.heroes ??= {})[m.cls] = { ...save.heroes?.[m.cls], kept: shot, run: shot }; } catch {}
          const a = await build(g, w, m.cls, { ...m, fresh: m.fresh || (m.self && !native.heroOf(save, m.cls)), merc: mine.opts.merc }, save);
          if (party !== mine) { if (a) drop(a); return { ok: false, reason: "已離開關卡" }; }
          if (a) { a.saved = { level: a.startLevel, xp: a.startXp }; mine.actors.push(a); if (a.fresh || a.F.pendingLevelUps > 0) levelUps(a); addFace(g, a); }
        } catch (e) { failed.push({ cls: m.cls, reason: String(e?.message || e) }); emit("error", `隊友 ${m.cls} 無法出場：${e?.message || e}`); }
      }
      return { ok: mine.actors.length > 0, members: mine.actors.map((a) => a.cls), failed };
    }
    function dismiss() {
      const p = party;
      if (!p) return [];
      const saved = commit();
      if (native) { stopSharing(); try { dropMarks(p.world); } catch {} closeRewards(); }
      party = null;
      for (const a of p.actors) drop(a);
      dropFaces();
      unhook();
      return saved;
    }
    // 換場後舊隊伍要到下一次繪製才收掉：不是這一場的就當作沒有，怪物強度才不會套到上一場的人數
    const status = () => party && party.world === (getGame()?.world ?? party.world) ? { steps: party.steps, avgMs: +party.avg.toFixed(3), every: party.every, members: party.actors.map((a) => ({ cls: a.cls, self: a.self, level: a.F.level, stance: stanceOf(a), mood: a.mood || null, peril: +(a.peril || 0).toFixed(2), xp: a.F.xp, gained: a.gained, life: Math.round(a.player.life), maxLife: Math.round(a.player.maxLife), down: a.down === null ? null : Math.max(0, Math.ceil(party.opts.reviveSec - a.down)), merc: !!a.W.merc?.standing, x: Math.round(a.player.x - party.world.player.x), y: Math.round(a.player.y - party.world.player.y), moving: a.moving, errors: [...a.errors], failed: a.failed || null })) } : null;

    // 給 CLI 與問題回報看的完整狀態：每名隊友與傭兵這一場的傷害（傷害統計和主角分開記）
    function report() {
      const s = status();
      if (!s) return null;
      const damage = (meter) => {
        const out = { own: 0, merc: 0, top: [] }, list = [...(meter?.list || [])].filter((x) => x.damage > 0).sort((a, b) => b.damage - a.damage);
        for (const x of list) out[/^merc/i.test(String(x.key)) ? "merc" : "own"] += x.damage;
        out.top = list.slice(0, 5).map((x) => ({ skill: String(x.key), damage: Math.round(x.damage) }));
        return { ...out, own: Math.round(out.own), merc: Math.round(out.merc) };
      };
      const mercOf = (W, owner, mind) => W.merc?.standing && W.merc.player ? { away: Math.round(hypot(W.merc.player.x - owner.x, W.merc.player.y - owner.y)), life: +(W.merc.player.life / (W.merc.player.maxLife || 1)).toFixed(2), hunting: !!mind?.target } : null;
      return { ...s, seconds: Math.round(party.world.time - party.since), hero: damage(party.world.meter), heroMerc: mercOf(party.world, party.world.player, lead?.mind), rewards: party.rewards ? { xp: 1 + 0.5 * party.actors.length, loot: +lootFactor(party.actors.length).toFixed(2), extraItems: party.rewards.extra } : null, members: s.members.map((m, i) => ({ ...m, mercNow: mercOf(party.actors[i].W, party.actors[i].player, party.actors[i].mind), secondSet: party.actors[i].reserve ? { casts: Object.keys(party.actors[i].reserve), used: party.actors[i].swapCasts || 0, inHand: !!party.actors[i].swap } : null, damage: damage(party.actors[i].W.meter) })) };
    }

    // ── 營地走路：自己找繞得過去的路（遊戲的營地沒有給其他角色用的找路功能，走直線會卡在牆邊） ──
    const CELL_X = 20, CELL_Y = 14, ROUTE_NODES = 1500;
    // 兩點之間直線走不走得過去
    function clearLine(walk, a, b) {
      const n = Math.max(1, Math.ceil(hypot(b.x - a.x, b.y - a.y) / 5));
      for (let i = 1; i <= n; i++) if (!walk(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n)) return false;
      return true;
    }
    /** 從 from 走到 to 的轉折點（最後一點就是 to）；走不到回 null。先找離牆有一點距離的路，沒有才貼著牆走。 */
    function route(walk, from, to) {
      if (!walk(to.x, to.y)) return null;
      const wide = (x, y) => walk(x, y) && walk(x - 8, y) && walk(x + 8, y) && walk(x, y - 6) && walk(x, y + 6);
      return findRoute(wide, walk, from, to) || (!wide(from.x, from.y) || !wide(to.x, to.y) ? findRoute(walk, walk, from, to) : null);
    }
    function findRoute(walk, near, from, to) { // walk＝路上的標準，near＝起點與終點附近放寬
      const straight = clearLine(walk, from, to);
      if (straight) return [{ x: to.x, y: to.y }];
      const cells = new Map(), open1 = (i, j) => { const k = i + "," + j; let v = cells.get(k); if (v === undefined) { const p = at(i, j); cells.set(k, v = walk(p.x, p.y)); } return v; };
      const at = (i, j) => ({ x: from.x + i * CELL_X, y: from.y + j * CELL_Y }), ti = Math.round((to.x - from.x) / CELL_X), tj = Math.round((to.y - from.y) / CELL_Y);
      const rest = (i, j) => hypot((i - ti) * CELL_X, (j - tj) * CELL_Y), id = (i, j) => i + "," + j;
      const seen = new Map([["0,0", { i: 0, j: 0, g: 0, f: rest(0, 0), from: null }]]), open = [seen.get("0,0")];
      const push = (n) => { let k = open.push(n) - 1; while (k > 0) { const p = (k - 1) >> 1; if (open[p].f <= n.f) break; open[k] = open[p]; k = p; } open[k] = n; };
      const pop = () => { const top = open[0], n = open.pop(); if (open.length) { let k = 0; for (;;) { let c = 2 * k + 1; if (c >= open.length) break; if (c + 1 < open.length && open[c + 1].f < open[c].f) c++; if (open[c].f >= n.f) break; open[k] = open[c]; k = c; } open[k] = n; } return top; };
      for (let count = 0; open.length && count < ROUTE_NODES; count++) {
        const n = pop(), here = n.from ? at(n.i, n.j) : from;
        if (n.done) { count--; continue; }
        n.done = true;
        if (hypot(here.x - to.x, here.y - to.y) < 34 && clearLine(near, here, to)) {
          const path = [{ x: to.x, y: to.y }];
          for (let k = n; k.from; k = k.from) path.unshift(at(k.i, k.j));
          const out = []; let a = from; // 拉直：看得到更遠的轉折點就跳過中間的
          for (let k = 0; k < path.length;) { let far = k; for (let m = Math.min(path.length - 1, k + 24); m > k; m--) if (clearLine(walk, a, path[m])) { far = m; break; } out.push(a = path[far]); k = far + 1; }
          return out;
        }
        for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
          if (!di && !dj) continue;
          const i = n.i + di, j = n.j + dj, key = id(i, j), old = seen.get(key), g = n.g + hypot(di * CELL_X, dj * CELL_Y);
          if (old && (old.done || old.g <= g)) continue;
          const spot = at(i, j);
          if (!open1(i, j) || !near((here.x + spot.x) / 2, (here.y + spot.y) / 2)) continue;
          const next = { i, j, g, f: g + rest(i, j), from: n };
          if (old) old.done = true;
          seen.set(key, next); push(next);
        }
      }
      return null;
    }

    /** 從 from 走得到的附近格子（一次填滿）。逐點找路在牆多的營地會重複撞牆，一進營地就卡超過時間上限。 */
    function reachable(walk, from, rx, ry) {
      const I = Math.floor(rx / CELL_X), J = Math.floor(ry / CELL_Y), seen = new Set(["0,0"]), queue = [[0, 0]], out = [];
      for (let k = 0; k < queue.length; k++) {
        const [i, j] = queue[k], x = from.x + i * CELL_X, y = from.y + j * CELL_Y;
        if (k) out.push({ x, y });
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const a = i + di, b = j + dj, key = a + "," + b;
          if (Math.abs(a) > I || Math.abs(b) > J || seen.has(key)) continue;
          if (!walk(from.x + a * CELL_X, from.y + b * CELL_Y) || !walk(x + di * CELL_X / 2, y + dj * CELL_Y / 2)) continue;
          seen.add(key); queue.push([a, b]);
        }
      }
      return out;
    }
    const pickSpot = (spots, from, ok) => { for (let n = 0; n < 40 && spots.length; n++) { const p = spots[Math.floor(Math.random() * spots.length)], d = hypot(p.x - from.x, (p.y - from.y) / 0.55); if (d >= 150 && ok(p)) return p; } return null; };

    // ── 營地：讓站在營火旁的其他角色走動 ──
    function startCamp(opts = {}) {
      const g = getGame();
      if (!alive || online() || !g?.camp?.heroes?.length || campers?.camp === g.camp) return false;
      stopCamp();
      knownClasses(g);
      const camp = g.camp, view = camp.view, list = [];
      for (const h of camp.heroes) {
        const ob = view.obstacles?.find((o) => o && o.x === h.x && o.y === h.y);
        list.push({ h, home: { x: h.x, y: h.y }, look: h.look, idle: h.idle, fire: h.fire, ob, obHome: ob && { x: ob.x, y: ob.y }, wait: Math.random() * 4, goal: null, walkMode: null });
      }
      // 營火離傳送點很遠：一進營地就讓他們散在玩家附近，不必等他們走過來
      const me = g.world.player, taken = [], walk = (x, y) => !view.canWalk || view.canWalk(x, y);
      const free = reachable(walk, me, 420, 231); // 牆的另一側也算「可以站」，所以只挑走得到的
      for (const c of list) {
        const p = pickSpot(free, me, (q) => !taken.some((t) => hypot(t.x - q.x, t.y - q.y) < 70));
        if (!p) continue;
        taken.push(p); placeCamper(c, p.x, p.y); c.h.fire = { x: me.x, y: me.y };
        if (c.ob) { c.ob.x = -1e7; c.ob.y = -1e7; }
      }
      campers = { camp, list, mercs: [], hook: access.wrap(g, "updateCamp", (original) => function (dt) { const r = original.call(this, dt); try { stepCamp(this, dt); } catch (e) { emit("error", "營地角色更新失敗：" + (e?.message || e)); stopCamp(); } return r; }) };
      if (!campers.hook) { campers = null; return false; }
      prepare().then(async (r) => {
        if (!r.ok || campers?.camp !== camp) return;
        if (opts.mercs !== false) {
          const save = copySave(g);
          for (const [cls, ref] of [[g.kit?.id, g.world.player], ...list.map((c) => [c.h.cls, c.h])]) { try { const m = campMerc(g, save, cls, ref); if (m) campers.mercs.push(m); } catch (e) { emit("error", `營地傭兵無法出場（${cls}）：${e?.message || e}`); } }
        }
        if (!native.idleLook) return;
        for (const c of list) {
          if (campers?.camp !== camp) return;
          const kit = native.kitOf(c.h.cls), mode = kit?.modes?.run;
          if (!mode) { c.note = "沒有走路動作"; continue; }
          // 只載入走路這一組動作，不載整套外觀
          const look = holdLook(await native.idleLook({ ...kit, modes: { ...kit.modes, idle: mode } }, g.equippedOf(c.h.cls)).then(async (x) => { if (x) return x; const s = await native.classSheets(kit); return s?.anims?.[mode] ? native.plainLook({ [mode]: s.anims[mode] }, c.h.cls) : null; }).catch((e) => { c.note = String(e?.message || e); return null; })); // 術士沒有分層外觀，遊戲自己也是退回整張的
          if (campers?.camp !== camp) return freeLooks([look]);
          c.walkLook = look; c.note ||= look ? "" : "沒有外觀"; if (look && !look.anims?.[mode]) c.note = "外觀沒有 " + mode + "：" + Object.keys(look.anims || {});
          if (look?.anims?.[mode] && campers?.camp === camp && !c.h.view.destroyed) { c.h.look = { ...c.look, anims: { ...c.look.anims, [mode]: look.anims[mode] } }; c.walkMode = mode; c.stride = look.stride; }
        }
      });
      return true;
    }
    // 營地裡的傭兵：替每個角色（含玩家自己）建一個只跑傭兵步驟的分身，讓傭兵照原版的方式跟著走
    function campMerc(g, save, cls, ref) {
      const rec = save.mercs?.[cls], hired = rec?.active && rec.hired?.[rec.active];
      if (!hired || hired.dead) return null;
      const w = g.world, F = Object.create(g), W = Object.create(w), level = native.heroOf(save, cls)?.run?.level || 1;
      const p = { cls, level, x: ref.x, y: ref.y, facingX: 0, facingY: 1, steerX: 0, steerY: 1, stillFor: 0, radius: 12, life: 1, maxLife: 1, speed: 150, damageTaken: 1, regen: 0 };
      own(F, "save", save); own(F, "world", W); own(F, "hud", quietHud); own(F, "hero", { kit: native.kitOf(cls), build: { skills: [], passives: {}, attributes: {} }, xp: 0, level, pendingLevelUps: 0, pendingChests: [], slotPicks: [], walkTarget: null });
      own(F, "keepVitality", () => {}); own(F, "heroMana", () => ({ maxMana: 0 })); own(F, "manaShown", { fuel: {} });
      own(F, "frameGuard", { run: (label, fn) => label === "merc" ? fn() : undefined, fail() {} });
      Object.defineProperty(W, "time", { get: () => w.time, set() {}, configurable: true });
      for (const k of ["events", "enemies", "projectiles", "rings", "zones", "flashes", "missiles", "corpses", "hostiles", "pickups"]) own(W, k, []);
      own(W, "player", p); own(W, "merc", null); own(W, "training", true); own(W, "mana", undefined); own(W, "meter", undefined);
      // 記下傭兵自己加進畫面的圖，停用時才清得乾淨
      const sprites = new Set(), layer = w.layer;
      own(W, "layer", new Proxy(layer, { get(t, k) { if (k === "addChild") return (...c) => { for (const x of c) sprites.add(x); return t.addChild(...c); }; const v = Reflect.get(t, k, t); return typeof v === "function" ? v.bind(t) : v; }, set: (t, k, v) => Reflect.set(t, k, v, t) }));
      F.bringMerc();
      return { F, W, p, ref, sprites, layer };
    }
    function stepCampMercs(g, dt) {
      const step = Object.getPrototypeOf(g).stepWorld;
      for (const m of campers.mercs) {
        if (m.bad) continue;
        const dx = m.ref.x - m.p.x, dy = m.ref.y - m.p.y, d = hypot(dx, dy);
        if (d > 0.05) { m.p.facingX = m.p.steerX = dx / d; m.p.facingY = m.p.steerY = dy / d; }
        m.p.x = m.ref.x; m.p.y = m.ref.y;
        try { step.call(m.F, dt, ZERO); } catch (e) { m.bad = true; emit("error", "營地傭兵無法顯示：" + (e?.message || e)); }
      }
    }
    function placeCamper(c, x, y) {
      const h = c.h, n = h.labels?.length || 0;
      h.x = x; h.y = y; h.view.position.set(x, y); h.view.zIndex = y;
      h.labels?.forEach?.((l, i) => l.position.set(x, y - 80 - (n - 1 - i) * 16));
    }
    function campSpots(camp) {
      const v = camp.view, out = [];
      for (const s of [v.stash, v.waypoint, ...(v.npcs || [])]) if (finite(s?.x) && finite(s?.y)) out.push({ x: s.x, y: s.y });
      return out;
    }
    function stepCamp(g, dt) {
      const camp = g.camp;
      if (!campers || camp !== campers.camp || g.swapping) { if (campers && camp !== campers.camp) stopCamp(); return; }
      const spots = campSpots(camp), view = camp.view, me = g.world.player, walk = (x, y) => !view.canWalk || view.canWalk(x, y);
      stepCampMercs(g, dt);
      paintTalk(g, campers.list.map((c) => ({ who: c, x: c.h.x, y: c.h.y - 84 })));
      for (const c of campers.list) {
        const h = c.h;
        if (h.view.destroyed) continue;
        if (!c.walkMode) continue;
        if (!c.goal) {
          c.wait -= dt;
          if (c.wait > 0) continue;
          // 一半的時間在玩家看得到的附近活動，其他時候去倉庫、傳送點、商人或營火旁
          const r = Math.random(), near = r < 0.5, base = near ? { x: me.x, y: me.y } : r < 0.85 && spots.length ? spots[Math.floor(Math.random() * spots.length)] : c.home;
          const a = Math.random() * Math.PI * 2, d = near ? 110 + Math.random() * 190 : 55 + Math.random() * 60, x = base.x + Math.cos(a) * d, y = base.y + Math.sin(a) * d * 0.7;
          const path = route(walk, h, { x, y });
          if (path) { c.goal = { x, y, base }; c.path = path; c.stuck = c.slow = c.lost = 0; c.best = Infinity; }
          else {
            c.wait = Math.min(1.6, 0.4 * (1 + (c.lost || 0) / 2)); // 一直走不到就隔久一點再試
            // 怎麼選都走不到，代表人被關在牆裡：放回玩家附近走得到的地方
            if ((c.lost = (c.lost || 0) + 1) >= 8) { c.lost = 0; const spot = pickSpot(reachable(walk, me, 260, 143), me, () => true); if (spot) placeCamper(c, spot.x, spot.y); }
          }
          continue;
        }
        while (c.path.length > 1 && hypot(c.path[0].x - h.x, c.path[0].y - h.y) < 6) { c.path.shift(); c.best = Infinity; }
        const aim = c.path[0], dx = aim.x - h.x, dy = aim.y - h.y, d = hypot(dx, dy), len = Math.min(d, 120 * dt);
        let next = d > 0.01 ? { x: h.x + dx / d * len, y: h.y + dy / d * len } : { x: h.x, y: h.y };
        if (d > 0.01 && native?.campStep) next = native.campStep(view.grid, h.x, h.y, dx / d * len, dy / d * len, view.obstacles.filter((o) => !campers.list.some((x) => x.ob === o)));
        const moved = hypot(next.x - h.x, next.y - h.y);
        c.stuck = moved < len * 0.3 ? c.stuck + dt : 0;
        c.slow = d < c.best - 1 ? 0 : c.slow + dt; c.best = Math.min(c.best, d); // 貼著牆滑、沒有更接近也算卡住
        if (c.path.length > 1 || d >= 4) if (c.stuck > 0.25 || c.slow > 0.8) { // 被擋住：從現在的位置重找一次，還是不行就換目標，不在牆邊罰站
          free: for (const r of [7, 12, 18]) for (let k = 0; k < 8; k++) { // 勾在牆角：先挪到離牆遠一點的旁邊
            const x = h.x + Math.cos(k * Math.PI / 4) * r, y = h.y + Math.sin(k * Math.PI / 4) * r;
            if (walk(x, y) && walk(x - 8, y) && walk(x + 8, y) && walk(x, y - 6) && walk(x, y + 6)) { placeCamper(c, x, y); break free; }
          }
          const again = c.goal.again ? null : route(walk, h, c.goal);
          if (again) { c.goal.again = true; c.path = again; c.stuck = c.slow = 0; c.best = Infinity; } else { h.idle = c.idle; c.goal = null; c.wait = 0.2; }
          continue;
        }
        if (d < 4 && c.path.length === 1) { h.idle = c.idle; h.fire = { x: c.goal.base.x, y: c.goal.base.y }; c.goal = null; c.wait = 4 + Math.random() * 14; continue; }
        placeCamper(c, next.x, next.y);
        if (c.ob) { c.ob.x = -1e7; c.ob.y = -1e7; } // 走動時不擋玩家的路
        h.idle = c.walkMode; h.fire = { x: h.x + dx, y: h.y + dy };
      }
    }
    function stopCamp() {
      const c = campers;
      campers = null;
      if (!c) return;
      try { c.hook?.restore?.(); } catch {}
      for (const m of c.mercs) { // 傭兵的圖由分身場景持有；離開營地時遊戲會清掉整個圖層，這裡處理中途停用
        try { for (const x of m.sprites) if (!x.destroyed) x.destroy(); } catch {}
      }
      const walk = c.list.map((x) => x.walkLook);
      for (const x of c.list) {
        hush(x);
        if (x.h.view.destroyed) continue;
        x.h.look = x.look; x.h.idle = x.idle; x.h.fire = x.fire; x.h.x = x.home.x; x.h.y = x.home.y;
        try { x.h.view.position.set(x.home.x, x.home.y); x.h.view.zIndex = x.home.y; const n = x.h.labels?.length || 0; x.h.labels?.forEach?.((l, i) => l.position.set(x.home.x, x.home.y - 80 - (n - 1 - i) * 16)); } catch {}
        if (x.ob) { x.ob.x = x.obHome.x; x.ob.y = x.obHome.y; }
      }
      freeLooks(walk);
    }
    function destroy() { alive = false; stopCamp(); dismiss(); leadMerc(false); campFaces(null); unhook(); }
    // 身上空著的裝備格（盾牌不算：雙手武器本來就沒有）；只讀，給台詞用
    function bare(cls) {
      try { const worn = getGame()?.equippedOf?.(cls) || {}; return ["weapon", "head", "body", "gloves", "belt", "boots", "amulet", "ring1", "ring2"].filter((k) => !worn[k]?.base); } catch { return []; }
    }
    const count = () => party && party.world === (getGame()?.world ?? party.world) ? party.actors.length : 0;
    const api = { prepare, roster, assemble, dismiss, commit, status, count, report, setStances: (map) => { if (party) party.opts.stance = { ...map }; }, face, say, bare, startCamp, stopCamp, leadMerc, campFaces, destroy, route,
      // 自動地圖用的即時座標（唯讀）：隊友、陣亡屍體位置、各隊友傭兵
      automapMembers: () => party && party.world === (getGame()?.world ?? party.world)
        ? party.actors.map((a) => ({
            id: a.self ? "self" : a.cls,
            cls: a.cls,
            self: !!a.self,
            name: a.name,
            x: a.player.x,
            y: a.player.y,
            down: a.down !== null,
            merc: a.W.merc?.standing && (a.W.merc.player || finite(a.W.merc.x))
              ? { x: a.W.merc.player?.x ?? a.W.merc.x, y: a.W.merc.player?.y ?? a.W.merc.y }
              : null,
          }))
        : [],
      // 營地角色現在的狀況（診斷與實機測試用）
      camp: () => campers && { heroes: campers.list.map((c) => ({ cls: c.h.cls, x: c.h.x, y: c.h.y, walking: !!c.goal, path: c.path?.length || 0, mode: c.walkMode, note: c.note })), mercs: campers.mercs.map((m) => ({ cls: m.p.cls, x: m.W.merc?.player?.x ?? m.W.merc?.x, y: m.W.merc?.player?.y ?? m.W.merc?.y, bad: !!m.bad })) } };
    return api;
  }
  return { createActors, resolveNative, chooseCard, heroFault, ahead };
})();
