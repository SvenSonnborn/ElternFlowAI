/**
 * Umrechnung zwischen **Instant** (einem Zeitpunkt) und **Wandzeit** (dem, was
 * eine Uhr in einer bestimmten Zone zeigt).
 *
 * Die Wandzeit wird als „floating" `Date` dargestellt: ihre Komponenten stehen
 * in den **UTC**-Feldern. `2026-07-01T12:00:00.000Z` heißt hier also „12:00
 * Wandzeit", nicht „12:00 UTC". Das klingt schief, ist aber genau die Form, in
 * der `rrule` rechnen soll: die Bibliothek liest `dtstart` mit UTC-Gettern und
 * rechnet absolut — auf Wandzeit angewandt ist das DST-frei, und „18:00" bleibt
 * über eine Umstellung hinweg stehen (ADR-033).
 *
 * Warum nicht `rrule`s `tzid`: `rrule@2.8.1` rechnet in `dateInTimeZone`
 * `targetOffset − localOffset` und ist damit nur korrekt, wenn die
 * Prozess-Zeitzone UTC ist. Eine React-Native-App läuft in der Gerätezone, dort
 * ist die Option ein No-op. Nachgemessen in Spec §1.1.
 */

/**
 * Ein `Intl.DateTimeFormat` je Zone. Die Konstruktion ist der teure Teil, das
 * Formatieren nicht — und `expandEvents` ruft das pro Occurrence auf.
 */
const FORMATTERS = new Map<string, Intl.DateTimeFormat>();

const FORMAT_OPTIONS: Intl.DateTimeFormatOptions = {
  hour12: false,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
};

/**
 * Fällt für eine zur Laufzeit unbekannte Zone auf UTC zurück, statt den
 * `RangeError` von `Intl.DateTimeFormat` durchzureichen (Befund D, PR #119).
 *
 * Die Datenbank weist unbekannte Zonen seit Befund F ab (Trigger
 * `events_timezone_known`, `supabase/migrations/20261124145500_events_timezone_known.sql`);
 * die Offset-Form (`+00:00`, von `deviceTimeZone()` unter TZ=GMT) lässt sie
 * durch, obwohl `pg_timezone_names` sie nicht kennt. Der Rückfall fängt damit
 * nur noch Altlasten und Laufzeiten mit älteren tz-Daten als der Server.
 *
 * Ohne diesen Fallback wirft `formatterFor` für jede der Laufzeit unbekannte Zone einen
 * `RangeError`, den `expandEvents` nicht fängt — eine einzige kaputte Zeile
 * würde damit den gesamten Kalenderbereich leer ausgeben statt nur den einen
 * Termin falsch darzustellen. Ein Termin zur falschen Uhrzeit ist ungleich
 * besser als ein leerer Kalender.
 */
function buildFormatter(timeZone: string): Intl.DateTimeFormat {
  try {
    return new Intl.DateTimeFormat("en-US", { ...FORMAT_OPTIONS, timeZone });
  } catch (err) {
    if (!(err instanceof RangeError)) throw err;
    if (typeof __DEV__ !== "undefined" && __DEV__) {
      console.warn(`[calendar/timezone] unbekannte Zone "${timeZone}", falle auf UTC zurück`, err);
    }
    return new Intl.DateTimeFormat("en-US", { ...FORMAT_OPTIONS, timeZone: "UTC" });
  }
}

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  const cached = FORMATTERS.get(timeZone);
  if (cached) return cached;
  const created = buildFormatter(timeZone);
  FORMATTERS.set(timeZone, created);
  return created;
}

/**
 * Der Offset der Zone **zu diesem Zeitpunkt**, in Millisekunden, als
 * `Wandzeit-als-UTC − Instant`. Berlin im Sommer ergibt `+2 h`.
 *
 * Drei Eigenheiten, die alle einen Test haben:
 *
 * - `hour12: false` liefert in manchen ICU-Versionen `24` statt `00` für
 *   Mitternacht; `% 24` fängt das ab.
 * - `formatToParts` kennt keine Millisekunden. Der Instant wird deshalb auf
 *   volle Sekunden abgeschnitten, bevor er abgezogen wird — sonst trüge der
 *   Offset die Millisekunden des Eingabewerts.
 * - **`asUtc` entsteht per `setUTCFullYear`/`setUTCHours`, nicht per `Date.UTC`.**
 *   `Date.UTC` bildet ein zweistelliges Jahr (0–99) auf 1900+ ab. Für ein
 *   Jahr-99-Instant lieferte `formatToParts` korrekt `year: "99"`,
 *   `Date.UTC(99, …)` baute daraus aber 1999 — der berechnete „Offset" war
 *   dann nicht mehr die paar Minuten Ortszeit-Differenz, sondern rund 1900
 *   Jahre in Millisekunden (nachgemessen:
 *   `zoneOffsetMs(new Date("0099-06-15T12:00:00.000Z"), "UTC")` lieferte
 *   `59958144000000` statt `0`). Dieselbe Bugklasse wie in `zonedDayBounds`
 *   und `overrideDate` (siehe dort), hier aber seit dem allerersten Commit
 *   dieser Datei (ADR-033) und mit dem größten Wirkradius der drei: Jede
 *   Funktion, die über `instantToFloating`/`floatingToInstant` lokalisiert
 *   (`mergeDateAndTimeOfDay`, `zonedDateKey`, `zonedDayBounds`), war für ein
 *   Jahr < 100 betroffen — in jeder Zone, auch `UTC`, wo der Offset exakt
 *   `0` sein müsste.
 */
