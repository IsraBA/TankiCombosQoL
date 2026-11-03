// features/combos/capture/game/store.js  [MAIN world]

// ה-store של המשחק, דרך טבלאות הייצוא: נגיש בכל רגע, בלי מלכודת ובלי מרוץ.
// הרציונל: CLAUDE.mds/garage-native.md

(function () {
  'use strict';

  const W = window;
  const NS = (W.__CMB = W.__CMB || {});
  const I = (NS.internals = NS.internals || {});

  // הערך המיוצא קבוע לכל חיי הדף; null לא נשמר
  const found = new Map();
  function exported(entry) {
    if (!entry) return null;
    let v = found.get(entry);
    if (!v) {
      v = W.TankiQoL && W.TankiQoL.Kotlin ? W.TankiQoL.Kotlin.find(entry) : null;
      if (v) found.set(entry, v);
    }
    return v || null;
  }

  // null עד שהמשחק בנה אותו (ה-lateinit זורק לפני כן)
  I.store = function () {
    const S = I.D && I.D.store;
    const holder = S && exported(S);
    if (!holder) return null;
    let store;
    try { store = holder[S.method](); } catch (e) { return null; }
    if (!store || typeof store[S.dispatch] !== 'function') return null;
    NS.debug.storeReached = true;
    return store;
  };

  I.rootState = function () {
    const s = I.store();
    const root = s ? s[I.D.store.state] : null;
    return root && typeof root === 'object' ? root : null;
  };

  // בדיקה מבנית: כל שדות ה-state של המוסך
  function looksLikeState(o) {
    if (!o || typeof o !== 'object') return false;
    const list = I.stateFieldList;
    if (!list.length) return false;
    for (let i = 0; i < list.length; i++) {
      if (!(list[i] in o)) return false;
    }
    return true;
  }

  // ה-state אימוטבילי ונבנה מחדש בכל פעולה; קוראים תמיד את הנוכחי
  let garageKey = null;
  function garageState() {
    const root = I.rootState();
    if (!root) return null;
    if (garageKey && looksLikeState(root[garageKey])) return root[garageKey];
    garageKey = null;
    for (const k of Object.keys(root)) {
      if (looksLikeState(root[k])) { garageKey = k; return root[k]; }
    }
    return null;
  }
  Object.defineProperty(I, 'latestState', { get: garageState, configurable: true });

  // שמות חדשים = רשומות חדשות; הישן כבר לא תקף
  I.resetStore = function () {
    found.clear();
    garageKey = null;
  };

  // בונה פעולה ב**בנאי האמיתי** ומשגר. אסור Object.create: יש פעולות
  // שההתנהגות שלהן היא closure שנוצר בבנאי.
  I.send = function (kind, args) {
    const Ctor = exported(I.D.ctors && I.D.ctors[kind]);
    if (typeof Ctor !== 'function') return { ok: false, error: kind + ' action not found in the bundle' };
    const s = I.store();
    if (!s) return { ok: false, error: 'could not reach the game store' };
    try {
      s[I.D.store.dispatch](new Ctor(...args));
      return { ok: true };
    } catch (e) {
      NS.debug.lastError = String(e);
      return { ok: false, error: String(e) };
    }
  };
})();
