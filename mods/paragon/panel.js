// 巔峰大畫面（展開／營地按鈕）：全面改用原版《暗黑破壞神 2》素材與點陣字，左右兩塊石板並排（仿角色＋背包／技能樹）。
// 與右側角色面板共用同一份 model、操作函式與 paragonD2 元件。
const paragonPanel = (() => {
  const LW = 460, RW = 340, H = 520, W = LW + RW;
  const LEFT_BOXES = [
    // 標題列 + 等級／藍條／未分配 + 自動尋寶金幣
    { x: 10, y: 8, w: 290, h: 22 },
    { x: 306, y: 8, w: 144, h: 22 },
    { x: 10, y: 34, w: 72, h: 36 },
    { x: 88, y: 34, w: 264, h: 36 },
    { x: 358, y: 34, w: 92, h: 36 },
    { x: 10, y: 75, w: 440, h: 19 },
    // 底部提示列
    { x: 10, y: 472, w: 440, h: 36 }
  ].concat(
    // 四大類（2×2 排列）：每欄標題 + 4 列（數值格 + 點數格）
    [0, 1, 2, 3].flatMap(g => {
      const gx = g % 2 === 0 ? 10 : 234;
      const gy = g < 2 ? 100 : 284;
      const list = [{ x: gx, y: gy, w: 216, h: 20 }];
      for (let i = 0; i < 4; i++) {
        const ry = gy + 26 + i * 38;
        list.push(
          { x: gx, y: ry, w: 22, h: 22 },
          { x: gx + 25, y: ry + 1, w: 135, h: 17 },
          { x: gx + 25, y: ry + 20, w: 86, h: 16 },
          { x: gx + 114, y: ry + 20, w: 44, h: 16 }
        );
      }
      return list;
    })
  );
  const RIGHT_BOXES = [
    { x: 10, y: 8, w: 204, h: 22 },
    { x: 220, y: 8, w: 110, h: 22 },
    { x: 10, y: 34, w: 320, h: 20 },
    { type: "close", x: 16, y: 474 }
  ].concat([0, 1, 2, 3, 4].map(i => ({ x: 10, y: 60 + i * 79, w: 320, h: 74 })));

  const STYLE_ID = "d2-paragon-modal-style";
  const CSS = paragonD2.BASE_CSS + `
.pg{position:fixed;inset:0;z-index:2147483646;display:grid;place-items:center;background:rgba(0,0,0,.72);pointer-events:auto}
.pg-frame{position:relative;width:${W}px;height:${H}px;flex:none;display:flex;image-rendering:pixelated;transform-origin:50% 50%}
.pg-pane{position:relative;height:${H}px;background:#12100d no-repeat 0 0 / 100% 100%;overflow:hidden;border:1px solid #3c3424}
.pg-left-pane{width:${LW}px}
.pg-right-pane{width:${RW}px}
.pg-slot-row{position:absolute;left:10px;width:320px;height:74px}
.pg-slot-hit{all:unset;box-sizing:border-box;position:absolute;left:0;top:0;width:248px;height:74px;cursor:pointer;display:block}
.pg-slot-hit[disabled]{cursor:default}
.pg-slot-hit:hover:not([disabled]){background:rgba(255,235,180,.06)}
.pg-pick{position:absolute;left:8px;top:34px;width:324px;height:430px;z-index:5;background:#100d0a;border-top:1px solid #96875c;border-left:1px solid #96875c;border-right:1px solid #3c3c3c;border-bottom:1px solid #3c3c3c;display:flex;flex-direction:column;gap:4px;padding:6px}
.pg-pick-head{display:flex;align-items:center;justify-content:center;height:20px;border-bottom:1px solid #5a4c2a;flex:none}
.pg-groups{flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:4px}
.pg-grp{display:flex;flex-direction:column;gap:2px}
.pg-grp-h{display:flex;align-items:center;padding:1px 2px}
.pg-cards{display:grid;grid-template-columns:1fr 1fr;gap:3px}
.pg-card{all:unset;box-sizing:border-box;min-height:38px;display:grid;grid-template-columns:28px 1fr;gap:5px;align-items:center;padding:3px 4px;cursor:pointer;background:#14110c;border-top:1px solid #4a402c;border-left:1px solid #4a402c;border-right:1px solid #6b5a35;border-bottom:1px solid #6b5a35}
.pg-card:hover:not([disabled]){background:#261f14}
.pg-card.cur{background:#2e2515;border-color:#c7b377}
.pg-card[disabled]{opacity:.38;cursor:default;pointer-events:none}
.pg-card-ico{width:26px;height:26px;border:1px solid #6b5a35;background-color:#080604}
.pg-pick-foot{display:flex;align-items:center;justify-content:flex-end;gap:6px;height:26px;flex:none}
.pg-pick-foot .pgd2-stone-btn{position:relative;left:auto!important;top:auto!important;height:26px;min-width:92px}
`;

  function create(gameApi, doc) {
    let root = null, styleEl = null, frame = null, leftPane = null, rightPane = null;
    let hoverBox = null, prevHoverZ = "";
    let refs = null, model = null, actions = null, oldFocus = null, picking = -1, panelToken = null;
    let assets = null, stops = [];
    const view = doc?.defaultView;
    const game = () => (typeof gameApi?.raw === "function" ? gameApi.raw() : null);
    const el = (tag, cls, rect, parent) => {
      const e = doc.createElement(tag);
      if (cls) e.className = cls;
      if (rect) Object.assign(e.style, { left: `${rect[0]}px`, top: `${rect[1]}px`, width: `${rect[2]}px`, height: `${rect[3]}px` });
      parent?.append(e);
      return e;
    };
    const put = (host, text, font = "font8", color = "white", maxW = 0) => {
      paragonD2.setText(host, doc, game(), text, font, color, maxW);
    };
    const clearStops = () => { for (const s of stops) try { s(); } catch {} stops = []; };

    function fit() {
      if (!frame) return;
      const vw = view?.innerWidth || W, vh = view?.innerHeight || H;
      const scale = Math.min(1.35, (vw - 16) / W, (vh - 12) / H);
      frame.style.transform = `scale(${Math.max(0.35, scale)})`;
    }
    function onOtherPanel(e) { if (root && e?.detail?.token !== panelToken) leave(); }
    function close() {
      if (!root) return;
      clearStops();
      paragonD2.hideHover(game());
      if (hoverBox) { try { hoverBox.style.zIndex = prevHoverZ; } catch {} hoverBox = null; prevHoverZ = ""; }
      doc.removeEventListener("d2mod:open-panel", onOtherPanel);
      view?.removeEventListener?.("resize", fit);
      for (const type of ["keydown", "keyup", "keypress"]) doc.removeEventListener(type, key, true);
      root.remove();
      try { styleEl?.remove(); } catch {}
      root = styleEl = frame = leftPane = rightPane = refs = null;
      picking = -1; panelToken = null;
      oldFocus?.focus?.(); oldFocus = null;
    }
    function leave() { close(); actions?.close?.(); }
    function key(e) {
      if (!root) return;
      if (e.type === "keydown") {
        const at = doc.activeElement;
        if (e.key === "Escape" || e.code === "Escape") { e.preventDefault(); if (picking >= 0) pick(-1); else leave(); }
        else if (e.key === "Tab") {
          const scope = refs?.pick || frame;
          const list = [...scope.querySelectorAll("[data-paragon-focus]")].filter(x => !x.disabled);
          const i = list.indexOf(at);
          if (list.length) { e.preventDefault(); list[i < 0 ? 0 : (i + (e.shiftKey ? -1 : 1) + list.length) % list.length].focus(); }
        } else if ((e.key === "Enter" || e.key === " ") && at?.dataset?.paragonFocus) { e.preventDefault(); at.click(); }
      }
      if (e.type !== "keyup") e.stopImmediatePropagation();
    }
    function applyArt() {
      if (!frame || !assets?.ok) return;
      paragonD2.applyVars(frame, assets);
      const lUrl = paragonD2.composeSlab(doc, assets.imgs, LW, H, LEFT_BOXES, "full-left");
      const rUrl = paragonD2.composeSlab(doc, assets.imgs, RW, H, RIGHT_BOXES, "full-right");
      if (lUrl && leftPane) leftPane.style.backgroundImage = `url("${lUrl}")`;
      if (rUrl && rightPane) rightPane.style.backgroundImage = `url("${rUrl}")`;
      // 重新套用按鈕與關閉鈕底圖
      if (refs) {
        if (assets.urls.btnUp) {
          for (const btn of [refs.avgBtn, refs.reset, refs.closeBtn]) if (btn) btn.style.backgroundImage = `url("${assets.urls.btnUp}")`;
        }
        if (refs.xBtn && assets.urls.clsUp) {
          const tmp = paragonD2.makeCloseBtn(doc, game(), assets, [18, 472, 32, 32], "x", model?.text?.close, leave);
          refs.xBtn.style.backgroundImage = tmp.style.backgroundImage;
          refs.xBtn.textContent = tmp.textContent;
        }
        for (const col of refs.cols) for (const q of col.rows) {
          if (assets.urls.sqUp) q.minus.style.backgroundImage = `url("${assets.urls.sqUp}")`;
          if (assets.urls.lvlUp) q.plus.style.backgroundImage = `url("${assets.urls.lvlUp}")`;
        }
        for (const s of refs.nodes) {
          if (assets.urls.sqUp) s.minus.style.backgroundImage = `url("${assets.urls.sqUp}")`;
          if (assets.urls.lvlUp) s.plus.style.backgroundImage = `url("${assets.urls.lvlUp}")`;
        }
      }
    }
    function build() {
      const t = model.text, r = refs = { cols: [], nodes: [] };
      const g = game();

      // 左塊（四大類 2×2）
      r.title = el("div", "pgd2-abs pgd2-left", [18, 9, 276, 20], leftPane);
      r.sub = el("div", "pgd2-abs pgd2-center", [310, 9, 136, 20], leftPane);
      r.lvLbl = el("div", "pgd2-abs pgd2-center", [12, 36, 68, 13], leftPane);
      r.level = el("div", "pgd2-abs pgd2-center", [12, 50, 68, 18], leftPane);
      r.xpText = el("div", "pgd2-abs pgd2-center", [92, 36, 256, 13], leftPane);
      const bar = paragonD2.makeBlueBar(doc, 94, 52, 252, 12);
      r.xpFill = bar.fill;
      leftPane.append(bar.wrap);
      r.leftLbl = el("div", "pgd2-abs pgd2-center", [360, 36, 88, 13], leftPane);
      r.leftN = el("div", "pgd2-abs pgd2-center", [360, 50, 88, 18], leftPane);
      r.auto = el("div", "pgd2-abs pgd2-center", [14, 76, 432, 17], leftPane);

      model.columns.forEach((c, gi) => {
        const gx = gi % 2 === 0 ? 10 : 234;
        const gy = gi < 2 ? 100 : 284;
        const out = { head: null, left: null, rows: [] };
        out.head = el("div", "pgd2-abs pgd2-left", [gx + 6, gy + 1, 130, 18], leftPane);
        out.left = el("div", "pgd2-abs pgd2-right", [gx + 138, gy + 1, 72, 18], leftPane);
        c.rows.forEach((row, i) => {
          const ry = gy + 26 + i * 38;
          const ico = el("div", "pgd2-ico", [gx + 1, ry + 1, 20, 20], leftPane);
          const name = el("div", "pgd2-abs pgd2-left", [gx + 29, ry + 1, 128, 17], leftPane);
          if (row.hint) name.title = row.hint;
          const value = el("div", "pgd2-abs pgd2-center", [gx + 27, ry + 20, 82, 16], leftPane);
          const count = el("div", "pgd2-abs pgd2-center", [gx + 116, ry + 20, 40, 16], leftPane);
          const minus = paragonD2.makeMinusBtn(doc, assets, [gx + 165, ry + 7, 22, 22], `minus:${gi}:${i}`, t.stepHint, n => actions.change(gi, i, -n), () => !!root, view);
          const plus = paragonD2.makePlusBtn(doc, assets, [gx + 190, ry + 7, 22, 22], `plus:${gi}:${i}`, t.stepHint, n => actions.change(gi, i, n), () => !!root, view);
          stops.push(minus.stop, plus.stop);
          leftPane.append(minus.el, plus.el);
          paragonD2.bindHover(name, g, () => {
            const cur = model?.columns?.[gi]?.rows?.[i];
            if (!cur) return null;
            const lines = [{ text: `${cur.name}: ${cur.value}`, color: cur.points ? "blue" : "white" }, { text: cur.count, color: "grey" }];
            if (cur.hint) lines.push({ text: cur.hint, color: "grey" });
            return lines;
          });
          out.rows.push({ ico, name, value, count, minus: minus.el, plus: plus.el });
        });
        r.cols.push(out);
      });
      r.hint = el("div", "pgd2-abs pgd2-center", [16, 474, 428, 32], leftPane);

      // 右塊（五格傳奇節點 + 底部原版按鈕）
      r.nodesTitle = el("div", "pgd2-abs pgd2-left", [18, 9, 188, 20], rightPane);
      r.nodeLeft = el("div", "pgd2-abs pgd2-center", [224, 9, 102, 20], rightPane);
      r.nodeSub = el("div", "pgd2-abs pgd2-center", [14, 35, 312, 18], rightPane);

      model.nodes.forEach((_, i) => {
        const row = el("div", "pg-slot-row", [10, 60 + i * 79, 320, 74], rightPane);
        const hit = el("button", "pg-slot-hit", [0, 0, 250, 74], row);
        hit.type = "button";
        hit.dataset.paragonFocus = `slot:${i}`;
        const ico = el("div", "pgd2-ico", [10, 15, 44, 44], hit);
        const badge = el("div", "pgd2-rank-badge", undefined, ico);
        const name = el("div", "pgd2-abs pgd2-left", [62, 10, 180, 20], hit);
        const info = el("div", "pgd2-abs pgd2-left", [62, 32, 180, 28], hit);
        const minus = paragonD2.makeMinusBtn(doc, assets, [254, 24, 26, 26], `nminus:${i}`, t.stepHint, n => actions.rank(i, -n), () => !!root, view);
        const plus = paragonD2.makePlusBtn(doc, assets, [284, 24, 26, 26], `nplus:${i}`, t.stepHint, n => actions.rank(i, n), () => !!root, view);
        stops.push(minus.stop, plus.stop);
        row.append(minus.el, plus.el);
        hit.addEventListener("click", () => { if (!hit.disabled) pick(i); });
        paragonD2.bindHover(hit, g, () => {
          const n = model?.nodes?.[i];
          if (!n) return null;
          if (n.state === "locked") return [{ text: n.info, color: "grey" }];
          if (n.state === "empty") return [{ text: n.name, color: "green" }, { text: t.pick, color: "grey" }];
          const lines = [{ text: n.name, color: paragonD2.CAT_TEXT_COLOR[n.cat] || "gold" }];
          lines.push({ text: n.info, color: n.rank > 0 ? "white" : "grey" });
          if (n.nextInfo) lines.push({ text: n.nextInfo, color: "blue" });
          lines.push({ text: t.pick, color: "grey" });
          return lines;
        });
        r.nodes.push({ row, hit, ico, badge, name, info, minus: minus.el, plus: plus.el });
      });

      r.xBtn = paragonD2.makeCloseBtn(doc, g, assets, [18, 472, 32, 32], "x", t.close, leave);
      r.avgBtn = paragonD2.makeStoneBtn(doc, g, assets, [56, 473, 92, 30], t.average, () => actions.average(), { id: "average", font: "font8", color: "white" });
      r.reset = paragonD2.makeStoneBtn(doc, g, assets, [152, 473, 90, 30], t.reset, () => actions.reset(), { id: "reset", font: "font8", color: "white" });
      r.closeBtn = paragonD2.makeStoneBtn(doc, g, assets, [246, 473, 84, 30], t.close, leave, { id: "close", font: "font8", color: "white" });
      rightPane.append(r.xBtn, r.avgBtn, r.reset, r.closeBtn);
    }
    function draw() {
      if (!root || !refs || !model) return;
      const m = model, r = refs, t = m.text;
      put(r.title, t.title, "font16", "gold", 272);
      put(r.sub, m.sub, "font8", "grey", 132);
      put(r.lvLbl, t.levelShort || "等級", "font8", "white", 64);
      put(r.level, String(m.level), "font16", "gold", 64);
      put(r.xpText, m.progress, "font8", "white", 252);
      r.xpFill.style.width = `${m.percent}%`;
      put(r.leftLbl, t.points, "font8", "white", 86);
      put(r.leftN, String(m.left), "font16", m.left ? "green" : "grey", 86);
      put(r.auto, m.autoText || "", "font8", "blue", 428);
      put(r.hint, t.stepHint, "font8", "grey", 424);

      m.columns.forEach((c, gi) => {
        const o = r.cols[gi];
        put(o.head, c.name, "font8", "gold", 128);
        put(o.left, c.leftText, "font8", c.left ? "green" : "grey", 70);
        c.rows.forEach((row, i) => {
          const q = o.rows[i];
          paragonD2.applySkillIcon(q.ico, row.icon, 18);
          put(q.name, row.name, "font8", "white", 124);
          if (row.hint) q.name.title = row.hint;
          const vCol = !row.points ? "grey" : row.value.startsWith("-") ? "red" : "blue";
          put(q.value, row.value, "font8", vCol, 80);
          put(q.count, row.count, "font8", row.points ? "white" : "grey", 38);
          q.minus.disabled = !row.points;
          q.plus.disabled = !row.canAdd;
        });
      });

      put(r.nodesTitle, t.nodes, "font16", "gold", 184);
      put(r.nodeLeft, m.nodeLeftText, "font8", m.nodeLeft ? "green" : "grey", 98);
      put(r.nodeSub, t.pickHint, "font8", "grey", 308);
      m.nodes.forEach((n, i) => {
        const q = r.nodes[i];
        q.hit.disabled = n.state === "locked";
        q.hit.title = n.state === "locked" ? "" : t.pick;
        if (n.icon) {
          paragonD2.applySkillIcon(q.ico, n.icon, 42);
          q.ico.style.filter = n.inactive ? "grayscale(1) brightness(.65)" : "";
          Object.assign(q.badge.style, { left: "", top: "", right: "1px", bottom: "1px", display: "block", padding: "0 2px", background: "rgba(0,0,0,.85)", border: "1px solid #6b5a35" });
          put(q.badge, String(n.rank), "font8", n.rank ? "gold" : "grey", 28);
        } else {
          q.ico.style.backgroundImage = "none";
          q.ico.style.filter = "";
          Object.assign(q.badge.style, { left: "0", top: "0", right: "0", bottom: "0", display: "flex", alignItems: "center", justifyContent: "center", padding: "0", background: "none", border: "none" });
          put(q.badge, n.state === "empty" ? "+" : String(n.at), "font8", n.state === "empty" ? "green" : "white", 38);
        }
        const nCol = n.state === "set" ? (n.inactive ? "grey" : (paragonD2.CAT_TEXT_COLOR[n.cat] || "gold")) : n.state === "empty" ? "green" : "grey";
        put(q.name, n.name || `${n.at}`, "font16", nCol, 176);
        put(q.info, n.info, "font8", n.state === "set" && n.rank ? "white" : "grey", 176);
        q.minus.disabled = !n.rank;
        q.plus.disabled = !n.canAdd;
      });
      put(r.reset, m.resetText, "font8", m.confirm ? "red" : "white", 82);
      r.reset.className = "pgd2-stone-btn" + (m.confirm ? " warn" : "");
    }
    function pick(i) {
      refs.pick?.remove(); refs.pick = null;
      const was = picking; picking = i;
      if (i < 0) { frame?.querySelector(`[data-paragon-focus="slot:${was}"]`)?.focus?.(); return; }
      const t = model.text, g = game(), cur = model.nodes[i]?.id || null;
      const p = refs.pick = el("div", "pg-pick", undefined, rightPane);
      const head = el("div", "pg-pick-head", undefined, p);
      put(head, t.pick, "font16", "gold", 300);
      const wrap = el("div", "pg-groups", undefined, p);
      for (const cat of (model.categories || ["off", "def", "uti", "spec"])) {
        const items = (model.choices || []).filter(n => (n.cat || "spec") === cat);
        if (!items.length) continue;
        const grp = el("div", "pg-grp", undefined, wrap);
        const gh = el("div", "pg-grp-h", undefined, grp);
        put(gh, model.catNames?.[cat] || cat, "font8", paragonD2.CAT_TEXT_COLOR[cat] || "gold", 280);
        const list = el("div", "pg-cards", undefined, grp);
        for (const n of items) {
          const used = n.used && n.id !== cur;
          const c = doc.createElement("button");
          c.type = "button";
          c.className = "pg-card" + (n.id === cur ? " cur" : "");
          c.dataset.paragonFocus = `pick:${n.id}`;
          c.disabled = used;
          const ico = el("div", "pg-card-ico", undefined, c);
          paragonD2.applySkillIcon(ico, n.icon, 24);
          const d = doc.createElement("div");
          d.style.minWidth = "0";
          const nm = doc.createElement("div");
          put(nm, n.name, "font8", paragonD2.CAT_TEXT_COLOR[cat] || "gold", 112);
          const lo = doc.createElement("div");
          put(lo, n.low, "font8", "white", 112);
          d.append(nm, lo);
          c.append(d);
          c.addEventListener("click", () => { pick(-1); actions.pick(i, n.id); });
          paragonD2.bindHover(c, g, () => [
            { text: n.name, color: paragonD2.CAT_TEXT_COLOR[cat] || "gold" },
            { text: n.low, color: "white" },
            { text: n.high, color: "blue" }
          ]);
          list.append(c);
        }
      }
      const foot = el("div", "pg-pick-foot", undefined, p);
      if (cur) {
        const rm = paragonD2.makeStoneBtn(doc, g, assets, [0, 0, 96, 26], t.remove, () => { pick(-1); actions.pick(i, null); }, { id: "pick:none", font: "font8", color: "red" });
        foot.append(rm);
      }
      const bk = paragonD2.makeStoneBtn(doc, g, assets, [0, 0, 96, 26], t.back, () => pick(-1), { id: "pick:back", font: "font8", color: "white" });
      foot.append(bk);
      p.querySelector("[data-paragon-focus]:not([disabled])")?.focus?.();
    }
    function open(next, callbacks) {
      if (root || !doc?.body) return false;
      model = next; actions = callbacks; oldFocus = doc.activeElement;
      try {
        panelToken = "paragon:" + Math.random().toString(36).slice(2);
        try { doc.dispatchEvent(new (view?.CustomEvent || CustomEvent)("d2mod:open-panel", { detail: { id: "paragon", token: panelToken } })); } catch {}
        root = el("div");
        // 放在 light DOM（z-index: 2147483646 高於營地按鈕與 NPC 列），同時暫時抬升 #hoverbox 至 2147483647 確保黑底提示框在最上層
        Object.assign(root.style, { position: "fixed", inset: "0", zIndex: "2147483646", pointerEvents: "auto" });
        hoverBox = doc.getElementById?.("hoverbox") || null;
        if (hoverBox) { prevHoverZ = hoverBox.style.zIndex || ""; hoverBox.style.zIndex = "2147483647"; }
        root.setAttribute("role", "dialog");
        root.setAttribute("aria-modal", "true");
        root.setAttribute("aria-label", next.text.title);
        root.dataset.paragon = "1";
        styleEl = doc.getElementById?.(STYLE_ID) || null;
        if (!styleEl) {
          styleEl = doc.createElement("style");
          styleEl.id = STYLE_ID;
          styleEl.textContent = CSS;
          (doc.head || doc.documentElement || doc.body)?.append?.(styleEl);
        }
        const back = el("div", "pg", undefined, root);
        frame = el("div", "pgd2 pg-frame", undefined, back);
        leftPane = el("div", "pg-pane pg-left-pane", undefined, frame);
        rightPane = el("div", "pg-pane pg-right-pane", undefined, frame);
        back.addEventListener("pointerdown", e => { if (e.target === back) leave(); });
        for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "contextmenu", "touchstart", "touchend", "wheel"]) {
          root.addEventListener(type, e => e.stopPropagation());
        }
        build(); doc.body.append(root); draw(); fit();
        view?.addEventListener?.("resize", fit);
        doc.addEventListener("d2mod:open-panel", onOtherPanel);
        for (const type of ["keydown", "keyup", "keypress"]) doc.addEventListener(type, key, true);
        frame.querySelector("[data-paragon-focus]:not([disabled])")?.focus?.();
        paragonD2.preload(game(), doc).then(res => {
          if (!root || !res.ok) return;
          assets = res;
          applyArt();
        });
        return true;
      } catch { close(); return false; }
    }
    return { open, close, update(next) { if (root) { model = next; draw(); } }, isOpen: () => !!root };
  }
  return { create };
})();
