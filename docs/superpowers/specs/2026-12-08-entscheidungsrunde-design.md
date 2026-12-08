# Entscheidungsrunde: acht offene Fragen aus `docs/TODO.md` (Roadmap Schritt 12) — Design

**Status:** abgestimmt im Gespräch mit Sven am 2026-12-08
**Date:** 2026-12-08
**Gebaut in:** [roadmap.md](../../roadmap.md) Schritt 13, mehrere Branches (Abschnitt 5)
**Decision-Log:** je Branch ein ADR am Branch-Ende; jede Entscheidung landet im ADR des Branches, der sie baut

## 1. Worum es geht

Acht Einträge in [TODO.md](../../TODO.md) waren vertagt, weil vor dem Bauen eine Entscheidung fehlte. Schritt 12
hat sie getroffen, Schritt 13 baut sie. Diese Spec hält fest, was entschieden ist, damit jeder Branch von
Schritt 13 ohne Rückfrage planen kann.

| #   | TODO-Eintrag (Anfang)                                                                                      | Entscheidung                                                                             |
| --- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 1   | „Fehlt die bearbeitete Occurrence in der fremden Fassung, tut „Deine Fassung speichern" … Unerwartetes"    | Nichts speichern, „Der Termin existiert nicht mehr." zeigen                              |
| 2   | „Onboarding-Schritt 2 übergeht beim Zurück aus Schritt 3 die bestehende Familie"                           | Schritt 2 wird zum Bearbeiten-Formular der bestehenden Familie                           |
| 3   | „Ein abgelaufener gemerkter Einladungstoken sperrt Schritt 2 auf den Beitritt"                             | Token bei `22023` verwerfen, auf „Familie gründen" umschalten                            |
| 4   | „Verwaiste Familien bleiben für immer stehen"                                                              | Sofort mitlöschen, wenn die letzte Eltern-Zeile geht                                     |
| 5   | „`intolerances` wird nicht gelesen"                                                                        | Nur Laktose, als Hinweis neben dem Allergie-Urteil; erst die Logik, Oberfläche später 🎨 |
| 6   | „Required Status Checks binden den Repo-Admin nicht"                                                       | Bypass bleibt `always`, ein ADR benennt es                                               |
| 7   | „„Diesen und alle folgenden" von einer per „Nur diesen" verschobenen Occurrence übernimmt … des Overrides" | Override bleibt, die neue Serie beginnt beim nächsten Regel-Termin                       |
| 8   | „Design- und Sprachwahl überstehen keinen Neustart"                                                        | Pro Gerät speichern                                                                      |

## 2. Ziele, Nicht-Ziele, Anti-Ziele

**Ziele**

- Jede der acht Entscheidungen gebaut (Nr. 6 nur als ADR), jede mit einem Test, der das alte Verhalten vorher
  nachstellt.
- Jeder der acht TODO-Einträge verschwindet in dem Commit, der ihn löst.

**Nicht-Ziele**

- Neue Copy. Wo eine Entscheidung einen neuen Text bräuchte, nutzt der Bau den vorhandenen Key, und der neue
  Text geht als TODO-Eintrag in die Designer-Phase (Abschnitt 6).
- Oberfläche für Intoleranzen (Chips im Kinder- und Elternprofil, Hinweis an der Rezeptkarte) — 🎨, kommt mit
  dem Designer.
- Fructose, Histamin und weitere Intoleranzen.
- Ein Weg, das eigene Konto oder die Familie zu löschen. Der Trigger aus Nr. 4 greift auf jedem Löschweg, den
  es gibt oder später gibt; den Bildschirm dazu baut Schritt 20.
- Design und Sprache pro Konto.

**Anti-Ziele** — wäre ein Fehlschlag, auch wenn es technisch funktioniert:

- Ein Speichern, das etwas anderes schreibt, als der Nutzer sieht. Das ist die Fehlerklasse hinter Nr. 1 und
  Nr. 7, und genau sie soll verschwinden, nicht an eine andere Stelle wandern.
- Eine bewusste Verschiebung, die ohne Zutun des Nutzers zurückspringt.
- Ein Onboarding, aus dem ein Elternteil nicht mehr herauskommt.
- Familiendaten, die weiterleben, nachdem das letzte Mitglied gegangen ist.

## 3. Die Entscheidungen

### Nr. 1 — Kalender: Die bearbeitete Occurrence fehlt in der fremden Fassung

