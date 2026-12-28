"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
if (process.versions.electron && process.argv.includes("--real-dom")) {
  realDom().catch(err => { console.error(err); require("electron").app.exit(1); });
} else {
const panelLib = new Function(fs.readFileSync(path.join(__dirname, "../mods/party/panel.js"), "utf8") + "\nreturn partyPanel;")();

class Element {
  constructor(doc, tag) { this.doc = doc; this.tagName = tag; this.style = {}; this.dataset = {}; this.attributes = {}; this.children = []; this.listeners = {}; this.parentNode = null; this.textContent = ""; }
  append(...nodes) { for (const node of nodes) { node.remove?.(); node.parentNode = this; this.children.push(node); } }
  replaceChildren(...nodes) { for (const node of this.children) node.parentNode = null; this.children = []; this.append(...nodes); }
  remove() { if (this.parentNode) { const p = this.parentNode; p.children = p.children.filter(x => x !== this); this.parentNode = null; } }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  addEventListener(k, fn) { (this.listeners[k] ||= []).push(fn); }
  click() { this.onclick?.(); }
  focus() { this.doc.activeElement = this; }
  cloneNode() { return new Element(this.doc, this.tagName); }
  querySelectorAll(selector) { return this.children.flatMap(x => [...(selector === "[data-party-focus]" && x.dataset.partyFocus ? [x] : []), ...x.querySelectorAll(selector)]); }
}
class Document {
  constructor() { this.body = new Element(this, "body"); this.activeElement = this.body; this.listeners = {}; this.defaultView = { getComputedStyle: () => ({ backgroundImage: "none" }) }; }
  createElement(tag) { return new Element(this, tag); }
  getElementById() { return null; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter(x => x !== fn); }
  dispatch(type, extra = {}) { const e = { type, stopped: false, prevented: false, stopPropagation() { this.stopped = true; }, stopImmediatePropagation() { this.stopped = true; }, preventDefault() { this.prevented = true; }, ...extra }; for (const fn of [...(this.listeners[type] || [])]) fn(e); return e; }
}
const doc = new Document(), calls = [];
const previous = () => {};
const d2 = {
  onPanelClose: previous, hideHover() {},
  canvas(value) { const el = doc.createElement("span"); el.textContent = value; return el; },
  textButton(rect, caption, hover, click) { const el = doc.createElement("button"); el.onclick = click; return el; },
  closeButton() { const el = doc.createElement("button"); el.onclick = () => this.onPanelClose(); return el; },
};
const game = { hud: { d2 }, camp: { art: { manifest: { waypoint: { background: "local-waypoint.png" } } } } };
const model = { title: "隊伍", self: { name: "玩家", level: 20, cls: "Amazon", state: "out", stance: { word: "智慧", hint: "看情況" } }, rows: Array.from({ length: 10 }, (_, i) => ({ cls: "class" + i, name: "隊友" + i, level: i + 1, state: i ? "out" : "in" })), mode: "normal", skills: "balanced", merc: true, mapSize: 2 };
const handlers = { stance: cls => calls.push(["stance", cls]), toggle: cls => calls.push(["toggle", cls]), all: () => calls.push(["all"]), none: () => calls.push(["none"]), random: () => calls.push(["random"]), setMode: v => calls.push(["mode", v]), setSkills: v => calls.push(["skills", v]), setMerc: v => calls.push(["merc", v]), mercenaryScreen: () => calls.push(["screen"]), close: () => calls.push(["close"]) };
const ui = panelLib.create({ game, document: doc, lang: "zh-TW" });
const find = id => doc.body.querySelectorAll("[data-party-focus]").find(el => el.dataset.partyFocus === id);
assert.equal(ui.open(model, handlers), true);
assert.equal(ui.isOpen(), true);
assert.notEqual(d2.onPanelClose, previous);
const tab = doc.dispatch("keydown", { key: "Tab" });
assert.equal(tab.prevented, true); assert.equal(tab.stopped, true); assert.equal(doc.activeElement.dataset.partyFocus, "row:self");
const enter = doc.dispatch("keydown", { key: "Enter" });
assert.equal(enter.prevented, true); assert.equal(enter.stopped, true); assert.deepEqual(calls.pop(), ["toggle", "self"]);
assert.equal(find("row:self").style.left, "226px"); assert.equal(find("row:self").style.width, "66px"); assert.equal(find("stance:self").style.left, "174px"); find("stance:self").onclick(); assert.deepEqual(calls.pop(), ["stance", "Amazon"]);
assert.equal(doc.body.querySelectorAll("[data-party-focus]").filter(x => x.dataset.partyFocus.startsWith("row:")).length, 8);
find("row:class0").onclick(); find("all").onclick(); find("none").onclick(); find("random").onclick(); find("mode").onclick(); find("skills").onclick(); find("merc").onclick(); find("mercScreen").onclick();
assert.deepEqual(calls.slice(0, 8), [["toggle", "class0"], ["all"], ["none"], ["random"], ["mode", "training"], ["skills", "focused"], ["merc", false], ["screen"]]);
find("down").onclick(); assert.ok(find("row:class7")); assert.equal(find("row:class0"), undefined);
assert.equal(find("stance:class7"), undefined); ui.update({ ...model, rows: model.rows.map((r) => r.cls === "class7" ? { ...r, stance: { word: "智慧", hint: "看情況" } } : r) }); find("stance:class7").onclick(); assert.deepEqual(calls.pop(), ["stance", "class7"]); ui.update(model);
find("row:class7").focus(); ui.update({ ...model, mode: "training" });
assert.equal(doc.activeElement.dataset.partyFocus, "row:class7"); assert.ok(find("row:class7"));
assert.equal(doc.dispatch("keyup", { key: "w" }).stopped, false, "放開按鍵要讓遊戲知道"); assert.equal(doc.dispatch("keydown", { key: "w" }).stopped, true);
const key = doc.dispatch("keydown", { key: "Escape" });
assert.equal(key.prevented, true); assert.equal(key.stopped, true); assert.equal(ui.isOpen(), false);
assert.equal(d2.onPanelClose, previous); assert.equal(doc.body.children.length, 0); assert.equal(doc.listeners.keydown.length, 0); assert.deepEqual(calls.at(-1), ["close"]);
assert.equal(ui.open(model, handlers), true); find("close").onclick(); assert.equal(ui.isOpen(), false); assert.equal(d2.onPanelClose, previous);
const missing = panelLib.create({ game: {}, document: doc }); assert.equal(missing.open(model, handlers), false); assert.equal(doc.body.children.length, 0);
const noArt = panelLib.create({ game: { hud: { d2 } }, document: doc }); assert.equal(noArt.open(model, handlers), false); assert.equal(d2.onPanelClose, previous);
console.log("隊伍面板測試通過");
}

