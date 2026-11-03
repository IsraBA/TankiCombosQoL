// מריץ את discover() המשוגר מול כל הבאנדלים, ומוודא שכל שם שהתוסף צריך נמצא.
// לתוסף אין שמות מראש: מה שלא נמצא כאן לא יעבוד במשחק.

const fs = require("fs");
const path = require("path");

const EXT =
  "c:/Users/User/Documents/programming/Tanki Extensions/Combos Extension/TankiCombosQoL";
const DIR = "c:/Users/User/Documents/programming/Tanki Extensions/research";

// טוענים את קבצי הגילוי המשוגרים כמו שהם, בסדר של ה-manifest
const vm = require("vm");
const DISCOVER_FILES = require("./game_names").garageFiles();
const dctx = vm.createContext({ console });
vm.runInContext("globalThis.window = globalThis;", dctx);
for (const f of DISCOVER_FILES) {
  vm.runInContext(
    fs.readFileSync(path.join(EXT, f), "utf8"),
    dctx,
    { filename: f },
  );
}
const discover = vm.runInContext(
  "window.TankiQoL.GarageDiscover.discover",
  dctx,
);

// עוגן שני ובלתי תלוי לאותו store: הניווט של ה-HUD משגר עליו GoTo
const hctx = vm.createContext({ console });
vm.runInContext("globalThis.window = globalThis;", hctx);
for (const f of ["model/layout.js", "discovery/read.js", "discovery/modules.js", "discovery/navigation.js"]) {
  vm.runInContext(fs.readFileSync(path.join(EXT, "features/hud", f), "utf8"), hctx, { filename: f });
}
const navigation = vm.runInContext("window.TankiQoL.HudParse.navigation", hctx);

const REQUIRED_STATE = ["mountedItems", "items", "isLoaded", "currentCategory"];
const REQUIRED_ITEM = ["id", "name", "category", "mounted", "mountIndex"];

// השדות שאנחנו מצפים לקבל, כולל התוספות
const EXTRAS = {
  modificationFields: ["baseItemId", "modificationIndex"],
  upgradeFields: ["currentLevel"],
  deviceFields: [
    "id",
    "baseItemId",
    "installed",
    "name",
    "previewImage",
    "infinityLifetimeItem",
  ],
  // פעולות הכתיבה של ההגנות
  resistUnmountFields: ["resistance", "needServerUnmount"],
  resistApplyFields: ["resistance", "index", "needServerMount"],
  resistMountFields: ["resistance", "index"],
  mountThunkFields: ["item", "needServerMount"],
  // פעולות האוגמנטים
  deviceInsertFields: ["device", "item"],
  deviceRemoveFields: ["device", "item"],
  deviceLoadFields: ["itemId"],
  skinMountFields: ["skin", "item"],
};

// מה ש-MAIN יקבל מטבלאות הייצוא, מול הבאנדל עצמו: הרשומה מובילה בדיוק
// להגדרה שהגילוי התכוון אליה, והיא היחידה שמתחילה כך
const KINDS = {
  mount: "mountActionClass", select: "selectActionClass",
  resistApply: "resistApplyClass", resistUnmount: "resistUnmountClass",
  deviceInsert: "deviceInsertClass", deviceRemove: "deviceRemoveClass",
  deviceLoad: "deviceLoadClass", skinMount: "skinMountClass",
};
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function exportedAs(src, at, key, local) {
  const table = src.indexOf("t.$_$=t.$_$||{}", at);
  const end = src.indexOf("}(t.exports", at);
  return table > 0 && table < end &&
    new RegExp("t\\.\\$_\\$\\." + esc(key) + "=" + esc(local) + "[,}]").test(src.slice(table, end));
}
function checkExports(src, r) {
  const out = [];
  const S = r.store;
  const one = (h) => src.indexOf(h) >= 0 && src.indexOf(h) === src.lastIndexOf(h);
  if (!S) return ["store MISSING"];
  if (!one(S.head)) out.push("store getter head not unique");
  // המחזיק: <local>=new <cls>, מיוצא במפתח, וה-getter שלו הוא ה-head
  const gAt = src.indexOf(S.head);
  const cls = /[\w$]+\(([\w$]+)\)\.[\w$]+=$/.exec(src.slice(gAt - 60, gAt));
  const inst = cls && new RegExp("[,;(]([\\w$]+)=new " + esc(cls[1]) + "[,;)]").exec(
    src.slice(src.lastIndexOf(":(t,n,i)=>{!function(", gAt), src.indexOf("}(t.exports", gAt)));
  if (!inst || !exportedAs(src, gAt, S.key, inst[1])) out.push("store holder not exported as " + S.key);
  // ה-thunk של הבחירה מקבל את ה-store וקורא <state>.<garage>: אותו שדה
  const sel = new RegExp("function " + esc(r.selectActionClass) + "\\(t\\)\\{[^]{0,120}?var r=t\\.([\\w$]+_1)\\.").exec(src);
  if (!sel || sel[1] !== S.state) out.push(`store.state ${S.state} != what the select thunk reads (${sel && sel[1]})`);
  for (const [kind, clsKey] of Object.entries(KINDS)) {
    const e = r.ctors && r.ctors[kind];
    if (!e) { out.push("ctor " + kind + " MISSING"); continue; }
    if (!e.head.startsWith("function " + r[clsKey] + "(")) out.push("ctor " + kind + " head is not " + r[clsKey]);
    if (!one(e.head)) { out.push("ctor " + kind + " head not unique"); continue; }
    if (!exportedAs(src, src.indexOf(e.head), e.key, r[clsKey])) out.push("ctor " + kind + " not exported as " + e.key);
  }
  return out;
}

