// 無盡模式（community.endless-mode）：單一戰場連續波次，停用 360 秒倒數並記錄個人最佳。
const ACT_BOSSES = [
  { monster: "andariel", name: "Andariel", actBoss: true },
  { monster: "duriel", name: "Duriel", actBoss: true },
  { monster: "mephisto", name: "Mephisto", actBoss: true },
  { monster: "diablo", name: "Diablo", actBoss: true },
  { monster: "baalcrab", name: "Baal", actBoss: true },
];

const REASON_LABELS = {
  dead: "陣亡",
  left: "玩家離開",
  worldChanged: "換局",
  cleanup: "清理停用",
  unload: "卸載",
};

const ACT_CYCLE_MIN = 30;
const ACT_CYCLE_SPAN = 300; // 在 30～330 秒區間循環，換怪種但不觸發 360 秒幕首領

const ESSENCES = [
  "Larzuk's Essence",
  "Burning Essence of Terror",
  "Charged Essence of Hatred",
  "Festering Essence of Destruction",
];

function computeHpMult(wave, hpLinear, hpQuad) {
  const n = Math.max(0, wave - 1);
  return 1 + hpLinear * n + hpQuad * n * n;
}

function computeDmgMult(wave, dmgLinear) {
  const n = Math.max(0, wave - 1);
  return 1 + dmgLinear * n;
}

function loadRecord(api) {
  const saved = api.storage.get("record", null);
  if (saved && typeof saved === "object") {
    return {
      best: saved.best && typeof saved.best === "object" ? saved.best : null,
      recent: Array.isArray(saved.recent) ? saved.recent.slice() : [],
    };
  }
  return { best: null, recent: [] };
}

function saveRecord(api, rec) {
  api.storage.set("record", rec);
}

let state = null;

function createState(api) {
  return {
    record: loadRecord(api),
    active: false,
    worldId: 0,
    wave: 1,
    elapsedSec: 0,
    lastKills: 0,
    kills: 0,
    nextReinforceAt: 0,
    lastWaveRewarded: 0,
    bossCursor: 0,
    lastRewardNote: "",
    settled: false,
  };
}

function isBetterBest(entry, prev) {
  if (!prev) return true;
  if (entry.wave !== prev.wave) return entry.wave > prev.wave;
  if (entry.elapsedSec !== prev.elapsedSec) return entry.elapsedSec > prev.elapsedSec;
  return entry.kills > prev.kills;
}

function applyHoldAndScale(ctx, api) {
  const wave = state ? state.wave : 1;
  const scaleOn = api.settings.get("scaleSpawnedStats");
  const hpMult = scaleOn ? computeHpMult(wave, api.settings.get("hpLinear"), api.settings.get("hpQuad")) : 1;
  const dmgMult = scaleOn ? computeDmgMult(wave, api.settings.get("dmgLinear")) : 1;
  if (api.settings.get("alignActStart")) {
    const rawElapsed = Math.max(0, state ? state.elapsedSec : ctx.elapsedSec);
    const cycleElapsed = rawElapsed < ACT_CYCLE_MIN + ACT_CYCLE_SPAN
      ? rawElapsed
      : ACT_CYCLE_MIN + ((rawElapsed - ACT_CYCLE_MIN) % ACT_CYCLE_SPAN);
    if (typeof api.run.holdActTime === "function") {
      api.run.holdActTime(cycleElapsed, {
        suppressNativeSpawns: false,
        suppressActClear: true,
        pauseWaves: true,
      });
    } else {
      api.run.alignActStart();
    }
  }
  if (typeof api.run.setEnemyScale === "function") {
    api.run.setEnemyScale(scaleOn ? { hpMult, dmgMult } : null);
  }
}

function releaseHoldAndScale(api) {
  if (typeof api.run.holdActTime === "function") api.run.holdActTime(null);
  if (typeof api.run.setEnemyScale === "function") api.run.setEnemyScale(null);
}

function targetEnemyCount(wave, api) {
  const base = Number.isFinite(api.settings.get("baseTargetEnemies")) ? api.settings.get("baseTargetEnemies") : 60;
  const perWave = Number.isFinite(api.settings.get("enemiesPerWave")) ? api.settings.get("enemiesPerWave") : 15;
  const cap = Number.isFinite(api.settings.get("maxTargetEnemies")) ? api.settings.get("maxTargetEnemies") : 200;
  return Math.max(10, Math.min(cap, Math.round(base + Math.max(0, wave - 1) * perWave)));
}

