// 隊伍（功能型 mod）：把存檔裡的其他職業變成隊友。隊友的技能、裝備效果、傭兵由 actors.js 交給遊戲原本的程式執行。
// @include actors.js
// @include panel.js

let crew = null; // 隊友引擎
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
// 台詞：每句依序是繁體、簡體、英文
const LINES = {
  start: [["出發！", "出发！", "Let's go!"], ["大家跟緊一點", "大家跟紧一点", "Stay close, everyone"], ["這次換我先衝", "这次换我先冲", "I'm going in first this time"], ["藥水都帶了吧？", "药水都带了吧？", "Everyone got potions?"], ["老規矩，掉寶各憑本事", "老规矩，掉宝各凭本事", "Usual rules, loot is fair game"]],
  idle: [["怎麼這麼多怪啊", "怎么这么多怪啊", "Why are there so many of them?"], ["左邊交給我", "左边交给我", "I've got the left"], ["有人看到我的箭嗎", "有人看到我的箭吗", "Has anyone seen my arrows?"], ["這層的怪好硬", "这层的怪好硬", "Monsters here are tough"], ["剛剛那下好痛", "刚刚那下好痛", "That last hit really hurt"], ["打完這場我要整理倉庫", "打完这场我要整理仓库", "I'm sorting my stash after this"], ["地上那個是誰的？", "地上那个是谁的？", "Whose drop is that?"], ["誰把門踢開的", "谁把门踢开的", "Who kicked the door open?"], ["我覺得今天會掉好東西", "我觉得今天会掉好东西", "I have a good feeling about drops today"], ["慢一點，等等我", "慢一点，等等我", "Slow down, wait for me"], ["這裡我來過", "这里我来过", "I've been here before"], ["有點餓了", "有点饿了", "I'm getting hungry"]],
  boss: [["大的來了！", "大的来了！", "Big one incoming!"], ["集火頭目！", "集火头目！", "Focus the boss!"], ["這隻看起來不好惹", "这只看起来不好惹", "That one looks mean"], ["別站在一起！", "别站在一起！", "Spread out!"]],
  bossDead: [["倒了！看看掉什麼", "倒了！看看掉什么", "It's down! Check the drops"], ["漂亮！", "漂亮！", "Nice!"], ["就這樣？", "就这样？", "Is that all?"], ["拜託來件好的", "拜托来件好的", "Please be something good"]],
  hurt: [["救命啊！", "救命啊！", "Help!"], ["我快不行了", "我快不行了", "I'm not going to make it"], ["藥水！誰有藥水！", "药水！谁有药水！", "Potion! Anyone got a potion?"], ["掩護我一下", "掩护我一下", "Cover me!"]],
  down: [["我先躺一下……", "我先躺一下……", "I'll just lie down for a bit..."], ["你們先走……", "你们先走……", "Go on without me..."], ["可惡，大意了", "可恶，大意了", "Damn, I got careless"]],
  friendDown: [["有人倒了！", "有人倒了！", "Someone's down!"], ["撐住，馬上回來", "撑住，马上回来", "Hang on, they'll be back"], ["我幫你報仇！", "我帮你报仇！", "I'll avenge you!"]],
  rise: [["我回來了！", "我回来了！", "I'm back!"], ["剛剛那次不算", "刚刚那次不算", "That one didn't count"], ["好，再來一次", "好，再来一次", "Alright, round two"]],
  level: [["升級了！", "升级了！", "Level up!"], ["感覺變強了", "感觉变强了", "I feel stronger"], ["新技能，試試看", "新技能，试试看", "New skill, let me try it"]],
  grats: [["恭喜升級！", "恭喜升级！", "Grats!"], ["不錯喔", "不错哦", "Nice one"], ["快追上我了", "快追上我了", "You're catching up to me"]],
  player: [["撐住！我們來了", "撑住！我们来了", "Hold on, we're coming!"], ["快喝水！", "快喝水！", "Drink a potion!"], ["保護隊長！", "保护队长！", "Protect the leader!"]],
  clear: [["收工！", "收工！", "All done!"], ["下一場下一場", "下一场下一场", "Next one, next one"], ["合作愉快", "合作愉快", "Good teamwork"], ["回去修裝備囉", "回去修装备啰", "Time to repair"]],
  camp: [["有人要一起推層嗎？", "有人要一起推层吗？", "Anyone up for a run?"], ["等我整理一下倉庫", "等我整理一下仓库", "Give me a sec, sorting my stash"], ["剛剛那隻頭目好硬", "刚刚那只头目好硬", "That last boss was rough"], ["我先補個藥水", "我先补个药水", "Grabbing potions first"], ["這把武器終於洗到了", "这把武器终于洗到了", "Finally rolled this weapon"], ["差一點就升級了", "差一点就升级了", "So close to leveling up"], ["出發前記得修裝", "出发前记得修装", "Repair before we leave"], ["凱恩又在講故事了", "凯恩又在讲故事了", "Cain is telling stories again"], ["基德的東西都好貴", "基德的东西都好贵", "Gheed's prices are a crime"], ["今天天氣不錯", "今天天气不错", "Nice weather today"]],
};
const CLASS_LINES = {
  amazon: [["箭雨伺候！", "箭雨伺候！", "Let it rain arrows!"], ["距離就是安全", "距离就是安全", "Distance is safety"]],
  sorceress: [["別擋我的火牆", "别挡我的火墙", "Stay out of my fire wall"], ["有點冷，生個火吧", "有点冷，生个火吧", "Bit chilly, let's light a fire"]],
  necromancer: [["別浪費屍體", "别浪费尸体", "Don't waste the corpses"], ["我的骷髏比你聽話", "我的骷髅比你听话", "My skeletons listen better than you"]],
  paladin: [["聖光與我們同在", "圣光与我们同在", "The Light is with us"], ["站到我的靈氣裡", "站到我的灵气里", "Get inside my aura"]],
  barbarian: [["哈哈哈！再來！", "哈哈哈！再来！", "Hahaha! More!"], ["我聽不見，我在旋風斬", "我听不见，我在旋风斩", "Can't hear you, I'm whirlwinding"]],
  druid: [["我的狼餓了", "我的狼饿了", "My wolves are hungry"], ["大自然會記住這筆帳", "大自然会记住这笔账", "Nature remembers"]],
  assassin: [["你們沒看到我吧？", "你们没看到我吧？", "You didn't see me, right?"], ["陷阱放好了，別踩", "陷阱放好了，别踩", "Traps set, watch your step"]],
  warlock: [["代價我來付", "代价我来付", "I'll pay the price"], ["噓，他們在低語", "嘘，他们在低语", "Shh, they're whispering"]],
};
const CAMP_TALK = [
  [["換嗎？我有多的戒指", "换吗？我有多的戒指", "Trade? I have a spare ring"], ["先讓我看看屬性", "先让我看看属性", "Let me see the stats first"]],
  [["你這身裝備哪來的", "你这身装备哪来的", "Where did you get that gear?"], ["打了一百場才掉", "打了一百场才掉", "Took me a hundred runs"]],
  [["昨天差點打贏超級巴爾", "昨天差点打赢超级巴尔", "Almost beat Uber Baal yesterday"], ["差點是差多少？", "差点是差多少？", "How close is almost?"]],
  [["倉庫又滿了", "仓库又满了", "My stash is full again"], ["你該賣一賣了", "你该卖一卖了", "Maybe sell something"]],
  [["今天要打幾層？", "今天要打几层？", "How many tiers today?"], ["打到你叫救命為止", "打到你叫救命为止", "Until you beg to stop"]],
  [["誰拿了我的藥水", "谁拿了我的药水", "Who took my potions?"], ["不是我", "不是我", "Wasn't me"]],
];
let campReady = true;
const SIZE = 7; // 連自己一場八人
let state = null;

