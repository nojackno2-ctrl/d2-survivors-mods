// 更換營地：把第一章俠盜營地換成第 2～5 章城鎮（素材由工具包從玩家自己的《獄火重生》產生）。
// 只包裝 game 方法，停用時全部還原；不寫任何存檔欄位，專家模式一律用原營地。

const D2_BASE = "../d2/";
const INDEX_FILE = "d2/d2tk-towns/index.json"; // api.game.read 的路徑
const NPCS_FILE = "d2/npcs.json";
const CORE_NPCS = ["charsi", "akara", "kashya", "gheed", "warriv1"];
const RETRY_MS = 2500;
const VEIL_DOWN_SEC = 0.2;
const VEIL_UP_SEC = 0.3;

const TOWNS = {
  "2": {
    act: 2, dir: "act2", audioName: "Lut Gholein", ground: "rocky-waste", ambient: 14605010, smith: "fara",
    name: { "zh-TW": "魯高因", "zh-CN": "魯高因", ja: "ルト・ゴーレイン", ko: "루트 골레인", en: "Lut Gholein" },
    smithName: { "zh-TW": "法拉", "zh-CN": "法拉", ja: "ファラ", ko: "파라", en: "Fara" },
  },
  "3": {
    act: 3, dir: "act3", audioName: "Kurast Docks", ground: "kurast", ambient: 11844272, smith: "hratli",
    name: { "zh-TW": "庫拉斯特海港", "zh-CN": "庫拉斯特海港", ja: "クラストの港", ko: "쿠라스트 부두", en: "Kurast Docks" },
    smithName: { "zh-TW": "赫拉鐵力", "zh-CN": "赫拉鐵力", ja: "フラトリ", ko: "흐라틀리", en: "Hratli" },
  },
  "4": {
    act: 4, dir: "act4", audioName: "Pandemonium Fortress", ground: "outer-steppes", ambient: 8282714, smith: "halbu",
    name: { "zh-TW": "群魔堡壘", "zh-CN": "群魔堡壘", ja: "混沌の砦", ko: "혼돈의 요새", en: "Pandemonium Fortress" },
    smithName: { "zh-TW": "海爾布", "zh-CN": "海爾布", ja: "ハルブ", ko: "할부", en: "Halbu" },
  },
  "5": {
    act: 5, dir: "act5", audioName: "Harrogath", ground: "bloody-foothills", ambient: 14212068, smith: "larzuk",
    name: { "zh-TW": "哈洛加斯", "zh-CN": "哈洛加斯", ja: "ハロガス", ko: "하로개스", en: "Harrogath" },
    smithName: { "zh-TW": "拉蘇克", "zh-CN": "拉蘇克", ja: "ラーザック", ko: "라주크", en: "Larzuk" },
  },
};

const TEXT = {
  building: {
    "zh-TW": "正在背景準備城鎮素材，完成後會自動切換（目前維持原營地）。",
    "zh-CN": "正在背景準備城鎮素材，完成後會自動切換（目前維持原營地）。",
    ja: "街の素材をバックグラウンドで準備中です。完了後に自動で切り替わります（今は元の野営地）。",
    ko: "백그라운드에서 마을 리소스를 준비 중입니다. 완료되면 자동으로 전환됩니다 (현재 원래 캠프 유지).",
    en: "Preparing town assets in the background; camp will switch automatically when ready.",
  },
  failed: {
    "zh-TW": "城鎮素材準備失敗，已維持原營地：",
    "zh-CN": "城鎮素材準備失敗，已維持原營地：",
    ja: "街の素材の準備に失敗したため、元の野営地を維持します：",
    ko: "마을 리소스 준비에 실패해 원래 캠프를 유지합니다: ",
    en: "Failed to prepare town assets, keeping the original camp: ",
  },
  missing: {
    "zh-TW": "找不到城鎮素材。請使用瀏覽器啟動遊戲，並更新至支援城鎮素材的工具包。",
    "zh-CN": "找不到城鎮素材。請使用瀏覽器啟動遊戲，並更新至支援城鎮素材的工具包。",
    ja: "街の素材が見つかりません。ブラウザ版でゲームを起動し、対応する最新ツールキットへ更新してください。",
    ko: "마을 리소스를 찾을 수 없습니다. 브라우저 모드로 게임을 실행하고 최신 툴킷으로 업데이트하세요.",
    en: "Town assets not found. Launch the game in browser mode and update the toolkit.",
  },
  townFailed: {
    "zh-TW": "這個城鎮的素材無法載入，已維持原營地。",
    "zh-CN": "這個城鎮的素材無法載入，已維持原營地。",
    ja: "この街の素材を読み込めないため、元の野営地を維持します。",
    ko: "이 마을 리소스를 불러올 수 없어 원래 캠프를 유지합니다.",
    en: "Could not load this town's assets; keeping the original camp.",
  },
};

