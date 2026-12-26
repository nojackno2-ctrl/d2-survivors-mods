// 隊伍出戰：把存檔裡的其他職業變成隊友。隊友的技能、裝備效果、傭兵由工具包的 api.party 交給遊戲原本的程式執行。
const CLASSES = {
  amazon: { "zh-TW": "亞馬遜", "zh-CN": "亚马逊", en: "Amazon" },
  sorceress: { "zh-TW": "魔法使", "zh-CN": "法师", en: "Sorceress" },
  necromancer: { "zh-TW": "死靈法師", "zh-CN": "死灵法师", en: "Necromancer" },
  paladin: { "zh-TW": "聖騎士", "zh-CN": "圣骑士", en: "Paladin" },
  barbarian: { "zh-TW": "野蠻人", "zh-CN": "野蛮人", en: "Barbarian" },
  druid: { "zh-TW": "德魯伊", "zh-CN": "德鲁伊", en: "Druid" },
  assassin: { "zh-TW": "刺客", "zh-CN": "刺客", en: "Assassin" },
  warlock: { "zh-TW": "Warlock", "zh-CN": "Warlock", en: "Warlock" },
};
const CHAT = {
  zh: ["有人要一起推層嗎？", "等我整理一下倉庫", "剛剛那隻頭目好硬", "我先補個藥水", "這把武器終於洗到了", "差一點就升級了", "出發前記得修裝"],
  en: ["Anyone up for a run?", "Give me a sec, sorting my stash", "That last boss was rough", "Grabbing potions first", "Finally rolled this weapon", "So close to leveling up"],
};
const SIZE = 7; // 連自己一場八人
let state = null;

const lang = (api) => (api.lang === "zh-TW" || api.lang === "zh-CN" ? api.lang : "en");
const tr = (api, tw, cn, en) => ({ "zh-TW": tw, "zh-CN": cn, en })[lang(api)];
const className = (api, cls) => CLASSES[cls]?.[lang(api)] || cls;

function readPick(api) {
  const p = api.storage.get("pick", null) || {};
  return {
    members: Array.from({ length: SIZE }, (_, i) => typeof p.members?.[i] === "string" ? p.members[i] : i < 3 ? "random" : "none"),
    mode: p.mode === "training" ? "training" : "normal",
    skills: p.skills === "focused" ? "focused" : "balanced",
    merc: p.merc !== false,
  };
}
const available = (api, mode) => api.party.roster({ includeFresh: mode === "training" });

function choose(list, members) {
  const out = [], left = list.slice();
  const take = (i) => { if (i >= 0) out.push(left.splice(i, 1)[0]); };
  for (const m of members) if (m !== "random" && m !== "none") take(left.findIndex((x) => x.cls === m));
  for (const m of members) if (m === "random" && left.length) take(Math.floor(Math.random() * left.length));
  return out.slice(0, SIZE);
}
// 指定的人不重複；重複的欄位改成隨機
function tidy(members) {
  const seen = new Set();
  return members.map((m) => (m === "random" || m === "none" || !seen.has(m)) ? (seen.add(m), m) : "random");
}

function openMenu(api, { start, tier, tiers }) {
  const pick = readPick(api);
  const everyone = api.party.roster({ includeFresh: true });
  const option = (x) => [x.cls, `${className(api, x.cls)}　Lv.${x.level}${x.fresh ? tr(api, "（新角色，限代練）", "（新角色，限代练）", " (new, training only)") : x.merc ? tr(api, "　有傭兵", "　有佣兵", " + mercenary") : ""}`];
  const members = [["random", tr(api, "隨機", "随机", "Random")], ...everyone.map(option), ["none", tr(api, "不帶", "不带", "Empty")]];
  const ready = everyone.filter((x) => !x.fresh).length;
  const note = tr(api, `最多帶七名隊友，連你一場八人。練過的角色有 ${ready} 個。`, `最多带七名队友，连你一场八人。练过的角色有 ${ready} 个。`, `Bring up to seven teammates for a party of eight. You have ${ready} other character(s) ready.`)
    + (ready < everyone.length ? tr(api, "\n選「代練」可以帶還沒練過的職業，從 1 級開始升級。", "\n选“代练”可以带还没练过的职业，从 1 级开始升级。", "\nTraining mode can also bring new classes from level 1.") : "");
  api.ui.openForm({
    title: tr(api, "隊伍出戰", "队伍出战", "Party"),
    note,
    fields: [
      ...pick.members.map((value, i) => ({ key: "m" + i, label: tr(api, `隊友 ${i + 1}`, `队友 ${i + 1}`, `Teammate ${i + 1}`), options: members, value: members.some(([v]) => v === value) ? value : "random" })),
      ...(tiers.length ? [{ key: "tier", label: tr(api, "恐怖層數", "恐怖层数", "Terror tier"), value: tier, options: [...new Set([tier, ...tiers])].sort((a, b) => b - a).map((x) => [x, x]) }] : []),
      { key: "mode", label: tr(api, "模式", "模式", "Mode"), value: pick.mode, options: [["normal", tr(api, "一般（隊友得一半經驗）", "一般（队友得一半经验）", "Normal (half experience)")], ["training", tr(api, "代練（隊友得全部經驗）", "代练（队友得全部经验）", "Training (full experience)")]] },
      { key: "skills", label: tr(api, "升級選技能", "升级选技能", "Skill picks"), value: pick.skills, options: [["balanced", tr(api, "均衡", "均衡", "Balanced")], ["focused", tr(api, "專精主力技能", "专精主力技能", "Focus main skill")]] },
      { key: "merc", label: tr(api, "隊友的傭兵", "队友的佣兵", "Teammates' mercenaries"), value: pick.merc ? "yes" : "no", options: [["yes", tr(api, "一起帶", "一起带", "Bring")], ["no", tr(api, "不帶", "不带", "Leave")]] },
    ],
    buttons: [
      { id: "cancel", label: tr(api, "返回", "返回", "Back") },
      { id: "full", label: tr(api, "全員出戰", "全员出战", "Full party") },
      { id: "reroll", label: tr(api, "重新抽選", "重新抽选", "Reroll") },
      { id: "go", label: tr(api, "出發", "出发", "Start"), primary: true },
    ],
  }, (id, v, form) => {
    const slots = Array.from({ length: SIZE }, (_, i) => v["m" + i]);
    if (id === "full") { for (let i = 0; i < SIZE; i++) form.set("m" + i, "random"); return true; }
    if (id === "reroll") {
      // 維持目前人數，重新抽一批人
      const count = slots.filter((m) => m !== "none").length || 3, list = choose(available(api, v.mode), Array(count).fill("random"));
      for (let i = 0; i < SIZE; i++) form.set("m" + i, list[i]?.cls || "none");
      return true;
    }
    if (id !== "go") return false;
    api.storage.set("pick", { members: tidy(slots), mode: v.mode, skills: v.skills, merc: v.merc === "yes" });
    start(v.tier ? { tier: Number(v.tier) } : {});
    return false;
  });
}

