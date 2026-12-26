// 每日任務（community.daily-quests）：純唯讀觀測，依本機日期決定性產生 3 個任務，完成後自動領獎並防重複領獎。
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

const QUEST_LABELS = {
  kill: { "zh-TW": "擊殺怪物", "zh-CN": "击杀怪物", en: "Kill monsters" },
  boss: { "zh-TW": "擊敗頭目", "zh-CN": "击败头目", en: "Defeat bosses" },
  gold: { "zh-TW": "收集金幣", "zh-CN": "收集金币", en: "Collect gold" },
  clear: { "zh-TW": "通關恐怖層", "zh-CN": "通关恐怖层", en: "Clear Terror tier" },
  survive: { "zh-TW": "累計生存（秒）", "zh-CN": "累计生存（秒）", en: "Survive (sec)" },
};

function questLabel(api, q) {
  const entry = QUEST_LABELS[q.id];
  if (entry) return entry[uiLang(api)] || entry.en;
  return q.label || q.id;
}
function fnv1a32(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildPool(lv, api) {
  const safeLv = Math.max(1, Math.min(99, Math.round(lv || 1)));
  return [
    {
      id: "kill",
      label: "擊殺怪物",
      target: api.settings.get("killBase") + api.settings.get("killPerLv") * safeLv,
      reward: { gold: api.settings.get("killGoldBase") + api.settings.get("killGoldPerLv") * safeLv },
    },
    {
      id: "boss",
      label: "擊敗頭目",
      target: api.settings.get("bossBase") + Math.floor(safeLv / Math.max(1, api.settings.get("bossLvStep"))),
      reward: { gold: Math.round(api.settings.get("bossGoldReward")) },
    },
    {
      id: "gold",
      label: "收集金幣",
      target: api.settings.get("goldBase") + api.settings.get("goldPerLv") * safeLv,
      reward: { gold: api.settings.get("goldRewardBase") + api.settings.get("goldRewardPerLv") * safeLv },
    },
    {
      id: "clear",
      label: "通關恐怖層",
      target: Math.round(api.settings.get("clearTarget")),
      reward: { gold: Math.round(api.settings.get("clearGoldReward")) },
    },
    {
      id: "survive",
      label: "累計生存（秒）",
      target: Math.round(api.settings.get("surviveBaseSec")),
      reward: { gold: Math.round(api.settings.get("surviveGoldReward")) },
    },
  ];
}

function generateDailyQuests(dateStr, lv, api) {
  const pool = buildPool(lv, api);
  const count = Math.max(1, Math.min(pool.length, Math.round(api.settings.get("questsPerDay"))));
  const salt = api.settings.get("seedSalt");
  const rng = mulberry32(fnv1a32(`${dateStr}:${salt}`));
  const remaining = pool.slice();
  const picked = [];
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(rng() * remaining.length);
    const q = remaining.splice(idx, 1)[0];
    picked.push({
      id: q.id,
      label: q.label,
      target: q.target,
      progress: 0,
      claimed: false,
      reward: q.reward,
    });
  }
  return picked;
}

function isYesterday(prevDate, curDate) {
  if (!prevDate || !curDate) return false;
  const p = Date.parse(`${prevDate}T00:00:00Z`);
  const c = Date.parse(`${curDate}T00:00:00Z`);
  if (!Number.isFinite(p) || !Number.isFinite(c)) return false;
  return Math.round((c - p) / 86400000) === 1;
}

let state = null;
let tracker = null;

function createTracker() {
  return {
    worldId: 0,
    lastKills: 0,
    lastWorldGold: 0,
    lastSaveGold: 0,
    lastElapsed: 0,
    countedBossUids: new Set(),
    lastBossDead: false,
    countedClearWorldIds: new Set(),
    dirty: false,
    lastSavedAt: 0,
  };
}

