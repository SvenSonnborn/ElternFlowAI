# Geräte-Runde iOS und Android — Design

Roadmap-Schritt 10. Kurzes Design, Stand 2026-12-04.

## Ziel und Warum

Sechs Einträge in `docs/TODO.md` sind nur offen, weil sie noch niemand auf einem nativen Gerät angesehen
hat. Nach dieser Runde ist jeder entweder **bestätigt** (Eintrag gelöscht), **repariert** (gelöscht)
oder trägt einen **Gerätebefund** und steht dort, wo er weitergeht (Schritt oder „Geparkt“).

Nebenprodukt: ein wiederholbarer Weg, native Debug-Builds gegen die lokale Supabase zu fahren, sodass
in Sichtläufen getippt und gespeichert werden darf.

## Nicht-Ziele und Anti-Ziel

- Die Android-Sheets werden nicht repariert. Auf dem klassischen Stack (`react-native-screens` 4.30)
  ist `preventNativeDismiss` unter Android ein No-op, und das Sheet bleibt immer ziehbar und
  versteckbar. Kein Umstieg auf den „gamma“-Stack, keine Vollbild-Formulare auf Android (das wäre eine
  Designfrage).
- Kein echtes Mithören von VoiceOver oder TalkBack. Der Simulator hat kein VoiceOver. Geprüft wird der
  Accessibility-Baum, also das, was der Screenreader vorliest.
- Keine Release-Builds, kein Maestro (das ist Schritt 11).
- **Anti-Ziel:** Die App spricht während der Runde unbemerkt mit live. Jeder Schreibvorgang landete
  dann in den echten Familiendaten.

## Ansätze (Datenquelle)

| Ansatz                                                                         | Abwägung                                                                                                               |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| A: Debug-Build gegen live, nur lesen                                           | Kein Aufbau, aber Toast und Rückfrage beim Wischen brauchen Schreibvorgänge oder ein ausgefülltes Formular. Verworfen. |
| **B: Debug-Build über einen zweiten Metro mit `EXPO_NO_DOTENV=1` gegen lokal** | **Gewählt.** Fast Refresh bleibt erhalten, die Seed-Konten erlauben alles. Braucht einen neuen Solo-Prozess.           |
| C: Release-Build mit fest eingebauten lokalen Werten                           | Sicher gegen live, aber jede Code-Änderung (Toast-Fix) kostet einen nativen Neubau. Verworfen.                         |

## Aufbau von B

- **Neuer Solo-Prozess `Metro (lokal)`** in `solo.yml`. Er liest `API_URL` und `PUBLISHABLE_KEY` aus
  `supabase status` und bricht ab, wenn der lokale Stack nicht läuft. Dann startet er Metro mit
  `EXPO_NO_DOTENV=1`, den beiden `EXPO_PUBLIC_SUPABASE_*` ausdrücklich gesetzt, eigenem `TMPDIR` und
  eigenem Port. Das ausdrückliche Setzen ist nötig, weil mise `.env.local` über `[env]` schon in die
  Prozessumgebung lädt. Gestartet wird er erst nach Svens Freigabe im Solo-UI.
- **Nachweis vor jeder Nutzung:** Das ausgelieferte Dev-Bundle wird per `curl` geholt. Es darf keine
  Projekt-URL `<ref>.supabase.co` enthalten und muss die lokale URL enthalten (dieselbe Prüfung wie bei
  `Web (lokal)`). Zweiter Beleg: Die Anmeldung mit `a@test.local` gelingt nur lokal.
- Der iOS-Simulator erreicht `127.0.0.1` direkt. Der Android-Emulator braucht `adb reverse` für
  Port 54321 und den Metro-Port.
- Die Debug-Builds zeigen auf den Port von `Metro (lokal)`. Greift das ohne Dev-Client nicht, wird
  Svens `Metro` für die Dauer der Runde gestoppt und `Metro (lokal)` auf 8081 gefahren.
- Der erste Android-Build läuft mit JDK 27, dem Standard auf dem Rechner (siehe unten). So prüft ein
  Build zwei Dinge.

