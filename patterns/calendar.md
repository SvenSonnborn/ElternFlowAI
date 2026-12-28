# Pattern · Kalender (Calendar)

Implemented by `app-sections/(tabs)/kalender/KalenderScreen.tsx`.

The family calendar is _colour-coded by event type, not by person_ — that's what makes it readable at a glance ("oh, three orange items = sport day"). Person info is the secondary metadata.

## Event types & colours

| Type    | DE      | EN     | Colour  |
| ------- | ------- | ------ | ------- |
| Arzt    | Arzt    | Doctor | pink    |
| Schule  | Schule  | School | mint    |
| Sport   | Sport   | Sport  | orange  |
| Familie | Familie | Family | blue    |
| Essen   | Essen   | Meal   | violet  |

Each type has one tone for the light and one for the dark theme (`palette.event`), mapped to event types in `features/calendar/palette.ts`. Dots, bars and icons reach 3:1 against the card, and any two types stay distinguishable with red-green colour blindness; `design-system/eventTones.test.ts` holds both. Type colours are never text colours: text on a tinted pill is `ink`. The stored type `training` shows as Sport. Tasks and homework do not appear in the calendar, so there is no HA entry here (the colour stays in the tokens).

## Variants

### V1 · Monthly + day list (the built screen)

**Top bar:** "Familien-Kalender" as title, a "+" button ("Termin hinzufügen") and the settings gear. Month and year appear only in the grid.

**Month grid**

- Header with month and year between two arrows. Arrows and swipe change the month. Weeks start on Monday, and days of the neighbouring months are shown.
- Today has a filled mint pill behind the day number, with white text. The selected day has a soft mint pill. Today is selected when the screen opens.
- Single-day events show as dots under the number: one per event type, up to 3.
- Multi-day events show as bars under the number, at most two lanes per day. A bar keeps its lane across the whole span, and an edge that runs flush to the cell border means "continues". A third overlapping span falls back to a dot.
- On neighbouring-month days dots are hidden and bars are dimmed.
- Today's dots and bars look like those of any other day.
- A legend strip at the bottom of the grid: Arzt, Schule, Sport, Familie, Essen.

**Selected day list**

- A section header with the day and a "+" button that preselects that day in the form.
- All-day and continuing events come first, then by start time.
- Each row: left vertical accent bar in the type colour (flush to the edge where a span continues), time column ("Ganztägig", a time, or "ab" / "bis" / "durchgehend" for spans), below it the duration or "Tag 2/3" (no duration for all-day events), title, avatar with name and type, type icon.
- Tapping a row opens the event. A row that is still being saved does not open.
- Empty day: "Keine Termine an diesem Tag".

**States**

- **Keine Verbindung:** when the live connection has been down for more than ten seconds, a warning card under the top bar says the user may not see the latest changes. It goes away by itself once the connection is back.
- **Not loaded** — the day list stays blank until data has arrived. "Keine Termine an diesem Tag" appears only once events were loaded and the day has none.
- **Loading failed** — if nothing was ever loaded, a card above the day list says "Termine konnten nicht geladen werden." with "Erneut versuchen". The button is disabled while it retries, and an event the user has just created stays visible below the card. If a reload fails, the last state stays and no card is shown.

### V2 · Week grid — idea, **not built yet**

- Filter row at top: "Alle (12)" + per-person avatars.
- 7 column header (Mo–So) with date numbers.
- Time blocks: tinted rectangles with a 3px left border in event tone. Position based on time-of-day (08:00–20:00 visible).
- "Today" highlights the date number in mint with a mint dot.
- Below: a "Today · 4 events" detailed list with location pins.

### V3 · Agenda (meant as default for power users) — idea, **not built yet**

- Search field with mic at top.
- Day-by-day sections: "Heute · Mi 14", "Morgen · Do 15", weekday-date for further out.
- Each row: type-tinted icon · title + meta · bell toggle (reminder on/off).
- Empty days are collapsed.

There is no view switch.

## Add-event flow

Entry points:

1. **Tap "+"** in the top bar or the section header → typed form sheet. These two are the only ways to add an event today.
2. **Mic FAB** → voice overlay. "Trag Ben morgen um 16 Uhr Fußball ein" → confirmation card with the parsed event → edit any field inline → Speichern. **Not built yet** (voice assistant); the FAB opens a placeholder.

### Form

- Type pills (Familie preselected).
- Family member: one parent or child, or "Niemand".
- Title (required).
- Start and end date. An event can span several days; moving the start date moves the end along.
- "Ganztägig" switch, which disables the times.
- Start and end time (09:00–10:00 by default), with the conflict warning below them.
- Location, notes.
- Recurrence, and for a repeating event "Endet nach … Terminen" (empty means unlimited).

"Hinzufügen" stays disabled while something required is missing or invalid. The sheet closes at once and the event appears immediately; if saving fails, a toast offers a retry. Leaving a changed form asks before discarding (on Android, swiping the sheet down or tapping outside does not ask yet — open item).

### Editing

The edit sheet has title, dates, "Ganztägig", times, location, notes and recurrence. Type and family member cannot be changed there. Switching "Ganztägig" off for the first time sets 09:00–10:00. The recurrence fields are hidden when the stored rule is not one of the five options.

For a repeating event, saving asks which events to change: "Nur diesen", "Diesen und alle folgenden" or "Alle Termine".

- **New date, "Alle Termine":** only the time changes, the dates of the series stay. A yellow notice says so as soon as the start date changes.
- **New date, "Diesen und alle folgenden":** the following events move along. If the rule covers several weekdays (Mo–Fr), only the edited event moves.
- **Changed recurrence rule:** always applies to the whole series. The form says so, and says how many individually changed or cancelled events are lost.

### Conflict dialog

If someone else changed the event in the meantime, a dialog titled "Gleichzeitig bearbeitet" compares both versions:

- One row per differing field: "Jetzt gespeichert: …" and below it "Deine Fassung: …". Rows about the rest of the series are labelled "…, folgende Termine".
- A row "Dieser Termin" says what happened to the edited event: "Abgesagt", "Nicht mehr in der Serie" or "Einzeln geändert".
- A yellow notice above the buttons says how many individually changed or cancelled events the user's own version would cost.
- "Deine Fassung speichern" and "Andere Fassung behalten". Tapping outside the card keeps the other version.
- Heading and rows scroll; the notice and both buttons stay in view, also with large system text.

## Event detail sheet

Opened from any event row:

- Header: "Schließen" on the left, "Bearbeiten" on the right.
- Type pill, title, date and time, location, the one attached person, notes.
- Reminder switches (24h before, 1h before). The choice is stored for the whole series, but no reminder is sent: push notifications are **Not built yet**.
- "Löschen" at the bottom: confirm, choose the scope for a repeating event, then a toast offers "Rückgängig".

## Recurrence

v1 supports: none, daily, weekdays, weekly, monthly. UI is a simple radio group inside the form sheet. No iCal-style RRULE editor. A series repeats at the same wall-clock time in the event's time zone, so it does not shift with daylight saving.

## Conflict detection

If an event overlaps another one for the same person, a yellow inline warning appears under the time fields, in the create and the edit form: `"Kollision mit Klavier · 18:00–18:45"`. Events without a person collide with everyone. Events that only touch (one ends when the next starts) do not count. The user can save anyway.

For a series the next three months are checked, and the warning counts the affected events: `"3 Termine der Serie überschneiden sich, zuerst am 5. Januar"`. Cancelled events and events of the same series do not count. Later collisions are not reported (open item in `docs/TODO.md`).
