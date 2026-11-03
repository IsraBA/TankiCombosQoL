// מריץ את קבצי garage/ המשוגרים בתוך sandbox ומאמת את מסלול הקריאה:
// readCombo, readIndex, וההודעות שנכנסות דרך הגשר.

const vm = require("vm");

const FS = require("./fake_store");

const posted = [];
const listeners = [];
const ctx = vm.createContext({ console, setTimeout, Date });
vm.runInContext(
  `
  globalThis.window = globalThis;
  globalThis.__posted = [];
  globalThis.__listeners = [];
  window.addEventListener = function (t, fn) { if (t === 'message') __listeners.push(fn); };
  window.postMessage = function (m) { __posted.push(m); };
`,
  ctx,
);
FS.load(vm, ctx);
vm.runInContext(FS.SOURCE, ctx);

// ---- לפני הגילוי: אין שמות, אין מלכודות, ותשובה מיידית ----
const NAMES = FS.names(require("./game_names").garage());
const trapsBefore = vm.runInContext(
  "Object.getOwnPropertyNames(Object.prototype).filter((k) => /_1$/.test(k))", ctx);
vm.runInContext(`
  __listeners.forEach((fn) => fn({
    source: window,
    data: { __cmb: true, dir: 'i2m', action: 'readCombo', payload: { id: 5 } },
  }));
`, ctx);
const earlyReply = vm.runInContext("__posted.find((m) => m.action === 'comboResult')", ctx);
const namesBefore = vm.runInContext("__CMB.names()", ctx);

// הבאג שזה נועד לסגור: המשחק בונה את ה-store ואת המוסך **לפני** שהשמות
// מגיעים (טעינה ראשונה של באנדל חדש). אחר כך אין שום פעולה של המשחק.
vm.runInContext(
  `
(function () {
  const S = ${JSON.stringify(NAMES)};
  globalThis.__game = __fakeGame(S);
  const SF = S.stateFields, IF = S.itemFields, DF = S.deviceFields;
  const MF = S.modificationFields, UF = S.upgradeFields;

  let seq = 0;
  function item(name, cat, mounted, idx, extra) {
    const o = {};
    o[IF.id] = 'id' + (++seq);
    o[IF.name] = name;
    o[IF.category] = cat;
    o[IF.mounted] = mounted;
    o[IF.mountIndex] = idx;
    o[IF.owned] = true;
    o[IF.preview] = { [S.urlMethod]: () => 'https://cdn/' + name + '.webp' };
    Object.assign(o, extra || {});
    return o;
  }
  const mod = {}; mod[MF.baseItemId] = 'base6'; mod[MF.modificationIndex] = 4;
  const up = {}; up[UF.currentLevel] = 12; up[S.maxLevelMethod] = () => 45;

  const turret = item('Firebird', 'WEAPON', true, 0);
  turret[IF.modification] = mod;
  turret[IF.mountedSkin] = 'id8';
  const hull = item('Hornet', 'ARMOR', true, 0);
  const items = [
    turret, hull,
    item('Crisis', 'DRONE', true, 0),
    item('Bomb', 'BAZOOKA', true, 0),
    item('Red', 'PAINT', true, 0),
    item('Spider', 'RESISTANCE_MODULE', true, 1, (() => { const e = {}; e[IF.upgradeableParams] = up; return e; })()),
    item('Owl', 'RESISTANCE_MODULE', true, 0),
    item('Gold skin', 'SKIN', false, -1),
    item('Shop turret', 'WEAPON', false, -1),
  ];
  items[7][IF.id] = 'id8';           // הסקין שהתותח נושא
  items[8][IF.owned] = false;        // פריט מהחנות

  function device(id, name, base, installed, owned) {
    const o = {};
    o[DF.id] = id; o[DF.baseItemId] = base; o[DF.installed] = installed;
    o[DF.name] = name; o[DF.category] = 'DEVICE';
    o[DF.infinityLifetimeItem] = owned !== false;
    o[DF.previewImage] = { [S.urlMethod]: () => 'https://cdn/' + name + '.webp' };
    return o;
  }
  const devices = [
    device('dev1', 'Pulsar', 'base6', true),      // מותקן על התותח
    device('dev2', 'Overdrive', 'base6', false),
    device('dev3', 'Shield', 'id2', true),        // מותקן על הגוף
    device('dev9', 'ForSale', 'base6', false, false),
  ];

  const state = {};
  for (const f of Object.values(SF)) state[f] = null;
  state[SF.items] = items;
  state[SF.devices] = { list: devices };
  __game.root.garage = state;
  globalThis.__state = state;
})();
`,
  ctx,
);
const storeBeforeNames = vm.runInContext("__CMB.internals.latestState", ctx);

// השמות מגיעים כמו מ-detect.js, הרבה אחרי
vm.runInContext(`
  __listeners.forEach((fn) => fn({
    source: window,
    data: { __cmb: true, dir: 'i2m', action: 'garageConstants', payload: ${JSON.stringify(NAMES)} },
  }));
`, ctx);

let pass = 0,
  fail = 0;
function check(name, cond) {
  if (cond) {
    pass++;
    console.log("PASS " + name);
  } else {
    fail++;
    console.log("FAIL " + name);
  }
}

check("no names before discovery — nothing is hardcoded", namesBefore === null);
check("…and no trap on Object.prototype", trapsBefore.length === 0);
check("a request before discovery is answered at once, as a failure",
  !!earlyReply && earlyReply.payload.id === 5 && earlyReply.payload.ok === false);

