// shared/game/kotlin.js  [MAIN world]

// טבלאות הייצוא ($_$) של מודולי קוטלין, כשהבאנדל עולה. הרציונל: CLAUDE.mds/architecture.md
(function () {
  "use strict";

  const W = window;
  const T = (window.TankiQoL = window.TankiQoL || {});
  // רשום בכל בלוק MAIN שצריך אותו; הראשון מנצח
  if (T.Kotlin) return;

  // שם של המהדר, לא של המשחק: נדרך לפני הבאנדל
  const KEY = "$_$";
  const tables = [];
  const K = (T.Kotlin = { tables, error: null });

  try {
    Object.defineProperty(W.Object.prototype, KEY, {
      configurable: true,
      enumerable: false,
      get() {
        return undefined;
      },
      // t.$_$=t.$_$||{} — פעם אחת לכל מודול, ואז own property
      set(v) {
        Object.defineProperty(this, KEY, { value: v, writable: true, configurable: true, enumerable: true });
        if (v && typeof v === "object") tables.push(v);
      },
    });
  } catch (e) {
    K.error = String(e);
  }

  // רשומה מהגילוי -> הערך המיוצא. המפתח חוזר בין מודולים;
  // תחילת המקור (של הפונקציה, או של המתודה שלה) מכריעה
  K.find = function (e) {
    if (!e || !e.key || !e.head) return null;
    for (const table of tables) {
      const v = table[e.key];
      let fn = v;
      try {
        if (e.method) fn = v && typeof v === "object" ? v[e.method] : null;
        if (typeof fn === "function" && Function.prototype.toString.call(fn).startsWith(e.head)) return v;
      } catch (err) { /* ערך זר שלא נותן לקרוא אותו */ }
    }
    return null;
  };
})();