async function realDom() {
  const { app, BrowserWindow } = require("electron");
  const os = require("node:os");
  app.setPath("userData", fs.mkdtempSync(path.join(os.tmpdir(), "party-panel-electron-")));
  app.disableHardwareAcceleration();
  await app.whenReady();
  const win = new BrowserWindow({ width: 1280, height: 720, show: false, webPreferences: { offscreen: true, backgroundThrottling: false } });
  win.webContents.on("console-message", (_event, level, message) => console.log("Renderer:", message || level?.message || level));
  await win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent("<!doctype html><html><head><style>html{--ui-scale:1.2}body{margin:0;background:#201a12;color:white;font-family:Arial}button:focus-visible{outline:2px solid #fff}</style></head><body><button id='outside'>外部</button></body></html>"));
  const art = path.join(process.env.APPDATA, "D2 Survivors", "d2");
  const image = name => "data:image/png;base64," + fs.readFileSync(path.join(art, name)).toString("base64");
  const source = fs.readFileSync(path.join(__dirname, "../mods/party/panel.js"), "utf8");
  const setup = `(() => {
    const partyPanel = new Function(${JSON.stringify(source)} + '\\nreturn partyPanel;')();
    const art = ${JSON.stringify({ bg: image("town/waypoint.png"), button: image("ui/button-0.png"), down: image("ui/button-1.png") })};
    document.documentElement.style.setProperty('--d2-button', 'url("' + art.button + '")');
    document.documentElement.style.setProperty('--d2-button-down', 'url("' + art.down + '")');
    const pos = (el, r) => Object.assign(el.style, {position:'absolute', left:r[0]+'px', top:r[1]+'px', width:r[2]+'px', height:r[3]+'px'});
    const d2 = { onPanelClose: null, hideHover() {}, canvas(s, font, color) { const e = document.createElement('span'); e.textContent = s; e.style.color = ({white:'#ddd',green:'#70d060',grey:'#aaa',gold:'#c6a660'})[color] || '#fff'; e.style.fontSize = font === 'font16' ? '13px' : '10px'; return e; }, textButton(r, label, hover, fn) { const e = document.createElement('button'); pos(e,r); e.onclick=fn; return e; }, closeButton(r) { const e=document.createElement('button'); pos(e,r); e.style.setProperty('--up', 'url("'+art.button+'")'); e.style.setProperty('--down', 'url("'+art.down+'")'); e.textContent='×'; e.onclick=()=>this.onPanelClose(); return e; } };
    const game = {hud:{d2},camp:{art:{manifest:{waypoint:{background:art.bg}}}}};
    const rows = ['amazon','sorceress','necromancer','paladin','barbarian','druid','assassin','warlock'].map((cls,i)=>({cls,name:cls,level:20+i,state:i%2?'out':'in'}));
    const face = document.createElement('canvas'); face.width=2; face.height=2; face.getContext('2d').fillStyle='#ff0000'; face.getContext('2d').fillRect(0,0,2,2); rows[0].face=face;
    const model = {title:'隊伍',self:{name:'玩家',level:40,cls:'amazon'},rows,mode:'normal',skills:'balanced',merc:true,mapSize:3};
    window.result = {calls:[], world:0, worldClicks:0};
    document.addEventListener('keydown',()=>window.result.world++);
    document.addEventListener('click',()=>window.result.worldClicks++);
    window.ui = partyPanel.create({game,document,lang:'zh-TW'});
    window.ui.open(model,{toggle:cls=>window.result.calls.push(cls),close:()=>window.result.closed=true});
    window.model = model;
    return window.ui.isOpen();
  })()`;
  new Function(setup);
  assert.equal(await win.webContents.executeJavaScript(setup), true);
  await win.webContents.executeJavaScript("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))");
  const layout = await win.webContents.executeJavaScript(`(() => { const e=document.querySelector('[role=dialog] [data-party-focus="close"]'); const r=e.parentElement.getBoundingClientRect(); return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,rows:document.querySelectorAll('[data-party-focus^="row:"]').length,background:getComputedStyle(e.parentElement).backgroundImage,button:getComputedStyle(document.querySelector('[data-party-focus="row:amazon"]')).backgroundImage}; })()`);
  assert.equal(layout.rows, 8); assert.ok(layout.top >= 0 && layout.bottom <= 720 && layout.left >= 0 && layout.right <= 1280); assert.match(layout.background, /^url\(/); assert.match(layout.button, /^url\(/);
  assert.equal(await win.webContents.executeJavaScript("document.querySelector('[role=dialog] canvas').getContext('2d').getImageData(0,0,1,1).data[0]"), 255);
  await win.webContents.executeJavaScript("model.rows[0].face=null; ui.update(model)");
  win.webContents.sendInputEvent({ type: "keyDown", keyCode: "Enter" });
  win.webContents.sendInputEvent({ type: "keyUp", keyCode: "Enter" });
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.deepEqual(await win.webContents.executeJavaScript("window.result.calls"), ["self"]);
  assert.equal(await win.webContents.executeJavaScript("window.result.world"), 0);
  const pt = await win.webContents.executeJavaScript(`(() => {const r=document.querySelector('[data-party-focus="row:sorceress"]').getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};})()`);
  win.webContents.sendInputEvent({ type: "mouseDown", x: pt.x, y: pt.y, button: "left", clickCount: 1 });
  win.webContents.sendInputEvent({ type: "mouseUp", x: pt.x, y: pt.y, button: "left", clickCount: 1 });
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.deepEqual(await win.webContents.executeJavaScript("window.result.calls"), ["self", "sorceress"]);
  assert.equal(await win.webContents.executeJavaScript("window.result.worldClicks"), 0);
  assert.equal(await win.webContents.executeJavaScript(`(() => { document.querySelector('[data-party-focus="down"]').click(); document.querySelector('[data-party-focus="row:warlock"]').focus(); ui.update(model); return document.activeElement.dataset.partyFocus; })()`), "row:warlock");
  const target = process.env.PARTY_PANEL_SCREENSHOT;
  if (target) fs.writeFileSync(target, (await win.webContents.capturePage()).toPNG());
  win.webContents.sendInputEvent({ type: "keyDown", keyCode: "Escape" });
  win.webContents.sendInputEvent({ type: "keyUp", keyCode: "Escape" });
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal(await win.webContents.executeJavaScript("window.result.closed && !window.ui.isOpen() && !document.querySelector('[role=dialog]')"), true);
  console.log("Electron 離屏 DOM 測試通過", JSON.stringify({ left: layout.left, top: layout.top, right: layout.right, bottom: layout.bottom, rows: layout.rows }));
  win.destroy(); app.quit();
}