const lang = (api) => (api.lang === "zh-TW" || api.lang === "zh-CN" ? api.lang : "en");
const tr = (api, tw, cn, en) => ({ "zh-TW": tw, "zh-CN": cn, en })[lang(api)];
const className = (api, cls) => CLASSES[cls]?.[lang(api)] || cls;

// ── 說話 ──
const GAP = { off: Infinity, normal: 9000, lots: 4000 }; // 兩句話之間至少隔多久（毫秒）
const talk = { at: 0, idleAt: 0, reply: null, last: "" };
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
const phrase = (api, line) => line[lang(api) === "zh-TW" ? 0 : lang(api) === "zh-CN" ? 1 : 2];
function speak(api, cls, list, { force = false } = {}) {
  const gap = GAP[api.settings.get("chat")] ?? GAP.normal, now = Date.now();
  if (!cls || gap === Infinity || (!force && now - talk.at < gap) || now - talk.at < 1200) return false;
  let line = pickOne(list);
  if (line[0] === talk.last) line = pickOne(list); // 盡量不連說同一句
  if (!crew.say(cls, phrase(api, line), 4)) return false;
  talk.at = now; talk.last = line[0];
  return true;
}
const standing = () => (state?.last || []).filter((m) => m.down === null).map((m) => m.cls);
function banter(api) {
  const now = Date.now();
  if (talk.reply && now >= talk.reply.at) { const r = talk.reply; talk.reply = null; crew.say(r.cls, phrase(api, r.line), 4); talk.at = now; }
  const gap = GAP[api.settings.get("chat")] ?? GAP.normal;
  if (gap === Infinity || now < talk.idleAt) return;
  talk.idleAt = now + gap * (1.2 + Math.random() * 1.8);
  return true;
}
function campTalk(ctx, api) {
  if (!banter(api)) return;
  const who = crew.roster({ includeFresh: true }).map((x) => x.cls).sort(() => Math.random() - 0.5);
  if (!who.length) return;
  if (who.length > 1 && Math.random() < 0.4) {
    const pair = pickOne(CAMP_TALK);
    if (speak(api, who[0], [pair[0]])) talk.reply = { cls: who[1], line: pair[1], at: Date.now() + 3200 };
  } else speak(api, who[0], Math.random() < 0.3 && CLASS_LINES[who[0]] ? CLASS_LINES[who[0]] : LINES.camp);
}
// 依戰況反應；沒事發生時偶爾閒聊
function fightTalk(ctx, api) {
  const up = standing(), s = state.seen;
  if (!up.length) return;
  const other = (cls) => pickOne(up.filter((c) => c !== cls).length ? up.filter((c) => c !== cls) : up);
  for (const m of state.last) {
    const was = s[m.cls] || (s[m.cls] = { level: m.level, down: m.down !== null, hurt: false });
    if (m.down !== null && !was.down) speak(api, m.cls, LINES.down, { force: true }) || speak(api, other(m.cls), LINES.friendDown, { force: true });
    else if (m.down === null && was.down) speak(api, m.cls, LINES.rise, { force: true });
    else if (m.level > was.level) { if (speak(api, m.cls, LINES.level) && Math.random() < 0.5 && up.length > 1) talk.reply = { cls: other(m.cls), line: pickOne(LINES.grats), at: Date.now() + 2500 }; }
    const low = m.down === null && m.life < m.maxLife * 0.3;
    if (low && !was.hurt) speak(api, m.cls, LINES.hurt);
    s[m.cls] = { level: m.level, down: m.down !== null, hurt: low };
  }
  const boss = ctx.boss && !ctx.boss.dead ? ctx.boss.uid : 0;
  if (boss && boss !== s.boss) speak(api, pickOne(up), LINES.boss, { force: true });
  else if (!boss && s.boss) speak(api, pickOne(up), LINES.bossDead, { force: true });
  s.boss = boss;
  if (ctx.clearing && !s.clear) { s.clear = true; speak(api, pickOne(up), LINES.clear, { force: true }); }
  const danger = ctx.playerLifeRatio > 0 && ctx.playerLifeRatio < 0.3;
  if (danger && !s.danger) speak(api, pickOne(up), LINES.player);
  s.danger = danger;
  if (banter(api)) { const cls = pickOne(up); speak(api, cls, Math.random() < 0.35 && CLASS_LINES[cls] ? CLASS_LINES[cls] : LINES.idle); }
}

