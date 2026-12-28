# Pattern · Dashboard (populated)

Implemented by `app-sections/(tabs)/dashboard/DashboardScreen.tsx`.

The most-used screen. Opens to a snapshot of "today" — what's coming up, what to eat, what to prep.

## Goal

- Answer in one glance: **what's happening today, who's affected, what's for dinner, what to remember for tomorrow.**
- Make the AI feel useful from second one. The meal hero is meant to be the proof. **Not built yet** (AI planner): today the hero shows what the family planned.

## Anatomy (top → bottom)

1. **Top bar** — greeting by device time: `dash.greeting.morning`, `.day` or `.evening`. Subtitle: family name and date. Gear icon top-right. While the family name loads, the subtitle shows only the date.
2. **Keine Verbindung** — warning card, only while the live connection has been down for more than ten seconds.
3. **Family avatar row** — overview and shortcuts. Parents first, then children; at most five, then a "+N" chip. Tapping a child opens the child profile, tapping a parent or "+N" opens the Familie tab, the dashed "+" adds a child. Filtering the dashboard by person is **Not built yet**.
4. **Finish-setup card** — only while onboarding is unfinished, see [dashboard-empty.md](dashboard-empty.md).
5. **"Heute" section** — today's events, with "Alle ansehen" to the calendar.
   - Each row: `[time]  [tone-tinted icon]  [title + name · type]  [chev]`, multi-day events labelled as such.
   - Tone is by event type, as in [calendar.md](calendar.md). Tasks do not appear here.
   - Tap row → event detail sheet.
6. **Meal section** — "Was essen wir heute?", with "Alle ansehen" to the Essen tab. See below.
7. **"Morgen vorbereiten" section** — see below.
8. **Mic FAB** — bottom-right, above the tab bar.
9. **Tab bar** — sticky.

### Meal hero

Shows the week plan's entry for the current meal: breakfast, lunch or dinner by time of day, never the snack. It switches on its own.

- Slot, title, duration, allergen badge, image or placeholder, "Rezept öffnen".
- "Stattdessen kochen" appears only when the planned recipe has an allergen warning (contains, may contain or traces) and a safe alternative exists. The alternative is picked by rule, not by AI, and stays the same for that day and meal. Tapping it replaces the plan entry; a toast offers "Rückgängig". We warn and offer a way out instead of hiding what the family planned.
- "Rezept öffnen" is a white button with dark text in both themes.
- Nothing planned: "Noch nichts geplant", naming the meal ("Für das Abendessen steht noch nichts im Wochenplan."), with "Essen planen", which opens the recipe picker for today and this meal.
- Planned, but the recipe is not visible to this family: "Rezept nicht verfügbar" with "Anderes Rezept wählen", which replaces the entry.
- While loading, the section renders no card. If loading fails, see [States](#states).

### Morgen vorbereiten

Lists open tasks due tomorrow and tomorrow's events, with their own titles. Deriving actions from them (pack swim kit, prep lunchbox) is **Not built yet** (AI).

- Entries without a time come first, then by time; an event comes before a task at the same time.
- Three rows, then "+N weitere", which expands inside the card. It collapses again when the user switches tabs.
- Tapping a task opens its edit sheet, tapping an event opens its detail.
- Empty: "Für morgen ist nichts vorzubereiten."

## Variants

### V1 · Classic list

The built screen. Today list + meal hero + tomorrow prep. Best for users with 3–5 events/day.

### V2 · Hero stack — idea, **not built yet**

AI meal moves to the TOP. Today rendered as compact chip-cards below. Meant as the **default for new accounts** where the AI moment is the wow factor.

### V3 · Day timeline — idea, **not built yet**

Vertical time-of-day timeline with stat cards above. Best for power users (many kids, many events). Highlights the _next_ event with a `Nächster` pill.

The A/B test of V1 vs V2 and the power-user setting for V3 are **not built yet** either.

## States

- **Populated** — at least 1 event today.
- **No events today** — the "Heute" section shows a "Tagsüber alles ruhig — perfekt für einen Filmabend?" card. Don't hide sections; replace content.
- **Not loaded** — every section stays blank until data has arrived, so the screen never claims a quiet day it does not know about.
- **Loading failed** — if nothing was ever loaded, each affected section shows a card with one sentence and "Erneut versuchen". One tap reloads everything that failed; the cards stay in place meanwhile with their buttons disabled. "Morgen vorbereiten" needs events and tasks, so it shows the card if either failed. A failed reload keeps the last state and shows no card.

## Voice entry points

- The Mic FAB is the primary entry. It opens a placeholder; the voice overlay is **Not built yet** (voice assistant).
- Long-press a date in the avatar row → "Was steht am … an?" — **Not built yet** (voice assistant).
- Tapping the meal hero's empty-state card → "Was kochen wir heute?" suggestion — **Not built yet** (AI planner).

## Data

The screen has no model of its own. It reads the same data as the tabs: family and members, events, tasks, the week's meal plan and the family's allergies. The live connection keeps events, tasks and the meal plan current. Family, members, allergies and open invitations only change when they are fetched again.

## Accessibility

- Greeting and section titles are meant to be headings (`h1`, `h2`). **Not built yet**: they are plain text today.
- Event rows announce time and title. Announcing the child's name too is **Not built yet**.
- Mic FAB is labelled from `voice.fab.label`.
- Reduce motion: the dashboard has no looping animation (no FAB pulse, no gradient breathing). If one is added, reduce motion must switch it off.
