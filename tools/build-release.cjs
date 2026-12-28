// 產生發布檔：dist/catalog.json 與每個 mod 的 zip。用法：node tools/build-release.cjs
"use strict";
const fs = require("node:fs"), path = require("node:path"), zlib = require("node:zlib"), crypto = require("node:crypto");
const ROOT = path.resolve(__dirname, ".."), MODS = path.join(ROOT, "mods"), OUT = path.join(ROOT, "dist");
const { bundle } = require("./bundle.cjs");
const MIN_TOOLKIT = "1.2.12"; // 第一個支援 mod 的版本。只有真的需要新功能的 mod 才在 mod.json 寫 minToolkit

const crcTable = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const DATE = 0x21; // 1980-01-01：固定時間，內容相同時雜湊就相同
function zip(files) {
  const parts = [], central = []; let offset = 0;
  for (const [name, data] of files) {
    const n = Buffer.from(name, "utf8"), packed = zlib.deflateRawSync(data, { level: 9 }), h = Buffer.alloc(30), c = Buffer.alloc(46), crc = crc32(data);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(DATE, 12);
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(packed.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 30); c.writeUInt32LE(offset, 42);
    parts.push(h, n, packed); central.push(c, n); offset += 30 + n.length + packed.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, dir, end]);
}

fs.mkdirSync(OUT, { recursive: true });
// 換行統一成 LF，不同電腦產生的檔案才會相同
const read = (file) => Buffer.from(fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n"), "utf8");
const mods = fs.readdirSync(MODS).filter((d) => fs.existsSync(path.join(MODS, d, "mod.json"))).sort().map((dir) => {
  const manifest = JSON.parse(fs.readFileSync(path.join(MODS, dir, "mod.json"), "utf8"));
  if (!manifest.guide?.["zh-TW"]?.length || !manifest.guide?.en?.length) throw new Error(dir + "：缺玩法說明（guide）");
  for (const lines of Object.values(manifest.guide)) if (lines.length > 12 || lines.some((x) => [...x].length > 200)) throw new Error(dir + "：玩法說明最多 12 行、每行 200 字");
  // 沒寫 testedBuilds 時工具包會標「未測試」；互斥則不能和其他 mod 一起開
  if (!manifest.game?.testedBuilds?.includes(manifest.game.maxBuild)) throw new Error(dir + "：game.testedBuilds 要包含目前的遊戲版本");
  if (manifest.conflictsWith?.length) throw new Error(dir + "：自己的 mod 要能互相搭配，不可宣告 conflictsWith");
  const data = zip([["mod.json", read(path.join(MODS, dir, "mod.json"))], [manifest.entry, Buffer.from(bundle(path.join(MODS, dir, manifest.entry)), "utf8")]]);
  const file = `${manifest.id}-${manifest.version}.zip`;
  fs.writeFileSync(path.join(OUT, file), data);
  return {
    id: manifest.id, version: manifest.version, names: manifest.names, descriptions: manifest.descriptions, guide: manifest.guide,
    save: manifest.save || "isolated", kind: manifest.kind || "mode", hooks: manifest.declares?.hooks || [], ...(manifest.autoModes?.length && { autoModes: manifest.autoModes }), ...(manifest.waypoint?.length && { waypoint: manifest.waypoint }),
    conflictsWith: manifest.conflictsWith || [], game: manifest.game, minToolkit: manifest.minToolkit || MIN_TOOLKIT,
    file, sha256: crypto.createHash("sha256").update(data).digest("hex"), size: data.length,
  };
});
fs.writeFileSync(path.join(OUT, "catalog.json"), JSON.stringify({ schema: 1, generatedAt: new Date().toISOString(), mods }, null, 2) + "\n");
console.log(mods.map((m) => `${m.file}  ${m.size} bytes  ${m.sha256}`).join("\n"));
