// features/combos/discovery/exports.js  [ISOLATED world]

// ה-store ובנאי הפעולות, כרשומות בטבלאות הייצוא של קוטלין: {key, head}.
// MAIN מגיע אליהם בכל רגע, בלי מלכודת. הרציונל: CLAUDE.mds/garage-native.md

(function () {
  'use strict';
  window.TankiQoL = window.TankiQoL || {};
  const GD = (window.TankiQoL.GarageDiscover = window.TankiQoL.GarageDiscover || {});

  const esc = (s) => GD.escapeRe(s);
  // פעמיים בבאנדל = MAIN עלול לתפוס זר
  const once = (src, s) => src.indexOf(s) !== -1 && src.indexOf(s) === src.lastIndexOf(s);

  // <id>:(t,n,i)=>{!function(…){… t.$_$=t.$_$||{}, t.$_$.<key>=<local> …}(t.exports,…)}
  function moduleAt(src, at) {
    const start = src.lastIndexOf(':(t,n,i)=>{!function(', at);
    const end = src.indexOf('}(t.exports', at);
    const table = src.indexOf('t.$_$=t.$_$||{}', at);
    if (start < 0 || end < 0 || table < 0 || table > end) return null;
    return { start, end, table };
  }

  function keyOf(src, mod, local) {
    const m = new RegExp('t\\.\\$_\\$\\.([\\w$]+)=' + esc(local) + '[,}]').exec(src.slice(mod.table, mod.end));
    return m ? m[1] : null;
  }

  // תחילת המקור, עד סוף הפונקציה; לפיה MAIN מזהה אותה
  function head(src, at) {
    let depth = 0;
    for (let i = src.indexOf('{', at); i !== -1 && i < at + 4000; i++) {
      const c = src[i];
      if (c === '"' || c === "'") {
        for (i++; i < src.length && src[i] !== c; i++) if (src[i] === '\\') i++;
      } else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) return src.slice(at, Math.min(i + 1, at + 120));
    }
    return null;
  }

  // השם חוזר בין מודולים; שם השדה ייחודי ומכריע
  function ctorEntry(src, cls, field) {
    if (!cls || !field) return null;
    const needle = 'function ' + cls + '(';
    const hits = [];
    for (let i = src.indexOf(needle); i !== -1; i = src.indexOf(needle, i + 1)) {
      const h = head(src, i);
      const body = src.slice(i, i + (h && h.length < 120 ? h.length : 1500));
      const own = body.indexOf('}function ');
      if ((own < 0 ? body : body.slice(0, own)).includes('this.' + field + '=')) hits.push(i);
    }
    if (hits.length !== 1) return null;
    const mod = moduleAt(src, hits[0]);
    const key = mod && keyOf(src, mod, cls);
    const h = head(src, hits[0]);
    return key && h && once(src, h) ? { key, head: h } : null;
  }

  // ספריית ה-redux מייצאת מחזיק, וה-store ב-lateinit "unsafeStore" שלו
  function storeEntry(src) {
    const re = /[\w$]+\(([\w$]+)\)\.([\w$]+)=(function\(\)\{var t=this\.[\w$]+_1;if\(null!=t\)return t;[\w$]+\("unsafeStore"\)\})/g;
    const all = [...src.matchAll(re)];
    if (all.length !== 1) return null;
    const [, cls, getter, getterHead] = all[0];
    const mod = moduleAt(src, all[0].index);
    if (!mod) return null;
    const body = src.slice(mod.start, mod.end);
    const inst = new RegExp('[,;(]([\\w$]+)=new ' + esc(cls) + '[,;)]').exec(body);
    const key = inst && keyOf(src, mod, inst[1]);
    if (!key) return null;

    // מחלקת ה-store: הבנאי שבונה את ה-closure בשם invokeReducer
    const at = body.indexOf('callableName="invokeReducer"');
    if (at < 0 || body.indexOf('callableName="invokeReducer"', at + 1) >= 0) return null;
    const named = [...body.slice(Math.max(0, at - 600), at).matchAll(/function ([\w$]+)\(/g)];
    if (!named.length) return null;
    const storeCls = named[named.length - 1][1];
    const ctor = body.slice(body.lastIndexOf('function ' + storeCls + '(', at), at + 600);
    // t.<state>=t.<reducer>(action, t.<state>)
    const st = /t\.([\w$]+_1)=t\.[\w$]+_1\(n,t\.\1\);/.exec(ctor);
    if (!st) return null;
    const composed = new RegExp('this\\.([\\w$]+_1)=u,this\\.' + esc(st[1]) + '=t\\}').exec(ctor);
    if (!composed) return null;
    const d = new RegExp('[\\w$]+\\(' + esc(storeCls) + '\\)\\.([\\w$]+)=function\\(t\\)\\{var n=this\\.' +
      esc(composed[1]) + '\\(t\\);').exec(body);
    if (!d || !once(src, getterHead)) return null;
    return { key, method: getter, head: getterHead, dispatch: d[1], state: st[1] };
  }

  // כל פעולה שהמוסך משגר: מחלקה ושדה, מהגילוי הקודם
  GD.discoverExports = function (src, d) {
    const F = (o, f) => (o ? o[f] : null);
    const ctors = {
      mount: ctorEntry(src, d.mountActionClass, d.actionItemField),
      select: ctorEntry(src, d.selectActionClass, d.selectItemIdField),
      resistApply: ctorEntry(src, d.resistApplyClass, F(d.resistApplyFields, 'resistance')),
      resistUnmount: ctorEntry(src, d.resistUnmountClass, F(d.resistUnmountFields, 'resistance')),
      deviceInsert: ctorEntry(src, d.deviceInsertClass, F(d.deviceInsertFields, 'device')),
      deviceRemove: ctorEntry(src, d.deviceRemoveClass, F(d.deviceRemoveFields, 'device')),
      deviceLoad: ctorEntry(src, d.deviceLoadClass, F(d.deviceLoadFields, 'itemId')),
      skinMount: ctorEntry(src, d.skinMountClass, F(d.skinMountFields, 'skin')),
    };
    for (const k of Object.keys(ctors)) if (!ctors[k]) delete ctors[k];
    return { store: storeEntry(src), ctors };
  };
})();
