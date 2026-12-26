// 把 mod 的多個檔案合成一個：主程式裡單獨一行的「// @include 檔名」換成該檔內容（工具包只載入一個進入點檔案）
"use strict";
const fs = require("node:fs"), path = require("node:path");
const read = (file) => fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
exports.bundle = (entry) => read(entry).replace(/^\/\/ @include ([\w.-]+)$/gm, (_, name) => read(path.join(path.dirname(entry), name)).trimEnd());