function readPick(api) {
  const p = api.storage.get("pick", null) || {};
  return {
    members: Array.from({ length: SIZE }, (_, i) => typeof p.members?.[i] === "string" ? p.members[i] : i < 3 ? "random" : "none"),
    mode: p.mode === "training" ? "training" : "normal",
    skills: p.skills === "focused" ? "focused" : "balanced",
    merc: p.merc !== false,
  };
}
const available = (api, mode) => crew.roster({ includeFresh: mode === "training" });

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

// ── 遊戲下方小面板原本的「隊伍」按鈕 ──
// 原版按下去是傭兵畫面；改成開隊伍選單。O 鍵和點傭兵頭像不變。停用時還原。
let button = null, held = null;
function hookButton(api) {
  const panel = api.game.raw()?.hud?.d2, el = panel?.partyButton;
  if (!el || button?.el === el) return;
  unhookButton();
  const vanilla = el.onclick, click = () => { panel.hideHover?.(); openMenu(api, vanilla ? () => vanilla.call(el) : null); };
  el.onclick = click;
  // 原版沒有傭兵時按鈕是灰的；有隊伍選單就一直可以按
  const ready = typeof panel.partyReady === "function" ? api.game.wrap(panel, "partyReady", (original) => function () { return original.call(this, true); }) : null;
  try { panel.partyReady?.(true); } catch {}
  button = { el, vanilla, click, ready };
}
function unhookButton() {
  if (!button) return;
  if (button.el.onclick === button.click) button.el.onclick = button.vanilla;
  try { button.ready?.restore(); } catch {}
  button = null;
}
// 戰鬥中開選單時先停住，關掉再繼續
function hold(api) { const g = api.game.raw(); if (g?.state === "playing") { g.state = "paused"; held = { g, world: g.world }; } }
function release() { const h = held; held = null; if (h && h.g.state === "paused" && h.g.world === h.world) h.g.state = "playing"; }