check("before the names nothing is read, though the game already built it", storeBeforeNames == null);
check("…and the only trap armed is the compiler's $_$, no game name",
  vm.runInContext("Object.getOwnPropertyNames(Object.prototype).filter((k) => k !== '__proto__' && Object.getOwnPropertyDescriptor(Object.prototype, k).set).join()", ctx) === "$_$");
check("names that arrive late still find the state the game built before them",
  vm.runInContext("__CMB.state() === __state", ctx));
check("…through the store, not a trap", vm.runInContext("__CMB.debug.storeReached", ctx) === true);

const read = vm.runInContext("__CMB.read()", ctx);
check("state read ok", read.ok === true);
check(
  "turret resolved",
  read.combo.turret && read.combo.turret.name === "Firebird",
);
check("turret Mk is 1-based", read.combo.turret.mk === 5);
check(
  "turret baseItemId from modification",
  read.combo.turret.baseItemId === "base6",
);
check(
  "turret image URL was called",
  read.combo.turret.image === "https://cdn/Firebird.webp",
);
check(
  "turret skin resolved by id",
  read.combo.turretSkin && read.combo.turretSkin.name === "Gold skin",
);
check("hull resolved", read.combo.hull && read.combo.hull.name === "Hornet");
check(
  "grenade category BAZOOKA -> grenade",
  read.combo.grenade && read.combo.grenade.name === "Bomb",
);
check("drone resolved", read.combo.drone && read.combo.drone.name === "Crisis");
check("paint resolved", read.combo.paint && read.combo.paint.name === "Red");
check(
  "protections sorted by mountIndex",
  read.combo.protection.map((p) => p.name).join(",") === "Owl,Spider",
);
check("protection lvl read", read.combo.protection[1].lvl === 12);
check("protection lvlMax from method", read.combo.protection[1].lvlMax === 45);
check(
  "turret augment joined by baseItemId",
  read.combo.turretAugment && read.combo.turretAugment.name === "Pulsar",
);
check(
  "hull augment joined by item id",
  read.combo.hullAugment && read.combo.hullAugment.name === "Shield",
);
check(
  "unmounted-item augments listed separately",
  Array.isArray(read.augmentsOnUnmounted),
);

const index = vm.runInContext("__CMB.index()", ctx);
check("index ok", index.ok === true);
check("index carries every item, owned or not", index.items.length === 9);
check(
  "index marks the shop item as not owned",
  index.items.find((i) => i.name === "Shop turret").owned === false,
);
check(
  "index devices carry ownership",
  index.devices.find((d) => d.name === "ForSale").owned === false,
);
check("index devices come from the canonical list", index.devices.length === 4);

// הגשר: בקשת readCombo צריכה לחזור כ-comboResult עם אותו מזהה
vm.runInContext(
  `
  __listeners.forEach((fn) => fn({
    source: window,
    data: { __cmb: true, dir: 'i2m', action: 'readIndex', payload: { id: 77 } },
  }));
`,
  ctx,
);
const replies = vm.runInContext("__posted", ctx);
const indexReply = replies.find((m) => m.action === "indexResult");
check(
  "bridge replied to readIndex",
  !!indexReply && indexReply.payload.id === 77,
);
check(
  "bridge reply carries the data",
  !!indexReply && indexReply.payload.items.length === 9,
);
check(
  "boot announced ready",
  replies.some((m) => m.action === "ready"),
);

// ---- ה-state אימוטבילי: כל גרסה חדשה נקראת מיד, בלי פעולה שלנו ----
vm.runInContext(
  `
  globalThis.__state2 = Object.assign({}, __state);
  __game.root.garage = __state2;
`,
  ctx,
);
check("a new garage state is the one read, at once", vm.runInContext("__CMB.state() === __state2", ctx));
vm.runInContext(
  `
  globalThis.__state3 = Object.assign({}, __state);
  __game.store[__CMB.names().store.state] = { other: 1, renamed: __state3 };
`,
  ctx,
);
check("…and so is a whole new root, wherever the garage sits in it",
  vm.runInContext("__CMB.state() === __state3", ctx));

// שמות חדשים (מטמון ישן שהתחדש) — שום דבר לא נתקע על הישנים
vm.runInContext(
  `
  __listeners.forEach((fn) => fn({
    source: window,
    data: { __cmb: true, dir: 'i2m', action: 'garageConstants', payload: JSON.parse(JSON.stringify(__CMB.names())) },
  }));
`,
  ctx,
);
check("newer names read the same live state", vm.runInContext("__CMB.state() === __state3", ctx));

// לפני שהמשחק בנה את ה-store: ה-lateinit זורק, ואנחנו רק עונים "אין"
vm.runInContext("__game.holder[__game.field] = null; __posted.length = 0;", ctx);
check("no store yet: no state, and nothing throws", vm.runInContext("__CMB.state()", ctx) === null);
vm.runInContext(`
  __listeners.forEach((fn) => fn({
    source: window,
    data: { __cmb: true, dir: 'i2m', action: 'readIndex', payload: { id: 88 } },
  }));
`, ctx);
const noStore = vm.runInContext("__posted.find((m) => m.action === 'indexResult')", ctx);
check("…and a request is still answered, as a failure",
  !!noStore && noStore.payload.id === 88 && noStore.payload.ok === false);
vm.runInContext("__game.holder[__game.field] = __game.store;", ctx);
check("once it exists it is found, no reload", vm.runInContext("__CMB.state() === __state3", ctx));

console.log("");
console.log(fail ? `${fail} FAILED, ${pass} passed` : "all checks passed");
process.exit(fail ? 1 : 0);