export function zoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = formatterFor(timeZone).formatToParts(instant);
  const at = (type: string): number => Number(parts.find((p) => p.type === type)?.value);
  const asUtcDate = new Date(0);
  asUtcDate.setUTCFullYear(at("year"), at("month") - 1, at("day"));
  asUtcDate.setUTCHours(at("hour") % 24, at("minute"), at("second"), 0);
  return asUtcDate.getTime() - Math.floor(instant.getTime() / 1000) * 1000;
}

/** Instant → Wandzeit in `timeZone`, als floating `Date`. */
export function instantToFloating(instant: Date, timeZone: string): Date {
  return new Date(instant.getTime() + zoneOffsetMs(instant, timeZone));
}

/** Sicher außerhalb jedes Umstellungsfensters — keine Zone schaltet zweimal in 26 Stunden. */
const PROBE_MS = 26 * 3600_000;

/**
 * Wandzeit → Instant.
 *
 * An zwei Stunden im Jahr ist das nicht eindeutig, und beide Fälle brauchen
 * eine bewusste Antwort:
 *
 * - **Doppelte Stunde** (Berlin, 25.10., 02:30 gibt es zweimal): genommen wird
 *   der **frühere** Zeitpunkt, noch in der Sommerzeit. Ein Termin, der vor der
 *   Umstellung angelegt wurde, war in deren Regime gemeint.
 * - **Sprung-Lücke** (Berlin, 29.03., 02:30 existiert nicht): genommen wird der
 *   **spätere** Zeitpunkt, also 03:30 — dieselbe Richtung, die auch
 *   `new Date(y, m, d, 2, 30)` in der lokalen Zone wählt.
 *
 * Deshalb **zwei Sonden weit vor und weit nach** der gesuchten Wandzeit statt
 * eines Zweipasses am Wert selbst: Ein Zweipass konvergiert in der doppelten
 * Stunde auf den zweiten Zeitpunkt, weil beide Zwischenschritte hinter der
 * Umstellung landen — nachgemessen, er liefert dort 02:30 CET statt 02:30 CEST.
 */
export function floatingToInstant(floating: Date, timeZone: string): Date {
  const wall = floating.getTime();
  const offsetBefore = zoneOffsetMs(new Date(wall - PROBE_MS), timeZone);
  const offsetAfter = zoneOffsetMs(new Date(wall + PROBE_MS), timeZone);
  if (offsetBefore === offsetAfter) return new Date(wall - offsetBefore);

  const candidates = [wall - offsetBefore, wall - offsetAfter];
  const valid = candidates.filter(
    (candidate) => instantToFloating(new Date(candidate), timeZone).getTime() === wall,
  );
  // Beide gültig → doppelte Stunde, der frühere gewinnt.
  // Keiner gültig → Lücke, die spätere Wandzeit gewinnt (der spätere Instant).
  if (valid.length === 2) return new Date(Math.min(...valid));
  if (valid.length === 1) return new Date(valid[0]!); // Länge eben auf 1 geprüft
  return new Date(Math.max(...candidates));
}

/**
 * Nimmt das **Datum** von `day` und die **Uhrzeit** von `time` — beide als
 * Wandzeit in `timeZone` gelesen, nicht in der Zone des Lesers.
 *
 * Mit lokalen `Date`-Gettern (`getHours`/`setHours`) verschöbe ein
 * Öffnen-und-Speichern von einem Gerät in einer anderen Zone die ganze Serie:
 * Der Merge geht deshalb über den Floating-Raum von `timeZone` — dort die
 * Komponenten mischen, zurückrechnen. `anchoredChanges`
 * ([recurrence.ts](./recurrence.ts)) und `applyOptimisticChanges`
 * ([optimisticEvents.ts](./optimisticEvents.ts)) brauchten bislang denselben
 * Block inline, einmal für den Schreib-, einmal für den Anzeigepfad — hierher
 * gezogen, damit er nur einmal steht (ADR-034).
 */