// 原版《暗黑破壞神 2》樣式的隊伍畫面：左側石板，一人一列，按一下邀請或離開，馬上生效。
// 圖和字型用玩家自己電腦裡、遊戲已經載入的那一份；缺素材時回 false，改開下面的一般選單。
let screen = null;
function openScreen(api, openMerc) {
  if (typeof partyPanel !== "object") return false;
  const g = api.game.raw(), inFight = !g.camp;
  if (screen?.isOpen()) { screen.close(); release(); return true; }
  const write = (change) => { const p = readPick(api); change(p); api.storage.set("pick", { members: tidy(p.members), mode: p.mode, skills: p.skills, merc: p.merc }); screen.update(model()); };
  const parts = (p) => ({ named: p.members.filter((m) => m !== "random" && m !== "none"), dice: p.members.filter((m) => m === "random").length });
  const fill = (named, dice) => [...named, ...Array(Math.max(0, Math.min(SIZE - named.length, dice))).fill("random")].concat(Array(SIZE).fill("none")).slice(0, SIZE);
  const drawn = new Map(), portrait = (cls) => { if (!drawn.has(cls)) drawn.set(cls, crew.face?.(cls) || null); return drawn.get(cls); }; // 開一次畫面只截一次圖
  const model = () => {
    const p = readPick(api), { named, dice } = parts(p), live = new Map((crew.status()?.members || []).map((m) => [m.cls, m]));
    const rows = crew.roster({ includeFresh: true }).map((x) => {
      const now = live.get(x.cls), usable = !x.fresh || p.mode === "training";
      return { cls: x.cls, face: portrait(x.cls), name: className(api, x.cls), level: now?.level ?? x.level, merc: !!x.merc, state: named.includes(x.cls) ? "in" : usable ? "out" : "fresh",
        status: now ? (now.down !== null ? tr(api, "倒地", "倒地", "Down") : tr(api, "出戰中", "出战中", "In battle")) : x.fresh ? tr(api, "新角色，限代練", "新角色，限代练", "New, training only") : null };
    });
    return { title: tr(api, "隊伍", "队伍", "Party"), self: { face: portrait(g.kit?.id), name: className(api, g.kit?.id), level: g.level ?? g.world?.player?.level ?? 1, cls: g.kit?.id }, rows, dice, mode: p.mode, skills: p.skills, merc: p.merc, inFight, mapSize: named.length + dice,
      note: inFight ? tr(api, "更改後從下一場開始生效", "更改后从下一场开始生效", "Changes apply from the next run") : "" };
  };
  screen = partyPanel.create({ game: g, document: api.game.document, lang: lang(api), tr: (tw, cn, en) => tr(api, tw, cn, en) });
  hold(api);
  const opened = screen.open(model(), {
    toggle: (cls) => write((p) => { const { named, dice } = parts(p); p.members = named.includes(cls) ? fill(named.filter((x) => x !== cls), dice) : named.length < SIZE ? fill([...named, cls], dice) : p.members; }),
    random: () => write((p) => { const { named, dice } = parts(p); p.members = fill(named, dice + 1 > SIZE - named.length ? 0 : dice + 1); }),
    all: () => write((p) => { p.members = fill(available(api, p.mode).map((x) => x.cls).slice(0, SIZE), 0); }),
    none: () => write((p) => { p.members = fill([], 0); }),
    setMode: (v) => write((p) => { p.mode = v; const ok = new Set(available(api, v).map((x) => x.cls)), { named, dice } = parts(p); p.members = fill(named.filter((x) => ok.has(x)), dice); }),
    setSkills: (v) => write((p) => { p.skills = v; }),
    setMerc: (v) => write((p) => { p.merc = !!v; }),
    mercenaryScreen: () => { screen.close(); release(); openMerc?.(); },
    close: () => release(),
  });
  if (!opened) release();
  return opened;
}

