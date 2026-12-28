// 角色畫面右側巔峰面板（320×432，與原版背包完全同尺寸同位置，使用原版石板、凹陷格、點陣字與按鈕）。
// 角色鍵（C）固定顯示這個面板，背包鍵（I）固定顯示原版背包，畫面上沒有互相切換的按鈕。
// 只在 #inventory-panel 內視覺蓋住，不移除任何背包 DOM（自動戰鬥／穿裝／整備與鼠標拿物品完全不受影響）。
// 缺圖時自動退回原版背包，不硬畫假圖。
const paragonCharPanel = (() => {
  const W = 320, H = 432;
  const STYLE_ID = "d2-paragon-char-style";
  const BLOCK_CLASSES = ["trading", "stashing", "stash-only", "forging", "merc", "inspecting", "charms"];
  // 版面（單位為原版 320×432 畫面的像素）。凹陷格的框線上 3、下 3，文字一律放在扣掉框線的內側。
  const TOP = 99, ATTR_STEP = 62, NODE_STEP = 55, TAB_STEP = 55;
  const inner = b => [b.x + 3, b.y + 3, b.w - 6, b.h - 6];
  const BOX = {
    title: { x: 10, y: 7, w: 300, h: 23 },
    level: { x: 10, y: 32, w: 56, h: 38 },
    xp: { x: 70, y: 32, w: 148, h: 38 },
    points: { x: 222, y: 32, w: 88, h: 38 },
    auto: { x: 10, y: 73, w: 300, h: 21 },
    hint: { x: 10, y: 349, w: 216, h: 24 }
  };
  const attrBoxes = i => {
    const y = TOP + i * ATTR_STEP;
    return { icon: { x: 10, y, w: 26, h: 26 }, name: { x: 39, y: y + 2, w: 187, h: 22 }, value: { x: 10, y: y + 29, w: 104, h: 22 }, count: { x: 117, y: y + 29, w: 47, h: 22 } };
  };
  const nodeBox = i => ({ x: 10, y: TOP + i * NODE_STEP, w: 216, h: 52 });
  const BASE_BOXES = [BOX.title, BOX.level, BOX.xp, BOX.points, BOX.auto, { type: "close", x: 18, y: 385 }];
  const ATTR_ROW_BOXES = [0, 1, 2, 3].flatMap(i => Object.values(attrBoxes(i))).concat([BOX.hint]);
  const NODE_ROW_BOXES = [0, 1, 2, 3, 4].map(nodeBox);
  const CSS = paragonD2.BASE_CSS + `
.pgc-root{position:absolute;inset:0;width:${W}px;height:${H}px;z-index:6;pointer-events:auto;background:#0b0907 no-repeat 0 0 / 100% 100%;overflow:hidden}
.pgc-root.hidden{display:none!important}
.pgc-picker{position:absolute;left:10px;top:${TOP}px;width:216px;height:274px;z-index:3;display:flex;flex-direction:column;gap:3px;padding:4px;background:#0c0a08;border-top:1px solid #96875c;border-left:1px solid #96875c;border-right:1px solid #3c3c3c;border-bottom:1px solid #3c3c3c}
.pgc-picker-list{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;display:flex;flex-direction:column;gap:2px;padding-right:2px}
.pgc-picker-list::-webkit-scrollbar{width:6px}
.pgc-picker-list::-webkit-scrollbar-track{background:#090705}
.pgc-picker-list::-webkit-scrollbar-thumb{background:#5a4c2a;border:1px solid #2b2214}
.pgc-pick-grp{padding:2px 2px 1px;display:flex;align-items:center}
.pgc-root .pgc-pick-row{all:unset;box-sizing:border-box;width:100%;min-height:30px;display:grid;grid-template-columns:24px 1fr;gap:4px;align-items:center;padding:2px 4px;cursor:pointer;background:#110e0b;border-top:1px solid #3a3222;border-left:1px solid #3a3222;border-right:1px solid #6b5a35;border-bottom:1px solid #6b5a35}
.pgc-root .pgc-pick-row:hover:not([disabled]){background:#241e14}
.pgc-root .pgc-pick-row.cur{background:#2d2415;border-color:#c7b377}
.pgc-root .pgc-pick-row[disabled]{opacity:.4;cursor:default;pointer-events:none}
.pgc-pick-ico{width:22px;height:22px;border:1px solid #6b5a35;background-color:#080604}
.pgc-pick-foot{display:flex;justify-content:flex-end;gap:4px;height:24px;flex:none;position:relative}
.pgc-pick-foot .pgd2-stone-btn{position:relative;left:auto!important;top:auto!important;height:24px;flex:1}
.pgc-under99{position:absolute;left:10px;top:${TOP}px;width:216px;height:274px;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:12px;text-align:center}
.pgc-slot-row{position:absolute;left:10px;width:216px;height:52px}
.pgc-root .pgc-slot-hit{all:unset;box-sizing:border-box;position:absolute;left:0;top:0;width:158px;height:52px;cursor:pointer;display:block}
.pgc-root .pgc-slot-hit[disabled]{cursor:default;opacity:1!important}
.pgc-root .pgc-slot-hit:hover:not([disabled]){background:rgba(255,235,180,.06)}
`;

  function create(doc) {
    let game = null, invPanel = null, charScreen = null, root = null;
    let assets = null, loading = false, artFailed = false, styleEl = null;
    let mode = "bag", tab = 0, picking = -1, model = null, callbacks = null;
    let observer = null, bodyObserver = null, stops = [], refs = null;
    let slabAttrUrl = "", slabNodeUrl = "", tabUrl = "";
    const view = doc?.defaultView;

    function ensureStyle() {
      if (styleEl && styleEl.parentNode) return;
      const old = doc.getElementById?.(STYLE_ID);
      if (old) { styleEl = old; return; }
      styleEl = doc.createElement("style");
      styleEl.id = STYLE_ID;
      styleEl.textContent = CSS;
      (doc.head || doc.documentElement || doc.body)?.append?.(styleEl);
    }
    function clearStops() { for (const fn of stops) try { fn(); } catch {} stops = []; }
    function isCharBlocked() {
      if (!charScreen) return true;
      if (charScreen.classList?.contains("hidden")) return true;
      for (const cls of BLOCK_CLASSES) if (charScreen.classList?.contains(cls)) return true;
      if (doc.body?.classList?.contains("holding")) return true;
      // 窄視窗／直式：當玩家切到屬性或天賦分頁時不遮擋
      const isPortrait = doc.documentElement?.classList?.contains("portrait");
      const dataTab = charScreen.getAttribute?.("data-tab") || "";
      if (isPortrait && (dataTab === "stats" || dataTab === "tree")) return true;
      return false;
    }
    function syncVisibility() {
      const blocked = isCharBlocked();
      const showParagon = Boolean(root && assets?.ok && !artFailed && mode === "paragon" && !blocked);
      if (root) {
        root.classList?.toggle?.("hidden", !showParagon);
        if (!showParagon && game) paragonD2.hideHover(game);
      }
    }
    function setText(el, text, font, color, maxW) { paragonD2.setText(el, doc, game, text, font, color, maxW); }
    function makeEl(tag, cls, rect, parent) {
      const e = doc.createElement(tag);
      if (cls) e.className = cls;
      if (rect) Object.assign(e.style, { left: `${rect[0]}px`, top: `${rect[1]}px`, width: `${rect[2]}px`, height: `${rect[3]}px` });
      parent?.append(e);
      return e;
    }
    function build() {
      if (!root || !assets?.ok || !model) return;
      clearStops();
      paragonD2.applyVars(root, assets);
      slabAttrUrl = paragonD2.composeSlab(doc, assets.imgs, W, H, BASE_BOXES.concat(ATTR_ROW_BOXES), "char-attr");
      slabNodeUrl = paragonD2.composeSlab(doc, assets.imgs, W, H, BASE_BOXES.concat(NODE_ROW_BOXES), "char-node");
      tabUrl = paragonD2.tabCssUrl(doc, assets.imgs, 78, 53);
      root.replaceChildren();
      const r = refs = { tabs: [], rows: [], slots: [] };
      const t = model.text;

      r.title = makeEl("div", "pgd2-abs pgd2-center", inner(BOX.title), root);
      const half = (b, at) => { const [x, y, w, h] = inner(b), top = Math.floor(h / 2); return at ? [x, y + top, w, h - top] : [x, y, w, top]; };
      r.lvLbl = makeEl("div", "pgd2-abs pgd2-center", half(BOX.level, 0), root);
      r.lvVal = makeEl("div", "pgd2-abs pgd2-center", half(BOX.level, 1), root);
      r.xpPct = makeEl("div", "pgd2-abs pgd2-center", half(BOX.xp, 0), root);
      const bar = paragonD2.makeBlueBar(doc, BOX.xp.x + 6, BOX.xp.y + 20, BOX.xp.w - 12, 12);
      r.xpFill = bar.fill;
      root.append(bar.wrap);
      r.xpWrap = bar.wrap;
      paragonD2.bindHover(r.xpWrap, game, () => {
        const cur = model;
        if (!cur) return null;
        return cur.under99 ? [{ text: cur.text?.under99 || "", color: "grey" }] : [{ text: cur.progress, color: "white" }];
      });
      r.ptsLbl = makeEl("div", "pgd2-abs pgd2-center", half(BOX.points, 0), root);
      r.ptsVal = makeEl("div", "pgd2-abs pgd2-center", half(BOX.points, 1), root);
      r.auto = makeEl("div", "pgd2-abs pgd2-center", inner(BOX.auto), root);

      // 右側五個石頭分頁（仿 skilltabs-pal.png，x=232, w=78）
      for (let i = 0; i < 5; i++) {
        const tb = makeEl("button", "pgd2-tab", [232, TOP + i * TAB_STEP, 78, 53], root);
        tb.type = "button";
        tb.dataset.paragonFocus = `char:tab:${i}`;
        if (tabUrl) tb.style.backgroundImage = `url("${tabUrl}")`;
        const lbl = makeEl("div", "pgd2-center", [0, 0, 72, 18], tb);
        lbl.style.position = "relative";
        const badge = makeEl("div", "pgd2-center", [0, 0, 72, 15], tb);
        badge.style.position = "relative";
        tb.addEventListener("click", () => {
          if (tab === i && picking < 0) return;
          tab = i; picking = -1;
          draw();
        });
        r.tabs.push({ el: tb, lbl, badge });
      }

      // 四列屬性區
      r.attrArea = makeEl("div", "pgd2-abs", [0, 0, 230, 380], root);
      for (let i = 0; i < 4; i++) {
        const at = attrBoxes(i), by = at.value.y - 1;
        const ico = makeEl("div", "pgd2-ico", [at.icon.x + 3, at.icon.y + 3, 20, 20], r.attrArea);
        const [nx, ny, nw, nh] = inner(at.name);
        const name = makeEl("div", "pgd2-abs pgd2-left", [nx + 3, ny, nw - 3, nh], r.attrArea);
        const val = makeEl("div", "pgd2-abs pgd2-center", inner(at.value), r.attrArea);
        const cnt = makeEl("div", "pgd2-abs pgd2-center", inner(at.count), r.attrArea);
        const minus = paragonD2.makeMinusBtn(doc, assets, [172, by, 24, 24], `char:minus:${i}`, "", n => callbacks?.change?.(tab, i, -n), () => !!root, view);
        const plus = paragonD2.makePlusBtn(doc, assets, [201, by, 24, 24], `char:plus:${i}`, "", n => callbacks?.change?.(tab, i, n), () => !!root, view);
        stops.push(minus.stop, plus.stop);
        r.attrArea.append(minus.el, plus.el);
        const rowRef = { ico, name, val, cnt, minus: minus.el, plus: plus.el };
        paragonD2.bindHover(name, game, () => {
          const row = model?.columns?.[tab]?.rows?.[i];
          if (!row) return null;
          const lines = [{ text: `${row.name}: ${row.value}`, color: row.points ? "blue" : "white" }, { text: row.count, color: "grey" }];
          if (row.hint) lines.push({ text: row.hint, color: "grey" });
          return lines;
        });
        r.rows.push(rowRef);
      }
      r.hintBox = makeEl("div", "pgd2-abs pgd2-center", inner(BOX.hint), r.attrArea);

      // 五格傳奇節點區
      r.nodeArea = makeEl("div", "pgd2-abs", [0, 0, 230, 380], root);
      for (let i = 0; i < 5; i++) {
        const row = makeEl("div", "pgc-slot-row", [10, TOP + i * NODE_STEP, 216, 52], r.nodeArea);
        const hit = makeEl("button", "pgc-slot-hit", [0, 0, 158, 52], row);
        hit.type = "button";
        hit.dataset.paragonFocus = `char:slot:${i}`;
        const ico = makeEl("div", "pgd2-ico", [6, 11, 30, 30], hit);
        const badge = makeEl("div", "pgd2-rank-badge", undefined, ico);
        const name = makeEl("div", "pgd2-abs pgd2-left", [41, 7, 115, 18], hit);
        const info = makeEl("div", "pgd2-abs pgd2-left", [41, 27, 115, 18], hit);
        const minus = paragonD2.makeMinusBtn(doc, assets, [161, 15, 22, 22], `char:nminus:${i}`, "", n => callbacks?.rank?.(i, -n), () => !!root, view);
        const plus = paragonD2.makePlusBtn(doc, assets, [187, 15, 22, 22], `char:nplus:${i}`, "", n => callbacks?.rank?.(i, n), () => !!root, view);
        stops.push(minus.stop, plus.stop);
        row.append(minus.el, plus.el);
        hit.addEventListener("click", () => {
          if (hit.disabled || model?.readonly || model?.under99) return;
          picking = i;
          draw();
        });
        paragonD2.bindHover(hit, game, () => {
          const n = model?.nodes?.[i];
          if (!n) return null;
          if (n.state === "locked") return [{ text: n.info, color: "grey" }];
          if (n.state === "empty") return [{ text: n.name, color: "green" }, { text: t.pick, color: "grey" }];
          const lines = [{ text: n.name, color: paragonD2.CAT_TEXT_COLOR[n.cat] || "gold" }];
          if (n.rank > 0) lines.push({ text: n.info, color: "white" });
          else lines.push({ text: n.info, color: "grey" });
          if (n.nextInfo) lines.push({ text: n.nextInfo, color: "blue" });
          if (!model.readonly) lines.push({ text: t.pick, color: "grey" });
          return lines;
        });
        r.slots.push({ row, hit, ico, badge, name, info, minus: minus.el, plus: plus.el });
      }

      // 節點選擇清單（同面板內）
      r.picker = makeEl("div", "pgc-picker", undefined, root);
      r.picker.style.display = "none";
      r.pickerList = makeEl("div", "pgc-picker-list", undefined, r.picker);
      r.pickerFoot = makeEl("div", "pgc-pick-foot", undefined, r.picker);

      // 未滿 99 級提示
      r.under99 = makeEl("div", "pgc-under99", undefined, root);
      r.under99.style.display = "none";
      r.under99Title = makeEl("div", "pgd2-center", [0, 0, 196, 24], r.under99);
      r.under99Title.style.position = "relative";
      r.under99Sub = makeEl("div", "pgd2-center", [0, 0, 196, 20], r.under99);
      r.under99Sub.style.position = "relative";

      // 底部動作列：關閉（同原版背包 Nw=[18,385,32,32]）、自動分配、展開
      r.closeBtn = paragonD2.makeCloseBtn(doc, game, assets, [18, 385, 32, 32], "char:close", t.close, () => {
        callbacks?.closeCharacter?.();
      });
      r.avgBtn = paragonD2.makeStoneBtn(doc, game, assets, [58, 386, 122, 30], t.average, () => callbacks?.average?.(), { id: "char:avg", font: "font8", color: "white" });
      r.expBtn = paragonD2.makeStoneBtn(doc, game, assets, [186, 386, 124, 30], t.expand || "展開", () => callbacks?.expand?.(), { id: "char:expand", font: "font8", color: "gold" });
      root.append(r.closeBtn, r.avgBtn, r.expBtn);
    }
    function renderPicker() {
      const r = refs, m = model, t = m.text;
      if (picking < 0 || m.readonly || m.under99) {
        r.picker.style.display = "none";
        return;
      }
      r.picker.style.display = "flex";
      const cur = m.nodes[picking]?.id || null;
      r.pickerList.replaceChildren();
      for (const cat of (m.categories || ["off", "def", "uti", "spec"])) {
        const items = (m.choices || []).filter(c => (c.cat || "spec") === cat);
        if (!items.length) continue;
        const gh = makeEl("div", "pgc-pick-grp", undefined, r.pickerList);
        setText(gh, m.catNames?.[cat] || cat, "font8", paragonD2.CAT_TEXT_COLOR[cat] || "gold", 190);
        for (const n of items) {
          const used = n.used && n.id !== cur;
          const b = doc.createElement("button");
          b.type = "button";
          b.className = "pgc-pick-row" + (n.id === cur ? " cur" : "");
          b.dataset.paragonFocus = `char:pick:${n.id}`;
          b.disabled = used;
          const ico = makeEl("div", "pgc-pick-ico", undefined, b);
          paragonD2.applySkillIcon(ico, n.icon, 20);
          const info = doc.createElement("div");
          info.style.minWidth = "0";
          const nm = doc.createElement("div");
          setText(nm, n.name, "font8", paragonD2.CAT_TEXT_COLOR[cat] || "gold", 162);
          const lo = doc.createElement("div");
          setText(lo, n.low, "font8", "white", 162);
          info.append(nm, lo);
          b.append(info);
          b.addEventListener("click", () => {
            const slot = picking;
            picking = -1;
            callbacks?.pick?.(slot, n.id);
            draw();
          });
          paragonD2.bindHover(b, game, () => [
            { text: n.name, color: paragonD2.CAT_TEXT_COLOR[cat] || "gold" },
            { text: n.low, color: "white" },
            { text: n.high, color: "blue" }
          ]);
          r.pickerList.append(b);
        }
      }
      r.pickerFoot.replaceChildren();
      if (cur) {
        const rm = paragonD2.makeStoneBtn(doc, game, assets, [0, 0, 96, 24], t.remove, () => {
          const slot = picking;
          picking = -1;
          callbacks?.pick?.(slot, null);
          draw();
        }, { id: "char:pick:none", font: "font8", color: "red" });
        r.pickerFoot.append(rm);
      }
      const bk = paragonD2.makeStoneBtn(doc, game, assets, [0, 0, 96, 24], t.back, () => {
        picking = -1;
        draw();
      }, { id: "char:pick:back", font: "font8", color: "white" });
      r.pickerFoot.append(bk);
    }
    function draw() {
      if (!root || !refs || !model || !assets?.ok) return;
      const m = model, r = refs, t = m.text;
      const isNodeTab = tab === 4;
      const bg = isNodeTab ? slabNodeUrl : slabAttrUrl;
      if (bg && root.style.backgroundImage !== `url("${bg}")`) root.style.backgroundImage = `url("${bg}")`;

      // 標題列與等級／經驗／剩餘點數
      setText(r.title, t.title, "font16", "gold", 290);
      setText(r.lvLbl, t.levelShort || "等級", "font8", "white", 50);
      setText(r.lvVal, String(m.level), "font16", "gold", 50);
      setText(r.xpPct, m.under99 ? (t.under99Short || "Lv.99") : `${Math.floor(m.percent)}%`, "font8", m.under99 ? "grey" : "white", 138);
      r.xpFill.style.width = `${m.under99 ? 0 : m.percent}%`;
      setText(r.ptsLbl, t.pointsShort || "未分配", "font8", "white", 82);
      setText(r.ptsVal, String(m.left), "font16", m.left > 0 ? "green" : "grey", 82);
      setText(r.auto, m.autoShort || m.autoText || "", "font8", "blue", 288);

      // 右側五個石頭分頁
      const tabNames = m.columns.map(c => c.name).concat([t.nodesShort || t.nodes]);
      r.tabs.forEach((tb, i) => {
        tb.el.className = "pgd2-tab" + (tab === i ? " on" : "");
        setText(tb.lbl, tabNames[i], "font8", tab === i ? "gold" : "white", 70);
        // 點數是四類共用，分頁上不標各類剩餘；節點階級是另外算的，有得升才標
        const up = i === 4 && m.nodeLeft > 0;
        tb.badge.style.display = up ? "" : "none";
        if (up) setText(tb.badge, `+${m.nodeLeft}`, "font8", "green", 70);
      });

      // 未滿 99 級
      if (m.under99) {
        r.attrArea.style.display = "none";
        r.nodeArea.style.display = "none";
        r.picker.style.display = "none";
        r.under99.style.display = "flex";
        setText(r.under99Title, t.under99, "font16", "gold", 196);
        setText(r.under99Sub, m.sub || "", "font8", "grey", 196);
        r.avgBtn.disabled = true;
        return;
      }
      r.under99.style.display = "none";
      const ro = Boolean(m.readonly);
      r.avgBtn.disabled = ro || (m.left <= 0 && m.nodeLeft <= 0);
      paragonD2.setText(r.avgBtn, doc, game, t.average, "font8", "white", 112);
      paragonD2.setText(r.expBtn, doc, game, t.expand || "展開", "font8", "gold", 114);

      if (isNodeTab) {
        r.attrArea.style.display = "none";
        r.nodeArea.style.display = "block";
        m.nodes.forEach((n, i) => {
          const s = r.slots[i];
          s.hit.disabled = ro || n.state === "locked";
          if (n.icon) {
            paragonD2.applySkillIcon(s.ico, n.icon, 28);
            s.ico.style.filter = n.inactive ? "grayscale(1) brightness(.65)" : "";
            Object.assign(s.badge.style, { left: "", top: "", right: "1px", bottom: "1px", display: "block", padding: "0 2px", background: "rgba(0,0,0,.85)", border: "1px solid #6b5a35" });
            setText(s.badge, String(n.rank), "font8", n.rank > 0 ? "gold" : "grey", 20);
          } else {
            s.ico.style.backgroundImage = "none";
            s.ico.style.filter = "";
            Object.assign(s.badge.style, { left: "0", top: "0", right: "0", bottom: "0", display: "flex", alignItems: "center", justifyContent: "center", padding: "0", background: "none", border: "none" });
            setText(s.badge, n.state === "empty" ? "+" : String(n.at), "font8", n.state === "empty" ? "green" : "white", 28);
          }
          const nameColor = n.state === "set" ? (n.inactive ? "grey" : (paragonD2.CAT_TEXT_COLOR[n.cat] || "gold")) : n.state === "empty" ? "green" : "white";
          setText(s.name, n.name || `${n.at}`, "font8", nameColor, 112);
          const shortInfo = n.state === "set" ? (n.info) : n.info;
          setText(s.info, shortInfo, "font8", n.state === "set" && n.rank > 0 ? "blue" : n.state === "locked" ? "grey" : "white", 112);
          s.minus.style.display = s.plus.style.display = n.state === "set" ? "" : "none";
          s.minus.disabled = ro || !n.rank;
          s.plus.disabled = ro || !n.canAdd;
          s.minus.title = ro ? t.readonlyHint : t.stepHint;
          s.plus.title = ro ? t.readonlyHint : t.stepHint;
        });
        renderPicker();
      } else {
        r.nodeArea.style.display = "none";
        r.picker.style.display = "none";
        r.attrArea.style.display = "block";
        const col = m.columns[tab] || m.columns[0];
        col.rows.forEach((row, i) => {
          const q = r.rows[i];
          paragonD2.applySkillIcon(q.ico, row.icon, 18);
          setText(q.name, row.name, "font8", "white", 178);
          q.name.title = row.hint || "";
          const vColor = !row.points ? "white" : row.value.startsWith("-") ? "red" : "blue";
          setText(q.val, row.value, "font8", vColor, 94);
          setText(q.cnt, row.count, "font8", row.points ? "white" : "grey", 40);
          q.minus.disabled = ro || !row.points;
          q.plus.disabled = ro || !row.canAdd;
          q.minus.title = ro ? t.readonlyHint : t.stepHint;
          q.plus.title = ro ? t.readonlyHint : t.stepHint;
        });
        setText(r.hintBox, ro ? t.readonlyHint : (t.compactHint || t.stepHint), "font8", ro ? "red" : "grey", 204);
      }
    }
    function ensureMounted(g) {
      game = g;
      const nextChar = doc.getElementById?.("character");
      const nextInv = doc.getElementById?.("inventory-panel");
      if (!nextChar || !nextInv) return false;
      if (nextInv !== invPanel) {
        unmountNodes();
        charScreen = nextChar; invPanel = nextInv;
        ensureStyle();
        root = doc.createElement("div");
        root.className = "pgd2 pgc-root hidden";
        root.dataset.paragonChar = "1";
        for (const ev of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "contextmenu", "wheel"]) {
          root.addEventListener(ev, e => e.stopPropagation());
        }
        invPanel.append(root);
        watchObservers();
      } else {
        charScreen = nextChar;
      }
      if (!assets && !loading && !artFailed) {
        loading = true;
        paragonD2.preload(g, doc).then(res => {
          loading = false;
          if (!root) return;
          if (!res.ok) { artFailed = true; syncVisibility(); callbacks?.onArtMissing?.(); return; }
          assets = res;
          build();
          draw();
          syncVisibility();
        });
      }
      return true;
    }
    function watchObservers() {
      disconnectObservers();
      const MO = view?.MutationObserver || (typeof MutationObserver === "function" ? MutationObserver : null);
      if (!MO) return;
      if (charScreen) {
        observer = new MO(() => syncVisibility());
        observer.observe(charScreen, { attributes: true, attributeFilter: ["class", "data-tab"] });
      }
      if (doc.body) {
        bodyObserver = new MO(() => syncVisibility());
        bodyObserver.observe(doc.body, { attributes: true, attributeFilter: ["class"] });
      }
    }
    function disconnectObservers() {
      try { observer?.disconnect(); } catch {}
      try { bodyObserver?.disconnect(); } catch {}
      observer = bodyObserver = null;
    }
    function unmountNodes() {
      clearStops();
      paragonD2.hideHover(game);
      disconnectObservers();
      try { root?.remove(); } catch {}
      root = refs = null;
      charScreen = invPanel = null;
      picking = -1;
    }
    function setMode(next) {
      mode = next === "paragon" ? "paragon" : "bag";
      if (mode !== "paragon") picking = -1;
      syncVisibility();
      if (mode === "paragon" && root && assets?.ok && model) {
        if (!refs) build();
        draw();
      }
    }
    function update(nextModel, nextCallbacks) {
      model = nextModel;
      if (nextCallbacks) callbacks = nextCallbacks;
      if (root && assets?.ok && !artFailed) {
        if (!refs) build();
        draw();
      }
      syncVisibility();
    }
    function destroy() {
      unmountNodes();
      try { styleEl?.remove(); } catch {}
      styleEl = null;
      assets = null; artFailed = false; loading = false;
      game = null; model = null; callbacks = null;
      mode = "bag"; tab = 0;
    }
    return {
      attach(g, nextModel, nextCallbacks) {
        model = nextModel; callbacks = nextCallbacks;
        if (ensureMounted(g) && assets?.ok && !artFailed) {
          if (!refs) build();
          draw();
        }
        syncVisibility();
      },
      update,
      setMode,
      getMode: () => mode,
      isVisible: () => Boolean(root && !root.classList?.contains("hidden")),
      hasArt: () => Boolean(assets?.ok && !artFailed),
      artFailed: () => artFailed,
      sync: syncVisibility,
      destroy
    };
  }
  return { create };
})();
