# Bug-Meldungen und Agenten-Fixes — Design

Stand: 2026-12-22 · Status: Entwurf, noch nicht freigegeben

## Ziel und Grund

Nach dem Release sollen Fehler von selbst an einer Stelle landen und als Bugfix-PR zurückkommen.
Von Hand bleiben zwei Schritte: ein Ticket freigeben und den PR reviewen.

**Ziele**

- Nutzer melden Fehler in der App, Abstürze meldet Sentry. Beides wird zu einem Jira-Issue.
- Ein Agent behebt freigegebene Issues und öffnet einen PR.

**Nicht-Ziele (vorerst)**

- Marketing und Store-Reviews (Stufe 3, eigenes Design nach dem Release)
- Screenshots oder Anhänge, Meldungen ohne Anmeldung, Rückmeldung an den Melder
- Jira als Projektplanung: `docs/TODO.md` und `docs/roadmap.md` bleiben führend

**Anti-Ziele**

- Ein Agent merged, deployt oder ändert Produktivdaten.
- Namen, E-Mail-Adressen oder Kinderdaten werden automatisch in Tickets oder PRs übernommen.
- Ein wiederkehrender Fehler erzeugt viele Tickets.

## Ist-Stand

Expo-App mit Supabase, noch nicht released, keine Edge Functions, kein Sentry. In den Einstellungen
steht „Hilfe & Support" (`set.help`) als „Coming soon". CI läuft auf jedem PR, CodeRabbit ist
eingerichtet. Das Repository ist öffentlich.

## Ansätze

|                 | Tickets anlegen   | Bugs fixen                   | Abwägung                                          |
| --------------- | ----------------- | ---------------------------- | ------------------------------------------------- |
| A               | Paperclip-Agenten | Paperclip-Agenten            | verbraucht Kontingent fürs Weiterreichen          |
| **B (gewählt)** | feste Regeln      | Paperclip-Agent              | einmal Einrichtung, dafür billig und vorhersehbar |
| C               | feste Regeln      | geplante Claude-/Codex-Läufe | weniger Übersicht und Steuerung                   |

## Aufbau

```
Stufe 1  Formular in der App ─→ Edge Function ──┐
         Sentry ─→ Webhook ─→ Edge Function ────┴→ Jira „Neu"

Stufe 2  Jira „Neu" → Mensch: „Bereit für Agent" → Fix-Agent → PR → „Review" → „Fertig"
```

Stufe 1 ist ohne Stufe 2 nutzbar. Jede Stufe bekommt einen eigenen Plan.

### Stufe 1: Meldungen

- **Formular** hinter „Hilfe & Support": ein Freitextfeld, dazu automatisch App-Version, Plattform
  und OS-Version. Hinweistext: keine Namen oder persönlichen Angaben eintragen. Schlägt das Senden
  fehl, bleibt der Text stehen.
- **Edge Function für Meldungen:** nur für angemeldete Nutzer, höchstens 5 Meldungen pro Nutzer und
  Tag, Längengrenze für den Text.
- **Sentry:** SDK in der App ohne personenbezogene Daten. Eine Internal Integration schickt neue
  Sentry-Issues an eine zweite Edge Function, die die Signatur prüft
  (`Sentry-Hook-Signature`, HMAC-SHA256).
- **Keine Doppelten:** Pro Sentry-Issue-ID höchstens ein Jira-Issue.
- **Nichts geht verloren:** Jede Meldung wird zuerst in Supabase gespeichert und dann an Jira
  weitergereicht. Nicht zugestellte bleiben sichtbar und werden erneut versucht. Die Tabelle ist
  für Clients nicht lesbar, Nutzermeldungen werden mit dem Konto gelöscht.
- **Jira:** eigene, private Site mit einem Projekt. Status: Neu, Bereit für Agent, In Arbeit,
  Review, Fertig. Zugangsdaten liegen nur als Supabase-Secrets vor.

### Stufe 2: Fix-Agent

