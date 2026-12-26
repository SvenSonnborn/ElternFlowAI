import type { SupabaseClient } from "@supabase/supabase-js";

import { describe, expect, test } from "bun:test";

import type { Database } from "@/features/supabase/database.types";

import type { CreateEventVars } from "./createMutation";

import {
  createEvent,
  eventRowOf,
  optimisticEventRow,
  parseRecurrenceCount,
  recurrenceToRrule,
  rruleToRecurrence,
} from "./createMutation";

type EventTypeRow = Database["public"]["Tables"]["event_types"]["Row"];

function vars(partial: Partial<CreateEventVars> = {}): CreateEventVars {
  return {
    id: "0b6c2a9e-5d1f-4c3a-8e7b-2f4d6a8c0e11",
    familyId: "f1",
    typeId: "t1",
    childId: "c1",
    parentId: null,
    title: "Elternabend",
    startAt: "2026-10-01T19:00:00.000Z",
    endAt: "2026-10-01T20:30:00.000Z",
    allDay: false,
    timezone: "Europe/Berlin",
    location: "Schule",
    description: "Raum 12",
    recurrence: "weekly",
    recurrenceCount: 5,
    createdBy: "u1",
    ...partial,
  };
}

function type(partial: Partial<EventTypeRow> = {}): EventTypeRow {
  return {
    id: "t1",
    family_id: "f1",
    slug: "family",
    color: "primary",
    icon: "calendar",
    label: { de: "Familie", en: "Family" },
    created_at: "2026-01-01T00:00:00.000Z",
    ...partial,
  };
}

describe("recurrenceToRrule", () => {
  test("none → all-null rrule", () => {
    const r = recurrenceToRrule("none", new Date("2026-06-03T16:00:00Z"), "Europe/Berlin");
    expect(r.rrule_freq).toBeNull();
    expect(r.rrule_interval).toBe(1);
    expect(r.rrule_byweekday).toBeNull();
  });

  test("daily → freq=daily, no byweekday filter", () => {
    const r = recurrenceToRrule("daily", new Date("2026-06-03T16:00:00Z"), "Europe/Berlin");
    expect(r.rrule_freq).toBe("daily");
    expect(r.rrule_byweekday).toBeNull();
  });

  test("weekdays → weekly with Mon–Fri (ISO 1..5)", () => {
    const r = recurrenceToRrule("weekdays", new Date("2026-06-03T16:00:00Z"), "Europe/Berlin");
    expect(r.rrule_freq).toBe("weekly");
    expect(r.rrule_byweekday).toEqual([1, 2, 3, 4, 5]);
  });

  test("weekly on a Wednesday (2026-06-03) → byweekday=[3]", () => {
    // 2026-06-03 is a Wednesday.
    const r = recurrenceToRrule("weekly", new Date("2026-06-03T16:00:00Z"), "Europe/Berlin");
    expect(r.rrule_freq).toBe("weekly");
    expect(r.rrule_byweekday).toEqual([3]);
  });

  test("weekly on a Sunday → byweekday=[7] (ISO Sunday=7, not 0)", () => {
    // 2026-06-07 is a Sunday.
    const r = recurrenceToRrule("weekly", new Date("2026-06-07T16:00:00Z"), "Europe/Berlin");
    expect(r.rrule_byweekday).toEqual([7]);
  });

  test("monthly → freq=monthly, no byweekday", () => {
    const r = recurrenceToRrule("monthly", new Date("2026-06-03T16:00:00Z"), "Europe/Berlin");
    expect(r.rrule_freq).toBe("monthly");
    expect(r.rrule_byweekday).toBeNull();
  });

  // ── Schreibpfad rechnet in der Zone des Termins (ADR-034) ─────────────────
  // `startAt.getDay()` las den Wochentag bisher in der Zone des **Lesers**.
  // `2027-01-03T23:30:00.000Z` ist Montag, 00:30 Europe/Berlin, aber noch
  // Sonntag, 18:30 America/New_York — ein Zeitpunkt, der in Berlin auf einen
  // anderen Wochentag fällt als sechs Zeitzonen weiter westlich, ohne dass
  // eine Zeitumstellung im Spiel ist (reiner Offset-Unterschied, Berlin
  // Std.-Zeit UTC+1 im Januar, New York UTC-5). Unter `TZ=Europe/Berlin` las
  // der alte Code zufällig richtig (`getDay()` = 1, Montag), unter
  // `TZ=America/New_York` las er den Vortag (`getDay()` = 0, Sonntag →
  // `rrule_byweekday: [7]` statt `[1]`). Nachgerechnet und belegt (siehe
  // `task-4-report.md`) — dieser Test hält nur noch die grüne (gefixte)
  // Seite fest.
  test("weekly nahe Mitternacht → der Wochentag gilt in der Zone des Termins, nicht des Runners", () => {
    const r = recurrenceToRrule("weekly", new Date("2027-01-03T23:30:00.000Z"), "Europe/Berlin");
    expect(r.rrule_byweekday).toEqual([1]);
  });
});

