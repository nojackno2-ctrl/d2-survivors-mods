// 共用原版《暗黑破壞神 2》介面元件：右側巔峰面板與展開大畫面都用同一組石板、凹陷格、點陣字與按鈕。
// 只讀玩家電腦上遊戲載入的 ../d2/ui/*.png 與 hud.d2；缺圖時由呼叫端退回原版背包，絕不硬畫假圖。
const paragonD2 = (() => {
  const FONT_FALLBACK = '"Segoe UI","Microsoft JhengHei","Yu Gothic","Malgun Gothic",system-ui,sans-serif';
  const D2_COLORS = {
    white: "#ffffff", gold: "#c7b377", blue: "#6969ff", red: "#ff4d4d",
    green: "#00c800", grey: "#808080", tan: "#c7b377", yellow: "#ffff64"
  };
  const CAT_TEXT_COLOR = { off: "red", def: "blue", uti: "green", spec: "gold" };
  const ASSET_FILES = [
    ["stats", "stats.png", "statsPanel", "--d2-stats"],
    ["tabs", "skilltabs-pal.png", null, null],
    ["btnUp", "button-0.png", null, "--d2-button"],
    ["btnDown", "button-1.png", null, "--d2-button-down"],
    ["lvlUp", "level-0.png", null, "--d2-level-button"],
    ["lvlDown", "level-1.png", null, null],
    ["lvlDis", "level-2.png", null, null],
    ["sqUp", "storebtn-0.png", null, "--d2-blank"],
    ["sqDown", "storebtn-1.png", null, "--d2-blank-down"],
    ["clsUp", "storebtn-10.png", null, null],
    ["clsDown", "storebtn-11.png", null, null]
  ];
  const imgCache = new Map();
  const slabCache = new Map();

  function extractCssUrl(doc, prop) {
    try {
      const view = doc?.defaultView;
      if (!view?.getComputedStyle || !doc.documentElement) return "";
      const raw = view.getComputedStyle(doc.documentElement).getPropertyValue(prop) || "";
      const m = /url\(["']?([^"')]+)["']?\)/.exec(raw);
      return m ? m[1] : "";
    } catch { return ""; }
  }
  function normalizeAssetUrl(u, d2Base) {
    if (!u || typeof u !== "string") return "";
    if (/^(?:https?:|data:|blob:|\/|\.\.\/)/i.test(u)) return u;
    if (u.startsWith("ui/")) return (d2Base || "../d2/") + u;
    return u;
  }
  function resolveAssets(game, doc) {
    const manifest = game?.hud?.d2?.ui?.manifest;
    const statsCss = extractCssUrl(doc, "--d2-stats");
    const baseMatch = /^(.*?\/d2\/)/i.exec(statsCss);
    const d2Base = baseMatch ? baseMatch[1] : "../d2/";
    const urls = {};
    for (const [key, file, mKey, cssVar] of ASSET_FILES) {
      let u = "";
      if (cssVar) u = extractCssUrl(doc, cssVar);
      if (!u && manifest) {
        if (mKey && typeof manifest[mKey] === "string") u = manifest[mKey];
        else if (key === "btnUp" && Array.isArray(manifest.button)) u = manifest.button[0] || "";
        else if (key === "btnDown" && Array.isArray(manifest.button)) u = manifest.button[1] || manifest.button[0] || "";
        else if (key === "lvlUp" && Array.isArray(manifest.levelButton)) u = manifest.levelButton[0] || "";
        else if (key === "lvlDown" && Array.isArray(manifest.levelButton)) u = manifest.levelButton[1] || "";
        else if (key === "lvlDis" && Array.isArray(manifest.levelButton)) u = manifest.levelButton[2] || "";
        else if (key === "sqUp" && Array.isArray(manifest.storeButtons)) u = manifest.storeButtons[0] || "";
        else if (key === "sqDown" && Array.isArray(manifest.storeButtons)) u = manifest.storeButtons[1] || "";
        else if (key === "clsUp" && Array.isArray(manifest.storeButtons)) u = manifest.storeButtons[10] || "";
        else if (key === "clsDown" && Array.isArray(manifest.storeButtons)) u = manifest.storeButtons[11] || "";
      }
      u = normalizeAssetUrl(u, d2Base);
      if (!u) u = `${d2Base}ui/${file}`;
      urls[key] = u;
    }
    return urls;
  }
  function loadImage(doc, url) {
    if (!url) return Promise.resolve(null);
    if (imgCache.has(url)) return imgCache.get(url);
    const view = doc?.defaultView;
    const Img = view?.Image || (typeof Image === "function" ? Image : null);
    if (!Img) return Promise.resolve(null);
    const p = new Promise(resolve => {
      try {
        const img = new Img();
        img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
        img.onerror = () => resolve(null);
        img.src = url;
      } catch { resolve(null); }
    });
    imgCache.set(url, p);
    return p;
  }
  async function preload(game, doc) {
    const urls = resolveAssets(game, doc);
    const keys = Object.keys(urls);
    const loaded = await Promise.all(keys.map(k => loadImage(doc, urls[k])));
    const imgs = {};
    keys.forEach((k, i) => { imgs[k] = loaded[i]; });
    const ok = Boolean(imgs.stats && imgs.btnUp && imgs.lvlUp && imgs.sqUp && imgs.clsUp);
    return { ok, urls, imgs };
  }
  // 以原版 stats.png 的乾淨石板區塊做鏡射無縫平鋪，並用原版外框、內嵌黑格與 skilltabs-pal.png 分頁合成。
  function buildStoneTile(doc, statsImg) {
    const tile = doc.createElement("canvas");
    tile.width = 220; tile.height = 184;
    const ctx = tile.getContext?.("2d");
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = false;
    // 來源：(10, 326, 110, 92) 為 stats.png 左下乾淨石板，無織紋與方框
    ctx.drawImage(statsImg, 10, 326, 110, 92, 0, 0, 110, 92);
    ctx.save(); ctx.translate(220, 0); ctx.scale(-1, 1);
    ctx.drawImage(statsImg, 10, 326, 110, 92, 0, 0, 110, 92);
    ctx.restore();
    ctx.save(); ctx.translate(0, 184); ctx.scale(1, -1);
    ctx.drawImage(statsImg, 10, 326, 110, 92, 0, 0, 110, 92);
    ctx.restore();
    ctx.save(); ctx.translate(220, 184); ctx.scale(-1, -1);
    ctx.drawImage(statsImg, 10, 326, 110, 92, 0, 0, 110, 92);
    ctx.restore();
    return tile;
  }
  function drawRecessedBox(ctx, statsImg, x, y, w, h) {
    if (w < 8 || h < 8) return;
    // 9-slice 來源：stats.png 右上無分隔線單一黑框 (191, 7, 120, 21) 與較高黑框內部石紋 (195, 35, 100, 30)
    const sx = 191, sy = 7, sw = 120, sh = 21, b = 3;
    for (let iy = y + b; iy < y + h - b; iy += Math.min(30, y + h - b - iy)) {
      const ch = Math.min(30, y + h - b - iy);
      for (let ix = x + b; ix < x + w - b; ix += Math.min(100, x + w - b - ix)) {
        const cw = Math.min(100, x + w - b - ix);
        ctx.drawImage(statsImg, 195, 35, cw, ch, ix, iy, cw, ch);
      }
    }
    ctx.drawImage(statsImg, sx + b, sy, sw - 2 * b, b, x + b, y, w - 2 * b, b);
    ctx.drawImage(statsImg, sx + b, sy + sh - b, sw - 2 * b, b, x + b, y + h - b, w - 2 * b, b);
    ctx.drawImage(statsImg, sx, sy + b, b, sh - 2 * b, x, y + b, b, h - 2 * b);
    ctx.drawImage(statsImg, sx + sw - b, sy + b, b, sh - 2 * b, x + w - b, y + b, b, h - 2 * b);
    ctx.drawImage(statsImg, sx, sy, b, b, x, y, b, b);
    ctx.drawImage(statsImg, sx + sw - b, sy, b, b, x + w - b, y, b, b);
    ctx.drawImage(statsImg, sx, sy + sh - b, b, b, x, y + h - b, b, b);
    ctx.drawImage(statsImg, sx + sw - b, sy + sh - b, b, b, x + w - b, y + h - b, b, b);
  }
  function composeSlab(doc, imgs, w, h, boxes = [], key = "") {
    if (!imgs?.stats || !doc?.createElement) return "";
    const ck = key || `${w}x${h}:${JSON.stringify(boxes)}`;
    if (slabCache.has(ck)) return slabCache.get(ck);
    try {
      const canvas = doc.createElement("canvas");
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext?.("2d");
      if (!ctx || typeof canvas.toDataURL !== "function") return "";
      ctx.imageSmoothingEnabled = false;
      const tile = buildStoneTile(doc, imgs.stats);
      if (tile) {
        for (let ty = 0; ty < h; ty += tile.height) {
          for (let tx = 0; tx < w; tx += tile.width) {
            ctx.drawImage(tile, tx, ty);
          }
        }
      }
      // 外框與頂部黃銅角飾（直接取自 stats.png）
      const st = imgs.stats;
      ctx.drawImage(st, 10, 0, 300, 4, 0, 0, w, 4);
      ctx.drawImage(st, 10, 428, 300, 4, 0, h - 4, w, 4);
      ctx.drawImage(st, 0, 100, 4, 200, 0, 0, 4, h);
      ctx.drawImage(st, 316, 100, 4, 200, w - 4, 0, 4, h);
      ctx.drawImage(st, 0, 0, 10, 10, 0, 0, 10, 10);
      ctx.drawImage(st, 310, 0, 10, 10, w - 10, 0, 10, 10);
      for (const bx of boxes) {
        if (bx.type === "close") ctx.drawImage(st, 126, 387, 36, 36, bx.x - 2, bx.y - 2, 36, 36);
        else drawRecessedBox(ctx, st, bx.x, bx.y, bx.w, bx.h);
      }
      const url = canvas.toDataURL("image/png");
      slabCache.set(ck, url);
      return url;
    } catch { return ""; }
  }
  // 產生單個凹陷黑框圖片（用於動態清單或節點清單列）
  function boxCssUrl(doc, imgs, w, h) {
    if (!imgs?.stats || !doc?.createElement) return "";
    const ck = `box:${w}x${h}`;
    if (slabCache.has(ck)) return slabCache.get(ck);
    try {
      const canvas = doc.createElement("canvas");
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext?.("2d");
      if (!ctx || typeof canvas.toDataURL !== "function") return "";
      ctx.imageSmoothingEnabled = false;
      drawRecessedBox(ctx, imgs.stats, 0, 0, w, h);
      const url = canvas.toDataURL("image/png");
      slabCache.set(ck, url);
      return url;
    } catch { return ""; }
  }
  // 產生單個右側石頭分頁（直接切 skilltabs-pal.png 230,108,90,108）
  function tabCssUrl(doc, imgs, w, h) {
    if (!imgs?.tabs || !doc?.createElement) return "";
    const ck = `tab:${w}x${h}`;
    if (slabCache.has(ck)) return slabCache.get(ck);
    try {
      const canvas = doc.createElement("canvas");
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext?.("2d");
      if (!ctx || typeof canvas.toDataURL !== "function") return "";
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(imgs.tabs, 230, 108, 90, 108, 0, 0, w, h);
      const url = canvas.toDataURL("image/png");
      slabCache.set(ck, url);
      return url;
    } catch { return ""; }
  }
  // 產生裁去頂部 1px 白邊的 storebtn-10 / 11 關閉鈕圖示（若無 canvas 則回傳原 url）
  function cropStoreBtn(doc, img, fallbackUrl, ck) {
    if (!img || !doc?.createElement) return fallbackUrl || "";
    if (slabCache.has(ck)) return slabCache.get(ck);
    try {
      const c = doc.createElement("canvas");
      c.width = 32; c.height = 32;
      const ctx = c.getContext?.("2d");
      if (!ctx || typeof c.toDataURL !== "function") return fallbackUrl || "";
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 1, 32, 31, 0, 0, 32, 32);
      const url = c.toDataURL("image/png");
      slabCache.set(ck, url);
      return url;
    } catch { return fallbackUrl || ""; }
  }
  // 用遊戲自己的點陣字畫布（hud.d2.canvas），保留 .d2-text 讓工具包清晰中文字正常套用 data-w 與向量重繪。
  const FONT_CHAIN = ["font16", "font8", "font6"];
  function pickFont(d2, str, requested, maxWidth) {
    if (!d2?.ui?.fonts || maxWidth <= 0) return requested;
    const start = Math.max(0, FONT_CHAIN.indexOf(requested));
    for (let i = start; i < FONT_CHAIN.length; i++) {
      const name = FONT_CHAIN[i];
      const w = d2.ui.fonts[name]?.width?.(str);
      if (typeof w === "number" && w <= maxWidth) return name;
    }
    return "font6";
  }
  function d2Text(doc, game, text, font = "font8", color = "white", maxWidth = 0) {
    const str = String(text ?? "");
    const d2 = game?.hud?.d2;
    if (d2 && typeof d2.canvas === "function") {
      try {
        const useFont = pickFont(d2, str, font, maxWidth);
        const node = d2.canvas(str, useFont, color);
        if (node) {
          if (node.classList?.add) node.classList.add("d2-text", "pg-d2t");
          else node.className = ((node.className || "") + " d2-text pg-d2t").trim();
          const logicalW = Number(node.getAttribute?.("data-w")) || d2.ui?.fonts?.[useFont]?.width?.(str) || node.width || 0;
          if (maxWidth > 0 && logicalW > maxWidth && node.style) {
            node.style.width = `${maxWidth}px`;
            node.style.height = "auto";
          }
          return node;
        }
      } catch {}
    }
    const span = doc.createElement("span");
    span.className = "pg-d2t-fb";
    span.textContent = str;
    if (span.style) {
      span.style.color = D2_COLORS[color] || color || "#fff";
      span.style.fontFamily = FONT_FALLBACK;
      span.style.fontSize = font === "font16" ? "13px" : font === "fontexocet10" ? "11px" : "11px";
    }
    return span;
  }
  function setText(host, doc, game, text, font = "font8", color = "white", maxWidth = 0) {
    const sig = `${font}|${color}|${maxWidth}|${text}`;
    if (host.dataset && host.dataset.pgTextSig === sig) return;
    if (host.dataset) host.dataset.pgTextSig = sig;
    host.replaceChildren(d2Text(doc, game, text, font, color, maxWidth));
  }
  function applySkillIcon(el, spec, size) {
    if (!spec || !el?.style) return;
    const [sheet, n] = spec, k = size / 48;
    el.style.backgroundImage = `url("../d2/ui/skillicons-${sheet}.png")`;
    el.style.backgroundSize = `${480 * k}px auto`;
    el.style.backgroundPosition = `${-(n % 10) * size}px ${-Math.floor(n / 10) * size}px`;
    el.style.backgroundRepeat = "no-repeat";
    el.style.imageRendering = "pixelated";
  }
  function bindHover(el, game, getLines) {
    const d2 = game?.hud?.d2;
    if (!el || !d2 || typeof d2.showHover !== "function") return;
    el.addEventListener("pointerenter", e => {
      if (e?.pointerType === "touch") return;
      const lines = typeof getLines === "function" ? getLines() : null;
      if (lines?.length) try { d2.showHover(el, lines); } catch {}
    });
    el.addEventListener("pointerleave", e => {
      if (e?.pointerType === "touch") return;
      try { d2.hideHover?.(); } catch {}
    });
  }
  function hideHover(game) {
    try { game?.hud?.d2?.hideHover?.(); } catch {}
  }
  const stepOf = e => (e?.ctrlKey || e?.metaKey) ? 1e9 : e?.shiftKey ? 10 : 1;
  function bindRepeat(btn, fn, isAlive, view) {
    let timer = 0;
    const stop = () => { view?.clearTimeout?.(timer); timer = 0; };
    btn.addEventListener("pointerdown", e => {
      if (e?.button || btn.disabled) return;
      delete btn.dataset.held;
      const amount = stepOf(e);
      let n = 0;
      stop();
      const go = () => {
        if (!isAlive() || btn.disabled) return stop();
        btn.dataset.held = "1";
        fn(amount * (++n > 25 ? 5 : 1));
        if (!isAlive() || btn.disabled) return stop();
        timer = view?.setTimeout?.(go, 70) || 0;
      };
      timer = view?.setTimeout?.(go, 380) || 0;
    });
    for (const ev of ["pointerup", "pointerleave", "pointercancel", "blur"]) btn.addEventListener(ev, stop);
    btn.addEventListener("click", e => {
      if (btn.dataset.held) { delete btn.dataset.held; return; }
      if (!btn.disabled) fn(stepOf(e));
    });
    return stop;
  }
  // 原版藍條：無 CSS 漸層，純像素高光／本體／陰影（搭配 stats.png 凹陷黑框）
  function makeBlueBar(doc, x, y, w, h) {
    const wrap = doc.createElement("div");
    wrap.className = "pgd2-bar";
    Object.assign(wrap.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    const fill = doc.createElement("div");
    fill.className = "pgd2-bar-fill";
    wrap.append(fill);
    return { wrap, fill };
  }
  // 遊戲有全域樣式「.overlay button」（邊框 2px、內距 8px 16px、背景重設），優先權高於單一類別；按鈕一律加上 .pgd2 前綴才不會被撐寬。
  const BASE_CSS = `
.pgd2,.pgd2 *{box-sizing:border-box}
.pgd2{position:relative;image-rendering:pixelated;-webkit-user-select:none;user-select:none;color:#fff;font-family:${FONT_FALLBACK}}
.pgd2-abs{position:absolute}
.pgd2-center{display:flex;align-items:center;justify-content:center;overflow:hidden;white-space:nowrap}
.pgd2-left{display:flex;align-items:center;justify-content:flex-start;overflow:hidden;white-space:nowrap}
.pgd2-right{display:flex;align-items:center;justify-content:flex-end;overflow:hidden;white-space:nowrap}
.pg-d2t{display:block;image-rendering:pixelated;pointer-events:none;flex:none}
canvas.d2-text[data-w]{width:attr(data-w px);image-rendering:auto}
.pg-d2t-fb{display:block;line-height:1.1;pointer-events:none;white-space:nowrap}
.pgd2-bar{position:absolute;background:#050505;border-top:1px solid #3c3c3c;border-left:1px solid #3c3c3c;border-right:1px solid #96875c;border-bottom:1px solid #96875c;overflow:hidden}
.pgd2-bar-fill{position:absolute;left:0;top:0;bottom:0;width:0;background:#2454b8;border-top:2px solid #5c92f0;border-bottom:2px solid #0d2459}
.pgd2 .pgd2-stone-btn{all:unset;box-sizing:border-box;position:absolute;display:flex;align-items:center;justify-content:center;background-repeat:no-repeat;background-size:100% 100%;background-position:0 0;cursor:pointer;overflow:hidden;padding:0 3px}
.pgd2 .pgd2-stone-btn:active:not([disabled]),.pgd2 .pgd2-stone-btn.pressed:not([disabled]){background-image:var(--pgd2-btn-down)!important}
.pgd2 .pgd2-stone-btn:active:not([disabled])>.pg-d2t,.pgd2 .pgd2-stone-btn:active:not([disabled])>.pg-d2t-fb{transform:translate(-1px,1px)}
.pgd2 .pgd2-stone-btn[disabled]{filter:grayscale(1) brightness(.55);cursor:default;pointer-events:none}
.pgd2 .pgd2-stone-btn.warn{filter:sepia(.35) saturate(2.2) hue-rotate(-35deg)}
.pgd2 .pgd2-plus{all:unset;box-sizing:border-box;position:absolute;background-repeat:no-repeat;background-size:100% 100%;cursor:pointer}
.pgd2 .pgd2-plus:active:not([disabled]){background-image:var(--pgd2-lvl-down)!important}
.pgd2 .pgd2-plus[disabled]{background-image:var(--pgd2-lvl-dis)!important;cursor:default}
.pgd2 .pgd2-minus{all:unset;box-sizing:border-box;position:absolute;display:flex;align-items:center;justify-content:center;background-repeat:no-repeat;background-size:100% 100%;cursor:pointer;color:#dcd2be;font:bold 14px/1 Georgia,serif;text-shadow:1px 1px #000}
.pgd2 .pgd2-minus:active:not([disabled]){background-image:var(--pgd2-sq-down)!important;transform:translate(-1px,1px)}
.pgd2 .pgd2-minus[disabled]{filter:grayscale(1) brightness(.5);cursor:default}
.pgd2 .pgd2-close{all:unset;box-sizing:border-box;position:absolute;width:32px;height:32px;background-repeat:no-repeat;background-size:100% 100%;cursor:pointer;display:flex;align-items:center;justify-content:center;color:#c7b377;font:20px/1 Georgia,serif}
.pgd2 .pgd2-close:active{background-image:var(--pgd2-cls-down)!important}
.pgd2 .pgd2-tab{all:unset;box-sizing:border-box;position:absolute;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;background-repeat:no-repeat;background-size:100% 100%;cursor:pointer;filter:brightness(.85)}
.pgd2 .pgd2-tab.on{filter:brightness(1.38)}
.pgd2 .pgd2-tab:hover:not(.on){filter:brightness(1.08)}
.pgd2-ico{position:absolute;background-color:#0b0907;border:1px solid #96875c;box-shadow:inset 0 0 0 1px #000}
.pgd2 .pgd2-node-ico{all:unset;box-sizing:border-box;position:absolute;background-color:#0b0907;border-top:1px solid #b5a36e;border-left:1px solid #b5a36e;border-right:1px solid #5a4c2a;border-bottom:1px solid #5a4c2a;cursor:pointer;display:flex;align-items:center;justify-content:center;overflow:hidden}
.pgd2 .pgd2-node-ico:hover:not([disabled]){filter:brightness(1.18)}
.pgd2 .pgd2-node-ico[disabled]{cursor:default;filter:brightness(.7)}
.pgd2-rank-badge{position:absolute;right:1px;bottom:1px;padding:0 2px;background:rgba(0,0,0,.85);border:1px solid #6b5a35;line-height:1;pointer-events:none}
.pgd2 .pgd2-plus:focus-visible,.pgd2 .pgd2-minus:focus-visible,.pgd2 .pgd2-stone-btn:focus-visible,.pgd2 .pgd2-tab:focus-visible,.pgd2 .pgd2-close:focus-visible,.pgd2 .pgd2-node-ico:focus-visible{outline:1px solid #e6c97f;outline-offset:-1px}
`;
  function applyVars(el, assets) {
    const u = assets?.urls || {};
    const set = (k, v) => { if (v && el?.style?.setProperty) el.style.setProperty(k, `url("${v}")`); };
    set("--pgd2-btn-up", u.btnUp); set("--pgd2-btn-down", u.btnDown || u.btnUp);
    set("--pgd2-lvl-up", u.lvlUp); set("--pgd2-lvl-down", u.lvlDown || u.lvlUp); set("--pgd2-lvl-dis", u.lvlDis || u.lvlUp);
    set("--pgd2-sq-up", u.sqUp); set("--pgd2-sq-down", u.sqDown || u.sqUp);
    set("--pgd2-cls-up", u.clsUp); set("--pgd2-cls-down", u.clsDown || u.clsUp);
  }
  function makeStoneBtn(doc, game, assets, rect, label, onClick, opts = {}) {
    const b = doc.createElement("button");
    b.type = "button";
    b.className = "pgd2-stone-btn" + (opts.cls ? " " + opts.cls : "");
    if (opts.id) b.dataset.paragonFocus = opts.id;
    Object.assign(b.style, { left: `${rect[0]}px`, top: `${rect[1]}px`, width: `${rect[2]}px`, height: `${rect[3]}px` });
    if (assets?.urls?.btnUp) b.style.backgroundImage = `url("${assets.urls.btnUp}")`;
    const color = opts.color || "white";
    setText(b, doc, game, label, opts.font || "font8", color, Math.max(20, rect[2] - 8));
    if (opts.title) b.title = opts.title;
    if (onClick) b.addEventListener("click", () => { if (!b.disabled) { hideHover(game); onClick(); } });
    if (opts.hover) bindHover(b, game, opts.hover);
    return b;
  }
  function makePlusBtn(doc, assets, rect, id, title, onStep, isAlive, view) {
    const b = doc.createElement("button");
    b.type = "button";
    b.className = "pgd2-plus";
    if (id) b.dataset.paragonFocus = id;
    Object.assign(b.style, { left: `${rect[0]}px`, top: `${rect[1]}px`, width: `${rect[2]}px`, height: `${rect[3]}px` });
    if (assets?.urls?.lvlUp) b.style.backgroundImage = `url("${assets.urls.lvlUp}")`;
    if (title) b.title = title;
    const stop = bindRepeat(b, onStep, isAlive, view);
    return { el: b, stop };
  }
  function makeMinusBtn(doc, assets, rect, id, title, onStep, isAlive, view) {
    const b = doc.createElement("button");
    b.type = "button";
    b.className = "pgd2-minus";
    if (id) b.dataset.paragonFocus = id;
    b.textContent = "−";
    Object.assign(b.style, { left: `${rect[0]}px`, top: `${rect[1]}px`, width: `${rect[2]}px`, height: `${rect[3]}px` });
    if (assets?.urls?.sqUp) b.style.backgroundImage = `url("${assets.urls.sqUp}")`;
    if (title) b.title = title;
    const stop = bindRepeat(b, onStep, isAlive, view);
    return { el: b, stop };
  }
  function makeCloseBtn(doc, game, assets, rect, id, title, onClick) {
    const b = doc.createElement("button");
    b.type = "button";
    b.className = "pgd2-close";
    if (id) b.dataset.paragonFocus = id;
    Object.assign(b.style, { left: `${rect[0]}px`, top: `${rect[1]}px`, width: `${rect[2]}px`, height: `${rect[3]}px` });
    const up = cropStoreBtn(doc, assets?.imgs?.clsUp, assets?.urls?.clsUp, "clsUp32");
    const dn = cropStoreBtn(doc, assets?.imgs?.clsDown, assets?.urls?.clsDown || assets?.urls?.clsUp, "clsDown32");
    if (up) {
      b.style.backgroundImage = `url("${up}")`;
      if (dn && b.style.setProperty) b.style.setProperty("--pgd2-cls-down", `url("${dn}")`);
    } else {
      b.textContent = "×";
    }
    b.setAttribute("aria-label", title || "Close");
    if (title) b.title = title;
    b.addEventListener("click", () => { hideHover(game); onClick?.(); });
    bindHover(b, game, () => [{ text: title || "Close (Esc)", color: "white" }]);
    return b;
  }
  return {
    BASE_CSS, D2_COLORS, CAT_TEXT_COLOR, resolveAssets, preload, composeSlab, boxCssUrl, tabCssUrl,
    d2Text, setText, applySkillIcon, bindHover, hideHover, bindRepeat, makeBlueBar, applyVars,
    makeStoneBtn, makePlusBtn, makeMinusBtn, makeCloseBtn
  };
})();
