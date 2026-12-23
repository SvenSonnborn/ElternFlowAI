# Allergen-Warnstufen: jedes Allergen bekommt seine eigene Stufe — Design

Design für einen eigenen Branch nach `fix/allergen-wortlisten`. Baut auf ADR-014, ADR-061 und ADR-078 auf und ersetzt
Decision 3 von ADR-014 (vier Zustände pro Rezept). Entschieden mit Sven am 2026-12-23.

## Warum

Die App blendet Rezepte mit einem Allergen nicht aus, sie warnt, und die Eltern entscheiden. Dafür müssen sie sehen, wie
sicher ein Hinweis ist. Heute gibt es nur „enthält“, „möglicherweise“ und „nicht geprüft“, und zwar einmal pro Rezept.
Daraus folgen drei Lücken:

- **Ein deklariertes Allergen verdeckt alle anderen Hinweise.** Deklariert ein Rezept Milch und steht Tahini in den
  Zutaten, sieht eine Familie mit Milch- und Sesamallergie nur „enthält Milch“ (`judgeRecipe` kehrt nach den
  deklarierten Treffern zurück).
- **Ein vager Zusammenhang sieht aus wie ein Fund.** „Currypulver“ enthält manchmal Senf, „Tahini“ immer Sesam. Beides
  heißt heute „möglicherweise“.
- **Der Name des Gerichts zählt nicht.** Geprüft werden nur die Zutaten.

## Ziele

- Jedes Allergen der Familie trägt am Rezept seine eigene Stufe samt Beleg.
- Fünf Stufen, die Eltern ohne Erklärung verstehen (Tabelle unten).
- Der Gerichtsname wird mitgeprüft.
- Spurenhinweise in Zutatentexten werden als solche erkannt.
- Die Stufen sind so gebaut, dass später eine zweite Quelle (Kita- und Schulspeisepläne mit Anbieterlegende) sie
  mitnutzen kann, ohne dass Anzeige und Reaktionen sich ändern.

## Nicht-Ziele

- **Kita- und Schulspeisepläne**, Kürzel-Legenden und ihr Import. Sven hat sich für „erst nur Rezepte“ entschieden.
- **Die Regelsammlung als Datei oder ihr `matcher.mjs`** im Repo. Übernommen werden Begriffe und Einstufung.
- **Laktose, Histamin, Fruktose, Sorbit.** Der Laktose-Hinweis bleibt, wie er ist, und bekommt hier keine Oberfläche.
- **Datenbank.** Keine Migration, `contains_allergens` und `allergens_classified_at` bleiben unverändert.
- **Falsche Milch-Treffer** wie „Kakaobutter“ bleiben (ADR-078).

**Gescheitert wäre das**, wenn ein Allergen, das die App vorher meldete, gar nicht mehr erscheint, oder wenn irgendwo
„sicher“ steht.

## Die Stufen

Rangfolge von oben nach unten. Trifft ein Allergen mehrfach, gilt seine höchste Stufe.

| Stufe                       | Wann                                                                                                                        | In der Liste blass | Nachfrage beim Einplanen | Tausch im Dashboard |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------------ | ------------------- |
| 🔴 Enthalten                | Das Allergen steht in `contains_allergens`                                                                                  | ja                 | ja                       | ja                  |
| 🟠 Möglicherweise enthalten | Eine Zutat nennt einen starken Begriff, bei Rezepten ohne Zutaten auch der Gerichtsname                                     | ja                 | ja                       | ja                  |
| 🟣 Spuren möglich           | Der Begriff steht nur in einem Spurenhinweis („kann Spuren von … enthalten“)                                                | ja                 | ja                       | ja                  |
| 🟡 Rezeptur prüfen          | Nur ein schwacher Begriff trifft, oder nur der Gerichtsname                                                                 | nein               | nein                     | nein                |
| ⚪ Unbekannt                | Kein Allergen der Familie trifft, aber das Rezept ist nicht geprüft, trägt einen unbekannten Code oder die Allergien fehlen | nein               | wie heute                | nein                |

