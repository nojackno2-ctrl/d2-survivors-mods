// 頭目連戰（community.boss-rush）：依序挑戰 14 隻頭目，預設 1 輪結算（可設 rounds=0 無限輪戰）。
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

const REASON_LABELS = {
  clear: { "zh-TW": "通關", "zh-CN": "通关", en: "Clear" },
  dead: { "zh-TW": "陣亡", "zh-CN": "阵亡", en: "Dead" },
  left: { "zh-TW": "玩家離開", "zh-CN": "玩家离开", en: "Left" },
  worldChanged: { "zh-TW": "換局", "zh-CN": "换局", en: "World Changed" },
  cleanup: { "zh-TW": "清理停用", "zh-CN": "清理停用", en: "Cleanup" },
  unload: { "zh-TW": "卸載", "zh-CN": "卸载", en: "Unloaded" },
};

const HOLD_ACT_SEC = 30;
const DEFAULT_CLEAR_LOOT_SEC = 8;

function loadRecord(api) {
  const saved = api.storage.get("record", null);
  if (saved && typeof saved === "object") {
    return {
      bestStreak: Number.isFinite(saved.bestStreak) ? saved.bestStreak : 0,
      bestClearSec: Number.isFinite(saved.bestClearSec) ? saved.bestClearSec : null,
      fastestBoss: saved.fastestBoss && typeof saved.fastestBoss === "object" ? saved.fastestBoss : null,
      roundsCleared: Number.isFinite(saved.roundsCleared) ? saved.roundsCleared : 0,
    };
  }
  return { bestStreak: 0, bestClearSec: null, fastestBoss: null, roundsCleared: 0 };
}

function saveRecord(api, rec) {
  api.storage.set("record", rec);
}

function bossScale(stepIndex, round, scalePerStep, roundMult) {
  const base = 1 + scalePerStep * Math.max(0, stepIndex - 1);
  return base * Math.pow(roundMult, Math.max(0, round - 1));
}

let state = null;

function createState(api) {
  return {
    record: loadRecord(api),
    active: false,
    finished: false,
    settled: false,
    worldId: 0,
    round: 1,
    index: 0,
    streak: 0,
    startElapsed: 0,
    currentBoss: null, // { uid, name, monster, spawnedAt }
    restingUntil: null,
    leavingUntil: null,
    arenaSpot: null,
    lastNote: "",
  };
}

function settle(api, reason, elapsedSec) {
  if (!state || state.settled) return false;
  state.settled = true;
  state.active = false;
  if (state.streak > state.record.bestStreak) state.record.bestStreak = state.streak;
  if (reason === "clear") {
    const clearSec = Math.max(0, Math.round(elapsedSec - state.startElapsed));
    if (state.record.bestClearSec === null || clearSec < state.record.bestClearSec) {
      state.record.bestClearSec = clearSec;
    }
  }
  saveRecord(api, state.record);
  const label = REASON_LABELS[reason]?.[uiLang(api)] || reason;
  api.log.info(tr(
    api,
    `頭目連戰結算（${label} / ${reason}）：連勝 ${state.streak} / 已完成輪數 ${state.record.roundsCleared}`,
    `头目连战结算（${label} / ${reason}）：连胜 ${state.streak} / 已完成轮数 ${state.record.roundsCleared}`,
    `Boss Rush settled (${label} / ${reason}): streak ${state.streak} / rounds cleared ${state.record.roundsCleared}`,
  ));
  return true;
}

function applyHold(ctx, api) {
  if (!api.settings.get("alignActStart") || ctx.training || state.finished) return;
  if (typeof api.run.holdActTime === "function") {
    api.run.holdActTime(HOLD_ACT_SEC, {
      suppressNativeSpawns: true,
      suppressActClear: true,
      pauseWaves: true,
    });
  } else {
    api.run.alignActStart();
  }
}

function releaseHold(api) {
  if (typeof api.run.holdActTime === "function") api.run.holdActTime(null);
}

function maybeClearMinions(ctx, api, keepBossUid = 0) {
  if (!api.settings.get("clearMinions")) return;
  if (api.settings.get("preferTraining") && ctx.training) return;
  if (keepBossUid > 0) {
    api.run.clearField({ preserveBossUid: keepBossUid, preserveMinions: true });
  } else {
    api.run.clearField({});
  }
}