function ensureDateState(ctx, api) {
  const today = ctx.localDate;
  if (state && state.date === today) return false;
  const stored = api.storage.get("state", null);
  if (stored && typeof stored === "object" && stored.date === today && Array.isArray(stored.quests)) {
    state = stored;
    return false;
  }
  const prev = state || (stored && typeof stored === "object" ? stored : null);
  const allPrevDone = !!(prev && Array.isArray(prev.quests) && prev.quests.length > 0 && prev.quests.every((q) => q.claimed));
  const claimedDates = prev && Array.isArray(prev.claimedDates) ? prev.claimedDates.slice(-30) : [];
  const nextStreak = prev ? (allPrevDone && isYesterday(prev.date, today) ? (prev.streak || 0) + 1 : 0) : 0;
  const alreadyBonusToday = claimedDates.includes(today);
  state = {
    date: today,
    lockedLevel: Math.max(1, Math.min(99, Math.round(ctx.level || 1))),
    quests: generateDailyQuests(today, ctx.level, api),
    bonusClaimed: alreadyBonusToday && api.settings.get("preventSameDayReclaim"),
    claimedDates,
    lastClaimedDate: prev?.lastClaimedDate || "",
    streak: nextStreak,
    totalDone: Number.isFinite(prev?.totalDone) ? prev.totalDone : 0,
  };
  api.storage.set("state", state);
  tracker.dirty = false;
  return true;
}

function grantReward(reward, api) {
  if (!reward || typeof reward !== "object") return false;
  if (reward.gold > 0) return giveGold(reward.gold, api).ok;
  return false;
}

// 自己發的獎勵不算「收集金幣」的進度
function giveGold(amount, api) {
  const result = api.reward.gold(amount);
  if (result.ok && Number.isFinite(tracker.lastGoldTotal)) tracker.lastGoldTotal += result.added || 0;
  return result;
}

function checkAndClaim(api) {
  let changed = false;
  for (const q of state.quests) {
    if (!q.claimed && q.progress >= q.target) {
      q.progress = q.target;
      q.claimed = true;
      grantReward(q.reward, api);
      const qName = questLabel(api, q);
      api.log.info(tr(
        api,
        `任務完成並領獎：${qName}（${q.target}）`,
        `任务完成并领奖：${qName}（${q.target}）`,
        `Quest completed & claimed: ${qName} (${q.target})`,
      ));
      changed = true;
    }
  }
  const allDone = state.quests.length > 0 && state.quests.every((q) => q.claimed);
  if (allDone && !state.bonusClaimed) {
    const prevent = api.settings.get("preventSameDayReclaim");
    if (!(prevent && state.lastClaimedDate === state.date)) {
      state.bonusClaimed = true;
      state.lastClaimedDate = state.date;
      if (!state.claimedDates.includes(state.date)) state.claimedDates.push(state.date);
      state.totalDone++;
      const bonusGold = Math.round(api.settings.get("bonusGold"));
      if (bonusGold > 0) giveGold(bonusGold, api);
      api.log.info(tr(
        api,
        `今日 ${state.quests.length} 項任務全完成！額外獎勵 金幣 +${bonusGold}`,
        `今日 ${state.quests.length} 项任务全完成！额外奖励 金币 +${bonusGold}`,
        `All ${state.quests.length} daily quests completed! Bonus: Gold +${bonusGold}`,
      ));
      changed = true;
    }
  }
  return changed;
}

function addProgress(id, amount) {
  if (!(amount > 0)) return false;
  let changed = false;
  for (const q of state.quests) {
    if (q.id === id && !q.claimed) {
      const next = Math.min(q.target, q.progress + amount);
      if (next !== q.progress) {
        q.progress = next;
        changed = true;
      }
    }
  }
  return changed;
}

function renderHud(api) {
  if (!api.settings.get("showBanner")) {
    api.ui.setBanner([]);
    return;
  }
  const lines = [tr(api, `每日任務（${state.date}）`, `每日任务（${state.date}）`, `Daily Quests (${state.date})`)];
  for (const q of state.quests) {
    const mark = q.claimed ? "[✓]" : "[ ]";
    lines.push(`${mark} ${questLabel(api, q)} ${Math.floor(q.progress)}/${q.target}`);
  }
  if (state.bonusClaimed) lines.push(tr(api, "★ 全完成獎勵已領取", "★ 全完成奖励已领取", "★ Bonus reward claimed"));
  api.ui.setBanner(lines);
}

function syncBaselines(ctx) {
  tracker.worldId = ctx.worldId;
  tracker.lastKills = ctx.kills;
  tracker.lastWorldGold = ctx.worldGold;
  tracker.lastSaveGold = ctx.saveGold;
  tracker.lastElapsed = ctx.elapsedSec;
  tracker.lastBossDead = !!(ctx.boss && ctx.boss.dead);
  if (ctx.boss && ctx.boss.dead && ctx.boss.uid) tracker.countedBossUids.add(ctx.boss.uid);
  if (ctx.tierDone && ctx.worldId) tracker.countedClearWorldIds.add(ctx.worldId);
}

