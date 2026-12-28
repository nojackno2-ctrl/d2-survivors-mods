// 隊伍（功能型 mod）：把存檔裡的其他職業變成隊友。隊友的技能、裝備效果、傭兵由 actors.js 交給遊戲原本的程式執行。
// @include actors.js
// @include panel.js
// @include automap.js

let crew = null, automap = null; // 隊友引擎與自動地圖標記
const CLASSES = {
  amazon: { "zh-TW": "亞馬遜", "zh-CN": "亚马逊", en: "Amazon" },
  sorceress: { "zh-TW": "魔法使", "zh-CN": "法师", en: "Sorceress" },
  necromancer: { "zh-TW": "死靈法師", "zh-CN": "死灵法师", en: "Necromancer" },
  paladin: { "zh-TW": "聖騎士", "zh-CN": "圣骑士", en: "Paladin" },
  barbarian: { "zh-TW": "野蠻人", "zh-CN": "野蛮人", en: "Barbarian" },
  druid: { "zh-TW": "德魯伊", "zh-CN": "德鲁伊", en: "Druid" },
  assassin: { "zh-TW": "刺客", "zh-CN": "刺客", en: "Assassin" },
  warlock: { "zh-TW": "術士", "zh-CN": "术士", en: "Warlock" },
};
// 台詞：每句依序是繁體、簡體、英文。風格是互虧與抱怨（使用者 2026-12-27），不用髒話，也不拿族群、外貌、性別開玩笑
const LINES = {
  start: [["又來？我才剛坐下", "又来？我才刚坐下", "Again? I just sat down"], ["先說好，死了別怪我", "先说好，死了别怪我", "For the record, dying isn't my fault"], ["這次誰先倒誰請客", "这次谁先倒谁请客", "First one down buys dinner"], ["藥水有帶吧？上次是誰忘記的", "药水有带吧？上次是谁忘记的", "Got potions? Remember who forgot last time"], ["掉寶各憑本事，手慢別哭", "掉宝各凭本事，手慢别哭", "Loot is fair game. No crying"], ["拜託這次有點隊形", "拜托这次有点队形", "Can we try a formation this time?"], ["我只是來領經驗的", "我只是来领经验的", "I'm only here for the experience"]],
  idle: [["這怪是批發的嗎", "这怪是批发的吗", "Did someone buy these monsters in bulk?"], ["有人在打嗎？還是只有我", "有人在打吗？还是只有我", "Is anyone else fighting or just me?"], ["我不是在摸魚，我在控場", "我不是在摸鱼，我在控场", "I'm not slacking, I'm crowd control"], ["剛剛那下是誰引的", "刚刚那下是谁引的", "Okay, who pulled that?"], ["又掉這種垃圾", "又掉这种垃圾", "More junk. Wonderful"], ["隊長你走位認真的嗎", "队长你走位认真的吗", "Boss, is that really your footwork?"], ["加班費怎麼算", "加班费怎么算", "So how does overtime pay work here?"], ["我的血條不是裝飾品", "我的血条不是装饰品", "My health bar isn't decoration"], ["這層的怪是吃什麼長大的", "这层的怪是吃什么长大的", "What do they feed these things?"], ["可以慢一點嗎，我腿短", "可以慢一点吗，我腿短", "Slow down, I have short legs"], ["我先說，那件是我的", "我先说，那件是我的", "Calling it now, that drop is mine"], ["你們特效關小一點好嗎", "你们特效关小一点好吗", "Could you all turn the effects down?"], ["打這麼久，連個符文都沒有", "打这么久，连个符文都没有", "All this and not a single rune"], ["我媽叫我回家吃飯了", "我妈叫我回家吃饭了", "My mom says dinner's ready"]],
  boss: [["大的來了，隊長先上", "大的来了，队长先上", "Big one! After you, boss"], ["這隻我不熟，你們認識嗎", "这只我不熟，你们认识吗", "I don't know this one. Friend of yours?"], ["別站一起！講幾次了", "别站一起！讲几次了", "Spread out! How many times?"], ["我突然想到倉庫沒關", "我突然想到仓库没关", "I think I left my stash open"], ["打贏算我的，打輸算你們的", "打赢算我的，打输算你们的", "If we win it was me. If not, it was you"]],
  bossDead: [["就這？我還沒出力", "就这？我还没出力", "That's it? I wasn't even trying"], ["最後一下是我打的喔", "最后一下是我打的哦", "Last hit was mine, by the way"], ["掉這什麼東西，退錢", "掉这什么东西，退钱", "What kind of drop is this? Refund"], ["我就說我很強吧", "我就说我很强吧", "Told you I'm good"], ["長那麼大隻，結果掉這個", "长那么大只，结果掉这个", "That big and this is all it drops"]],
  hurt: [["有人要管我一下嗎！", "有人要管我一下吗！", "Hello? Anyone going to help?"], ["怎麼全部都打我", "怎么全部都打我", "Why is everything hitting me?"], ["我快死了，你們繼續聊", "我快死了，你们继续聊", "I'm dying. No, please, keep chatting"], ["補師呢？喔，我們沒有補師", "治疗呢？哦，我们没有治疗", "Where's the healer? Oh right, we have none"], ["我的血呢？剛剛還在的", "我的血呢？刚刚还在的", "Where did my health go? It was right here"]],
  down: [["我沒倒，我在躺平", "我没倒，我在躺平", "I'm not down, I'm resting"], ["剛剛延遲啦", "刚刚延迟啦", "That was lag"], ["是地板太滑", "是地板太滑", "The floor was slippery"], ["記得幫我撿裝", "记得帮我捡装", "Pick up my loot, will you?"], ["叫你們看一下我，看了嗎", "叫你们看一下我，看了吗", "I said watch me. Did you?"]],
  friendDown: [["又躺了，床都幫你鋪好了", "又躺了，床都帮你铺好了", "Down again? We made your bed"], ["說好的很強呢", "说好的很强呢", "What happened to 'I'm good'?"], ["他請客，大家記住了", "他请客，大家记住了", "Dinner's on that one. Remember it"], ["少一個人分裝，讚", "少一个人分装，赞", "One less person to share loot with"], ["躺好，別擋路", "躺好，别挡路", "Lie still, you're blocking the way"], ["三十秒後見，不急", "三十秒后见，不急", "See you in a bit. No rush"]],
  rise: [["剛剛那次不算", "刚刚那次不算", "That one didn't count"], ["有人想我嗎？沒有？好", "有人想我吗？没有？好", "Miss me? No? Okay"], ["我裝備還在吧？", "我装备还在吧？", "My gear's still here, right?"], ["誰剛剛說躺好的", "谁刚刚说躺好的", "Who told me to lie still?"]],
  level: [["升級了，請叫我前輩", "升级了，请叫我前辈", "Leveled up. Show some respect"], ["變強了，要漲價了", "变强了，要涨价了", "Stronger now. My rates just went up"], ["終於！我以為壞掉了", "终于！我以为坏掉了", "Finally! I thought it was broken"]],
  grats: [["恭喜，還是很菜", "恭喜，还是很菜", "Grats. Still bad, though"], ["喔，那你可以站前面了", "哦，那你可以站前面了", "Great, now you can stand in front"], ["有升有差嗎", "有升有差吗", "Does it make a difference?"], ["別得意，還有得練", "别得意，还有得练", "Don't get cocky, long way to go"]],
  player: [["隊長喝水啦！在省什麼", "队长喝水啦！在省什么", "Boss, drink! What are you saving it for?"], ["隊長倒了誰付錢", "队长倒了谁付钱", "If the boss dies, who pays us?"], ["隊長你在表演嗎", "队长你在表演吗", "Boss, is this part of the show?"], ["快救隊長，雖然是自己衝進去的", "快救队长，虽然是自己冲进去的", "Save the boss! Even if they ran in alone"]],
  clear: [["收工，誰都別再叫我", "收工，谁都别再叫我", "Done. Nobody call me again"], ["我全場最佳，沒意見吧", "我全场最佳，没意见吧", "I was the MVP. No objections? Good"], ["下一場可以休息了吧？喔不行", "下一场可以休息了吧？哦不行", "Break time? No? Okay"], ["打完了，剛剛誰在混", "打完了，刚刚谁在混", "Done. So who was slacking?"]],
  camp: [["又站在這裡發呆", "又站在这里发呆", "Standing around again, are we?"], ["倉庫滿成這樣還撿", "仓库满成这样还捡", "Stash is full and we're still looting"], ["基德根本是強盜", "基德根本是强盗", "Gheed is just a robber with a stall"], ["凱恩那個故事我聽第八遍了", "凯恩那个故事我听第八遍了", "Cain's told me that story eight times"], ["恰西收費比頭目還狠", "恰西收费比头目还狠", "Charsi's prices hit harder than bosses"], ["隊長又在挑裝備，先睡了", "队长又在挑装备，先睡了", "Boss is comparing gear. Good night"], ["這火堆我顧很久了", "这火堆我顾很久了", "I've been watching this fire for ages"], ["今天可以準時下班嗎", "今天可以准时下班吗", "Any chance we finish on time today?"], ["差一點就升級，差一年", "差一点就升级，差一年", "Almost leveled up. Just a year to go"], ["誰又把流浪者惹毛了", "谁又把流浪者惹毛了", "Who annoyed the Wanderer again?"]],
  // 抱怨隊長都不幫他換裝（隊友不會自己換）
  gear: [["隊長，我這件穿幾年了你知道嗎", "队长，我这件穿几年了你知道吗", "Boss, do you know how old this gear is?"], ["好裝都給你自己，我懂", "好装都给你自己，我懂", "You keep all the good stuff. I get it"], ["倉庫那麼多件，給我一件會怎樣", "仓库那么多件，给我一件会怎样", "A stash full of gear and none for me?"], ["我不是弱，我是沒裝備", "我不是弱，我是没装备", "I'm not weak, I'm underdressed"], ["隊長換新裝了，那我的呢", "队长换新装了，那我的呢", "New gear for the boss. And me?"], ["這身出去我都不好意思", "这身出去我都不好意思", "I'm embarrassed to be seen in this"], ["賣給基德都不留給我是吧", "卖给基德都不留给我是吧", "So you'd rather sell it to Gheed?"], ["切過來幫我換一下很難嗎", "切过来帮我换一下很难吗", "Is it that hard to switch over and dress me?"]],
  // 真的有空格時說的：{slot}＝空著的部位、{n}＝空幾格
  bare: [["隊長，我沒有{slot}，你有看到嗎", "队长，我没有{slot}，你有看到吗", "Boss, I have no {slot}. Did you notice?"], ["我身上空了 {n} 格，打什麼打", "我身上空了 {n} 格，打什么打", "I have {n} empty slots. Fight with what?"], ["別人缺神裝，我缺{slot}", "别人缺神装，我缺{slot}", "Others want better gear. I want any {slot}"]],
  // 代練時還小隻的說的
  small: [["我才幾等，你帶我來這？", "我才几级，你带我来这？", "I'm this low and you brought me here?"], ["我負責加油，你們加油", "我负责加油，你们加油", "I'll cheer. You do the rest"], ["躺著也升級，真香", "躺着也升级，真香", "Leveling while doing nothing. Lovely"], ["那隻看我一眼我就會死", "那只看我一眼我就会死", "If that one looks at me, I'm dead"], ["謝謝大哥大姐，大哥大姐辛苦了", "谢谢大哥大姐，大哥大姐辛苦了", "Thank you, seniors. Keep up the good work"]],
};
const CLASS_LINES = {
  amazon: [["站遠一點打叫智慧", "站远一点打叫智慧", "Fighting from far away is called wisdom"], ["誰踩斷我的箭，賠錢", "谁踩断我的箭，赔钱", "Who stepped on my arrows? Pay up"], ["近戰的都還好嗎？我很好", "近战的都还好吗？我很好", "How's melee doing? I'm great"]],
  sorceress: [["燒到自己人不算我的", "烧到自己人不算我的", "Friendly fire isn't my department"], ["我一個人清完，你們拍照？", "我一个人清完，你们拍照？", "I clear the room and you take pictures?"], ["別靠近我，會熱", "别靠近我，会热", "Don't stand close. It gets hot"]],
  necromancer: [["骷髏都比你們準時", "骷髅都比你们准时", "My skeletons are more punctual than you"], ["你倒了我會好好利用的", "你倒了我会好好利用的", "If you fall, I'll put you to good use"], ["屍體別亂丟，那是材料", "尸体别乱丢，那是材料", "Don't waste corpses. Those are supplies"]],
  paladin: [["靈氣是免費的，但請心存感激", "灵气是免费的，但请心存感激", "The aura is free. Gratitude is not"], ["我在禱告，不是發呆", "我在祷告，不是发呆", "I'm praying, not zoning out"], ["願聖光原諒你的走位", "愿圣光原谅你的走位", "May the Light forgive your footwork"]],
  barbarian: [["戰術？衝就對了", "战术？冲就对了", "Tactics? Just charge"], ["我喊這麼大聲你們還跟不上", "我喊这么大声你们还跟不上", "I'm this loud and you still can't keep up?"], ["想太多會掉血", "想太多会掉血", "Thinking costs health"]],
  druid: [["我的狼都看不下去了", "我的狼都看不下去了", "Even my wolves can't watch this"], ["別摸熊，牠記仇", "别摸熊，它记仇", "Don't pet the bear. It holds grudges"], ["我變身不是為了可愛", "我变身不是为了可爱", "I don't shapeshift to look cute"]],
  assassin: [["我一直都在，是你們沒發現", "我一直都在，是你们没发现", "I was here all along. You just missed me"], ["陷阱寫了別踩，還是有人踩", "陷阱写了别踩，还是有人踩", "The sign said trap. Someone still stepped in"], ["隱身中，別跟我講話", "隐身中，别跟我讲话", "I'm in stealth. Stop talking to me"]],
  warlock: [["惡魔都比你們好溝通", "恶魔都比你们好沟通", "Demons are easier to work with"], ["代價我付，帳單寄給隊長", "代价我付，账单寄给队长", "I pay the price. The bill goes to the boss"], ["牠們在低語，說你很菜", "它们在低语，说你很菜", "They whisper. They say you're bad at this"]],
};
// 兩個人鬥嘴：第一句，另一個人接第二句
const FIGHT_TALK = [
  [["你剛剛是不是在旁邊看", "你刚刚是不是在旁边看", "Were you just standing there watching?"], ["我在觀察敵情", "我在观察敌情", "I was observing the enemy"]],
  [["那隻是我先看到的", "那只是我先看到的", "I saw that one first"], ["那你倒是打啊", "那你倒是打啊", "Then hit it"]],
  [["幫我擋一下", "帮我挡一下", "Cover me for a sec"], ["我也在找人擋", "我也在找人挡", "I was about to ask you"]],
  [["我這場輸出很高吧", "我这场输出很高吧", "My damage is great this run"], ["你說站著不動那段嗎", "你说站着不动那段吗", "You mean the part where you stood still?"]],
  [["可以不要引那麼多嗎", "可以不要引那么多吗", "Could you stop pulling so many?"], ["是牠們自己喜歡我", "是它们自己喜欢我", "I can't help being popular"]],
  [["等等，我在撿東西", "等等，我在捡东西", "Wait, I'm looting"], ["難怪你都活最久", "难怪你都活最久", "So that's why you always survive"]],
];
const CAMP_TALK = [
  [["換嗎？我有多的戒指", "换吗？我有多的戒指", "Trade? I have a spare ring"], ["你上次也這樣說，是垃圾", "你上次也这样说，是垃圾", "You said that last time. It was junk"]],
  [["你這身裝備哪來的", "你这身装备哪来的", "Where did you get that gear?"], ["打了一百場，你躺了九十場", "打了一百场，你躺了九十场", "A hundred runs. You were down for ninety"]],
  [["昨天差點打贏超級巴爾", "昨天差点打赢超级巴尔", "Almost beat Uber Baal yesterday"], ["差點是差一整條血嗎", "差点是差一整条血吗", "Almost as in one entire health bar?"]],
  [["倉庫又滿了", "仓库又满了", "My stash is full again"], ["你那叫資源回收場", "你那叫资源回收站", "That's not a stash, it's a landfill"]],
  [["今天要打幾層？", "今天要打几层？", "How many tiers today?"], ["打到你叫救命為止", "打到你叫救命为止", "Until you beg to stop"]],
  [["誰拿了我的藥水", "谁拿了我的药水", "Who took my potions?"], ["喝完了，謝謝", "喝完了，谢谢", "Already drank them. Thanks"]],
  [["我覺得我變強了", "我觉得我变强了", "I think I've gotten stronger"], ["那是大家在幫你", "那是大家在帮你", "That's the rest of us carrying you"]],
  [["隊長什麼時候發薪水", "队长什么时候发薪水", "When is payday?"], ["你先把欠的藥水錢還來", "你先把欠的药水钱还来", "Pay back the potions you owe first"]],
];
const SLOTS = { weapon: ["武器", "武器", "weapon"], head: ["頭盔", "头盔", "helmet"], body: ["盔甲", "盔甲", "armor"], gloves: ["手套", "手套", "gloves"], belt: ["腰帶", "腰带", "belt"], boots: ["鞋子", "鞋子", "boots"], amulet: ["項鍊", "项链", "amulet"], ring1: ["戒指", "戒指", "ring"], ring2: ["第二個戒指", "第二个戒指", "second ring"] };
let campReady = true;
const SIZE = 7; // 連自己一場八人
let state = null;

