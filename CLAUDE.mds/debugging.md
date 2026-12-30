# Debugging

Nothing is printed at runtime, so there is no log stream to watch — everything
below is pulled on demand. The game hooks live in the page world, so use the
**game tab's** console (not the extension's DevTools) for all of it.

## Console surface

The extension logs **nothing** at runtime except `console.error` on a genuine
unexpected failure. What is left is data you can pull on demand from the game
tab's console — no printing, they return objects and the console renders them.

```js
// combos — the garage hook (MAIN world)
__CMB.read(); // the current loadout as read from game state
__CMB.index(); // the flat garage index (what the migrator consumes)
__CMB.state(); // the garage state, read from the store right now (for poking around)
__CMB.internals.store(); // the game's store itself — null = not built yet, or its discovery failed
__CMB.names(); // the minified name-set in use for this build
__CMB.debug; // {discovered, storeReached, reads, dispatch counts, lastError, …}
__CMB.internals.mountCooldown(); // {known, active, msLeft} — the equip cooldown

// combos — DOM side (ISOLATED)
chrome.storage.local.get(["savedCombos"], (r) => console.log(r.savedCombos));

// combos — replay the "what's new" modal. Works from the plain page console:
// the flag lives in chrome.storage (ISOLATED), so MAIN just relays the request.
__CMB.resetWhatsNew();          // then reopen the COMBOS tab
// The ISOLATED-side method exists too, but reaching it means switching the
// console's Context dropdown to the extension, which resets on every reload:
TankiQoL.WhatsNewModal.reset();

// advisor — battle probe (MAIN world). Prints nothing; pull on demand.
__ADV.debug; // {rosterCaptures, battleCaptures, localCaptures, userCaptures, skipped, lastError}
__ADV.raw(); // {battle, roster, local, selfId, turrets[], users[]} — state + ranking
__ADV.internals.self(); // who is "me" — the trapped User, else read from combos' store

// HUD editor (MAIN world)
__HUD.state();     // {layout, showButtonLabels, showEmoji, uiSize, scale, inBattle, rootFontPx, dpr}
__HUD.nodes();     // every top-level element: ctor, the adder's offset, the role it mapped to
__HUD.groups();    // element id -> the nodes it gathers
__HUD.measure();   // the geometry record the editor replays (also pushed automatically)
__HUD.seed();      // the same record as a line to paste into features/hud/model/seed.js
__HUD.overrides(); // the preferences currently applied, as they arrived from storage
__HUD.debug;       // {captures, adds, removes, settingsCaptures, serviceCaptures,
//  layoutCalls, renderCalls, measures, names: null|"bundle", lastError}
__HUD.internals.N; // the minified names in use — all null until discovery answers
__HUD.openControls();               // Settings → Controls the game's way (the news button's MAIN half)
__HUD.resetNews();                  // bring back the yellow dots + combos banner (hidden if your HUD is edited)
__HUD.resetNews(true);              // …and show them even on an edited HUD, until reload
TankiQoL.Kotlin.tables.length; // Kotlin export tables seen at startup (combos + HUD) — 0 means $_$ was armed too late

// HUD editor — ISOLATED side
TankiQoL.HudStore.get();          // the whole stored object
TankiQoL.HudEditor.open();        // opens it without the Settings button
TankiQoL.HudSettingsButton.goTo(); // what the news popup's button does: Settings → Controls, then the editor
TankiQoL.HudRecipes.get();        // the geometry read out of the bundle, per layout
TankiQoL.HudRecipes.get().covered;                // which elements it managed to read
TankiQoL.HudRecipes.get().game;                   // {names, offsets, chatEmoji} sent to MAIN for this build
TankiQoL.HudRecipes.forLayout("default").radar;   // one element's recipe
TankiQoL.HudRects.forLayout("default");           // the rects the editor draws
TankiQoL.HudRects.pivots();                       // …and what MAIN turns about
TankiQoL.HudDom.rects();                          // the HTML elements, measured on the hidden copy
TankiQoL.HudDomCatalog.ELEMENTS.map((e) => [e.id, e.find(TankiQoL.HudDomCatalog.live() || document, TankiQoL.HudDomCatalog.liveClass).length]);
                                                  // in battle: how many live nodes each one found

// translator (MAIN world)
__CT_STATE(); // settings + discovered names + debug counters + capture status
__CT_DEBUG; // {discovered, captured, intercepts, translations, rebuilds,
//  replayAdopts, skipped, lastError, names, ...}
__CT_MSGS; // recorded messages (text, translation, lang, state, ...)
__CT_HUD; // the captured HUD instance (null until you enter a battle)
__CT_TOGGLE(); // flip all original<->translation
__CT_TOGGLE_LAST(); // flip the last translated message
__CT_SKIP_WORDS.add("foo"); // extend the no-translate slang set live
__CT_NOTR("some text"); // would this text be skipped?
```