export default {
  onLoad(api) {
    tracker = createTracker();
    const ctx = api.ctx;
    ensureDateState(ctx, api);
    syncBaselines(ctx);
    renderHud(api);
    api.log.info(tr(api, `每日任務已載入（${state.date}）`, `每日任务已加载（${state.date}）`, `Daily Quests loaded (${state.date})`));
    api.onCleanup(() => {
      if (state && tracker?.dirty) {
        api.storage.set("state", state);
        tracker.dirty = false;
      }
      api.ui.setBanner([]);
    });
  },
  onWorldStart(ctx, api) {
    if (!tracker) tracker = createTracker();
    ensureDateState(ctx, api);
    syncBaselines(ctx);
    renderHud(api);
  },
  onTick(dt, ctx, api) {
    if (!tracker) tracker = createTracker();
    const rolled = ensureDateState(ctx, api);
    if (rolled) {
      tracker.countedBossUids.clear();
      tracker.countedClearWorldIds.clear();
      syncBaselines(ctx);
    }

    if (ctx.worldId !== tracker.worldId) {
      syncBaselines(ctx);
    }

    let changed = false;
    const useClamp = api.settings.get("useGoldDeltaClamp");

    // 擊殺數差額
    const killDelta = ctx.kills - tracker.lastKills;
    if (killDelta > 0) changed = addProgress("kill", killDelta) || changed;
    tracker.lastKills = useClamp ? Math.max(0, ctx.kills) : ctx.kills;

    // 金幣差額（只計正增量）
    // 用總金幣（存檔＋場上還沒入帳的）：陣亡、開商店或切到背景時的入帳不會重複算
    const total = Number.isFinite(ctx.goldTotal) ? ctx.goldTotal : ctx.saveGold + (ctx.inRun ? ctx.worldGold : 0);
    const goldDelta = Number.isFinite(tracker.lastGoldTotal) ? total - tracker.lastGoldTotal : 0;
    if (goldDelta > 0) changed = addProgress("gold", goldDelta) || changed;
    tracker.lastGoldTotal = total;
    tracker.lastWorldGold = ctx.worldGold;
    tracker.lastSaveGold = ctx.saveGold;

    // 生存秒數增量
    if (ctx.inRun && ctx.state === "playing") {
      const secDelta = ctx.elapsedSec > tracker.lastElapsed ? (ctx.elapsedSec - tracker.lastElapsed) : (dt > 0 ? dt : 0);
      if (secDelta > 0) changed = addProgress("survive", secDelta) || changed;
      tracker.lastElapsed = ctx.elapsedSec;
    }

    // 頭目擊殺偵測
    if (ctx.boss && ctx.boss.dead) {
      if (api.settings.get("trackBossByUid") && ctx.boss.uid) {
        if (!tracker.countedBossUids.has(ctx.boss.uid)) {
          tracker.countedBossUids.add(ctx.boss.uid);
          changed = addProgress("boss", 1) || changed;
        }
      } else if (!tracker.lastBossDead) {
        changed = addProgress("boss", 1) || changed;
      }
      tracker.lastBossDead = true;
    } else {
      tracker.lastBossDead = false;
    }

    // 恐怖層通關偵測
    if (ctx.tierDone && ctx.terrorTier > 0 && !tracker.countedClearWorldIds.has(ctx.worldId)) {
      tracker.countedClearWorldIds.add(ctx.worldId);
      changed = addProgress("clear", 1) || changed;
    }

    const claimedNow = checkAndClaim(api);
    if (changed || claimedNow) tracker.dirty = true;

    const nowSec = Date.now() / 1000;
    const throttle = Math.max(1, api.settings.get("saveThrottleSec"));
    if (claimedNow || (tracker.dirty && nowSec - tracker.lastSavedAt >= throttle)) {
      api.storage.set("state", state);
      tracker.dirty = false;
      tracker.lastSavedAt = nowSec;
    }

    renderHud(api);
  },
  onUnload(api) {
    if (state && tracker?.dirty) {
      api.storage.set("state", state);
      tracker.dirty = false;
    }
    api.ui.setBanner([]);
    state = null;
    tracker = null;
    api.log.info(tr(api, "每日任務已卸載", "每日任务已卸载", "Daily Quests unloaded"));
  },
};