function settleRun(ctx, api, reason) {
  if (!state || !state.active || state.settled) return false;
  state.settled = true;
  state.active = false;
  const entry = {
    wave: state.wave,
    elapsedSec: Math.round(state.elapsedSec),
    kills: state.kills,
    reason,
    at: new Date().toISOString(),
  };
  if (isBetterBest(entry, state.record.best)) {
    state.record.best = {
      wave: entry.wave,
      elapsedSec: entry.elapsedSec,
      kills: entry.kills,
      at: entry.at,
    };
  }
  const limit = Math.max(1, Math.round(api.settings.get("recentLimit")));
  state.record.recent.unshift(entry);
  if (state.record.recent.length > limit) state.record.recent.length = limit;
  saveRecord(api, state.record);
  const label = REASON_LABELS[reason] || reason;
  api.log.info(`結算（${label} / ${reason}）：第 ${entry.wave} 波 / ${entry.elapsedSec} 秒 / 擊殺 ${entry.kills}`);
  return true;
}

function startRun(ctx, api) {
  const reinforceSec = api.settings.get("reinforceSec");
  state.active = true;
  state.settled = false;
  state.worldId = ctx.worldId;
  state.wave = 1;
  state.elapsedSec = ctx.elapsedSec;
  state.lastKills = ctx.kills;
  state.kills = 0;
  state.lastWaveRewarded = 0;
  state.nextReinforceAt = ctx.elapsedSec + reinforceSec;
  state.lastRewardNote = "";
  if (api.settings.get("reportAutobotProgress")) {
    api.run.setProgress(1, "無盡模式 第 1 波", { resting: false });
  }
}

function handleWaveAdvance(newWave, ctx, api) {
  const hpLinear = api.settings.get("hpLinear");
  const hpQuad = api.settings.get("hpQuad");
  const dmgLinear = api.settings.get("dmgLinear");
  const hpMult = api.settings.get("scaleSpawnedStats") ? computeHpMult(newWave, hpLinear, hpQuad) : 1;
  const dmgMult = api.settings.get("scaleSpawnedStats") ? computeDmgMult(newWave, dmgLinear) : 1;

  if (api.settings.get("reportAutobotProgress")) {
    api.run.setProgress(newWave, `無盡模式 第 ${newWave} 波`, { resting: false });
  }

  const bossEvery = Math.round(api.settings.get("bossEveryWaves"));
  if (bossEvery > 0 && newWave % bossEvery === 0) {
    const def = ACT_BOSSES[state.bossCursor % ACT_BOSSES.length];
    state.bossCursor++;
    api.director.spawnBoss({ ...def, hpMult, dmgMult });
    api.log.info(`第 ${newWave} 波頭目登場：${def.name}（HP ×${hpMult.toFixed(2)} / DMG ×${dmgMult.toFixed(2)}）`);
  }

  const goldEvery = Math.round(api.settings.get("goldEveryWaves"));
  if (goldEvery > 0 && newWave % goldEvery === 0) {
    const goldWant = Math.min(
      api.settings.get("goldCapPerReward"),
      api.settings.get("goldPerWave") * newWave,
    );
    if (goldWant > 0) {
      const r = api.reward.gold(goldWant);
      if (r.ok) state.lastRewardNote = `金幣 +${r.added}${r.capped ? "（已達上限）" : ""}`;
    }
  }

  const essEvery = Math.round(api.settings.get("essenceEveryWaves"));
  if (essEvery > 0 && newWave % essEvery === 0) {
    const base = ESSENCES[(Math.floor(newWave / essEvery) - 1) % ESSENCES.length];
    const r = api.reward.essence(base, 1);
    if (r.ok) state.lastRewardNote = `精華 +1：${base}`;
  }

  if (api.settings.get("autoClearCorpses")) {
    api.run.clearField({ preserveBoss: true });
  }
}

function renderHud(ctx, api) {
  if (!api.settings.get("showBanner")) {
    api.ui.setBanner([]);
    return;
  }
  const hpMult = computeHpMult(state.wave, api.settings.get("hpLinear"), api.settings.get("hpQuad"));
  const dmgMult = computeDmgMult(state.wave, api.settings.get("dmgLinear"));
  const best = state.record.best;
  const lines = [
    `無盡模式｜第 ${state.wave} 波（${Math.floor(state.elapsedSec)} 秒）`,
    `血量 ×${hpMult.toFixed(2)}｜傷害 ×${dmgMult.toFixed(2)}｜擊殺 ${state.kills}`,
  ];
  if (best) lines.push(`最佳：第 ${best.wave} 波 / ${best.elapsedSec} 秒 / ${best.kills} 殺`);
  if (state.lastRewardNote) lines.push(`獎勵：${state.lastRewardNote}`);
  api.ui.setBanner(lines);
}

