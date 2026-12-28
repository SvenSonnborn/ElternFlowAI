# Das Dashboard sagt, was stimmt — Design

Roadmap-Schritt 17, Teil 1. Branch `feat/dashboard-design`. Von Sven am 2026-12-28 im Gespräch abgesegnet.

## Ziel und Warum

Das Dashboard behauptet an mehreren Stellen etwas Falsches („Familie Becker“, „Guten Morgen, AN“, „Noch
nichts geplant“) oder schweigt, wenn das Laden scheitert. Der Kalender sagt dann sogar „Keine Termine an
diesem Tag“. Beide sollen sagen, was stimmt, im Aussehen der heutigen App.

## Ziele

1. **„Rezept öffnen“** ist auch im dunklen Design lesbar: Text fest dunkel wie das Symbol daneben.
2. **Die Begrüßung** nennt den Namen, nicht das Avatar-Kürzel.
3. **Der Untertitel** nennt den echten Familiennamen. Solange er fehlt, steht dort nur das Datum.
4. **Die Leer-Karte** nennt die Mahlzeit.
5. **Ein geplanter Eintrag ohne sichtbares Rezept** heißt „Rezept nicht verfügbar“, auf dem Dashboard und
   im Wochenplan. Der Tipp führt zu „Anderes Rezept wählen“ und ersetzt den Eintrag.
6. **Scheitert das erste Laden**, zeigt der betroffene Abschnitt eine Karte mit „Erneut versuchen“:
   Heute, Essen und Morgen auf dem Dashboard, die Tagesliste im Kalender.

## Nicht-Ziele

- Teil 2 von Schritt 17: Personen-Filter, Aufgabe vom Dashboard anlegen, Innenabstand der Heute-Karte,
  abgeschnittene Unterlängen auf Android.
- Ein Ladezustand. Beim ersten Laden bleibt ein Abschnitt leer wie heute.
- Eine Ansage der Fehlerkarte für Screenreader; die kommt für alle Screens zusammen in Schritt 18.
- Die Texte der Morgen-Karte bleiben, wie sie sind.

## Ansätze zu Ziel 6

- **A (gewählt): eine Karte je Abschnitt.** Wie bei Aufgaben und Essen, und man sieht, was fehlt. Ohne Netz
  stehen drei Karten untereinander; deshalb lädt jeder Knopf alles Gescheiterte neu.
- **B: eine Sammelkarte oben.** Ruhiger beim Totalausfall. Scheitert nur eine Abfrage, steht der Hinweis
  weit weg vom leeren Abschnitt, und die App bekäme ein zweites Fehlermuster.

## Entscheidungen

- **Die Karte bleibt beim erneuten Versuch stehen**, der Knopf ist solange gesperrt. React Query setzt den
  Fehler beim Neustart zurück; daran geknüpft verschwände die Karte und käme nach einer Sekunde wieder.
- **Ein gescheitertes Nachladen zeigt keine Karte**, der letzte Stand bleibt (ADR-083).
- **Im Kalender steht die Karte über einem gerade angelegten Termin**, statt ihn zu verdecken.

## Texte

| Key                            | DE                                                    | EN                                                  |
| ------------------------------ | ----------------------------------------------------- | --------------------------------------------------- |
| `dash.meal.empty.sub`          | Für {{slotPhrase}} steht noch nichts im Wochenplan.   | Nothing in this week's plan for {{slotPhrase}} yet. |
| `meals.plan.recipeUnavailable` | Rezept nicht verfügbar                                | Recipe not available                                |
| `cal.loadError`                | Termine konnten nicht geladen werden.                 | Events could not be loaded.                         |
| `dash.tomorrow.loadError`      | Der Überblick für morgen konnte nicht geladen werden. | Tomorrow's overview could not be loaded.            |

`sample.family.name` entfällt. Die Essen-Karte nutzt den vorhandenen `meals.plan.loadError`.
