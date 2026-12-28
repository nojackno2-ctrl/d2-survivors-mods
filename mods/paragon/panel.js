// 巔峰畫面：一頁看完四大類與傳奇節點。字型與技能圖示都用遊戲在玩家電腦上的檔案，沒有圖也能操作。
const paragonPanel = (() => {
  const W = 1160, H = 690, GOLD = "#c7b377", DIM = "#9b8e73";
  const CAT_COLORS = {
    off: { main: "#e05a4a", bright: "#ff9b8a", glow: "rgba(224,90,74,.55)", bg: "rgba(224,90,74,.20)" },
    def: { main: "#4d9ae6", bright: "#8ecaff", glow: "rgba(77,154,230,.55)", bg: "rgba(77,154,230,.20)" },
    uti: { main: "#58c264", bright: "#8ce896", glow: "rgba(88,194,100,.52)", bg: "rgba(88,194,100,.18)" },
    spec: { main: "#e6b84c", bright: "#ffdd7d", glow: "rgba(230,184,76,.55)", bg: "rgba(230,184,76,.20)" }
  };
  const CSS = `
.pg{--num-font:"Segoe UI","Microsoft JhengHei","Yu Gothic","Malgun Gothic",system-ui,sans-serif;--cat:#ea9332;--cat-bright:#ffae24;--cat-glow:rgba(234,147,50,.55);--cat-bg:rgba(224,128,44,.22);position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;background:rgba(0,0,0,.74);pointer-events:auto;font-family:var(--num-font);color:#e2d9c6;-webkit-user-select:none;user-select:none;font-variant-numeric:tabular-nums}
.pg *{box-sizing:border-box}
.pg-cat-off{--cat:${CAT_COLORS.off.main};--cat-bright:${CAT_COLORS.off.bright};--cat-glow:${CAT_COLORS.off.glow};--cat-bg:${CAT_COLORS.off.bg}}
.pg-cat-def{--cat:${CAT_COLORS.def.main};--cat-bright:${CAT_COLORS.def.bright};--cat-glow:${CAT_COLORS.def.glow};--cat-bg:${CAT_COLORS.def.bg}}
.pg-cat-uti{--cat:${CAT_COLORS.uti.main};--cat-bright:${CAT_COLORS.uti.bright};--cat-glow:${CAT_COLORS.uti.glow};--cat-bg:${CAT_COLORS.uti.bg}}
.pg-cat-spec{--cat:${CAT_COLORS.spec.main};--cat-bright:${CAT_COLORS.spec.bright};--cat-glow:${CAT_COLORS.spec.glow};--cat-bg:${CAT_COLORS.spec.bg}}
.pg-box{position:relative;width:${W}px;height:${H}px;flex:none;padding:14px 24px 16px;background:radial-gradient(ellipse at 50% 0,#332618 0,#18120c 44%,#0c0907 100%);border:2px solid #7c6438;box-shadow:0 0 0 1px #000,inset 0 0 0 1px #000,inset 0 0 0 3px #42331b,inset 0 0 42px rgba(0,0,0,.65),0 22px 70px #000;display:grid;grid-template-rows:100px 20px 274px minmax(172px,1fr) 40px;gap:9px;overflow:hidden}
.pg-head{display:grid;grid-template-columns:1fr 330px 1fr;align-items:center;gap:8px;min-height:0;padding-bottom:2px}
.pg-head-left{min-width:0}
.pg-title{font-family:var(--title-font,serif);font-size:28px;color:${GOLD};letter-spacing:1.5px;text-shadow:0 2px 4px #000,0 0 12px rgba(199,179,119,.18);line-height:1.15;white-space:nowrap}
.pg-sub{margin-top:6px;font-size:13.5px;color:${DIM};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pg-center{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-width:0}
.pg-gem-wrap{position:relative;display:grid;place-items:center;width:100%;height:62px}
.pg-gem-wrap::before,.pg-gem-wrap::after{content:"";position:absolute;top:50%;width:52px;height:1px;background:linear-gradient(90deg,transparent,${GOLD})}
.pg-gem-wrap::before{right:calc(50% + 48px)}.pg-gem-wrap::after{left:calc(50% + 48px);transform:scaleX(-1)}
.pg-gem{position:relative;width:52px;height:52px;margin:0 auto;transform:rotate(45deg);background:linear-gradient(135deg,#992616,#480e09 55%,#1f0604);border:2px solid #e0c47e;box-shadow:0 0 0 3px #1a130a,0 0 0 4px #7a6236,inset 0 0 14px rgba(255,140,70,.35),0 0 24px rgba(214,92,40,.5)}
.pg-gem b{position:absolute;inset:-18px;display:grid;place-items:center;transform:rotate(-45deg);font-family:var(--num-font);font-size:20px;font-weight:700;color:#fff4d6;text-shadow:0 0 8px #d65c28,0 2px 3px #000;line-height:1}
.pg-auto{font-family:var(--num-font);font-size:12.5px;font-weight:600;color:#f0d68a;letter-spacing:.2px;text-shadow:0 1px 3px #000;white-space:nowrap;text-align:center;line-height:1.25}
.pg-right{text-align:right;padding-right:46px;min-width:0}
.pg-left{font-size:13.5px;color:${DIM};letter-spacing:.3px}.pg-left b{display:block;font-family:var(--num-font);font-size:32px;line-height:1.08;margin-top:2px;font-weight:700;color:#82eb6d;text-shadow:0 0 12px rgba(80,210,60,.42),0 2px 2px #000}.pg-left.none b{color:#706757;text-shadow:none}
.pg-xp{position:relative;height:20px;background:#070504;border:1px solid #594726;box-shadow:inset 0 1px 4px #000;overflow:hidden}
.pg-xp i{position:absolute;inset:0 auto 0 0;background:linear-gradient(#f5cb64,#b86f20 55%,#743e12);box-shadow:inset 0 1px 0 rgba(255,245,200,.4)}
.pg-xp span{position:absolute;inset:0;display:grid;place-items:center;font:600 12px/1 var(--num-font);color:#fff8e6;letter-spacing:.3px;text-shadow:0 1px 2px #000,0 0 3px #000}
.pg-cols{display:grid;grid-template-columns:repeat(4,1fr);gap:11px;min-height:0}
.pg-col{background:linear-gradient(180deg,rgba(26,20,13,.88),rgba(8,6,4,.75));border:1px solid #4c3b1f;box-shadow:inset 0 0 0 1px #000,0 2px 6px rgba(0,0,0,.45);display:grid;grid-template-rows:34px repeat(4,1fr);min-height:0;overflow:hidden}
.pg-col h3{margin:0;padding:0 11px;display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:16px;font-weight:400;color:${GOLD};background:linear-gradient(90deg,rgba(122,98,54,.44),rgba(122,98,54,.1));border-bottom:1px solid #4c3b1f}
.pg-col h3 div{font-family:var(--title-font,serif);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pg-col h3 span{font-family:var(--num-font);font-size:12.5px;color:#7a705f;white-space:nowrap;flex:none}.pg-col h3 span.on{color:#82eb6d;text-shadow:0 0 6px rgba(130,235,109,.3)}
.pg-row{display:grid;grid-template-columns:38px 1fr 56px;gap:8px;align-items:center;padding:0 9px;border-bottom:1px solid rgba(76,59,31,.42);min-height:0}.pg-row:last-child{border:0}
.pg-ico{width:38px;height:38px;border:1px solid #6a5632;background-color:#1a120b;background-repeat:no-repeat;box-shadow:inset 0 0 0 1px rgba(0,0,0,.6),0 1px 3px #000;flex:none}
.pg-name{font-size:13.5px;color:#e2d9c6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.25}
.pg-val{display:flex;justify-content:space-between;align-items:baseline;gap:6px;font-family:var(--num-font);font-size:12px;margin-top:3px;color:#a89c84;white-space:nowrap}.pg-val b{font-weight:700;color:#9ea6ff}.pg-val b.zero{color:#756b5b;font-weight:400}
.pg-bar{height:4px;margin-top:4px;background:#080605;border:1px solid #352915}.pg-bar i{display:block;height:100%;background:linear-gradient(90deg,#8a6a2a,#ecc462)}
.pg-btns{display:flex;gap:4px}
.pg-b{all:unset;box-sizing:border-box;width:26px;height:26px;display:grid;place-items:center;font:18px/1 Georgia,serif;color:#f3e0b3;cursor:pointer;background:linear-gradient(#524024,#2b2012);border:1px solid #846a3b;box-shadow:inset 0 1px 0 rgba(255,235,180,.28),0 1px 2px #000}
.pg-b:hover{background:linear-gradient(#745c34,#3e2f1a);color:#fff;border-color:#bfa062}.pg-b:active{transform:translateY(1px);background:#241b0f}
.pg-b[disabled]{opacity:.28;cursor:default;pointer-events:none}
.pg-b:focus-visible,.pg-act:focus-visible,.pg-slot:focus-visible,.pg-card:focus-visible,.pg-x:focus-visible{outline:1px solid rgba(255,230,170,.78);outline-offset:2px}
.pg-nodes{display:grid;grid-template-rows:24px 1fr;gap:6px;min-height:0;overflow:hidden}
.pg-nodes h3{margin:0;display:flex;align-items:baseline;gap:12px;font-size:17px;font-weight:400;color:${GOLD};text-shadow:0 1px 2px #000}
.pg-nodes h3 div{font-family:var(--title-font,serif)}.pg-nodes h3 span{font-family:var(--num-font);font-size:13px;color:#7a705f}.pg-nodes h3 span.on{color:#82eb6d;text-shadow:0 0 6px rgba(130,235,109,.3)}
.pg-slots{display:grid;grid-template-columns:repeat(5,1fr);gap:11px;min-height:0}
.pg-node{position:relative;display:grid;grid-template-rows:66px 20px minmax(36px,1fr) 26px;justify-items:center;align-items:center;padding:8px 10px 8px;background:linear-gradient(180deg,rgba(24,18,12,.86),rgba(8,6,4,.78));border:1px solid #45361c;box-shadow:inset 0 0 0 1px #000;min-height:0;overflow:hidden}
.pg-node.set{border-color:var(--cat);background:radial-gradient(ellipse at 50% 0,var(--cat-bg),rgba(10,8,5,.82) 72%)}
.pg-node.set.inactive{border-color:#594726;background:radial-gradient(ellipse at 50% 0,rgba(120,100,60,.14),rgba(10,8,5,.8) 72%)}
.pg-slot{all:unset;box-sizing:border-box;position:relative;width:48px;height:48px;transform:rotate(45deg);border:2px solid #5f4e2c;background:#120d08;overflow:hidden;cursor:pointer;box-shadow:0 0 0 2px #0b0907,0 0 0 3px #3d3019}
.pg-node.set .pg-slot{border-color:var(--cat);box-shadow:0 0 0 2px #0b0907,0 0 16px var(--cat-glow)}
.pg-node.set.inactive .pg-slot{border-color:#7d6639;box-shadow:0 0 0 2px #0b0907,0 0 8px rgba(125,102,57,.28)}
.pg-node.empty .pg-slot{border-color:#82eb6d;box-shadow:0 0 0 2px #0b0907,0 0 14px rgba(130,235,109,.5)}
.pg-slot:hover{filter:brightness(1.22)}.pg-node.locked .pg-slot{cursor:default;opacity:.52;pointer-events:none}
.pg-slot i{position:absolute;left:50%;top:50%;width:72px;height:72px;transform:translate(-50%,-50%) rotate(-45deg);background-repeat:no-repeat;display:grid;place-items:center;font:700 24px/1 var(--num-font);color:#82eb6d}
.pg-node.set.inactive .pg-slot i{filter:grayscale(.65) brightness(.8)}.pg-node.locked .pg-slot i{color:#b0a38b;font-size:15px}
.pg-nn{font-family:var(--title-font,serif);font-size:15px;color:var(--cat-bright);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;text-shadow:0 1px 2px #000}.pg-node.set.inactive .pg-nn{color:#c9b07c}.pg-node.locked .pg-nn{color:#6b6253}.pg-node.empty .pg-nn{color:#82eb6d;font-family:var(--num-font)}
.pg-ni{font-family:var(--num-font);font-size:12px;line-height:1.28;text-align:center;color:#cdc3b2;align-self:center;max-width:100%;overflow:hidden;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical}.pg-node.set.inactive .pg-ni{color:#8f8470}.pg-node.locked .pg-ni{color:#8b806c}
.pg-rank{display:flex;align-items:center;gap:6px;visibility:hidden}.pg-node.set .pg-rank{visibility:visible}
.pg-rank .pg-b{width:24px;height:24px;font-size:16px}
.pg-pips{display:flex;gap:3px}.pg-pips i{width:9px;height:13px;background:#17110a;border:1px solid #4e3f23}.pg-pips i.on{background:linear-gradient(var(--cat-bright),var(--cat));border-color:var(--cat-bright);box-shadow:0 0 4px var(--cat-glow)}
.pg-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;font-family:var(--num-font);font-size:12.5px;color:${DIM};min-height:0;padding-top:2px}.pg-foot>span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pg-foot div{display:flex;gap:10px;flex:none}
.pg-act{all:unset;box-sizing:border-box;min-width:118px;height:34px;padding:0 16px;display:grid;place-items:center;font-family:var(--num-font);font-size:14px;color:#f3e0b3;cursor:pointer;white-space:nowrap;background:linear-gradient(#524024,#2b2012);border:1px solid #846a3b;box-shadow:inset 0 1px 0 rgba(255,235,180,.28),0 1px 3px #000}
.pg-act:hover{background:linear-gradient(#745c34,#3e2f1a);color:#fff;border-color:#bfa062}.pg-act.warn{border-color:#d44535;color:#ff9b8b;background:linear-gradient(#5a2018,#30100c)}
.pg-x{all:unset;position:absolute;right:18px;top:14px;width:32px;height:32px;display:grid;place-items:center;font:22px/1 Georgia,serif;color:${GOLD};cursor:pointer;border:1px solid #6b5630;background:linear-gradient(#2c2216,#17110a);box-shadow:0 1px 3px #000;z-index:2}.pg-x:hover{color:#fff;border-color:#e6c97f}
.pg-pick{position:absolute;inset:0;display:grid;grid-template-rows:40px 1fr 38px;gap:10px;padding:14px 24px 16px;background:radial-gradient(ellipse at 50% 0,#2c2014 0,#120d08 58%,#080604 100%);z-index:20;overflow:hidden}
.pg-pick h3{margin:0;text-align:center;font-family:var(--title-font,serif);font-size:23px;font-weight:400;color:${GOLD};letter-spacing:1px;border-bottom:1px solid rgba(124,100,56,.45);padding-bottom:6px}
.pg-groups{overflow:auto;padding-right:2px;display:flex;flex-direction:column;gap:11px;min-height:0}
.pg-grp-pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.pg-grp{display:flex;flex-direction:column;gap:6px;min-width:0}
.pg-grp-h{display:flex;align-items:center;gap:8px;font-family:var(--title-font,serif);font-size:15px;color:var(--cat-bright);letter-spacing:.6px;padding-left:2px}
.pg-grp-h::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--cat),transparent);opacity:.55}
.pg-cards{display:grid;grid-template-columns:repeat(4,1fr);grid-auto-rows:min-content;gap:8px}
.pg-cards.c3{grid-template-columns:repeat(3,1fr)}
.pg-cards.c2{grid-template-columns:repeat(2,1fr)}
.pg-card{all:unset;box-sizing:border-box;min-height:76px;display:grid;grid-template-columns:46px 1fr;gap:9px;align-items:center;padding:8px 10px 8px 9px;cursor:pointer;background:linear-gradient(180deg,rgba(24,18,12,.95),rgba(10,8,5,.92));border:1px solid #4a3a1e;border-left:4px solid var(--cat);box-shadow:inset 0 0 0 1px rgba(0,0,0,.5)}
.pg-card:hover{border-color:var(--cat);background:linear-gradient(90deg,var(--cat-bg),rgba(14,10,6,.94))}.pg-card.cur{border-color:var(--cat);box-shadow:0 0 10px var(--cat-glow),inset 0 0 0 1px rgba(0,0,0,.5);background:linear-gradient(90deg,var(--cat-bg),rgba(14,10,6,.94))}.pg-card[disabled]{opacity:.36;pointer-events:none}
.pg-card .pg-ico{width:46px;height:46px;border-color:var(--cat)}.pg-card b{display:block;font-family:var(--title-font,serif);font-weight:400;font-size:15px;color:var(--cat-bright);margin-bottom:2px}.pg-card span{display:block;margin-top:2px;font-family:var(--num-font);font-size:11.5px;line-height:1.25;color:#cdc3b2}.pg-card em{font-style:normal;color:#9ea6ff}
`;
  function create(game, doc) {
    let root = null, shell = null, box = null, refs = null, model = null, actions = null, oldFocus = null, holdTimer = 0, picking = -1;
    const view = doc?.defaultView;
    const el = (tag, cls, text, parent) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.append(e); return e; };
    const put = (e, text) => { if (e.textContent !== text) e.textContent = text; };
    // 技能圖示一格 48 像素，每列 10 格；zoom 用於放大填滿菱形插槽不露黑邊
    const icon = (e, spec, size, zoom = 1) => {
      const [sheet, n] = spec, s = size * zoom, k = s / 48, off = (s - size) / 2;
      e.style.backgroundImage = `url("../d2/ui/skillicons-${sheet}.png")`;
      e.style.backgroundSize = `${480 * k}px auto`;
      e.style.backgroundPosition = `${-(n % 10) * s - off}px ${-Math.floor(n / 10) * s - off}px`;
    };
    const button = (cls, id, text, fn, parent) => { const b = el("button", cls, text, parent); b.type = "button"; b.dataset.paragonFocus = id; b.addEventListener("click", fn); return b; };
    const step = (e) => e.ctrlKey || e.metaKey ? 1e9 : e.shiftKey ? 10 : 1;
    function repeat(b, fn) {
      const stop = () => { view?.clearTimeout?.(holdTimer); holdTimer = 0; };
      b.addEventListener("pointerdown", (e) => { if (e.button) return; delete b.dataset.held; const amount = step(e); let n = 0; stop(); const go = () => { if (!root || b.disabled) return stop(); b.dataset.held = "1"; fn(amount * (++n > 25 ? 5 : 1)); if (!root || b.disabled) return stop(); holdTimer = view?.setTimeout?.(go, 70) || 0; }; holdTimer = view?.setTimeout?.(go, 380) || 0; });
      for (const t of ["pointerup", "pointerleave", "pointercancel", "blur"]) b.addEventListener(t, stop);
      b.addEventListener("click", (e) => { if (b.dataset.held) { delete b.dataset.held; return; } fn(step(e)); });
    }
    function fit() { if (box) box.style.transform = `scale(${Math.min(1.4, ((view?.innerWidth || W) - 20) / W, ((view?.innerHeight || H) - 12) / H)})`; }
    function close() {
      if (!root) return;
      view?.clearTimeout?.(holdTimer); holdTimer = 0; view?.removeEventListener?.("resize", fit);
      for (const type of ["keydown", "keyup", "keypress"]) doc.removeEventListener(type, key, true);
      root.remove(); root = shell = box = refs = null; picking = -1; oldFocus?.focus?.(); oldFocus = null;
    }
    function leave() { close(); actions?.close?.(); }
    function key(e) {
      if (!root) return;
      if (e.type === "keydown") {
        const at = doc.activeElement === root || doc.activeElement?.shadowRoot ? shell.activeElement : doc.activeElement;
        if (e.key === "Escape" || e.code === "Escape") { e.preventDefault(); if (picking >= 0) pick(-1); else leave(); }
        else if (e.key === "Tab") {
          const list = [...(refs.pick || box).querySelectorAll("[data-paragon-focus]")].filter((x) => !x.disabled), i = list.indexOf(at);
          if (list.length) { e.preventDefault(); list[i < 0 ? 0 : (i + (e.shiftKey ? -1 : 1) + list.length) % list.length].focus(); }
        } else if ((e.key === "Enter" || e.key === " ") && at?.dataset?.paragonFocus) { e.preventDefault(); at.click(); }
      }
      if (e.type !== "keyup") e.stopImmediatePropagation();
    }
    function build() {
      const t = model.text, r = refs = { cols: [], nodes: [] };
      const head = el("div", "pg-head", undefined, box), a = el("div", "pg-head-left", undefined, head);
      el("div", "pg-title", t.title, a); r.sub = el("div", "pg-sub", "", a);
      const center = el("div", "pg-center", undefined, head);
      const gemWrap = el("div", "pg-gem-wrap", undefined, center), gem = el("div", "pg-gem", undefined, gemWrap); r.level = el("b", "", "", gem);
      r.auto = el("div", "pg-auto", "", center);
      const right = el("div", "pg-right", undefined, head); r.left = el("div", "pg-left", undefined, right); el("span", "", t.points, r.left); r.leftN = el("b", "", "", r.left);
      const xp = el("div", "pg-xp", undefined, box); r.xpBar = el("i", "", undefined, xp); r.xpText = el("span", "", "", xp);
      const cols = el("div", "pg-cols", undefined, box);
      model.columns.forEach((c, g) => {
        const col = el("div", "pg-col", undefined, cols), h = el("h3", "", undefined, col), out = { rows: [] }; el("div", "", c.name, h); out.left = el("span", "", "", h);
        c.rows.forEach((row, i) => {
          const line = el("div", "pg-row", undefined, col), pic = el("div", "pg-ico", undefined, line), mid = el("div", "", undefined, line), q = {}; mid.style.minWidth = "0"; icon(pic, row.icon, 38, 1.06);
          q.name = el("div", "pg-name", "", mid); if (row.hint) q.name.title = row.hint;
          const v = el("div", "pg-val", undefined, mid); q.value = el("b", "", "", v); q.count = el("span", "", "", v); q.bar = el("i", "", undefined, el("div", "pg-bar", undefined, mid));
          const bs = el("div", "pg-btns", undefined, line); q.minus = el("button", "pg-b", "−", bs); q.plus = el("button", "pg-b", "+", bs); q.minus.dataset.paragonFocus = `minus:${g}:${i}`; q.plus.dataset.paragonFocus = `plus:${g}:${i}`; q.minus.title = q.plus.title = t.stepHint;
          repeat(q.minus, (n) => actions.change(g, i, -n)); repeat(q.plus, (n) => actions.change(g, i, n)); out.rows.push(q);
        });
        r.cols.push(out);
      });
      const nodes = el("div", "pg-nodes", undefined, box), h = el("h3", "", undefined, nodes); el("div", "", t.nodes, h); r.nodeLeft = el("span", "", "", h);
      const slots = el("div", "pg-slots", undefined, nodes);
      model.nodes.forEach((_, i) => {
        const q = { root: el("div", "pg-node", undefined, slots) }; q.slot = button("pg-slot", "slot:" + i, undefined, () => pick(i), q.root); q.icon = el("i", "", "", q.slot); q.name = el("div", "pg-nn", "", q.root); q.info = el("div", "pg-ni", "", q.root);
        const rank = el("div", "pg-rank", undefined, q.root); q.minus = el("button", "pg-b", "−", rank); q.pips = el("div", "pg-pips", undefined, rank); for (let k = 0; k < 5; k++) el("i", "", undefined, q.pips); q.plus = el("button", "pg-b", "+", rank);
        q.minus.dataset.paragonFocus = "nminus:" + i; q.plus.dataset.paragonFocus = "nplus:" + i; repeat(q.minus, (n) => actions.rank(i, -n)); repeat(q.plus, (n) => actions.rank(i, n)); r.nodes.push(q);
      });
      const foot = el("div", "pg-foot", undefined, box); el("span", "", t.stepHint, foot); const right2 = el("div", "", undefined, foot);
      button("pg-act", "average", t.average, () => actions.average(), right2); r.reset = button("pg-act", "reset", t.reset, () => actions.reset(), right2); button("pg-act", "close", t.close, leave, right2);
      const x = button("pg-x", "x", "×", leave, box); x.title = t.close;
    }
    function draw() {
      if (!root || !model) return; const m = model, r = refs;
      put(r.sub, m.sub); put(r.auto, m.autoText || ""); put(r.level, String(m.level)); r.level.style.fontSize = m.level > 9999 ? "15px" : m.level > 999 ? "17px" : "20px";
      put(r.leftN, String(m.left)); r.left.className = "pg-left" + (m.left ? "" : " none"); r.xpBar.style.width = m.percent + "%"; put(r.xpText, m.progress);
      m.columns.forEach((c, g) => { const o = r.cols[g]; put(o.left, c.leftText); o.left.className = c.left ? "on" : ""; c.rows.forEach((row, i) => { const q = o.rows[i]; put(q.name, row.name); if (row.hint) q.name.title = row.hint; put(q.value, row.value); q.value.className = row.points ? "" : "zero"; put(q.count, row.count); q.bar.style.width = row.fill + "%"; q.minus.disabled = !row.points; q.plus.disabled = !row.canAdd; }); });
      put(r.nodeLeft, m.nodeLeftText); r.nodeLeft.className = m.nodeLeft ? "on" : "";
      m.nodes.forEach((n, i) => {
        const q = r.nodes[i], catCls = n.cat ? ` pg-cat-${n.cat}` : "";
        q.root.className = "pg-node " + n.state + (n.inactive ? " inactive" : "") + catCls;
        q.slot.disabled = n.state === "locked"; q.slot.title = n.state === "locked" ? "" : m.text.pick;
        if (n.icon) { icon(q.icon, n.icon, 72, 1.12); put(q.icon, ""); } else { q.icon.style.backgroundImage = "none"; put(q.icon, n.state === "empty" ? "+" : String(n.at)); }
        put(q.name, n.name); put(q.info, n.info);
        [...q.pips.children].forEach((p, k) => { p.className = k < n.rank ? "on" : ""; });
        q.minus.disabled = !n.rank; q.plus.disabled = !n.canAdd;
      });
      put(r.reset, m.resetText); r.reset.className = "pg-act" + (m.confirm ? " warn" : "");
    }
    function pick(i) {
      view?.clearTimeout?.(holdTimer); holdTimer = 0;
      refs.pick?.remove(); refs.pick = null; const was = picking; picking = i;
      if (i < 0) { box.querySelector(`[data-paragon-focus="slot:${was}"]`)?.focus(); return; }
      const t = model.text, p = refs.pick = el("div", "pg-pick", undefined, box);
      el("h3", "", t.pick, p);
      const px = el("button", "pg-x", "×", p); px.type = "button"; px.title = t.back; px.addEventListener("click", () => pick(-1));
      const wrap = el("div", "pg-groups", undefined, p), cur = model.nodes[i].id;
      const renderGroup = (parent, cat, gridCls) => {
        const items = model.choices.filter(n => (n.cat || "spec") === cat);
        if (!items.length) return;
        const grp = el("div", `pg-grp pg-cat-${cat}`, undefined, parent);
        el("div", "pg-grp-h", model.catNames?.[cat] || cat, grp);
        const list = el("div", `pg-cards${gridCls ? " " + gridCls : ""}`, undefined, grp);
        for (const n of items) {
          const used = n.used && n.id !== cur;
          const c = button(`pg-card pg-cat-${cat}` + (n.id === cur ? " cur" : ""), "pick:" + n.id, undefined, () => { pick(-1); actions.pick(i, n.id); }, list);
          c.disabled = used;
          icon(el("div", "pg-ico", undefined, c), n.icon, 46, 1.06);
          const d = el("div", "", undefined, c); d.style.minWidth = "0";
          el("b", "", n.name, d); el("span", "", n.low, d); const h = el("span", "", undefined, d); el("em", "", n.high, h);
        }
      };
      renderGroup(wrap, "off", "");
      renderGroup(wrap, "def", "c3");
      const pair = el("div", "pg-grp-pair", undefined, wrap);
      renderGroup(pair, "uti", "c2");
      renderGroup(pair, "spec", "c2");
      const foot = el("div", "pg-foot", undefined, p); el("span", "", t.pickHint, foot); const bs = el("div", "", undefined, foot);
      if (cur) button("pg-act", "pick:none", t.remove, () => { pick(-1); actions.pick(i, null); }, bs);
      button("pg-act", "pick:back", t.back, () => pick(-1), bs);
      p.querySelector("[data-paragon-focus]:not([disabled])")?.focus();
    }
    function open(next, callbacks) {
      if (root || !doc?.body) return false;
      model = next; actions = callbacks; oldFocus = doc.activeElement;
      try {
        root = el("div"); root.style.position = "fixed"; root.style.inset = "0"; root.style.zIndex = "2147483647"; root.style.pointerEvents = "auto";
        root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", next.text.title); root.dataset.paragon = "1";
        shell = root.attachShadow({ mode: "open" }); el("style", "", CSS, shell); const back = el("div", "pg", undefined, shell); box = el("div", "pg-box", undefined, back);
        back.addEventListener("pointerdown", (e) => { if (e.target === back) leave(); });
        for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "contextmenu", "touchstart", "touchend", "wheel"]) root.addEventListener(type, (e) => e.stopPropagation());
        build(); doc.body.append(root); draw(); fit(); view?.addEventListener?.("resize", fit);
        for (const type of ["keydown", "keyup", "keypress"]) doc.addEventListener(type, key, true);
        box.querySelector("[data-paragon-focus]:not([disabled])")?.focus?.();
        return true;
      } catch (e) { close(); return false; }
    }
    return { open, close, update(next) { if (root) { model = next; draw(); } }, isOpen: () => !!root };
  }
  return { create };
})();