// 2026-06-03 is a Wednesday, so a "weekly" rule off this start is byweekday=[3].
const WEDNESDAY = new Date("2026-06-03T16:00:00");

describe("rruleToRecurrence", () => {
  test("round-trips every option the create form can produce", () => {
    for (const opt of ["none", "daily", "weekdays", "weekly", "monthly"] as const) {
      expect(
        rruleToRecurrence(
          recurrenceToRrule(opt, WEDNESDAY, "Europe/Berlin"),
          WEDNESDAY,
          "Europe/Berlin",
        ),
      ).toBe(opt);
    }
  });

  test("a weekly rule without byweekday is the plain weekly option", () => {
    // rrule falls back to dtstart's weekday, which is what "weekly" means here.
    const opt = rruleToRecurrence(
      { rrule_freq: "weekly", rrule_interval: 1, rrule_byweekday: null },
      WEDNESDAY,
      "Europe/Berlin",
    );
    expect(opt).toBe("weekly");
  });

  // Rules the radio has no name for must stay hidden rather than be rewritten
  // into the nearest option on the next save.

  test("interval > 1 is not representable", () => {
    expect(
      rruleToRecurrence(
        { rrule_freq: "weekly", rrule_interval: 2, rrule_byweekday: [3] },
        WEDNESDAY,
        "Europe/Berlin",
      ),
    ).toBeNull();
  });

  test("yearly is not representable", () => {
    expect(
      rruleToRecurrence(
        { rrule_freq: "yearly", rrule_interval: 1, rrule_byweekday: null },
        WEDNESDAY,
        "Europe/Berlin",
      ),
    ).toBeNull();
  });

  test("an arbitrary weekday set is not representable", () => {
    expect(
      rruleToRecurrence(
        { rrule_freq: "weekly", rrule_interval: 1, rrule_byweekday: [2, 4] },
        WEDNESDAY,
        "Europe/Berlin",
      ),
    ).toBeNull();
  });

  test("a weekly rule on a day other than dtstart's is not representable", () => {
    expect(
      rruleToRecurrence(
        { rrule_freq: "weekly", rrule_interval: 1, rrule_byweekday: [1] },
        WEDNESDAY,
        "Europe/Berlin",
      ),
    ).toBeNull();
  });

  // ── Rückrichtung muss denselben Zonenraum lesen wie die Hinrichtung ───────
  // Gegenstück zum `recurrenceToRrule`-Test oben, derselbe Zeitpunkt:
  // `2027-01-03T23:30:00.000Z` ist Montag, 00:30 Europe/Berlin (ISO-Wochentag
  // 1), aber noch Sonntag, 18:30 America/New_York (ISO-Wochentag 7). Vor dem
  // Fix las `rruleToRecurrence` den Wochentag über `startAt.getDay()` in der
  // Zone des **Runners** statt in `timeZone` — unter `TZ=Europe/Berlin` traf
  // das zufällig, unter `TZ=America/New_York` verglich es ISO-Wochentag 7
  // gegen die gespeicherten `[1]` und gab `null` zurück statt `"weekly"`.
  // Befund 1 der Schluss-Review; PROTOKOLL vor dem Fix (Stand vor diesem
  // Commit) — dieser Test war:
  //   TZ=Europe/Berlin bun test  → GRÜN (zufällig richtig)
  //   TZ=America/New_York bun test → ROT ("null" statt "weekly")
  test("weekly nahe Mitternacht → der Wochentag gilt in der Zone des Termins, nicht des Runners", () => {
    const startAt = new Date("2027-01-03T23:30:00.000Z");
    const opt = rruleToRecurrence(
      { rrule_freq: "weekly", rrule_interval: 1, rrule_byweekday: [1] },
      startAt,
      "Europe/Berlin",
    );
    expect(opt).toBe("weekly");
  });
});