const lang = (api) => (api.lang === "zh-TW" || api.lang === "zh-CN" ? api.lang : "en");
const tr = (api, tw, cn, en) => ({ "zh-TW": tw, "zh-CN": cn, en })[lang(api)];
const className = (api, cls) => CLASSES[cls]?.[lang(api)] || cls;
const cloneName = (api, cls) => className(api, cls) + tr(api, "（分身）", "（分身）", " (Clone)");

function automapItems(api, g) {
  if (!g) return [];
  const items = [];
  if (g.camp) {
    for (const h of g.camp.heroes || []) {
      if (!h || h.view?.destroyed || !Number.isFinite(h.x) || !Number.isFinite(h.y)) continue;
      items.push({ id: h.cls, kind: "camp-hero", name: className(api, h.cls), x: h.x, y: h.y });
    }
    for (const m of crew?.camp?.()?.mercs || []) {
      if (!m || m.bad || !Number.isFinite(m.x) || !Number.isFinite(m.y)) continue;
      items.push({ id: "merc:" + m.cls, kind: "merc", name: "", x: m.x, y: m.y });
    }
    return items;
  }
  const w = g.world;
  if (!w) return items;
  for (const m of crew?.automapMembers?.() || []) {
    items.push({
      id: m.id,
      kind: m.down ? "teammate-down" : "teammate",
      name: m.self ? cloneName(api, m.cls) : (m.name || className(api, m.cls)),
      x: m.x,
      y: m.y,
    });
    if (m.merc && Number.isFinite(m.merc.x) && Number.isFinite(m.merc.y)) {
      items.push({ id: "merc:" + m.id, kind: "merc", name: "", x: m.merc.x, y: m.merc.y });
    }
  }
  const ownMerc = w.merc;
  if (ownMerc?.standing) {
    const mx = ownMerc.player?.x ?? ownMerc.x;
    const my = ownMerc.player?.y ?? ownMerc.y;
    if (Number.isFinite(mx) && Number.isFinite(my)) {
      items.push({ id: "merc:player", kind: "merc", name: "", x: mx, y: my });
    }
  }
  return items;
}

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
// 抱怨裝備：身上真的有空格就照實說缺什麼，沒有才說一般的
function gearLines(cls) {
  const empty = crew.bare?.(cls) || [];
  if (!empty.length) return LINES.gear;
  const slot = SLOTS[pickOne(empty)];
  return LINES.bare.map((line) => line.map((x, i) => x.replace("{slot}", slot[i]).replace("{n}", empty.length)));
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
  } else { const dice = Math.random(); speak(api, who[0], dice < 0.3 ? gearLines(who[0]) : dice < 0.5 && CLASS_LINES[who[0]] ? CLASS_LINES[who[0]] : LINES.camp); }
}
// 依戰況反應；沒事發生時偶爾閒聊
function fightTalk(ctx, api) {
  const up = standing(), s = state.seen;
  if (!up.length) return;
  const other = (cls) => pickOne(up.filter((c) => c !== cls).length ? up.filter((c) => c !== cls) : up);
  for (const m of state.last) {
    const was = s[m.cls] || (s[m.cls] = { level: m.level, down: m.down !== null, hurt: false });
    if (m.down !== null && !was.down) { // 倒地的先嘴硬，旁邊的人再吐槽
      if (!speak(api, m.cls, LINES.down, { force: true })) speak(api, other(m.cls), LINES.friendDown, { force: true });
      else if (up.length && Math.random() < 0.7) talk.reply = { cls: other(m.cls), line: pickOne(LINES.friendDown), at: Date.now() + 2500 };
    }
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
  if (!banter(api)) return;
  const cls = pickOne(up), me = state.last.find((m) => m.cls === cls), small = state.pick?.mode === "training" && me?.level < 60, dice = Math.random();
  if (small && dice < 0.6) return void speak(api, cls, LINES.small);
  if (up.length > 1 && dice < 0.35) { const pair = pickOne(FIGHT_TALK); if (speak(api, cls, [pair[0]])) talk.reply = { cls: other(cls), line: pair[1], at: Date.now() + 2800 }; return; }
  speak(api, cls, dice < 0.5 ? gearLines(cls) : dice < 0.7 && CLASS_LINES[cls] ? CLASS_LINES[cls] : LINES.idle);
}

// 每名隊友的戰鬥設定；沒選過就是智慧
const STANCE_WORDS = {
  smart: { word: ["智慧", "智慧", "Smart"], hint: ["智慧：看情況自動決定。打得贏就衝，血少、剛倒過或等級太低就退回你身邊", "智慧：看情况自动决定。打得赢就冲，血少、刚倒过或等级太低就退回你身边", "Smart: fights when it is safe, falls back to you when hurt, just revived or too low level"] },
  aggressive: { word: ["好戰", "好战", "Attack"], hint: ["好戰：自己跑出去打怪，快倒了才退", "好战：自己跑出去打怪，快倒了才退", "Attack: runs ahead to fight and only backs off when nearly down"] },
  defensive: { word: ["防禦", "防御", "Guard"], hint: ["防禦：待在你旁邊躲怪物，近戰職業會很少出手", "防御：待在你旁边躲怪物，近战职业会很少出手", "Guard: stays beside you and avoids monsters. Melee classes will rarely attack"] },
};
const nextStance = (v) => { const all = Object.keys(STANCE_WORDS); return all[(all.indexOf(v || "smart") + 1) % all.length]; };

function readPick(api) {
  const p = api.storage.get("pick", null) || {};
  return {
    members: Array.from({ length: SIZE }, (_, i) => typeof p.members?.[i] === "string" ? p.members[i] : i < 3 ? "random" : "none"),
    mode: p.mode === "training" ? "training" : "normal",
    skills: p.skills === "focused" ? "focused" : "balanced",
    merc: p.merc !== false,
    stance: Object.fromEntries(Object.entries(p.stance || {}).filter(([cls, v]) => CLASSES[cls] && STANCE_WORDS[v])),
  };
}
const memberKey = (x) => x.self ? "self" : x.cls;
const available = (api, mode) => crew.roster({ includeFresh: mode === "training", includeSelf: true });

function choose(list, members) {
  const out = [], left = list.slice();
  const take = (i) => { if (i >= 0) out.push(left.splice(i, 1)[0]); };
  for (const m of members) if (m !== "random" && m !== "none") take(left.findIndex((x) => memberKey(x) === m));
  for (const m of members) if (m === "random") { const choices = left.filter((x) => !x.self); if (choices.length) take(left.indexOf(choices[Math.floor(Math.random() * choices.length)])); }
  return out.slice(0, SIZE);
}
// 營地左上角顯示已邀請的隊友（隨機的要進場才知道是誰，不顯示）
let campFaceSig = "";
function showInvited(api, fresh) {
  if (!crew || !api) return;
  const p = readPick(api);
  const g = api.game?.raw?.();
  if (!fresh) {
    const heroLv = g?.level ?? g?.world?.player?.level ?? 1;
    const sig = JSON.stringify([p.mode, p.members.filter((m) => m !== "random"), heroLv, g?.kit?.id || ""]);
    if (sig === campFaceSig) return;
  }
  const list = choose(available(api, p.mode), p.members.filter((m) => m !== "random"));
  const heroLv = g?.level ?? g?.world?.player?.level ?? 1;
  campFaceSig = JSON.stringify([p.mode, p.members.filter((m) => m !== "random"), heroLv, g?.kit?.id || ""]);
  const shown = crew.campFaces(list.map((x) => ({ cls: x.cls, name: className(api, x.cls), level: x.level })), fresh);
  api.ui?.setBannerLeft?.(shown > 0 ? 64 : 0); // 營地左上角有隊友頭像時讓開按鈕與文字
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
  const panel = api?.game?.raw?.()?.hud?.d2, el = panel?.partyButton;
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
function hold(api) { const g = api?.game?.raw?.(); if (g?.state === "playing") { g.state = "paused"; held = { g, world: g.world }; } }
function release() { const h = held; held = null; if (h && h.g.state === "paused" && h.g.world === h.world) h.g.state = "playing"; }

// 原版《暗黑破壞神 2》樣式的隊伍畫面：左側石板，一人一列，按一下邀請或離開，馬上生效。
// 圖和字型用玩家自己電腦裡、遊戲已經載入的那一份；缺素材時回 false，改開下面的一般選單。
let screen = null;
function openScreen(api, openMerc) {
  if (typeof partyPanel !== "object") return false;
  const g = api?.game?.raw?.();
  if (!g || !crew) return false;
  const inFight = !g.camp;
  if (screen?.isOpen()) { screen.close(); release(); return true; }
  const write = (change) => { const p = readPick(api); change(p); api.storage.set("pick", { members: tidy(p.members), mode: p.mode, skills: p.skills, merc: p.merc, stance: p.stance }); screen.update(model()); };
  const parts = (p) => ({ named: p.members.filter((m) => m !== "random" && m !== "none" && m !== g.kit?.id), dice: p.members.filter((m) => m === "random").length });
  const fill = (named, dice) => [...named, ...Array(Math.max(0, Math.min(SIZE - named.length, dice))).fill("random")].concat(Array(SIZE).fill("none")).slice(0, SIZE);
  const drawn = new Map(), portrait = (cls) => { if (!drawn.has(cls)) drawn.set(cls, crew.face?.(cls) || null); return drawn.get(cls); }; // 開一次畫面只截一次圖
  const model = () => {
    const p = readPick(api), { named, dice } = parts(p), live = new Map((crew.status()?.members || []).map((m) => [memberKey(m), m]));
    const rows = crew.roster({ includeFresh: true }).map((x) => {
      const now = live.get(memberKey(x)), usable = !x.fresh || p.mode === "training";
      const stance = STANCE_WORDS[p.stance[x.cls] || "smart"];
      return { cls: x.cls, stance: now || usable ? { word: tr(api, ...stance.word), hint: tr(api, ...stance.hint) } : null, face: portrait(x.cls), name: className(api, x.cls), level: now?.level ?? x.level, merc: !!x.merc, state: named.includes(x.cls) ? "in" : usable ? "out" : "fresh",
        status: now ? (now.down !== null ? tr(api, "倒地", "倒地", "Down") : tr(api, "出戰中", "出战中", "Active")) : !usable ? tr(api, "限代練", "限代练", "Training only") : null };
    });
    const selfLive = live.get("self"), stance = STANCE_WORDS[p.stance[g.kit?.id] || "smart"];
    return { title: tr(api, "隊伍", "队伍", "Party"), self: { face: portrait(g.kit?.id), name: className(api, g.kit?.id), level: g.level ?? g.world?.player?.level ?? 1, cls: g.kit?.id, state: named.includes("self") ? "in" : "out", stance: { word: tr(api, ...stance.word), hint: tr(api, ...stance.hint) }, status: selfLive ? (selfLive.down !== null ? tr(api, "分身倒地", "分身倒地", "Clone down") : tr(api, "分身出戰中", "分身出战中", "Clone active")) : null }, rows, dice, mode: p.mode, skills: p.skills, merc: p.merc, inFight, mapSize: named.length + dice,
      note: inFight ? tr(api, "換人下一場生效，戰鬥設定馬上生效", "换人下一场生效，战斗设定马上生效", "Members: next run. Tactics: right away") : "" };
  };
  screen = partyPanel.create({ game: g, document: api.game.document, lang: lang(api), tr: (tw, cn, en) => tr(api, tw, cn, en) });
  hold(api);
  const opened = screen.open(model(), {
    toggle: (cls) => write((p) => { const { named, dice } = parts(p); p.members = named.includes(cls) ? fill(named.filter((x) => x !== cls), dice) : named.length < SIZE ? fill([...named, cls], dice) : p.members; }),
    stance: (cls) => { write((p) => { p.stance = { ...p.stance, [cls]: nextStance(p.stance[cls]) }; }); crew.setStances(readPick(api).stance); },
    random: () => write((p) => { const { named, dice } = parts(p); p.members = fill(named, dice + 1 > SIZE - named.length ? 0 : dice + 1); }),
    all: () => write((p) => { p.members = fill(available(api, p.mode).sort((a, b) => Number(!!a.self) - Number(!!b.self)).map(memberKey).slice(0, SIZE), 0); }),
    none: () => write((p) => { p.members = fill([], 0); }),
    setMode: (v) => write((p) => { p.mode = v; const ok = new Set(available(api, v).map(memberKey)), { named, dice } = parts(p); p.members = fill(named.filter((x) => ok.has(x)), dice); }),
    setSkills: (v) => write((p) => { p.skills = v; }),
    setMerc: (v) => write((p) => { p.merc = !!v; }),
    mercenaryScreen: () => { screen.close(); release(); openMerc?.(); },
    close: () => release(),
  });
  if (!opened) release();
  return opened;
}

function openMenu(api, openMerc) {
  const g = api?.game?.raw?.();
  if (!crew || (g?.state !== "playing" && !g?.camp)) return;
  if (openScreen(api, openMerc)) return;
  const inFight = !g.camp;
  hold(api);
  const pick = readPick(api);
  const everyone = crew.roster({ includeFresh: true });
  const option = (x) => [x.cls, `${className(api, x.cls)}　Lv.${x.level}${x.fresh ? tr(api, "（新角色，限代練）", "（新角色，限代练）", " (new, training only)") : x.merc ? tr(api, "　有傭兵", "　有佣兵", " + mercenary") : ""}`];
  const members = [["random", tr(api, "隨機", "随机", "Random")], ...everyone.map(option), ["self", className(api, g?.kit?.id) + tr(api, "（目前職業）", "（当前职业）", " (current class)")], ["none", tr(api, "不帶", "不带", "Empty")]];
  const ready = everyone.filter((x) => !x.fresh).length;
  const note = tr(api, `最多帶七名隊友，連你一場八人。練過的角色有 ${ready} 個。`, `最多带七名队友，连你一场八人。练过的角色有 ${ready} 个。`, `Bring up to seven teammates for a party of eight. You have ${ready} other character(s) ready.`)
    + (ready < everyone.length ? tr(api, "\n選「代練」可以帶還沒練過的職業，從 1 級開始升級。", "\n选“代练”可以带还没练过的职业，从 1 级开始升级。", "\nTraining mode can also bring new classes from level 1.") : "");
  const opened = api.ui.openForm({
    title: tr(api, "隊伍", "队伍", "Party"),
    note: note + (inFight ? tr(api, "\n換人下一場生效，戰鬥設定馬上生效。", "\n换人下一场生效，战斗设定马上生效。", "\nMembers change from the next run. Tactics change right away.") : ""),
    fields: [
      ...pick.members.map((value, i) => ({ key: "m" + i, label: tr(api, `隊友 ${i + 1}`, `队友 ${i + 1}`, `Teammate ${i + 1}`), options: members, value: members.some(([v]) => v === value) ? value : "random" })),
      { key: "mode", label: tr(api, "模式", "模式", "Mode"), value: pick.mode, options: [["normal", tr(api, "一般（隊友得一半經驗）", "一般（队友得一半经验）", "Normal (half experience)")], ["training", tr(api, "代練（隊友得全部經驗）", "代练（队友得全部经验）", "Training (full experience)")]] },
      { key: "skills", label: tr(api, "升級選技能", "升级选技能", "Skill picks"), value: pick.skills, options: [["balanced", tr(api, "均衡", "均衡", "Balanced")], ["focused", tr(api, "專精主力技能", "专精主力技能", "Focus main skill")]] },
      { key: "stance", label: tr(api, "戰鬥設定", "战斗设定", "Tactics"), value: "keep", options: [["keep", tr(api, "維持各隊友目前的設定", "维持各队友目前的设定", "Keep each teammate's setting")], ...Object.entries(STANCE_WORDS).map(([v, x]) => [v, tr(api, `全部${x.word[0]}`, `全部${x.word[1]}`, `All: ${x.word[2]}`)])] },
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
    if (id === "full") { const list = available(api, v.mode).sort((a, b) => Number(!!a.self) - Number(!!b.self)); for (let i = 0; i < SIZE; i++) form.set("m" + i, list[i] ? memberKey(list[i]) : "none"); return true; }
    if (id === "reroll") {
      // 維持目前人數，重新抽一批人
      const count = slots.filter((m) => m !== "none").length || 3, list = choose(available(api, v.mode), Array(count).fill("random"));
      for (let i = 0; i < SIZE; i++) form.set("m" + i, list[i]?.cls || "none");
      return true;
    }
    release();
    if (id === "merc") { openMerc(); return false; }
    if (id !== "go") return false;
    const stance = STANCE_WORDS[v.stance] ? Object.fromEntries(Object.keys(CLASSES).map((c) => [c, v.stance])) : pick.stance;
    api.storage.set("pick", { members: tidy(slots), mode: v.mode, skills: v.skills, merc: v.merc === "yes", stance });
    crew.setStances(stance);
    return false;
  });
  if (!opened) release();
}

function render(api, liveMembers = undefined) {
  const members = liveMembers !== undefined ? liveMembers : (crew?.status?.()?.members || null);
  api?.ui?.setBannerLeft?.(members ? 64 : 0); // 左上角有隊友頭像時讓開
  if (state && members) state.last = members;
  if (!state) return api?.ui?.setBanner?.([]);
  // 平常看左上角的頭像就好；只有需要說明時，或玩家想看文字時才顯示
  if (!api.settings.get("showBanner")) return api.ui.setBanner(state.note ? [state.note] : []);
  const lines = [tr(api, "隊伍", "队伍", "Party") + (state.pick.mode === "training" ? tr(api, "｜代練", "｜代练", " | Training") : "")];
  if (state.note) lines.push(state.note);
  for (const m of members || state.last || []) {
    const hp = m.maxLife > 0 ? Math.max(0, Math.round(m.life / m.maxLife * 100)) : 0;
    const up = m.level - (state.levels[memberKey(m)] ?? m.level);
    lines.push(`${className(api, m.cls)} Lv.${m.level}${up > 0 ? `（+${up}）` : ""}　` + (m.down !== null ? tr(api, `倒地，${m.down} 秒後復活`, `倒地，${m.down} 秒后复活`, `down, back in ${m.down}s`) : `${hp}%`));
  }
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
  const result = await crew.assemble(team.map((x) => ({ cls: x.cls, self: !!x.self, name: className(api, x.cls), fresh: x.fresh })), {
    xpShare: pick.mode === "training" ? 1 : api.settings.get("normalXpShare"),
    skills: pick.skills,
    merc: pick.merc,
    stance: readPick(api).stance,
    rewards: api.settings.get("partyRewards") !== false,
    freeMercs: api.settings.get("freeMercs") !== false,
    reviveSec: api.settings.get("reviveSec"),
    damageTaken: api.settings.get("teammateDamageTaken"),
  });
  if (state !== mine) return;
  mine.note = "";
  if (!result.ok) { mine.note = result.reason || tr(api, "隊友無法出場", "队友无法出场", "Teammates could not join"); api.log.warn(mine.note); return; }
  for (const x of team) mine.levels[memberKey(x)] = x.level;
  talk.at = 0; talk.idleAt = Date.now() + 6000;
  speak(api, pickOne(result.members), LINES.start, { force: true });
  api.log.info(tr(api, `隊伍集合完成：${result.members.map((c) => className(api, c)).join("、")}`, `队伍集合完成：${result.members.map((c) => className(api, c)).join("、")}`, `Party ready: ${result.members.map((c) => className(api, c)).join(", ")}`));
}

export default {
  onLoad(api) {
    state = null; campFaceSig = ""; crew = actorsLib.createActors(api.game, (level, msg) => (api.log[level] || api.log.error)(msg));
    automap = typeof partyAutomapLib === "object" ? partyAutomapLib.createOverlay(api.game, {
      isEnabled: () => api.settings.get("automapParty") !== false,
      getItems: (g) => automapItems(api, g),
    }) : null;
    automap?.ensureHook();
    hookButton(api);
    api.onCleanup(() => { automap?.destroy(); automap = null; screen?.close(); screen = null; release(); unhookButton(); crew?.dismiss?.(); crew?.leadMerc?.(false); crew?.campFaces?.(null); crew?.stopCamp?.(); campFaceSig = ""; api?.ui?.setBannerLeft?.(0); api?.ui?.setBanner?.([]); });
  },
  onCamp(_ctx, api) {
    if (!crew) return;
    hookButton(api);
    campReady = !api.settings.get("campWalk") || crew.startCamp();
    talk.reply = null; talk.idleAt = Date.now() + 4000;
    campFaceSig = "";
    showInvited(api, true);
    automap?.refresh(true);
  },
  onWorldStart(ctx, api) {
    if (!ctx.inRun || !crew) return;
    hookButton(api);
    if (screen?.isOpen()) { screen.close(); release(); } // 開著畫面時自動戰鬥進場：不可留著擋住操作
    crew.leadMerc(api.settings.get("freeMercs") !== false); // 自己的傭兵：沒帶隊友也一樣獨立行動
    toughen(api, 0); // 上一場可能有隊友、這一場沒有：直接重刷不經過營地，一定要先還原
    state = { worldId: ctx.worldId, pick: readPick(api), levels: {}, seen: {}, note: "", last: null };
    automap?.refresh(true);
    return gather(api);
  },
  onTick(_dt, ctx, api) {
    if (!state || !crew) return;
    // 換幕、開角色畫面、巴爾之後接續下一難度都還是同一局：保留怪物倍率與隊伍狀態
    if (!ctx.inRun && ctx.worldId === state.worldId && ["travel", "character", "town", "loading", "dead"].includes(ctx.state)) return;
    if (!ctx.inRun) { toughen(api, 0); render(api, null); automap?.clear(); state = null; talk.reply = null; return; }
    const showText = !!api.settings.get("showBanner");
    const members = showText || state.last === null || api.settings.get("chat") !== "off"
      ? (crew.status()?.members || null)
      : null;
    const count = members ? members.length : (crew.count?.() ?? crew.status()?.members.length ?? 0);
    toughen(api, count);
    if (members !== null) render(api, members);
    else api?.ui?.setBannerLeft?.(count > 0 ? 64 : 0);
    automap?.refresh(false);
    if (state.last) fightTalk(ctx, api);
  },
  diagnostics: () => { const camp = crew?.status() ? null : crew?.camp?.(); const base = crew?.report() || (camp ? { camp } : null); const am = automap?.report?.(); return base ? (am ? { ...base, automap: am } : base) : (am?.active ? { automap: am } : null); },
  onCampEnd(_ctx, api) { automap?.clear(); crew?.stopCamp?.(); crew?.campFaces?.(null); campFaceSig = ""; api?.ui?.setBannerLeft?.(0); },
  onCampTick(ctx, api) {
    if (!crew) return;
    if (!campReady) campReady = crew.startCamp(); // 其他角色的外觀還沒載入完時再試
    showInvited(api);
    automap?.refresh(false);
    campTalk(ctx, api);
  },
  onUnload(api) { automap?.destroy(); automap = null; api.run.setEnemyScale(null); api.run.setSpawnScale(null); toughen.mates = undefined; state = null; },
};
