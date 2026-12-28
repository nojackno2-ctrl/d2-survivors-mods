// 每日任務：每天三個任務（普通、困難、挑戰），打任何關卡都會累積。
// 戰鬥中不佔畫面：完成時才短暫通知；要看進度，回營地跟阿卡拉說話，選「每日任務」（換成其他章的營地時是那一章的對應人物）。
// 獎勵都是遊戲原版的東西（由工具包請遊戲自己產生），拿掉 mod 後照樣能用。
const lang = (api) => { const raw = String(api?.lang ?? "zh-TW"); return raw === "zh-TW" || raw === "zh-CN" ? raw : "en"; };
const tr = (api, tw, cn, en) => { const l = lang(api); return l === "zh-TW" ? tw : l === "zh-CN" ? cn : en; };
const num = (n) => Math.floor(n).toLocaleString("en-US");
const clock = (sec) => { const s = Math.max(0, Math.round(sec)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

const FORMAT = 2; // 任務資料的格式；舊格式會重新出題
const TIERS = ["normal", "hard", "challenge"];
const TIER_NAME = { normal: ["普通", "普通", "Normal"], hard: ["困難", "困难", "Hard"], challenge: ["挑戰", "挑战", "Challenge"] };
const KEYS = ["terrorKey", "hateKey", "destructionKey"];
const ITEM_NAME = {
  unique: ["高階獨特裝備（屬性全滿）", "高阶独特装备（属性全满）", "high-level unique (perfect rolls)"],
  terrorKey: ["恐懼之鑰", "恐惧之钥", "Key of Terror"], hateKey: ["憎恨之鑰", "憎恨之钥", "Key of Hate"], destructionKey: ["毀滅之鑰", "毁灭之钥", "Key of Destruction"],
  token: ["赦免徽章", "赦免徽章", "Token of Absolution"],
};

// 任務種類。tierPct＝要打的恐怖層占自己最高層的幾成；沒打過恐怖層的角色改出不需要恐怖層的題目。
const QUESTS = {
  normal: [
    { id: "kill", target: (lv) => 1500 + 65 * lv },
    { id: "gold", target: (lv) => 20000 + 2800 * lv },
    { id: "clear", target: () => 3, tierPct: 0.3, terror: true },
  ],
  hard: [
    { id: "clear", target: () => 2, tierPct: 0.6, terror: true },
    { id: "boss", target: (lv) => 15 + Math.floor(lv / 10) },
    { id: "runKill", target: (lv) => 500 + 35 * lv },
  ],
  challenge: [
    { id: "clear", target: () => 1, tierPct: 0.85, terror: true },
    { id: "fast", target: () => 1, tierPct: 0.6, limitSec: 300, terror: true },
    { id: "streak", target: () => 5, tierPct: 0.5, terror: true },
    { id: "boss", target: (lv) => 40 + Math.floor(lv / 4), terror: false },
  ],
};
// 三個任務的金幣加起來＝恰西全部屬性各升一級的總費用＋目前角色用最高層數打 20 場的金幣；算不出來才用固定數字
const INCOME_RUNS = 20;
// 遊戲的層數金幣加成（畫面上的「Pays +N% gold」）：前 40 層每層 3%，之後每層 1%
const tierGold = (t) => (3 * Math.min(t, 40) + Math.max(0, t - 40)) / 100;
const GOLD = { normal: 0.2, hard: 0.3, challenge: 0.5 }, GOLD_FALLBACK = 1700000;
const STREAK_DAYS = 7;

function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function random(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pickOne = (list, rng) => list[Math.floor(rng() * list.length)];

function makeQuests(date, level, hasTerror, percent) {
  const rng = random(hash("v2:" + date)), lv = Math.max(1, Math.min(99, Math.round(level || 1))), used = new Set(), scale = Math.max(0.5, percent / 100);
  return TIERS.map((tier) => {
    const pool = QUESTS[tier].filter((q) => hasTerror ? q.terror !== false : !q.terror), fresh = pool.filter((q) => !used.has(q.id)), q = pickOne(fresh.length ? fresh : pool, rng);
    used.add(q.id);
    const base = q.target(lv), target = base >= 10 ? Math.round(base * scale) : base;
    const items = tier === "normal" ? [pickOne(KEYS, rng)] : tier === "hard" ? ["unique"] : ["unique", "unique"];
    return { tier, id: q.id, target, tierPct: q.tierPct || 0, limitSec: q.limitSec || 0, progress: 0, done: false, reward: { gold: Math.round(GOLD_FALLBACK * GOLD[tier] * Math.max(0.2, lv / 99) / 1000) * 1000, items } };
  });
}

const needTier = (q, best) => q.tierPct ? Math.max(1, Math.floor(best * q.tierPct)) : 0;
function questText(api, q, best) {
  const t = needTier(q, best), n = num(q.target);
  switch (q.id) {
    case "kill": return tr(api, `擊殺 ${n} 隻怪物`, `击杀 ${n} 只怪物`, `Kill ${n} monsters`);
    case "gold": return tr(api, `打到 ${n} 金幣`, `打到 ${n} 金币`, `Earn ${n} gold in battle`);
    case "boss": return tr(api, `擊敗 ${n} 隻頭目`, `击败 ${n} 只头目`, `Defeat ${n} bosses`);
    case "runKill": return tr(api, `在同一場擊殺 ${n} 隻怪物`, `在同一场击杀 ${n} 只怪物`, `Kill ${n} monsters in one run`);
    case "clear": return tr(api, `打贏恐怖 ${t} 層以上 ${n} 次`, `打赢恐怖 ${t} 层以上 ${n} 次`, `Clear Terror ${t} or higher ${n} time(s)`);
    case "fast": return tr(api, `在 ${clock(q.limitSec)} 內打贏恐怖 ${t} 層以上`, `在 ${clock(q.limitSec)} 内打赢恐怖 ${t} 层以上`, `Clear Terror ${t} or higher within ${clock(q.limitSec)}`);
    case "streak": return tr(api, `連續打贏恐怖 ${t} 層以上 ${n} 場（輸了或中途離開重算）`, `连续打赢恐怖 ${t} 层以上 ${n} 场（输了或中途离开重算）`, `Win ${n} runs in a row on Terror ${t} or higher (losing or leaving resets it)`);
    default: return q.id;
  }
}
// 物品名稱優先用遊戲畫面上的譯名
const itemText = (api, kind) => { const n = ITEM_NAME[kind] || [kind, kind, kind]; return kind === "unique" || lang(api) === "en" ? tr(api, ...n) : api.translate(n[2], tr(api, ...n)); };
function rewardText(api, reward) {
  const count = new Map(); for (const k of reward.items) count.set(k, (count.get(k) || 0) + 1);
  return [...(reward.gold ? [tr(api, `${num(reward.gold)} 金幣`, `${num(reward.gold)} 金币`, `${num(reward.gold)} gold`)] : []), ...[...count].map(([k, n]) => itemText(api, k) + (n > 1 ? ` ×${n}` : ""))].join(tr(api, "、", "、", ", "));
}
const allReward = () => ({ gold: 0, items: [...KEYS, "token"] });
const streakReward = () => ({ gold: 0, items: ["unique", "unique"] });

let state = null, run = null, dirty = false, savedAt = 0, giving = false, giveAt = 0, lastGold = null;

function save(api) { api.storage.set("state", state); dirty = false; savedAt = Date.now(); }
const daysApart = (a, b) => { const x = Date.parse(a + "T00:00:00Z"), y = Date.parse(b + "T00:00:00Z"); return Number.isFinite(x) && Number.isFinite(y) ? Math.round((y - x) / 86400000) : NaN; };
// 每場金幣用實際打到的算：撿到的金幣＝基礎 ×（主角加成＋層數加成），記下基礎就能換算到最高層
function noteIncome(ctx) {
  if (!run || !(run.tier > 0) || !(run.gold > 0) || !ctx.cls) return;
  const all = (state.income ||= {}), was = all[ctx.cls], base = run.gold / (run.goldGain + tierGold(run.tier)), n = Math.min(9, was?.n || 0);
  all[ctx.cls] = { base: ((was?.base || 0) * n + base) / (n + 1), n: n + 1, gain: run.goldGain }; dirty = true;
}
function incomeOf(ctx) {
  const x = state.income?.[ctx.cls], best = ctx.terrorBest || 0;
  return x && best > 0 ? Math.round(x.base * (x.gain + tierGold(best)) * INCOME_RUNS) : 0;
}
// 恰西的價格要問遊戲（非同步）；兩個數字都有了就固定下來，當天不再變動。已完成的任務不改
function priceQuests(api) {
  const mine = state, ctx = api.ctx, income = incomeOf(ctx);
  if (mine.price?.upgrade > 0 && (mine.price.income > 0 || !income)) return;
  const apply = (upgrade) => {
    if (state !== mine || !(upgrade > 0 || income > 0)) return;
    mine.price = { upgrade: upgrade || 0, income, tier: income ? ctx.terrorBest : 0 };
    // 已經領走的先扣掉，剩下的按比例分給還沒完成的；最後一題拿餘數，三題加起來剛好等於總額
    const open = mine.quests.filter((q) => !q.done), weight = open.reduce((a, q) => a + GOLD[q.tier], 0);
    const rest = Math.max(0, mine.price.upgrade + mine.price.income - mine.quests.reduce((a, q) => a + (q.done ? q.reward.gold : 0), 0));
    let given = 0;
    open.forEach((q, i) => { q.reward.gold = i === open.length - 1 ? rest - given : Math.round(rest * GOLD[q.tier] / weight / 1000) * 1000; given += q.reward.gold; });
    save(api);
  };
  if (mine.price?.upgrade > 0) return apply(mine.price.upgrade); // 同一拍就要完成的任務，也拿得到新的金額
  Promise.resolve(api.reward.upgradeCost()).then(apply).catch(() => {});
}
function openDay(ctx, api) {
  const today = ctx.localDate;
  if (state?.date === today) return false;
  const old = state || api.storage.get("state", null);
  if (old?.format === FORMAT && old.date === today && Array.isArray(old.quests)) {
    state = old; state.pending = (state.pending || []).filter((k) => ITEM_NAME[k]); // 不再發的東西（法典）不補發
    priceQuests(api); return false;
  }
  const kept = old?.format === FORMAT, finished = kept && (old.allDone || old.counted) && daysApart(old.date, today) === 1;
  const best = ctx.terrorBest || 0;
  state = {
    format: FORMAT, date: today, best, quests: makeQuests(today, ctx.level, best > 0, api.settings.get("difficulty")),
    income: kept && old.income ? old.income : {}, // 各職業每場打到的金幣，跨日保留
    allDone: false, streak: finished ? old.streak || 0 : 0,
    pending: kept && Array.isArray(old.pending) ? old.pending.filter((k) => ITEM_NAME[k]) : [], // 還沒拿到的物品留到隔天也不會消失
    totalDone: Number.isFinite(old?.totalDone) ? old.totalDone : 0,
  };
  save(api);
  priceQuests(api);
  return true;
}

// 重置今天的任務（工具包 CLI 的 mods command，要金鑰）：進度歸零、可以再領一次獎勵。
// 連續天數、每場收益紀錄和還沒掉的獎勵都留著；今天已經算過一天，重打完不再多算。
function resetDay(ctx, api) {
  const best = ctx.terrorBest || 0, { price, ...keep } = state;
  state = { ...keep, best, quests: makeQuests(state.date, ctx.level, best > 0, api.settings.get("difficulty")), counted: !!(state.counted || state.allDone), allDone: false };
  if (run) run.startKills = run.kills; // 這一場重置前的擊殺不算
  save(api);
  priceQuests(api);
}

// 金幣馬上給；物品排隊，在戰鬥中一件一件掉在腳邊
function award(api, reward) {
  let gold = 0;
  if (reward.gold > 0) { const r = api.reward.gold(reward.gold); if (r.ok) { gold = r.added || 0; if (Number.isFinite(lastGold)) lastGold += gold; } }
  state.pending.push(...reward.items);
  return gold;
}
function finish(api, q, best) {
  q.done = true; q.progress = q.target;
  award(api, q.reward);
  const lines = [tr(api, "每日任務完成！", "每日任务完成！", "Daily quest complete!"), questText(api, q, best), tr(api, "獎勵：", "奖励：", "Reward: ") + rewardText(api, q.reward)];
  api.log.info(lines.join("｜"));
  if (!state.allDone && state.quests.every((x) => x.done)) {
    const again = state.counted; // 今天重置過、已經算過一天
    state.allDone = true; if (!again) { state.streak++; state.totalDone++; }
    award(api, allReward());
    lines.push(tr(api, "今天全部完成，額外獎勵：", "今天全部完成，额外奖励：", "All done today, bonus: ") + rewardText(api, allReward()));
    if (!again && state.streak % STREAK_DAYS === 0) { award(api, streakReward()); lines.push(tr(api, `連續 ${state.streak} 天，再送：`, `连续 ${state.streak} 天，再送：`, `${state.streak}-day streak: `) + rewardText(api, streakReward())); }
    api.log.info(lines[lines.length - 1]);
  }
  api.ui.notice(lines, 9);
  save(api);
}
function advance(api, id, amount, test = () => true) {
  for (const q of state.quests) {
    if (q.done || q.id !== id || !(amount > 0) || !test(q)) continue;
    q.progress = Math.min(q.target, q.progress + amount); dirty = true;
    if (q.progress >= q.target) finish(api, q, run?.best ?? state.best);
  }
}

function give(ctx, api) {
  if (giving || !state.pending.length || ctx.state !== "playing" || !ctx.inRun || ctx.training || Date.now() < giveAt) return;
  const kind = state.pending[0], mine = state;
  giving = true;
  // 先記成已發再請遊戲產生：中途關遊戲頂多少一件，不會重複領
  state.pending.shift(); save(api);
  Promise.resolve(api.reward.item(kind, kind === "unique" ? { perfect: true, minLevel: 60 } : {})).catch((e) => ({ ok: false, reason: String(e?.message || e), retry: false })).then((r) => {
    giving = false; giveAt = Date.now() + (r.ok ? 700 : r.retry ? 2000 : 30000);
    if (r.ok) return api.ui.notice([tr(api, "每日任務獎勵：", "每日任务奖励：", "Daily quest reward: ") + (r.name || itemText(api, kind)) + (r.perfect ? tr(api, "（屬性全滿）", "（属性全满）", " (perfect rolls)") : ""), tr(api, "掉在你腳邊", "掉在你脚边", "Dropped at your feet")], 7);
    const keep = state || mine; // 等待期間可能換日或停用
    keep.pending.unshift(kind); api.storage.set("state", keep);
    if (!r.retry) api.log.warn(tr(api, "獎勵暫時發不出來：", "奖励暂时发不出来：", "Reward not delivered yet: ") + r.reason);
  });
}

function openList(api) {
  const ctx = api.ctx; openDay(ctx, api);
  const best = run?.best ?? ctx.terrorBest ?? state.best, done = state.quests.filter((q) => q.done).length, left = STREAK_DAYS - (state.streak % STREAK_DAYS);
  const note = state.quests.map((q) => {
    const progress = q.done ? tr(api, "已完成", "已完成", "Done") : `${num(q.progress)} / ${num(q.target)}`;
    return `${q.done ? "✓" : "・"}【${tr(api, ...TIER_NAME[q.tier])}】${questText(api, q, best)}\n　${tr(api, "進度", "进度", "Progress")}：${progress}\n　${tr(api, "獎勵", "奖励", "Reward")}：${rewardText(api, q.reward)}`;
  });
  if (state.price) {
    const { upgrade, income, tier } = state.price, parts = [];
    if (upgrade) parts.push(tr(api, `恰西全部屬性各升一級 ${num(upgrade)}`, `恰西全部属性各升一级 ${num(upgrade)}`, `every Charsi upgrade once ${num(upgrade)}`));
    if (income) parts.push(tr(api, `打 ${INCOME_RUNS} 場恐怖 ${tier} 層 ${num(income)}`, `打 ${INCOME_RUNS} 场恐怖 ${tier} 层 ${num(income)}`, `${INCOME_RUNS} runs of Terror ${tier} ${num(income)}`));
    note.push(tr(api, `今天的金幣共 ${num(upgrade + income)}：`, `今天的金币共 ${num(upgrade + income)}：`, `Gold today, ${num(upgrade + income)}: `) + parts.join(tr(api, "＋", "＋", " + ")) + (income ? "" : tr(api, "\n用這個角色打贏一場恐怖層後，會再加上 20 場的金幣收益。", "\n用这个角色打赢一场恐怖层后，会再加上 20 场的金币收益。", "\nWin one Terror run with this hero to add the gold of 20 runs.")));
  }
  note.push(tr(api, `三個都完成（${done}/3）再送：`, `三个都完成（${done}/3）再送：`, `Finish all three (${done}/3) for: `) + rewardText(api, allReward()));
  note.push(tr(api, `連續完成 ${state.streak} 天，再 ${left} 天送：`, `连续完成 ${state.streak} 天，再 ${left} 天送：`, `${state.streak}-day streak, ${left} more day(s) for: `) + rewardText(api, streakReward()));
  if (state.pending.length) note.push(tr(api, `還有 ${state.pending.length} 件獎勵，下次戰鬥時會掉在你腳邊。`, `还有 ${state.pending.length} 件奖励，下次战斗时会掉在你脚边。`, `${state.pending.length} reward(s) waiting; they drop at your feet in your next battle.`));
  api.ui.openForm({ title: tr(api, "每日任務", "每日任务", "Daily Quests"), note: note.join("\n\n"), fields: [], buttons: [{ id: "cancel", label: tr(api, "關閉", "关闭", "Close"), primary: true }] }, () => false);
}

// 入口：阿卡拉的對話選單。更換營地 mod 換成其他章時，卓格南、奧瑪斯、賈梅拉、瑪拉用的也是 akara 這個位置。
let entryOf = null, entryHooks = [], entryButton = false;
function questItem(api, game) {
  const done = state?.quests.filter((q) => q.done).length ?? 0, waiting = state?.pending.length ?? 0;
  return {
    _d2daily: true,
    label: tr(api, "每日任務", "每日任务", "Daily Quests"),
    note: { text: tr(api, `今天完成 ${done}/3`, `今天完成 ${done}/3`, `${done}/3 done today`) + (waiting ? tr(api, `，${waiting} 件獎勵待領`, `，${waiting} 件奖励待领`, `, ${waiting} reward(s) waiting`) : ""), color: done === 3 ? "green" : "grey" },
    run: () => { game.hud?.hideNpcMenu?.(); if (game.camp) game.state = "camp"; openList(api); },
  };
}
function dropEntry(api) {
  for (const hook of entryHooks) try { hook?.restore?.(); } catch {}
  entryHooks = []; entryOf = null;
  if (entryButton) { entryButton = false; api.ui.setMenuButton(null); }
}
function showButton(api) {
  if (entryButton) return;
  entryButton = true; api.ui.setMenuButton(tr(api, "每日任務", "每日任务", "Daily Quests"), () => openList(api), { where: "camp" });
}
function attachEntry(api) {
  const game = api.game?.raw?.();
  // 專家模式拿不到遊戲物件：已經掛上的對話選單照用，還沒掛上就用營地按鈕
  if (!game) { if (!entryHooks.length) showButton(api); return; }
  if (game === entryOf) return;
  dropEntry(api); entryOf = game;
  let page = ""; // 只加在阿卡拉的第一頁，不加在「找回以前的角色」等子頁
  if (["openAkara", "talkInCamp", "showCampMenu"].every((name) => typeof game[name] === "function")) {
    entryHooks = [
      api.game.wrap(game, "openAkara", (original) => function (confirm, tab, ...rest) {
        const before = page; page = tab ?? "main";
        try { return original.call(this, confirm, tab, ...rest); } finally { page = before; }
      }),
      api.game.wrap(game, "showCampMenu", (original) => function (id, items, ...rest) {
        if (state && id === "akara" && page === "main" && Array.isArray(items) && !items.some((x) => x?._d2daily)) items = [...items.slice(0, 1), questItem(api, this), ...items.slice(1)];
        return original.call(this, id, items, ...rest);
      }),
      // 阿卡拉正在交代自己的任務時，遊戲只說話、不開選單；這時補開只有每日任務的選單，才不會找不到入口
      api.game.wrap(game, "talkInCamp", (original) => function (id, ...rest) {
        const result = original.call(this, id, ...rest);
        if (state && id === "akara" && this.camp && this.state === "camp" && !this.swapping) this.showCampMenu(id, [questItem(api, this)]);
        return result;
      }),
    ];
  }
  if (entryHooks.length === 3 && entryHooks.every(Boolean)) return;
  // 遊戲改版掛不上時退回營地按鈕，不讓玩家沒有入口
  for (const hook of entryHooks) try { hook?.restore?.(); } catch {}
  entryHooks = [];
  api.log.warn(tr(api, "找不到阿卡拉的對話選單，改用營地按鈕。", "找不到阿卡拉的对话选单，改用营地按钮。", "Akara's menu was not found; using a camp button instead."));
  showButton(api);
}

function pinned(api) {
  if (!api.settings.get("pinProgress")) return api.ui.setBanner([]);
  api.ui.setBanner(state.quests.map((q) => `${q.done ? "✓" : "・"} ${questText(api, q, run?.best ?? state.best)}　${q.done ? "" : `${num(q.progress)}/${num(q.target)}`}`));
}

// 一場的結果：打贏看 tierDone；沒打贏就換場、回營地或陣亡，連勝歸零
function closeRun(api) {
  if (run && !run.won && run.tier > 0 && run.sec > 3) for (const q of state.quests) if (q.id === "streak" && !q.done && q.progress && run.tier >= needTier(q, run.best)) { q.progress = 0; dirty = true; }
  run = null;
}
function beginRun(ctx) { run = { id: ctx.worldId, tier: ctx.terrorTier, best: ctx.terrorBest || 0, kills: ctx.kills, startKills: ctx.kills, gold: 0, goldGain: ctx.goldGain || 1, boss: new Set(), won: !!ctx.tierDone, sec: ctx.elapsedSec }; if (ctx.boss?.dead) run.boss.add(ctx.boss.uid); }

export default {
  onLoad(api) {
    state = null; run = null; dirty = false; giving = false; giveAt = 0; lastGold = null;
    openDay(api.ctx, api);
    attachEntry(api);
    api.onCleanup(() => { if (state) save(api); dropEntry(api); api.ui.notice([]); api.ui.setBanner([]); });
  },
  onCamp(ctx, api) { attachEntry(api); openDay(ctx ?? api.ctx, api); },
  onWorldStart(ctx, api) { attachEntry(api); openDay(ctx, api); closeRun(api); if (ctx.inRun) beginRun(ctx); },
  onTick(_dt, ctx, api) {
    openDay(ctx, api);
    if (run && (ctx.worldId !== run.id || (!ctx.inRun && !ctx.tierDone && ["camp", "select", "menu", "dead"].includes(ctx.state)))) closeRun(api);
    if (!run && ctx.inRun && !ctx.training) beginRun(ctx);

    // 總金幣（存檔＋場上還沒入帳的）增加才算；買賣在營地，不算
    if (ctx.inRun && Number.isFinite(lastGold) && ctx.goldTotal > lastGold) { if (run) run.gold += ctx.goldTotal - lastGold; advance(api, "gold", ctx.goldTotal - lastGold); }
    lastGold = ctx.inRun ? api.ctx.goldTotal : null;

    if (run) {
      run.sec = Math.max(run.sec, ctx.elapsedSec); run.tier = ctx.terrorTier || run.tier;
      const killed = ctx.kills - run.kills; run.kills = Math.max(run.kills, ctx.kills);
      if (killed > 0) {
        advance(api, "kill", killed);
        const total = run.kills - run.startKills;
        for (const q of state.quests) if (q.id === "runKill" && !q.done && total > q.progress) advance(api, "runKill", total - q.progress);
      }
      if (ctx.boss?.dead && ctx.boss.uid && !run.boss.has(ctx.boss.uid)) { run.boss.add(ctx.boss.uid); advance(api, "boss", 1); }
      if (ctx.tierDone && !run.won) {
        run.won = true; noteIncome(ctx); priceQuests(api);
        if (run.tier > 0) {
          const enough = (q) => run.tier >= needTier(q, run.best);
          advance(api, "clear", 1, enough); advance(api, "streak", 1, enough);
          advance(api, "fast", 1, (q) => enough(q) && run.sec <= q.limitSec);
        }
      }
    }
    give(ctx, api);
    if (dirty && Date.now() - savedAt >= 5000) save(api);
    pinned(api);
  },
  onCommand(name, ctx, api) {
    if (name !== "reset") return null;
    this.onTick(0, ctx, api); // 先結算到現在：重置前的擊殺、金幣、勝利和換日都不可算進重置後的任務
    resetDay(api.ctx, api);
    api.log.info(tr(api, "已重置今天的每日任務", "已重置今天的每日任务", "Today's quests were reset"));
    return { date: state.date, streak: state.streak, quests: state.quests.map((q) => ({ tier: q.tier, text: questText(api, q, ctx.terrorBest || state.best) })) };
  },
  diagnostics: () => state && { date: state.date, quests: state.quests.map((q) => ({ tier: q.tier, id: q.id, progress: q.progress, target: q.target, done: q.done })), pending: state.pending.length, streak: state.streak },
  onUnload(api) { if (state) save(api); state = null; run = null; api.ui.setBanner([]); },
};