describe("parseRecurrenceCount", () => {
  test("empty means unbounded", () => {
    expect(parseRecurrenceCount("")).toBeNull();
    expect(parseRecurrenceCount("   ")).toBeNull();
  });

  test("positive integers pass through", () => {
    expect(parseRecurrenceCount("10")).toBe(10);
    expect(parseRecurrenceCount(" 1 ")).toBe(1);
  });

  test("zero, negatives and fractions are rejected rather than treated as unbounded", () => {
    expect(parseRecurrenceCount("0")).toBe("invalid");
    expect(parseRecurrenceCount("-3")).toBe("invalid");
    expect(parseRecurrenceCount("2.5")).toBe("invalid");
    expect(parseRecurrenceCount("abc")).toBe("invalid");
  });
});

describe("optimisticEventRow", () => {
  test("spiegelt alle 20 Spalten von events.Row plus event_types/event_exceptions", () => {
    const v = vars();
    const t = type();
    const row = optimisticEventRow(v, t);

    // Deckt alle 20 Spalten von events.Row ab (id/created_at/updated_at unten
    // gesondert, weil sie nicht deterministisch sind) plus die beiden
    // Relationsfelder aus EventWithRelations. Weicht eine Spalte hier vom
    // `insert` in `createEvent` ab, zeigt der Kalender etwas anderes an, als
    // gleich gespeichert wird — und dieser Test ist die einzige Stelle, die
    // das merkt.
    expect(row).toMatchObject({
      family_id: v.familyId,
      type_id: v.typeId,
      child_id: v.childId,
      parent_id: v.parentId,
      title: v.title,
      description: v.description,
      location: v.location,
      start_at: v.startAt,
      end_at: v.endAt,
      all_day: v.allDay,
      timezone: v.timezone,
      rrule_freq: "weekly",
      rrule_interval: 1,
      // 2026-10-01 ist ein Donnerstag → ISO-Wochentag 4.
      rrule_byweekday: [4],
      rrule_count: v.recurrenceCount,
      rrule_until: null,
      created_by: v.createdBy,
      event_types: t,
      event_exceptions: [],
    });
    expect(row.id).toMatch(/^optimistic-\d+$/);
    expect(typeof row.created_at).toBe("string");
    expect(typeof row.updated_at).toBe("string");
  });

  test("liefert für zwei Aufrufe mit identischen vars unterschiedliche Ids", () => {
    // Regressionsschutz für den Bug, den eine aus `startAt`+`typeId`
    // abgeleitete Id hatte: Zwei Termine mit unveränderten Formularwerten
    // (z. B. `EventCreateScreen`s Default aus `initialRange` + Default-Typ)
    // erzeugten dieselbe Id, dasselbe `occurrenceDate` und kollidierten im
    // React-Key von KalenderScreen/DashboardScreen.
    const v = vars();
    const t = type();
    const first = optimisticEventRow(v, t);
    const second = optimisticEventRow(v, t);
    expect(first.id).not.toBe(second.id);
  });
});

describe("eventRowOf", () => {
  test("ist rein: gleiche Eingaben, gleiche Zeile, mit der übergebenen Id", () => {
    const row = eventRowOf(vars(), type(), "vorschau");
    expect(row.id).toBe("vorschau");
    expect(eventRowOf(vars(), type(), "vorschau")).toEqual(row);
  });

  test("trägt dieselben Werte wie die optimistische Zeile", () => {
    const { id: _id, created_at: _c, updated_at: _u, ...row } = optimisticEventRow(vars(), type());
    expect(eventRowOf(vars(), type(), "vorschau")).toMatchObject(row);
  });
});