function spawnNextBoss(ctx, api) {
  maybeClearMinions(ctx, api, 0);
  const def = BOSS_LIST[state.index];
  const stepIndex = state.index + 1;
  const scaleOn = api.settings.get("applyBossScaling");
  const mult = scaleOn
    ? bossScale(stepIndex, state.round, api.settings.get("bossScalePerStep"), api.settings.get("roundMult"))
    : 1;
  const keepDrops = api.settings.get("preserveOriginalDrops");
  const payload = {
    monster: def.monster,
    name: def.name,
    hpMult: mult,
    dmgMult: scaleOn ? 1 + (mult - 1) * 0.5 : 1,
  };
  if (keepDrops) {
    if (def.key) payload.key = def.key;
    if (def.organ) payload.organ = def.organ;
    if (def.actBoss) payload.actBoss = true;
  }
  const spawned = api.director.spawnBoss(payload);
  const bName = bossLabel(api, def.monster, def.name);
  if (!spawned || !spawned.uid) {
    api.log.warn(tr(api, `召喚頭目失敗，下一拍重試：${bName}`, `召唤头目失败，下一拍重试：${bName}`, `Failed to spawn boss, retrying: ${bName}`));
    return false;
  }
  state.currentBoss = {
    uid: spawned.uid,
    name: def.name,
    monster: def.monster,
    spawnedAt: ctx.elapsedSec,
  };
  state.restingUntil = null;
  if (api.settings.get("reportRestingHold")) {
    api.run.setProgress(state.streak + 1, tr(
      api,
      `頭目連戰 ${state.index + 1}/${BOSS_LIST.length}：${bName}`,
      `头目连战 ${state.index + 1}/${BOSS_LIST.length}：${bName}`,
      `Boss Rush ${state.index + 1}/${BOSS_LIST.length}: ${bName}`,
    ), { resting: false });
  }
  state.lastNote = tr(
    api,
    `第 ${state.round} 輪｜挑戰 ${bName}（×${mult.toFixed(2)}）`,
    `第 ${state.round} 轮｜挑战 ${bName}（×${mult.toFixed(2)}）`,
    `Round ${state.round} | ${bName} (x${mult.toFixed(2)})`,
  );
  api.log.info(tr(
    api,
    `召喚頭目 #${state.index + 1}：${bName}（uid=${spawned.uid}，×${mult.toFixed(2)}）`,
    `召唤头目 #${state.index + 1}：${bName}（uid=${spawned.uid}，×${mult.toFixed(2)}）`,
    `Spawned boss #${state.index + 1}: ${bName} (uid=${spawned.uid}, x${mult.toFixed(2)})`,
  ));
  return true;
}

function renderHud(ctx, api) {
  if (!api.settings.get("showBanner")) {
    api.ui.setBanner([]);
    return;
  }
  const lines = [];
  if (state.finished) {
    lines.push(tr(
      api,
      `頭目連戰｜通關！連勝 ${state.streak} 隻`,
      `头目连战｜通关！连胜 ${state.streak} 只`,
      `Boss Rush | Cleared! Streak ${state.streak}`,
    ));
  } else if (state.leavingUntil !== null) {
    const left = Math.max(0, Math.ceil(state.leavingUntil - ctx.elapsedSec));
    lines.push(tr(
      api,
      `頭目連戰｜通關！連勝 ${state.streak} 隻`,
      `头目连战｜通关！连胜 ${state.streak} 只`,
      `Boss Rush | Cleared! Streak ${state.streak}`,
    ));
    lines.push(tr(
      api,
      `${left} 秒後回營地，請撿取掉落物`,
      `${left} 秒后回营地，请捡取掉落物`,
      `Returning to camp in ${left}s — loot drops now`,
    ));
  } else if (state.restingUntil !== null) {
    const left = Math.max(0, Math.ceil(state.restingUntil - ctx.elapsedSec));
    const nextDef = BOSS_LIST[state.index] || BOSS_LIST[0];
    const nextName = bossLabel(api, nextDef.monster, nextDef.name);
    lines.push(tr(
      api,
      `頭目連戰｜休息中（${left} 秒）`,
      `头目连战｜休息中（${left} 秒）`,
      `Boss Rush | Resting (${left}s)`,
    ));
    lines.push(tr(
      api,
      `下一隻：${nextName}（第 ${state.round} 輪 ${state.index + 1}/${BOSS_LIST.length}）`,
      `下一只：${nextName}（第 ${state.round} 轮 ${state.index + 1}/${BOSS_LIST.length}）`,
      `Next: ${nextName} (R${state.round} ${state.index + 1}/${BOSS_LIST.length})`,
    ));
  } else if (state.currentBoss) {
    const curName = bossLabel(api, state.currentBoss.monster, state.currentBoss.name);
    lines.push(tr(
      api,
      `頭目連戰｜第 ${state.round} 輪 ${state.index + 1}/${BOSS_LIST.length}`,
      `头目连战｜第 ${state.round} 轮 ${state.index + 1}/${BOSS_LIST.length}`,
      `Boss Rush | Round ${state.round} (${state.index + 1}/${BOSS_LIST.length})`,
    ));
    lines.push(tr(
      api,
      `目前：${curName}｜連勝 ${state.streak}`,
      `当前：${curName}｜连胜 ${state.streak}`,
      `Current: ${curName} | Streak ${state.streak}`,
    ));
  } else {
    lines.push(tr(api, "頭目連戰｜待命中", "头目连战｜待命中", "Boss Rush | Ready"));
  }
  if (state.record.bestStreak > 0) {
    const fastName = state.record.fastestBoss
      ? bossLabel(api, state.record.fastestBoss.monster || "", state.record.fastestBoss.name)
      : "";
    const fast = state.record.fastestBoss
      ? tr(
          api,
          `｜最快 ${fastName} ${state.record.fastestBoss.sec}s`,
          `｜最快 ${fastName} ${state.record.fastestBoss.sec}s`,
          ` | Fastest ${fastName} ${state.record.fastestBoss.sec}s`,
        )
      : "";
    lines.push(tr(
      api,
      `最高連勝 ${state.record.bestStreak}${fast}`,
      `最高连胜 ${state.record.bestStreak}${fast}`,
      `Best Streak ${state.record.bestStreak}${fast}`,
    ));
  }
  api.ui.setBanner(lines);
}