The POC-era write probes (`__CMB_TRY_NATIVE`, `__CMB_PROTECTIONS`,
`__CMB_AUGMENTS`, `__CMB_TRY_SKIN`, …) were removed once the equip path shipped.
If you ever need to isolate a single failing slot again, call the internals
directly — they are all on `__CMB.internals` (e.g.
`__CMB.internals.applyProtections(['id1', null, null, null])`).

Note: `chrome.*` only exists in the ISOLATED world. In the page console (where
`__CMB` lives) `chrome.storage` is undefined — read storage from the extension's
own console context instead.

## Symptom → cause

| Symptom                                                                   | Likely cause                                                                                                                                                                                     |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `__CMB.state() === null` after opening the garage                         | `__CMB.debug.discovered === false`: discovery failed. Otherwise `__CMB.internals.store()` — `null` means the store holder was not found (`TankiQoL.Kotlin.tables.length`, then `verify_shipped.js` on the new bundle); a store but no state means no child of the root state carries every `Garage` field — the game restructured its garage state |
| a mounted item is missing from `__CMB.read().combo`                       | its category isn't in `CATEGORY_TO_SLOT` (`discovery/game/names.js`) — it will be sitting in `read().other` with its category name                                                               |
| a skin never applies and the current one stays                            | the ownership check read a shop duplicate of the same item. Compare `__CMB.internals.collect(__CMB.internals.latestState).byId.get('<skinId>')` against every copy in `.items` — the owned one must win                                                       |
| a slot equips as `unavailable` although the user owns it                  | the item didn't resolve — check `baseItemId` on the stored combo (run the migrator) and `owned` in `__CMB.index()`                                                                               |
| an augment reports `unavailable` right after a refresh                    | its catalog hadn't loaded; `equip/game/device_catalog.js` should have requested it — check `debug.catalogRequests`                                                                               |
| equipping does nothing at all, no error                                   | an action was probably built with `Object.create` somewhere, or a ctor lookup returned a shell — every action must come from `new proto.constructor(...)`                                        |
| clicking a combo does nothing and the cards look dim                      | the equip cooldown is running — `__CMB.internals.mountCooldown()` reports `active`. Correct behaviour: the server would reject the change                                          |
| a combo equips but the old loadout is back after a refresh                | the cooldown was active and we dispatched anyway — check `__CMB.names().stateFields.delayMountTimeMs` survived discovery, and that `__CMB.debug.cooldownBlocks` moves              |
| the combo count looks short / an owned item "missing"                     | the graph scan may have truncated: check `__CMB.debug.depthCut` and `.truncated`                                                                                                                 |
| the paints tab (or any tab's content) shows through under the combos view | the game rendered it after `show()` did its one-off hiding — the guard (`view/hide_guard.js`) is off: check `ViewRenderer.hideGuardObserver`, and that the file is in `manifest.json`            |
| the 3D tank is blank / won't drag while the combos view is open           | a preview host ended up `display:none` — look for an inline `display:none` on `PREVIEW_HOSTS` **without** `data-cme-preview-hidden`, which means something outside `keepTankPreviewAlive` hid it |
| the advisor block never appears in the protection tab                     | check `__ADV.raw()`: `battle` not loaded (no battle), the equip cooldown is active, or no module passes the 30% bar. `__ADV.debug` counters at 0 mean the traps never fired — a new build rotated the field names AND discovery failed: `discovered === false` means `recon/detect.js` never delivered (fetch failed, or `discover()` returned null — run `test_advisor_discover.js` on the new bundle) |
| advisor slots show item boxes instead of the small turret icons           | the icon harvest from the game's list found nothing (virtualised list?) and the fallback images are in use — cosmetic, `panel_render.js` `harvestIcons`                                          |
| the HUD editor's screen is empty ("enter a battle once")                  | no geometry at all: discovery returned nothing (`TankiQoL.HudRecipes.get()` is `null` — run `test_hud_builds.js` on the new bundle) **and** neither the geometry seed (`model/seed.js`) nor a measurement covers this layout |
| empty frames over the other elements in the HUD editor                     | a recipe is missing, so a battle measurement is drawn instead: an anchor in `discovery/` broke on a new build (`ee3e6f05` did it to the slot rows and the chat). Compare `TankiQoL.HudRecipes.get().covered` with the catalogue and run `test_hud_builds.js` on the new bundle — `hud.md` → "What a failed discovery looks like" |
| the chat's emoji images stay behind when the chat is moved or faded        | `TankiQoL.HudRecipes.get().game.chatEmoji` — `null` means `P.chatEmoji` (`texts.js`) no longer finds the painter's emoji pass; `hud.md` → "The emoji images in the chat" |
| the HUD editor shows some elements but not others                         | `TankiQoL.HudRecipes.get().covered` lists what discovery read; the rest come from the geometry seed (`model/seed.js`) or a battle measurement. A missing canvas element means its extractor in `discovery/` stopped matching |
| another extension's battle-HUD tweaks stop working (e.g. Tanki Tweaks' Tab table turns half-transparent) | something of ours put a game class name of the battle HUD on the page — they watch the document for them. The hidden copy must use `HudDomCatalog.ghostClass` names only (`cme_` + the game's name) |
| nothing moves in battle although the editor saved it                      | `__HUD.nodes()` — if `role` is `null` everywhere, the add-site table is wrong for this build. `__HUD.debug.names === null` means discovery never delivered: nothing is trapped at all. Check `TankiQoL.HudRecipes.get()` (null = `engine.js` failed), and run `test_hud_builds.js` with the new bundle in `research/` — it names the anchor that broke |
| an element jitters or drifts every frame                                   | a layout pass is being transformed: `__HUD.debug.layoutCalls` should climb while `renderCalls` climbs too. A new element type whose `o4o` was not wrapped will do this                            |
| the news popup's "Take me there" does nothing                             | the console has a `[TankiQoL] could not open Settings > Controls:` warning with the reason. `__HUD.openControls()` gives it again: `game code not found` = an entry did not match (run `test_hud_builds.js` on the new bundle — it names the function), `timeout` = the navigation discovery never arrived. `TankiQoL.Kotlin.tables.length === 0` = the `$_$` trap missed the bundle's startup |
| the first press of back does nothing, or a screen reopens by itself        | something awaited an element in order to click it and the element came back because the user left (`waitForElementAndClick` holds a `MutationObserver` for 10 s). Only click what is on screen now — combos.md → "Getting to the combos tab" |
| back from the HUD editor lands on the paints tab                          | the garage is restored on whatever tab the game itself last had, which `safeActivateComboTab` left on Paints. Whoever takes the user out of the combos tab must call `AutoNavigator.openOnNextGarage()` |
| it opens Settings but not on Controls, or the editor does not follow       | the category action was not the one the reducer copies (Settings opens on the last tab) — re-check the select anchor in `discovery/navigation.js`; or the Controls row changed and our button cannot be injected (`HudSettingsButton.inject()` returns false) |
| `__CT_DEBUG.discovered === false` after a few seconds                     | `detect.js` couldn't parse the bundle — see the recovery procedure in `translator.md`                                                                                                            |
| `__CT_HUD === null` after entering a battle                               | `__CT_STATE().names === null` = the names never arrived (see the row above); otherwise the trap never validated: the offset field name is wrong |
| equipping falls back to the DOM path (every slot walked in the UI)       | the native path answered without results: `__CMB.debug.discovered` (names), then `__CMB.internals.store()` (the store), then `__CMB.debug.lastError`. One slot failing alone: its action has no entry — `__CMB.names().ctors` lacks that kind (`verify_shipped.js` names it). It used to happen on every cold load, when combos trapped the garage proxy; it reads the store now, so late names are no excuse |
| translations missing but `intercepts` climbing                            | check `__CT_DEBUG.lastError` — likely the service-worker fetch failed                                                                                                                            |

## Offline harnesses

There is no test framework here. What exists is **`build/harnesses/`** — plain
`node <file>` scripts, no dependencies, that run the _shipped_ code offline
against the bundles in `../../../research/`. They live under `build/`, so they
never reach the store zip. ~1,110 checks across 31 files (plus three helpers:
`fake_dom.js`, a shared minimal DOM the UI harnesses build real elements in;
`game_names.js`, which runs the shipped discovery on the newest bundle — the
extension has no names of its own, so the sandbox harnesses get theirs the same
way the extension does; and `fake_store.js`, which loads combos' MAIN block as
the manifest lists it and builds what it finds in the game: the `$_$` tables, a
stranger module with the same keys first in line, the store holder with its
**real** getter source from the bundle, and constructors for every action):

- **`test_no_names.js`** — the extension carries **no** minified game name: no
  `xx_1`-shaped string literal and no `SEED` constant anywhere in `features/` or
  `shared/`. Everything comes from discovery at run time.
- **`test_bundle.js`** — `shared/bundle.js` as shipped: one download for every
  discovery, published in priority order with each result out before the next
  starts, a cache of this version used as is, an older version's cache posted at
  once and refreshed in the background, a throwing discovery not stopping the
  others, and old keys removed.
- **`verify_shipped.js`** — loads `discovery/*.js` as shipped, runs
  `discover()` against every bundle in `research/`, and checks every name the
  MAIN side reads was found — with no names of its own, a name missing here is a
  feature dead in the game. It also checks every export entry against the
  bundle: the store holder and each action ctor are exported under the key
  discovery gives, their heads occur once, the state field is the one the select
  thunk reads, and the dispatch is the one the HUD's navigation uses (two
  independent anchors on the same store). A broken regex fails
  loudly instead of silently degrading in-game. **Run it after any change to
  discovery, and bump `CACHE_VERSION` when the output shape changes.**
