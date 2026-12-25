# „ohne“ vor längeren Wörtern: nur das Genannte verneinen — Design

Design für `fix/allergen-ohne-wortteile`, Roadmap-Schritt 34. Baut auf ADR-061, ADR-077 und ADR-078 auf. Ansatz B
entschieden mit Sven am 2026-12-25.

## Warum

„ohne“ räumt heute das ganze Allergen aus einem Teilstück, auch wenn dahinter ein längeres Wort steht, das nur einen Teil
davon meint. „Käse ohne Milchzucker“ meldet keine Milch, „Lachs ohne Fischgräten“ keinen Fisch, „Tofu ohne Sojasauce“
kein Soja. Ein übersehenes Allergen ist die gefährliche Richtung.

## Ziele

- „ohne X“ verneint immer das Genannte selbst. Andere Funde daneben („Käse“, „Lachs“, „Butter“) räumt es nur ab, wenn X
  das ganze Allergen meint.
- Die Regel gilt für jedes Allergen mit Selbstbezeichnung (`Term.self`), deutsch und englisch.
- „ohne Milch“, „ohne Milchprodukte“ und „Nudeln ohne Gluten, Bio“ räumen weiter ab wie bisher.
- „Käse ohne Milchzucker“ löst keinen Laktose-Hinweis aus.

## Nicht-Ziele

- „vegan“, „pflanzlich“, „-frei“ und „frei von“ behalten ihre Regeln.
- Keine neuen Begriffe in den Allergen-Listen, keine Änderung an Stufen, Oberfläche oder Datenbank.
- „ohne Milch/Fruchtzucker“ mit Schrägstrich bleibt, wie es ist: „ohne Milch/Ei“ sieht genauso aus und kommt häufiger vor.

**Gescheitert wäre das**, wenn ein Text, der heute ein Allergen meldet, es danach nicht mehr meldet.

## Die Regel

X meint das ganze Allergen, wenn nach „ohne“ oder „without“ eines davon steht:

| Fall                                               | Beispiele                                                    | räumt ab |
| -------------------------------------------------- | ------------------------------------------------------------ | -------- |
| Selbstbegriff als ganzes Wort, auch gebeugt        | „ohne Milch“, „ohne Eier“, „ohne Lupinen“, „without peanuts“ | ja       |
| Selbstbegriff mit einer Endung aus der Liste       | „ohne Milchprodukte“, „ohne glutenhaltige Zutaten“           | ja       |
| Selbstbegriff in einem anderen längeren Wort       | „ohne Milchzucker“, „ohne Fischgräten“, „ohne Glutenzusatz“  | nein     |
| Deutsch mit Bindestrich                            | „ohne Milch-Zucker“, „ohne Milch- und Fruchtzucker“          | nein     |
| Bindestrich, dessen Schlusswort in der Liste steht | „ohne Milch- und Eiprodukte“, „ohne Milch-Produkte“          | ja       |
| Englisch, danach folgt direkt ein weiteres Wort    | „without milk sugar“, „without soy sauce“                    | nein     |
| Englisch, das weitere Wort steht in der Liste      | „without milk products“                                      | ja       |

**Liste der Endungen:** -produkt, -erzeugnis, -bestandteil, -anteil, -zutat, -eiweiß, -protein, -haltig und -tier („Krebstiere“)
samt Beugung, dazu englisch product, ingredient und protein.

Fehlt ein Wort in der Liste, warnt die App einmal zu viel. Das ist die sichere Seite.

**Laktose-Liste:** „Milchzucker“ und „milk sugar“ werden dort Selbstbezeichnung. Die Milch-Liste bleibt unverändert, für die
Allergie zählt das Eiweiß.

## Preis

- „noodles without gluten 500 g“ meldet künftig Gluten, weil im Englischen ein weiteres Wort folgt.
- „Wein ohne Sulfitzusatz“ und „Brot ohne Glutenzusatz“ melden künftig das Allergen, sofern Wein oder Brot es auslösen.
  Das ist gewollt: Kein Zusatz heißt nicht, dass nichts enthalten ist.

## Ansätze

- **A: Ausnahme nur für „Milchzucker“.** Kleinste Änderung, lässt aber Fisch, Soja, Nüsse und die übrigen Fälle offen.
- **B: Regel für alle Allergene mit Endungsliste.** Gewählt: schließt die Lücke überall, und ein fehlender Eintrag
  irrt zur sicheren Seite.
- **C: „ohne“ wie „frei von“ behandeln.** Verworfen: „Nudeln ohne Gluten, Bio“ und „ohne Milchprodukte“ würden wieder warnen.

## Tests

- Jede Zeile der Tabelle oben, jeweils zuerst rot, soweit sich das Verhalten ändert.
- Pro Allergen mit Selbstbezeichnung ein Paar: Wortteil bleibt, ganzes Wort räumt ab.
- Alle bestehenden Tests in `features/meals/allergens/` bleiben unverändert grün.
- Vergleich alt gegen neu über eine große Liste erzeugter „ohne“-Texte: Kein Allergen darf wegfallen.

## Offen für die Umsetzung

Wie der Bindestrich erkannt wird, bevor `fold()` ihn entfernt, und wie die Regel in
[classify.ts](../../../features/meals/allergens/classify.ts) auf die Funktionen verteilt ist.

Am Branch-Ende: ADR-080, der TODO-Eintrag und Schritt 34 in der Roadmap fallen weg.