export function mergeDateAndTimeOfDay(day: Date, time: Date, timeZone: string): Date {
  const floatingDay = instantToFloating(day, timeZone);
  const floatingTime = instantToFloating(time, timeZone);
  const merged = new Date(floatingDay);
  merged.setUTCHours(
    floatingTime.getUTCHours(),
    floatingTime.getUTCMinutes(),
    floatingTime.getUTCSeconds(),
    floatingTime.getUTCMilliseconds(),
  );
  return floatingToInstant(merged, timeZone);
}

/**
 * Der Kalendertag eines Zeitpunkts **in dieser Zone**, als `yyyy-MM-dd`.
 *
 * Der Schlüssel von `event_exceptions.occurrence_date` — er benennt eine Zeile
 * in der Datenbank und gehört deshalb dem Termin, nicht dem Leser (ADR-034).
 * Für die Anzeige ist er der falsche Wert: dort zählt, an welchem Tag der
 * Termin *für diesen Leser* im Raster erscheint.
 *
 * Gelesen wird aus den **UTC**-Komponenten des floating `Date`. `date-fns`
 * `format` läse hier mit lokalen Gettern und lieferte erneut das Datum des
 * Lesers — der Fehler wäre nur eine Ebene tiefer gerutscht.
 */
export function zonedDateKey(instant: Date, timeZone: string): string {
  return instantToFloating(instant, timeZone).toISOString().slice(0, 10);
}

/**
 * Der Wochentag eines Zeitpunkts **in dieser Zone**, gezählt wie in
 * `events.rrule_byweekday`: ISO, 1 = Montag … 7 = Sonntag.
 *
 * Eine Funktion für alle, die diese Spalte schreiben oder mit ihr vergleichen.
 * `Date.getDay()` ist dafür doppelt falsch: Es liest in der Zone des Lesers und
 * träfe nahe Mitternacht den falschen Tag (ADR-034), und es zählt ab Sonntag = 0.
 */
export function zonedIsoWeekday(instant: Date, timeZone: string): number {
  return ((instantToFloating(instant, timeZone).getUTCDay() + 6) % 7) + 1;
}