- **`test_translator_discover.js`** — the translator's twin of the above:
  `isolated/detect.js` as shipped, on every bundle.
- **`test_translator_chat.js`** — `main/chat.js` in a sandbox against a fake chat
  HUD: no trap before the names arrive, the trap captures it, a message through a
  render method is recorded, and newer names replace the trap — the old one comes
  off `Object.prototype`, unless a foreign trap has taken the field since. Also
  the skip list's game slang (`OD` in any case, but not a sentence around it).
- **`test_write_path.js`** — loads every MAIN-world `game/` file into a `vm` sandbox
  with a fake store and state, then asserts which actions each write dispatches:
  the protection set-diff, augment ownership rejection, skins (each followed by
  the select that moves the 3D model), a turret mounted natively with nothing
  left for the DOM. The write logic is tested without touching the game.
- **`test_read_path.js`** — the same sandbox, the other direction: no names and
  no trap before discovery (and a request then is answered "not yet" at once).
  Its center is **the race that once switched native equipping off**: the game
  builds the store and the garage *before* the names arrive and does nothing
  after; the late names must still read them, through the store, with `$_$` the
  only accessor on `Object.prototype`. Then `readCombo` and `readIndex` over the
  fake state, the bridge end to end, every new state (and a whole new root) read
  at once, newer names, and a store not built yet: nothing throws, a request is
  answered as a failure, and the store is found once it exists, no reload.