export default {
  onLoad(api) {
    state = createState(api);
    api.log.info(tr(api, "頭目連戰已載入", "头目连战已加载", "Boss Rush loaded"));
    api.onCleanup(() => {
      releaseHold(api);
      if (state && state.active && !state.settled) {
        settle(api, "cleanup", api.ctx.elapsedSec);
      }
      api.ui.setBanner([]);
    });
  },
  onWorldStart(ctx, api) {
    if (!state) state = createState(api);
    if (state.active && !state.settled && state.worldId && state.worldId !== ctx.worldId) {
      settle(api, "worldChanged", ctx.elapsedSec);
    }
    if (ctx.inRun) {
      state.active = true;
      state.finished = false;
      state.settled = false;
      state.worldId = ctx.worldId;
      state.round = 1;
      state.index = 0;
      state.streak = 0;
      state.startElapsed = ctx.elapsedSec;
      state.currentBoss = null;
      state.restingUntil = null;
      state.leavingUntil = null;
      state.arenaSpot = ctx.playerPos ? { x: ctx.playerPos.x, y: ctx.playerPos.y } : null;
      applyHold(ctx, api);
      maybeClearMinions(ctx, api, 0);
      renderHud(ctx, api);
    } else {
      releaseHold(api);
    }
  },
  onTick(_dt, ctx, api) {
    if (!state) state = createState(api);

    // 換局優先判定（避免先誤記為 left / dead）；回到營地也是新場景，那是離場，不算換局
    if (ctx.inRun && state.active && !state.settled && state.worldId && ctx.worldId && ctx.worldId !== state.worldId) {
      settle(api, "worldChanged", ctx.elapsedSec);
      if (ctx.inRun) {
        state.active = true;
        state.finished = false;
        state.settled = false;
        state.worldId = ctx.worldId;
        state.round = 1;
        state.index = 0;
        state.streak = 0;
        state.startElapsed = ctx.elapsedSec;
        state.currentBoss = null;
        state.restingUntil = null;
        state.leavingUntil = null;
        state.arenaSpot = ctx.playerPos ? { x: ctx.playerPos.x, y: ctx.playerPos.y } : null;
      } else {
        releaseHold(api);
        renderHud(ctx, api);
        return;
      }
    }

    if ((state.active || state.leavingUntil !== null) && ctx.state === "dead") {
      state.leavingUntil = null;
      releaseHold(api);
      const realDeath = (ctx.deathTime !== null && ctx.deathTime !== undefined) || ctx.playerLife <= 0;
      settle(api, realDeath ? "dead" : "left", ctx.elapsedSec);
      renderHud(ctx, api);
      return;
    }

    if ((state.active || state.leavingUntil !== null) && !ctx.inRun && ctx.state !== "dead") {
      state.leavingUntil = null;
      releaseHold(api);
      settle(api, "left", ctx.elapsedSec);
      renderHud(ctx, api);
      return;
    }

    if (!ctx.inRun || ctx.state !== "playing") return;
    // 只有打完的那一局維持「已通關」；換到新的一局就往下重新開始
    if (state.finished && state.worldId === ctx.worldId) return;

    // 通關離場前給玩家約 8 秒撿掉落物（settle 已完成，因此必須放在 !state.active 檢查之前）
    if (state.leavingUntil !== null && state.worldId === ctx.worldId) {
      applyHold(ctx, api);
      maybeClearMinions(ctx, api, 0);
      if (ctx.elapsedSec < state.leavingUntil) {
        const left = Math.max(0, Math.ceil(state.leavingUntil - ctx.elapsedSec));
        if (api.settings.get("reportRestingHold")) {
          api.run.setProgress(state.streak, tr(
            api,
            `頭目連戰 撿裝中 ${left}s`,
            `头目连战 捡装中 ${left}s`,
            `Boss Rush Looting ${left}s`,
          ), { resting: true });
        }
        renderHud(ctx, api);
        return;
      }
      state.leavingUntil = null;
      state.finished = true;
      if (api.settings.get("reportRestingHold")) {
        api.run.setProgress(state.streak, tr(api, "頭目連戰｜已通關", "头目连战｜已通关", "Boss Rush | Cleared"), { resting: false });
      }
      // 交由 finishRun() 原子解除停時／攔截並以「不記通關的離場」回營地
      const done = typeof api.run.finishRun === "function" ? api.run.finishRun() : false;
      if (!done) releaseHold(api);
      renderHud(ctx, api);
      return;
    }

    if (!state.active || state.worldId !== ctx.worldId) {
      state.active = true;
      state.finished = false;
      state.settled = false;
      state.worldId = ctx.worldId;
      state.round = 1;
      state.index = 0;
      state.streak = 0;
      state.startElapsed = ctx.elapsedSec;
      state.currentBoss = null;
      state.restingUntil = null;
      state.leavingUntil = null;
      state.arenaSpot = ctx.playerPos ? { x: ctx.playerPos.x, y: ctx.playerPos.y } : null;
    }

    applyHold(ctx, api);

    // 休息倒數期間：全場清空並回報 resting 狀態給 watchdog
    if (state.restingUntil !== null) {
      maybeClearMinions(ctx, api, 0);
      if (ctx.elapsedSec < state.restingUntil) {
        if (api.settings.get("reportRestingHold")) {
          const left = Math.max(0, Math.ceil(state.restingUntil - ctx.elapsedSec));
          api.run.setProgress(state.streak, tr(api, `頭目連戰 休息中 ${left}s`, `头目连战 休息中 ${left}s`, `Boss Rush Resting ${left}s`), { resting: true });
        }
        renderHud(ctx, api);
        return;
      }
      spawnNextBoss(ctx, api);
      renderHud(ctx, api);
      return;
    }

    // 尚未召喚第一隻頭目
    if (!state.currentBoss) {
      spawnNextBoss(ctx, api);
      renderHud(ctx, api);
      return;
    }

    // 只認自己召喚的那個頭目物件（uid）：即使 world.boss 被原生頭目覆蓋，也從 enemies 找回
    const tracked = typeof api.director.findBoss === "function"
      ? api.director.findBoss(state.currentBoss.uid)
      : (ctx.boss && ctx.boss.uid === state.currentBoss.uid ? ctx.boss : null);
    const bossDead = !tracked || tracked.dead;
    if (bossDead) {
      const killSec = Math.max(0, Math.round((ctx.elapsedSec - state.currentBoss.spawnedAt) * 10) / 10);
      if (!state.record.fastestBoss || killSec < state.record.fastestBoss.sec) {
        state.record.fastestBoss = { name: state.currentBoss.name, monster: state.currentBoss.monster, sec: killSec };
      }
      state.streak++;
      if (state.streak > state.record.bestStreak) state.record.bestStreak = state.streak;
      state.currentBoss = null;
      state.index++;

      if (state.index >= BOSS_LIST.length) {
        state.record.roundsCleared++;
        const goldReward = api.settings.get("roundGoldReward") * state.round;
        if (goldReward > 0) api.reward.gold(goldReward);

        const maxRounds = Math.round(api.settings.get("rounds"));
        if (maxRounds > 0 && state.round >= maxRounds) {
          settle(api, "clear", ctx.elapsedSec);
          const rawLootSec = api.settings.get("clearLootSec");
          const lootSec = Number.isFinite(rawLootSec) ? Math.max(0, rawLootSec) : DEFAULT_CLEAR_LOOT_SEC;
          if (lootSec > 0) {
            state.leavingUntil = ctx.elapsedSec + lootSec;
            if (api.settings.get("reportRestingHold")) {
              api.run.setProgress(state.streak, tr(
                api,
                `頭目連戰 撿裝中 ${Math.ceil(lootSec)}s`,
                `头目连战 捡装中 ${Math.ceil(lootSec)}s`,
                `Boss Rush Looting ${Math.ceil(lootSec)}s`,
              ), { resting: true });
            }
            maybeClearMinions(ctx, api, 0);
            renderHud(ctx, api);
            return;
          }
          state.finished = true;
          if (api.settings.get("reportRestingHold")) {
            api.run.setProgress(state.streak, tr(api, "頭目連戰｜已通關", "头目连战｜已通关", "Boss Rush | Cleared"), { resting: false });
          }
          // 交由 finishRun() 原子解除停時／攔截並以「不記通關的離場」回營地
          const done = typeof api.run.finishRun === "function" ? api.run.finishRun() : false;
          if (!done) releaseHold(api);
          renderHud(ctx, api);
          return;
        }
        state.round++;
        state.index = 0;
      }

      saveRecord(api, state.record);
      const restSec = Math.max(3, api.settings.get("restSec"));
      state.restingUntil = ctx.elapsedSec + restSec;
      if (api.settings.get("reportRestingHold")) {
        api.run.setProgress(state.streak, tr(
          api,
          `頭目連戰 休息中 ${Math.ceil(restSec)}s`,
          `头目连战 休息中 ${Math.ceil(restSec)}s`,
          `Boss Rush Resting ${Math.ceil(restSec)}s`,
        ), { resting: true });
      }
      maybeClearMinions(ctx, api, 0);
    } else {
      maybeClearMinions(ctx, api, state.currentBoss.uid);
    }

    renderHud(ctx, api);
  },
  autoModes: {
    duel: {
      plan(ctx, api) {
        if (!state || state.finished) {
          return {
            goal: "loot",
            leave: null,
            label: tr(api, "頭目決鬥：結束", "头目决斗：结束", "Boss Duel: finished"),
          };
        }
        if (state.leavingUntil !== null) {
          return {
            goal: "loot",
            keepDistance: 0,
            leave: null,
            label: tr(api, "頭目決鬥：撿取掉落物", "头目决斗：捡取掉落物", "Boss Duel: looting"),
          };
        }
        if (state.restingUntil !== null) {
          const left = state.restingUntil - ctx.elapsedSec;
          if (left > 2) {
            return {
              goal: "loot",
              leave: null,
              label: tr(api, "頭目決鬥：休息撿裝", "头目决斗：休息捡装", "Boss Duel: rest looting"),
            };
          }
          if (state.arenaSpot && Number.isFinite(state.arenaSpot.x) && Number.isFinite(state.arenaSpot.y)) {
            return {
              goal: { x: state.arenaSpot.x, y: state.arenaSpot.y },
              leave: null,
              label: tr(api, "頭目決鬥：回到開闊處等待", "头目决斗：回到开阔处等待", "Boss Duel: returning to open spot"),
            };
          }
          return {
            goal: "hold",
            leave: null,
            label: tr(api, "頭目決鬥：等待下一隻頭目", "头目决斗：等待下一只头目", "Boss Duel: waiting for next boss"),
          };
        }
        if (state.currentBoss) {
          const bName = bossLabel(api, state.currentBoss.monster, state.currentBoss.name);
          const tracked = typeof api.director.findBoss === "function"
            ? api.director.findBoss(state.currentBoss.uid)
            : null;
          if (tracked && !tracked.dead && Number.isFinite(tracked.x) && Number.isFinite(tracked.y)) {
            return {
              goal: { x: tracked.x, y: tracked.y },
              keepDistance: 220,
              leave: null,
              label: tr(api, `頭目決鬥：${bName}`, `头目决斗：${bName}`, `Boss Duel: ${bName}`),
            };
          }
          return {
            goal: "boss",
            keepDistance: 220,
            leave: null,
            label: tr(api, `頭目決鬥：${bName}`, `头目决斗：${bName}`, `Boss Duel: ${bName}`),
          };
        }
        return {
          goal: "auto",
          leave: null,
          label: tr(api, "頭目決鬥：待命", "头目决斗：待命", "Boss Duel: ready"),
        };
      },
    },
  },
  onUnload(api) {
    releaseHold(api);
    if (state && state.active && !state.settled) {
      settle(api, "unload", api.ctx.elapsedSec);
    }
    api.ui.setBanner([]);
    state = null;
    api.log.info(tr(api, "頭目連戰已卸載", "头目连战已卸载", "Boss Rush unloaded"));
  },
};