- 🟣 steht vor 🟡: Ein Spurenhinweis ist eine Angabe, ein schwacher Begriff eine Vermutung.
- **Ein geprüftes Rezept ohne Treffer bleibt ohne Zeichen.** Die App schreibt nie „sicher“.
- ⚪ erscheint nur, wenn es keinen Treffer gibt. Das ist die heutige Regel.
- **„Wie heute“ bei ⚪:** Ein ungeprüftes Rezept fragt nicht nach. Sind die Allergien der Familie nicht ladbar, fragt die
  App weiter mit `allergyUnknownBody`; solange sie laden, bleibt das Einplanen gesperrt.
- **Tauschvorschlag:** `pickAlternative` nimmt weiter nur geprüfte Rezepte ganz ohne Hinweis, also auch keine mit 🟡.

## Ansätze

1. **Jedes Allergen trägt seine Stufe, die vorhandene Wortliste markiert schwache Begriffe (gewählt).** Schließt die drei
   Lücken. Preis: Alle Stellen, die heute `verdict.status` lesen, ändern sich.
2. Weiter eine Stufe pro Rezept, um 🟡 und 🟣 ergänzt. Weniger Arbeit, aber ein deklariertes Allergen verdeckt weiter die
   übrigen.
3. Regelsammlung und `matcher.mjs` direkt einbauen. Die Stufen wären angelegt, aber Einzelzutaten vergleicht der Matcher
   nur mit hinterlegten Wörtern: Zusammengesetzte und englische Zutaten außerhalb der Datei fielen durch, und die Regeln
   für „frei von“ und „nicht“ (ADR-061, ADR-078) müssten neu entstehen.

## Erkennung (`features/meals/allergens/`)

**Urteil.** `RecipeAllergenVerdict` kennt drei Fälle: `safe`, `unverified` und einen Fall mit Funden. Ein Fund besteht aus
Key, Stufe und Beleg, genau einer pro Key, sortiert nach Stufe und dann in der Reihenfolge der Keys. Ein gemeinsamer
Helfer beantwortet „gibt es einen Fund ab 🟣?“. Diese eine Frage steuert Ausgrauen, Nachfrage und Tausch; kein Screen
zählt Stufen selbst auf.

**Schwache Begriffe.** Ein Begriff in `terms.ts` kann als schwach markiert sein. Trifft im Text auch nur ein starker,
unverneinter Begriff desselben Keys, ist der Fund stark. Die Verneinung wirkt für beide gleich. Schwach werden nur:

| Key         | Schwache Begriffe                                 |
| ----------- | ------------------------------------------------- |
| `gluten`    | knödel, falafel                                   |
| `eggs`      | knödel, paniert                                   |
| `peanuts`   | müsliriegel, nussmus, nusscreme                   |
| `milk`      | kuchen, muffin                                    |
| `nuts`      | müsli, müesli                                     |
| `celery`    | bratensoße, bratensauce                           |
| `mustard`   | curry, dressing, wurst, würstchen                 |
| `sesame`    | falafel                                           |
| `sulphites` | balsamico, balsamic (Weinessig bleibt wie bisher) |

Die Einteilung folgt der Regelsammlung 0.2.0 (`evidence: "context"`). Bewusst abweichend bleiben Nussmischung, Nussmix
und Studentenfutter bei `peanuts` stark, weil Erdnüsse dort üblich sind. **Kein Text, der auf
`e2bb93c` (dem Stand vor `fix/allergen-wortlisten`) einen Treffer ergab, fällt unter 🟠.** Was erst dieser Branch
ergänzt hat, etwa „Currypulver“, darf 🟡 werden, auch wenn es zwischendurch als 🟠 erschien.

**Gerichtsname.** `JudgeableRecipe` bekommt den Titel als Pflichtfeld, beide Sprachen werden geprüft wie bei den Zutaten.
Für den Titel gelten die Zutatenbegriffe und zusätzlich eine eigene Liste je Key mit Gerichtsnamen (Schnitzel,
Frikadelle, Gulasch, Spätzle, helle Soße …). Sie gilt **nur** für den Titel: „Putenschnitzel“ als Zutat ist rohes Fleisch,
als Gericht meist paniert.