function render(api) {
  if (!state) return api.ui.setBanner([]);
  // 平常看左上角的頭像就好；只有需要說明時，或玩家想看文字時才顯示
  if (!api.settings.get("showBanner")) return api.ui.setBanner(state.note ? [state.note] : []);
  const lines = [tr(api, "隊伍出戰", "队伍出战", "Party") + (state.pick.mode === "training" ? tr(api, "｜代練", "｜代练", " | Training") : "")];
  const live = api.party.status()?.members;
  if (state.note) lines.push(state.note);
  for (const m of live || state.last || []) {
    const hp = m.maxLife > 0 ? Math.max(0, Math.round(m.life / m.maxLife * 100)) : 0;
    const up = m.level - (state.levels[m.cls] ?? m.level);
    lines.push(`${className(api, m.cls)} Lv.${m.level}${up > 0 ? `（+${up}）` : ""}　` + (m.down !== null ? tr(api, `倒地，${m.down} 秒後復活`, `倒地，${m.down} 秒后复活`, `down, back in ${m.down}s`) : `${hp}%`));
  }
  if (live) state.last = live;
  api.ui.setBanner(lines);
}

async function gather(api) {
  const mine = state, pick = mine.pick;
  const team = choose(available(api, pick.mode), pick.members);
  if (!team.length) { mine.note = tr(api, "沒有可以出戰的隊友", "没有可以出战的队友", "No teammates available"); render(api); return; }
  mine.note = tr(api, "隊友集合中…", "队友集合中…", "Gathering the party…");
  render(api);
  const result = await api.party.assemble(team.map((x) => ({ cls: x.cls, name: className(api, x.cls), fresh: x.fresh })), {
    xpShare: pick.mode === "training" ? 1 : api.settings.get("normalXpShare"),
    skills: pick.skills,
    merc: pick.merc,
    reviveSec: api.settings.get("reviveSec"),
    damageTaken: api.settings.get("teammateDamageTaken"),
  });
  if (state !== mine) return;
  mine.note = "";
  if (!result.ok) { mine.note = result.reason || tr(api, "隊友無法出場", "队友无法出场", "Teammates could not join"); api.log.warn(mine.note); return; }
  for (const x of team) mine.levels[x.cls] = x.level;
  const n = result.members.length;
  api.run.setEnemyScale({ hpMult: 1 + api.settings.get("enemyLifePerMate") * n, dmgMult: 1 });
  api.log.info(tr(api, `隊伍集合完成：${result.members.map((c) => className(api, c)).join("、")}`, `队伍集合完成：${result.members.map((c) => className(api, c)).join("、")}`, `Party ready: ${result.members.map((c) => className(api, c)).join(", ")}`));
}

export default {
  onLoad(api) {
    state = null;
    api.onCleanup(() => { api.party.dismiss(); api.party.stopCamp(); api.ui.setBanner([]); });
  },
  onCamp(_ctx, api) {
    if (api.settings.get("campWalk")) api.party.startCamp({ lines: api.settings.get("campChat") ? (lang(api) === "en" ? CHAT.en : CHAT.zh) : [] });
  },
  onEnter(entry, api) { openMenu(api, entry); },
  onWorldStart(ctx, api) {
    if (!ctx.inRun) return;
    state = { pick: readPick(api), levels: {}, note: "", last: null };
    return gather(api);
  },
  onTick(_dt, ctx, api) {
    if (!state) return;
    if (!ctx.inRun) { api.run.setEnemyScale(null); render(api); state = null; return; }
    render(api);
  },
  onUnload(api) { api.run.setEnemyScale(null); state = null; },
  autoModes: { party: { plan: () => ({ goal: "auto" }) } },
};
