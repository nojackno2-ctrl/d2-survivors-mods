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
const WHY = { clear: ["通關", "通关", "Cleared"], dead: ["陣亡", "阵亡", "Defeated"], left: ["離開", "离开", "Left"], worldChanged: ["換局", "换局", "New run"], cleanup: ["停用", "停用", "Turned off"], unload: ["停用", "停用", "Turned off"] };
const title = (api) => tr(api, "頭目連戰", "头目连战", "Boss Rush");

let state = null;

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
  Object.assign(state, { active: true, finished: false, settled: false, worldId: ctx.worldId, wave: 0, kills: 0, start: ctx.elapsedSec, queue: [], alive: new Map(), waveSize: 0, restUntil: null, leaveUntil: null, spot: ctx.playerPos ? { x: ctx.playerPos.x, y: ctx.playerPos.y } : null });
  hold(ctx, api);
  api.run.clearField({});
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
  for (let n = 0; n < 20 && state.queue.length; n++) {
    const b = state.queue[0], got = api.director.spawnBoss({ monster: b.monster, name: b.name, hpMult: hp, dmgMult: dmg, ...(b.key && { key: b.key }), ...(b.organ && { organ: b.organ }), ...(b.actBoss && { actBoss: true }) });
    if (!got?.uid) {
      if (++state.tries < 25) return;
      api.log.warn(tr(api, `叫不出 ${bossLabel(api, b.monster, b.name)}，這一波少一隻`, `叫不出 ${bossLabel(api, b.monster, b.name)}，这一波少一只`, `Could not summon ${b.name}; this wave has one fewer`));
      state.waveSize--;
    } else state.alive.set(got.uid, b);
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
    state = { record: loadRecord(api), active: false, finished: false, settled: true, worldId: 0, wave: 0, kills: 0, queue: [], alive: new Map(), restUntil: null, leaveUntil: null };
    api.onCleanup(() => { release(api); settle(api, "cleanup", api.ctx.elapsedSec); api.ui.setBanner([]); });
  },
  onWorldStart(ctx, api) {
    if (state.worldId !== ctx.worldId) settle(api, "worldChanged", ctx.elapsedSec);
    if (ctx.inRun) begin(ctx, api); else release(api);
  },
  onTick(_dt, ctx, api) {
    const busy = state.active || state.leaveUntil !== null;
    if (busy && ctx.inRun && ctx.worldId !== state.worldId) { settle(api, "worldChanged", ctx.elapsedSec); begin(ctx, api); }
    else if (busy && !ctx.inRun) {
      state.leaveUntil = null; release(api);
      settle(api, ctx.state === "dead" && (Number.isFinite(ctx.deathTime) || ctx.playerLife <= 0) ? "dead" : "left", ctx.elapsedSec);
      return api.ui.setBanner([]);
    }
    if (!ctx.inRun || ctx.state !== "playing") return;
    if (state.finished && state.worldId === ctx.worldId) return; // 已經通關的那一局不再開打
    if (!busy) begin(ctx, api);
    hold(ctx, api);
    if (!ctx.training) giveReward(ctx, api);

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
  diagnostics: () => state && { wave: state.wave, alive: state.alive.size, waiting: state.queue.length, kills: state.kills, record: { ...state.record } },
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
  onUnload(api) { release(api); settle(api, "unload", api.ctx.elapsedSec); api.ui.setBanner([]); state = null; },
};
