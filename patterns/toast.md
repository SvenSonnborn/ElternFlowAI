# Pattern · Toast

Implemented by `app-sections/shared/Toast.tsx` (with `ToastProvider.tsx` and `toastStore.ts`).

Transient feedback that floats over whatever screen is open. Not a route, not a sheet — it never blocks and it never waits for an answer.

Imported from the design canvas section **10 · Toast-Komponente** (`screens/toasts.jsx`, artboards _Spezifikation_ + _Im Kontext · Erfolg / Fehler / Info_). Token contract lives in `DS.components.toast`.

## Goal

- Confirm that something landed ("Termin gespeichert") without interrupting the flow.
- Report a failure with the one action that fixes it ("Erneut versuchen").
- Carry partner activity into view ("Tobi hat den Plan geändert") — the app is shared, changes arrive from elsewhere. **Not built yet:** today live updates only refresh the screen.

A toast is for what the user just did, or what just happened to their family. It is never the only place a piece of information exists.

## Anatomy

```
┌─┬──────────────────────────────────────────────┬───┐
│▌│ ┌────┐  Termin gespeichert                   │ ✕ │
│▌│ │ ✓  │  Bens Fußballtraining · morgen 16:00. │   │
│▌│ └────┘  [ Erneut versuchen ]                 │   │
│ └──────────────────────────────────────────────┴───┤
│▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁│ ← timer
└────────────────────────────────────────────────────┘
 ↑ 4px accent rail
```

1. **Accent rail** — on the leading edge, rounded on the inner corners only. Carries the variant colour.
2. **Icon square** — variant tint as background, glyph in the variant accent.
3. **Body**
   - **Title** — required. One line where possible.
   - **Message** — secondary ink. Optional.
   - **Action** — one button, variant tint with accent label. At most one. Pressing it runs the action and closes the toast.
4. **Close** — glyph button in tertiary ink, on every toast.
5. **Timer bar** — along the bottom, faded accent, emptying towards the leading edge. Shown only while an auto-dismiss is running and motion is not reduced.

Surface: a card with hairline border and soft shadow. Sizes live in `DS.components.toast`.

### Placement

One host in the root layout, above the navigator, not one per screen: a toast has to survive the screen change that raised it ("gespeichert" appears while the user is already going back).

| Position          | Clears     | Used for                                 |
| ----------------- | ---------- | ---------------------------------------- |
| `top` _(default)_ | Status bar | Confirmations with nothing to act on     |
| `bottom`          | Tab bar    | Undo and failed actions                  |

Both offsets grow with the device's safe area. Toasts sit above the tab bar and mic FAB and are meant to stay below the voice overlay. On iOS and Android a toast raised while a native sheet is open is drawn behind that sheet.

**One toast at a time is the rule. Two is the hard maximum** — a third replaces the oldest. The stack itself takes no taps; only the toasts do, so nothing underneath goes dead.

## Variants

### By severity

| Variant     | Icon      | Accent           | Tint            | Used for                                          |
| ----------- | --------- | ---------------- | --------------- | ------------------------------------------------- |
| `success`   | `check`   | `success`        | `success-soft`  | Saved, added, deleted with undo                   |
| `error`     | `warning` | `danger`         | `danger-soft`   | Save or delete failed, conflict                   |
| `info`      | `sparkle` | `primary-strong` | `primary-soft`  | Partner activity, AI working — no use yet         |

Form errors such as a wrong password are banners on the form, not toasts. A lost connection is a notice card on the tab, not a toast.

### `solid`

**Not built yet** (waits for a case that needs it).

Fills the whole surface with the accent, drops the rail, sets text to white (message at 85 % opacity) and the icon square to white-20 %.

**Reserved for blocking or safety-critical errors** — the allergy conflict is the canonical case ("Das Rezept enthält Erdnüsse — Ben ist allergisch."). Never for a routine confirmation. A solid success toast would read as an alarm about good news.

### `compact`

Title only, no message. For results that need no elaboration: _Profil gespeichert_. Not a separate variant, just a toast without a message.

## States

- **Entering** — short ease-out: fade plus a small slide from the edge it is anchored to.
- **Resting** — with a timer bar if it will auto-dismiss, without one if it won't.
- **Exiting** — slightly faster ease-in, fade + height collapse, so the neighbouring toast slides over rather than jumping.
- **Reduce motion** — no translate, no collapse; fade only.

### Auto-dismiss

| Variant   | Dismisses                                |
| --------- | ---------------------------------------- |
| `success` | after a few seconds                      |
| `info`    | after a little longer than `success`     |
| `error`   | never — manual                           |

**Errors do not auto-dismiss.** They carry the one action that fixes the problem; a countdown would take it away while the user is still reading. A toast carrying an action does not auto-dismiss either, regardless of variant.

**The exception is undo.** After a delete or a meal swap, a bottom `success` toast offers _Rückgängig_ and expires with the undo window: here the countdown is the meaning. A delete is only carried out when the window ends, so closing the toast does not undo it.

## Accessibility

- `success` and `info` are announced politely; `error` is assertive and has the `alert` role. Android and web use `accessibilityLiveRegion`; iOS needs an explicit announcement.
- The announcement includes the action, which may be gone again within seconds.
- The close button needs a label — it is a glyph with no text.
- Title and message are announced together. Don't split them into two live regions.

### Touch targets — the one deviation

The design draws the close button at **24×24** and the action button at **28 px** high. Non-negotiable 4 in `CLAUDE.md` requires **≥ 44×44**.

Resolved the way the rest of the app does it: **keep the drawn size, grow the touchable box** rather than using `hitSlop`, which `Pressable` ignores on react-native-web and which would overlap neighbouring targets. The close glyph sits in a 44×44 box that extends into the toast's padding; the action button sits in a pressable row of at least 44 px.

## Copy

Toast copy belongs to the feature that raises the toast, not to this pattern — there is no `toast.*` namespace. Each message goes in its own screen's namespace (`cal.*`, `meals.*`, `auth.*`, …) and follows the same rules as everything else: German is canonical, always Du, never Sie.

Two rules the specimen demonstrates:

- **Title names the outcome, not the operation.** "Termin gespeichert", not "Speichern erfolgreich".
- **Message adds the specifics that let the user verify it.** "Bens Fußballtraining · morgen 16:00 Uhr." — who, what, when. Without them the toast is decoration.

## Out of scope

A toast never carries: destructive confirmation (use `confirmDestructive`), a form, more than one action, or anything the user must read to continue. If it can't be missed, it isn't a toast.