/**
 * Die Form, die `zonedDateKey` erzeugt und die `event_exceptions.occurrence_date`
 * trägt. Nur ein **Form**-Test: `"2026-13-45"` besteht ihn ebenso wie
 * `"2026-06-15"`. Die Kalendergültigkeit der Komponenten prüft `zonedDayBounds`
 * unten selbst per Rundlauf-Check — dieses Pattern filtert nur offensichtlich
 * falsch geformte Werte vor, bevor die Zahlen überhaupt geparst werden.
 */
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Tagesanfang und Tagesende eines `yyyy-MM-dd`-Schlüssels als **Instants** in
 * dieser Zone — die Umkehrung von `zonedDateKey`.
 *
 * Dritte Fundstelle derselben Rechnung, deshalb hier statt bei einem der
 * Aufrufer: `eventLookupWindow` ([eventWindow.ts](./eventWindow.ts)) braucht
 * beide Grenzen, `endOfDayInstant` ([recurrence.ts](./recurrence.ts)) nur das
 * Ende, und die Prüfung „ist dieses `occurrence_date` überhaupt ein Vorkommen
 * der Regel?" in [expand.ts](./expand.ts) wieder beide (ADR-035, Spec §6.9).
 * Bei zwei Vorkommen war die Trennung richtig und im Docstring von
 * `eventWindow.ts` auch so begründet; das dritte kippt sie.
 *
 * **`null` statt eines Wurfs**, weil die Aufrufer verschieden auf einen
 * ungültigen Schlüssel antworten müssen: `eventLookupWindow` fällt auf sein
 * Standardfenster zurück — ein kaputter `occ`-Routenparameter soll irgendeine
 * Occurrence zeigen statt den Screen zu zerlegen —, `endOfDayInstant` wirft,
 * weil ein aus Müll abgeleitetes `until` eine Serie still am falschen Datum
 * kürzte. Diese Entscheidung gehört den Aufrufern, nicht dieser Funktion.
 *
 * **Die Kalenderkomponenten werden per Rundlauf geprüft, nicht nur ihre Form.**
 * `Date.UTC(year, month - 1, day, …)` normalisiert einen Überlauf still statt
 * ihn abzulehnen — `"9999-99-99"` besteht `DATE_KEY_PATTERN` anstandslos und
 * `Date.UTC` rollt daraus ein Datum in `+010007`. Nachgemessen an einer
 * unbegrenzten Tagesserie: Das Suchfenster für `occ="9999-99-99"` umfasste
 * 2.915.008 Tage, `expandEvents` brauchte darüber 31,2 Sekunden für 2.912.292
 * Occurrences — auf einem Telefon unter Hermes ein Einfrieren mit
 * Speicherabbruch. Der Schlüssel kommt über den Routen-Parameter `occ` direkt
 * von einer URL, ist also ohne Mitwirkung der App erreichbar. Geprüft wird mit
 * `new Date(0).setUTCFullYear(year, month - 1, day)` statt mit `Date.UTC`:
 * Nur `setUTCFullYear` normalisiert einen Überlauf, ohne zweistellige Jahre
 * (0–99) auf 1900+ abzubilden.
 *
 * **Dieselbe validierte Basis baut auch die Grenzen — kein zweiter `Date.UTC`-Aufruf
 * danach.** Ein erneuter `Date.UTC(year, …)`-Aufruf nach dem Rundlauf-Check
 * hätte für Jahre unter 100 wieder in dieselbe Falle geführt, die der Check
 * gerade ausschließen sollte: Für `"0099-06-15"` bestätigt der Rundlauf Jahr
 * 99, `Date.UTC(99, …)` baute daraus aber `1999-06-…` — zwei Semantiken in
 * einer Funktion, geprüft mit der einen, gebaut mit der anderen (nachgemessen
 * beim Review dieses Fixes: `zonedDayBounds("0099-06-15")` lag 1900 Jahre
 * daneben). Über den App-Schreibpfad nicht erreichbar — `occurrence_date`
 * kommt nur aus `zonedDateKey`, das reale Kalenderjahre wie 2020–2035 erzeugt
 * —, aber eine innere Widersprüchlichkeit, die beim nächsten Fix in die Irre
 * geführt hätte. Der validierte `probe` steht nach `setUTCFullYear` schon auf
 * `00:00:00.000` des Tages (`new Date(0)` startet an Mitternacht,
 * `setUTCFullYear` lässt die Uhrzeit unangetastet) und wird direkt als
 * Tagesanfang verwendet; das Tagesende entsteht per `setUTCHours(23, 59, 59,
 * 999)` auf einer Kopie derselben Basis.
 *
 * Der Tagesanfang ist nicht durchweg `00:00`: In Zonen, die um Mitternacht
 * umstellen, existiert die Stunde nicht (nachgemessen: `America/Santiago`
 * 2026-09-06, `America/Havana` 2026-03-08, `Asia/Beirut` 2026-03-29 — überall
 * springt die Uhr von 23:59:59 auf 01:00). `floatingToInstant` wählt dort nach
 * seiner Lücken-Regel den **späteren** Zeitpunkt, also 01:00 desselben Tages;
 * die Gegenregel ergäbe 23:00 des Vortages und damit eine Grenze, die einen
 * Tag daneben liegt.
 */
export function zonedDayBounds(
  isoDate: string,
  timeZone: string,
): { start: Date; end: Date } | null {
  if (!DATE_KEY_PATTERN.test(isoDate)) return null;
  const parts = isoDate.split("-").map(Number);
  // `DATE_KEY_PATTERN` oben garantiert genau drei Teile.
  const year = parts[0]!;
  const month = parts[1]!;
  const day = parts[2]!;
  // Rundlauf-Check: `setUTCFullYear` normalisiert einen Kalenderüberlauf
  // ebenso still wie `Date.UTC`, meldet ihn danach aber über abweichende
  // Getter zurück — und bildet, anders als `Date.UTC`, zweistellige Jahre
  // nicht auf 1900+ ab.
  const probe = new Date(0);
  probe.setUTCFullYear(year, month - 1, day);
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  // `probe` ist nach `setUTCFullYear` bereits der Tagesanfang (00:00:00.000):
  // `new Date(0)` beginnt an Mitternacht, und `setUTCFullYear` ändert nur das
  // Datum, nicht die Uhrzeit. Er wird deshalb direkt weiterverwendet statt
  // verworfen und mit `Date.UTC` neu gebaut — ein zweiter `Date.UTC`-Aufruf
  // hier würde für Jahre unter 100 dieselbe Jahrhundert-Falle wieder öffnen,
  // die der Rundlauf-Check oben gerade geschlossen hat (siehe Docstring).
  const dayEnd = new Date(probe);
  dayEnd.setUTCHours(23, 59, 59, 999);
  return {
    start: floatingToInstant(probe, timeZone),
    end: floatingToInstant(dayEnd, timeZone),
  };
}