/**
 * Doppelgänger für die beiden Ketten, die `createEvent` durchläuft:
 * `.from().upsert().select()` (das Anlegen) und, nur bei leerer Antwort,
 * `.from().select().eq().maybeSingle()` (die Sichtbarkeitsprüfung). Sie hängen
 * an demselben `from()` und unterscheiden sich an der ersten Methode.
 * `upsertError` bzw. `lookupError` lassen die jeweilige Kette mit diesem
 * Fehler antworten, wie PostgREST es tut: `data` null, `error` gesetzt.
 */
function fakeCreateClient(opts: {
  upserted: { id: string }[];
  visible: { id: string } | null;
  upsertError?: Error;
  lookupError?: Error;
}) {
  const calls = {
    payload: undefined as Record<string, unknown> | undefined,
    options: undefined as unknown,
    returning: "",
    lookupColumns: null as string | null,
    lookupEq: [] as [string, unknown][],
  };
  const lookup = {
    eq(column: string, value: unknown) {
      calls.lookupEq.push([column, value]);
      return lookup;
    },
    maybeSingle: () =>
      Promise.resolve(
        opts.lookupError
          ? { data: null, error: opts.lookupError }
          : { data: opts.visible, error: null },
      ),
  };
  const client = {
    from() {
      return {
        upsert(payload: Record<string, unknown>, options: unknown) {
          calls.payload = payload;
          calls.options = options;
          return {
            select(columns: string) {
              calls.returning = columns;
              return Promise.resolve(
                opts.upsertError
                  ? { data: null, error: opts.upsertError }
                  : { data: opts.upserted, error: null },
              );
            },
          };
        },
        select(columns: string) {
          calls.lookupColumns = columns;
          return lookup;
        },
      };
    },
  };
  return { client: client as unknown as SupabaseClient<Database>, calls };
}

describe("createEvent — Anlegen über die vom Client vergebene id", () => {
  test("schickt vars.id mit und legt per ignoreDuplicates an", async () => {
    const v = vars();
    const { client, calls } = fakeCreateClient({ upserted: [{ id: v.id }], visible: null });

    await createEvent(v, client);

    expect(calls.payload?.id).toBe(v.id);
    expect(calls.options).toEqual({ onConflict: "id", ignoreDuplicates: true });
    expect(calls.returning).toBe("id");
    // Eine Zeile kam zurück → angelegt, keine Sichtbarkeitsprüfung.
    expect(calls.lookupColumns).toBeNull();
  });

  test("leere Antwort und die Zeile ist sichtbar → Erfolg (Retry nach verlorener Antwort)", async () => {
    const v = vars();
    const { client, calls } = fakeCreateClient({ upserted: [], visible: { id: v.id } });

    await createEvent(v, client);

    expect(calls.lookupEq).toEqual([["id", v.id]]);
  });

  test("leere Antwort und die Zeile ist unsichtbar → Fehler", async () => {
    // Die id existiert, gehört aber einer fremden Familie: Angelegt wurde
    // nichts, und ein Erfolg wäre gelogen.
    const { client } = fakeCreateClient({ upserted: [], visible: null });

    await expect(createEvent(vars(), client)).rejects.toThrow(Error);
  });

  test("ein Fehler des Anlegens geht unverändert durch, ohne Sichtbarkeitsprüfung", async () => {
    // Unverändert, weil die Aufrufer am Objekt entscheiden: `code` und
    // `message` tragen die Fehlermeldung im Screen.
    const upsertError = Object.assign(new Error("permission denied for table events"), {
      code: "42501",
    });
    const { client, calls } = fakeCreateClient({ upserted: [], visible: null, upsertError });

    await expect(createEvent(vars(), client)).rejects.toBe(upsertError);
    expect(calls.lookupColumns).toBeNull();
  });

  test('ein Fehler der Sichtbarkeitsprüfung geht unverändert durch, statt als „fremder Termin" zu enden', async () => {
    // Scheitert die Nachfrage (etwa an der Verbindung), ist über die Zeile
    // nichts bekannt — die Meldung „gehört einem fremden Termin" wäre geraten.
    const lookupError = Object.assign(new Error("TypeError: Network request failed"), { code: "" });
    const { client, calls } = fakeCreateClient({ upserted: [], visible: null, lookupError });

    await expect(createEvent(vars(), client)).rejects.toBe(lookupError);
    expect(calls.lookupColumns).toBe("id");
  });
});
