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

const REASON_LABELS = {
  clear: "通關",
  dead: "陣亡",
  left: "玩家離開",
  worldChanged: "換局",
  cleanup: "清理停用",
  unload: "卸載",
};

const HOLD_ACT_SEC = 30;
const ROUND_ESSENCE = "Burning Essence of Terror";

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
  const label = REASON_LABELS[reason] || reason;
  api.log.info(`頭目連戰結算（${label} / ${reason}）：連勝 ${state.streak} / 已完成輪數 ${state.record.roundsCleared}`);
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
  if (!spawned || !spawned.uid) {
    api.log.warn(`召喚頭目失敗，下一拍重試：${def.name}`);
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
    api.run.setProgress(state.streak + 1, `頭目連戰 ${state.index + 1}/${BOSS_LIST.length}：${def.name}`, { resting: false });
  }
  state.lastNote = `第 ${state.round} 輪｜挑戰 ${def.name}（×${mult.toFixed(2)}）`;
  api.log.info(`召喚頭目 #${state.index + 1}：${def.name}（uid=${spawned.uid}，×${mult.toFixed(2)}）`);
  return true;
}

function renderHud(ctx, api) {
  if (!api.settings.get("showBanner")) {
    api.ui.setBanner([]);
    return;
  }
  const lines = [];
  if (state.finished) {
    lines.push(`頭目連戰｜通關！連勝 ${state.streak} 隻`);
  } else if (state.restingUntil !== null) {
    const left = Math.max(0, Math.ceil(state.restingUntil - ctx.elapsedSec));
    const nextDef = BOSS_LIST[state.index] || BOSS_LIST[0];
    lines.push(`頭目連戰｜休息中（${left} 秒）`);
    lines.push(`下一隻：${nextDef.name}（第 ${state.round} 輪 ${state.index + 1}/${BOSS_LIST.length}）`);
  } else if (state.currentBoss) {
    lines.push(`頭目連戰｜第 ${state.round} 輪 ${state.index + 1}/${BOSS_LIST.length}`);
    lines.push(`目前：${state.currentBoss.name}｜連勝 ${state.streak}`);
  } else {
    lines.push(`頭目連戰｜待命中`);
  }
  if (state.record.bestStreak > 0) {
    const fast = state.record.fastestBoss ? `｜最快 ${state.record.fastestBoss.name} ${state.record.fastestBoss.sec}s` : "";
    lines.push(`最高連勝 ${state.record.bestStreak}${fast}`);
  }
  api.ui.setBanner(lines);
}

export default {
  onLoad(api) {
    state = createState(api);
    api.log.info("頭目連戰已載入");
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
      applyHold(ctx, api);
      maybeClearMinions(ctx, api, 0);
      renderHud(ctx, api);
    } else {
      releaseHold(api);
    }
  },
  onTick(_dt, ctx, api) {
    if (!state) state = createState(api);

    // 換局優先判定（避免先誤記為 left / dead）
    if (state.active && !state.settled && state.worldId && ctx.worldId && ctx.worldId !== state.worldId) {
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
      } else {
        releaseHold(api);
        renderHud(ctx, api);
        return;
      }
    }

    if (state.active && ctx.state === "dead") {
      releaseHold(api);
      const realDeath = (ctx.deathTime !== null && ctx.deathTime !== undefined) || ctx.playerLife <= 0;
      settle(api, realDeath ? "dead" : "left", ctx.elapsedSec);
      renderHud(ctx, api);
      return;
    }

    if (state.active && !ctx.inRun && ctx.state !== "dead") {
      releaseHold(api);
      settle(api, "left", ctx.elapsedSec);
      renderHud(ctx, api);
      return;
    }

    if (!ctx.inRun || ctx.state !== "playing" || state.finished) return;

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
    }

    applyHold(ctx, api);

    // 休息倒數期間：全場清空並回報 resting 狀態給 watchdog
    if (state.restingUntil !== null) {
      maybeClearMinions(ctx, api, 0);
      if (ctx.elapsedSec < state.restingUntil) {
        if (api.settings.get("reportRestingHold")) {
          const left = Math.max(0, Math.ceil(state.restingUntil - ctx.elapsedSec));
          api.run.setProgress(state.streak, `頭目連戰 休息中 ${left}s`, { resting: true });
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
        state.record.fastestBoss = { name: state.currentBoss.name, sec: killSec };
      }
      state.streak++;
      if (state.streak > state.record.bestStreak) state.record.bestStreak = state.streak;
      state.currentBoss = null;
      state.index++;

      if (state.index >= BOSS_LIST.length) {
        state.record.roundsCleared++;
        const goldReward = api.settings.get("roundGoldReward") * state.round;
        if (goldReward > 0) api.reward.gold(goldReward);
        const essReward = Math.round(api.settings.get("roundEssenceReward"));
        if (essReward > 0) api.reward.essence(ROUND_ESSENCE, essReward);

        const maxRounds = Math.round(api.settings.get("rounds"));
        if (maxRounds > 0 && state.round >= maxRounds) {
          state.finished = true;
          settle(api, "clear", ctx.elapsedSec);
          releaseHold(api);
          if (api.settings.get("reportRestingHold")) {
            api.run.setProgress(state.streak, `頭目連戰｜已通關`, { resting: false });
          }
          if (typeof api.run.finishRun === "function") api.run.finishRun();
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
        api.run.setProgress(state.streak, `頭目連戰 休息中 ${Math.ceil(restSec)}s`, { resting: true });
      }
      maybeClearMinions(ctx, api, 0);
    } else {
      maybeClearMinions(ctx, api, state.currentBoss.uid);
    }

    renderHud(ctx, api);
  },
  onUnload(api) {
    releaseHold(api);
    if (state && state.active && !state.settled) {
      settle(api, "unload", api.ctx.elapsedSec);
    }
    api.ui.setBanner([]);
    state = null;
    api.log.info("頭目連戰已卸載");
  },
};