**Führt das Rezept Zutaten, ergibt der Name allein höchstens 🟡.** „Spaghetti Bolognese“ mit „glutenfreie Spaghetti“ in
den Zutaten wird so ein Hinweis („Rezeptur prüfen“) und keine Warnung; sonst träfe es gerade die Rezepte, die für ein
Kind mit Zöliakie gemacht sind. Ohne Zutaten ist der Name die einzige Angabe, dann gilt die Stärke des Begriffs.

Die Gerichtsnamen kommen aus der Regelsammlung in Version 0.2.0, zusammengefasst zu Wortstämmen. Es zählen nur Einträge
mit dem Signal `review`; `evidence: "context"` heißt schwach, alles andere stark. `non_match`, `claim` und die übrigen
Signale bleiben draußen. Die Sammlung liegt nicht im Repo, der Plan nennt die Begriffe deshalb wörtlich.

**Spuren.** Ein Spurenhinweis beginnt mit „(kann) Spuren von“, „kann … enthalten“, „may contain“ oder „traces of“.
Steht darin „enthalten“, endet er dort. Sonst reicht er bis zur schließenden Klammer, zum Satzende, bis vor eine neue
Zutatenangabe („Zutaten:“) oder zum Ende des Texts. Er wird am Rohtext abgetrennt, bevor der Text
in Teilstücke zerfällt, sonst verlöre „Spuren von Nüssen und Soja“ das Soja. Treffer darin sind 🟣, Treffer davor und
danach zählen wie sonst. Ist unklar, ob ein Wort zum Hinweis gehört, zählt es nicht als Spur. 🟣 löst dasselbe aus wie
🟠, eine falsche Zuordnung kostet also nur die Beschriftung.

**Eindeutige Zutaten**, die der Sammlung nach noch fehlen, kommen mit (Eiersoße, Eiprotein, Börek, Ebly …). Weiter ohne
lateinische Namen und E-Nummern (ADR-078).

## Anzeige

Sven hat Entwurf A gewählt: farbige Karten.

**Liste, Wochenplan, Dashboard** (`AllergenBadge`): eine Pille mit der höchsten Stufe, darin höchstens zwei Allergene
dieser Stufe. „+n“ zählt alle übrigen Allergene, auch die niedrigerer Stufen.

**Rezept** (`AllergyNotice`): eine getönte Karte **pro Stufe**, in der Rangfolge untereinander. Mehrere Allergene
derselben Stufe teilen sich eine Karte.

```
Kürbiscurry

┌ rot ─────────────────────────────────────────┐
│ Enthalten: Milch                             │
│ Im Rezept angegeben                          │
├ orange ──────────────────────────────────────┤
│ Möglicherweise enthalten: Sesam              │
│ Gefunden in: Tahini                          │
├ violett ─────────────────────────────────────┤
│ Spuren möglich: Soja                         │
│ Kichererbsen (kann Spuren von Soja enthalten)│
├ gelb ────────────────────────────────────────┤
│ Rezeptur prüfen: Senf                        │
│ Oft enthalten in: Currypulver                │
└──────────────────────────────────────────────┘
```

| Stufe | Pille                     | Karte, Titel                       | Karte, zweite Zeile            |
| ----- | ------------------------- | ---------------------------------- | ------------------------------ |
| 🔴    | enthält {{list}}          | Enthalten: {{list}}                | Im Rezept angegeben            |
| 🟠    | möglicherweise {{list}}   | Möglicherweise enthalten: {{list}} | Gefunden in: {{evidence}}      |
| 🟣    | Spuren möglich: {{list}}  | Spuren möglich: {{list}}           | {{evidence}}                   |
| 🟡    | Rezeptur prüfen: {{list}} | Rezeptur prüfen: {{list}}          | Oft enthalten in: {{evidence}} |
| ⚪    | Allergene unbekannt       | Allergene unbekannt                | Text wie heute                 |

