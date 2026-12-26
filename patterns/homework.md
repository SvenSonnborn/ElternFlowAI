# Pattern · Hausaufgaben (Homework / tasks)

Implemented by `app-sections/(tabs)/aufgaben/AufgabenScreen.tsx`.

Tasks are their own thing, not calendar events: they have **deadlines**, not start times, and they do not appear in the calendar. The screen exists because parents track HA differently than meetings.

## Goal

- See what's overdue and due today at the top.
- Narrow the list by status, due date or child.
- Add via voice ("Ben hat morgen Mathe-Test über Bruchrechnen"). **Not built yet** (voice assistant).

## Variants

### V2 · Today / Upcoming / Done (the built screen)

**Top bar:** "Hausaufgaben", below it the weekday with the number of open tasks and of tasks done today. Settings gear.

**Three stat tiles.** They always count all tasks, regardless of filters.

- **Fällig** — open tasks overdue or due today. It says "Fällig", not "Heute fällig", because it includes the overdue ones.
- **Diese Woche** — open tasks due by the end of this week, overdue included.
- **Quote** — share done: done this week against done plus still open this week.

**Three filter chip rows**, one choice each, combined with each other:

- Status: Alle · Offen · Erledigt
- Due: Alle · Überfällig · Heute · Diese Woche · Langfristig. "Heute" and "Diese Woche" include overdue tasks; "Langfristig" is everything after this week.
- Child: Alle · each child with its colour dot · Ohne Kind. Hidden when the family has no children. This is how you see one child's tasks.

"Filter zurücksetzen" appears while a filter is active. The filter survives tab switches and resets when the app restarts.

**Sections**, in this order, each only when it has entries:

1. Überfällig
2. Heute fällig
3. Demnächst (everything later, long-term included)
4. Erledigt heute
5. Zuletzt erledigt (done in the last 7 days before today; only while a filter is active)

Open tasks sort by due date, then time, then title. Done tasks show the newest first.

**Rows:** checkbox · subject pill (if a subject is set) in the colour of the task type, plus an "Überfällig" or "Heute fällig" pill · title · "Fällig: 12. Aug" · child avatar. Urgent rows are tinted as a warning; done titles are struck through and greyed. The checkbox ticks the task off (and back); tapping the row opens it. A reminder bell is **Not built yet** (push notifications).

**Below the list:** "Neue Aufgabe", and "Aufgabe per Sprache" (**Not built yet**, voice assistant).

**States**

- Loading: spinner. Pull to refresh.
- Load error: the card "Aufgaben konnten nicht geladen werden." with the reason and a retry stands in place of the list. A failed reload keeps the last state.
- No tasks: "Nichts zu tun". Filters match nothing: "Keine Treffer" with the reset button.
- **Keine Verbindung:** warning card under the top bar while the live connection has been down for more than ten seconds.

### V3 · Kanban — idea, **not built yet**

- Three horizontal columns: Heute · Diese Woche · Langfristig.
- Cards have a colour left-border matching column status.
- Drag-to-reorder support optional (v2).
- Voice example card at the bottom.

## Create and edit

**"Aufgabe hinzufügen"** (sheet): type (Hausaufgaben by default, Besorgung, Eltern-Aufgabe), child or "Ohne Kind" (hidden without children), title (required), subject (optional), due date (required, today by default), time (optional, removable), notes. The form stays open and locked until the server has answered, and shows an error inline if saving fails.

**Edit** (sheet): the same fields, "Speichern" and "Löschen". Deleting asks first and can be undone from a toast. If someone else changed the task in the meantime, a dialog lets the user keep their own or the other version. Whether a task is done is changed in the list, not here.

Leaving a changed form asks before discarding (on Android, swiping the sheet down or tapping outside does not ask yet — open item).

## Data model

A task has a type, a title, a due date and optionally a child, a subject, a due time and notes. It is open or done, with the time it was done.

Urgency is not stored. The app derives it from the due date each time: overdue, today, later this week, long-term. Flagging a task as urgent by hand is **Not built yet**, and so are reminders (push notifications).

## Gamification (light touch) — **not built yet**

When a child completes a task, the row shows a tiny green `+5 XP` pill briefly. Aggregate XP is visible only in the family tab — never on the main homework view. Keep this opt-in via Settings (default off for kids under 8).

## Voice add — **not built yet** (voice assistant)

`"Ben hat morgen Mathe Hausaufgaben bis Freitag"` should fill in child, subject, title and due date.

Always show a confirmation card before persisting. The user can tap the subject pill to change it (drop-down of recent subjects) without re-recording.
