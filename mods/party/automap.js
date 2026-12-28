// 隊伍自動地圖標記：在遊戲原本的 automap（叠圖／角落兩種模式）畫完後疊加隊友、營地角色與傭兵標記。
// 樣式比照原版《暗黑破壞神 2》：隊友綠色十字＋名字、陣亡改暗紅色留在屍體位置、傭兵小號藍色十字不寫名字。
// 超出地圖範圍不畫；名字重疊時錯開或只留較近的；收隊、換場、停用 mod 或關閉設定時立即清乾淨。
const partyAutomapLib = (() => {
  "use strict";

  const LAYER_ID = "d2-automap-party-layer";
  const OTHER_LAYER_ID = "d2-automap-npcs-layer";
  const SVG_NS = "http://www.w3.org/2000/svg";
  const UPDATE_MS = 100; // 每秒約 10 次

  const STYLE = {
    teammate: { color: "#00ff00", text: "#00ff00", radius: 4, outline: 3, outlineAlpha: 0.65, priority: 10, label: true },
    "camp-hero": { color: "#00ff00", text: "#00ff00", radius: 4, outline: 3, outlineAlpha: 0.65, priority: 10, label: true },
    "teammate-down": { color: "#ff5555", text: "#ff6666", radius: 4, outline: 3, outlineAlpha: 0.65, priority: 9, label: true },
    merc: { color: "#80d0ff", text: "#80d0ff", radius: 2.5, outline: 2.5, outlineAlpha: 0.65, priority: 1, label: false },
  };

  function finite(n) { return typeof n === "number" && Number.isFinite(n); }

  function estimateTextWidth(text, fontSize) {
    let w = 0;
    for (const ch of String(text || "")) {
      const code = ch.codePointAt(0) || 0;
      if (code > 0x7f) w += fontSize;
      else if ("iIl1!|.,:;'\" ".includes(ch)) w += fontSize * 0.38;
      else w += fontSize * 0.62;
    }
    return Math.ceil(w + 4);
  }

  function rectsOverlap(a, b, pad = 1) {
    return !(a.x2 + pad <= b.x1 || a.x1 >= b.x2 + pad || a.y2 + pad <= b.y1 || a.y1 >= b.y2 + pad);
  }

  function insideBox(r, box, pad = 1) {
    return r.x1 >= box.x + pad && r.x2 <= box.x + box.w - pad && r.y1 >= box.y + pad && r.y2 <= box.y + box.h - pad;
  }

  function placeLabel(sx, sy, cr, w, h, box, placed) {
    const candidates = [
      { x: Math.round(sx - w / 2), y: Math.round(sy - cr - h - 2) }, // 上方
      { x: Math.round(sx - w / 2), y: Math.round(sy + cr + 2) }, // 下方
      { x: Math.round(sx + cr + 4), y: Math.round(sy - h / 2) }, // 右側
      { x: Math.round(sx - cr - 4 - w), y: Math.round(sy - h / 2) }, // 左側
    ];
    for (const c of candidates) {
      const rect = { x1: c.x, y1: c.y, x2: c.x + w, y2: c.y + h };
      if (!insideBox(rect, box, 1)) continue;
      if (placed.some((p) => rectsOverlap(rect, p, 1))) continue;
      return rect;
    }
    return null;
  }

  function readRectsFromLayer(doc, id) {
    const out = [];
    const el = doc?.getElementById?.(id);
    if (!el || el.style?.display === "none") return out;
    const nodes = el.querySelectorAll?.("[data-am-rect]");
    if (!nodes) return out;
    for (const n of nodes) {
      const raw = n.getAttribute?.("data-am-rect") || n.dataset?.amRect;
      if (!raw) continue;
      const parts = raw.split(",").map(Number);
      if (parts.length === 4 && parts.every(finite)) out.push({ x1: parts[0], y1: parts[1], x2: parts[2], y2: parts[3] });
    }
    return out;
  }

  function resolveView(g, am, doc) {
    if (!g || !am || !am.open || !am.shown || am.mode === "off" || !am.view?.visible || !am.map) return null;
    const screen = g.app?.screen;
    const rect = g.app?.canvas?.getBoundingClientRect?.();
    const sw = finite(screen?.width) && screen.width > 0 ? screen.width : (rect?.width || 800);
    const sh = finite(screen?.height) && screen.height > 0 ? screen.height : (rect?.height || 600);
    const kx = rect && sw > 0 && rect.width > 0 ? rect.width / sw : 1;
    const ky = rect && sh > 0 && rect.height > 0 ? rect.height / sh : 1;
    const ox = rect && finite(rect.left) ? rect.left : 0;
    const oy = rect && finite(rect.top) ? rect.top : 0;
    const isCorner = am.mode === "corner";
    const rawBox = isCorner && am.box && finite(am.box.w) && am.box.w > 0 ? am.box : { x: 0, y: 0, w: sw, h: sh };
    const mapScale = finite(am.map.scale?.x) && am.map.scale.x > 0 ? am.map.scale.x : 1;
    const drawScale = finite(am.drawScale) && am.drawScale > 0 ? am.drawScale : (isCorner ? (am.scale || 1 / 6) * 0.5 : (am.scale || 1 / 6));
    const px = finite(am.map.position?.x) ? am.map.position.x : 0;
    const py = finite(am.map.position?.y) ? am.map.position.y : 0;
    const p = mapScale * drawScale;
    const box = {
      x: Math.round(ox + rawBox.x * kx),
      y: Math.round(oy + rawBox.y * ky),
      w: Math.round(rawBox.w * kx),
      h: Math.round(rawBox.h * ky),
    };
    return {
      mode: am.mode,
      isCorner,
      mapScale,
      drawScale,
      p,
      px,
      py,
      kx,
      ky,
      ox,
      oy,
      box,
      playerX: finite(g.world?.player?.x) ? g.world.player.x : 0,
      playerY: finite(g.world?.player?.y) ? g.world.player.y : 0,
      toScreen(wx, wy) {
        return {
          x: Math.round(ox + (px + wx * p) * kx),
          y: Math.round(oy + (py + wy * p) * ky),
        };
      },
      doc,
    };
  }

  function layoutMarkers(rawItems, view, otherRects = []) {
    const fontSize = view.isCorner ? 10 : 12;
    const labelH = Math.round(fontSize * 1.25);
    const scaleFactor = Math.max(0.85, Math.min(1.5, view.mapScale * ((view.kx + view.ky) / 2)));
    const visible = [];
    for (const item of rawItems) {
      if (!item || !finite(item.x) || !finite(item.y)) continue;
      const spec = STYLE[item.kind];
      if (!spec) continue;
      const pos = view.toScreen(item.x, item.y);
      const cr = Math.max(2, Math.round(spec.radius * scaleFactor * 2) / 2);
      const margin = Math.max(2, cr);
      if (pos.x < view.box.x + margin || pos.x > view.box.x + view.box.w - margin || pos.y < view.box.y + margin || pos.y > view.box.y + view.box.h - margin) continue;
      const dx = item.x - view.playerX, dy = item.y - view.playerY;
      visible.push({
        id: String(item.id || ""),
        kind: item.kind,
        name: spec.label ? String(item.name || "") : "",
        wx: Math.round(item.x),
        wy: Math.round(item.y),
        sx: pos.x,
        sy: pos.y,
        r: cr,
        color: spec.color,
        textColor: spec.text,
        outline: spec.outline,
        outlineAlpha: spec.outlineAlpha,
        priority: spec.priority,
        distSq: dx * dx + dy * dy,
        labelRect: null,
      });
    }
    visible.sort((a, b) => b.priority - a.priority || a.distSq - b.distSq);
    const placed = Array.isArray(otherRects) ? otherRects.slice() : [];
    for (const m of visible) {
      if (!m.name) continue;
      const w = estimateTextWidth(m.name, fontSize);
      const rect = placeLabel(m.sx, m.sy, m.r, w, labelH, view.box, placed);
      if (rect) {
        m.labelRect = rect;
        placed.push(rect);
      }
    }
    return { markers: visible, fontSize, labelH };
  }

  function createEl(doc, tag, svg = false) {
    return svg && typeof doc.createElementNS === "function" ? doc.createElementNS(SVG_NS, tag) : doc.createElement(tag);
  }

  function setAttrs(el, attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (el.setAttribute) el.setAttribute(k, String(v));
      else el[k] = String(v);
    }
  }

  function createOverlay(access, opts = {}) {
    const getItems = typeof opts.getItems === "function" ? opts.getItems : () => [];
    const isEnabled = typeof opts.isEnabled === "function" ? opts.isEnabled : () => true;
    const nowFn = () => (typeof access.now === "function" ? access.now() : Date.now());

    let host = null;
    let clip = null;
    let svg = null;
    let labelsBox = null;
    let hook = null;
    let hookedObj = null;
    let lastAt = -Infinity;
    let lastSig = "";
    let lastReport = { active: false, mode: "off", count: 0, markers: [] };

    function ensureDom(doc) {
      if (!doc?.createElement || !doc?.body?.appendChild) return false;
      if (host && host.parentNode) return true;
      const prev = doc.getElementById?.(LAYER_ID);
      if (prev) try { prev.remove(); } catch {}
      host = createEl(doc, "div");
      host.id = LAYER_ID;
      Object.assign(host.style, {
        position: "fixed",
        inset: "0",
        overflow: "hidden",
        pointerEvents: "none",
        display: "none",
      });
      clip = createEl(doc, "div");
      Object.assign(clip.style, {
        position: "absolute",
        overflow: "hidden",
        pointerEvents: "none",
        left: "0px",
        top: "0px",
        width: "0px",
        height: "0px",
      });
      svg = createEl(doc, "svg", true);
      Object.assign(svg.style, {
        position: "absolute",
        left: "0px",
        top: "0px",
        width: "100%",
        height: "100%",
        overflow: "hidden",
        pointerEvents: "none",
      });
      if (svg.setAttribute) svg.setAttribute("shape-rendering", "crispEdges");
      labelsBox = createEl(doc, "div");
      Object.assign(labelsBox.style, {
        position: "absolute",
        inset: "0",
        overflow: "hidden",
        pointerEvents: "none",
      });
      clip.appendChild(svg);
      clip.appendChild(labelsBox);
      host.appendChild(clip);
      // 緊接在遊戲畫布之後、不設層級：角色、背包、選單等畫面都在後面，會自然蓋住標記（和遊戲自己的自動地圖一樣）
      const stage = doc.getElementById?.("stage");
      if (stage?.parentNode && typeof stage.after === "function") stage.after(host);
      else doc.body.appendChild(host);
      return true;
    }

    function hideDom() {
      if (host) {
        host.style.display = "none";
        if (host.setAttribute) { host.setAttribute("data-count", "0"); host.setAttribute("data-mode", "off"); }
      }
      if (svg) svg.replaceChildren?.();
      if (labelsBox) labelsBox.replaceChildren?.();
      lastSig = "";
      lastReport = { active: false, mode: "off", count: 0, markers: [] };
    }

    function removeDom() {
      hideDom();
      try { host?.remove?.(); } catch {}
      host = clip = svg = labelsBox = null;
    }

    function renderDom(view, layout) {
      const doc = view.doc;
      if (!ensureDom(doc)) return;
      const b = view.box;
      host.style.display = "block";
      setAttrs(host, {
        "data-mode": view.mode,
        "data-count": layout.markers.length,
        "data-box": `${b.x},${b.y},${b.w},${b.h}`,
      });
      Object.assign(clip.style, {
        left: b.x + "px",
        top: b.y + "px",
        width: b.w + "px",
        height: b.h + "px",
      });
      setAttrs(svg, { width: b.w, height: b.h, viewBox: `0 0 ${b.w} ${b.h}` });
      const svgNodes = [];
      const labelNodes = [];
      for (const m of layout.markers) {
        const lx = m.sx - b.x;
        const ly = m.sy - b.y;
        const r = m.r;
        const g = createEl(doc, "g", true);
        setAttrs(g, {
          "data-am-marker": "1",
          "data-kind": m.kind,
          "data-id": m.id,
          "data-name": m.name,
          "data-wx": m.wx,
          "data-wy": m.wy,
          "data-sx": m.sx,
          "data-sy": m.sy,
          "data-color": m.color,
          "data-size": r,
        });
        const d = `M${lx - r} ${ly}L${lx + r} ${ly}M${lx} ${ly - r}L${lx} ${ly + r}`;
        const back = createEl(doc, "path", true);
        setAttrs(back, {
          d,
          fill: "none",
          stroke: `rgba(0,0,0,${m.outlineAlpha})`,
          "stroke-width": m.outline,
          "stroke-linecap": "square",
        });
        const fore = createEl(doc, "path", true);
        setAttrs(fore, {
          d,
          fill: "none",
          stroke: m.color,
          "stroke-width": 1.4,
          "stroke-linecap": "square",
        });
        g.appendChild(back);
        g.appendChild(fore);
        svgNodes.push(g);

        if (m.labelRect) {
          const el = createEl(doc, "div");
          el.textContent = m.name;
          const rBox = m.labelRect;
          setAttrs(el, {
            "data-am-label": "1",
            "data-kind": m.kind,
            "data-id": m.id,
            "data-name": m.name,
            "data-color": m.textColor,
            "data-am-rect": `${rBox.x1},${rBox.y1},${rBox.x2},${rBox.y2}`,
          });
          Object.assign(el.style, {
            position: "absolute",
            left: (rBox.x1 - b.x) + "px",
            top: (rBox.y1 - b.y) + "px",
            font: `${layout.fontSize}px/1.2 'Galmuri11','Microsoft JhengHei','Noto Sans TC',sans-serif`,
            color: m.textColor,
            whiteSpace: "nowrap",
            pointerEvents: "none",
            textShadow: "-1px -1px 0 #000,1px -1px 0 #000,-1px 1px 0 #000,1px 1px 0 #000,0 0 2px #000",
          });
          labelNodes.push(el);
        }
      }
      if (svg.replaceChildren) svg.replaceChildren(...svgNodes);
      else { svg.children = []; for (const n of svgNodes) svg.appendChild?.(n); }
      if (labelsBox.replaceChildren) labelsBox.replaceChildren(...labelNodes);
      else { labelsBox.children = []; for (const n of labelNodes) labelsBox.appendChild?.(n); }
    }

    function update(force = false) {
      const g = access.raw?.();
      if (!g || !isEnabled()) { hideDom(); return lastReport; }
      const am = g.automap;
      const doc = access.document;
      const view = resolveView(g, am, doc);
      if (!view) { hideDom(); return lastReport; }
      const now = nowFn();
      const layoutKey = `${view.mode}|${view.box.x},${view.box.y},${view.box.w},${view.box.h}|${view.p.toFixed(4)}|${g.camp ? "c" : "r"}`;
      const posKey = `${view.px.toFixed(1)},${view.py.toFixed(1)}`;
      const fullSig = `${layoutKey}|${posKey}`;
      const layoutChanged = !lastSig.startsWith(layoutKey + "|");
      if (!force && !layoutChanged && now - lastAt < UPDATE_MS) return lastReport;
      if (!force && fullSig === lastSig && now - lastAt < UPDATE_MS) return lastReport;
      lastAt = now;
      lastSig = fullSig;

      const items = getItems(g) || [];
      const otherRects = readRectsFromLayer(doc, OTHER_LAYER_ID);
      const layout = layoutMarkers(items, view, otherRects);
      renderDom(view, layout);
      lastReport = {
        active: true,
        mode: view.mode,
        box: view.box,
        count: layout.markers.length,
        markers: layout.markers.map((m) => ({
          id: m.id,
          kind: m.kind,
          name: m.name,
          wx: m.wx,
          wy: m.wy,
          sx: m.sx,
          sy: m.sy,
          color: m.color,
          size: m.r,
          hasLabel: !!m.labelRect,
        })),
      };
      return lastReport;
    }

    function ensureHook() {
      const g = access.raw?.();
      const am = g?.automap;
      if (!am || typeof am.render !== "function") return false;
      if (hook && hookedObj === am) return true;
      unhook();
      hook = access.wrap(am, "render", (original) => function (...args) {
        const res = original.apply(this, args);
        try { update(false); } catch {}
        return res;
      });
      hookedObj = hook ? am : null;
      return !!hook;
    }

    function unhook() {
      if (hook) {
        try { hook.restore(); } catch {}
        hook = null;
        hookedObj = null;
      }
    }

    function refresh(force = true) {
      ensureHook();
      return update(force);
    }

    function clear() {
      hideDom();
    }

    function destroy() {
      unhook();
      removeDom();
    }

    return {
      ensureHook,
      refresh,
      clear,
      destroy,
      report: () => lastReport,
    };
  }

  return {
    LAYER_ID,
    STYLE,
    estimateTextWidth,
    layoutMarkers,
    resolveView,
    createOverlay,
  };
})();