**Heute:** Hat die andere Seite die Occurrence abgesagt oder erzeugt ihre Regel sie nicht mehr, und ändert der
Nutzer selbst keine Regel, erscheint der Konflikt-Dialog ohne Zeilen. „Deine Fassung speichern" schreibt dann
je nach Scope etwas Unerwartetes (TODO-Eintrag: verwaiste Exception unter „Nur diesen", zurückkehrende Termine
und eine leere Abspaltung unter „Dieser und folgende").

**Entschieden (A):** Fehlt die bearbeitete Occurrence in der fremden Fassung und ergeben sich keine
Regel-Zeilen (`recurrenceRowsWithoutOccurrence` liefert nichts), wird nichts gespeichert und kein Dialog
gezeigt. Der Nutzer sieht „Der Termin existiert nicht mehr." (`cal.error.eventGone`, vorhanden). Eine Regel für
beide Scopes „Nur diesen" und „Dieser und folgende".

Unverändert bleibt:

- Ergeben sich Regel-Zeilen (eigene Regeländerung kollidiert mit der fremden, ADR-038), erscheint der Dialog
  wie heute.
- Scope „Alle" ist nicht betroffen: Dort ist eine fehlende Occurrence kein Hindernis, die Änderung gilt für die
  fremde Serie (so beschreibt es der TODO-Eintrag).

**Meine Entscheidung (Darstellung):** derselbe Fehler-Toast wie bei einem `EventNotFoundError` beim Speichern,
aber ohne „Erneut versuchen", weil ein zweiter Versuch genauso scheitert. Das Formular ist zu diesem Zeitpunkt
schon geschlossen, denn es schließt optimistisch vor der Server-Antwort (ADR-027), und das bleibt so. Die
Eingabe geht verloren, wie heute bei einem gelöschten Termin. Die optimistische Anzeige rollt zurück.

### Nr. 2 — Onboarding: Zurück aus Schritt 3 auf Schritt 2

**Heute:** Schritt 2 zeigt nach dem Zurück wieder das Gründen-Formular, beim Eingeladenen ebenfalls, weil der
Token dann schon verworfen ist. Ein erneutes Absenden scheitert mit 23505.

**Entschieden (A):** Schritt 2 erkennt, dass der Nutzer schon eine Eltern-Zeile hat (`useCurrentParent`), und
wird zum Bearbeiten-Formular. Es füllt Familienname, eigenen Namen und Farbe vor. „Weiter" (`onb.s2.submit`,
vorhanden) speichert, was sich geändert hat, und geht zu Schritt 3.

- Familienname über einen neuen Schreibweg (`families`-Update unter der bestehenden Policy
  `families: update own`). Heute gibt es keine Mutation dafür.
- Name und Farbe über `useUpdateParent` (vorhanden, nutzt das Elternprofil). `short` wird wie beim Anlegen aus
  dem Namen abgeleitet (`deriveShort`).
- Hat sich nichts geändert, geht „Weiter" ohne Schreiben zu Schritt 3.
- Das entspricht `patterns/onboarding.md`: „Back arrow always returns; the user can step back without losing
  entered data."

**Meine Entscheidung (wer das Familienfeld sieht):** Das Familienfeld erscheint im Bearbeiten-Modus nur, wenn
der Nutzer das einzige Elternteil der Familie ist. Wer per Einladung beigetreten ist, hat mindestens die
einladende Person neben sich und sieht wie beim Beitritt nur Name und Farbe. Der Token taugt dafür nicht, er ist
nach dem Beitritt verworfen.

**Meine Entscheidung (Eltern-Zeile und neuer Link zugleich):** Hat der Nutzer schon eine Eltern-Zeile und liegt
trotzdem ein neuer Token im Store, gewinnt der Bearbeiten-Modus. Ein Beitritt scheiterte ohnehin mit 23505.

### Nr. 3 — Onboarding: abgelaufener oder benutzter Einladungslink

**Heute:** Der gemerkte Token bleibt stehen. Schritt 2 zeigt nur den Beitritt, der mit `22023` scheitert, und
kein Weg führt zu „Familie gründen".

**Entschieden (A):** Scheitert der Beitritt mit `22023` (`auth.error.linkExpired`), verwirft Schritt 2 den
gemerkten Token (`clearPendingInviteToken`). Das Formular schaltet auf „Familie gründen" um. Die Meldung „Der
Link ist abgelaufen oder wurde bereits verwendet." bleibt sichtbar, Name und Farbe bleiben stehen. Öffnet der
Nutzer danach einen neuen Link, schaltet das Formular wieder auf den Beitritt — das ergibt sich aus dem Store.
Keine Prüfung schon beim Merken: Der Server ist die eine Stelle, die über Ablauf und Benutzung entscheidet.

