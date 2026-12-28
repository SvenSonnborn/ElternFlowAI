# Roadmap — Schritt für Schritt durch `docs/TODO.md`

Diese Datei ordnet die offenen Einträge aus [docs/TODO.md](./TODO.md) in nummerierte Schritte. Sie
ersetzt `TODO.md` nicht — dort steht **was** offen ist und **warum** es vertagt wurde, hier steht
**wann** es drankommt und **woran es hängt**. Ein Eintrag erscheint hier nur mit seinem Titel,
gruppiert nach dem Abschnitt, unter dem er in `TODO.md` steht.

Jeder offene Eintrag gehört zu genau einem Schritt oder steht unter
[Geparkt](#geparkt--wartet-auf-ein-signal) bzw. [Beobachten](#beobachten). Die Schritte laufen der
Reihe nach. Ordnungsprinzip: **Korrektheit zuerst.** Erst hört stiller Datenverlust auf, dann folgen
Werkzeug und Komfort, der Designer-Durchgang, die großen Migrationen und zuletzt, was an Anbietern
hängt. Blockierte Schritte stehen mit in der Liste; ihre Zeile **Vorher nötig** sagt, was wir
entscheiden oder besorgen müssen, um sie zu entblocken.

## Legende

| Marker           | Bedeutung                                                                                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🎨               | Braucht eine Design-Entscheidung. Tokens und Pattern-Docs sind off-limits (CLAUDE.md Non-negotiable 1), das Copy-Deck ist frei. Der Code-Teil kann trotzdem vorbereitet werden. |
| 🔒               | Extern blockiert: Anbieter, Domain, Konto oder Geld.                                                                                                                            |
| **Vorher nötig** | Was entschieden oder bereitgestellt sein muss, bevor der Schritt beginnt. Fehlt die Zeile, kann er sofort losgehen.                                                             |
| **S / M / L**    | Aufwand: S = ein Commit, M = eine Iteration mit Testlauf, L = eigene Iteration mit Spec, Migration oder Zwei-Client-Durchgang.                                                  |

---

## Die Schritte auf einen Blick

| Schritt                                                                               | Aufwand | Vorher nötig                                            |
| ------------------------------------------------------------------------------------- | ------- | ------------------------------------------------------- |
| [16. Kalender: Zeitzone und Reste](#16-kalender-zeitzone-und-reste) 🎨                | S–M     | gemeinsamer Durchgang                                   |
| [17. Dashboard-Design](#17-dashboard-design) 🎨                                       | M       | gemeinsamer Durchgang                                   |
| [18. Familie, Einstellungen, Aufgaben](#18-familie-einstellungen-aufgaben) 🎨         | M       | gemeinsamer Durchgang, Zielscreens für Coming-soon-Rows |
| [19. Undo und Toast](#19-undo-und-toast) 🎨                                           | M       | gemeinsamer Durchgang                                   |
| [20. Konto und Einladungen](#20-konto-und-einladungen) 🎨 🔒                          | L       | Account-Screen, Mail-Zustellweg                         |
| [21. Essen-Ausbau](#21-essen-ausbau) 🎨                                               | L       | Patterns für Einkauf, Kochen, Favoriten, Portionen      |
| [22. Icons auf `@react-native-vector-icons`](#22-icons-auf-react-native-vector-icons) | M       | —                                                       |
| [23. Tailwind v4](#23-tailwind-v4)                                                    | L       | NativeWind-Unterstützung prüfen                         |
| [24. `AuthGate` auf `Stack.Protected`](#24-authgate-auf-stackprotected)               | L       | —                                                       |
| [25. `rrule` ablösen](#25-rrule-ablösen)                                              | L       | Ersatz wählen                                           |
| [26. Release-Grundlage](#26-release-grundlage) 🔒                                     | L       | Apple- und Google-Konto, Bundle-ID, Signing             |
| [27. Universal Links für Einladungen](#27-universal-links-für-einladungen) 🔒         | M       | eigene Domain, Schritt 26                               |
| [28. Erinnerungen](#28-erinnerungen) 🔒                                               | L       | Schritt 26, Firebase-Projekt                            |
| [29. Sprachassistent](#29-sprachassistent) 🔒                                         | L       | STT- und LLM-Anbieter, Kosten, Datenschutz              |
| [30. Rezepte über gustar.io](#30-rezepte-über-gustario) 🔒                            | L       | API-Zugang                                              |
| [31. Abos](#31-abos) 🔒                                                               | L       | Preismodell, Store-Abo oder Stripe                      |
| [32. Social Logins](#32-social-logins) 🔒                                             | M       | Schritt 26, Google-OAuth-Client                         |

---

## Designer-Durchgang

🎨 Hier hängt alles am Handoff-Bundle.

**Entschieden am 2026-12-23:** Diese Phase machen Sven und Claude zusammen, einheitlich mit der aktuellen
App. `patterns/*.md` bleiben gesperrt, bis Sven einen Schritt dafür freigibt. `docs/COPY.md` ist seit
2026-12-25 dauerhaft frei ([ADR-081](./decision-log.md)).

### 16. Kalender: Zeitzone und Reste

**S–M** · Der Design-Durchgang ([ADR-084 bis ADR-086](./decision-log.md)), die Wahl „Hier / Zuhause“
([ADR-090](./decision-log.md)) und die Breite der Tageszellen ([ADR-091](./decision-log.md)) sind
fertig; die Grenzen der Wahl stehen unter „Geparkt“. Übrig ist ein Punkt, der eine Technikfrage ist.

- [Weitere](./TODO.md#weitere-out-of-scope-items)
  - Auf Android folgt die Datumsauswahl dem Gerät, nicht der App

### 17. Dashboard-Design

**M** · Fehler- und Leerzustände, die heute gar nichts rendern.

- [Dashboard](./TODO.md#dashboard)
  - „Rezept öffnen“ ist im Dunkelmodus weiß auf weiß
  - Die Leer-Karte des Heros benennt die Mahlzeit nicht
  - Ein geplanter Eintrag ohne sichtbares Rezept liest sich auch im Hero als „nichts geplant“
  - Fehlgeschlagene Meal-Query bleibt stumm
  - Die Copy der Prep-Karte gehört gegengelesen
  - Auch die Prep-Karte schweigt bei Fehlern
  - Der Familienname ist weiter Sample-Data
  - Die Avatar-Reihe filtert nichts (Filter-Teil; der Long-Press folgt in Schritt 29)
  - Fehlgeschlagene Event-Query bleibt stumm
- [Essen](./TODO.md#essen--meal-planner-daten-layer-v1)
  - Ein geplanter Eintrag ohne sichtbares Rezept liest sich als „nichts geplant“
- [Aufgaben](./TODO.md#aufgaben--tasks-daten-layer-v1)
  - Kein Einstieg ins Anlegen vom Dashboard
- [Weitere](./TODO.md#weitere-out-of-scope-items)
  - Der eigene Innenabstand mancher Karten wirkt nicht
  - Auf Android schneiden Knöpfe Unterlängen ab

### 18. Familie, Einstellungen, Aufgaben

**M** · Kleinere Copy- und Designfragen aus drei Tabs.

**Vorher nötig:** Zielscreens für Datenschutz, Verknüpfte Apps und Hilfe & Support. Den Inhalt der
Datenschutz-Seite liefert kein Designer.

- [Auth / Onboarding](./TODO.md#auth--onboarding)
  - Ein abgelaufener Bestätigungs-Link bleibt stumm
  - Schritt 2 warnt nach einem Neustart nicht mehr vor dem Gründen
  - Ein Passwort darf kürzer sein als die versprochenen acht Zeichen
  - Die Fehlerbox im Login heißt immer „E-Mail oder Passwort falsch“
  - Schritt 5 zeigt Allergien als Schlüssel
  - „Falsche E-Mail? Zurück“ führt zum Login statt zum Formular
  - Das E-Mail-Feld beim Zurücksetzen schreibt groß und korrigiert
  - Wer das Teilen-Blatt auf iOS schließt, landet trotzdem in Schritt 4
  - Zwei Texte im Onboarding passen nicht zum Screen
- [Familie](./TODO.md#familie--child-profile-live-daten-v1)
  - Das Kürzel der Eltern passt nicht in jeden Avatar
  - Zwei Zähltexte kennen keine Einzahl
  - „+ Andere“-Custom-Allergen
- [Essen](./TODO.md#essen--meal-planner-daten-layer-v1)
  - Kein Freitext-Allergen (zusammen mit „+ Andere“)
  - Der Laktose-Hinweis hat keine Oberfläche
  - Eltern können ihre Allergien nicht eintragen
- [Einstellungen](./TODO.md#einstellungen-phase-1)
  - Logout-Confirm hat keinen Body-Text
  - Coming-soon-Rows ohne Ziel (ohne den Sprachassistenten, der folgt in Schritt 29)
- [Aufgaben](./TODO.md#aufgaben--tasks-daten-layer-v1)
  - `hw.due` zeigt ein nacktes Datum, der Mock zeigte relative Wörter
  - Für „du gehörst nicht mehr zur Familie" fehlt ein eigener Text
- [Weitere](./TODO.md#weitere-out-of-scope-items)
  - Mehrere Screens zeigen ihre Fehlerbox ohne Ansage
  - Der Knopf „Aufgabe per Sprache“ sieht bedienbar aus und tut nichts
  - Scheitert nur das Nachladen, verdeckt die Fehlerkarte schon geladene Daten
  - Terminzeilen nennen im Screenreader die Person nicht, und Titel sind keine Überschriften
  - Tag-Pillen im Kinderprofil sagen nicht an, dass ein Tipp das Tag entfernt
  - Die Spur eines ausgeschalteten Schalters ist im dunklen Design kaum sichtbar
  - Der Fokusrahmen der letzten Option in der Wiederholungsauswahl wird unten abgeschnitten
  - Die Tab-Leiste kürzt ihre Labels bei großer Systemschrift
  - Knöpfe schneiden ihre Beschriftung bei sehr großer Systemschrift ab
  - Weiße Schrift auf Türkis, Orange und in Avataren hat zu wenig Kontrast
  - Im dunklen Design haben Platzhalter und „Überfällig“ zu wenig Kontrast

### 19. Undo und Toast

**M** · Die offenen Fragen am Undo-Toast, sein Schatten im dunklen Design und die Benennung der Radien.

- [Undo-Delete](./TODO.md#undo-delete-siehe-adr-026)
  - Das Undo-Fenster ist nicht verlängerbar
  - Das ✕ am Undo-Toast schließt, ohne rückgängig zu machen und ohne vorzeitig zu committen
  - Der Undo-Toast verschwindet beim Ablauf abrupt, ohne Ausblenden
- [Toast](./TODO.md#toast)
  - Die Design-Prototyp-CSS und die Token-Skala benennen dieselben Radien verschieden
  - Der Schatten des Toasts ist im dunklen Design auf iOS kaum zu sehen

### 20. Konto und Einladungen

**L** · 🔒 zusätzlich zum Designer.

**Vorher nötig:** ein Design für den Account-Screen (eigene Route oder `/parent/[id]`, mit Abo und
„Konto löschen"?) und ein Zustellweg für Mails — ein SMTP-Anbieter für Supabase Auth oder eine Edge
Function.

- [Einstellungen](./TODO.md#einstellungen-phase-1)
  - Account-Detail-Route hinter der Profil-Card
- [Familie](./TODO.md#familie--child-profile-live-daten-v1)
  - E-Mail-Adresse ist nirgends änderbar
  - Einladungen sind nicht adressiert
  - „Konto löschen“ warnt das letzte Mitglied nicht, dass die Familie mitgeht
  - Austritt und „Konto löschen“ wiederholen nach 40P01 nicht

### 21. Essen-Ausbau

**L** · Neue Funktionen statt Korrekturen, deshalb nach allem anderen im Essen-Tab.

**Vorher nötig:** Patterns für Einkaufsliste (`/meals/shopping`), Kochmodus, Favoriten sowie
Portionen und Notizen.

- [Essen](./TODO.md#essen--meal-planner-daten-layer-v1)
  - Portionen und Notizen pro Eintrag fehlen
  - Kein Favorisieren von Rezepten
  - Fußzeilen-Buttons sind unverdrahtet
  - Die Karte „Einkaufsliste“ im Essen-Tab zeigt jeder Familie „23 Zutaten“

---

## Block 10 — Große Migrationen

Kein Zeitdruck, je eine eigene Iteration. Der Block heißt weiter so, weil
[ADR-057](./decision-log.md) auf ihn verweist.

### 22. Icons auf `@react-native-vector-icons`

**M** · Kein Breaking Change, deshalb die erste der Migrationen.

- [Weitere](./TODO.md#weitere-out-of-scope-items)
  - `@expo/vector-icons` → scoped `@react-native-vector-icons/*`

### 23. Tailwind v4

**L** · Trifft das Theming-Fundament und damit jeden Screen.

**Vorher nötig:** prüfen, ob eine stabile NativeWind-Version Tailwind v4 trägt. Wenn nicht, wartet
der Schritt darauf.

- [Weitere](./TODO.md#weitere-out-of-scope-items)
  - Tailwind v3 → v4

### 24. `AuthGate` auf `Stack.Protected`

**L** · Jeder Login- und Abmeldepfad ist betroffen; Sichtprüfung auf iOS und Android ist Pflicht.

- [Auth / Onboarding](./TODO.md#auth--onboarding)
  - `AuthGate` folgt nicht Expos Auth-Muster
  - Unbekannte einteilige Adressen zeigen Onboarding-Schritt 2 statt der 404-Seite

### 25. `rrule` ablösen

**L** · Der Schreibpfad ist seit [ADR-058](./decision-log.md#adr-058--kalender-stille-fehler-im-schreibpfad-laden-über-events_in_range-regel-occurrence-als-anker-2026-11-24) frei von bekannten stillen Fehlern, der Tausch kann also darauf aufsetzen.

**Vorher nötig:** Ersatz wählen — eigene Berechnung oder eine gepflegte Bibliothek. Ich bereite den
Vergleich vor, wir entscheiden zusammen.

- [Renovate](./TODO.md#renovate--dependencies-siehe-adr-013)
  - `rrule` wird nicht mehr gepflegt

---

## Extern blockiert — entblocken wir zusammen

🔒 Diese Schritte hängen an Konten, Anbietern oder Geld. Unter **Vorher nötig** steht, was du
besorgen oder entscheiden musst; den Rest übernehme ich. Der Sammeleintrag **„gustar.io Worker +
Stripe + Expo Notifications"** ([Weitere](./TODO.md#weitere-out-of-scope-items)) fällt weg, sobald
die Schritte 28, 30 und 31 erledigt sind.

### 26. Release-Grundlage

**L** · Voraussetzung für die Schritte 27, 28 und 32.

**Vorher nötig:**

- Mitgliedschaft im Apple Developer Program und ein Konto in der Google Play Console
- Bundle-ID und Package-Name festlegen
- Signing von EAS verwalten lassen oder selbst halten (der EAS-Account `sf-sven` existiert)

- [Weitere](./TODO.md#weitere-out-of-scope-items)
  - EAS für Release, Signing und Store-Auslieferung
  - `app.json` heißt noch „Eltern Flow AI"
  - `eas build --local` als gemeinsame Build-Definition (erst, wenn `eas.json` steht)
- [Einstellungen](./TODO.md#einstellungen-phase-1)
  - Build-Nummer fehlt
- [Auth / Onboarding](./TODO.md#auth--onboarding)
  - AGB und Datenschutzerklärung sind bei der Registrierung nicht verlinkt

### 27. Universal Links für Einladungen

**M** · Erst dann lassen sich Einladungen aus WhatsApp und Mail-Clients antippen.

**Vorher nötig:** eine eigene Domain mit Hosting für `/.well-known/` und Schritt 26 (Team-ID und
Signing-Fingerprint stehen in den Dateien dort).

- [Auth / Onboarding](./TODO.md#auth--onboarding)
  - Invite-Link ist ein Custom Scheme ohne Web-Fallback

### 28. Erinnerungen

**L** · Expo Notifications, Issue [#25](https://github.com/SvenSonnborn/ElternFlowAI/issues/25).
Bringt die erste Edge Function samt pg_cron ins Repo.

**Vorher nötig:** Schritt 26 (der APNs-Key kommt aus dem Apple-Konto) und ein Firebase-Projekt für
FCM.

- [Calendar](./TODO.md#calendar-v1--siehe-adr-008)
  - Reminder-Rows werden noch nicht zugestellt
- [Aufgaben](./TODO.md#aufgaben--tasks-daten-layer-v1)
  - Task-Zeilen haben keine Erinnerungs-Aktion mehr
- [Einstellungen](./TODO.md#einstellungen-phase-1)
  - Mitteilungen zeigen keinen echten Status

### 29. Sprachassistent

**L** · Issue [#23](https://github.com/SvenSonnborn/ElternFlowAI/issues/23), der größte einzelne
Block: das Voice-Overlay nach [patterns/settings-voice.md](../patterns/settings-voice.md). Heute
öffnet der FAB einen Platzhalter.

**Vorher nötig:** STT- und LLM-Anbieter wählen, ein Kostenrahmen und die Datenschutzfrage
(Auftragsverarbeitung, Daten von Kindern).

- [Calendar](./TODO.md#calendar-v1--siehe-adr-008)
  - Voice-Add-Flow
- [Familie](./TODO.md#familie--child-profile-live-daten-v1)
  - Voice-Add im Child-Profile
  - Likes/Dislikes ohne AI-Vorschläge
- [Einstellungen](./TODO.md#einstellungen-phase-1)
  - Coming-soon-Rows ohne Ziel (Sprachassistent-Teil)
- [Dashboard](./TODO.md#dashboard)
  - Die Prep-Karte ist eine Liste, keine Vorbereitung
  - Die Avatar-Reihe filtert nichts (Long-Press-Teil)
  - Die leere Hero-Karte hat keinen Voice-Einstieg

### 30. Rezepte über gustar.io

**L** · Issues [#24](https://github.com/SvenSonnborn/ElternFlowAI/issues/24) und
[#88](https://github.com/SvenSonnborn/ElternFlowAI/issues/88). Erst mit echtem Korpus lassen sich die
Allergen-Begriffe nachschärfen.

**Vorher nötig:** API-Zugang zu gustar.io.

- [Essen](./TODO.md#essen--meal-planner-daten-layer-v1)
  - Nur sechs Seed-Rezepte, alle ohne Bild
  - Die Rezept-Detailansicht hat keine Nährwerte
  - Die Klassifizierungs-Edge-Function fehlt weiterhin
  - Die Begriffslisten sind ein Startkorpus
  - Der Meal-Picker aus V2/V3 fehlt weiterhin
  - 🎨 `diet_tags` werden roh angezeigt
- [Toast](./TODO.md#toast)
  - 🎨 `solid` ist nicht gebaut (sein Anlass ist der Allergie-Konflikt im Essensplaner)

### 31. Abos

**L** · Issue [#26](https://github.com/SvenSonnborn/ElternFlowAI/issues/26). In `TODO.md` steht dazu
nur der Sammeleintrag.

**Vorher nötig:** ein Preismodell und die Entscheidung zwischen Abo über die Stores (In-App-Kauf) und
Stripe, danach das passende Konto.

### 32. Social Logins

**M** · Issue [#27](https://github.com/SvenSonnborn/ElternFlowAI/issues/27). In `TODO.md` steht dazu
kein Eintrag.

**Vorher nötig:** das Apple-Konto aus Schritt 26 (Sign in with Apple) und ein Google-OAuth-Client.

---

## Geparkt — wartet auf ein Signal

Diese Einträge sind **absichtlich** offen. Sie jetzt zu erledigen hieße, ohne den nächsten
Datenpunkt zu raten; die rechte Spalte nennt das Signal.

| Eintrag                                                                                                                                                             | Wird fällig, wenn …                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Vereinigung der beiden Occurrence-Overlays** ([Optimistic UI](./TODO.md#calendar-optimistic-ui-siehe-adr-027))                                                    | ein **drittes** Overlay dazukommt                                                                                                                                                                         |
| **`TaskCreateScreen` und `TaskEditScreen` teilen sich weiterhin Kopfzeile und Shell** ([Aufgaben](./TODO.md#aufgaben--tasks-daten-layer-v1))                        | ein **dritter** Task-Screen dazukommt (ADR-010 Decision 4 nimmt die ~30 identischen Zeilen bewusst in Kauf)                                                                                               |
| **`subscribeToFamilyChanges` entsorgt Altkanäle ohne Zustandsprüfung** ([Realtime](./TODO.md#realtime-siehe-adr-030))                                               | ein **zweiter** Abonnent desselben Topics existiert — an dem sich die richtige Verengung entscheiden lässt. Die Falle ist nicht hypothetisch: genau sie hat den Debug-Screen auf den Ringpuffer umgebaut. |
| **`useTasksSections` hat keinen Aufrufer mehr** ([Aufgaben](./TODO.md#aufgaben--tasks-daten-layer-v1))                                                              | **gar nicht** — bleibt absichtlich. Der Eintrag steht da, damit der Hook bei der nächsten Aufräumrunde nicht als Löschkandidat wirkt.                                                                     |
| **Reminder gelten für die ganze Serie, nicht pro Termin** ([Calendar](./TODO.md#calendar-v1--siehe-adr-008))                                                        | Pro-Occurrence-Erinnerungen real gebraucht werden (Schema-Erweiterung)                                                                                                                                    |
| **Recurrence-Editor bleibt für nicht-darstellbare Regeln verborgen** ([Calendar](./TODO.md#calendar-v1--siehe-adr-008))                                             | Regeln aus einem iCal-Import oder echten RRULE-Editor stammen — beides existiert nicht                                                                                                                    |
| **Wiederholung lässt sich nicht „ab hier“ ändern** ([Calendar](./TODO.md#calendar-v1--siehe-adr-008))                                                               | es ein Nutzersignal gibt; ohne das ist es Spekulation                                                                                                                                                     |
| **Balken-Budget im Monatsraster ist zwei pro Tag** ([Calendar](./TODO.md#calendar-v1--siehe-adr-008))                                                               | drei parallele Spannen real vorkommen                                                                                                                                                                     |
| **Deep-Links von vor diesem PR können auf die falsche Occurrence schreiben, nicht nur eine andere anzeigen** ([Calendar](./TODO.md#calendar-v1--siehe-adr-008))     | **gar nicht** — kein Fix vorgesehen. Der Eintrag hält fest, dass die Prämisse „nur ein falsches Ziel" nicht mehr uneingeschränkt gilt.                                                                    |
| **Nach „dieser und folgende“ zeigt die Anzeige spätere Exceptions weiter an** ([Calendar](./TODO.md#calendar-v1--siehe-adr-008))                                    | der Nachlauf bis zur Serverprojektion real auffällt                                                                                                                                                       |
| **Der Konflikt-Dialog verschweigt, was an einer Regeländerung hängt** ([Calendar](./TODO.md#calendar-v1--siehe-adr-008))                                            | zwei Personen dieselbe Serie real gleichzeitig umbauen; braucht ein Zusammenführen beider Fassungen oder eine Version für die ganze Serie                                                                 |
| **Fällt der bearbeitete Termin aus der fremden Serie, verschweigt der Konflikt-Dialog andere fremde Änderungen** ([Calendar](./TODO.md#calendar-v1--siehe-adr-008)) | dasselbe Signal                                                                                                                                                                                           |
| **Verschiebt man den ersten Termin einer Serie nach hinten, zählt niemand die Einzeländerungen davor** ([Calendar](./TODO.md#calendar-v1--siehe-adr-008))           | die Zahl im Warnsatz jemanden real täuscht                                                                                                                                                                |
| **Die Zone eines bestehenden Termins lässt sich nicht ändern** ([Calendar](./TODO.md#calendar-v1--siehe-adr-008))                                                   | jemand einen ganztägigen Termin oder eine Serie real in der falschen Zone hat                                                                                                                             |
| **„Zuhause“ ist fest Berlin** ([Calendar](./TODO.md#calendar-v1--siehe-adr-008))                                                                                    | eine Familie außerhalb der deutschen Zeit die App nutzt                                                                                                                                                   |
| **Eine Uhrzeit, die es am Urlaubsort nicht gibt, geht auch unter „Zuhause“ nicht** ([Calendar](./TODO.md#calendar-v1--siehe-adr-008))                               | jemand real darauf stößt                                                                                                                                                                                  |
| **Die Kollisionswarnung einer Serie prüft nur drei Monate und rechnet immer wie „Alle Termine“** ([Weitere](./TODO.md#weitere-out-of-scope-items))                  | jemand eine spätere Kollision real übersieht                                                                                                                                                              |
| **Toasts liegen hinter nativen Modal-Screens** ([Toast](./TODO.md#toast))                                                                                           | ein Sheet einen Toast zeigen will, solange es offen ist                                                                                                                                                   |
| **Erledigte Tasks sind nur 7 Tage weit sichtbar** ([Aufgaben](./TODO.md#aufgaben--tasks-daten-layer-v1))                                                            | ein Verlauf-/Archiv-Screen entsteht (braucht eigene paginierte Query)                                                                                                                                     |
| **`useCreateTask` ist nicht optimistisch** ([Aufgaben](./TODO.md#aufgaben--tasks-daten-layer-v1))                                                                   | ein Screen die Latenz beim Anlegen spürbar macht                                                                                                                                                          |
| **Ein verlorenes Broadcast ist stumm** ([Realtime](./TODO.md#realtime-siehe-adr-030))                                                                               | es serverseitige Beobachtbarkeit gibt (Alert auf die `WARNING`-Logzeile) oder einen Client-Heartbeat                                                                                                      |
| **Der Debug-Screen steht nicht in `docs/COPY.md`** ([Realtime](./TODO.md#realtime-siehe-adr-030))                                                                   | sein `__DEV__`-Guard fällt und der Screen ausgeliefert wird                                                                                                                                               |
| **`expo-sdk-sync.yml` führt Paketcode im Job mit Schreib-Token aus** ([Renovate](./TODO.md#renovate--dependencies-siehe-adr-013))                                   | der nächste Expo-SDK-Sprung ansteht — dann läuft der Sync mit `--minimum-release-age 0`                                                                                                                   |
| **Auf Android verwerfen Wischen und Scrim-Tipp Formular-Sheets ohne Rückfrage** ([Weitere](./TODO.md#weitere-out-of-scope-items))                                   | der Stack von expo-router `preventNativeDismiss` unter Android unterstützt                                                                                                                                |

---

## Beobachten

Keine Arbeit, solange der Auslöser nicht eintritt.

- **Type-aware Lint in CI ohne Expo-Typen** ([Weitere](./TODO.md#weitere-out-of-scope-items)) —
  sobald CI-Lint und lokaler Lint auseinanderlaufen
- **`dependency-review.yml` und Renovates `vulnerabilityAlerts` überlappen im Zweck**
  ([Renovate](./TODO.md#renovate--dependencies-siehe-adr-013)) — nach einigen Monaten Betrieb
  vergleichen
- **Die Git-Hooks laufen im Sync-Workflow mit**
  ([Renovate](./TODO.md#renovate--dependencies-siehe-adr-013)) — sobald jemand den Pre-Push-Hook
  wieder aktiviert
- **Der Performance-Advisor meldet nie benutzte Indizes**
  ([Weitere](./TODO.md#weitere-out-of-scope-items)) — sobald echte Last da ist
- **Das Lade-Prädikat lädt jeden vergangenen Einzeltermin der Familie**
  ([Calendar](./TODO.md#calendar-v1--siehe-adr-008)) — sobald eine Familie so viele vergangene
  Einzeltermine hat, dass ein Fensterwechsel spürbar langsam wird
- **Regel 3 muss bei jedem SDK-Sprung gegen `relatedPackages` abgeglichen werden**
  ([Renovate](./TODO.md#renovate--dependencies-siehe-adr-013)) — bei jedem SDK-Sprung
- **`enable_signup` ist in der Supabase-Konfiguration veraltet**
  ([Weitere](./TODO.md#weitere-out-of-scope-items)) — sobald die Supabase-CLI 4 ansteht

---

## Pflege dieser Datei

- **`TODO.md` bleibt der Backlog.** Erledigtes wird dort **gelöscht** (CLAUDE.md → „Out-of-scope
  TODOs"), nicht abgehakt. Hier verschwindet ein erledigter Eintrag ebenso, ein leerer Schritt ganz;
  die übrigen Schritte behalten ihre Nummer.
- **Neue Funde** gehen nach `TODO.md` und stehen hier höchstens als Titel im passenden Schritt. Der
  Text eines Eintrags lebt nur an einer Stelle (CLAUDE.md → „Wo was steht").
- **Keine Links auf Schritt-Anker** aus ADRs, Specs oder Plänen — sie verschwinden mit dem Schritt.
  Einzige Ausnahme ist die Überschrift von Block 10.
- **Alte Nummern.** ADRs, Specs und Pläne bis 2026-11-18 nennen Blöcke und Punkte der vorigen
  Fassung (Block 1–9, 1.3, 8.3 …). Die Schritte hier sind neu nummeriert und entsprechen ihnen nicht;
  was ein alter Block umgesetzt hat, steht im ADR, der ihn nennt.
- **Verschiebt sich die Reihenfolge**, gehört der Grund in den Schritt — diese Datei ist eine
  Begründung, keine Liste.