let pass = 0,
  fail = 0;
for (const b of fs
  .readdirSync(DIR)
  .filter((f) => /^main\.[a-f0-9]+\.js$/.test(f))) {
  const src = fs.readFileSync(path.join(DIR, b), "utf8");
  const t0 = Date.now();
  const r = discover(src);
  const ms = Date.now() - t0;

  if (!r) {
    console.log(`FAIL ${b}: discover() returned null`);
    fail++;
    continue;
  }

  const problems = [];
  REQUIRED_STATE.forEach((k) => {
    if (!r.stateFields[k]) problems.push("state." + k);
  });
  // ה-cooldown קיים במשחק שנים; בלעדיו נצייד בזמן חסימה והשרת ידחה
  ["delayMountTimeMs", "unlockedProtectionSlots"].forEach((k) => {
    if (!r.stateFields[k]) problems.push("state." + k);
  });
  REQUIRED_ITEM.forEach((k) => {
    if (!r.itemFields[k]) problems.push("item." + k);
  });
  [
    "preview",
    "modification",
    "upgradeableParams",
    "mountedSkin",
    "mountedShotSkin",
    "skinPreview",
  ].forEach((k) => {
    if (!r.itemFields[k]) problems.push("item." + k);
  });
  for (const grp of Object.keys(EXTRAS)) {
    if (!r[grp]) {
      problems.push(grp + " MISSING");
      continue;
    }
    EXTRAS[grp].forEach((k) => {
      if (!r[grp][k]) problems.push(grp + "." + k);
    });
  }
  if (!r.maxLevelMethod) problems.push("maxLevelMethod");
  if (!r.isMaxedMethod) problems.push("isMaxedMethod");
  // הרנדומייזר: נדירות, מלאי, וכמה דרגות Mk קיימות לסוג
  ["rarity", "count", "countable", "availableSkins"].forEach((k) => {
    if (!r.itemFields[k]) problems.push("item." + k);
  });
  if (!r.deviceFields || !r.deviceFields.rarity) problems.push("deviceFields.rarity");
  if (!r.modificationFields || !r.modificationFields.modificationCount) {
    problems.push("modificationFields.modificationCount");
  }
  if (!r.urlMethod) problems.push("urlMethod");
  // מסלול השליחה לשרת
  [
    "mountActionClass",
    "actionItemField",
    "actionNeedServerField",
    "selectActionClass",
    "selectItemIdField",
    "resistUnmountClass",
    "resistApplyClass",
    "resistMountClass",
    "mountThunkClass",
    "deviceInsertClass",
    "deviceRemoveClass",
    "deviceLoadClass",
    "skinMountClass",
  ].forEach((k) => {
    if (!r[k]) problems.push(k);
  });
  problems.push(...checkExports(src, r));
  const nav = navigation(src);
  if (!nav || !r.store || nav.store.dispatch !== r.store.dispatch)
    problems.push(`store.dispatch ${r.store && r.store.dispatch} != the HUD navigation's (${nav && nav.store.dispatch})`);

  const ok = problems.length === 0;
  console.log(
    `${ok ? "PASS" : "FAIL"} ${b} (${ms}ms) store=${r.store ? r.store.method + "()." + r.store.dispatch : "?"} url=${r.urlMethod} maxLvl=${r.maxLevelMethod}()` +
      `\n       mk=modification.${r.modificationFields ? r.modificationFields.modificationIndex : "?"}` +
      `  lvl=upgradeableParams.${r.upgradeFields ? r.upgradeFields.currentLevel : "?"}` +
      `  augment.installed=${r.deviceFields ? r.deviceFields.installed : "?"}` +
      `\n       resist: apply=${r.resistApplyClass} unmount=${r.resistUnmountClass}` +
      `  thunks: mount=${r.resistMountClass} item=${r.mountThunkClass}` +
      `
       device: insert=${r.deviceInsertClass} remove=${r.deviceRemoveClass} load=${r.deviceLoadClass}`,
  );
  if (problems.length) console.log("       problems:", problems.join(", "));
  ok ? pass++ : fail++;
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
