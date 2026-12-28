const partyPanel = (() => {
  function create({ game, document: doc, lang, tr, wrapText }) {
    let root = null, panel = null, d2 = null, previous = null, model = null, handlers = null, offset = 0, oldFocus = null, panelToken = null;
    const label = (tw, en) => typeof tr === "function" ? (tr(tw, tw, en) || (lang === "en" ? en : tw)) : (lang === "en" ? en : tw);
    const classes = { amazon: ["亞馬遜", "Amazon"], sorceress: ["魔法使", "Sorceress"], necromancer: ["死靈法師", "Necromancer"], paladin: ["聖騎士", "Paladin"], barbarian: ["野蠻人", "Barbarian"], druid: ["德魯伊", "Druid"], assassin: ["刺客", "Assassin"], warlock: ["Warlock", "Warlock"] };
    const className = cls => classes[cls] ? label(...classes[cls]) : (cls || "");
    const place = (el, x, y, w, h) => Object.assign(el.style, { position: "absolute", left: x + "px", top: y + "px", width: w + "px", height: h + "px" });
    const text = (value, font, color, width) => d2.canvas(String(value ?? ""), font, color, { maxWidth: width });
    // 按鈕底是淺色石頭：字加黑邊才看得清楚
    const caption = (value, color, width) => { const el = text(value, "font8", color, width); if (el?.style) el.style.filter = "drop-shadow(1px 0 0 #000) drop-shadow(-1px 0 0 #000) drop-shadow(0 1px 0 #000) drop-shadow(0 -1px 0 #000)"; return el; };
    function background(g) {
      const existing = doc?.getElementById?.("waypoint-panel");
      const computed = existing && doc.defaultView?.getComputedStyle?.(existing)?.backgroundImage;
      if (computed && computed !== "none") return computed;
      const image = g?.camp?.art?.manifest?.waypoint?.background;
      if (typeof image === "string" && image) {
        const path = /^(?:data:|blob:|https?:|file:|\/)/i.test(image) ? image : "../d2/" + image;
        return `url(${JSON.stringify(path)})`;
      }
      // 戰鬥中沒有營地資料：從遊戲自己的按鈕圖網址推出同一個素材資料夾
      const button = /url\(["']?([^"')]+\/d2\/)ui\//.exec(doc?.defaultView?.getComputedStyle?.(doc.body)?.getPropertyValue?.("--d2-button") || "");
      if (button) return `url(${JSON.stringify(button[1] + "town/waypoint.png")})`;
      return null;
    }
    function onOtherPanel(e) { if (root && e?.detail?.token !== panelToken) requestClose(); }
    function close() {
      if (!root) return;
      doc.removeEventListener("d2mod:open-panel", onOtherPanel);
      doc.removeEventListener("keydown", key, true);
      doc.removeEventListener("keyup", key, true);
      doc.removeEventListener("keypress", key, true);
      d2.hideHover?.();
      if (d2.onPanelClose === nativeClose) d2.onPanelClose = previous;
      root.remove(); root = null; panel = null; panelToken = null;
      oldFocus?.focus?.(); oldFocus = null;
    }
    function requestClose() { const fn = handlers?.close; close(); fn?.(); }
    function nativeClose() { requestClose(); }
    function key(e) {
      if (!root) return;
      if (e.type === "keydown" && (e.key === "Escape" || e.code === "Escape")) { e.preventDefault(); e.stopImmediatePropagation(); requestClose(); return; }
      if (e.type === "keydown" && e.key === "Tab") {
        const items = panel.querySelectorAll("[data-party-focus]");
        if (items.length) {
          const index = Array.from(items).indexOf(doc.activeElement);
          const next = index < 0 ? (e.shiftKey ? items.length - 1 : 0) : (index + (e.shiftKey ? -1 : 1) + items.length) % items.length;
          e.preventDefault(); items[next].focus();
        }
      }
      if (e.type === "keydown" && !e.repeat && (e.key === "Enter" || e.key === " ") && doc.activeElement?.dataset?.partyFocus) {
        e.preventDefault(); doc.activeElement.click();
      }
      // 放開按鍵要讓遊戲知道，否則開畫面前按住的移動鍵會一直當作按著
      if (e.type !== "keyup") e.stopImmediatePropagation();
    }
    function button(id, words, rect, action, hint, pressed) {
      const el = d2.textButton(rect, words, () => [{ text: hint || words, color: "white" }], action);
      el.replaceChildren(caption(words, pressed ? "green" : "white", rect[2] - 6));
      el.setAttribute("aria-label", hint || words); el.dataset.partyFocus = id;
      place(el, ...rect); // 原生按鈕的位置只在遊戲自己的面板裡有效，這裡要自己指定
      Object.assign(el.style, { display: "grid", placeItems: "center", padding: "0", border: "0", background: "var(--d2-button) center / 100% 100% no-repeat", cursor: "pointer" });
      el.addEventListener("pointerdown", () => { el.style.backgroundImage = "var(--d2-button-down)"; });
      for (const event of ["pointerup", "pointercancel", "pointerleave"]) el.addEventListener(event, () => { el.style.backgroundImage = "var(--d2-button)"; });
      if (pressed !== undefined) el.setAttribute("aria-pressed", String(pressed));
      panel.append(el); return el;
    }
    function draw() {
      if (!panel || !model) return;
      const active = doc.activeElement?.dataset?.partyFocus;
      const rows = Array.isArray(model.rows) ? model.rows : [];
      offset = Math.max(0, Math.min(offset, Math.max(0, rows.length - 7)));
      panel.replaceChildren();
      const addText = (value, x, y, w, h, font, color, align) => { const box = doc.createElement("div"); place(box, x, y, w, h); Object.assign(box.style, { overflow: "hidden", textAlign: align || "left", whiteSpace: "nowrap", pointerEvents: "none" }); box.append(text(value, font, color, w)); panel.append(box); };
      // 版面照傳送點石板：上方黑條放標題，左側九格放頭像，右側是名字、等級與按鈕，最下面石條放選項與關閉
      const SLOT = { x: 16, y: 58, step: 36.1, size: 33 };
      addText(model.title || label("隊伍", "Party"), 20, 7, 280, 20, "font16", "gold", "center");
      const total = model.mapSize || 0;
      addText(model.note || label(`已選 ${total} 名隊友`, `${total} teammate(s) selected`), 20, 38, 280, 14, "font8", "white", "center");
      const row = (p, index, self) => {
        const y = SLOT.y + index * SLOT.step, color = self || p.state === "in" ? "green" : p.state === "fresh" ? "grey" : "white";
        if (p.face) {
          const face = p.face.cloneNode(true);
          if (face.tagName?.toLowerCase() === "canvas") {
            try { face.getContext("2d")?.drawImage(p.face, 0, 0); } catch (_) { /* 頭像不可用時保留空白。 */ }
          }
          place(face, SLOT.x, y, SLOT.size, SLOT.size - 1); Object.assign(face.style, { imageRendering: "pixelated", objectFit: "cover", filter: self || p.state === "in" ? "" : "grayscale(1) brightness(.55)", pointerEvents: "none" }); panel.append(face);
        }
        addText(p.name || className(p.cls), 56, y + 2, p.stance ? 116 : 160, 18, "font16", color);
        addText(`${label("等級", "Level")} ${p.level ?? 1}${p.status ? label("　", "  ") + p.status : p.merc ? label("　傭兵", "  merc") : ""}`, 56, y + 20, p.stance ? 116 : 160, 14, "font8", color);
        {
          if (p.stance) button("stance:" + (self ? "self" : p.cls), p.stance.word, [174, y + 6, 50, 22], () => handlers.stance?.(p.cls), p.stance.hint);
          const words = p.state === "in" ? label("離開", "Leave") : label("邀請", "Invite");
          const hint = self ? (typeof tr === "function" ? tr("邀請一名和你同職業、同裝備的隊友", "邀请一名和你同职业、同装备的队友", "Invite a teammate with your class and equipment") : "Invite a teammate with your class and equipment") : [words, p.name, p.status].filter(Boolean).join(" — ");
          button("row:" + (self ? "self" : p.cls), words, [226, y + 6, 66, 22], () => handlers.toggle?.(self ? "self" : p.cls), hint);
        }
      };
      row(model.self || {}, 0, true);
      rows.slice(offset, offset + 7).forEach((p, i) => row(p, i + 1, false));
      if (rows.length > 7) {
        button("up", "▲", [294, 96, 18, 22], () => { offset = Math.max(0, offset - 1); draw(); }, label("往上", "Up"));
        button("down", "▼", [294, 318, 18, 22], () => { offset = Math.min(rows.length - 7, offset + 1); draw(); }, label("往下", "Down"));
      }
      const last = SLOT.y + 8 * SLOT.step + 5;
      [["all", label("全員", "All"), () => handlers.all?.()], ["none", label("都不帶", "None"), () => handlers.none?.()],
        ["random", label("隨機", "Random") + (model.dice ? " " + model.dice : ""), () => handlers.random?.(), label("再加一名隨機隊友", "Add one random teammate")], ["mercScreen", label("傭兵", "Merc"), () => handlers.mercenaryScreen?.(), label("開啟傭兵畫面", "Open the mercenary screen")],
      ].forEach(([id, words, fn, hint], i) => button(id, words, [56 + i * 60, last, 57, 22], fn, hint || words));
      [["mode", label("代練", "Training"), () => handlers.setMode?.(model.mode === "training" ? "normal" : "training"), model.mode === "training", label("代練：隊友得到全部經驗，也能帶新角色", "Training: teammates get full experience and new heroes can join")],
        ["skills", label("專精", "Focus"), () => handlers.setSkills?.(model.skills === "focused" ? "balanced" : "focused"), model.skills === "focused", label("專精：升級時先升滿主力技能", "Focus: level the main skill first")],
        ["merc", label("傭兵同行", "Mercs"), () => handlers.setMerc?.(!model.merc), !!model.merc, label("隊友的傭兵一起出戰", "Teammates bring their mercenaries")],
      ].forEach(([id, words, fn, pressed, hint], i) => button(id, words, [14 + i * 82, 394, 79, 24], fn, hint, pressed));
      const closeButton = d2.closeButton([273, 386, 32, 32], label("關閉", "Close"));
      place(closeButton, 273, 386, 32, 32);
      Object.assign(closeButton.style, { border: "0", padding: "0", background: "var(--up) no-repeat", cursor: "pointer" });
      closeButton.addEventListener("pointerdown", () => { closeButton.style.backgroundImage = "var(--down)"; });
      for (const event of ["pointerup", "pointercancel", "pointerleave"]) closeButton.addEventListener(event, () => { closeButton.style.backgroundImage = "var(--up)"; });
      closeButton.dataset.partyFocus = "close"; panel.append(closeButton);
      if (active) panel.querySelectorAll("[data-party-focus]").forEach(el => { if (el.dataset.partyFocus === active) el.focus(); });
    }
    function open(next, nextHandlers) {
      if (root) return false;
      const g = typeof game?.raw === "function" ? game.raw() : game;
      const native = g?.hud?.d2, bg = background(g);
      if (!native || !bg || !doc?.body || typeof native.canvas !== "function" || typeof native.textButton !== "function" || typeof native.closeButton !== "function") return false;
      d2 = native; model = next; handlers = nextHandlers || {}; offset = 0; previous = d2.onPanelClose; oldFocus = doc.activeElement;
      try {
        panelToken = "party:" + Math.random().toString(36).slice(2);
        try { doc.dispatchEvent(new (doc.defaultView?.CustomEvent || CustomEvent)("d2mod:open-panel", { detail: { id: "party", token: panelToken } })); } catch {}
        root = doc.createElement("div"); Object.assign(root.style, { position: "fixed", inset: "0", zIndex: "2147483647", pointerEvents: "auto" });
        root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", next.title || label("隊伍", "Party"));
        for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "contextmenu", "touchstart", "touchend", "wheel"]) root.addEventListener(type, e => e.stopPropagation());
        const frame = doc.createElement("div"); Object.assign(frame.style, { position: "fixed", left: "50%", bottom: "0", width: "800px", height: "600px", transform: "translateX(-50%) scale(var(--ui-scale, 1))", transformOrigin: "50% 100%", imageRendering: "pixelated", pointerEvents: "none" });
        panel = doc.createElement("div"); place(panel, 80, 60, 320, 432); Object.assign(panel.style, { backgroundImage: bg, backgroundRepeat: "no-repeat", pointerEvents: "auto" });
        frame.append(panel); root.append(frame); doc.body.append(root);
        d2.onPanelClose = nativeClose;
        doc.addEventListener("d2mod:open-panel", onOtherPanel);
        for (const type of ["keydown", "keyup", "keypress"]) doc.addEventListener(type, key, true);
        draw(); panel.querySelectorAll("[data-party-focus]")[0]?.focus(); return true;
      } catch (_) { close(); return false; }
    }
    return { open, close, isOpen: () => !!root, update(next) { if (root) { model = next; draw(); } } };
  }
  return { create };
})();