Ein Hinweis, was zu tun ist („Bitte deinen Partner um einen neuen Link"), wäre neue Copy → Abschnitt 6, Schritt 14.

### Nr. 4 — Verwaiste Familien

**Heute:** Geht das letzte Mitglied (Policy `parents: delete self`, oder `auth.users` gelöscht und die
Eltern-Zeile per Cascade mit), bleibt die Familie mit Kindern, Terminen und Aufgaben ohne Eigentümer liegen.

**Entschieden (A):** sofort löschen. Ein Trigger auf `parents` löscht die Familie, sobald ihre letzte
Eltern-Zeile gelöscht wird, auf jedem Weg. Alles, was per `on delete cascade` an der Familie hängt, geht mit,
offene Einladungen eingeschlossen. Keine Aufbewahrungsfrist, kein Cron.

Die Migration räumt keine Altfälle auf. Die App ist noch nicht veröffentlicht, verwaiste Familien gibt es auf
live nicht (Sven, 2026-12-08).

**Falle:** `meal_plan_entries.recipe_id` ist `on delete restrict`. Löscht die Kaskade die eigenen Rezepte der
Familie (`recipes.created_by_family_id`) vor ihren Essensplan-Einträgen, scheitert das Löschen der Familie, und
damit auch das Löschen des letzten Kontos. Der pgTAP-Test braucht eine Familie mit eingeplanten eigenen
Rezepten.

**Folge für Schritt 20:** Die Bestätigung „Konto löschen" muss das letzte Mitglied warnen, dass die Familie mit
allen Daten gelöscht wird (Copy, 🎨) → Abschnitt 6.

### Nr. 5 — Intoleranzen

**Heute:** `children.intolerances` und `parents.intolerances` existieren, nichts liest oder schreibt sie. Das
Urteil (`judgeRecipe` in [judge.ts](../../../features/meals/allergens/judge.ts)) sieht nur Allergien.

**Entschieden (A):** nur Laktose, als **Hinweis**, nicht als Allergie-Warnung. Ein eigenes Urteil neben
`judgeRecipe`, nicht eine fünfte Stufe darin. ADR-014 Decision 5 zeigt, warum die Achsen getrennt bleiben:
„laktosefrei" hebt `milk` nicht auf, die Laktose-Intoleranz aber schon.

- Milchprodukt-Begriffe in den Zutaten lösen den Hinweis aus. Steht „laktosefrei" an der Zutat, entfällt er.
- Gespeichert wird die Intoleranz in `intolerances` (Wert `lactose`).
- Schritt 13 baut nur die Prüflogik mit Tests. Chips im Profil und die Anzeige des Hinweises sind 🎨 und kommen
  mit dem Designer.

**Folge für Schritt 15:** Das Handoff-Bundle mischt Laktose unter die Allergien (`docs/COPY.md`, Beispiel
„Allergie: Laktose"; `patterns/settings-voice.md`, Sprachbeispiel `allergies+=lactose`;
`patterns/child-profile.md`, „laktosefrei zubereitet"). Das muss der Designer auflösen → Abschnitt 6.

### Nr. 6 — Ruleset-Bypass

**Entschieden (A):** Das Ruleset `main protection` bleibt, wie es ist: Bypass für Admins mit `always`. Der ADR
hält fest, dass die sieben Pflicht-Checks für den Eigentümer eine Anzeige sind und keine Schranke, und dass das
gewollt ist. Der Bypass ist der Weg, einen CodeRabbit-Befund bewusst stehen zu lassen. Einen PR mit roter CI
zu mergen, bleibt damit möglich und ist eine bewusste Handlung.

Der ADR korrigiert zugleich die Annahme im TODO-Eintrag: `bypass_mode: pull_request` würde nur direkte Pushes
auf `main` sperren. Auf einem PR bliebe „Regeln umgehen" verfügbar, rote CI also mergebar.

Nichts zu bauen. Der TODO-Eintrag fällt mit dem ADR weg.

### Nr. 7 — „Diesen und alle folgenden" auf einer verschobenen Occurrence

**Heute:** `insertSplitEvent` bekommt die Formularwerte, und die zeigen auf einer Occurrence mit Override den
Override. Die abgespaltene Serie trägt dann Datum, Uhrzeit und Texte des Overrides in jeden Folgetermin
(Beispiel: aus „Schwimmen, montags 9:00" wird „Schwimmen (Ersatz), dienstags 18:00").

**Entschieden (B):** Der Override bleibt, die neue Serie beginnt beim nächsten Regel-Termin.

- Die bearbeitete Occurrence behält ihren Override, ergänzt um die Änderungen aus dem Formular. Sie bleibt in der
  alten Serie: Deren Ende liegt nicht mehr am Vortag, sondern am Tag der bearbeiteten Occurrence (`occurrenceKey`).
- Die neue Serie beginnt mit dem nächsten Termin, den die Regel nach dieser Occurrence erzeugt. Ihre Werte
  folgen derselben Regel wie unter „Alle" (`seriesChanges`): Was der Nutzer gegenüber dem geöffneten Stand
  geändert hat, gilt. Alles andere kommt aus der Serie, nicht aus dem Override.
- Exceptions der alten Serie nach der bearbeiteten Occurrence fallen weg. Die der bearbeiteten Occurrence bleibt
  mit den neuen Werten stehen.
- Eine reine Datumsänderung gilt nur für die bearbeitete Occurrence, wie unter „Alle" (`seriesChanges`).
- Gibt es keinen nächsten Termin (letzte Occurrence der Serie), entsteht keine neue Serie. Es bleibt nur die
  geänderte Occurrence.
- Es gilt für jede Occurrence mit Override, nicht nur für verschobene. Auch ein reiner Titel-Override bleibt
  stehen, statt in die neue Serie zu wandern.
- Es gilt auch, wenn die bearbeitete Occurrence die erste der Serie ist. Der heutige Kurzschluss
  (`updateMaster` mit den Formularwerten) würde den Override in die ganze Serie tragen.
- Ohne Override bleibt alles wie heute.

Das braucht einen Schreibschritt mehr in derselben Transaktion (`apply_event_change` erlaubt bis zu vier): neue
Serie anlegen, alte Serie am Tag der Occurrence enden lassen, Exceptions ab der Occurrence löschen, die
Occurrence neu schreiben. Eine Regeländerung ist auf diesem Weg ausgeschlossen, weil sie „Alle" erzwingt (Spec
2026-11-19, B).

### Nr. 8 — Design und Sprache merken

**Entschieden (A):** pro Gerät, in AsyncStorage, nach dem Muster von
[pendingInvite.ts](../../../features/auth/pendingInvite.ts) (Store mit `hydrated`).

- Gilt vor dem Login (Login-Maske) und überlebt ein Abmelden.
- Ohne gespeicherte Wahl gilt das heutige Verhalten: helles Design, Sprache des Geräts.
- Beim Kaltstart darf das helle Design nicht sichtbar aufblitzen, bevor das gespeicherte dunkle greift, und
  ebenso keine Sprache wechseln. Die App liest die Wahl, bevor sie Inhalt zeigt.

**Meine Entscheidung (was als Aufblitzen zählt):** Die Regel gilt ab dem ersten Bild, das die App selbst
zeichnet. Der native Splash (`app.json`, `#FFF7F1`, aus dem Handoff) bleibt, wie er ist. Er ist ein
Markenbildschirm und kann eine Wahl in der App nicht kennen. Auf Web zeigt das vorgerenderte HTML
(`"output": "static"`) bis zum Laden des Skripts kurz den hellen Splash. Das nehme ich hin und baue kein
Inline-Skript vor dem ersten Bild.

Später lässt sich ein Konto-Abgleich auf die Geräte-Speicherung aufsetzen. Er ist nicht Teil dieser Spec.

## 4. Approaches — was zur Wahl stand

| #   | Gewählt                                           | Verworfen, und warum                                                                                                                                                                                                                                         |
| --- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | A: nicht speichern, Meldung                       | B: die Änderung als Einzeltermin retten — ein Termin, den niemand angelegt hat, an einem Tag, den die Serie nicht mehr hat. Die alte Regel wiederherstellen — widerspricht ADR-038 (die fremde Regeländerung gewinnt, wenn der Nutzer keine eigene hat).     |
| 2   | A: Bearbeiten-Formular                            | Schritt 2 beim Zurück überspringen — verletzt das Pattern („step back without losing entered data"). Zurück auf Schritt 2 sperren — dasselbe, und wer sich vertippt hat, kommt nicht mehr an seinen Namen.                                                   |
| 3   | A: bei `22023` verwerfen und umschalten           | Ablauf schon beim Merken prüfen — eine zweite Stelle neben dem Server, die über Gültigkeit entscheidet, und „benutzt" ließe sich so ohnehin nicht vorab erkennen.                                                                                            |
| 4   | A: sofort löschen                                 | Mit Frist löschen (pg_cron, z. B. 30 Tage) — hält Kinderdaten ohne Eigentümer vor, ohne dass jemand sie zurückholen könnte; es gibt keinen Weg zurück in eine verwaiste Familie. Nie löschen (heute) — Datenschutz.                                          |
| 5   | A: nur Laktose, als Hinweis                       | B: Laktose, Fructose, Histamin — Fructose und Histamin lassen sich aus Zutatenlisten nicht verlässlich ableiten, ein Hinweis ohne Verlässlichkeit schadet mehr als keiner. C: Intoleranzen wie Allergien urteilen — verwischt Warnung und Hinweis (ADR-014). |
| 6   | A: so lassen, im ADR benennen                     | B: Bypass auf `pull_request` — sperrt nur direkte Pushes. C: Ruleset teilen, Checks ohne Bypass — rote CI für niemanden mergebar, aber ein hängender Check (iOS-Runner) blockiert dann jeden Merge bis zum bewussten Abschalten.                             |
| 7   | B: Override bleibt, neue Serie ab nächstem Termin | A: neue Serie am regulären Termin beginnen lassen — der Override der bearbeiteten Occurrence verschwände still. C: „Dieser und folgende" auf Occurrences mit Override nicht anbieten — der Nutzer müsste erst einen regulären Termin suchen.                 |
| 8   | A: pro Gerät                                      | B: pro Konto (Spalte an `parents`) — Migration und Schreibweg, Login-Maske kennt die Wahl nicht, sichtbares Umspringen nach dem Login, geteiltes Tablet wechselt mit jedem Login.                                                                            |

## 5. Schnitt in Branches (meine Entscheidung)

Reihenfolge nach Schwere: Wer sich aussperrt oder Daten still verliert, kommt zuerst.

| Branch                                 | Entscheidungen | Was er außerdem trägt                                                                                    |
| -------------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------- |
| `fix/onboarding-schritt-2`             | 2, 3           | Diese Spec; ADR zu Nr. 6; die neuen TODO-Einträge und Roadmap-Titel aus Abschnitt 6; Schritt 12 entfernt |
| `fix/kalender-weggefallene-occurrence` | 1, 7           |                                                                                                          |
| `feat/verwaiste-familien`              | 4              | Migration mit pgTAP-Test; Einspielen auf live nach Svens OK                                              |
| `feat/einstellungen-merken`            | 8              |                                                                                                          |
| `feat/laktose-hinweis`                 | 5              |                                                                                                          |

Jeder Branch wird mit `superpowers:writing-plans` geplant, sobald er dran ist. Ist ein Branch klein genug,
darf er mit dem nächsten zusammengehen.

## 6. Doku, die diese Runde erzeugt

Im ersten Branch (`fix/onboarding-schritt-2`), zusammen mit dieser Spec:

- `docs/TODO.md`, neue Einträge, je zwei bis drei Sätze:
  - Copy für den abgelaufenen Einladungslink: Hinweis, den Partner um einen neuen Link zu bitten (Nr. 3).
    Roadmap: Titel unter Schritt 14.
  - Copy für die Bestätigung „Konto löschen", wenn das letzte Mitglied geht: Die Familie wird mitgelöscht
    (Nr. 4). Roadmap: Titel unter Schritt 20.
  - Das Handoff-Bundle mischt Laktose unter die Allergien (Nr. 5). Roadmap: Titel unter Schritt 15.
- `docs/TODO.md`: der Eintrag zu Nr. 6 fällt weg, sobald der ADR geschrieben ist.
- `docs/roadmap.md`: Schritt 12 entfällt.

Jeder andere TODO-Eintrag fällt im Commit, der ihn löst.

## 7. Dem Bauenden überlassen

- Nr. 1: wo die Prüfung im Ablauf sitzt (in `showConflict` vor dem Dialog oder davor), solange optimistische
  Anzeige und Rückfall dasselbe zeigen wie heute bei einem gelöschten Termin.
- Nr. 2: wie Schritt 2 den Bearbeiten-Modus vom Anlegen trennt; ob die beiden Schreibwege (Familie, Elternteil)
  einzeln oder als ein RPC laufen.
- Nr. 4: die Form des Triggers (`after delete`, `security definer`, weil `families` keine Delete-Policy hat) und
  wie er zwei gleichzeitig gehende letzte Mitglieder sicher behandelt.
- Nr. 5: Begriffsliste und Faltung, gebaut auf `classify.ts`, `terms.ts` und `fold.ts`; die Form des Urteils.
- Nr. 7: wie `applyEditScope` den nächsten Regel-Termin findet; wie optimistische Anzeige, Konflikt-Dialog und
  Schreibpfad dieselben Werte lesen.
- Nr. 8: wo die App beim Kaltstart auf die gespeicherte Wahl wartet.