## Die Prüfungen

| Eintrag                                 | Plattform     | Wie                                                                                                                                                                                                             | Erwartung                                                      |
| --------------------------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Toast ohne Schatten                     | iOS           | **Erst reparieren:** Der Schatten kommt auf eine View ohne `overflow: hidden`, das Abschneiden (runde Ecken der Akzent-Schiene) auf eine innere. Toast in hell und dunkel auslösen. Gegenprobe Android und Web. | Schatten sichtbar, Ecken sauber, Android und Web unverändert   |
| Statusleiste                            | iOS, Android  | Theme in den Einstellungen umschalten, oberen Rand fotografieren                                                                                                                                                | Symbole kippen mit dem Theme                                   |
| Ansagen von Tageszelle und Avatar       | iOS, Android  | iOS: `axe describe-ui`, Android: `uiautomator dump`                                                                                                                                                             | Gewählter Tag ist „ausgewählt“, Avatar trägt den Namen         |
| Slot-Leiste mit vier Tabs               | iOS, Android  | Essen-Tab auf iPhone SE (375 pt) und einem Android-Telefon, unter Android zusätzlich mit großer Systemschrift                                                                                                   | „Abendessen“ vollständig lesbar, nichts abgeschnitten          |
| Debug-Screen                            | iOS, Android  | `/debug/realtime`: iOS dunkel, Android hell und dunkel                                                                                                                                                          | Layout wie auf Web und iOS hell                                |
| Android-Sheets schließen ohne Rückfrage | Android       | Formular öffnen, etwas eintippen, wischen und auf den Scrim tippen. Gegenprobe mit der Zurück-Taste                                                                                                             | Wischen und Scrim schließen ohne Frage, die Zurück-Taste fragt |
| JDK-17-Pin                              | Android-Build | Build mit `JAVA_HOME` auf JDK 27                                                                                                                                                                                | —                                                              |

**Was ein Befund auslöst:**

- **Bestätigt:** Die Zeile in `docs/TODO.md` wird gelöscht, ihr Titel verschwindet aus der Roadmap.
- **Kleiner Fehler** (ein Commit, keine Designentscheidung): Er wird in diesem Branch mit Test
  repariert.
- **Größer oder 🎨:** Der TODO-Eintrag bekommt den Gerätebefund und landet im passenden
  Roadmap-Schritt.
- **Android-Sheets:** Der Eintrag bekommt „am Gerät bestätigt“ und wandert unter „Geparkt“. Das
  Signal dafür: Der Stack von expo-router unterstützt `preventNativeDismiss` unter Android.
- **JDK (meine Entscheidung, korrigierbar):** Der Pin bleibt auf 17, egal wie der Build ausgeht. 17 ist
  das Referenz-JDK von React Native, und `native-build.yml` liest `mise.toml`. Der Kommentar in
  `mise.toml` und der Satz in `CLAUDE.md` werden an das Ergebnis angepasst, der TODO-Eintrag wird
  gelöscht.

## Belege

Screenshots und Baum-Dumps landen im Scratchpad der Sitzung, nicht im Repo. Die Nachweise für den Fix
(Rot vor Grün, `bun run test:rn`, `typecheck`, `lint`) laufen über Bash mit Exit-Code.

## Dem Builder überlassen

- Die Details des Toast-Fixes, etwa ob die Schatten-View einen Hintergrund trägt
- Die Port-Mechanik
- Welche Geräte genau, außer dem iPhone SE
- Die Reihenfolge der Prüfungen

## Doku am Ende des Branches

- **ADR:** Nativer Dev-Server gegen lokal per `EXPO_NO_DOTENV`, die Android-Sheets geparkt, der
  JDK-Befund.
- **Weitere Dateien:** `supabase/SETUP.md` §7 (die Regel „nur als Produktions-Export“ gilt weiter für
  Web), `docs/TODO.md`, `docs/roadmap.md`, `mise.toml` und `CLAUDE.md` für den JDK.
- **Ungetrackt:** `CLAUDE.local.md` und `solo.yml`.
