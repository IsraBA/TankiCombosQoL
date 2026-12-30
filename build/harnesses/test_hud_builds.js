// גילוי ה-HUD על כל באנדל שיש ב-research/: השמות של MAIN, מיפוי הרכיבים
// והגיאומטריה. שני בילדים נבדקים גם מול מה שנמדד חי במשחק.
// node build/harnesses/test_hud_builds.js

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const EXT =
  "c:/Users/User/Documents/programming/Tanki Extensions/Combos Extension/TankiCombosQoL";
const RESEARCH = "c:/Users/User/Documents/programming/Tanki Extensions/research";
const FILES = ["features/hud/model/layout.js"].concat(
  ["read", "engine", "roles", "modules", "strategies", "tank", "abilities", "supplies", "texts", "killlog", "navigation", "assets", "compose"]
    .map((f) => "features/hud/discovery/" + f + ".js"));

let failures = 0;
function ok(label, cond) {
  console.log((cond ? "OK  " : "FAIL") + "   " + label);
  if (!cond) failures++;
}

const ctx = { console: { log() {} } };
vm.createContext(ctx);
vm.runInContext("globalThis.window = globalThis;", ctx);
for (const f of FILES) {
  vm.runInContext(fs.readFileSync(path.join(EXT, f), "utf8"), ctx, { filename: f });
}
const discover = ctx.window.TankiQoL.HudDiscover.discover;
const navigation = ctx.window.TankiQoL.HudParse.navigation;

