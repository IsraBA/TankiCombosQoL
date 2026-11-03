// features/combos/equip/game/skins.js  [MAIN world]

// סקין אינו פריט מורכב אלא מערכת בצורת אוגמנט: פעולת (סקין, פריט).

(function () {
  'use strict';

  const NS = (window.__CMB = window.__CMB || {});
  const I = (NS.internals = NS.internals || {});

  // אין "הסרת סקין" — תמיד מחליפים באחר. כבר מוחל -> אפס פעולות.
  I.applySkin = function (rawItem, skinId) {
    if (!I.latestState) return { ok: false, error: 'garage state not captured' };
    if (!rawItem) return { ok: false, error: 'no item given' };
    if (skinId == null) return { ok: true, changed: false, kept: null };

    const IF = I.D.itemFields;
    const want = String(skinId);
    const currentId = IF.mountedSkin ? I.idToString(rawItem[IF.mountedSkin]) : null;
    if (currentId === want) return { ok: true, changed: false, kept: want };

    const skin = I.collect(I.latestState).byId.get(want);
    if (!skin) {
      return { ok: false, notOwned: true, error: 'skin not in garage state: ' + want };
    }
    if (I.enumName(skin[IF.category]) !== 'SKIN') {
      return { ok: false, error: 'item ' + want + ' is not a skin' };
    }
    // המוסך מציג גם סקינים למכירה. בלי הבדיקה הזו ההחלה "מצליחה"
    // מקומית, השרת דוחה, ואחרי ריענון הסקין חוזר לקודם.
    if (skin[IF.owned] !== true) {
      return { ok: false, notOwned: true,
        error: 'skin ' + skin[IF.name] + ' is not owned on this account' };
    }

    const r = I.send('skinMount', [skin, rawItem]);
    if (!r.ok) return r;
    NS.debug.skinsApplied++;
    // הבחירה בפריט הבסיס היא מה שמזיז את מודל התלת-ממד
    const refreshed = I.selectItem(rawItem);
    return {
      ok: true, changed: true, previewRefreshed: refreshed,
      item: rawItem[IF.name], skin: skin[IF.name],
    };
  };
})();
