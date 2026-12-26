// 無盡模式（community.endless-mode）：單一戰場連續波次，停用 360 秒倒數並記錄個人最佳。
const ACT_BOSSES = [
  { monster: "andariel", name: "Andariel", actBoss: true },
  { monster: "duriel", name: "Duriel", actBoss: true },
  { monster: "mephisto", name: "Mephisto", actBoss: true },
  { monster: "diablo", name: "Diablo", actBoss: true },
  { monster: "baalcrab", name: "Baal", actBoss: true },
];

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

const REASON_LABELS = {
  dead: { "zh-TW": "陣亡", "zh-CN": "阵亡", en: "Dead" },
  left: { "zh-TW": "玩家離開", "zh-CN": "玩家离开", en: "Left" },
  targetWave: { "zh-TW": "達到目標波次", "zh-CN": "达到目标波次", en: "Target Wave" },
  noPotions: { "zh-TW": "藥水用完", "zh-CN": "药水用完", en: "No Potions" },
  worldChanged: { "zh-TW": "換局", "zh-CN": "换局", en: "World Changed" },
  cleanup: { "zh-TW": "清理停用", "zh-CN": "清理停用", en: "Cleanup" },
  unload: { "zh-TW": "卸載", "zh-CN": "卸载", en: "Unloaded" },
};

const ACT_CYCLE_MIN = 30;
const ACT_CYCLE_SPAN = 300; // 在 30～330 秒區間循環，換怪種但不觸發 360 秒幕首領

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
    pendingLeaveReason: "",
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
  const label = REASON_LABELS[reason]?.[uiLang(api)] || reason;
  api.log.info(tr(
    api,
    `結算（${label} / ${reason}）：第 ${entry.wave} 波 / ${entry.elapsedSec} 秒 / 擊殺 ${entry.kills}`,
    `结算（${label} / ${reason}）：第 ${entry.wave} 波 / ${entry.elapsedSec} 秒 / 击杀 ${entry.kills}`,
    `Settled (${label} / ${reason}): Wave ${entry.wave} / ${entry.elapsedSec}s / ${entry.kills} kills`,
  ));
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
  state.pendingLeaveReason = "";
  if (api.settings.get("reportAutobotProgress")) {
    api.run.setProgress(1, tr(api, "無盡模式 第 1 波", "无尽模式 第 1 波", "Endless Mode Wave 1"), { resting: false });
  }
}

function handleWaveAdvance(newWave, ctx, api) {
  const hpLinear = api.settings.get("hpLinear");
  const hpQuad = api.settings.get("hpQuad");
  const dmgLinear = api.settings.get("dmgLinear");
  const hpMult = api.settings.get("scaleSpawnedStats") ? computeHpMult(newWave, hpLinear, hpQuad) : 1;
  const dmgMult = api.settings.get("scaleSpawnedStats") ? computeDmgMult(newWave, dmgLinear) : 1;

  if (api.settings.get("reportAutobotProgress")) {
    api.run.setProgress(newWave, tr(api, `無盡模式 第 ${newWave} 波`, `无尽模式 第 ${newWave} 波`, `Endless Mode Wave ${newWave}`), { resting: false });
  }

  const bossEvery = Math.round(api.settings.get("bossEveryWaves"));
  if (bossEvery > 0 && newWave % bossEvery === 0) {
    const def = ACT_BOSSES[state.bossCursor % ACT_BOSSES.length];
    state.bossCursor++;
    api.director.spawnBoss({ ...def, hpMult, dmgMult });
    api.log.info(tr(
      api,
      `第 ${newWave} 波頭目登場：${def.name}（HP ×${hpMult.toFixed(2)} / DMG ×${dmgMult.toFixed(2)}）`,
      `第 ${newWave} 波头目登场：${def.name}（HP ×${hpMult.toFixed(2)} / DMG ×${dmgMult.toFixed(2)}）`,
      `Wave ${newWave} boss spawned: ${def.name} (HP x${hpMult.toFixed(2)} / DMG x${dmgMult.toFixed(2)})`,
    ));
  }

  const goldEvery = Math.round(api.settings.get("goldEveryWaves"));
  if (goldEvery > 0 && newWave % goldEvery === 0) {
    const goldWant = Math.min(
      api.settings.get("goldCapPerReward"),
      api.settings.get("goldPerWave") * newWave,
    );
    if (goldWant > 0) {
      const r = api.reward.gold(goldWant);
      if (r.ok) {
        state.lastRewardNote = tr(
          api,
          `金幣 +${r.added}${r.capped ? "（已達上限）" : ""}`,
          `金币 +${r.added}${r.capped ? "（已达上限）" : ""}`,
          `Gold +${r.added}${r.capped ? " (capped)" : ""}`,
        );
      }
    }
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
    tr(
      api,
      `無盡模式｜第 ${state.wave} 波（${Math.floor(state.elapsedSec)} 秒）`,
      `无尽模式｜第 ${state.wave} 波（${Math.floor(state.elapsedSec)} 秒）`,
      `Endless Mode | Wave ${state.wave} (${Math.floor(state.elapsedSec)}s)`,
    ),
    tr(
      api,
      `血量 ×${hpMult.toFixed(2)}｜傷害 ×${dmgMult.toFixed(2)}｜擊殺 ${state.kills}`,
      `血量 ×${hpMult.toFixed(2)}｜伤害 ×${dmgMult.toFixed(2)}｜击杀 ${state.kills}`,
      `HP x${hpMult.toFixed(2)} | DMG x${dmgMult.toFixed(2)} | Kills ${state.kills}`,
    ),
  ];
  if (best) {
    lines.push(tr(
      api,
      `最佳：第 ${best.wave} 波 / ${best.elapsedSec} 秒 / ${best.kills} 殺`,
      `最佳：第 ${best.wave} 波 / ${best.elapsedSec} 秒 / ${best.kills} 杀`,
      `Best: Wave ${best.wave} / ${best.elapsedSec}s / ${best.kills} kills`,
    ));
  }
  if (state.lastRewardNote) lines.push(tr(api, `獎勵：${state.lastRewardNote}`, `奖励：${state.lastRewardNote}`, `Reward: ${state.lastRewardNote}`));
  api.ui.setBanner(lines);
}