- **`test_migrator.js`**, **`test_instant_loader.js`**, **`test_instant_saver.js`**,
  **`test_card_render.js`**, **`test_protection_equal.js`**,
  **`test_equip_entry.js`**, **`test_random_draw.js`**,
  **`test_combo_identity.js`** — same idea for the ISOLATED-side modules, the
  randomiser's draw filters and the equipped-combo marker (Mk
  families, imported combos, the fallback split, the card HTML for both data
  generations, what clicking a card does end to end, and the Enter-shortcut
  guard that once saved ghost combos from battle chat).
- **`test_advisor_discover.js`** — the advisor's trap-field discovery
  (`recon/discover.js` as shipped) against every bundle in `research/`. The
  advisor's twin of `verify_shipped.js` — run it when a new bundle lands.
- **`test_advisor_probe.js`** — `probe.js` in a sandbox: nothing armed before
  discovery, discovered names arm on arrival, a stranger class on a trapped
  field is ignored, malformed names are refused, and a field owned by a foreign
  trap is left alone. Its real target is the **crossed-name** case — newer names
  handing a field already armed for a *different* class. The names come
  from one generator (`hpw_1` was `BattleUsers` in c4428a58; `lpw_1` was
  `BattleStatistics` until 8f7f4827 and the root Redux state's field in
  6a85fbcf), so the crossing is plausible, and skipping an
  already-armed field would kill that capture with no error anywhere.