- Stammt der Treffer aus dem Gerichtsnamen, ist der Beleg der Name.
- **Nachfrage beim Einplanen:** ein Dialog wie heute. Er nennt alle Funde ab 🟣, nach Stufe getrennt, und fragt „Trotzdem
  einplanen?“.
- **Screenreader:** `recipeA11yLabel` liest alle Stufen mit ihren Allergenen vor, nicht „+3“.
- Die Stufe steht immer als Text da, nie nur als Farbe. Alle Texte in `de.json` und `en.json`.

## Farben

Gelb und Violett fehlen unter den Warnfarben, und Orange ist laut `themes.ts` für KI und Sprache reserviert. **Mit der Freigabe dieses
Entwurfs erlaubt Sven, die Handoff-Dateien `design-system/colors.ts` und `design-system/themes.ts` um diese Töne zu ergänzen,
auch um ein Orange als Warnfarbe.**
Bestehende Werte ändern sich nicht. Neu sind je Stufe ein Ton für die Fläche und einer für den Titel:

| Stufe | Hell: Fläche / Text   | Dunkel: Fläche / Text |
| ----- | --------------------- | --------------------- |
| 🔴    | `#FEE2E2` / `#B91C1C` | `#482F36` / `#FCA5A5` |
| 🟠    | `#FFEDD5` / `#9A3412` | `#4E392D` / `#FDBA74` |
| 🟣    | `#EDE9FE` / `#5B21B6` | `#3C3662` / `#C4B5FD` |
| 🟡    | `#FEF9C3` / `#713F12` | `#45442E` / `#FDE68A` |
| ⚪    | wie heute             | wie heute             |

Die Titel erreichen auf ihrer Fläche mindestens 4,5:1 (heute liegen Rot und Gelb der Pillen darunter). Die zweite Zeile
steht in `ink`, nicht in `inkSecondary`, das auf den hellen Flächen knapp darunter läge. Die dunklen
Flächen sind deckend, weil die Pille im Dashboard auf einem hellen Mint-Verlauf liegt. Die Töne laufen wie alle anderen
über `ThemeProvider`, `global.css` und `tailwind.config.js`.

## Was bleibt beim Bauen offen

Namen von Typen, Helfern und Tokens, der Zuschnitt der Commits, die Wortstämme der Gerichtsnamen im Rahmen der Regeln
oben, die englischen Texte.

## Prüfen

- **Kein Verlust:** Jeder Text, der auf `e2bb93c` einen Key trifft, trifft ihn weiter und mindestens als 🟠, außer im
  Spurenhinweis (🟣). Jeder Text, der auf `main` nach `fix/allergen-wortlisten` trifft, trifft weiter, gleich mit welcher
  Stufe.
- **Kernfälle als Tests:** Milch deklariert und Tahini in den Zutaten ergibt zwei Funde. „Currypulver“ ist 🟡,
  „Currypulver, Senfkörner“ 🟠. „Kichererbsen (kann Spuren von Soja und Nüssen enthalten)“ ergibt zweimal 🟣.
  „Putenschnitzel“ ist als Titel 🟡 für Gluten, als Zutat nichts. „Spaghetti Bolognese“ mit glutenfreien Spaghetti ist 🟡, ohne
  Zutatenliste 🟠. Studentenfutter ist bei Erdnuss 🟠.
- **Reaktionen:** Ein Rezept nur mit 🟡 ist nicht blass, fragt beim Einplanen nicht nach und bekommt keinen
  Tauschvorschlag.
- **Sichtlauf** im Web, hell und dunkel, mit allen Stufen an einem Rezept, dazu die Pille auf dem Verlauf der
  Dashboard-Karte.
- Neuer ADR statt Änderung an ADR-014; die neuen Texte kommen in den TODO-Eintrag zu fehlenden Keys in `docs/COPY.md`.
