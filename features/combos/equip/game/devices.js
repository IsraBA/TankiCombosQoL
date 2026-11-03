// features/combos/equip/game/devices.js  [MAIN world]

// אוגמנטים (במשחק: Devices) — התקנה והסרה, עם בדיקת בעלות לפני כל שיגור.

(function () {
  'use strict';

  const NS = (window.__CMB = window.__CMB || {});
  const I = (NS.internals = NS.internals || {});

  // המשחק זוכר אוגמנט מותקן לכל תותח/גוף בנפרד — לכן החיפוש לפי baseItemId
  I.installedDeviceFor = function (rawItem) {
    const DF = I.D.deviceFields;
    if (!DF || !I.latestState) return null;
    const base = I.baseItemIdOf(rawItem);
    for (const d of I.stateDevices()) {
      if (d[DF.installed] !== true) continue;
      if (I.idToString(d[DF.baseItemId]) === base) return d;
    }
    return null;
  };

  // מחיל אוגמנט על פריט. null = בלי אוגמנט. מצוי==רצוי -> אפס פעולות.
  I.applyAugment = function (rawItem, desiredDeviceId) {
    if (!I.latestState) return { ok: false, error: 'garage state not captured' };
    if (!rawItem) return { ok: false, error: 'no item given' };
    const C = I.D.ctors || {};
    if (!C.deviceInsert || !C.deviceRemove || !I.store()) {
      return { ok: false, error: 'device actions not available (insert=' +
        !!C.deviceInsert + ', remove=' + !!C.deviceRemove + ', store=' + !!I.store() + ')' };
    }

    const DF = I.D.deviceFields;
    const IF = I.D.itemFields;
    const base = I.baseItemIdOf(rawItem);
    const current = I.installedDeviceFor(rawItem);
    const currentId = current ? I.idToString(current[DF.id]) : null;
    const wantId = desiredDeviceId == null ? null : String(desiredDeviceId);

    if (currentId === wantId) {
      return { ok: true, changed: false, kept: current ? current[DF.name] : null };
    }

    // כל הבדיקות לפני שנוגעים במשהו: ההסרה ראשונה, וכישלון באמצע היה
    // משאיר את הפריט בלי אוגמנט בכלל (בדיוק מה שקרה עם לא-קנויים).
    let wantDev = null;
    if (wantId) {
      for (const d of I.stateDevices()) {
        if (I.idToString(d[DF.id]) === wantId) { wantDev = d; break; }
      }
      if (!wantDev) {
        // הקטלוג של הפריט עוד לא נטען (טעינה עצלה לפי baseItemId)
        return { ok: false, notOwned: true,
          error: 'augment ' + wantId + ' is not in the garage state' };
      }
      if (I.idToString(wantDev[DF.baseItemId]) !== base) {
        return { ok: false, error: 'augment ' + wantDev[DF.name] + ' does not belong to ' +
          rawItem[IF.name] };
      }
      if (!I.deviceOwned(wantDev)) {
        return { ok: false, notOwned: true,
          error: 'augment ' + wantDev[DF.name] + ' is not owned on this account' };
      }
    }

    // שתי הפעולות הן ממילא הנמוכות: מעדכנות מקומית *וגם* שולחות
    if (current) {
      const r = I.send('deviceRemove', [current, rawItem]);
      if (!r.ok) return r;
      NS.debug.devicesRemoved++;
    }
    if (wantDev) {
      const r = I.send('deviceInsert', [wantDev, rawItem]);
      if (!r.ok) return r;
      NS.debug.devicesInstalled++;
    }

    return {
      ok: true,
      changed: true,
      item: rawItem[IF.name],
      removed: current ? current[DF.name] : null,
      installed: wantDev ? wantDev[DF.name] : null,
    };
  };
})();
