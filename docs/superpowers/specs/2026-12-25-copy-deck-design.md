# Copy-Deck nachtragen und dauerhaft angleichen — Design

Design für `feat/copy-deck`, Roadmap-Schritt 14. Weg B entschieden mit Sven am 2026-12-25.

## Warum

`docs/COPY.md` soll die Quelle für alle Texte der App sein, kennt aber rund 300 davon nicht. Die Lücke entstand, weil das
Deck gesperrt war und jedes Feature seine Texte nur in die Kataloge schrieb. Dazu fehlen drei Hinweise, die ohne neue Copy
nicht gebaut wurden.

## Ziele

- Deck und Kataloge tragen dieselben Keys mit denselben Texten in DE und EN. Ein Test meldet jede Abweichung.
- `docs/COPY.md` ist dauerhaft freigegeben: Neue Texte kommen im selben Commit in Deck und Kataloge.
- Die 404-Seite folgt der App-Sprache.
- Nach einem abgelaufenen Einladungslink und nach einem spät geöffneten Bestätigungs-Link sagt die App, was zu tun ist.
- Essen und Aufgaben zeigen „Keine Verbindung“ wie Kalender und Dashboard.

## Nicht-Ziele

- `patterns/*.md` und die übrigen Handoff-Dateien bleiben gesperrt.
- Kein neuer Text für andere Stellen (Schritte 16–19) und keine Umformulierung bestehender deutscher Texte.
- `sample.*` bleibt außerhalb des Decks (ADR-020).

**Gescheitert wäre das**, wenn der Einladungshinweis jemanden dazu bringt, aus Versehen eine eigene Familie zu gründen: Ein
Konto gehört zu genau einer Familie, der Beitritt ist danach mit diesem Konto nicht mehr möglich.

## Deck und Kataloge

- Jeder Key außer `sample.*` bekommt eine Zeile im Abschnitt seines Screens, in Katalog-Reihenfolge. Neue Abschnitte gibt es
  für Familie, Elternprofil und Rezept.
- Platzhalter stehen überall als `{{name}}`, ein Zeilenumbruch als `<br>`. Beides steht in den Conventions.
- Drei veraltete Key-Namen: `onb.s2.field` entfällt (steht schon als `onb.s2.familyField`), `meals.aiPlan.sub` wird
  `meals.aiPlanSub`, `hw.add.voice` wird `hw.addVoice`.
- `onb.s4.sub` EN: Das Deck gewinnt, der Katalog zieht nach. Bei den schließenden Anführungszeichen in `voice.overlay.*`
  gewinnt der Katalog, weil das Deck dort gerade statt deutscher Zeichen trägt.
- Entfernt aus den Katalogen, weil ohne Aufrufer: `action.on`, `action.off`, `action.manage`, `cal.today`,
  `cal.detail.location`, `cal.detail.editSoon`, `cal.edit.error.network`, `hw.openCount_one`, `hw.openCount_other`,
  `child.avatarHint`. `child.addOther` bleibt für Schritt 18.
- Beim Gegenlesen der englischen Texte korrigiert (Claudes Vorschlag): `onb.s2.color.label` „Your colour“, weil alle anderen
  Texte britisch schreiben, und `dash.resume.child` „… events, tasks and allergies build on it.“ statt „all hang off it“.

## Neue Texte

| Key                      | DE                                                                                                     | EN                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| `notFound.title`         | Diese Seite gibt es nicht.                                                                             | This page doesn't exist.                                                              |
| `notFound.home`          | Zur Startseite                                                                                         | Back to home                                                                          |
| `onb.s2.linkExpiredHint` | Bitte deinen Partner um einen neuen Link. Gründe hier nur dann eine Familie, wenn ihr noch keine habt. | Ask your partner for a new link. Only create a family here if you don't have one yet. |
| `auth.emailConfirmed`    | Deine E-Mail ist bestätigt. Melde dich jetzt an.                                                       | Your email is confirmed. Please sign in.                                              |

- **Einladung:** Der Zusatz steht in derselben roten Box unter „Der Link ist abgelaufen …“ und verschwindet mit ihr.
- **Bestätigung:** ein neutraler Hinweis über den Login-Feldern, nicht rot. Er erscheint nur, wenn der Link einen Code trug,
  den das Gerät nicht einlösen konnte, denn dann hat Supabase die Adresse schon bestätigt. Eine Fehlermeldung beim Anmelden
  verdrängt ihn, eine Sitzung beendet ihn.

## Ansätze

- **A: Einmalig nachtragen, danach wieder sperren.** Regeln bleiben, die Lücke wächst mit jedem Feature neu.
- **B: Nachtragen, dauerhaft freigeben, Test.** Gewählt. Preis: Jede Textänderung braucht zwei Stellen, der Test erinnert daran.
- **Verworfen: Deck aus den Katalogen erzeugen.** Damit wäre der Katalog die Quelle und das Deck nur eine Kopie.

Für den Login-Hinweis: ein Merker im Session-Store statt eines Route-Parameters. Beim Kaltstart leitet auch `AuthGate` auf
den Login um; käme es nach dem Handler an die Reihe, ginge ein Parameter verloren.

## Dem Umsetzer überlassen

Reihenfolge innerhalb der Abschnitte, Aufteilung der Tests, Name des Merkers.
