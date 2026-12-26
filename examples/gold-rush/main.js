let run = null;

export default {
  // 從這個 mod 的傳送點項目進入戰鬥時呼叫一次
  onWorldStart(ctx, api) {
    run = { startKills: ctx.kills, done: false };
  },

  // 大約每 0.2 秒呼叫一次；離開這一局時也會再呼叫一次（ctx.inRun 為 false）
  onTick(dt, ctx, api) {
    if (!run) return;
    if (!ctx.inRun) { run = null; return; }
    if (run.done || ctx.state !== "playing") return;

    const kills = ctx.kills - run.startKills;
    const left = api.settings.get("seconds") - ctx.elapsedSec;
    if (left > 0) {
      api.ui.setBanner([`限時搶金｜剩 ${Math.ceil(left)} 秒`, `擊殺 ${kills}`]);
      return;
    }

    run.done = true;
    const best = Math.max(kills, api.storage.get("best", 0));
    api.storage.set("best", best);
    api.reward.gold(kills * api.settings.get("goldPerKill"));
    api.ui.setBanner([`時間到｜擊殺 ${kills}`, `最佳 ${best}`]);
    api.run.finishRun(); // 回營地，不改變主線與恐怖層進度
  },

  onUnload() { run = null; },
};