function openMenu(api, openMerc) {
  if (api.game.raw()?.state !== "playing" && !api.game.raw()?.camp) return;
  if (openScreen(api, openMerc)) return;
  const inFight = !api.game.raw().camp;
  hold(api);
  const pick = readPick(api);
  const everyone = crew.roster({ includeFresh: true });
  const option = (x) => [x.cls, `${className(api, x.cls)}　Lv.${x.level}${x.fresh ? tr(api, "（新角色，限代練）", "（新角色，限代练）", " (new, training only)") : x.merc ? tr(api, "　有傭兵", "　有佣兵", " + mercenary") : ""}`];
  const members = [["random", tr(api, "隨機", "随机", "Random")], ...everyone.map(option), ["none", tr(api, "不帶", "不带", "Empty")]];
  const ready = everyone.filter((x) => !x.fresh).length;
  const note = tr(api, `最多帶七名隊友，連你一場八人。練過的角色有 ${ready} 個。`, `最多带七名队友，连你一场八人。练过的角色有 ${ready} 个。`, `Bring up to seven teammates for a party of eight. You have ${ready} other character(s) ready.`)
    + (ready < everyone.length ? tr(api, "\n選「代練」可以帶還沒練過的職業，從 1 級開始升級。", "\n选“代练”可以带还没练过的职业，从 1 级开始升级。", "\nTraining mode can also bring new classes from level 1.") : "");
  const opened = api.ui.openForm({
    title: tr(api, "隊伍", "队伍", "Party"),
    note: note + (inFight ? tr(api, "\n更改後從下一場開始生效。", "\n更改后从下一场开始生效。", "\nChanges apply from the next run.") : ""),
    fields: [
      ...pick.members.map((value, i) => ({ key: "m" + i, label: tr(api, `隊友 ${i + 1}`, `队友 ${i + 1}`, `Teammate ${i + 1}`), options: members, value: members.some(([v]) => v === value) ? value : "random" })),
      { key: "mode", label: tr(api, "模式", "模式", "Mode"), value: pick.mode, options: [["normal", tr(api, "一般（隊友得一半經驗）", "一般（队友得一半经验）", "Normal (half experience)")], ["training", tr(api, "代練（隊友得全部經驗）", "代练（队友得全部经验）", "Training (full experience)")]] },
      { key: "skills", label: tr(api, "升級選技能", "升级选技能", "Skill picks"), value: pick.skills, options: [["balanced", tr(api, "均衡", "均衡", "Balanced")], ["focused", tr(api, "專精主力技能", "专精主力技能", "Focus main skill")]] },
      { key: "merc", label: tr(api, "隊友的傭兵", "队友的佣兵", "Teammates' mercenaries"), value: pick.merc ? "yes" : "no", options: [["yes", tr(api, "一起帶", "一起带", "Bring")], ["no", tr(api, "不帶", "不带", "Leave")]] },
    ],
    buttons: [
      { id: "cancel", label: tr(api, "返回", "返回", "Back") },
      ...(openMerc ? [{ id: "merc", label: tr(api, "傭兵畫面", "佣兵画面", "Mercenary") }] : []),
      { id: "full", label: tr(api, "全員", "全员", "Everyone") },
      { id: "none", label: tr(api, "都不帶", "都不带", "Go solo") },
      { id: "reroll", label: tr(api, "重新抽選", "重新抽选", "Reroll") },
      { id: "go", label: tr(api, "儲存", "保存", "Save"), primary: true },
    ],
  }, (id, v, form) => {
    const slots = Array.from({ length: SIZE }, (_, i) => v["m" + i]);
    if (id === "none") { for (let i = 0; i < SIZE; i++) form.set("m" + i, "none"); return true; }
    if (id === "full") { for (let i = 0; i < SIZE; i++) form.set("m" + i, "random"); return true; }
    if (id === "reroll") {
      // 維持目前人數，重新抽一批人
      const count = slots.filter((m) => m !== "none").length || 3, list = choose(available(api, v.mode), Array(count).fill("random"));
      for (let i = 0; i < SIZE; i++) form.set("m" + i, list[i]?.cls || "none");
      return true;
    }
    release();
    if (id === "merc") { openMerc(); return false; }
    if (id !== "go") return false;
    api.storage.set("pick", { members: tidy(slots), mode: v.mode, skills: v.skills, merc: v.merc === "yes" });
    return false;
  });
  if (!opened) release();
}

