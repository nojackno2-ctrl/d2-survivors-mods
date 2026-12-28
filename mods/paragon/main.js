// @include core.js
// @include d2kit.js
// @include panel.js
// @include char-panel.js

// 圖示用官方技能圖（玩家電腦上的 d2/ui/skillicons-*.png）：[圖檔, 第幾格]
const P_ICONS = {
  rows: [
    [["pal", 10], ["bar", 10], ["pal", 26], ["pal", 36]],
    [["bar", 14], ["sor", 0], ["bar", 44], ["ass", 52]],
    [["pal", 46], ["pal", 48], ["sor", 8], ["pal", 54]],
    [["sor", 44], ["nec", 48], ["ass", 18], ["sor", 38]]
  ],
  nodes: {
    strike: ["pal", 0], pierce: ["sor", 54], power: ["pal", 14], weapon: ["bar", 14],
    guard: ["pal", 42], vitality: ["bar", 10], recovery: ["pal", 54], immortal: ["sor", 2], blood: ["nec", 48],
    fortune: ["ama", 4], hunter: ["ama", 0],
    skill: ["ass", 18], momentum: ["bar", 54]
  }
};
const P_TEXT = {
  title: ["巔峰等級", "Paragon Levels", "パラゴンレベル", "정복자 레벨"],
  short: ["巔峰", "Paragon", "パラゴン", "정복자"],
  tabs: [["核心", "攻擊", "防禦", "通用"], ["Core", "Attack", "Defense", "Utility"], ["基本", "攻撃", "防御", "補助"], ["핵심", "공격", "방어", "보조"]],
  catNames: [
    { off: "攻擊", def: "防禦", uti: "通用", spec: "特殊" },
    { off: "Attack", def: "Defense", uti: "Utility", spec: "Special" },
    { off: "攻撃", def: "防御", uti: "補助", spec: "特殊" },
    { off: "공격", def: "방어", uti: "보조", spec: "특수" }
  ],
  rows: [
    [["主屬性", "體力", "移動速度", "突破抗性"], ["武器傷害", "技能傷害", "攻擊速度", "施放速度"], ["生命", "全抗性", "物理減傷", "生命恢復"], ["法力", "擊殺回復", "巔峰經驗", "拾取範圍"]],
    [["Primary", "Vitality", "Movement", "Resist floor"], ["Weapon damage", "Skill damage", "Attack speed", "Cast speed"], ["Life", "All resistance", "Damage reduction", "Life regeneration"], ["Mana", "Life/Mana on kill", "Paragon XP", "Pickup radius"]],
    [["主能力", "生命力", "移動速度", "耐性突破"], ["武器ダメージ", "スキルダメージ", "攻撃速度", "詠唱速度"], ["ライフ", "全耐性", "物理軽減", "ライフ回復"], ["マナ", "撃破時回復", "経験値", "拾得範囲"]],
    [["주 능력치", "활력", "이동 속도", "저항 돌파"], ["무기 피해", "기술 피해", "공격 속도", "시전 속도"], ["생명력", "모든 저항", "물리 피해 감소", "생명력 회복"], ["마나", "처치 시 회복", "경험치", "획득 범위"]]
  ],
  attrs: [["力量", "敏捷", "精力"], ["Strength", "Dexterity", "Energy"], ["筋力", "敏捷", "エネルギー"], ["힘", "민첩", "에너지"]],
  nodes: {
    strike: ["破甲", "Crushing", "破砕", "강타"], pierce: ["元素穿透", "Piercing", "属性貫通", "원소 관통"], skill: ["技藝精通", "Mastery", "技の熟練", "기술 숙련"], blood: ["嗜血", "Bloodlust", "渇血", "피의 갈증"],
    power: ["戰鬥精通", "Power", "戦闘熟練", "전투 숙련"], weapon: ["武器精通", "Weapons", "武器熟練", "무기 숙련"], guard: ["堅守", "Guard", "堅守", "수호"], vitality: ["生命之源", "Vigor", "生命の源", "생명의 원천"], fortune: ["尋寶者", "Fortune", "幸運", "행운"], recovery: ["再生", "Recovery", "再生", "재생"],
    immortal: ["不滅", "Immortal", "不滅", "불멸"], hunter: ["獵王", "Hunter", "狩人", "사냥꾼"], momentum: ["殺戮氣勢", "Momentum", "殺戮の勢い", "학살의 기세"]
  },
  reset: ["重置", "Reset", "リセット", "초기화"], confirm: ["再按一次重置", "Press again", "もう一度押す", "다시 누르기"], average: ["自動分配", "Auto-assign", "自動で割り振り", "자동 분배"], close: ["關閉", "Close", "閉じる", "닫기"], back: ["返回", "Back", "戻る", "뒤로"], remove: ["拿掉節點", "Remove node", "ノードを外す", "노드 제거"],
  empty: ["選擇節點", "Choose a node", "ノードを選ぶ", "노드 선택"], prev: ["請先選前一格", "Fill previous slot first", "前の枠を先に選ぶ", "앞 칸을 먼저 선택"], locked: ["巔峰 {n} 級解鎖", "Unlocks at {n}", "{n} で解放", "{n}레벨에 해금"],
  points: ["未分配點數", "Unspent points", "未割り振り", "미사용 포인트"], nodesTitle: ["傳奇節點", "Legendary nodes", "伝説ノード", "전설 노드"], nodeLeft: ["可升 {n} 階", "{n} ranks left", "残り {n} 段階", "{n}단계 남음"],
  pick: ["選擇傳奇節點", "Choose a legendary node", "伝説ノードを選ぶ", "전설 노드 선택"], pickHint: ["隨時可以更換，已經升的階級會保留。", "Swap any time; ranks are kept.", "いつでも変更でき、段階は引き継がれます。", "언제든 바꿀 수 있고 단계는 유지됩니다."],
  sub: ["等級與配點由全部角色共用", "Level and build are shared by all characters", "レベルと割り振りは全キャラクター共通", "레벨과 분배는 모든 캐릭터가 공유"],
  auto: ["每級自動：魔法尋寶 +{n}%　金幣 +{n}%", "Auto per level: MF +{n}%  Gold +{n}%", "自動強化：魔法発見 +{n}%　金貨 +{n}%", "레벨당 자동: 마법 발견 +{n}%  금화 +{n}%"],
  autoShort: ["尋寶 +{n}%　金幣 +{n}%", "MF +{n}%  Gold +{n}%", "魔法発見 +{n}%  金貨 +{n}%", "마법 발견 +{n}%  금화 +{n}%"],
  attrHint: ["主屬性自動跟著角色變更", "Primary attribute follows each character automatically", "主能力はキャラクターに応じて自動で変わります", "주 능력치는 캐릭터에 따라 자동으로 변경됩니다"],
  floorHint: ["怪物抗性最低可以到 -100% 以下；要先把抗性壓到底才有用", "Monsters' resistance floor can drop below -100%; lower their resistance to the cap first.", "敵の耐性下限が -100% 未満になります。まず耐性を下限まで下げる必要があります。", "몬스터 저항 하한이 -100% 아래로 내려갑니다. 먼저 저항을 하한까지 낮춰야 효과가 있습니다."],
  afterKillHint: ["每次擊殺實得生命與法力（遊戲內生命會乘二，已換算）", "Actual life and mana gained per kill (accounts for in-game ×2 life scaling).", "撃破ごとに実効ライフとマナを回復（ゲーム内 2 倍換算済み）。", "처치 시 실제 생명력과 마나 회복 (게임 내 2배 적용 환산)."],
  stepHint: ["按住可連續加減 · Shift 一次 10 點 · Ctrl 一次加滿", "Hold to repeat · Shift ±10 · Ctrl max", "長押しで連続 · Shift で 10 · Ctrl で最大", "길게 눌러 반복 · Shift 10씩 · Ctrl 최대"],
  rank: ["{n} 階：", "Rank {n}: ", "{n} 段階：", "{n}단계: "],
  inactive: ["未升階 · 1 階：{d}", "Inactive · Rank 1: {d}", "未強化 · 1 段階：{d}", "미강화 · 1단계: {d}"],
  xpTip: ["巔峰 {n} 級　{p}%（{x}／{m}）", "Paragon {n}　{p}% ({x} / {m})", "パラゴン {n}　{p}%（{x}／{m}）", "정복자 {n}레벨　{p}%（{x}／{m}）"],
  expand: ["展開", "Expand", "拡大", "확대"],
  levelShort: ["等級", "Lv", "Lv", "레벨"],
  pointsShort: ["未分配", "Points", "残り", "잔여"],
  nodesShort: ["節點", "Nodes", "ノード", "노드"],
  under99: ["滿 99 級後開始累積", "Available at level 99", "レベル 99 で開始", "99레벨 이후 시작"],
  under99Short: ["未滿 99 級", "Under Lv.99", "Lv.99 未満", "99레벨 미만"],
  readonlyShort: ["唯讀", "View", "閲覧", "보기"],
  readonlyHint: ["戰鬥中唯讀，回營地改配點", "View only in combat; edit in camp", "戦闘中は閲覧のみ・町で変更可", "전투 중 보기 전용·마을에서 변경"],
  compactHint: ["按住連續 · Shift10 · Ctrl滿", "Hold repeat · Shift10 · Ctrl max", "長押し連続 · Shift10 · Ctrl最大", "길게 반복 · Shift10 · Ctrl최대"],
  nextRank: ["下一階（{n} 階）：{d}", "Next (Rank {n}): {d}", "次段階（{n} 段階）：{d}", "다음 ({n}단계): {d}"]
};
const P_SPLIT_SOURCES = new Set(["fireArrow", "coldArrow", "corpseExplosion"]);
const P_XP_STYLE_ID = "d2-paragon-xp-style", P_XP_ATTR = "data-paragon-xp";
const P_XP_CSS = [
  `#d2-xp[${P_XP_ATTR}="1"] .fill,#xp[${P_XP_ATTR}="1"] #xp-fill{background:linear-gradient(180deg,#b8f2ff 0%,#38b4ff 36%,#106fd0 74%,#083e88 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.55);transition:width .18s ease-out}`,
  `.pg-xp-tip{position:fixed;z-index:10;pointer-events:none;transform:translate(-50%,-100%);background:rgba(0,0,0,.9);color:#fff;padding:4px 8px;font:13px/1.3 "Segoe UI","Microsoft JhengHei","Yu Gothic","Malgun Gothic",system-ui,sans-serif;white-space:nowrap;border:1px solid rgba(199,179,119,.35);box-shadow:0 2px 6px rgba(0,0,0,.7)}`
].join("\n");
let pApi = null, pData = null, pEnabled = false, pReady = null, pStarting = false, pGame = null, pPanel = null, pConfirm = false, pEpoch = 0;
let pGameHooks = [], pStepHook = null, pQuestHook = null, pQuest = null, pWorld = null, pDirty = false, pSavedAt = 0, pRunXp = 0, pKills = 0, pStacks = 0;
let pSeen = new WeakSet(), pSavedLives = new WeakSet(), pCached = new Map(), pActors = new Set(), pCast = new WeakMap(), pFlags = {}, pButton = "", pNotice = 0, pMates = null;
// 突破抗性：只在有人點核心第四項時才掛載怪物 accessor，並追蹤目前執行的 world 以避免多人共用怪物重複相乘。
let pActiveWorld = null, pActiveStepPts = null, pMainFloorPts = 0, pHookedMonsters = new Set(), pHookedMap = new WeakMap(), pConvertMap = null;
let pFloorHits = 0, pFloorBoosted = 0;
// 經驗條：掛接 hud.update 與 hud.d2.xpLines，僅在數值變動時更新文字與樣式。
let pHud = null, pHudHook = null, pHudD2 = null, pXpLinesHook = null;
let pXpStyle = null, pXpEls = [], pXpFills = [], pXpTip = null, pXpPlainEl = null, pXpPlainClean = null;
let pXpOn = false, pXpKey = "", pXpMode = null, pXpLv = -1, pXpNeed = 0, pXpRatio = -1, pXpLinesCache = null, pXpTipText = "";
let pXpVanilla = null, pXpLastPatched = null;
// 角色右側巔峰面板：掛接 openCharacter、小選單／觸控角色鈕與 C／I／H 鍵。
let pCharPanel = null, pCharIntent = "paragon", pCharKeyDoc = null, pReturnToChar = false, pSyncingStats = false;
let pOpenCharHook = null, pBindPanelsHook = null, pMiniOrig = null, pMiniObj = null, pTouchOrig = null, pTouchEl = null, pCharArtWarned = false;
const P_DEFAULT_KEYS = { character: ["KeyC", null], inventory: ["KeyI", null], charms: ["KeyH", null] };
const P_CHAR_BLOCK = ["trading", "stashing", "stash-only", "forging", "merc", "inspecting"];
const pLanguage = () => /^ja/i.test(pApi?.lang || "") ? 2 : /^ko/i.test(pApi?.lang || "") ? 3 : /^zh/i.test(pApi?.lang || "") ? 0 : 1;
const pText = (key, args = {}) => P_TEXT[key][pLanguage()].replace(/\{(\w)\}/g, (_, k) => args[k] ?? "");
const pMode = () => !pGame?.save ? null : pGame.save.mode === "hc" ? "hc" : "sc";
const pStore = () => pData?.[pMode()];
const pClass = () => pGame?.kit?.id || pGame?.world?.player?.cls || "";
const pSum = a => a.reduce((x, y) => x + y, 0);
const pBlank = () => paragonCore.blank();
const pBuild = () => pStore()?.build || null;
function pPrimary(instance, cls) {
  const fallback = ["sorceress", "necromancer", "warlock"].includes(cls) ? "ene" : ["amazon", "assassin"].includes(cls) ? "dex" : "str";
  const a = instance?.build?.attributes || instance?.hero?.build?.attributes, keys = ["str", "dex", "ene"];
  if (!a) return fallback;
  const values = keys.map((k, i) => Number(a[k] ?? a[["strength", "dexterity", "energy"][i]] ?? 0));
  if (!values.every(Number.isFinite)) return fallback;
  const max = Math.max(...values); return values.filter(v => v === max).length === 1 ? keys[values.indexOf(max)] : fallback;
}
const pLeft = b => Math.max(0, paragonCore.points(pStore().level) - paragonCore.spent(b));
const pNodeLeft = b => Math.max(0, Math.min(25, Math.floor(pStore().level / 50)) - pSum(b.nodes.map(n => n.rank)));
const pNodeRank = (b, id) => b?.nodes?.find(n => n.id === id)?.rank || 0;
const pIsCamp = () => !!pEnabled && pApi?.game?.raw?.() === pGame && !!pGame?.camp && (pGame.state === "camp" || (pGame.state === "character" && pGame.characterReturn !== "playing"));
const pHeroLevel = () => Number(pGame?.world?.player?.cls === pClass() ? pGame.world.player.level : (pGame?.level ?? 0)) || 0;
function pKeyCodes(action) {
  const def = P_DEFAULT_KEYS[action] || [];
  try {
    const raw = pApi?.game?.document?.defaultView?.localStorage?.getItem?.("d2s:keys");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.[action])) return parsed[action].filter(Boolean);
    }
  } catch {}
  return def.filter(Boolean);
}
function pKeyMatches(e, action) {
  if (!e?.code) return false;
  return pKeyCodes(action).includes(e.code);
}
function pIsTypingTarget(target) {
  const tag = String(target?.tagName || "").toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(target?.isContentEditable);
}
function pCharBlockedDom(doc) {
  const ch = doc?.getElementById?.("character");
  if (!ch || ch.classList?.contains("hidden")) return true;
  for (const cls of P_CHAR_BLOCK) if (ch.classList?.contains(cls)) return true;
  if (doc.body?.classList?.contains("holding")) return true;
  return false;
}
function pWrite() { if (pData && pDirty) { if (pApi.storage.set("state", pData)) { pDirty = false; pSavedAt = Date.now(); } } }
function pMark() { pDirty = true; }
function pIsFullActor(actor) {
  const p = actor?.world?.player;
  return !!(actor && typeof actor === "object" && typeof actor.refreshGear === "function" && p && (actor === pGame || (actor.save && typeof actor.save === "object" && ((p.resist && typeof p.resist === "object") || Number.isFinite(p.strength)))));
}
function pEligible(instance, cls) {
  const matesOn = pMates !== null ? pMates : pApi?.settings?.get?.("mates") !== false;
  if (!pEnabled || !pGame || pApi?.game?.raw?.() !== pGame || !cls || (instance !== pGame && (Object.getPrototypeOf(instance) !== pGame || Object.getPrototypeOf(instance.world || {}) !== pGame.world || !matesOn))) return false;
  const player = instance.world?.player;
  const level = player?.cls === cls ? player.level : instance.kit?.id === cls ? instance.level : (pGame.save?.heroes?.[cls]?.run?.run?.level || pGame.save?.heroes?.[cls]?.kept?.run?.level || 0);
  return Number(level) >= 99;
}
function pCharm(instance, cls) {
  if (!pFlags.charm || !pFlags.refresh || !pEligible(instance, cls)) return null;
  const build = pBuild(), level = pStore()?.level || 0, attr = pPrimary(instance, cls), slot = pMode() + ":" + attr;
  const sig = level + ":" + pStacks + ":" + JSON.stringify(build);
  const hit = pCached.get(slot);
  if (hit && hit.sig === sig) return hit.charm;
  const charmStats = paragonCore.stats(build);
  const charm = { id: "paragon", base: "", type: "charm", rarity: "set", name: "Paragon", level: 0, mods: paragonCore.mods(build, pStacks, attr, level), ...(charmStats.length ? { stats: charmStats } : {}) };
  pCached.set(slot, { sig, charm });
  return charm;
}
function pCastAdjust(instance, forceZero = false) {
  const player = instance?.world?.player; if (!player) return;
  const record = pCast.get(player), old = record?.bonus || 0, cls = player.cls, target = !forceZero && pFlags.charm && pFlags.refresh && pEligible(instance, cls) ? (pBuild()?.off[3] || 0) * paragonCore.rows[1][3].rate : 0, delta = target - old;
  if (!delta) return;
  if (!Number.isFinite(player.castSpeed)) return;
  let base = Number(player.castBase) || 0, speed = player.castSpeed, had = Object.hasOwn(player, "castBase"), value = player.castBase;
  if (record && player.castBase === record.afterBase && player.castSpeed === record.afterSpeed) {
    base = record.base; speed = record.speed; had = record.had; value = record.value;
  } else if (old) {
    speed *= (1 + base / 100) / (1 + (base - old) / 100); base -= old;
    had = record ? record.had : true; value = record ? record.value : base;
  }
  if (!target) {
    player.castSpeed = speed; if (had) player.castBase = value; else delete player.castBase;
    pCast.delete(player); return;
  }
  player.castBase = base + target; player.castSpeed = speed * (1 + base / 100) / (1 + player.castBase / 100);
  pCast.set(player, { bonus: target, base, speed, had, value, afterBase: player.castBase, afterSpeed: player.castSpeed });
}
function pRefresh(instance, full = false) {
  if (!pIsFullActor(instance)) return;
  const player = instance?.world?.player, wasFull = full && player && player.life >= player.maxLife - 1e-7;
  const swapMode = instance !== pGame && pGame?.save && instance.save !== pGame.save && instance.save.mode !== pGame.save.mode;
  const prevMode = swapMode ? instance.save.mode : null;
  if (swapMode) instance.save.mode = pGame.save.mode;
  try { instance.refreshGear(); if (wasFull && player.life > 0) player.life = player.maxLife; }
  catch (e) { pApi?.log.warn("巔峰加成重算失敗：" + (e?.message || e)); }
  finally { if (swapMode) instance.save.mode = prevMode; }
}
function pRefreshAll(full = false) { pSyncFloorState(); for (const actor of [...pActors]) pRefresh(actor, full && actor === pGame); }
function pPruneActors() {
  for (const actor of [...pActors]) {
    if (actor === pGame) continue;
    const isFull = pIsFullActor(actor);
    if (!isFull || Object.getPrototypeOf(actor.world || {}) !== pGame?.world) {
      if (isFull) pRefresh(actor);
      try { pCastAdjust(actor, true); } catch (_) {}
      pActors.delete(actor);
    }
  }
}