- **`test_advisor_recommend.js`** — the advisor's pure model on invented
  battles: Armadillo's slot, the 30% bar, ownership, unknown turrets, the
  already-equipped set comparison, and that ranking order is authoritative.
- **`test_whats_new.js`** — the update modal's gate: shown once per news
  version, every way of closing it counts as acknowledged, an older stored
  version means "show again", and `reset()` really clears the key. Both failure
  modes here are silent — popping up every single time, or never again. Also the
  destination button (absent until provided; closes, marks seen, then runs it)
  and that every string of the news exists in all 11 languages.
- **`test_view_layer.js`** — the odd one out: it reads `styles.css`,
  `template.js` and `tank_preview.js` as **text**, because what it guards is a
  stacking/hit-testing contract, not logic. The view must stay
  `pointer-events: none` and outrank the game's drag box, the preview host must
  not be given a `z-index`, and every interactive element must sit inside a
  region that takes pointer events back (see the tank-preview section of
  `combos.md`). It cannot tell you whether the layer actually behaves — only a
  browser can.
- **`test_hud_builds.js`** — the whole HUD discovery on **every** bundle in
  `research/`: every name MAIN needs, one add site per element (five for the
  status), the full geometry, identical across builds but for the slot rows since
  `ee3e6f05` (the emoji slot, and the same rows without it); `7f05e212` and
  `f1de53fa` against the offsets measured live, and `names.js` carrying no
  names. Also the way to Settings → Controls: all five functions found, each of
  the expected shape, and each head occurring once in the bundle (so MAIN cannot
  take a stranger's). ~17 s. Drop a new bundle in `research/` and run it before
  anything else.
- **`test_combos_nav.js`** — the three ways into the combos tab, on a fake DOM:
  which element each one clicks, that a navigation claims the auto-navigator's
  flag so only one runs, that nothing is ever clicked because it reappeared after
  the user left (the eaten back-press), and the one-shot request that brings the
  tab back when the HUD editor is left.
- **`test_hud_news.js`** — the pointers to the editor: the three dots on the
  right hosts (CONTROLS by index), wearing only `cme_` classes (no game class in
  `news.css` either), the banner under the import/export row, a click anywhere
  on it going to the editor, X closing the banner and (through
  `main.js`'s `provide`) the COMBOS lobby badge but not the dots, everything gone for good once
  the editor was open, nothing for an edited HUD (either layout) or before
  storage loads, and `__HUD.resetNews()` / `(true)` through the MAIN relay.
- **`test_hud_navigate.js`** — the same navigation in both worlds, on fake Kotlin
  modules: the `$_$` trap armed with no names and recording each table, a
  stranger module with the same keys first in line and never used, a request
  before discovery waiting and then dispatching the category and `GoTo(Settings)`
  in the game's order with `history` on, nothing dispatched when a function is
  missing, a late request dropped instead of navigating late; then the ISOLATED
  half — `goTo()` asking MAIN, waiting for the Controls tab and opening the
  editor once, and doing nothing when MAIN cannot navigate.
- **`test_hud_discovery.js`** — the geometry parser against the **real bundle**
  in `research/`: the four scaling strategies are identified, the recipes for
  the radar, bars, effects, chat, status, overdrive, grenades, supplies and the
  kill log come out of the game's own literals, the SVG URLs and the rank image resolve, and
  the measured ones **reproduce the developer's live measurement** — logical box and
  pixel rect, to a hundredth of a pixel, in both layouts. It is the check that
  ties the static read to what the game actually draws; if a new build moves the
  numbers, this is what says so.
- **`test_hud_model.js`**, **`test_hud_capture.js`**, **`test_hud_editor.js`** —
  the HUD editor in three layers. The model one is pure geometry: the same
  preference replayed on another resolution and another UI scale. The capture
  one builds a **fake engine** in a `vm` sandbox, on the names discovery finds in
  the newest bundle — scene nodes, a scaling
  strategy, a HUD root whose ctor writes the trapped field last — and proves
  the whole MAIN side on it: the traps fire, two elements added by the same
  one-line function share an offset while different adders differ, the supply
  row splits by screen side, the transform moves/scales/fades only the element
  it was given, a draw inside a layout pass is left alone, and the bridge
  answers — that nothing is trapped before the names arrive, and that newer
  names (`hudGame`) re-arm the traps on the new fields and drop the old ones,
  while a partial set is ignored. It also runs the game's own chat emoji pass, cut
  out of the newest bundle, against `chat_emoji.js`. The editor one drives the stage
  over the fake DOM: drag, the 5 px click threshold, snapping, overlap refusal,
  edge clamping, locked elements, the push, undo and reset.
- **`test_hud_dom.js`** — the HTML elements and the chat's opacity, on a fake
  DOM and a fake WebGL. The preferences land on the live nodes as
  translate/scale/opacity about the right origin (the chat input about the
  chat's pivot); the hidden copy carries the game's class names only behind
  `cme_`, and the live selectors never match it; the chat's shaders get the
  opacity uniform and no other program is touched — except the emoji images' own,
  and only while the chat is drawing them.
- **`test_components.js`** — the shared button, slider and dialog, plus the two
  modals that now run on them. Guards that every way of closing a dialog fires
  `onClose` exactly once and removes its Escape listener.
- **`test_namespaces.js`** — structural, not behavioural: no two modules may
  claim the same `window.TankiQoL` name, and no name may be read that nothing
  defines. A collision is otherwise silent — the later file wins and the earlier
  module quietly ceases to exist.

They hold **absolute paths** to this repo and to `research/`, so they run from
anywhere but break if either moves. When you split or move a source file, update
the file list at the top of the harness that loads it.

## When the game ships a new build

Every update renames every minified name; whether anything *breaks* depends on
whether an anchor moved. The extension has no names of its own, so a broken
anchor means that feature is off in the game. The order that worked for
`6a85fbcf`:

1. **Get the bundle.** In the game tab: `copy(Array.from(document.scripts).find((s)
   => /main\.[a-f0-9]+\.js/.test(s.src)).src)`, download it into
   `../../../research/` as `main.<hash>.js`. The harnesses treat the newest file
   there (by date) as the live build.
2. **See what changed**: `node ../../../research/bundle_diff.js main.<old>.js
   main.<new>.js` (run from `research/`). It compares the two with every
   identifier blanked out and lists the string literals in the code that really
   changed. A routine build changes a few dozen chunks; `6a85fbcf` changed about
   2,100 (battle effects, battle creation, parachutes, the tank HUD).
3. **Run every harness**, the bundle ones first (`test_hud_builds.js`,
   `verify_shipped.js`, `test_advisor_discover.js`,
   `test_translator_discover.js`). Each names the anchor or the element that
   broke.
4. **A harness passing is not the end.** They check that a name was found and,
   where they can, that it means the right thing — not every assumption the MAIN
   side makes. For each feature, compare the code the extension relies on in the
   old and the new bundle (`bundle_diff.js` writes the changed chunks with
   `outPrefix`), and read the MAIN files' assumptions against it.
5. **Fix the anchor so it holds on all the bundles** in `research/`, not only the
   new one (conventions.md → "Game names and discovery anchors"); add the check
   that would have caught it and watch it fail on the old code.
6. **Bump `CACHE_VERSION`** only if an output shape changed; values reach users on
   the next release by themselves. Then the usual end of round, and the manual
   pass in `store.md` — once with a fresh profile (cold cache) and once after a
   reload.