export default {
  onLoad(api) {
    state = createState(api);
    api.log.info(tr(api, "無盡模式已載入", "无尽模式已加载", "Endless Mode loaded"));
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

    // 換局優先判定（避免先誤記為 left / dead）；回到營地也是新場景，那是離場，不算換局
    if (ctx.inRun && state.active && !state.settled && state.worldId && ctx.worldId && ctx.worldId !== state.worldId) {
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
      const reason = realDeath ? "dead" : (state.pendingLeaveReason || "left");
      state.pendingLeaveReason = "";
      settleRun(ctx, api, reason);
      renderHud(ctx, api);
      return;
    }

    // 偵測離開戰局（暫停回營地／主選單）
    if (state.active && !ctx.inRun && ctx.state !== "dead") {
      releaseHoldAndScale(api);
      const reason = state.pendingLeaveReason || "left";
      state.pendingLeaveReason = "";
      settleRun(ctx, api, reason);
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
  autoModes: {
    survive: {
      plan(ctx, api) {
        const wave = Number.isFinite(state?.wave) ? state.wave : (Number.isFinite(ctx.wave) ? ctx.wave : 1);
        const hpRatio = Number.isFinite(ctx.playerLifeRatio)
          ? ctx.playerLifeRatio
          : (ctx.playerMaxLife > 0 ? ctx.playerLife / ctx.playerMaxLife : 1);
        const healingLeft = ctx.potions && typeof ctx.potions === "object"
          ? (Number(ctx.potions.healing) || 0) + (Number(ctx.potions.rejuv) || 0)
          : 0;
        const enemiesNear = Number.isFinite(ctx.enemiesNear)
          ? ctx.enemiesNear
          : (Number.isFinite(ctx.enemiesAlive) ? ctx.enemiesAlive : 0);
        const hasBoss = !!(ctx.boss && !ctx.boss.dead);

        const leaveAtWave = Math.max(0, Math.round(Number(api.settings.get("leaveAtWave")) || 0));
        if (leaveAtWave > 0 && wave >= leaveAtWave) {
          if (state) state.pendingLeaveReason = "targetWave";
          return {
            goal: "hold",
            keepDistance: 360,
            leave: { reason: tr(api, `達到目標波次（第 ${wave} 波）`, `达到目标波次（第 ${wave} 波）`, `Reached target wave (${wave})`) },
            label: tr(api, "無盡生存：達標離場", "无尽生存：达标离场", "Endless: leaving at target wave"),
          };
        }

        const leaveWhenNoPotions = api.settings.get("leaveWhenNoPotions") !== false;
        if (leaveWhenNoPotions && healingLeft <= 0 && hpRatio < 0.5) {
          if (state) state.pendingLeaveReason = "noPotions";
          return {
            goal: "hold",
            keepDistance: 360,
            leave: { reason: tr(api, "治療藥水用完且血量低於 50%", "治疗药水用完且血量低于 50%", "Out of healing potions below 50% HP") },
            label: tr(api, "無盡生存：沒藥離場", "无尽生存：没药离场", "Endless: leaving (no potions)"),
          };
        }

        if (hpRatio < 0.5 || healingLeft <= 0) {
          return {
            goal: "auto",
            keepDistance: 360,
            leave: null,
            label: tr(api, "無盡生存：拉開距離", "无尽生存：拉开距离", "Endless: kiting safely"),
          };
        }

        if (hasBoss) {
          return {
            goal: "boss",
            keepDistance: enemiesNear >= 12 ? 320 : 260,
            leave: null,
            label: tr(api, "無盡生存：優先頭目", "无尽生存：优先头目", "Endless: focus boss"),
          };
        }

        if (enemiesNear >= 8) {
          return {
            goal: "auto",
            keepDistance: 340,
            leave: null,
            label: tr(api, "無盡生存：繞場拉距", "无尽生存：绕场拉距", "Endless: kiting crowd"),
          };
        }

        return {
          goal: "auto",
          keepDistance: 220,
          leave: null,
          label: tr(api, `無盡生存：第 ${wave} 波`, `无尽生存：第 ${wave} 波`, `Endless: Wave ${wave}`),
        };
      },
    },
  },
  onUnload(api) {
    releaseHoldAndScale(api);
    if (state?.active && !state.settled) {
      settleRun(api.ctx, api, "unload");
    }
    api.ui.setBanner([]);
    state = null;
    api.log.info(tr(api, "無盡模式已卸載", "无尽模式已卸载", "Endless Mode unloaded"));
  },
};
