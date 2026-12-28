// 玩法說明只寫在各 mod 的 mod.json；README 與官網的玩法說明由這裡產生，不要手改。
// 用法：node tools/sync-docs.cjs [官網 mods.html]；加 --check 只檢查、不寫檔（不一致就結束碼 1）
"use strict";
const fs = require("node:fs"), path = require("node:path");
const ROOT = path.resolve(__dirname, ".."), ORDER = ["party", "paragon", "camp-town", "daily-quests", "boss-rush", "endless-mode"];
const mods = () => ORDER.map((m) => JSON.parse(fs.readFileSync(path.join(ROOT, "mods", m, "mod.json"), "utf8")));
const between = (text, from, to, body, where) => {
  const a = text.indexOf(from), b = text.indexOf(to, a + from.length);
  if (a < 0 || b < 0) throw new Error(`${where} 找不到「${from.trim()}」到「${to.trim()}」`);
  return text.slice(0, a + from.length) + body + text.slice(b);
};
const newest = (list) => list.map((m) => m.minToolkit).filter(Boolean).sort((a, b) => a.localeCompare(b, "en", { numeric: true })).at(-1);

function readme(text, list) {
  const part = (m, lang, level) => `${level} ${m.names[lang]}\n\n${m.descriptions[lang]}\n\n${m.guide[lang].map((x) => "- " + x).join("\n")}\n\n`;
  text = between(text, "## 玩法說明\n\n", "## 自己做 mod", list.map((m) => part(m, "zh-TW", "###")).join(""), "README");
  text = between(text, "### How to play\n\n", "### Make your own", list.map((m) => part(m, "en", "####")).join(""), "README");
  const need = newest(list);
  return text.replace(/(必須搭配「D2 倖存者工具包」v)[\d.]+/, `$1${need}`).replace(/(require the D2 Survivors Toolkit v)[\d.]+/, `$1${need}`);
}
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const both = (zh, en) => `<span lang="zh-Hant">${esc(zh)}</span><span lang="en">${esc(en)}</span>`;
function site(text, list) {
  const items = (m, lang) => m.guide[lang].map((x) => `<li>${esc(x)}</li>`).join("");
  const cards = list.map((m) => `<article><h3>${both(m.names["zh-TW"], m.names.en)}</h3><p>${both(m.descriptions["zh-TW"], m.descriptions.en)}</p><details><summary>${both("玩法說明", "How to play")}</summary><ul lang="zh-Hant">${items(m, "zh-TW")}</ul>\n      <ul lang="en">${items(m, "en")}</ul></details></article>`).join("");
  const need = newest(list);
  return between(text, '<div class="cards">', "</div>", cards, "官網").replace(/(下載工具包<\/a> v)[\d.]+/, `$1${need}`).replace(/(toolkit<\/a>, version )[\d.]+/i, `$1${need}`);
}
function sync(file, make, check) {
  const raw = fs.readFileSync(file, "utf8"), text = raw.replace(/\r\n/g, "\n"), next = make(text, mods());
  if (next === text) return true;
  if (!check) fs.writeFileSync(file, raw.includes("\r\n") ? next.replace(/\n/g, "\r\n") : next);
  return false;
}
module.exports = { checkReadme: () => sync(path.join(ROOT, "README.md"), readme, true) };
if (require.main === module) {
  const args = process.argv.slice(2), check = args.includes("--check"), page = args.find((x) => !x.startsWith("--"));
  const same = [["README.md", sync(path.join(ROOT, "README.md"), readme, check)], ...(page ? [[page, sync(page, site, check)]] : [])];
  for (const [name, ok] of same) console.log(ok ? `✔ ${name} 已是最新` : check ? `✘ ${name} 和 mod.json 不一致，請跑 node tools/sync-docs.cjs` : `✔ 已更新 ${name}`);
  if (check && same.some(([, ok]) => !ok)) process.exitCode = 1;
}