// ── 突破抗性：可還原的 monster.doom accessor ──
function pExtractConverts(src) {
  const helpers = new Map();
  for (const m of src.matchAll(/var ([\w$]+)=e=>\(\{convert:\{to:e,share:([\d.]+)\}\}\)/g)) helpers.set(m[1], Number(m[2]));
  if (!helpers.size) return null;
  const hNames = [...helpers.keys()].map(s => s.replace(/\$/g, "\\$")).join("|");
  const convRe = new RegExp(`\\{id:\`(\\w+)\`[^{}]*?effects:(?:\\{\\.\\.\\.)?(${hNames})\\(\`(fire|cold|lightning|poison|magic|physical)\`\\)`, "g");
  const map = {};
  for (const m of src.matchAll(/(\w+):\[(?=\{id:`)/g)) {
    const skill = m[1];
    let i = m.index + m[0].length, depth = 1, start = i;
    while (i < src.length && depth > 0) { const ch = src[i++]; if (ch === "[") depth++; else if (ch === "]") depth--; }
    const body = src.slice(start, i - 1);
    for (const cm of body.matchAll(convRe)) map[skill + ":" + cm[1]] = { to: cm[3], share: helpers.get(cm[2]) };
  }
  return map;
}
function pFloorPtsOf(actor) {
  if (!pFlags.floor || !pEnabled || !actor) return 0;
  const pts = pBuild()?.core[3] || 0;
  if (pts <= 0) return 0;
  const cls = actor.world?.player?.cls || actor.kit?.id;
  return pEligible(actor, cls) ? pts : 0;
}
function pWorldFloorPts(w) {
  if (!pMainFloorPts || !w) return 0;
  if (w === pGame?.world) return pEligible(pGame, w.player?.cls) ? pMainFloorPts : 0;
  for (const actor of pActors) if (actor.world === w) return pFloorPtsOf(actor);
  return 0;
}
function pSyncFloorState() {
  const pts = pFlags.floor && pEnabled ? (pBuild()?.core[3] || 0) : 0;
  pMainFloorPts = pts;
  if (!pts) pRestoreAllMonsters();
}
function pFloorAny() { return pMainFloorPts > 0 && pEnabled && pFlags.floor; }
function pLookupSplit(world) {
  const src = world?.source, player = world?.player, el = world?.element;
  if (!src || !player) return null;
  if (P_SPLIT_SOURCES.has(src)) return false; // 動態比例屬模組內部資料，寧可少算不亂猜
  // 武器附加元素分攤僅作用在物理武器攻擊；無法驗證 gh(src) 時保守略過避免多算
  if (el === "physical" && player.weaponElements) return false;
  const variant = player.skillMods?.[src];
  if (variant && pConvertMap) {
    const conv = pConvertMap[src + ":" + variant];
    if (conv) return { convert: conv };
  }
  return null;
}
function pHookMonster(m) {
  if (!m || m.dead || m.rank === "breakable" || pHookedMap.has(m)) return;
  const desc = Object.getOwnPropertyDescriptor(m, "doom");
  if (desc && !desc.configurable) return;
  const state = { desc, hadOwn: !!desc, raw: desc ? (desc.get ? desc.get.call(m) : desc.value) : undefined };
  Object.defineProperty(m, "doom", {
    configurable: true,
    enumerable: desc ? desc.enumerable : true,
    get() {
      const base = state.raw;
      const w = pActiveWorld;
      if (!w || !pMainFloorPts || this.dead || this.rank === "breakable") return base;
      const el = w.element;
      if (!el) return base;
      const pts = pActiveStepPts !== null ? pActiveStepPts : pWorldFloorPts(w);
      if (pts <= 0) return base;
      const split = pLookupSplit(w);
      if (split === false) return base;
      pFloorHits++;
      const ratio = paragonCore.floorRatio(w, this, pts, split);
      if (ratio === 1) return base;
      pFloorBoosted++;
      return (base ?? 1) * ratio;
    },
    set(v) { state.raw = v; }
  });
  pHookedMap.set(m, state);
  pHookedMonsters.add(m);
}
function pRestoreMonster(m) {
  const state = pHookedMap.get(m); if (!state) return;
  pHookedMap.delete(m); pHookedMonsters.delete(m);
  try {
    if (state.hadOwn) {
      const next = { ...state.desc };
      if ("value" in next) next.value = state.raw;
      Object.defineProperty(m, "doom", next);
    } else if (state.raw !== undefined) {
      Object.defineProperty(m, "doom", { value: state.raw, writable: true, configurable: true, enumerable: true });
    } else {
      delete m.doom;
    }
  } catch (_) {}
}
function pRestoreAllMonsters() {
  for (const m of [...pHookedMonsters]) pRestoreMonster(m);
  pHookedMonsters.clear();
}
function pPruneDeadMonsters() {
  if (!pHookedMonsters.size) return;
  if (!pFloorAny()) { pRestoreAllMonsters(); return; }
  for (const m of pHookedMonsters) if (m.dead) pRestoreMonster(m);
}
function pScanEnemies(w) {
  if (!w || !pFloorAny() || !Array.isArray(w.enemies)) return;
  const list = w.enemies;
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    if (m && !m.dead && m.rank !== "breakable" && !pHookedMap.has(m)) pHookMonster(m);
  }
}

function pInstall(g) {
  if (!g || pGame === g || !pReady) return;
  pGame = g; pActors.add(g);
  if (pFlags.charm && pFlags.refresh) {
    const charm = pApi.game.wrap(g, "charmsFor", original => function (cls, include = true) {
      const list = original.apply(this, arguments); if (!include || !Array.isArray(list)) return list;
      const item = pCharm(this, cls); return item ? [...list, item] : list;
    });
    const refresh = pApi.game.wrap(g, "refreshGear", original => function (...args) {
      const result = original.apply(this, args); if (pEnabled && pIsFullActor(this)) pActors.add(this); pCastAdjust(this, !pEnabled); return result;
    });
    if (charm) pGameHooks.push(charm); else pFlags.charm = false;
    if (refresh) pGameHooks.push(refresh); else pFlags.refresh = false;
    if (!charm || !refresh) { pFlags.charm = false; pApi.log.warn("巔峰咒符掛接失敗，已停用能力加成。"); }
  }
  if (pFlags.life) {
    const life = pApi.game.wrap(g, "onLifeGone", original => function (...args) {
      // 專家模式絕不提供不滅
      const player = this.world?.player, rank = pMode() !== "hc" && pEligible(this, player?.cls) ? pNodeRank(pBuild(), "immortal") : 0;
      if (rank && player && !pSavedLives.has(player)) { pSavedLives.add(player); player.life = player.maxLife * paragonCore.nodes.immortal(rank).revivePercent / 100; return; }
      return original.apply(this, args);
    });
    if (life) pGameHooks.push(life); else pFlags.life = false;
  }
  if (pFlags.floor) {
    const proto = Object.getPrototypeOf(g);
    const target = proto && typeof proto.stepWorld === "function" ? proto : g;
    pStepHook = pApi.game.wrap(target, "stepWorld", original => function (...args) {
      const w = this.world;
      if (pEnabled && pFlags.floor && pMainFloorPts > 0 && w) {
        if (this !== pGame && pIsFullActor(this) && Object.getPrototypeOf(this) === pGame && Object.getPrototypeOf(w) === pGame.world) pActors.add(this);
        if (w === pGame?.world) pScanEnemies(w);
        const prev = pActiveWorld, prevPts = pActiveStepPts;
        pActiveWorld = w; pActiveStepPts = pWorldFloorPts(w);
        try { return original.apply(this, args); } finally { pActiveWorld = prev; pActiveStepPts = prevPts; }
      }
      return original.apply(this, args);
    });
    if (!pStepHook) pFlags.floor = false;
  }
  pAttachHud(g);
  pAttachCharHooks(g);
  pSyncFloorState(); pRefresh(g, true); pUpdateButton();
}
function pCharCallbacks() {
  return {
    change: pChange,
    rank: pRank,
    pick: pPick,
    average: pAverage,
    onArtMissing() {
      pUpdateButton();
      if (!pCharArtWarned) {
        pCharArtWarned = true;
        pApi?.log?.warn?.("找不到原版角色介面素材，已退回顯示原本背包。");
      }
    },
    closeCharacter() {
      const g = pGame;
      if (!g) return;
      if (typeof g.hud?.closeCharacter === "function") g.hud.closeCharacter();
      else pApi?.game?.document?.getElementById?.("char-close")?.click?.();
    },
    expand() {
      if (!pIsCamp() || !pStore()) return;
      pReturnToChar = true;
      if (typeof pGame?.hud?.closeCharacter === "function") pGame.hud.closeCharacter();
      else pApi?.game?.document?.getElementById?.("char-close")?.click?.();
      pOpen();
    }
  };
}
function pEnsureCharPanel() {
  const doc = pApi?.game?.document;
  if (!doc) return null;
  if (!pCharPanel) pCharPanel = paragonCharPanel.create(doc);
  return pCharPanel;
}
function pSyncCharPanel() {
  if (!pEnabled || !pGame || pApi?.game?.raw?.() !== pGame || !pStore()) return;
  const panel = pEnsureCharPanel();
  if (!panel) return;
  panel.attach(pGame, pModel(), pCharCallbacks());
}
function pCharKeydown(e) {
  if (!pEnabled || !pGame || pApi?.game?.raw?.() !== pGame || !pStore()) return;
  if (e.defaultPrevented || pPanel?.isOpen() || pIsTypingTarget(e.target)) return;
  const doc = pApi?.game?.document;
  const ch = doc?.getElementById?.("character");
  const isOpen = Boolean(ch && !ch.classList?.contains("hidden"));
  const isC = pKeyMatches(e, "character");
  const isI = pKeyMatches(e, "inventory");
  const isH = pKeyMatches(e, "charms");
  if (!isC && !isI && !isH) return;
  if (!isOpen) {
    if (isC) pCharIntent = pHeroLevel() >= 99 ? "paragon" : "bag";
    else pCharIntent = "bag";
    return;
  }
  if (pCharBlockedDom(doc) || !pCharPanel || !pCharPanel.hasArt()) return;
  const curMode = pCharPanel.getMode();
  if (isH && !e.repeat) {
    if (curMode === "paragon") { pCharIntent = "bag"; pCharPanel.setMode("bag"); }
    return;
  }
  if (isI && curMode === "paragon") {
    e.preventDefault(); e.stopImmediatePropagation?.();
    pCharIntent = "bag";
    pCharPanel.setMode("bag");
    return;
  }
  if (isC && curMode === "bag" && pHeroLevel() >= 99 && !ch.classList?.contains("charms")) {
    e.preventDefault(); e.stopImmediatePropagation?.();
    pCharIntent = "paragon";
    pCharPanel.setMode("paragon");
  }
}
// 小選單的「角色」（第 1 顆）和「背包」（第 2 顆）在遊戲裡是同一個動作，要看按的是哪一顆
function pMiniIsBag() {
  const doc = pApi?.game?.document, at = doc?.defaultView?.event?.target?.closest?.("#mini-panel .d2-button");
  return Boolean(at) && [...doc.querySelectorAll("#mini-panel .d2-button")].indexOf(at) === 1;
}
function pPatchMiniAction(hud) {
  const mini = hud?.d2?.miniActions;
  if (mini && typeof mini.character === "function" && mini !== pMiniObj) {
    pRestoreMiniAction();
    pMiniObj = mini;
    pMiniOrig = mini.character;
    mini.character = function (...args) {
      const want = pMiniIsBag() || pHeroLevel() < 99 ? "bag" : "paragon", doc = pApi?.game?.document;
      pCharIntent = want;
      // 畫面已經開著另一頁：直接換頁，不要關掉再開
      if (pCharPanel?.hasArt() && !pCharBlockedDom(doc) && pCharPanel.getMode() !== want) { pCharPanel.setMode(want); return undefined; }
      return pMiniOrig.apply(this, args);
    };
  }
  const touch = hud?.touchCharacter;
  if (touch && typeof touch.onclick === "function" && touch !== pTouchEl) {
    pRestoreTouchAction();
    pTouchEl = touch;
    pTouchOrig = touch.onclick;
    touch.onclick = function (...args) {
      pCharIntent = pHeroLevel() >= 99 ? "paragon" : "bag";
      return pTouchOrig.apply(this, args);
    };
  }
}
function pRestoreMiniAction() {
  if (pMiniObj && pMiniOrig) { try { pMiniObj.character = pMiniOrig; } catch {} }
  pMiniObj = null; pMiniOrig = null;
}
function pRestoreTouchAction() {
  if (pTouchEl && pTouchOrig) { try { pTouchEl.onclick = pTouchOrig; } catch {} }
  pTouchEl = null; pTouchOrig = null;
}
function pAttachCharHooks(g) {
  const doc = pApi?.game?.document;
  if (doc && doc !== pCharKeyDoc) {
    pCharKeyDoc?.removeEventListener?.("keydown", pCharKeydown, true);
    pCharKeyDoc = doc;
    doc.addEventListener?.("keydown", pCharKeydown, true);
  }
  if (typeof g?.openCharacter === "function" && !pOpenCharHook) {
    pOpenCharHook = pApi.game.wrap(g, "openCharacter", original => function (where, cls, ...rest) {
      const res = original.call(this, where, cls, ...rest);
      if (pEnabled && pGame === this && pApi?.game?.raw() === this && pStore()) {
        if (!pSyncingStats) {
          const want = where === "town" || pHeroLevel() < 99 ? "bag" : pCharIntent;
          const panel = pEnsureCharPanel();
          if (panel) {
            panel.setMode(want);
            panel.attach(this, pModel(), pCharCallbacks());
          }
        } else if (pCharPanel) {
          pCharPanel.update(pModel(), pCharCallbacks());
        }
      }
      return res;
    });
  }
  if (g?.hud && typeof g.hud.bindPanels === "function" && !pBindPanelsHook) {
    pBindPanelsHook = pApi.game.wrap(g.hud, "bindPanels", original => function (actions, ...rest) {
      const wrapped = actions && typeof actions.character === "function"
        ? { ...actions, character: (...a) => { pCharIntent = pMiniIsBag() || pHeroLevel() < 99 ? "bag" : "paragon"; return actions.character(...a); } }
        : actions;
      const res = original.call(this, wrapped, ...rest);
      pPatchMiniAction(this);
      return res;
    });
  }
  pPatchMiniAction(g?.hud);
}
function pDetachCharHooks() {
  if (pCharKeyDoc) {
    try { pCharKeyDoc.removeEventListener?.("keydown", pCharKeydown, true); } catch {}
    pCharKeyDoc = null;
  }
  if (pOpenCharHook) { try { pOpenCharHook.restore(); } catch {} pOpenCharHook = null; }
  if (pBindPanelsHook) { try { pBindPanelsHook.restore(); } catch {} pBindPanelsHook = null; }
  pRestoreMiniAction();
  pRestoreTouchAction();
  pReturnToChar = false;
  pSyncingStats = false;
  pCharArtWarned = false;
  if (pCharPanel) { try { pCharPanel.destroy(); } catch {} pCharPanel = null; }
}
function pDetachXpLines() {
  if (pXpLinesHook) { try { pXpLinesHook.restore(); } catch (_) {} }
  pXpLinesHook = null; pHudD2 = null;
}
function pEnsureXpStyle() {
  const doc = pApi?.game.document; if (!doc) return;
  if (pXpStyle && pXpStyle.parentNode) return;
  const existing = doc.getElementById?.(P_XP_STYLE_ID);
  if (existing) { pXpStyle = existing; return; }
  const s = doc.createElement("style"); s.id = P_XP_STYLE_ID; s.textContent = P_XP_CSS;
  (doc.head || doc.documentElement || doc.body)?.append?.(s);
  pXpStyle = s;
}
function pRemoveXpStyle() {
  if (pXpStyle) { try { pXpStyle.remove(); } catch (_) {} pXpStyle = null; }
}
function pHidePlainTip() {
  if (pXpTip) { try { pXpTip.remove(); } catch (_) {} pXpTip = null; }
}
function pDetachPlainHover() {
  pHidePlainTip();
  if (pXpPlainClean) { try { pXpPlainClean(); } catch (_) {} pXpPlainClean = null; }
  pXpPlainEl = null;
}
function pAttachPlainHover(el) {
  if (!el || el === pXpPlainEl || typeof el.addEventListener !== "function") return;
  pDetachPlainHover();
  const doc = pApi?.game.document; if (!doc?.body) return;
  const show = () => {
    if (!pXpOn || !pXpTipText) return;
    if (!pXpTip) { pXpTip = doc.createElement("div"); pXpTip.className = "pg-xp-tip"; doc.body.append(pXpTip); }
    if (pXpTip.textContent !== pXpTipText) pXpTip.textContent = pXpTipText;
    const r = el.getBoundingClientRect?.();
    if (r) { pXpTip.style.left = `${r.left + r.width / 2}px`; pXpTip.style.top = `${r.top - 4}px`; }
  };
  const hide = () => pHidePlainTip();
  el.addEventListener("pointerenter", show); el.addEventListener("pointerleave", hide);
  pXpPlainEl = el;
  pXpPlainClean = () => { el.removeEventListener?.("pointerenter", show); el.removeEventListener?.("pointerleave", hide); };
}
function pSyncXpBarEls(hud) {
  const els = [], fills = [];
  const d2Fill = hud?.d2?.xpFill, plainFill = hud?.xpFill;
  if (d2Fill?.parentNode) { els.push(d2Fill.parentNode); fills.push(d2Fill); }
  if (plainFill?.parentNode && plainFill !== d2Fill) { els.push(plainFill.parentNode); fills.push(plainFill); }
  for (const old of pXpEls) if (!els.includes(old)) { try { old.removeAttribute?.(P_XP_ATTR); } catch (_) {} }
  for (const el of els) { try { el.setAttribute?.(P_XP_ATTR, "1"); } catch (_) {} }
  pXpEls = els; pXpFills = fills;
  if (!hud?.d2 && plainFill?.parentNode) pAttachPlainHover(plainFill.parentNode);
  else if (pXpPlainEl) pDetachPlainHover();
}
function pXpSnap(fills, fn) {
  for (const f of fills) if (f?.style) f.style.transition = "none";
  try { return fn(); } finally {
    for (const f of fills) {
      if (!f?.style) continue;
      try { void f.offsetWidth; } catch (_) {}
      f.style.transition = "";
    }
  }
}
function pRestoreXpBar(hard = false) {
  const wasOn = pXpOn, prevFills = pXpFills, d2 = pHudD2;
  pXpOn = false; pXpKey = ""; pXpMode = null; pXpLv = -1; pXpNeed = 0; pXpRatio = -1; pXpLinesCache = null; pXpTipText = "";
  pDetachPlainHover();
  for (const el of pXpEls) { try { el.removeAttribute?.(P_XP_ATTR); } catch (_) {} }
  if (hard && wasOn && pXpVanilla && prevFills.length) {
    const vt = pXpVanilla.xpToNext > 0 ? Math.min(1, Math.max(0, pXpVanilla.xp / pXpVanilla.xpToNext)) : 0;
    const w = `${vt * 100}%`;
    pXpSnap(prevFills, () => { for (const f of prevFills) if (f?.style) f.style.width = w; });
  }
  if (d2 && pXpLastPatched && d2.last === pXpLastPatched && pXpVanilla) {
    pXpLastPatched.xp = pXpVanilla.xp; pXpLastPatched.xpToNext = pXpVanilla.xpToNext;
  }
  pXpLastPatched = null; pXpEls = []; pXpFills = [];
  if (hard && wasOn && d2?.refreshHover) { try { d2.refreshHover(); } catch (_) {} }
  pRemoveXpStyle();
  return prevFills;
}
function pDetachHud() {
  pRestoreXpBar(true); pDetachXpLines();
  if (pHudHook) { try { pHudHook.restore(); } catch (_) {} }
  pHudHook = null; pHud = null; pXpVanilla = null;
}
function pXpBarEligible(state) {
  if (!pEnabled || !pGame || pApi?.game?.raw?.() !== pGame || !pStore()) return false;
  if (Number.isFinite(state?.level) && state.level < 99) return false;
  return pEligible(pGame, pClass());
}
function pAttachXpLines(d2) {
  if (!d2 || d2 === pHudD2) return;
  pDetachXpLines();
  if (typeof d2.xpLines !== "function") return;
  pHudD2 = d2;
  pXpLinesHook = pApi.game.wrap(d2, "xpLines", original => function (...args) {
    if (pXpOn && pXpLinesCache && pEnabled && pGame && pApi?.game.raw() === pGame) return pXpLinesCache;
    return original.apply(this, args);
  });
  if (!pXpLinesHook) pHudD2 = null;
}
function pComputeXpBar(mode, s) {
  const lv = s.level, xp = s.xp, lang = pLanguage(), key = `${mode}:${lv}:${xp}:${lang}`;
  if (key === pXpKey && pXpLinesCache) return false;
  const need = paragonCore.need(lv), ratio = need > 0 ? Math.max(0, Math.min(1, xp / need)) : 0;
  const text = pText("xpTip", { n: lv, p: Math.floor(ratio * 100), x: pShort(xp), m: pShort(need) });
  pXpKey = key; pXpNeed = need; pXpTipText = text;
  pXpLinesCache = [{ text, color: "white" }];
  if (pXpTip && pXpTip.textContent !== text) pXpTip.textContent = text;
  return true;
}
function pAttachHud(g) {
  const hud = g?.hud;
  if (!hud || typeof hud.update !== "function") { if (pHud) pDetachHud(); return; }
  if (hud === pHud) { if (hud.d2 && hud.d2 !== pHudD2) pAttachXpLines(hud.d2); return; }
  pDetachHud(); pHud = hud;
  if (hud.d2) pAttachXpLines(hud.d2);
  pHudHook = pApi.game.wrap(hud, "update", original => function (state, ...rest) {
    if (state && typeof state === "object" && (Number.isFinite(state.xp) || Number.isFinite(state.xpToNext))) {
      pXpVanilla = { xp: state.xp ?? 0, xpToNext: state.xpToNext ?? 0 };
    }
    if (!pXpBarEligible(state)) {
      if (pXpOn) { const prevFills = pRestoreXpBar(false); return pXpSnap(prevFills, () => original.call(this, state, ...rest)); }
      return original.call(this, state, ...rest);
    }
    const mode = pMode(), s = pStore(), wasOn = pXpOn, prevD2 = pHudD2, prevMode = pXpMode, prevLv = pXpLv, prevRatio = pXpRatio;
    const changed = pComputeXpBar(mode, s);
    const ratio = pXpNeed > 0 ? Math.max(0, Math.min(1, s.xp / pXpNeed)) : 0;
    const snap = !wasOn || prevMode !== mode || prevLv !== s.level || (changed && prevRatio >= 0 && ratio < prevRatio - 1e-12);
    if (!wasOn || this.d2 !== prevD2) {
      pEnsureXpStyle();
      if (this.d2) pAttachXpLines(this.d2);
      pSyncXpBarEls(this);
    }
    pXpOn = true; pXpMode = mode; pXpLv = s.level; pXpRatio = ratio;
    const next = state && typeof state === "object" ? { ...state, xp: s.xp, xpToNext: pXpNeed } : state;
    pXpLastPatched = next;
    if (snap && pXpFills.length) return pXpSnap(pXpFills, () => original.call(this, next, ...rest));
    return original.call(this, next, ...rest);
  });
  if (!pHudHook) pHud = null;
}
function pDetachStep() { if (pStepHook) { try { pStepHook.restore(); } catch (_) {} } pStepHook = null; pActiveWorld = null; pActiveStepPts = null; }
function pDetachQuest() { if (pQuestHook) { try { pQuestHook.restore(); } catch (_) {} } pQuestHook = null; pQuest = null; }
function pAttachQuest() {
  const w = pGame?.world, q = w?.quests;
  if (q === pQuest && pWorld === w) return;
  pDetachQuest(); pWorld = w;
  if (!q || typeof q.slainMonster !== "function" || !pFlags.kill) return;
  pQuest = q;
  pQuestHook = pApi.game.wrap(q, "slainMonster", original => function (world, monster, killed, ...rest) {
    const result = original.call(this, world, monster, killed, ...rest);
    if (pEnabled && pQuest === q && pGame?.world === w) pKill(world, monster, killed);
    return result;
  });
  if (!pQuestHook) pApi.log.warn("無法掛接擊殺事件，這一場不累積巔峰經驗。");
}
function pKill(world, monster) {
  if (pApi.game.raw() !== pGame || !world || !monster || typeof monster !== "object" || pSeen.has(monster) || monster.summoned || monster.rank === "breakable" || world.craft || pGame.training || pGame.world?.training) return;
  const killer = world.player, cls = killer?.cls; let actor = pGame;
  if (world !== pGame.world) for (const candidate of pActors) if (candidate.world === world) { actor = candidate; break; }
  if (!pEligible(actor, cls)) return;
  pSeen.add(monster);
  pRestoreMonster(monster);
  const tier = Number(world.terror?.tier) || 0, base = Number(monster.xp) || 0, bonus = Number(pGame.world?.player?.addExperience) || 0, rate = Math.max(50, Math.min(300, Number(pApi.settings.get("xpRate")) || 100)) / 100;
  const xp = Math.max(0, base * (tier ? (1 + tier / 100) * Math.min(1, 99 / (85 + tier)) : 0.25) * Math.max(0, 1 + bonus / 100) * rate);
  if (Number.isFinite(xp) && xp > 0) { const s = pStore(), gained = paragonCore.gain(s, xp); pRunXp += xp; pMark(); if (gained) pNotice += gained; }
  const build = pBuild();
  const hunter = pNodeRank(build, "hunter");
  if (hunter && ["champion", "unique", "superUnique", "actBoss", "boss"].includes(monster.rank) && killer.life > 0) killer.life = Math.min(killer.maxLife, killer.life + killer.maxLife * paragonCore.nodes.hunter(hunter).healPercent / 100);
  const momentum = pNodeRank(build, "momentum");
  pKills++;
  if (momentum) {
    const stacks = Math.min(2 * momentum, Math.floor(pKills / 500));
    if (stacks !== pStacks) { pStacks = stacks; pCached.clear(); pRefreshAll(); }
  }
}
async function pPrepare() {
  if (!pEnabled || pStarting || pReady) return;
  const g = pApi.game.raw(), epoch = pEpoch; if (!g) return;
  pStarting = true;
  try {
    const { text, url } = await pApi.game.source(); if (!pEnabled || pEpoch !== epoch || pApi.game.raw() !== g) return;
    pFlags = {
      charm: /charmsFor\(e,t=!0\)\{let n=[\w$]+\([\w$]+\(this\.save,e\)\);if\(!t\)return n;/.test(text),
      refresh: /refreshGear\(\)\{let e=this\.world\?\.player;if\(!e\)return\[\]/.test(text),
      life: /onLifeGone\(\)\{let\{player:e,enemies:t\}=this\.world;/.test(text),
      kill: false,
      floor: false
    };
    const hasStep = /stepWorld\(e,t\)\{let n=this\.world,\{player:r\}=n;/.test(text);
    try {
      const item = /from["'`](\.\/itemArt-[\w-]+\.js)["'`]/.exec(text), view = pApi.game.document?.defaultView;
      if (!item || !url || typeof view?.fetch !== "function") throw new Error("找不到遊戲物品程式");
      const target = new URL(item[1], url), parent = new URL(url);
      if (target.origin !== parent.origin || target.pathname.slice(0, target.pathname.lastIndexOf("/") + 1) !== parent.pathname.slice(0, parent.pathname.lastIndexOf("/") + 1)) throw new Error("物品程式不在遊戲目錄");
      const response = await view.fetch(target.href); if (response.ok === false) throw new Error("無法讀取物品程式");
      const itemText = await response.text();
      pFlags.kill = /e\.kills\+\+,e\.quests\?\.slainMonster\(e,t,n\)/.test(itemText) && /e\.player\.level>=99\|\|e\.craft\?\.won/.test(itemText);
      const hasFloorConst = /var p2=\[`fire`,`cold`,`lightning`,`poison`\],YXe=-100,m2=100/.test(itemText);
      const hasB2 = /function b2\(\{lowerResist:e,pierce:t\},n,r,i=!1\)\{[^}]*Math\.max\(YXe,r\)\}/.test(itemText);
      const hasR = /function R\(e,t,n,r=0,i\)\{.{0,240}t\.doom\?\?1/.test(itemText);
      pFlags.floor = hasStep && hasFloorConst && hasB2 && hasR;
      if (pFlags.floor) pConvertMap = pExtractConverts(itemText);
    } catch (e) { pApi.log.warn("無法檢查擊殺事件：" + (e?.message || e)); }
    if (!pEnabled || pEpoch !== epoch || pApi.game.raw() !== g) return;
    for (const [name, ok] of Object.entries(pFlags)) if (!ok) pApi.log.warn("遊戲寫法不相容，已停用巔峰功能：" + name);
    pReady = true; pInstall(g); if (!g.camp) pAttachQuest();
  } catch (e) { pApi.log.warn("無法檢查遊戲版本，巔峰功能未啟動：" + (e?.message || e)); }
  finally { pStarting = false; }
}
function pUpdateButton() {
  if (!pApi) return; const b = pBuild(), s = pStore();
  const count = b && s ? pLeft(b) + pNodeLeft(b) : 0;
  const label = `${pText("short")} ${s?.level || 0}${count ? `（${count}）` : ""}`;
  // 入口是角色畫面（C）右側的面板；只有角色畫面用不了時才放營地按鈕，不讓玩家沒有入口
  const doc = pApi.game?.document, need = pCharPanel?.artFailed?.() || !doc?.getElementById?.("inventory-panel");
  if (!need) { if (pButton) { pButton = ""; pApi.ui.setMenuButton(null); } return; }
  if (label !== pButton) { pButton = label; pApi.ui.setMenuButton(label, pOpen, { where: "camp" }); }
}
function pNodeInfo(node, lang) {
  if (!node?.rank) return ""; const r = node.rank, v = paragonCore.nodes[node.id](r), pick = values => values[lang];
  switch (node.id) {
    case "strike": return pick([`粉碎打擊、致命攻擊、暴擊各 +${v.crushingBlow}%`, `Crushing, deadly strike & crit +${v.crushingBlow}%`, `強打・致命打・クリティカル 各 +${v.crushingBlow}%`, `강타·치명타·극대화 각각 +${v.crushingBlow}%`]);
    case "pierce": return pick([`五種元素穿透各 +${v.firePierce}%`, `Five elemental pierces +${v.firePierce}%`, `5 属性の貫通 各 +${v.firePierce}%`, `다섯 속성 관통 각각 +${v.firePierce}%`]);
    case "skill": return pick([`所有技能 +${v.allSkills}`, `All skills +${v.allSkills}`, `全スキル +${v.allSkills}`, `모든 기술 +${v.allSkills}`]);
    case "blood": return pick([`擊殺回血實得 +${2 * v.lifeAfterKill}`, `Life after kill +${2 * v.lifeAfterKill}`, `撃破時ライフ回復 +${2 * v.lifeAfterKill}`, `처치 시 생명력 회복 +${2 * v.lifeAfterKill}`]);
    case "power": return pick([`技能傷害 +${v.damage}%`, `Skill damage +${v.damage}%`, `スキルダメージ +${v.damage}%`, `기술 피해 +${v.damage}%`]);
    case "weapon": return pick([`武器傷害 +${v.attackDamage}%`, `Weapon damage +${v.attackDamage}%`, `武器ダメージ +${v.attackDamage}%`, `무기 피해 +${v.attackDamage}%`]);
    case "guard": return pick([`物理減傷 +${v.damageReduction}%`, `Damage reduction +${v.damageReduction}%`, `物理軽減 +${v.damageReduction}%`, `물리 피해 감소 +${v.damageReduction}%`]);
    case "vitality": return pick([`體力 +${v.vitality}`, `Vitality +${v.vitality}`, `生命力 +${v.vitality}`, `활력 +${v.vitality}`]);
    case "fortune": return pick([`魔法尋寶 +${v.magicFind}%`, `Magic find +${v.magicFind}%`, `魔法発見 +${v.magicFind}%`, `마법 발견 +${v.magicFind}%`]);
    case "recovery": return pick([`每秒生命 +${v.regen}、法力恢復速度 +${v.manaRegen}%`, `Life regen +${v.regen}/s, mana regen +${v.manaRegen}%`, `毎秒ライフ +${v.regen}、マナ回復 +${v.manaRegen}%`, `초당 생명력 +${v.regen}, 마나 회복 +${v.manaRegen}%`]);
    case "immortal": return pick([`每場一次，以 ${v.revivePercent}% 生命站起（專家不提供）`, `Once per run, revive at ${v.revivePercent}% life (no Hardcore)`, `1 回だけ ${v.revivePercent}% で復活（HC 不可）`, `판당 1회 생명력 ${v.revivePercent}%로 부활 (HC 제외)`]);
    case "hunter": return pick([`擊敗冠軍或頭目回復 ${v.healPercent}% 生命`, `Champion/boss kill heals ${v.healPercent}% life`, `精鋭・ボス撃破で ${v.healPercent}% 回復`, `정예·우두머리 처치 시 ${v.healPercent}% 회복`]);
    case "momentum": return pick([`每 500 殺傷害與武器傷害 +1%，最多 ${v.maxStacks} 層`, `Every 500 kills: dmg & weapon dmg +1%, max ${v.maxStacks}`, `500 撃破毎にダメージと武器 +1%、最大 ${v.maxStacks}`, `500 처치마다 피해·무기 +1%, 최대 ${v.maxStacks}중첩`]);
    default: return "";
  }
}
const pChoices = () => Object.keys(paragonCore.nodes).filter(id => (id !== "immortal" || (pFlags.life && pMode() !== "hc")) && (!["hunter", "momentum"].includes(id) || pFlags.kill));
function pModel() {
  const s = pStore(), cls = pClass(), b = pBuild(), lang = pLanguage(), num = n => Number(n.toFixed(1)).toLocaleString("en"), ratio = s.xp / paragonCore.need(s.level), left = pLeft(b);
  const unit = [["", "", "%", "%"], ["%", "%", "%", "%"], ["%", "", "%", ["/秒", "/s", "/秒", "/초"][lang]], ["", "", "%", "%"]];
  const columns = paragonCore.groups.map((g, t) => ({
    name: P_TEXT.tabs[lang][t], spent: pSum(b[g]),
    rows: b[g].map((v, i) => {
      const rowDef = paragonCore.rows[t][i], cap = rowDef.cap, open = !Number.isFinite(cap);
      const primary = t === 0 && i === 0, floor = t === 0 && i === 3, afterKill = t === 3 && i === 1;
      const mag = Math.abs(v * rowDef.rate);
      const valueText = afterKill
        ? [`生+${num(mag)} 法+${num(mag)}`, `L+${num(mag)} M+${num(mag)}`, `生+${num(mag)} マ+${num(mag)}`, `생+${num(mag)} 마+${num(mag)}`][lang]
        : (floor ? "-" : "+") + num(mag) + unit[t][i];
      const hint = floor ? pText("floorHint") : primary ? pText("attrHint") : afterKill ? pText("afterKillHint") : "";
      const disabledFloor = floor && !pFlags.floor;
      return {
        icon: P_ICONS.rows[t][i], attr: primary, hint,
        name: P_TEXT.rows[lang][t][i] + (primary ? `（${P_TEXT.attrs[lang][["str", "dex", "ene"].indexOf(pPrimary(pGame, cls))]}）` : ""),
        value: valueText, points: v, count: open ? String(v) : `${v}/${cap}`,
        fill: open ? 100 : v / cap * 100,
        canAdd: !disabledFloor && left > 0 && (open || v < cap)
      };
    })
  }));
  const unlocked = paragonCore.milestones.filter(x => s.level >= x).length, nodeLeft = pNodeLeft(b), info = (id, rank) => pNodeInfo({ id, rank }, lang);
  const nodes = paragonCore.milestones.map((at, i) => {
    const n = b.nodes[i]; if (n) return { state: "set", inactive: !n.rank, at, id: n.id, cat: paragonCore.nodeCategory(n.id), icon: P_ICONS.nodes[n.id], name: P_TEXT.nodes[n.id][lang], info: n.rank ? info(n.id, n.rank) : pText("inactive", { d: info(n.id, 1) }), nextInfo: n.rank > 0 && n.rank < 5 ? pText("nextRank", { n: n.rank + 1, d: info(n.id, n.rank + 1) }) : "", rank: n.rank, canAdd: nodeLeft > 0 && n.rank < 5 };
    const open = i < unlocked && i <= b.nodes.length; return { state: open ? "empty" : "locked", at, id: null, cat: "", name: open ? pText("empty") : "", info: open ? "" : i < unlocked ? pText("prev") : pText("locked", { n: at }), nextInfo: "", rank: 0, canAdd: false };
  });
  const choiceSet = new Set(pChoices()), choices = [];
  for (const cat of ["off", "def", "uti", "spec"]) {
    for (const id of paragonCore.nodeGroups[cat]) {
      if (!choiceSet.has(id)) continue;
      choices.push({ id, cat, icon: P_ICONS.nodes[id], name: P_TEXT.nodes[id][lang], low: pText("rank", { n: 1 }) + info(id, 1), high: pText("rank", { n: 5 }) + info(id, 5), used: b.nodes.some(n => n.id === id) });
    }
  }
  return {
    level: s.level, percent: Math.max(0, Math.min(100, ratio * 100)),
    progress: `${Math.floor(ratio * 100)}%　${pShort(s.xp)} / ${pShort(paragonCore.need(s.level))}`,
    sub: pText("sub"), autoText: pText("auto", { n: s.level.toLocaleString("en") }), autoShort: pText("autoShort", { n: s.level.toLocaleString("en") }),
    readonly: !pIsCamp(), under99: pHeroLevel() < 99,
    left, columns, nodes, nodeLeft, nodeLeftText: pText("nodeLeft", { n: nodeLeft }),
    categories: ["off", "def", "uti", "spec"], catNames: P_TEXT.catNames[lang], choices,
    confirm: pConfirm, resetText: pText(pConfirm ? "confirm" : "reset"),
    text: { title: pText("title"), short: pText("short"), points: pText("points"), nodes: pText("nodesTitle"), pick: pText("pick"), pickHint: pText("pickHint"), remove: pText("remove"), back: pText("back"), average: pText("average"), reset: pText("reset"), close: pText("close"), stepHint: pText("stepHint"), attrHint: pText("attrHint"), expand: pText("expand"), levelShort: pText("levelShort"), pointsShort: pText("pointsShort"), nodesShort: pText("nodesShort"), under99: pText("under99"), under99Short: pText("under99Short"), readonlyShort: pText("readonlyShort"), readonlyHint: pText("readonlyHint"), compactHint: pText("compactHint") }
  };
}
const pShort = n => { try { return new Intl.NumberFormat(["zh-TW", "en", "ja", "ko"][pLanguage()], { notation: "compact", maximumFractionDigits: 1 }).format(n); } catch { return String(Math.round(n)); } };
function pBonusSummary() {
  const lang = pLanguage(), s = pStore(), b = pBuild(), lines = [pText("auto", { n: s.level.toLocaleString("en") })];
  for (const c of pModel().columns) { const d = c.rows.filter(r => r.points).map(r => `${r.name} ${r.value}`); if (d.length) lines.push(`${c.name}：${d.join("、")}`); }
  const nodes = b.nodes.filter(n => n.rank).map(n => `${P_TEXT.nodes[n.id][lang]}：${pNodeInfo(n, lang)}`);
  for (let i = 0; i < nodes.length; i += 2) lines.push(nodes.slice(i, i + 2).join("；"));
  return lines.slice(0, 7);
}
function pDraw() {
  pUpdateButton();
  if (!pStore()) return;
  const m = pModel();
  if (pPanel?.isOpen() && pIsCamp()) pPanel.update(m);
  if (pCharPanel) pCharPanel.update(m, pCharCallbacks());
}
function pChanged() {
  pMark(); pCached.clear(); pSyncFloorState(); pWrite(); pRefreshAll();
  // 角色畫面開著時，立即同步更新左側屬性數字（不改變右側分頁或清單狀態）
  const doc = pApi?.game?.document;
  if (pGame && typeof pGame.openCharacter === "function" && pGame.state === "character" && !pCharBlockedDom(doc)) {
    pSyncingStats = true;
    try { pGame.openCharacter(pGame.characterReturn || "camp", pGame.characterOf?.cls); }
    catch {} finally { pSyncingStats = false; }
  }
  pDraw();
}
const pEdit = fn => (...args) => { if (!pIsCamp()) return; if (fn(pBuild(), ...args) === false) return; pConfirm = false; pChanged(); };
const pChange = pEdit((b, t, i, amount) => {
  const g = paragonCore.groups[t], v = b[g]?.[i]; if (v === undefined || !Number.isFinite(amount) || (t === 0 && i === 3 && amount > 0 && !pFlags.floor)) return false;
  const next = v + Math.max(-v, Math.min(amount, paragonCore.rows[t][i].cap - v, pLeft(b))); if (next === v) return false; b[g][i] = next;
});
const pRank = pEdit((b, i, amount) => { const n = b.nodes[i]; if (!n || !Number.isFinite(amount)) return false; const next = n.rank + Math.max(-n.rank, Math.min(amount, 5 - n.rank, pNodeLeft(b))); if (next === n.rank) return false; n.rank = next; });
const pPick = pEdit((b, i, id) => {
  if (!(i >= 0 && i < paragonCore.milestones.filter(x => pStore().level >= x).length && i <= b.nodes.length)) return false;
  if (id === null) { if (!b.nodes[i]) return false; b.nodes.splice(i, 1); return; }
  if (!pChoices().includes(id) || b.nodes.some((n, k) => k !== i && n.id === id)) return false;
  if (b.nodes[i]) b.nodes[i].id = id; else b.nodes.push({ id, rank: Math.min(5, pNodeLeft(b)) });
});
function pSpread(values, free, caps) {
  let lo = 0, hi = Number.MAX_SAFE_INTEGER; const cost = level => values.reduce((sum, n, i) => sum + Math.max(0, Math.min(caps[i], level) - n), 0);
  while (lo < hi) { const mid = lo + Math.ceil((hi - lo) / 2); if (cost(mid) <= free) lo = mid; else hi = mid - 1; }
  let left = free - cost(lo); return values.map((n, i) => { let v = Math.max(n, Math.min(caps[i], lo)); if (left > 0 && v < caps[i]) { v++; left--; } return v; });
}
const pAverage = pEdit(b => {
  // 共用點數平均分到 16 個項目，單項到上限就把點數留給其他項目
  const flat = paragonCore.groups.flatMap(g => b[g]), caps = flat.map((v, k) => k === 3 && !pFlags.floor ? v : Math.min(Number.MAX_SAFE_INTEGER, paragonCore.rows[k >> 2][k % 4].cap));
  const spread = pSpread(flat, pLeft(b), caps); paragonCore.groups.forEach((g, t) => { b[g] = spread.slice(t * 4, t * 4 + 4); });
  pSpread(b.nodes.map(n => n.rank), pNodeLeft(b), b.nodes.map(() => 5)).forEach((rank, i) => { b.nodes[i].rank = rank; });
});
function pReset() { if (!pIsCamp()) return false; pStore().build = pBlank(); pConfirm = false; pChanged(); return true; }
function pOpen() {
  if (!pIsCamp() || !pStore() || pPanel?.isOpen()) return;
  pConfirm = false; pPanel = paragonPanel.create(pApi.game, pApi.game.document);
  pPanel.open(pModel(), {
    change: pChange, rank: pRank, pick: pPick, average: pAverage,
    reset() { if (!pConfirm) { pConfirm = true; pDraw(); } else pReset(); },
    close() {
      pConfirm = false;
      if (pReturnToChar) {
        pReturnToChar = false;
        if (pIsCamp() && typeof pGame?.openCharacter === "function") {
          pCharIntent = pHeroLevel() >= 99 ? "paragon" : "bag";
          pGame.openCharacter("camp");
        }
      }
    }
  });
}
function pStartWorld() {
  pWrite(); pDetachQuest(); pRestoreAllMonsters(); pWorld = null; pRunXp = 0; pKills = 0; pStacks = 0; pFloorHits = 0; pFloorBoosted = 0;
  pSeen = new WeakSet(); pSavedLives = new WeakSet(); pCached.clear();
  pPanel?.close(); pPruneActors(); pSyncFloorState(); pAttachQuest(); pRefresh(pGame, true);
}
export default {
  onLoad(api) { pEpoch++; pApi = api; pEnabled = true; pMates = api.settings.get("mates") !== false; const saved = api.storage.get("state", null); pData = paragonCore.clean(saved); pDirty = saved !== null && JSON.stringify(saved) !== JSON.stringify(pData); pSavedAt = Date.now(); pPrepare(); },
  onCamp() { if (!pReady) pPrepare(); if (!pGame || pApi?.game?.raw?.() !== pGame) return; pWrite(); pDetachQuest(); pRestoreAllMonsters(); pWorld = null; pPanel?.close(); pStacks = 0; pCached.clear(); pPruneActors(); pSyncFloorState(); pRefreshAll(); pUpdateButton(); pSyncCharPanel(); },
  onWorldStart() { if (!pReady) { pPrepare(); return; } pStartWorld(); },
  onTick(_dt, ctx) {
    if (!pReady) { pPrepare(); return; }
    const g = pApi?.game?.raw?.(); if (!g) { pPanel?.close(); pDetachHud(); pDetachCharHooks(); pRestoreAllMonsters(); if (pButton) { pApi?.ui?.setMenuButton?.(null); pButton = ""; } return; }
    if (g !== pGame) {
      pDetachQuest(); pDetachStep(); pDetachHud(); pDetachCharHooks(); pRestoreAllMonsters(); pRefreshAll(); for (const actor of pActors) pCastAdjust(actor, true);
      for (const hook of pGameHooks.reverse()) { try { hook.restore(); } catch (_) {} }
      pGameHooks = []; pActors.clear(); pGame = null; pWorld = null; pInstall(g);
    } else { pAttachHud(g); pPatchMiniAction(g.hud); }
    if (ctx.inRun && g.world && pWorld !== g.world) pStartWorld();
    else if (ctx.inRun && g.world && pQuest !== (g.world.quests || null)) pAttachQuest();
    if (!ctx.inRun && g.camp && pWorld) { pWrite(); pDetachQuest(); pRestoreAllMonsters(); pWorld = null; pStacks = 0; pCached.clear(); pPruneActors(); pRefreshAll(); }
    pPruneDeadMonsters();
    const mates = pApi.settings.get("mates") !== false; if (pMates !== mates) { pMates = mates; pRefreshAll(); }
    if (g.camp) pUpdateButton();
    if (pDirty && Date.now() - pSavedAt >= 15000) pWrite();
    if (pNotice) {
      if (pApi.settings.get("notices") !== false) { const s = pStore(), lines = [`${pText("title")} ${s.level} (+${pNotice})`]; if (Math.floor((s.level - pNotice) / 100) < Math.floor(s.level / 100)) lines.push(...pBonusSummary()); pApi.ui.notice(lines, 4); }
      pNotice = 0; pUpdateButton();
    }
  },
  onCampEnd() { pPanel?.close(); },
  onCommand(name) { if (name === "status") return this.diagnostics(); if (name === "reset") return { reset: pReset() }; return null; },
  diagnostics() {
    const b = pBuild(), s = pStore();
    return pData && {
      mode: pMode(), level: s?.level, xp: s?.xp, runXp: pRunXp, build: b,
      auto: { magicFind: s?.level || 0, goldFind: s?.level || 0 },
      primary: pPrimary(pGame, pClass()),
      floor: { points: b?.core[3] || 0, limit: -(100 + 0.1 * (b?.core[3] || 0)), hooked: pHookedMonsters.size, hits: pFloorHits, boosted: pFloorBoosted },
      charm: pGame ? pCharm(pGame, pClass()) : null,
      xpBar: pXpOn,
      compatibility: pFlags
    };
  },
  onUnload() {
    pEpoch++; pPanel?.close(); pEnabled = false; pDetachQuest(); pDetachStep(); pDetachHud(); pDetachCharHooks(); pRestoreAllMonsters(); pMainFloorPts = 0; pCached.clear();
    pRefreshAll(); for (const actor of pActors) pCastAdjust(actor, true);
    for (const hook of pGameHooks.reverse()) { try { hook.restore(); } catch (_) {} }
    pGameHooks = []; pActors.clear(); pConvertMap = null; pWrite(); pApi?.ui.setMenuButton(null); pApi?.ui.notice([]); pGame = null; pData = null; pReady = null; pButton = "";
  }
};