function render(api) {
  const members = crew.status()?.members;
  api.ui.setBannerLeft(members ? 64 : 0); // 左上角有隊友頭像時讓開
  if (state && members) state.last = members;
  if (!state) return api.ui.setBanner([]);
  // 平常看左上角的頭像就好；只有需要說明時，或玩家想看文字時才顯示
  if (!api.settings.get("showBanner")) return api.ui.setBanner(state.note ? [state.note] : []);
  const lines = [tr(api, "隊伍", "队伍", "Party") + (state.pick.mode === "training" ? tr(api, "｜代練", "｜代练", " | Training") : "")];
  const live = crew.status()?.members;
  if (state.note) lines.push(state.note);
  for (const m of live || state.last || []) {
    const hp = m.maxLife > 0 ? Math.max(0, Math.round(m.life / m.maxLife * 100)) : 0;
    const up = m.level - (state.levels[m.cls] ?? m.level);
    lines.push(`${className(api, m.cls)} Lv.${m.level}${up > 0 ? `（+${up}）` : ""}　` + (m.down !== null ? tr(api, `倒地，${m.down} 秒後復活`, `倒地，${m.down} 秒后复活`, `down, back in ${m.down}s`) : `${hp}%`));
  }
  if (live) state.last = live;
  api.ui.setBanner(lines);
}

