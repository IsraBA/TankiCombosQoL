// features/combos/discovery/game/names.js  [MAIN world]

// שמות ממוזערים של הבילד (רק מה שהתגלה), מוני דיבוג ומיפוי קטגוריות.

(function () {
  'use strict';

  const NS = (window.__CMB = window.__CMB || {});
  // מרחב פנימי משותף לכל קבצי game/ (השמות, העוזרים, ה-store)
  const I = (NS.internals = NS.internals || {});

  // אין שמות מראש: הכול מגיע מ-discovery/detect.js, ועד אז הכול כבוי
  I.D = null;              // מפת השמות הפעילה

  // רשימת שדות ה-state, מחושבת מראש — נבדקת בכל קריאת state
  I.stateFieldList = [];

  // מיפוי קטגוריות המשחק לחריצי הקומבו
  I.CATEGORY_TO_SLOT = {
    WEAPON: 'turret',
    ARMOR: 'hull',
    DRONE: 'drone',
    BAZOOKA: 'grenade',
    RESISTANCE_MODULE: 'protection',
    PAINT: 'paint',
    INVENTORY: 'supply',
    SKIN: 'skin',
    SKINS_SHOT: 'shotSkin',
    KIT: 'kit',
  };

  NS.debug = {
    discovered: false,
    storeReached: false,
    selectsSent: 0,
    resistMountsSent: 0,
    resistUnmountsSent: 0,
    devicesInstalled: 0,
    devicesRemoved: 0,
    catalogRequests: 0,
    skinsApplied: 0,
    cooldownBlocks: 0,
    reads: 0,
    lastReadMs: 0,
    lastNodes: 0,
    truncated: false,
    lastError: null,
  };

  // החלפת מפת השמות במה שהתגלה לבילד הרץ; אין מלכודת לדרוך
  I.applyNames = function (d) {
    I.D = d;
    I.stateFieldList = Object.values(d.stateFields);
    NS.debug.discovered = true;
    I.resetStore();
  };

  NS.names = function () { return I.D; };
  NS.state = function () { return I.latestState; };
})();