// ה-MAIN מזהה כל פונקציה לפי מפתח + תחילת המקור; הצורה של כל אחת
const NAV_SHAPES = {
  store: /^function [\w$]+\(\)\{return null==([\w$]+)&&new [\w$]+,\1\}$/,   // singleton
  goTo: /^function [\w$]+\(t,n\)\{n=n===[\w$]+\|\|n,this\.[\w$]+=t,this\.[\w$]+=n\}$/,  // (screen, history=true)
  screen: /^function [\w$]+\(\)\{[\w$]+\.call\(this\),this\.[\w$]+="Lobby\.Settings"\}$/,
  select: /^function [\w$]+\(t\)\{this\.[\w$]+=t\}$/,
  category: /^function\(t\)\{switch\(t\)\{case"/,
};

// אילו שמות MAIN צריך: המפתחות של I.N, שאין להם ערך מראש
const main = { window: {} };
vm.createContext(main);
vm.runInContext("var window = globalThis;" +
  fs.readFileSync(path.join(EXT, "features/hud/capture/game/names.js"), "utf8"), main);
const MAIN = main.__HUD.internals;

// כל רכיב חייב אתר הוספה; מצב הקרב — אחד לכל מצב משחק
const ROLES = { status: 5, chat: 1, killLog: 1, radar: 1, overdrive: 1, nukeRing: 1,
  activeSupplies: 1, hpBar: 1, energyBar: 1, supplyRow: 1 };
const ELEMENTS = ["radar", "bars", "effects", "chat", "status", "overdrive", "grenades", "supplies", "killLog"];

// נמדד חי: 7f05e212 מהקרב של המפתח, f1de53fa מה-POC (research/CLAUDE.md)
const LIVE = {
  "main.7f05e212.js": { 9097271: "status", 9099905: "status", 9102320: "status", 9104826: "status",
    9107266: "status", 9069527: "chat", 7977679: "killLog", 8000400: "radar", 8038021: "overdrive",
    8034140: "nukeRing", 8362191: "activeSupplies", 9153727: "hpBar", 8365273: "energyBar", 7231752: "supplyRow" },
  "main.f1de53fa.js": { 7977434: "killLog", 9069282: "chat", 8000155: "radar", 8037776: "overdrive",
    8033895: "nukeRing", 8361946: "activeSupplies", 9153482: "hpBar", 7231540: "supplyRow",
    8365028: "energyBar", 9102075: "status" },
};

// מ-ee3e6f05: סלוט אימוג'י אחרון בשורה, והשורה הימנית זזה מרווח אחד שמאלה.
// מחזיר את הפריסות בלי שני אלה, להשוואה לבילד הישן ביותר
const EMOJI_ICON = "emojiCooldownHudElementEnabled";
function withoutEmoji(layouts) {
  const out = JSON.parse(JSON.stringify(layouts));
  out.default.grenades = out.default.grenades.noEmoji;
  out.centered.supplies = out.centered.supplies.noEmoji;
  out.default.supplies.x.off += 6;
  return out;
}

const bundles = fs.readdirSync(RESEARCH).filter((f) => /^main\.\w+\.js$/.test(f))
  .sort((a, b) => fs.statSync(path.join(RESEARCH, a)).mtimeMs - fs.statSync(path.join(RESEARCH, b)).mtimeMs);
ok("there are bundles to test against", bundles.length >= 2);
ok("MAIN carries no names before discovery", Object.keys(MAIN.N).every((k) => MAIN.N[k] === null) &&
  Object.keys(MAIN.offsets).length === 0);
let reference = null;

for (const b of bundles) {
  console.log("\n-- " + b);
  const src = fs.readFileSync(path.join(RESEARCH, b), "utf8");

  // הניווט של המשחק להגדרות > Controls
  const nav = navigation(src);
  ok("the game's own way to Settings > Controls was found", !!nav);
  if (nav) {
    const bad = Object.keys(NAV_SHAPES).filter((k) => !nav[k] || !NAV_SHAPES[k].test(nav[k].head));
    ok("…each of its five functions has the expected shape" + (bad.length ? " — off: " + bad.join(",") : ""), !bad.length);
    const twice = Object.keys(NAV_SHAPES).filter((k) => nav[k] && src.split(nav[k].head).length !== 2);
    ok("…and each head occurs once in the bundle, so MAIN cannot pick a stranger" +
      (twice.length ? " — repeated: " + twice.join(",") : ""), !twice.length);
    ok("…the store is reached through an accessor and dispatched on", /^[\w$]+$/.test(nav.store.getter) &&
      /^[\w$]+$/.test(nav.store.dispatch) && nav.control === "CONTROL");
  }

  const got = discover(src);
  ok("discovery runs", !!got && !!got.game);
  if (!got || !got.game) continue;
  const { names, offsets } = got.game;

  const missing = Object.keys(MAIN.N).filter((k) => names[k] == null);
  ok("every name MAIN needs was found" + (missing.length ? " — missing " + missing.join(",") : ""), !missing.length);
  ok("…and nothing MAIN would not take", Object.keys(names).every((k) => k in MAIN.N));

  const tally = {};
  for (const role of Object.values(offsets)) tally[role] = (tally[role] || 0) + 1;
  const wrong = Object.keys(ROLES).filter((r) => tally[r] !== ROLES[r]);
  ok("every element has its add sites" + (wrong.length ? " — off: " + wrong.map((r) => r + "=" + (tally[r] || 0)).join(",") : ""),
    !wrong.length && Object.keys(tally).length === Object.keys(ROLES).length);

  const live = LIVE[b];
  if (live) {
    ok("…at exactly the offsets measured live",
      Object.keys(live).every((at) => offsets[at] === live[at]));
  }

  ok("every canvas element's geometry came out of the bundle",
    ELEMENTS.every((id) => (got.covered || []).includes(id)));
  const hasEmoji = src.includes('"emojiCooldownElement"');
  const row = (l, id) => (got.layouts[l] || {})[id] || { parts: [] };
  const rows = [row("default", "grenades"), row("centered", "supplies")];
  ok("the chat's emoji pass is found exactly where there is one", !!got.game.chatEmoji === hasEmoji);
  if (hasEmoji) {
    ok("the emoji slot is the last slot of the row in both layouts", rows.every((r) =>
      r.parts.filter((p) => p.kind === "slot").map((p) => p.icon).pop() === EMOJI_ICON));
    ok("…with its icon found", !!(got.assets || {})[EMOJI_ICON]);
    ok("…and a second recipe for a player who turned emojis off", rows.every((r) => !!r.noEmoji));
    ok("…while the right row keeps its width, a gap further from the edge",
      row("default", "supplies").w === 294 && row("default", "supplies").x.off === -76);
  } else {
    ok("no emoji slot in a build that has none", rows.every((r) => !r.noEmoji));
  }
  const layouts = JSON.stringify(hasEmoji && rows.every((r) => r.noEmoji) ? withoutEmoji(got.layouts) : got.layouts);
  if (!reference) reference = layouts;
  ok("…the same geometry as the oldest bundle (the rest of the HUD has not moved)", layouts === reference);

}

console.log(failures ? `\n${failures} check(s) FAILED` : "\nall checks passed");
process.exit(failures ? 1 : 0);