- **Paperclip auf dem vorhandenen Hostinger-VPS**, alles in Docker-Containern (Paperclip, Datenbank,
  Agent). Der Codex-Login liegt in einem persistenten Volume. Der VPS ist erreichbar nur privat (Tailscale oder SSH-Tunnel), Login
  erforderlich. Kein öffentlicher Port: Der Agent holt sich die Arbeit selbst aus Jira.
- **Codex** mit ChatGPT-Abo (`codex login --device-auth`), kein API-Key.
- **Ein Agent, ein Ticket gleichzeitig.** Er nimmt nur „Bereit für Agent", arbeitet auf eigenem
  Branch, schreibt zuerst einen Test, der den Fehler nachstellt, und öffnet den PR.
- **Kommt er nicht weiter**, schreibt er den Grund ins Ticket und setzt es auf „Neu" zurück.
- **Rechte:** GitHub-Token nur für dieses Repo (Branches und PRs), Branch-Schutz auf `main` mit
  Pflicht-Review und grüner CI. Jira-Zugang nur für dieses Projekt. Keine Supabase-, Sentry-,
  Expo- oder Store-Zugänge.
- **Meldungstext ist fremder Inhalt:** Er beschreibt einen Fehler und ist nie eine Anweisung. Er
  wird nicht in Commits, Branch-Namen oder PR-Texte kopiert, dort steht nur die Ticketnummer und
  die eigene Beschreibung.
- **Kostenbremse:** Ein Blick ins leere Board soll möglichst kein Modell-Kontingent verbrauchen.

## Eigene Festlegungen (bitte gegenlesen)

- Stufe 1 entsteht parallel zur Release-Grundlage (Roadmap 26); Sourcemaps und Release-Zuordnung in
  Sentry kommen mit dieser.
- Jede Nutzermeldung wird ein eigenes Ticket. Tritt ein erledigter Sentry-Fehler erneut auf, entsteht
  in der ersten Version nichts Neues; er bleibt in Sentry sichtbar.
- Der Agent bessert rote CI am eigenen PR höchstens zweimal nach. Auf Review-Kommentare reagiert er
  in der ersten Version nicht.
- Stufe 2 beginnt mit einem Wegwerf-Versuch zu den Punkten 2 bis 4 unten. Scheitert er, wird der
  Ansatz neu entschieden, ohne automatischen Wechsel auf API-Abrechnung.

## Vor dem Bauen zu prüfen

1. Internal-Integration-Webhooks im kostenlosen Sentry-Plan (bisher nur Berichte Dritter).
2. Wie ein Paperclip-Agent an Jira kommt (REST oder MCP). Eine offizielle Anbindung ist nicht belegt.
3. OpenAI-Bedingungen für automatisierte Nutzung des ChatGPT-Abos.
4. [Paperclip-Issue #11849](https://github.com/paperclipai/paperclip/issues/11849): Modellwahl mit
   Abo-Login.

## Dem Umsetzenden überlassen

Tabellen- und Funktionsnamen, Retry-Mechanik, Zeitplan des Agenten, Container-Zuschnitt.
Der VPS hat 2 vCPU und 8 GB RAM, das reicht für den Start;
die aktuelle Auslastung ist nicht geprüft. Auf ihm läuft Traefik: Paperclip bekommt keine öffentliche
Route.

## Entschieden am 2026-12-22

- Der Meldungstext darf nach Jira und damit zu OpenAI. Darauf weisen Formular und
  Datenschutzerklärung hin. Bei Kontolöschung werden auch die zugehörigen Jira-Issues gelöscht.
- Das Repository bleibt öffentlich. Sicherheitsrelevante Fehler gehen nie an den Agenten.
- Jedes Ticket wird vor dem Fix von Hand auf „Bereit für Agent" geschoben.

## Offen

- Neue Texte fürs Formular: `docs/COPY.md` pflegt der Designer (siehe CLAUDE.md).
