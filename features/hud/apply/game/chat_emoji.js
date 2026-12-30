// features/hud/apply/game/chat_emoji.js  [MAIN world]

// תמונות האימוג'י בצ'אט: המשחק מציב אותן בעצמו, בלי הטרנספורמציה. הרציונל: CLAUDE.mds/hud.md
(function () {
  "use strict";

  const NS = (window.__HUD = window.__HUD || {});
  const I = (NS.internals = NS.internals || {});
  const N = I.N;

  // הצ'אט מצויר עכשיו; chat_alpha.js מעמעם לפיו את התמונות
  I.chatDrawing = false;

  const done = new WeakSet();

  // הצייר של הצ'אט: שדה שלו שמצביע חזרה אליו
  function painterOf(node, E) {
    return Object.values(node).find((v) =>
      v && typeof v === "object" && v[E.owner] === node && typeof v[E.draw] === "function") || null;
  }

  // האימוג'ים קוראים x לוגי ושבר גובה: נותנים את המלבן המוזז
  function follow(node, E) {
    const painter = painterOf(node, E);
    if (!painter || typeof node[E.bottom] !== "number") return;
    done.add(node);
    const proto = Object.getPrototypeOf(node);
    let left = null;

    node[N.x] = function () {
      return left == null ? proto[N.x].call(this) : left;
    };
    node[N.toPixels] = function (screen, out) {
      left = null;
      proto[N.toPixels].call(this, screen, out);
      if (!I.chatDrawing) return;
      left = out[N.x]();
      this[E.bottom] = (out[N.y]() + out[N.h]()) / screen[N.h]();
    };

    const draw = painter[E.draw];
    painter[E.draw] = function () {
      if (!I.overrideFor("chat")) return draw.apply(this, arguments);
      const bottom = node[E.bottom];
      I.chatDrawing = true;
      try {
        return draw.apply(this, arguments);
      } finally {
        I.chatDrawing = false;
        left = null;
        node[E.bottom] = bottom;
      }
    };
  }

  I.on("groups", (groups) => {
    const E = I.chatEmoji;
    if (!E) return;
    for (const node of groups.chat || []) if (!done.has(node)) follow(node, E);
  });
})();