export default {
  onLoad(api) {
    state = createState(api);
    api.log.info("無盡模式已載入");
    api.onCleanup(() => {
      releaseHoldAndScale(api);
      if (state?.active && !state.settled) {
        settleRun(api.ctx, api, "cleanup");
      }
      api.ui.setBanner([]);
    });
  },
  onWorldStart(ctx, api) {
    if (!state) state = createState(api);
    if (state.active && !state.settled && state.worldId && state.worldId !== ctx.worldId) {
      settleRun(ctx, api, "worldChanged");
    }
    if (ctx.inRun) {
      startRun(ctx, api);
      applyHoldAndScale(ctx, api);
      renderHud(ctx, api);
    } else {
      releaseHoldAndScale(api);
    }
  },
  onTick(_dt, ctx, api) {
    if (!state) state = createState(api);

    // 換局優先判定（避免先誤記為 left / dead）
    if (state.active && !state.settled && state.worldId && ctx.worldId && ctx.worldId !== state.worldId) {
      settleRun(ctx, api, "worldChanged");
      if (ctx.inRun) {
        startRun(ctx, api);
        applyHoldAndScale(ctx, api);
      } else {
        releaseHoldAndScale(api);
        renderHud(ctx, api);
        return;
      }
    }

    // 偵測陣亡結算（官方 die() 會設 deathTime；離場過場 state=dead 但 deathTime=null 且 life>0）
    if (state.active && ctx.state === "dead") {
      state.elapsedSec = Math.max(state.elapsedSec, ctx.elapsedSec);
      const d = ctx.kills - state.lastKills;
      if (d > 0) state.kills += d;
      releaseHoldAndScale(api);
      const realDeath = (ctx.deathTime !== null && ctx.deathTime !== undefined) || ctx.playerLife <= 0;
      settleRun(ctx, api, realDeath ? "dead" : "left");
      renderHud(ctx, api);
      return;
    }

    // 偵測離開戰局（暫停回營地／主選單）
    if (state.active && !ctx.inRun && ctx.state !== "dead") {
      releaseHoldAndScale(api);
      settleRun(ctx, api, "left");
      renderHud(ctx, api);
      return;
    }

    if (!ctx.inRun) return;
    if (!state.active || state.worldId !== ctx.worldId) {
      if (state.active && !state.settled) settleRun(ctx, api, "worldChanged");
      startRun(ctx, api);
    }
    if (ctx.state !== "playing") return;

    // 累計擊殺（以差值計算，避免換場歸零）
    const killDelta = ctx.kills - state.lastKills;
    if (killDelta > 0) state.kills += killDelta;
    state.lastKills = ctx.kills;

    state.elapsedSec = ctx.elapsedSec;
    const waveSec = Math.max(10, api.settings.get("waveSec"));
    const curWave = Math.floor(ctx.elapsedSec / waveSec) + 1;
    if (curWave > state.wave) {
      for (let w = state.wave + 1; w <= curWave; w++) {
        state.wave = w;
        handleWaveAdvance(w, ctx, api);
      }
    }

    // 在 30～330 秒區間循環維持 actStart 並同步全場新敵人倍率
    applyHoldAndScale(ctx, api);

    // 定時增援精英／冠軍怪，並以原生 normal 怪群補足到波次目標怪量（60 → 200）
    const reinforceSec = Math.max(5, api.settings.get("reinforceSec"));
    if (ctx.elapsedSec >= state.nextReinforceAt) {
      state.nextReinforceAt = ctx.elapsedSec + reinforceSec;
      const scaleOn = api.settings.get("scaleSpawnedStats");
      const hpMult = scaleOn ? computeHpMult(state.wave, api.settings.get("hpLinear"), api.settings.get("hpQuad")) : 1;
      const dmgMult = scaleOn ? computeDmgMult(state.wave, api.settings.get("dmgLinear")) : 1;
      const kind = state.wave % 2 === 0 ? "elite" : "champion";
      api.director.spawnPack(kind, { hpMult, dmgMult });
      const target = targetEnemyCount(state.wave, api);
      let deficit = target - ctx.enemiesAlive;
      for (let i = 0; i < 4 && deficit > 0; i++) {
        const chunk = Math.min(20, deficit);
        const added = api.director.spawnPack("normal", { count: chunk, hpMult, dmgMult });
        if (added <= 0) break;
        deficit -= added;
      }
    }

    renderHud(ctx, api);
  },
  onUnload(api) {
    releaseHoldAndScale(api);
    if (state?.active && !state.settled) {
      settleRun(api.ctx, api, "unload");
    }
    api.ui.setBanner([]);
    state = null;
    api.log.info("無盡模式已卸載");
  },
};
