// features/combos/discovery/index.js  [ISOLATED world]

// מרכיב את הגילוי המלא: הליבה חובה, וכל השאר תוספות שכישלונן אינו מפיל.

(function () {
  'use strict';
  window.TankiQoL = window.TankiQoL || {};
  const GD = (window.TankiQoL.GarageDiscover = window.TankiQoL.GarageDiscover || {});

  GD.discover = function (src) {
    const core = GD.discoverState(src);
    if (!core) return null;

    const { stateFields, itemFields, itemBody } = core;
    const out = { stateFields, itemFields };

    Object.assign(out, GD.discoverReadExtras(src, itemFields));
    Object.assign(out, GD.discoverActions(src));

    const skin = GD.discoverSkinMount(src, itemFields, itemBody);
    if (skin) Object.assign(out, skin);

    const send = GD.discoverSend(src, stateFields, itemFields);
    if (send) Object.assign(out, send);

    // בלי ה-store אין ממה לקרוא ואין לאן לשגר: גם זו ליבה
    const ex = GD.discoverExports(src, out);
    if (!ex.store) return null;
    out.store = ex.store;
    out.ctors = ex.ctors;
    return out;
  };
})();
