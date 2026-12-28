// 更換營地：把第一章俠盜營地換成第 2～5 章城鎮（素材由工具包從玩家自己的《獄火重生》產生）。
// 1.1.0：將各章功能 NPC 與背景 NPC 換成本人外觀、官方多語名字與語音；第 4 章賈梅拉同時負責重置與賭博。
// 只包裝 game 方法，停用時全部還原；不寫任何存檔欄位，專家模式一律用原營地。

// @include roof.js

const D2_BASE = "../d2/";
const INDEX_FILE = "d2/d2tk-towns/index.json";
const NPCS_FILE = "d2/npcs.json";
const CORE_NPCS = ["charsi", "akara", "kashya", "gheed", "warriv1"];
const ORIG_GREETING_KEYS = [
  "charsi.greeting",
  "akara.greeting",
  "kashya.greeting",
  "gheed.greeting",
  "gheed.farewell",
  "warriv.greeting",
];
const RETRY_MS = 2500;
const FAILED_RETRY_MS = 10000;
const VEIL_DOWN_SEC = 0.2;
const VEIL_UP_SEC = 0.3;

const TOWNS = {
  "original": {
    act: 1, dir: "act1", audioName: "Rogue Encampment", ground: "blood-moor", ambient: 0, smith: "charsi",
    name: { "zh-TW": "俠盜營地", "zh-CN": "俠盜營地", ja: "ローグの野営地", ko: "자매단 야영지", en: "Rogue Encampment" },
    smithName: { "zh-TW": "恰西", "zh-CN": "恰西", ja: "チャシ", ko: "찰시", en: "Charsi" },
  },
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
TOWNS["1"] = { ...TOWNS.original, home: true }; // 四周往外擴大的俠盜營地：人、物、功能都沿用原本的
const TOWN_ORDER = ["original", "2", "3", "4", "5"];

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
  notFound: {
    "zh-TW": "找不到《暗黑破壞神 II》安裝位置，請到工具包設定「《暗黑破壞神 II》安裝位置」指定資料夾（改好後不必重開遊戲，會自動重試）。",
    "zh-CN": "找不到《暗黑破壞神 II》安裝位置，請到工具包設定「《暗黑破壞神 II》安裝位置」指定資料夾（改好後不必重開遊戲，會自動重試）。",
    ja: "Diablo II のインストール先が見つかりません。ツールキット設定の「Diablo II インストール先」でフォルダを指定してください（再起動不要で自動再試行します）。",
    ko: "디아블로 II 설치 위치를 찾을 수 없습니다. 툴킷 설정의 '디아블로 II 설치 위치'에서 폴더를 지정하세요 (재시작 없이 자동 재시도).",
    en: "Diablo II installation not found. Set it under Diablo II Install Location in toolkit settings (retries automatically without restarting).",
  },
  unsupported: {
    "zh-TW": "這個《暗黑破壞神 II》安裝版本目前不支援（支援：《獄火重生》Battle.net／Steam 靜態佈局、舊版《暗黑破壞神 II》＋毀滅之王 MPQ）。請到工具包設定更換資料夾。",
    "zh-CN": "這個《暗黑破壞神 II》安裝版本目前不支援（支援：《獄火重生》Battle.net／Steam 靜態佈局、舊版《暗黑破壞神 II》＋毀滅之王 MPQ）。請到工具包設定更換資料夾。",
    ja: "この Diablo II バージョンは非対応です（対応：Resurrected Battle.net／Steam 静的レイアウト、旧版 Diablo II + LoD MPQ）。ツールキット設定でフォルダを変更してください。",
    ko: "지원하지 않는 Diablo II 버전입니다 (지원: 레저렉션 Battle.net/Steam 정적 레이아웃, 구버전 D2+LoD MPQ). 툴킷 설정에서 폴더를 변경하세요.",
    en: "Unsupported Diablo II version (supported: D2R Battle.net/Steam static layout, Classic D2+LoD MPQ). Change the folder in toolkit settings.",
  },
  desktopApp: {
    "zh-TW": "目前是用官方桌面程式啟動，更換營地需要改用工具包的「瀏覽器啟動」才能載入城鎮素材（已維持原營地）。",
    "zh-CN": "目前是用官方桌面程式啟動，更換營地需要改用工具包的「瀏覽器啟動」才能載入城鎮素材（已維持原營地）。",
    ja: "現在は公式デスクトップ版で起動しているため街の素材を読み込めません。ツールキットの「ブラウザ起動」に切り替えてください（元の野営地を維持）。",
    ko: "현재 공식 데스크톱 앱으로 실행 중이라 마을 리소스를 불러올 수 없습니다. 툴킷의 '브라우저 실행'을 사용하세요 (원래 캠프 유지).",
    en: "Running in the official desktop app. Switch to Browser launch in the toolkit to use custom camp towns (keeping the original camp).",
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
  gamble: {
    "zh-TW": "賭博",
    "zh-CN": "賭博",
    ja: "ギャンブル",
    ko: "도박",
    en: "Gamble",
  },
  gambleNote: {
    "zh-TW": "以金幣賭博裝備",
    "zh-CN": "以金幣賭博裝備",
    ja: "ゴールドで装備を賭ける",
    ko: "골드로 아이템 도박",
    en: "Gamble items for gold",
  },
  travelMenu: {
    "zh-TW": "前往其他城鎮",
    "zh-CN": "前往其他城鎮",
    ja: "他の街へ移動",
    ko: "다른 마을로 이동",
    en: "Travel to another town",
  },
  travelNote: {
    "zh-TW": "切換目前的營地城鎮",
    "zh-CN": "切換目前的營地城鎮",
    ja: "現在の拠点を切り替える",
    ko: "현재 캠프 마을 전환",
    en: "Switch your current camp town",
  },
  townCurrent: {
    "zh-TW": "目前所在",
    "zh-CN": "目前所在",
    ja: "現在地",
    ko: "현재 위치",
    en: "Current town",
  },
  townSwitch: {
    "zh-TW": "前往此城鎮",
    "zh-CN": "前往此城鎮",
    ja: "この街へ移動",
    ko: "이 마을로 이동",
    en: "Travel here",
  },
  townBuilding: {
    "zh-TW": "素材準備中…",
    "zh-CN": "素材準備中…",
    ja: "素材を準備中…",
    ko: "리소스 준비 중…",
    en: "Preparing assets…",
  },
  townUnavailable: {
    "zh-TW": "無法載入",
    "zh-CN": "無法載入",
    ja: "読み込み不可",
    ko: "불러올 수 없음",
    en: "Unavailable",
  },
  townBusy: {
    "zh-TW": "等目前操作結束後切換城鎮。",
    "zh-CN": "等目前操作結束後切換城鎮。",
    ja: "現在の操作が終わってから街を切り替えます。",
    ko: "현재 작업이 끝난 뒤 마을을 전환합니다.",
    en: "Will switch towns once the current action finishes.",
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
const pickNpcName = (nameObj, api, fallback = "") => {
  if (!nameObj || typeof nameObj === "string") return typeof nameObj === "string" ? nameObj : fallback;
  const lang = langOf(api);
  const key = lang === "zh-CN" ? "zh-TW" : lang;
  return nameObj[key] || nameObj["zh-TW"] || nameObj.en || fallback;
};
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
  mergeSounds: /function ([\w$]+)\(e\)\{[\w$]+\|\|[\w$]+\(\{sounds:\{\},music:\{\},drops:\{\}\}\),[\w$]+&&\(Object\.assign\([\w$]+\.sounds,e\.sounds\)/,
  preloadSounds: /function ([\w$]+)\(e\)\{if\(![\w$]+\)return;let t=Object\.keys\([\w$]+\.sounds\)\.filter\(e\);for\(let e of t\)for\(let\{file:t\}of [\w$]+\.sounds\[e\]\.variants\)[\w$]+\.add\(t\);[\w$]+\(t\)\}/,
  audioDiag: /function ([\w$]+)\(\)\{let e=e=>`\$\{Math\.round\(e\*100\)\}%`,t=`sound /,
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

// 組成與遊戲 itemArt/npcs.json 相同結構的 NPC 動畫物件，支援多列折行（columns）
function buildNpcAnim(nu, tex, Texture, Rectangle) {
  const dirs = nu.directions || 8;
  const fpd = nu.framesPerDirection || 1;
  const w = nu.frameWidth;
  const h = nu.frameHeight;
  const cols = nu.columns || fpd;
  const rowsPerDir = Math.ceil(fpd / cols);
  const frames = Array.from({ length: dirs }, (_, d) =>
    Array.from({ length: fpd }, (_, f) => {
      const col = cols < fpd ? f % cols : f;
      const row = cols < fpd ? d * rowsPerDir + Math.floor(f / cols) : d;
      return new Texture({ source: tex.source, frame: new Rectangle(col * w, row * h, w, h) });
    })
  );
  return {
    frames,
    directions: dirs,
    framesPerDirection: fpd,
    anchorX: nu.originX / w,
    anchorY: nu.originY / h,
    fps: nu.fps || 12.5,
    ...(Number.isFinite(nu.velocity) ? { velocity: nu.velocity } : {}),
  };
}

// 將單方向（或折行）的物件精靈圖轉成 CampView.placed 可播放的 look 格式
function buildObjectLook(meta, tex, Texture, Rectangle) {
  const fpd = meta.framesPerDirection || 1;
  const w = meta.frameWidth;
  const h = meta.frameHeight;
  const cols = meta.columns || fpd;
  const frames = Array.from({ length: fpd }, (_, f) => {
    const col = f % cols;
    const row = Math.floor(f / cols);
    return new Texture({ source: tex.source, frame: new Rectangle(col * w, row * h, w, h) });
  });
  return {
    frames,
    anchorX: meta.originX / w,
    anchorY: meta.originY / h,
    fps: fpd > 1 ? (meta.fps || 12.5) : 0,
    glow: null,
  };
}

// 判斷 index.json 是否帶有新版（v2）逐 NPC 清單
const hasRichNpcs = (entry) =>
  Array.isArray(entry?.npcs) && entry.npcs.length > 0 && entry.npcs.some((n) => n?.id && n?.sprite?.NU);

// 組成遊戲 layCamp 需要的 art 物件，並保留原 manifest 的功能欄位
function buildTownArt({
  origArt, town, pages, entry, meta, smithLook, smithNu, richNpcLooks, ambientAnims, animalAnims, sceneObjLooks, api, makeGrid, decodeBlocked,
}) {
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
  const npcMetaById = new Map();
  const ambientIds = new Set();
  const ambientBehaviors = new Map(); // id -> { wl, speed, path, roam }

  if (hasRichNpcs(entry)) {
    for (const def of entry.npcs) {
      if (!def?.id || !Number.isFinite(def.x) || !Number.isFinite(def.y)) continue;
      const localized = pickNpcName(def.name, api, def.code || def.id);
      const isSharedAlias = !!def.sharedWith;
      const nu = def.sprite?.NU || null;
      const look = isSharedAlias ? null : (richNpcLooks?.get(def.code) || origNpcMap.get(def.id) || null);
      // 第 4 章 gheed 與 akara 共用賈梅拉：畫面只畫一位賈梅拉，gheed 不設名稱與貼圖，但 view.npc("gheed") 仍存在
      const displayName = isSharedAlias ? "" : localized;
      npcs.push({ id: def.id, name: displayName, x: def.x, y: def.y, ...(nu && !isSharedAlias ? { NU: nu } : {}) });
      npcMap.set(def.id, look);
      npcMetaById.set(def.id, {
        id: def.id,
        code: def.code || def.id,
        name: localized,
        background: !!def.background,
        sharedWith: def.sharedWith || null,
        hasGreeting: !!def.sounds?.greeting,
        hasFarewell: !!def.sounds?.farewell,
        greetingKey: def.sounds?.greeting ? `d2tk.npc.${def.code}.greeting` : null,
        farewellKey: def.sounds?.farewell ? `d2tk.npc.${def.code}.farewell` : null,
        nu,
      });
    }
  } else {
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
      npcMetaById.set(id, {
        id,
        code: isSmith ? meta.smith : id,
        name,
        background: false,
        sharedWith: null,
        hasGreeting: isSmith,
        hasFarewell: isSmith,
        greetingKey: isSmith ? `${meta.smith}.greeting` : null,
        farewellKey: isSmith ? `${meta.smith}.farewell` : null,
        nu,
      });
    }
  }

  // 加入一般村民、衛兵、小販、傭兵、傷兵（name 為空 → 不可互動、不進捷徑列；並從 obstacles 移除）
  const rawAmbient = Array.isArray(entry?.ambientNpcs) ? entry.ambientNpcs : [];
  for (const amb of rawAmbient) {
    if (!amb?.id || !amb?.code || !Number.isFinite(amb.x) || !Number.isFinite(amb.y)) continue;
    const animSet = ambientAnims?.get(amb.code);
    if (!animSet?.NU) continue;
    npcs.push({ id: amb.id, name: "", x: amb.x, y: amb.y });
    npcMap.set(amb.id, animSet.NU);
    ambientIds.add(amb.id);
    if (animSet.WL) {
      const vel = Number.isFinite(animSet.WL.velocity) ? animSet.WL.velocity : 2;
      ambientBehaviors.set(amb.id, {
        wl: animSet.WL,
        speed: vel * Math.hypot(16, 8) * 0.75,
        path: Array.isArray(amb.path) && amb.path.length >= 2 ? amb.path : null,
        roam: !!amb.roam,
      });
    }
  }

  // 加入原版動物（如第 5 章雞），沿用遊戲原生 animals 機制
  const rawAnimals = Array.isArray(entry?.animals) ? entry.animals : [];
  const animalsManifest = [];
  const animalsMap = new Map();
  if (rawAnimals.length > 0 && animalAnims) {
    for (const an of rawAnimals) {
      if (!an?.id || !Number.isFinite(an.x) || !Number.isFinite(an.y)) continue;
      const anim = animalAnims.get(an.id);
      if (!anim?.NU) continue;
      animalsManifest.push({ id: an.id, x: an.x, y: an.y });
      if (!animalsMap.has(an.id)) animalsMap.set(an.id, anim);
    }
  }

  // 加入 DS1 type 2 動畫場景物件；若與 bonfire 座標重合（< 18px），直接替換 bonfire 圖格避免重複疊火
  const rawSceneObjs = Array.isArray(entry?.sceneObjects) ? entry.sceneObjects : [];
  const bonfireEntry = mergedObjects.find((o) => o.kind === "bonfire");
  let sceneObjCount = 0;
  if (rawSceneObjs.length > 0 && sceneObjLooks) {
    const objSheetIdx = new Map();
    for (const so of rawSceneObjs) {
      const file = so?.sprite?.file;
      if (!file || !Number.isFinite(so.x) || !Number.isFinite(so.y)) continue;
      const look = sceneObjLooks.get(file);
      if (!look) continue;
      let idx = objSheetIdx.get(file);
      if (idx === undefined) {
        idx = looks.length;
        looks.push(look);
        mergedSheets.push(null);
        objSheetIdx.set(file, idx);
      }
      if (bonfireEntry && Math.hypot(so.x - bonfireEntry.x, so.y - bonfireEntry.y) <= 18 && (so.kind === "torch" || so.kind === "bonfire")) {
        bonfireEntry.sheet = idx;
        sceneObjCount++;
        continue;
      }
      mergedObjects.push({ kind: so.kind || "scenery", x: so.x, y: so.y, sheet: idx });
      sceneObjCount++;
    }
  }

  const manifest = {
    ...origManifest,
    ...town,
    sheets: mergedSheets,
    objects: mergedObjects,
    npcs,
    animals: animalsManifest,
  };
  delete manifest.yard;
  delete manifest.board;
  delete manifest.graves;

  const blocked = typeof town.blocked === "string"
    ? (decodeBlocked ? decodeBlocked(town.blocked) : decodeBase64(town.blocked))
    : town.blocked;
  const map = { width: town.width, height: town.height, blocked };
  const grid = makeGrid ? makeGrid(map, town.file) : map;

  const art = {
    manifest,
    map,
    grid,
    looks,
    npcs: npcMap,
    animals: animalsMap,
    cain: origArt.cain ?? null,
    wanderer: origArt.wanderer ?? null,
    alert: origArt.alert ?? null,
  };
  return {
    art,
    npcMetaById,
    ambientIds,
    ambientBehaviors,
    animalCount: animalsManifest.length,
    sceneObjCount,
  };
}

/** 擴大版俠盜營地：地圖換成往外接了風景的那張，其他全部沿用原營地，座標整體平移。 */
function buildHomeArt({ origArt, town, pages, entry, makeGrid, decodeBlocked }) {
  const from = origArt.manifest || {}, sample = origArt.looks?.[0]?.frames?.[0], Texture = sample?.constructor, Rectangle = sample?.frame?.constructor;
  if (!Texture || !Rectangle) throw new Error("無法從原營地取得 Texture／Rectangle");
  const dx = entry.padOffset?.x || 0, dy = entry.padOffset?.y || 0, base = town.sheets.length;
  const move = (list) => (list || []).map((o) => ({ ...o, x: o.x + dx, y: o.y + dy }));
  const manifest = {
    ...from, ...town,
    sheets: [...town.sheets, ...(from.sheets || [])],
    objects: move(from.objects).map((o) => ({ ...o, sheet: o.sheet + base })),
    npcs: move(from.npcs), animals: move(from.animals),
    ...(from.board && { board: { ...from.board, sheet: from.board.sheet + base } }),
    ...(Array.isArray(from.graves) && { graves: from.graves.map((x) => x + base) }),
  };
  delete manifest.yard; // 墓園只有專家模式用，專家模式一律維持原營地
  const map = { width: town.width, height: town.height, blocked: decodeBlocked ? decodeBlocked(town.blocked) : decodeBase64(town.blocked) };
  const looks = [...town.sheets.map((x) => buildLook(x, pages, town.gap ?? 0, Texture, Rectangle)), ...(origArt.looks || [])];
  // 遊戲把凱恩、流浪者、聖誕樹的位置寫死在原營地的座標
  const spot = (x, y) => ({ x: x + dx, y: y + dy });
  entry.spots = { cain: spot(1520, 1920), wanderer: spot(1072, 2032), tree: spot(1936, 1960) };
  return { ...origArt, manifest, map, grid: makeGrid ? makeGrid(map, town.file) : map, looks };
}

let pendingUnloadTimer = null;
function clearPendingUnload() {
  if (pendingUnloadTimer) {
    clearInterval(pendingUnloadTimer);
    pendingUnloadTimer = null;
  }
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
  let failedRetryAt = 0;
  let pendingMenuHeading = null;
  let lastWpActsSig = "";
  let pendingTarget = null;
  let activeRoof = null;
  const failedTowns = new Set();
  const rebuiltOnce = new Set();
  const registeredVoiceKeys = new Set();
  const mutedOriginalKeys = new Set();
  const customArts = new WeakMap(); // art -> { key, act, meta, entry, origArt, npcMetaById, rich }
  const townArts = new Map(); // `${indexKey}:${act}` -> art
  const wrapped = new WeakMap();
  const hooks = [];

  async function readText(path) {
    const r = await api.game.read(path);
    if (!r.ok) throw new Error(`${path.split("/").pop()} HTTP ${r.status}`);
    return r.text;
  }
  const isHardcore = (g) => g?.save?.mode === "hc";
  // 選俠盜營地時，擴大版準備好了就用擴大版（代號 1），不能用就維持原營地
  const effective = (v) => v === "original" && indexCache?.state === "ready" && indexCache.towns?.["1"]?.home && !failedTowns.has("1") && !missingAssets && !indexFailed && !isDesktopApp() && !isHardcore(api.game.raw()) ? "1" : v;
  const targetTown = () => {
    const v = String(api.settings.get("town") ?? "2");
    return effective(TOWNS[v] && v !== "1" ? v : "original");
  };
  const weatherOn = () => api.settings.get("weather") !== false;
  const musicOn = () => api.settings.get("music") !== false;
  const campInfo = (g) => {
    const art = g?.camp?.art;
    return art ? customArts.get(art) || null : null;
  };
  // 換了人物的城鎮才有；擴大版俠盜營地的人和功能都是原本的，不需要改名字、語音、商店
  const activeInfo = (g) => { const info = campInfo(g); return info?.home ? null : info; };

  function notify(key, text, seconds = 8) {
    if (disposed || key === lastNoticeKey) return;
    lastNoticeKey = key;
    api.ui.notice([text], seconds);
  }

  function applyVoiceMute(active) {
    if (typeof native?.sfxRules !== "function") return;
    if (active) {
      const patch = {};
      for (const k of ORIG_GREETING_KEYS) {
        patch[k] = { max: 0 };
        mutedOriginalKeys.add(k);
      }
      native.sfxRules(patch);
    } else if (mutedOriginalKeys.size > 0) {
      const patch = {};
      for (const k of mutedOriginalKeys) patch[k] = undefined;
      mutedOriginalKeys.clear();
      native.sfxRules(patch);
    }
  }

  function registerNpcVoices(entry) {
    if (!hasRichNpcs(entry) || typeof native?.mergeSounds !== "function") return;
    const sounds = {};
    const keys = new Set();
    for (const def of entry.npcs) {
      if (!def?.code || !def.sounds) continue;
      for (const slot of ["greeting", "farewell"]) {
        const rel = def.sounds[slot];
        if (!rel || typeof rel !== "string") continue;
        const key = `d2tk.npc.${def.code}.${slot}`;
        sounds[key] = {
          volume: 0.85,
          falloff: 4,
          priority: 255,
          variants: [{ file: rel }],
        };
        keys.add(key);
        registeredVoiceKeys.add(key);
      }
    }
    if (keys.size === 0) return;
    try {
      native.mergeSounds({ sounds, music: {} });
      // 確保卸載後曾被靜音的規則不會蓋掉新註冊的語音
      if (typeof native.sfxRules === "function") {
        const reset = {};
        for (const k of keys) reset[k] = undefined;
        native.sfxRules(reset);
      }
      if (typeof native.preloadSounds === "function") {
        native.preloadSounds((k) => keys.has(k));
      }
    } catch (e) {
      api.log.warn("註冊 NPC 語音失敗：" + String(e?.message || e));
    }
  }

  function disableRegisteredVoices() {
    if (registeredVoiceKeys.size === 0 || typeof native?.sfxRules !== "function") return;
    const patch = {};
    for (const k of registeredVoiceKeys) patch[k] = { max: 0 };
    native.sfxRules(patch);
    registeredVoiceKeys.clear();
  }

  function playRoleGreeting(info, roleId) {
    if (!info || typeof native?.sfxFn !== "function") return;
    const nm = info.npcMetaById.get(roleId);
    if (nm?.greetingKey) {
      try { native.sfxFn(nm.greetingKey); } catch {}
    }
  }

  function setupAmbientNpcs(g, info) {
    const view = g?.camp?.view;
    if (!view || !info?.ambientIds?.size) return;
    const walk = native?.canWalk || fallbackCanWalk;
    const ambientIdSet = info.ambientIds;

    // 1. 移除背景村民的碰撞（CampView.obstacles 依 view.npcs 索引建立）
    if (Array.isArray(view.npcs) && Array.isArray(view.obstacles)) {
      const keep = [];
      for (let i = 0; i < view.npcs.length; i++) {
        if (!ambientIdSet.has(view.npcs[i].id) && view.obstacles[i]) {
          keep.push(view.obstacles[i]);
        }
      }
      // 補上排行榜與墓碑（位在 view.npcs 之後）
      for (let i = view.npcs.length; i < view.obstacles.length; i++) {
        keep.push(view.obstacles[i]);
      }
      view.obstacles = keep;
    }

    // 2. 啟動路徑行走或原位閒晃（不給 obstacle，絕對不擋玩家與隊友）
    const pathWalkers = [];
    for (const [id, beh] of info.ambientBehaviors || []) {
      const npc = view.npc?.(id);
      if (!npc || !beh?.wl) continue;
      if (beh.path && beh.path.length >= 2) {
        pathWalkers.push({
          npc,
          wl: beh.wl,
          speed: beh.speed,
          pts: beh.path,
          idx: 0,
          wait: 0.4 + Math.random() * 1.4,
        });
      } else if (beh.roam && typeof npc.wander === "function") {
        npc.wander(beh.wl, beh.speed, (x, y) => walk(view.grid, x, y), Math.random, null);
      }
    }

    if (pathWalkers.length > 0 && typeof view.update === "function") {
      const origUpdate = view.update.bind(view);
      view.update = function (hero, dt, hover) {
        const res = origUpdate(hero, dt, hover);
        if (disposed) return res;
        for (let i = 0; i < pathWalkers.length; i++) {
          const w = pathWalkers[i];
          const n = w.npc;
          if (!n || n.sprite?.destroyed) continue;
          if (w.wait > 0) {
            w.wait -= dt;
            continue;
          }
          const target = w.pts[w.idx];
          const dx = target.x - n.x;
          const dy = target.y - n.y;
          const dist = Math.hypot(dx, dy);
          const step = w.speed * dt;
          n.time += dt;
          if (dist <= step || dist < 1) {
            n.moveTo(target.x, target.y);
            w.idx = (w.idx + 1) % w.pts.length;
            w.wait = 0.8 + Math.random() * 1.8;
          } else {
            n.moveTo(n.x + (dx / dist) * step, n.y + (dy / dist) * step);
            n.walkFrame(w.wl, dx, dy);
          }
        }
        return res;
      };
    }
    info.pathWalkerCount = pathWalkers.length;
  }

  function applyMusic(info) {
    if (!native?.musicFn || !native?.areaFn) return;
    if (info && !info.home && musicOn()) {
      native.musicFn("act" + info.act);
      native.areaFn(info.meta.audioName, info.act - 1);
    } else {
      native.musicFn("town");
    }
  }

  function stampBarNames(g, info) {
    const view = g?.camp?.view;
    if (!info || typeof view?.npc !== "function") return;
    for (const [id, nm] of info.npcMetaById) {
      const obj = view.npc(id);
      if (!obj) continue;
      if (nm.name) obj.barName = nm.name;
      if (nm.sharedWith) {
        if (obj.sprite) obj.sprite.visible = false;
        if (obj.label) obj.label.visible = false;
      }
    }
  }

  function updateGambleTitle(info) {
    if (!info || typeof document === "undefined") return;
    const gm = info.npcMetaById.get("gheed");
    if (!gm?.name) return;
    const h2 = document.querySelector("#town h2");
    if (!h2) return;
    const cur = String(h2.textContent || "").trim();
    if (cur && !cur.includes(gm.name) && /gamble|賭博|ギャンブル|도박/i.test(cur)) {
      h2.textContent = `${gm.name} · ${cur}`;
    }
  }

  function applyAfterLay(g, info) {
    if (!info) return;
    if (info.home) {
      const at = info.entry.spots.tree;
      if (g.christmasTree) { g.christmasTree.x = at.x; g.christmasTree.y = at.y; g.camp?.view?.setTree?.(g.christmasTree); }
      activeRoof?.restore?.();
      activeRoof = null;
      applyVoiceMute(false);
      applyMusic(info);
      return;
    }
    stampBarNames(g, info);
    setupAmbientNpcs(g, info);
    activeRoof?.restore?.();
    activeRoof = typeof roofInstall === "function" ? roofInstall(g.camp?.view) : null;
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
    applyVoiceMute(info.rich);
    applyMusic(info);
  }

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
      const mergeName = iExp.get(PATTERNS.mergeSounds.exec(itemArtText)?.[1]);
      const preloadName = iExp.get(PATTERNS.preloadSounds.exec(itemArtText)?.[1]);
      const diagName = iExp.get(PATTERNS.audioDiag.exec(itemArtText)?.[1]);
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
        mergeSounds: itemArtMod?.[mergeName] || null,
        preloadSounds: itemArtMod?.[preloadName] || null,
        audioDiag: itemArtMod?.[diagName] || null,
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
      if (disposed) return;
      if (targetTown() === "original") void probeIndex();
      else ensureLoaded();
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

  const isDesktopApp = () => {
    try { return typeof location !== "undefined" && location?.protocol === "app:"; }
    catch { return false; }
  };

  function classifyIndexFailure(idx) {
    const code = String(idx?.code || "");
    const reason = String(idx?.reason || "");
    if (code === "not_found" || /找不到.*安裝位置|找不到暗黑破壞神/.test(reason)) {
      return { key: "failed:not_found", text: pickText(TEXT.notFound, api) };
    }
    if (code === "unsupported" || /不支援/.test(reason)) {
      return { key: "failed:unsupported:" + reason, text: pickText(TEXT.unsupported, api) };
    }
    return { key: "failed:" + (reason || "unknown"), text: pickText(TEXT.failed, api) + (reason || "unknown") };
  }

  async function ensureLoaded() {
    const target = (pendingTarget ? effective(pendingTarget) : targetTown());
    const g = api.game.raw();
    if (disposed || fetchInFlight || target === "original" || isHardcore(g)) return;
    if (failedTowns.has(target)) return;
    if (missingAssets || indexFailed) {
      if (isDesktopApp() || Date.now() < failedRetryAt) return;
      // 設定頁改好後不必重開遊戲，每隔一段時間安靜重查一次（不重複彈出同樣通知）
      indexCache = null;
      indexFailed = false;
      missingAssets = false;
    }
    if (!origArt) return;

    const meta = TOWNS[target];
    fetchInFlight = true;
    try {
      if (isDesktopApp()) throw Object.assign(new Error("desktop"), { missing: true, desktop: true });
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
        failedRetryAt = 0;
        const pct = Number.isFinite(indexCache.progress) ? ` (${Math.round(indexCache.progress)}%)` : "";
        notify("building", pickText(TEXT.building, api) + pct, 10);
        scheduleRetry();
        return;
      }
      if (indexCache?.state === "failed") {
        indexFailed = true;
        failedRetryAt = Date.now() + FAILED_RETRY_MS;
        const info = classifyIndexFailure(indexCache);
        notify(info.key, info.text, 12);
        return;
      }
      if (indexCache?.state !== "ready") {
        indexFailed = true;
        failedRetryAt = Date.now() + FAILED_RETRY_MS;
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

      if (meta.home) {
        const art = buildHomeArt({ origArt, town, pages, entry, makeGrid: n.makeGrid, decodeBlocked: n.decodeBlocked });
        townArts.set(cacheKey, art);
        customArts.set(art, { key: cacheKey, act: meta.act, meta, entry, origArt, home: true, npcMetaById: new Map(), rich: false, ambientIds: new Set(), ambientBehaviors: new Map() });
        scheduleSwitch();
        return;
      }

      const sampleFrame = origArt.looks?.[0]?.frames?.[0];
      const Texture = sampleFrame?.constructor;
      const Rectangle = sampleFrame?.frame?.constructor;

      const rich = hasRichNpcs(entry);
      let smithLook = null;
      let smithNu = null;
      let richNpcLooks = null;
      let ambientAnims = null;
      let animalAnims = null;
      let sceneObjLooks = null;

      if (rich && Texture && Rectangle) {
        richNpcLooks = new Map();
        const unique = new Map();
        for (const def of entry.npcs) {
          if (!def?.code || def.sharedWith || !def.sprite?.NU?.file) continue;
          if (!unique.has(def.code)) unique.set(def.code, def.sprite.NU);
        }
        await Promise.all([...unique.entries()].map(async ([code, nu]) => {
          try {
            const tex = await n.loadAsset(D2_BASE + nu.file);
            richNpcLooks.set(code, buildNpcAnim(nu, tex, Texture, Rectangle));
          } catch (e) {
            api.log.warn(`NPC 外觀載入失敗（${code}）：${String(e?.message || e)}`);
          }
        }));
        registerNpcVoices(entry);

        // 載入一般村民／衛兵／小販／傭兵（去重載入 NU 與 WL）
        const rawAmb = Array.isArray(entry.ambientNpcs) ? entry.ambientNpcs : [];
        if (rawAmb.length > 0) {
          ambientAnims = new Map();
          const uniqueAmb = new Map();
          for (const amb of rawAmb) {
            if (!amb?.code || !amb.sprite?.NU?.file) continue;
            if (!uniqueAmb.has(amb.code)) uniqueAmb.set(amb.code, amb.sprite);
          }
          await Promise.all([...uniqueAmb.entries()].map(async ([code, spr]) => {
            const set = {};
            try {
              const nuTex = await n.loadAsset(D2_BASE + spr.NU.file);
              set.NU = buildNpcAnim(spr.NU, nuTex, Texture, Rectangle);
              if (spr.WL?.file) {
                const wlTex = await n.loadAsset(D2_BASE + spr.WL.file);
                set.WL = buildNpcAnim(spr.WL, wlTex, Texture, Rectangle);
              }
              ambientAnims.set(code, set);
            } catch (e) {
              api.log.warn(`村民外觀載入失敗（${code}）：${String(e?.message || e)}`);
            }
          }));
        }

        // 載入動物（優先重用 origArt.animals，避免重複下載／解碼）
        const rawAn = Array.isArray(entry.animals) ? entry.animals : [];
        if (rawAn.length > 0) {
          animalAnims = new Map();
          const seen = new Map();
          for (const an of rawAn) {
            if (an?.id && !seen.has(an.id)) seen.set(an.id, an);
          }
          await Promise.all([...seen.entries()].map(async ([id, an]) => {
            const existing = origArt.animals instanceof Map ? origArt.animals.get(id) : null;
            if (existing?.NU) {
              animalAnims.set(id, existing);
              return;
            }
            const set = {};
            try {
              for (const mode of ["NU", "WL", "S1"]) {
                const m = an[mode];
                if (!m?.file) continue;
                const tex = await n.loadAsset(D2_BASE + m.file);
                set[mode] = buildNpcAnim(m, tex, Texture, Rectangle);
              }
              if (set.NU) animalAnims.set(id, set);
            } catch (e) {
              api.log.warn(`動物外觀載入失敗（${id}）：${String(e?.message || e)}`);
            }
          }));
        }

        // 載入 DS1 type 2 動畫場景物件（依檔案路徑去重）
        const rawSo = Array.isArray(entry.sceneObjects) ? entry.sceneObjects : [];
        if (rawSo.length > 0) {
          sceneObjLooks = new Map();
          const uniqueSo = new Map();
          for (const so of rawSo) {
            const file = so?.sprite?.file;
            if (file && !uniqueSo.has(file)) uniqueSo.set(file, so.sprite);
          }
          await Promise.all([...uniqueSo.entries()].map(async ([file, spr]) => {
            try {
              const tex = await n.loadAsset(D2_BASE + file);
              sceneObjLooks.set(file, buildObjectLook(spr, tex, Texture, Rectangle));
            } catch (e) {
              api.log.warn(`場景物件載入失敗（${file}）：${String(e?.message || e)}`);
            }
          }));
        }
      } else {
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
      }
      if (disposed) return;

      const { art, npcMetaById, ambientIds, ambientBehaviors, animalCount, sceneObjCount } = buildTownArt({
        origArt, town, pages, entry, meta, smithLook, smithNu, richNpcLooks, ambientAnims, animalAnims, sceneObjLooks, api,
        makeGrid: n.makeGrid, decodeBlocked: n.decodeBlocked,
      });
      townArts.set(cacheKey, art);
      customArts.set(art, {
        key: cacheKey, act: meta.act, meta, entry, origArt, npcMetaById, rich,
        ambientIds, ambientBehaviors, animalCount, sceneObjCount, pathWalkerCount: 0,
      });
      if (lastNoticeKey === "building") api.ui.notice([]);
      lastNoticeKey = "";
      scheduleSwitch();
    } catch (e) {
      if (disposed) return;
      if (e?.missing) {
        missingAssets = true;
        failedRetryAt = e?.desktop ? Infinity : Date.now() + FAILED_RETRY_MS;
        if (e?.desktop) notify("desktop", pickText(TEXT.desktopApp, api), 12);
        else notify("missing", pickText(TEXT.missing, api), 12);
      } else {
        failedTowns.add(target);
        const msg = String(e?.message || e);
        if (target === "1") { api.log.warn("擴大版俠盜營地無法使用，維持原營地：" + msg); scheduleSwitch(); return; }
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

  function townAvailableState(key, g) {
    if (key === "original") return { disabled: false, reason: "" };
    if (isHardcore(g) || isDesktopApp() || missingAssets || indexFailed) return { disabled: true, reason: pickText(TEXT.townUnavailable, api) };
    if (!indexCache || indexCache.state === "building") return { disabled: true, reason: pickText(TEXT.townBuilding, api) };
    if (indexCache.state !== "ready" || !indexCache.towns?.[key] || indexCache.failed?.[key] || failedTowns.has(key)) {
      return { disabled: true, reason: pickText(TEXT.townUnavailable, api) };
    }
    return { disabled: false, reason: "" };
  }

  function buildTownChoices(g) {
    const curInfo = campInfo(g);
    const curKey = curInfo && !curInfo.home ? String(curInfo.act) : "original";
    return TOWN_ORDER.map((key) => {
      const meta = TOWNS[key];
      const entry = key === "original" ? null : indexCache?.towns?.[key];
      const label = key === "original" ? pickText(meta.name, api) : townLabel(meta, entry, api);
      const active = key === curKey;
      const st = townAvailableState(key, g);
      const disabled = !active && st.disabled;
      const lineText = active ? pickText(TEXT.townCurrent, api) : disabled ? st.reason : pickText(TEXT.townSwitch, api);
      const lineColor = active ? "gold" : disabled ? "grey" : "white";
      return {
        key,
        act: meta.act - 1,
        id: `town-${meta.act}`,
        label,
        active,
        disabled,
        line: { text: lineText, color: lineColor },
        hover: [label, lineText],
        onPick: () => requestTownSwitch(key),
      };
    });
  }

  function syncWaypointActs(g) {
    if (typeof api.ui?.setWaypointActs !== "function") return;
    if (disposed || !g || isHardcore(g) || isDesktopApp() || missingAssets || indexFailed) {
      if (lastWpActsSig !== "") {
        lastWpActsSig = "";
        api.ui.setWaypointActs(null);
      }
      return;
    }
    const items = buildTownChoices(g);
    const sig = items.map((x) => `${x.id}:${x.label}:${x.active ? 1 : 0}:${x.disabled ? 1 : 0}:${x.line.text}`).join("|");
    if (sig === lastWpActsSig) return;
    lastWpActsSig = sig;
    api.ui.setWaypointActs(items);
  }

  function requestTownSwitch(target) {
    if (disposed || !TOWNS[target]) return false;
    const g = api.game.raw();
    if (!g || isHardcore(g)) return false;
    const st = townAvailableState(target, g);
    if (target !== "original" && st.disabled) {
      notify("unavail:" + target, st.reason, 6);
      return false;
    }
    pendingTarget = target;
    // 寫回 mod 設定並同步回工具包（重新整理後仍維持）
    try { api.settings.set?.("town", target); } catch {}
    if (!canSwitchNow(g)) {
      notify("busy:" + target, pickText(TEXT.townBusy, api), 5);
      return true;
    }
    scheduleSwitch();
    return true;
  }

  function openTownTravelMenu(g, npcId) {
    if (!g || typeof g.showCampMenu !== "function") return;
    const items = buildTownChoices(g).map((c) => ({
      label: c.active ? `${c.label} · ${pickText(TEXT.townCurrent, api)}` : c.label,
      note: { text: c.line.text, color: c.line.color },
      disabled: c.active || c.disabled,
      run: () => {
        g.hud?.hideNpcMenu?.();
        if (!c.active && !c.disabled) requestTownSwitch(c.key);
      },
    }));
    g.showCampMenu(npcId, items);
  }

  async function maybeSwitchCamp() {
    if (disposed || switching) return;
    const g = api.game.raw();
    if (!g?.camp) return;

    const target = (pendingTarget ? effective(pendingTarget) : targetTown());
    const wantKey = isHardcore(g) || target === "original" ? "original" : `${indexCache?.key || ""}:${target}`;
    const wantArt = target === "original" || isHardcore(g) ? origArt : readyArtFor(target, g);
    if (!wantArt) {
      if (target !== "original" && !isHardcore(g)) void ensureLoaded();
      return;
    }

    const curArt = g.camp.art;
    const curInfo = campInfo(g);
    if (curArt === wantArt) {
      pendingTarget = null;
      if (lastMusicPref !== musicOn()) {
        lastMusicPref = musicOn();
        applyMusic(curInfo);
      }
      lastAppliedKey = wantKey;
      syncWaypointActs(g);
      return;
    }

    if (!canSwitchNow(g)) return;
    pendingTarget = null;
    switching = true;
    g.swapping = true;
    try {
      await g.veil?.down?.(VEIL_DOWN_SEC);
      if (disposed || !canSwitchNow(g, true)) return;
      g.layCamp(wantArt, null, true);
      lastAppliedKey = wantKey;
      lastMusicPref = musicOn();
      if (wantArt === origArt) {
        activeRoof?.restore?.();
        activeRoof = null;
        applyVoiceMute(false);
      }
    } catch (e) {
      api.log.warn("切換營地失敗：" + String(e?.message || e));
    } finally {
      try { await g.veil?.up?.(VEIL_UP_SEC); } catch {}
      g.swapping = false;
      switching = false;
      if (disposed && restoreOnDispose && origArt && g.state === "camp" && !g.trade && customArts.has(g.camp?.art)) {
        restoreOnDispose = false;
        try { g.layCamp(origArt, null, true); } catch {}
      } else if (!disposed) {
        syncWaypointActs(g);
        // 切換動畫期間若玩家又點了另一座城鎮，立刻接著切到最後選的那一座
        const nextTarget = (pendingTarget ? effective(pendingTarget) : targetTown());
        const nextKey = isHardcore(g) || nextTarget === "original" ? "original" : `${indexCache?.key || ""}:${nextTarget}`;
        if (nextKey !== lastAppliedKey) scheduleSwitch();
      }
    }
  }

  function wrapOnce(obj, name, make) {
    if (!obj || typeof obj[name] !== "function") return;
    let names = wrapped.get(obj);
    if (!names) { names = new Set(); wrapped.set(obj, names); }
    if (names.has(name)) return;
    const h = api.game.wrap(obj, name, make);
    if (h) { names.add(name); hooks.push(h); }
  }

  function wrapStoreTabs(g) {
    const d2 = g?.hud?.d2;
    if (!d2) return;
    for (const [panelKey, roleId, withOrigSuffix] of [
      ["store", "charsi", false],
      ["gamble", "gheed", true],
      ["akara", "akara", false],
    ]) {
      const panel = d2[panelKey];
      if (!panel || typeof panel.tabName !== "function") continue;
      wrapOnce(panel, "tabName", (original) => function (page, multi = false) {
        const res = original.call(this, page, multi);
        const curG = api.game.raw();
        const info = curG?.camp ? activeInfo(curG) : null;
        if (!info || page !== panelKey) return res;
        const npcName = info.npcMetaById.get(roleId)?.name;
        if (!npcName) return res;
        if (withOrigSuffix) {
          const suffix = pickText(TEXT.gamble, api);
          return `${npcName} · ${suffix}`;
        }
        return npcName;
      });
    }
  }

  function installHooks() {
    const g = api.game.raw();
    if (!g) return;
    wrapStoreTabs(g);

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

      if (!info) {
        const res = original.call(this, nextArt, pos, quiet);
        applyVoiceMute(false);
        return res;
      }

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

    // 對話選單標題：暫存要顯示的本人名字，透過 hud.showNpcMenu 傳進標題列
    if (g.hud && typeof g.hud.showNpcMenu === "function") {
      wrapOnce(g.hud, "showNpcMenu", (original) => function (pos, items, onClose, heading, spaced) {
        if (pendingMenuHeading && (!Array.isArray(heading) || heading.length === 0)) {
          return original.call(this, pos, items, onClose, [{ text: pendingMenuHeading, color: "gold" }], spaced);
        }
        return original.call(this, pos, items, onClose, heading, spaced);
      });
    }

    wrapOnce(g, "showCampMenu", (original) => function (id, items) {
      const info = this.camp ? activeInfo(this) : null;
      const nm = info?.npcMetaById.get(id);
      const canTravel = this.camp && !isHardcore(this) && !isDesktopApp() && !missingAssets && !indexFailed;
      let menuItems = items;
      // 第 4 章泰瑞爾（kashya 槽位）對話選單加上「前往其他城鎮」
      if (canTravel && id === "kashya" && info?.act === 4 && Array.isArray(menuItems) && !menuItems.some((x) => x?._d2travel)) {
        menuItems = [
          ...menuItems,
          {
            _d2travel: true,
            label: pickText(TEXT.travelMenu, api),
            note: { text: pickText(TEXT.travelNote, api), color: "grey" },
            run: () => {
              this.hud?.hideNpcMenu?.();
              openTownTravelMenu(this, id);
            },
          },
        ];
      }
      if (!info || !nm?.name) return original.call(this, id, menuItems);
      const prev = pendingMenuHeading;
      pendingMenuHeading = nm.name;
      try {
        // 第 4 章賈梅拉同時負責重置與賭博：點她時在原版 NPC 選單裡加上賭博選項
        if (id === "akara" && info.npcMetaById.get("gheed")?.sharedWith === "akara" && Array.isArray(menuItems)) {
          menuItems = [
            ...menuItems,
            {
              label: pickText(TEXT.gamble, api),
              note: { text: pickText(TEXT.gambleNote, api), color: "grey" },
              run: () => {
                this.hud?.hideNpcMenu?.();
                this.openCampTrade("gamble");
              },
            },
          ];
        }
        return original.call(this, id, menuItems);
      } finally {
        pendingMenuHeading = prev;
      }
    });

    // 商店／鍛造／賭博／重置：換上該章本人的 keeper 名稱、招呼與告別語音，並在開關後補回該章音樂
    wrapOnce(g, "openTown", (original) => function (trade) {
      wrapStoreTabs(this);
      const info = this.camp ? activeInfo(this) : null;
      if (!info || !trade || typeof trade !== "object") return original.call(this, trade);

      let roleId = null;
      if (trade.only === "gamble") roleId = "gheed";
      else if (trade.only === "akara") roleId = "akara";
      else if (!trade.keeper && (!trade.smith || trade.smith === "charsi") && (!trade.only || trade.only === "store" || trade.only === "forge")) {
        roleId = "charsi";
      }

      const next = { ...trade };
      if (roleId) {
        const nm = info.npcMetaById.get(roleId);
        if (nm) {
          const origGreeting = trade.keeper?.greeting ?? null;
          const origFarewell = trade.keeper?.farewell ?? null;
          next.keeper = {
            name: nm.name || pickText(info.meta.smithName, api),
            greeting: info.rich ? nm.greetingKey : (nm.greetingKey || origGreeting),
            farewell: info.rich ? nm.farewellKey : (nm.farewellKey || origFarewell),
          };
        }
      }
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
      if (roleId === "gamble") {
        updateGambleTitle(info);
        setTimeout(() => updateGambleTitle(info), 0)?.unref?.();
      }
      applyMusic(info);
      return r;
    });

    // 營地交談：關掉原角色語音，只播實際 NPC 本人的招呼；瓦瑞夫／馬席夫加上「前往其他城鎮」選單
    wrapOnce(g, "talkInCamp", (original) => function (id) {
      const info = this.camp ? activeInfo(this) : null;
      const res = info ? original.call(this, id) : original.call(this, id);
      if (info?.rich && (id === "akara" || id === "kashya" || id === "warriv1")) {
        playRoleGreeting(info, id);
      }
      const isTravelNpc = (id === "warriv1" && (!info || info.act === 2 || info.act === 3)) || id === "meshif1";
      if (isTravelNpc && !isHardcore(this) && !isDesktopApp() && !missingAssets && !indexFailed && typeof this.showCampMenu === "function") {
        this.showCampMenu(id, [
          {
            _d2travel: true,
            label: pickText(TEXT.travelMenu, api),
            note: { text: pickText(TEXT.travelNote, api), color: "grey" },
            run: () => {
              this.hud?.hideNpcMenu?.();
              openTownTravelMenu(this, id);
            },
          },
        ]);
      }
      return res;
    });

    // 鐵匠對話選單：換成該章鐵匠的招呼語音（先關掉恰西那一句，播本人的）
    wrapOnce(g, "charsiMenu", (original) => function (id) {
      const info = this.camp ? activeInfo(this) : null;
      if (!info || id !== "charsi" || typeof native?.sfxFn !== "function" || typeof native.sfxRules !== "function") {
        return original.call(this, id);
      }
      if (info.rich) {
        try { return original.call(this, id); }
        finally { playRoleGreeting(info, "charsi"); }
      }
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
    applyVoiceMute(false);
    disableRegisteredVoices();
    const g = api.game.raw();
    const wasCustom = !!g?.camp && customArts.has(g.camp.art);
    activeRoof?.restore?.();
    activeRoof = null;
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
    // 停用時正開著傳送點、商店或還在切換：等玩家回到營地畫面再換回原營地
    clearPendingUnload();
    const leftover = g?.camp?.art, home = origArt;
    if (leftover && home && customArts.has(leftover) && !restoreOnDispose) {
      const timer = setInterval(() => {
        if (pendingUnloadTimer !== timer) return clearInterval(timer);
        if (g.camp && g.camp.art !== leftover || !g.camp) { clearPendingUnload(); return; }
        if (g.state !== "camp" || g.swapping || g.trade) return;
        clearPendingUnload();
        try { g.layCamp(home, null, true); } catch {}
      }, 400);
      timer?.unref?.();
      pendingUnloadTimer = timer;
    }
    api.ui.setWaypointActs?.(null);
    lastWpActsSig = "";
    api.ui.notice([]);
  }

  async function probeIndex() {
    const g = api.game.raw();
    if (disposed || fetchInFlight || missingAssets || indexFailed || isHardcore(g) || isDesktopApp()) return;
    if (indexCache && indexCache.state !== "building") return;
    if (typeof api.game.read !== "function") return;
    fetchInFlight = true;
    try {
      const res = await api.game.read(INDEX_FILE);
      if (disposed) return;
      if (res.ok) {
        indexCache = JSON.parse(res.text);
        if (indexCache?.state === "building") scheduleRetry();
      } else if (res.status === 404) {
        missingAssets = true;
        failedRetryAt = Date.now() + FAILED_RETRY_MS;
      }
      syncWaypointActs(api.game.raw());
    } catch {
    } finally {
      fetchInFlight = false;
    }
  }

  function onCamp() {
    if (disposed) return;
    installHooks();
    const g = api.game.raw();
    if (g?.camp?.art && !customArts.has(g.camp.art)) origArt = g.camp.art;
    syncWaypointActs(g);
    if (isHardcore(g)) return;
    if (targetTown() === "original" && !indexCache) void probeIndex();
    scheduleSwitch();
  }

  function onCampTick() {
    if (disposed) return;
    const g = api.game.raw();
    if (!g?.camp) return;
    if (!customArts.has(g.camp.art) && !origArt) origArt = g.camp.art;
    syncWaypointActs(g);
    if (isHardcore(g)) return;

    const target = (pendingTarget ? effective(pendingTarget) : targetTown());
    const wantKey = target === "original" ? "original" : `${indexCache?.key || ""}:${target}`;
    const curInfo = campInfo(g);
    const blocked = target !== "original" && (failedTowns.has(target)
      || ((missingAssets || indexFailed) && (isDesktopApp() || Date.now() < failedRetryAt)));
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
    diagnostics: () => {
      const g = api.game.raw();
      const curInfo = activeInfo(g);
      return {
        target: targetTown(),
        indexState: indexCache?.state ?? null,
        indexVersion: indexCache?.version ?? null,
        cachedTowns: [...townArts.keys()],
        applied: lastAppliedKey || "original",
        missingAssets,
        indexFailed,
        failedTowns: [...failedTowns],
        richNpcs: !!curInfo?.rich,
        npcs: curInfo ? [...curInfo.npcMetaById.values()] : [],
        ambientCount: curInfo?.ambientIds?.size ?? 0,
        animalCount: curInfo?.animalCount ?? 0,
        sceneObjCount: curInfo?.sceneObjCount ?? 0,
        pathWalkerCount: curInfo?.pathWalkerCount ?? 0,
        roof: activeRoof?.stats?.() ?? null,
        voiceKeys: [...registeredVoiceKeys],
        mutedKeys: [...mutedOriginalKeys],
        audioDiag: typeof native?.audioDiag === "function" ? native.audioDiag() : null,
      };
    },
  };
}

let ctrl = null;

export default {
  onLoad(api) {
    clearPendingUnload();
    ctrl?.unload();
    ctrl = createController(api);
    api.onCleanup(() => { ctrl?.unload(); ctrl = null; });
    const g = api.game.raw();
    if (g) ctrl.onCamp();
  },
  onCamp() { ctrl?.onCamp(); },
  onCampTick() { ctrl?.onCampTick(); },
  diagnostics: () => ctrl?.diagnostics() ?? null,
  onUnload() { ctrl?.unload(); ctrl = null; },
};