const langOf = (api) => {
  const raw = String(api?.lang || "zh-TW");
  if (raw === "zh-CN") return "zh-CN";
  if (raw === "ja" || raw.startsWith("ja-")) return "ja";
  if (raw === "ko" || raw.startsWith("ko-")) return "ko";
  if (raw === "en" || raw.startsWith("en-")) return "en";
  return "zh-TW";
};
const pickText = (table, api) => table[langOf(api)] || table["zh-TW"] || table.en || "";
const townLabel = (meta, entry, api) => {
  const lang = langOf(api);
  if ((lang === "zh-TW" || lang === "zh-CN") && entry?.name?.zh) return entry.name.zh;
  if (lang === "en" && entry?.name?.en) return entry.name.en;
  return pickText(meta.name, api);
};

// 從遊戲原始碼抽出固定寫法對應的匯出名稱（不依賴單一版本的壓縮變數名）
const PATTERNS = {
  assetsLoad: /async function ([\w$]+)\(e\)\{return await [\w$]+\.get\(e\),[\w$]+\.load\(e\)\}/,
  cain: /([\w$]+)=\{id:`cain2`,name:`Deckard Cain`,x:-?\d+,y:-?\d+\}/,
  wanderer: /([\w$]+)=\{id:`darkwanderer`,[^}]*x:-?\d+,y:-?\d+/,
  musicPair: /function ([\w$]+)\(e\)\{e!==[\w$]+&&\([\w$]+=null\),[\w$]+=e,[\w$]+&&[\w$]+\(\),e===`town`\?([\w$]+)\(`Rogue Encampment`,0\)/,
  sfxRules: /function ([\w$]+)\(e\)\{Object\.assign\(([\w$]+),e\)\}function [\w$]+\(e\)\{return\{\[`\$\{e\}\.hit`\]/,
  playSfx: /function ([\w$]+)\(e,t=\{\}\)\{try\{[\w$]+\(e,t\)\}catch\(t\)\{console\.warn\(`Couldn't play /,
  npcAnimCall: /([\w$]+)\(t\.npcs\.find\(t=>t\.id===e\)\.NU\)/,
  makeGridCall: /grid:[\w$]+\(\)\?[\w$]+\(([\w$]+)\(m,t\.file\)/,
  decodeBlockedCall: /blocked:([\w$]+)\(t\.blocked\)/,
  canWalkCall: /canWalk=\(e,t\)=>([\w$]+)\(this\.grid,e,t\)/,
};

function parseImports(source) {
  const map = new Map();
  for (const m of source.matchAll(/import\{([^}]*)\}from["'`]([^"'`]+)["'`]/g)) {
    for (const part of m[1].split(",")) {
      const [orig, local] = part.trim().split(/\s+as\s+/);
      if (orig) map.set(local || orig, { name: orig, file: m[2] });
    }
  }
  return map;
}

function parseExports(source) {
  const map = new Map();
  for (const m of source.matchAll(/export\{([^}]*)\}/g)) {
    for (const part of m[1].split(",")) {
      const [local, as] = part.trim().split(/\s+as\s+/);
      if (local) map.set(local, as || local);
    }
  }
  return map;
}

function decodeBase64(b64) {
  if (typeof atob === "function") {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return Uint8Array.from(Buffer.from(b64, "base64"));
}

// 備用可走格判斷（與遊戲子格 5×5 換算一致）
function fallbackCanWalk(grid, x, y) {
  if (!grid?.blocked || !grid.width || !grid.height) return false;
  const sx = Math.floor(((x / 80 + y / 40) / 2 + 0.5) * 5);
  const sy = Math.floor(((y / 40 - x / 80) / 2 + 0.5) * 5);
  const w = grid.width * 5, h = grid.height * 5;
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return false;
  const bit = sy * w + sx;
  return (grid.blocked[bit >> 3] & (1 << (bit & 7))) === 0;
}

function buildLook(sheet, pages, gap, Texture, Rectangle) {
  const { frameWidth: w, frameHeight: h, columns: cols } = sheet;
  const page = pages[sheet.page];
  const frames = Array.from({ length: sheet.frames }, (_, i) => {
    const fx = sheet.x + (i % cols) * (w + gap);
    const fy = sheet.y + Math.floor(i / cols) * (h + gap);
    return new Texture({ source: page.source, frame: new Rectangle(fx, fy, w, h) });
  });
  return {
    frames,
    anchorX: sheet.originX / w,
    anchorY: sheet.originY / h,
    fps: sheet.fps,
    glow: sheet.glow ? buildLook(sheet.glow, pages, gap, Texture, Rectangle) : null,
  };
}

// 組成遊戲 layCamp 需要的 art 物件，並保留原 manifest 的功能欄位
function buildTownArt({ origArt, town, pages, entry, meta, smithLook, smithNu, api, makeGrid, decodeBlocked }) {
  const origManifest = origArt.manifest || {};
  const sampleFrame = origArt.looks?.[0]?.frames?.[0];
  const Texture = sampleFrame?.constructor;
  const Rectangle = sampleFrame?.frame?.constructor;
  if (!Texture || !Rectangle) throw new Error("無法從原營地取得 Texture／Rectangle");

  const gap = town.gap ?? 0;
  const looks = (town.sheets || []).map((s) => buildLook(s, pages, gap, Texture, Rectangle));
  const mergedSheets = (town.sheets || []).slice();
  const act1SheetCache = new Map();
  const mergedObjects = [];
  for (const obj of town.objects || []) {
    if (obj?.sheet && typeof obj.sheet === "object" && obj.sheet.from === "act1") {
      let idx = act1SheetCache.get(obj.kind);
      if (idx === undefined) {
        const origObj = (origManifest.objects || []).find((o) => o.kind === obj.kind);
        const origLook = origObj && origArt.looks?.[origObj.sheet];
        if (!origLook) continue;
        idx = looks.length;
        looks.push(origLook);
        mergedSheets.push(origManifest.sheets?.[origObj.sheet] ?? null);
        act1SheetCache.set(obj.kind, idx);
      }
      mergedObjects.push({ ...obj, sheet: idx });
    } else if (typeof obj?.sheet === "number" && looks[obj.sheet]) {
      mergedObjects.push({ ...obj });
    }
  }

  const origNpcMap = origArt.npcs instanceof Map ? origArt.npcs : new Map();
  const npcs = [];
  const npcMap = new Map();
  for (const id of CORE_NPCS) {
    const spot = entry?.spots?.[id];
    if (!spot || !Number.isFinite(spot.x) || !Number.isFinite(spot.y)) continue;
    const origNpc = (origManifest.npcs || []).find((n) => n.id === id);
    const isSmith = id === "charsi";
    const name = isSmith ? pickText(meta.smithName, api) : (origNpc?.name ?? "");
    const look = isSmith ? (smithLook || origNpcMap.get(id) || null) : (origNpcMap.get(id) || null);
    const nu = isSmith ? (smithNu || origNpc?.NU || null) : (origNpc?.NU || null);
    npcs.push({ id, name, x: spot.x, y: spot.y, ...(nu ? { NU: nu } : {}) });
    npcMap.set(id, look);
  }

  const manifest = {
    ...origManifest,
    ...town,
    sheets: mergedSheets,
    objects: mergedObjects,
    npcs,
    animals: Array.isArray(town.animals) ? town.animals : [],
  };
  delete manifest.yard;
  delete manifest.board;
  delete manifest.graves;

  const blocked = typeof town.blocked === "string"
    ? (decodeBlocked ? decodeBlocked(town.blocked) : decodeBase64(town.blocked))
    : town.blocked;
  const map = { width: town.width, height: town.height, blocked };
  const grid = makeGrid ? makeGrid(map, town.file) : map;

  return {
    manifest,
    map,
    grid,
    looks,
    npcs: npcMap,
    animals: new Map(),
    cain: origArt.cain ?? null,
    wanderer: origArt.wanderer ?? null,
    alert: origArt.alert ?? null,
  };
}

function createController(api) {
  let disposed = false;
  let origArt = null;
  let nativePromise = null;
  let native = null;
  let npcsJsonPromise = null;
  let indexCache = null;
  let fetchInFlight = false;
  let retryTimer = 0;
  let switchTimer = 0;
  let switching = false;
  let restoreOnDispose = false;
  let lastNoticeKey = "";
  let lastAppliedKey = "";
  let lastMusicPref = null;
  let missingAssets = false;
  let indexFailed = false;
  const failedTowns = new Set();
  const rebuiltOnce = new Set();
  const customArts = new WeakMap(); // art -> { key, act, meta, entry, origArt }
  const townArts = new Map(); // `${indexKey}:${act}` -> art
  const wrapped = new WeakMap();
  const hooks = [];

  async function readText(path) {
    const r = await api.game.read(path);
    if (!r.ok) throw new Error(`${path.split("/").pop()} HTTP ${r.status}`);
    return r.text;
  }
  const isHardcore = (g) => g?.save?.mode === "hc";
  const targetTown = () => {
    const v = String(api.settings.get("town") ?? "2");
    return TOWNS[v] ? v : "original";
  };
  const weatherOn = () => api.settings.get("weather") !== false;
  const musicOn = () => api.settings.get("music") !== false;
  const activeInfo = (g) => {
    const art = g?.camp?.art;
    return art ? customArts.get(art) || null : null;
  };

  function notify(key, text, seconds = 8) {
    if (disposed || key === lastNoticeKey) return;
    lastNoticeKey = key;
    api.ui.notice([text], seconds);
  }

  function applyMusic(info) {
    if (!native?.musicFn || !native?.areaFn) return;
    if (info && musicOn()) {
      native.musicFn("act" + info.act);
      native.areaFn(info.meta.audioName, info.act - 1);
    } else {
      native.musicFn("town");
    }
  }

  function applyAfterLay(g, info) {
    if (!info) return;
    const treeSpot = info.entry?.spots?.tree;
    if (g.christmasTree && treeSpot && Number.isFinite(treeSpot.x) && Number.isFinite(treeSpot.y)) {
      g.christmasTree.x = treeSpot.x;
      g.christmasTree.y = treeSpot.y;
      g.camp?.view?.setTree?.(g.christmasTree);
    }
    g.ground?.setArea?.(info.meta.ground);
    if (g.lighting?.setting) {
      g.lighting.setting = { ...g.lighting.setting, ambient: info.meta.ambient };
    }
    applyMusic(info);
  }

  // 只在安全空檔重鋪營地，避免打斷商店、選單、倉庫、換角或自動戰鬥出發
  function canSwitchNow(g, ignoreSwapping = false) {
    return !!g
      && g.state === "camp"
      && !!g.camp
      && (ignoreSwapping || !g.swapping)
      && !g.trade
      && !g.walkTarget
      && !g.camp.talkTo
      && !g.hud?.skillsOpen
      && !g.hud?.questLogOpen
      && !g.hud?.campPanelOpen
      && !g.cursorItem
      && !g.holdingItem
      && !g.dragging;
  }

  async function resolveNative() {
    if (native) return native;
    if (nativePromise) return nativePromise;
    nativePromise = (async () => {
      const { url, text } = await api.game.source();
      const imports = parseImports(text);
      const findImport = (re) => {
        const local = re.exec(text)?.[1];
        return local ? imports.get(local) || null : null;
      };
      const reportUrl = [...imports.values()].find((v) => /report-[^/]+\.js/.test(v.file))?.file;
      const itemArtUrl = [...imports.values()].find((v) => /itemArt-[^/]+\.js/.test(v.file))?.file;
      if (!reportUrl || !itemArtUrl) throw new Error("找不到遊戲模組（report / itemArt）");

      const reportFull = new URL(reportUrl, url).href;
      const itemArtFull = new URL(itemArtUrl, url).href;
      const [reportText, itemArtText, reportMod, itemArtMod] = await Promise.all([
        readText(reportFull),
        readText(itemArtFull),
        api.game.importModule(reportFull),
        api.game.importModule(itemArtFull),
      ]);
      const rExp = parseExports(reportText);
      const iExp = parseExports(itemArtText);

      const loadAssetName = rExp.get(PATTERNS.assetsLoad.exec(reportText)?.[1]);
      const cainName = rExp.get(PATTERNS.cain.exec(reportText)?.[1]);
      const wandererName = rExp.get(PATTERNS.wanderer.exec(reportText)?.[1]);
      const musicPair = PATTERNS.musicPair.exec(itemArtText);
      const musicName = iExp.get(musicPair?.[1]);
      const areaName = iExp.get(musicPair?.[2]);
      const sfxName = iExp.get(PATTERNS.playSfx.exec(itemArtText)?.[1]);
      const npcAnimImp = findImport(PATTERNS.npcAnimCall);
      const makeGridImp = findImport(PATTERNS.makeGridCall);
      const decodeImp = findImport(PATTERNS.decodeBlockedCall);
      const canWalkImp = findImport(PATTERNS.canWalkCall);

      const out = {
        loadAsset: reportMod?.[loadAssetName] || null,
        cain: reportMod?.[cainName] || null,
        wanderer: reportMod?.[wandererName] || null,
        musicFn: itemArtMod?.[musicName] || null,
        areaFn: itemArtMod?.[areaName] || null,
        sfxRules: itemArtMod?.[iExp.get(PATTERNS.sfxRules.exec(itemArtText)?.[1])] || null,
        sfxFn: itemArtMod?.[sfxName] || null,
        loadNpcAnim: npcAnimImp ? itemArtMod?.[npcAnimImp.name] || null : null,
        makeGrid: makeGridImp ? reportMod?.[makeGridImp.name] || null : null,
        decodeBlocked: decodeImp ? reportMod?.[decodeImp.name] || null : null,
        canWalk: canWalkImp ? reportMod?.[canWalkImp.name] || null : null,
      };
      if (typeof out.loadAsset !== "function") throw new Error("找不到貼圖載入函式");
      native = out;
      return out;
    })();
    try { return await nativePromise; } catch (e) { nativePromise = null; throw e; }
  }

  async function readNpcsJson() {
    if (!npcsJsonPromise) {
      npcsJsonPromise = readText(NPCS_FILE).then(JSON.parse).catch(() => null);
    }
    return npcsJsonPromise;
  }

  function clearTimers() {
    if (retryTimer) { clearTimeout(retryTimer); retryTimer = 0; }
    if (switchTimer) { clearTimeout(switchTimer); switchTimer = 0; }
  }

  function scheduleRetry() {
    if (disposed || retryTimer) return;
    retryTimer = setTimeout(() => {
      retryTimer = 0;
      if (!disposed) ensureLoaded();
    }, RETRY_MS);
    retryTimer?.unref?.();
  }

  function scheduleSwitch() {
    if (disposed || switchTimer) return;
    switchTimer = setTimeout(() => {
      switchTimer = 0;
      void maybeSwitchCamp();
    }, 0);
    switchTimer?.unref?.();
  }

  async function ensureLoaded() {
    const target = targetTown();
    const g = api.game.raw();
    if (disposed || fetchInFlight || target === "original" || isHardcore(g)) return;
    if (missingAssets || indexFailed || failedTowns.has(target)) return;
    if (!origArt) return; // 進營地收到原 art 後才能組貼圖

    const meta = TOWNS[target];
    fetchInFlight = true;
    try {
      if (typeof api.game.read !== "function") throw Object.assign(new Error("old toolkit"), { missing: true });
      if (!indexCache || indexCache.state === "building") {
        let res;
        try { res = await api.game.read(INDEX_FILE); }
        catch { throw Object.assign(new Error("network"), { missing: true }); }
        if (res.status === 404) throw Object.assign(new Error("404"), { missing: true });
        if (!res.ok) throw new Error("HTTP " + res.status);
        indexCache = JSON.parse(res.text);
      }
      if (disposed) return;

      if (indexCache?.state === "building") {
        const pct = Number.isFinite(indexCache.progress) ? ` (${Math.round(indexCache.progress)}%)` : "";
        notify("building", pickText(TEXT.building, api) + pct, 10);
        scheduleRetry();
        return;
      }
      if (indexCache?.state === "failed") {
        indexFailed = true;
        const reason = String(indexCache.reason || "unknown");
        notify("failed:" + reason, pickText(TEXT.failed, api) + reason, 12);
        return;
      }
      if (indexCache?.state !== "ready") {
        indexFailed = true;
        notify("failed:state", pickText(TEXT.failed, api) + String(indexCache?.state || "invalid"), 12);
        return;
      }

      const entry = indexCache.towns?.[target];
      if (!entry || indexCache.failed?.[target]) {
        failedTowns.add(target);
        notify("town-failed:" + target, pickText(TEXT.townFailed, api), 10);
        return;
      }

      const cacheKey = `${indexCache.key}:${target}`;
      if (townArts.has(cacheKey)) {
        lastNoticeKey = "";
        scheduleSwitch();
        return;
      }

      const n = await resolveNative();
      if (disposed) return;

      const townRes = await api.game.read(`d2/d2tk-towns/${indexCache.key}/${entry.dir || meta.dir}/town.json`);
      if (townRes.status === 404 && !rebuiltOnce.has(target)) {
        // 素材資料夾若在遊玩中被刪掉，重查 index.json 讓工具包背景重建，期間維持原營地
        rebuiltOnce.add(target);
        indexCache = null;
        scheduleRetry();
        return;
      }
      if (!townRes.ok) throw new Error(`town.json HTTP ${townRes.status}`);
      const town = JSON.parse(townRes.text);
      if (disposed) return;

      const pages = await Promise.all((town.pages || []).map((p) => n.loadAsset(D2_BASE + p)));
      if (disposed) return;

      let smithLook = null;
      let smithNu = null;
      try {
        const npcsJson = await readNpcsJson();
        const nu = npcsJson?.[meta.smith]?.NU || npcsJson?.[meta.smith] || null;
        if (nu?.file && typeof n.loadNpcAnim === "function") {
          smithNu = nu;
          smithLook = await n.loadNpcAnim(nu);
        }
      } catch (e) {
        api.log.warn(`鐵匠外觀載入失敗（${meta.smith}）：${String(e?.message || e)}`);
      }
      if (disposed) return;

      const art = buildTownArt({
        origArt, town, pages, entry, meta, smithLook, smithNu, api,
        makeGrid: n.makeGrid, decodeBlocked: n.decodeBlocked,
      });
      townArts.set(cacheKey, art);
      customArts.set(art, { key: cacheKey, act: meta.act, meta, entry, origArt });
      if (lastNoticeKey === "building") api.ui.notice([]);
      lastNoticeKey = "";
      scheduleSwitch();
    } catch (e) {
      if (disposed) return;
      if (e?.missing) {
        missingAssets = true;
        notify("missing", pickText(TEXT.missing, api), 12);
      } else {
        failedTowns.add(target);
        const msg = String(e?.message || e);
        notify("failed:" + target + ":" + msg, pickText(TEXT.failed, api) + msg, 12);
        api.log.warn("載入城鎮素材失敗：" + msg);
      }
    } finally {
      fetchInFlight = false;
    }
  }

  function readyArtFor(target, g) {
    if (target === "original" || isHardcore(g) || !indexCache || indexCache.state !== "ready") return null;
    return townArts.get(`${indexCache.key}:${target}`) || null;
  }

  async function maybeSwitchCamp() {
    if (disposed || switching) return;
    const g = api.game.raw();
    if (!g?.camp) return;

    const target = targetTown();
    const wantKey = isHardcore(g) || target === "original" ? "original" : `${indexCache?.key || ""}:${target}`;
    const wantArt = target === "original" || isHardcore(g) ? origArt : readyArtFor(target, g);
    if (!wantArt) {
      if (target !== "original" && !isHardcore(g)) void ensureLoaded();
      return;
    }

    const curArt = g.camp.art;
    const curInfo = activeInfo(g);
    const sameArt = curArt === wantArt;
    if (sameArt) {
      if (lastMusicPref !== musicOn()) {
        lastMusicPref = musicOn();
        applyMusic(curInfo);
      }
      lastAppliedKey = wantKey;
      return;
    }

    if (!canSwitchNow(g)) return;
    switching = true;
    g.swapping = true;
    try {
      await g.veil?.down?.(VEIL_DOWN_SEC);
      if (disposed || !canSwitchNow(g, true)) return;
      g.layCamp(wantArt, null, true);
      lastAppliedKey = wantKey;
      lastMusicPref = musicOn();
    } catch (e) {
      api.log.warn("切換營地失敗：" + String(e?.message || e));
    } finally {
      try { await g.veil?.up?.(VEIL_UP_SEC); } catch {}
      g.swapping = false;
      switching = false;
      if (disposed && restoreOnDispose && origArt && g.state === "camp" && !g.trade && customArts.has(g.camp?.art)) {
        restoreOnDispose = false;
        try { g.layCamp(origArt, null, true); } catch {}
      }
    }
  }

  function wrapOnce(obj, name, make) {
    if (!obj || typeof obj[name] !== "function") return;
    const key = obj;
    let names = wrapped.get(key);
    if (!names) { names = new Set(); wrapped.set(key, names); }
    if (names.has(name)) return;
    const h = api.game.wrap(obj, name, make);
    if (h) { names.add(name); hooks.push(h); }
  }

  function installHooks() {
    const g = api.game.raw();
    if (!g) return;

    // 核心：替換 layCamp 傳入的 art 並在 finally 還原凱恩與流浪者共用座標
    wrapOnce(g, "layCamp", (original) => function (art, pos = null, quiet = false) {
      const existing = customArts.get(art);
      if (art && !existing) origArt = art;

      const target = targetTown();
      const wantArt = !isHardcore(this) ? readyArtFor(target, this) : null;
      let nextArt = art;
      let info = null;
      if (wantArt && (!existing || existing.origArt === origArt || existing.act !== TOWNS[target]?.act)) {
        nextArt = wantArt;
        info = customArts.get(wantArt);
      } else if (existing && (!wantArt || isHardcore(this) || target === "original")) {
        nextArt = existing.origArt || origArt || art;
        info = customArts.get(nextArt) || null;
      } else if (existing) {
        info = existing;
      }

      if (!info) return original.call(this, nextArt, pos, quiet);

      const walk = native?.canWalk || fallbackCanWalk;
      const nextPos = pos && walk(nextArt.grid, pos.x, pos.y) ? pos : null;
      const cainObj = native?.cain;
      const wandererObj = native?.wanderer;
      const savedCain = cainObj ? { x: cainObj.x, y: cainObj.y } : null;
      const savedWanderer = wandererObj ? { x: wandererObj.x, y: wandererObj.y } : null;
      let result;
      try {
        const cSpot = info.entry?.spots?.cain;
        if (cainObj && cSpot && Number.isFinite(cSpot.x) && Number.isFinite(cSpot.y)) {
          cainObj.x = cSpot.x;
          cainObj.y = cSpot.y;
        }
        const wSpot = info.entry?.spots?.wanderer;
        if (wandererObj && wSpot && Number.isFinite(wSpot.x) && Number.isFinite(wSpot.y)) {
          wandererObj.x = wSpot.x;
          wandererObj.y = wSpot.y;
        }
        result = original.call(this, nextArt, nextPos, quiet);
      } finally {
        if (cainObj && savedCain) { cainObj.x = savedCain.x; cainObj.y = savedCain.y; }
        if (wandererObj && savedWanderer) { wandererObj.x = savedWanderer.x; wandererObj.y = savedWanderer.y; }
      }
      applyAfterLay(this, info);
      lastAppliedKey = info.key;
      lastMusicPref = musicOn();
      return result;
    });

    // 商店與鍛造：換上該章鐵匠的名稱與問候語音，並在開關後補回該章音樂
    wrapOnce(g, "openTown", (original) => function (trade) {
      const info = this.camp ? activeInfo(this) : null;
      if (!info || !trade || typeof trade !== "object") return original.call(this, trade);
      const isSmith = !trade.keeper && (!trade.smith || trade.smith === "charsi")
        && (!trade.only || trade.only === "store" || trade.only === "forge");
      const next = isSmith ? {
        ...trade,
        keeper: {
          name: pickText(info.meta.smithName, api),
          greeting: `${info.meta.smith}.greeting`,
          farewell: `${info.meta.smith}.farewell`,
        },
      } : { ...trade };
      if (typeof trade.back === "function") {
        const origBack = trade.back;
        next.back = (...args) => {
          const r = origBack.apply(this, args);
          const nowInfo = this.camp ? activeInfo(this) : null;
          if (nowInfo) applyMusic(nowInfo);
          return r;
        };
      }
      const r = original.call(this, next);
      applyMusic(info);
      return r;
    });

    // 鐵匠對話選單：換成該章鐵匠的招呼語音（先把恰西那一句關掉，叫完馬上恢復）
    wrapOnce(g, "charsiMenu", (original) => function (id) {
      const info = this.camp ? activeInfo(this) : null;
      if (!info || id !== "charsi" || typeof native?.sfxFn !== "function" || typeof native.sfxRules !== "function") return original.call(this, id);
      native.sfxRules({ "charsi.greeting": { max: 0 } });
      try { return original.call(this, id); }
      finally {
        native.sfxRules({ "charsi.greeting": undefined });
        native.sfxFn(`${info.meta.smith}.greeting`);
      }
    });

    // 天氣：依設定換成該章城鎮（只有第 3 章雨與第 5 章雪）
    if (g.weather) {
      wrapOnce(g.weather, "render", (original) => function (opts) {
        const curG = api.game.raw();
        const info = curG?.camp ? activeInfo(curG) : null;
        if (info && weatherOn() && opts?.place) {
          return original.call(this, { ...opts, place: { ...opts.place, area: info.meta.audioName, act: info.act - 1 } });
        }
        return original.call(this, opts);
      });
    }

    // 畫面地名：換成目前城鎮名稱
    if (g.hud) {
      wrapOnce(g.hud, "update", (original) => function (opts) {
        const curG = api.game.raw();
        const info = curG?.camp ? activeInfo(curG) : null;
        if (info && opts && typeof opts === "object") {
          return original.call(this, { ...opts, area: townLabel(info.meta, info.entry, api) });
        }
        return original.call(this, opts);
      });
    }
  }

  function uninstallHooks() {
    while (hooks.length) {
      const h = hooks.pop();
      try { h.restore(); } catch {}
    }
  }

  function unload() {
    disposed = true;
    clearTimers();
    const g = api.game.raw();
    const wasCustom = !!g?.camp && customArts.has(g.camp.art);
    uninstallHooks();
    if (wasCustom && origArt && g.state === "camp" && !g.trade) {
      if (g.swapping && switching) {
        restoreOnDispose = true;
      } else if (!g.swapping) {
        try { g.layCamp(origArt, null, true); } catch {}
      } else if (native?.musicFn) {
        try { native.musicFn("town"); } catch {}
      }
    } else if (wasCustom && native?.musicFn) {
      try { native.musicFn("town"); } catch {}
    }
    api.ui.notice([]);
  }

  function onCamp() {
    if (disposed) return;
    installHooks();
    const g = api.game.raw();
    if (g?.camp?.art && !customArts.has(g.camp.art)) origArt = g.camp.art;
    if (isHardcore(g)) return;
    // 不在 onCamp 內同步載圖或重鋪，一律丟到 setTimeout
    scheduleSwitch();
  }

  function onCampTick() {
    if (disposed) return;
    const g = api.game.raw();
    if (!g?.camp) return;
    if (!customArts.has(g.camp.art) && !origArt) origArt = g.camp.art;
    if (isHardcore(g)) return;

    const target = targetTown();
    const wantKey = target === "original" ? "original" : `${indexCache?.key || ""}:${target}`;
    const curInfo = activeInfo(g);
    const blocked = target !== "original" && (missingAssets || indexFailed || failedTowns.has(target));
    const needSwitch = !blocked && ((target === "original" && !!curInfo)
      || (target !== "original" && (!curInfo || curInfo.key !== wantKey)));
    const musicChanged = !!curInfo && lastMusicPref !== musicOn();
    if ((needSwitch || musicChanged) && !switching && !fetchInFlight && !switchTimer && !retryTimer) {
      scheduleSwitch();
    }
  }

  return {
    onCamp,
    onCampTick,
    unload,
    diagnostics: () => ({
      target: targetTown(),
      indexState: indexCache?.state ?? null,
      cachedTowns: [...townArts.keys()],
      applied: lastAppliedKey || "original",
      missingAssets,
      indexFailed,
      failedTowns: [...failedTowns],
    }),
  };
}

let ctrl = null;

export default {
  onLoad(api) {
    ctrl?.unload();
    ctrl = createController(api);
    api.onCleanup(() => { ctrl?.unload(); ctrl = null; });
    const g = api.game.raw();
    if (g) {
      ctrl.onCamp();
    }
  },
  onCamp() { ctrl?.onCamp(); },
  onCampTick() { ctrl?.onCampTick(); },
  diagnostics: () => ctrl?.diagnostics() ?? null,
  onUnload() { ctrl?.unload(); ctrl = null; },
};
