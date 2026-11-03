// features/combos/equip/game/mount.js  [MAIN world]

// הרכבת פריט בפעולה של המשחק עצמו, ובחירתו כדי שמודל התלת-ממד יעקוב.

(function () {
  'use strict';

  const NS = (window.__CMB = window.__CMB || {});
  const I = (NS.internals = NS.internals || {});

  // needServer=false מעדכן **רק מקומית** ולא שולח כלום החוצה.
  // ההרכבה לבדה לא מזיזה את המודל — הבחירה היא שמזיזה אותו.
  I.mountViaAction = function (rawItem, needServer) {
    const r = I.send('mount', [rawItem, !!needServer]);
    if (!r.ok) return r;
    // רענון המודל נכשל בשקט — ההרכבה עצמה כבר הצליחה
    const refreshed = I.selectItem(rawItem);
    return { ok: true, previewRefreshed: refreshed };
  };

  // המודל מציג את הפריט ה**נבחר**, והמשחק בוחר בעצמו את הצבע הראשון
  // בקטגוריה אחרי החלפת צבע — וגם מעבר כרטיסייה דורס את הבחירה שלנו.
  I.selectMountedPaint = function () {
    if (!I.latestState) return false;
    const IF = I.D.itemFields;
    try {
      const paint = I.collect(I.latestState).items.find(
        (it) => it[IF.mounted] === true && I.enumName(it[IF.category]) === 'PAINT',
      );
      return paint ? I.selectItem(paint) : false;
    } catch (e) {
      NS.debug.lastError = String(e);
      return false;
    }
  };

  // thunk: ה-closure שנבנה בבנאי מאתר את הפריט לפי המזהה
  I.selectItem = function (rawItem) {
    const r = I.send('select', [rawItem[I.D.itemFields.id]]);
    if (r.ok) NS.debug.selectsSent++;
    return r.ok;
  };
})();