// 和《暗黑破壞神 2》多人遊戲相同：每多一名玩家，怪物血量 +50%、傷害 +1/16（八人時血量 4.5 倍、傷害約 1.44 倍）
// 只算真的在場上的隊友：來一個加一份，全部離開就還原（倒地等復活的仍算在場，和原版多人遊戲一樣）
function toughen(api, mates) {
  if (mates === toughen.mates && api.ctx.worldId === toughen.world) return;
  toughen.mates = mates; toughen.world = api.ctx.worldId;
  api.run.setEnemyScale(mates > 0 ? { live: true, hpMult: 1 + api.settings.get("enemyLifePerMate") * mates, dmgMult: 1 + api.settings.get("enemyDamagePerMate") * mates } : null);
  api.run.setSpawnScale(mates > 0 ? 1 + api.settings.get("enemyCountPerMate") * mates : null);
}

async function gather(api) {
  const mine = state, pick = mine.pick;
  if (pick.members.every((m) => m === "none")) { mine.note = ""; return; } // 玩家選擇自己打
  const team = choose(available(api, pick.mode), pick.members);
  if (!team.length) { mine.note = tr(api, "沒有可以出戰的隊友", "没有可以出战的队友", "No teammates available"); render(api); return; }
  mine.note = tr(api, "隊友集合中…", "队友集合中…", "Gathering the party…");
  render(api);
  const result = await crew.assemble(team.map((x) => ({ cls: x.cls, name: className(api, x.cls), fresh: x.fresh })), {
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
  talk.at = 0; talk.idleAt = Date.now() + 6000;
  speak(api, pickOne(result.members), LINES.start, { force: true });
  api.log.info(tr(api, `隊伍集合完成：${result.members.map((c) => className(api, c)).join("、")}`, `队伍集合完成：${result.members.map((c) => className(api, c)).join("、")}`, `Party ready: ${result.members.map((c) => className(api, c)).join(", ")}`));
}

export default {
  onLoad(api) {
    state = null; crew = actorsLib.createActors(api.game, (level, msg) => (api.log[level] || api.log.error)(msg));
    hookButton(api);
    api.onCleanup(() => { screen?.close(); screen = null; release(); unhookButton(); crew.dismiss(); crew.stopCamp(); api.ui.setBanner([]); });
  },
  onCamp(_ctx, api) {
    hookButton(api);
    campReady = !api.settings.get("campWalk") || crew.startCamp();
    talk.reply = null; talk.idleAt = Date.now() + 4000;
  },
  onWorldStart(ctx, api) {
    if (!ctx.inRun) return;
    hookButton(api);
    if (screen?.isOpen()) { screen.close(); release(); } // 開著畫面時自動戰鬥進場：不可留著擋住操作
    toughen(api, 0); // 上一場可能有隊友、這一場沒有：直接重刷不經過營地，一定要先還原
    state = { worldId: ctx.worldId, pick: readPick(api), levels: {}, seen: {}, note: "", last: null };
    return gather(api);
  },
  onTick(_dt, ctx, api) {
    if (!state) return;
    // 換幕、開角色畫面、巴爾之後接續下一難度都還是同一局：保留怪物倍率與隊伍狀態
    if (!ctx.inRun && ctx.worldId === state.worldId && ["travel", "character", "town", "loading", "dead"].includes(ctx.state)) return;
    if (!ctx.inRun) { toughen(api, 0); render(api); state = null; talk.reply = null; return; }
    toughen(api, crew.status()?.members.length || 0);
    render(api);
    if (state.last) fightTalk(ctx, api);
  },
  diagnostics: () => crew?.status() || null,
  onCampEnd() { crew.stopCamp(); },
  onCampTick(ctx, api) {
    if (!campReady) campReady = crew.startCamp(); // 其他角色的外觀還沒載入完時再試
    campTalk(ctx, api);
  },
  onUnload(api) { api.run.setEnemyScale(null); api.run.setSpawnScale(null); toughen.mates = undefined; state = null; },
};
