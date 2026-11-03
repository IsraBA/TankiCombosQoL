// מה ש-MAIN של הקומבואים מוצא בבאנדל, בתוך sandbox: טבלאות ה-$_$, מחזיק ה-store ובנאי הפעולות.
// ה-getter של המחזיק הוא המקור האמיתי מהבאנדל; הבנאים מזויפים, ולכן גם ה-head שלהם.
// שהרשומות האמיתיות נכונות בודק verify_shipped.js, על כל באנדל.

const fs = require("fs");

const EXT =
  "c:/Users/User/Documents/programming/Tanki Extensions/Combos Extension/TankiCombosQoL/";

// קבצי בלוק 3 ב-manifest, בסדר שלו
exports.MAIN_FILES = () =>
  require(EXT + "manifest.json").content_scripts
    .find((b) => b.world === "MAIN" && b.js.includes("features/combos/discovery/game/names.js"))
    .js;

exports.load = function (vm, ctx) {
  for (const f of exports.MAIN_FILES()) {
    vm.runInContext(fs.readFileSync(EXT + f, "utf8"), ctx, { filename: f.split("/").pop() });
  }
};

// השדות שכל בנאי כותב, בסדר הארגומנטים
function ctorFields(N) {
  const F = (o, ...k) => (o ? k.map((x) => o[x]) : null);
  return {
    mount: [N.mountActionClass, [N.actionItemField, N.actionNeedServerField]],
    select: [N.selectActionClass, [N.selectItemIdField]],
    resistApply: [N.resistApplyClass, F(N.resistApplyFields, "resistance", "index", "needServerMount")],
    resistUnmount: [N.resistUnmountClass, F(N.resistUnmountFields, "resistance", "needServerUnmount")],
    deviceInsert: [N.deviceInsertClass, F(N.deviceInsertFields, "device", "item")],
    deviceRemove: [N.deviceRemoveClass, F(N.deviceRemoveFields, "device", "item")],
    deviceLoad: [N.deviceLoadClass, F(N.deviceLoadFields, "itemId")],
    skinMount: [N.skinMountClass, F(N.skinMountFields, "skin", "item")],
  };
}

// שמות הגילוי, עם רשומות בנאים שמצביעות על הבנאים המזויפים
exports.names = function (N) {
  const out = JSON.parse(JSON.stringify(N));
  out.ctors = {};
  for (const [kind, [cls, fields]] of Object.entries(ctorFields(N))) {
    const args = fields.map((_, i) => "a" + i);
    const head = "function " + cls + "(" + args.join(",") + "){" +
      fields.map((f, i) => "this." + f + "=a" + i).join(",") + "}";
    out.ctors[kind] = { key: "k_" + kind, head };
  }
  return out;
};

// בונה בתוך ה-sandbox: store שרושם כל פעולה, ושורש state שהמוסך יושב בו.
// opts.ctors: אילו בנאים נמצאים בטבלאות (ברירת מחדל: כולם)
exports.SOURCE = `
globalThis.__fakeGame = function (N, opts) {
  opts = opts || {};
  const dispatched = [];
  globalThis.__dispatched = dispatched;
  const root = { other: { unrelated: true } };
  const store = {};
  store[N.store.dispatch] = function (a) {
    dispatched.push(a);
    if (globalThis.__onDispatch) globalThis.__onDispatch(a);
  };
  store[N.store.state] = root;

  // ה-getter של המחזיק, במקור שלו מהבאנדל
  const field = /this\\.([\\w$]+_1)/.exec(N.store.head)[1];
  function Holder() {}
  Holder.prototype[N.store.method] = (0, eval)("(" + N.store.head + ")");
  const holder = new Holder();
  if (!opts.noStore) holder[field] = store;

  // מודול זר עם אותו מפתח קודם בתור, ו-store מזויף ריק: ה-head חייב להכריע
  const decoy = { [N.store.dispatch]: function () { throw new Error("dispatched on a stranger"); } };
  decoy[N.store.state] = {};
  const stranger = {}; stranger.$_$ = stranger.$_$ || {};
  stranger.$_$[N.store.key] = { [N.store.method]: function () { return decoy; } };
  const redux = {}; redux.$_$ = redux.$_$ || {};
  redux.$_$[N.store.key] = holder;

  const ui = {}; ui.$_$ = ui.$_$ || {};
  for (const kind of Object.keys(N.ctors)) {
    if (opts.ctors && !opts.ctors.includes(kind)) continue;
    ui.$_$[N.ctors[kind].key] = (0, eval)("(" + N.ctors[kind].head + ")");
  }
  return { store, root, holder, field };
};
`;
