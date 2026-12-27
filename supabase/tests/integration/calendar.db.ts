/**
 * Integrationstests des Kalender-Schreibpfads gegen die lokale Supabase, mit
 * zwei angemeldeten Clients (A und B der Testfamilie, Spec §9). Sie laufen über
 * `bun run test:db`, nicht über `bun test` — die Endung `.db.ts` hält sie aus
 * dem Einsammeln heraus.
 *
 * `test:db` listet die `.db.ts`-Dateien explizit, weil `bun test <Verzeichnis>`
 * sie nicht einsammelt — eine neue Datei muss im Script in `package.json`
 * ergänzt werden.
 *
 * Alles geht durch den echten Client-Pfad (`updateEvent`, `createEvent`,
 * `createSupabaseApplyEventChange`, `fetchEventById`, `fetchEventsInRange`),
 * nur mit eingesetzten Clients statt des Modul-Clients. Jeder Test legt seine Termine selbst an und
 * räumt sie in `afterEach` über den Service-Role-Client wieder ab; der Seed
 * bleibt unberührt, und der Lauf ist beliebig oft wiederholbar, weil Titel und
 * Kennungen jedes Mal frisch sind.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, setDefaultTimeout } from "bun:test";

import { lightTheme } from "@/design-system/themes";
import { createEvent, type CreateEventVars } from "@/features/calendar/createMutation";
import { EventConflictError } from "@/features/calendar/errors";
import { createSupabaseApplyEventChange } from "@/features/calendar/eventChange";
import { expandEvents } from "@/features/calendar/expand";
import {
  updateEvent,
  type UpdateEventDeps,
  type UpdateEventVars,
} from "@/features/calendar/mutations";
import { EVENT_SELECT, fetchEventById, fetchEventsInRange } from "@/features/calendar/queries";
import { occurrenceVersion, parseOccurrenceVersion } from "@/features/calendar/version";

import { adminClient, purgeBookings, SEED, signedInClient, type Client } from "./clients";

setDefaultTimeout(30_000);

/** Macht Titel dieses Laufs erkennbar, damit auch abgespaltene Hälften aufgeräumt werden. */
const RUN = `dbit-${crypto.randomUUID().slice(0, 8)}`;

let admin: Client;
let clientA: Client;
let clientB: Client;
let familyTypeId: string;
const created: string[] = [];

beforeAll(async () => {
  admin = adminClient();
  [clientA, clientB] = await Promise.all([
    signedInClient(SEED.emailA),
    signedInClient(SEED.emailB),
  ]);
  const { data, error } = await admin
    .from("event_types")
    .select("id")
    .eq("slug", "family")
    .is("family_id", null)
    .single();
  if (error) throw error;
  familyTypeId = data.id;
});

afterEach(async () => {
  // Exceptions hängen per Fremdschlüssel an den Terminen; die Titel fangen die
  // abgespaltenen Hälften, deren IDs der Server vergibt.
  // Jeder Schritt läuft, auch wenn ein früherer wirft; der erste Fehler geht am Ende hoch.
  const errors: unknown[] = [];
  const attempt = async (step: () => Promise<unknown>) => {
    try {
      await step();
    } catch (err) {
      errors.push(err);
    }
  };
  await attempt(() => purgeBookings(created));
  await attempt(async () => {
    const { error } = await admin.from("events").delete().in("id", created);
    if (error) throw error;
  });
  await attempt(async () => {
    const { error } = await admin.from("events").delete().like("title", `${RUN}%`);
    if (error) throw error;
  });
  created.length = 0;
  if (errors.length > 0) throw errors[0];
});

afterAll(async () => {
  await Promise.all([clientA.auth.signOut(), clientB.auth.signOut()]);
});

/** Dienstag 2026-11-03 08:00 Berlin; die Serie läuft dienstags. */
const START = "2026-11-03T07:00:00.000Z";
const END = "2026-11-03T08:00:00.000Z";

let counter = 0;

/** Legt als A einen eigenen Termin an und merkt ihn zum Aufräumen. */
async function seedEvent(
  extra: Partial<CreateEventVars> = {},
): Promise<{ id: string; title: string }> {
  const id = crypto.randomUUID();
  const title = `${RUN} ${(counter += 1)}`;
  created.push(id);
  await createEvent(
    {
      id,
      familyId: SEED.familyId,
      typeId: familyTypeId,
      childId: null,
      parentId: null,
      title,
      startAt: START,
      endAt: END,
      allDay: false,
      timezone: "Europe/Berlin",
      location: null,
      description: null,
      recurrence: "none",
      recurrenceCount: null,
      createdBy: SEED.parentA,
      ...extra,
    },
    clientA,
  );
  return { id, title };
}

/** Legt eine eigene Exception an, wie der Seed sie an e2 hat. */
async function seedException(eventId: string, occurrenceDate: string, title: string) {
  const { error } = await admin.from("event_exceptions").insert({
    event_id: eventId,
    occurrence_date: occurrenceDate,
    action: "modified",
    override: { title },
  });
  if (error) throw error;
}

async function load(client: Client, id: string) {
  const row = await fetchEventById(id, client);
  if (!row) throw new Error(`Termin ${id} nicht sichtbar`);
  return row;
}

async function exceptionsOf(eventId: string) {
  const { data, error } = await admin
    .from("event_exceptions")
    .select("*")
    .eq("event_id", eventId)
    .order("occurrence_date");
  if (error) throw error;
  return data;
}

function depsFor(client: Client): UpdateEventDeps {
  return {
    fetchMaster: (id) => fetchEventById(id, client),
    applyChange: createSupabaseApplyEventChange(client),
  };
}

const changes = (title: string, start = START, end = END, all_day = false) => ({
  title,
  start_at: start,
  end_at: end,
  location: null,
  description: null,
  all_day,
});

describe("apply_event_change gegen die lokale Instanz", () => {
  it("A liest über EVENT_SELECT, baut das Token und schreibt zurück: applied, kein Konflikt", async () => {
    const { id } = await seedEvent({ recurrence: "weekly" });
    await seedException(id, "2026-11-10", "Ausnahme");

    // Mit Exception-Stempel im Token: Der Zeitstempel muss die Reise durch
    // PostgREST und zurück unverändert überstehen, sonst meldet der Server
    // einen Konflikt gegen A's eigenen, frisch gelesenen Stand.
    const row = await load(clientA, id);
    expect(EVENT_SELECT).toContain("event_exceptions");
    const token = occurrenceVersion(row, "2026-11-10");
    expect(parseOccurrenceVersion(token).exceptionUpdatedAt).not.toBeNull();

    const result = await createSupabaseApplyEventChange(clientA)({
      requestId: crypto.randomUUID(),
      eventId: id,
      occurrenceKey: "2026-11-10",
      seen: parseOccurrenceVersion(token),
      steps: [{ op: "modify_occurrence", override: { title: `${RUN} geändert` } }],
    });
    expect(result).toBe("applied");
    const [exception] = await exceptionsOf(id);
    expect(exception!.override).toMatchObject({ title: `${RUN} geändert` });
  });

  it("A und B schicken mit derselben Basis gleichzeitig: genau ein applied, einmal EF409", async () => {
    const { id } = await seedEvent();
    const token = occurrenceVersion(await load(clientA, id), "2026-11-03");
    const send = (client: Client, title: string) =>
      createSupabaseApplyEventChange(client)({
        requestId: crypto.randomUUID(),
        eventId: id,
        occurrenceKey: "2026-11-03",
        seen: parseOccurrenceVersion(token),
        steps: [{ op: "update_master", changes: changes(title) }],
      });

    const results = await Promise.allSettled([
      send(clientA, `${RUN} von A`),
      send(clientB, `${RUN} von B`),
    ]);

    const applied = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(applied.map((r) => r.value)).toEqual(["applied"]);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]!.reason).toMatchObject({ code: "EF409", details: "master" });

    // Die Wirkung in der Datenbank: Der Master trägt die Fassung des Gewinners,
    // nicht die des Verlierers.
    const winner = results[0].status === "fulfilled" ? `${RUN} von A` : `${RUN} von B`;
    const loser = winner === `${RUN} von A` ? `${RUN} von B` : `${RUN} von A`;
    const master = await load(clientA, id);
    expect(master.title).toBe(winner);
    expect(master.title).not.toBe(loser);
  });

  it("dieselbe request_id zweimal gleichzeitig: applied + already_applied, Wirkung einmal", async () => {
    const { id } = await seedEvent({ recurrence: "weekly" });
    const token = occurrenceVersion(await load(clientA, id), "2026-11-10");
    const requestId = crypto.randomUUID();
    const send = () =>
      createSupabaseApplyEventChange(clientA)({
        requestId,
        eventId: id,
        occurrenceKey: "2026-11-10",
        seen: parseOccurrenceVersion(token),
        steps: [{ op: "cancel_occurrence" }],
      });

    const results = await Promise.allSettled([send(), send()]);

    expect(
      results.map((r) => (r.status === "fulfilled" ? r.value : (r.reason as unknown))).sort(),
    ).toEqual(["already_applied", "applied"]);
    expect(await exceptionsOf(id)).toHaveLength(1);
  });

  it("Forward-Split auf einer Zählserie, danach dieselben vars (verlorene Antwort): genau eine abgespaltene Serie", async () => {
    const { id } = await seedEvent({ recurrence: "weekly", recurrenceCount: 10 });
    const key = "2026-11-17";
    const vars = {
      scope: "forward" as const,
      eventId: id,
      occurrenceKey: key,
      isRecurring: true,
      baseVersion: occurrenceVersion(await load(clientA, id), key),
      requestId: crypto.randomUUID(),
      changes: changes(`${RUN} Split`, "2026-11-17T07:00:00.000Z", "2026-11-17T08:00:00.000Z"),
      timezone: "Europe/Berlin",
    };
    const splitCount = async () => {
      const { data, error } = await admin.from("events").select("id").eq("title", `${RUN} Split`);
      if (error) throw error;
      return data.length;
    };

    await updateEvent(vars, depsFor(clientA));
    expect(await splitCount()).toBe(1);
    const afterFirst = await load(clientA, id);
    // Die Serie wurde abgeschnitten (Zählserie: bleibt nur, was vor dem Schlüssel lag).
    expect(afterFirst.rrule_count !== 10 || afterFirst.rrule_until !== null).toBe(true);

    // Die Antwort ging verloren, der Nutzer tippt „Erneut versuchen": dieselben
    // vars, dieselbe Kennung, aber der Master hat sich inzwischen verändert.
    await updateEvent(vars, depsFor(clientA));
    expect(await splitCount()).toBe(1);
    const afterSecond = await load(clientA, id);
    // Kein zweiter Schnitt: Regelfelder gleich, und der Master wurde nicht erneut geschrieben.
    expect(afterSecond.rrule_count).toBe(afterFirst.rrule_count);
    expect(afterSecond.rrule_until).toBe(afterFirst.rrule_until);
    expect(afterSecond.updated_at).toBe(afterFirst.updated_at);
  });

  it("insert_split_event mit all_day und rrule_byweekday: beides kommt durch PostgREST in der neuen Serie an", async () => {
    const { id } = await seedEvent({ recurrence: "weekly" });
    const key = "2026-11-17";
    const step = {
      op: "insert_split_event" as const,
      changes: changes(
        `${RUN} Split`,
        "2026-11-17T23:00:00.000Z",
        "2026-11-18T22:59:59.999Z",
        true,
      ),
      rrule_count: null,
      rrule_byweekday: [3],
    };

    const result = await createSupabaseApplyEventChange(clientA)({
      requestId: crypto.randomUUID(),
      eventId: id,
      occurrenceKey: key,
      seen: parseOccurrenceVersion(occurrenceVersion(await load(clientA, id), key)),
      steps: [step],
    });
    expect(result).toBe("applied");

    const split = await admin
      .from("events")
      .select("all_day, rrule_byweekday")
      .eq("title", `${RUN} Split`)
      .single();
    if (split.error) throw split.error;
    expect(split.data).toEqual({ all_day: true, rrule_byweekday: [3] });
  });

  it.each([
    { name: "ohne Ende", until: null, last: ["2026-12-02T07:00:00.000Z"] },
    // Die alte Serie hätte noch den 17. und 24.11., die neue also auch zwei Termine.
    { name: "mit Enddatum", until: "2026-11-24T22:59:59.999Z", last: [] },
  ])(
    "„Dieser und folgende“ von Dienstag auf Mittwoch, $name: der Termin bleibt, die neue Serie läuft mittwochs",
    async ({ until, last }) => {
      const { id, title } = await seedEvent({ recurrence: "weekly" });
      const key = "2026-11-17";
      // `rrule_until` setzt `createEvent` nicht, deshalb der Admin danach.
      const ended = await admin.from("events").update({ rrule_until: until }).eq("id", id);
      if (ended.error) throw ended.error;
      await updateEvent(
        {
          scope: "forward",
          eventId: id,
          occurrenceKey: key,
          isRecurring: true,
          baseVersion: occurrenceVersion(await load(clientA, id), key),
          requestId: crypto.randomUUID(),
          changes: changes(title, "2026-11-18T07:00:00.000Z", "2026-11-18T08:00:00.000Z"),
          timezone: "Europe/Berlin",
        },
        depsFor(clientA),
      );

      // Beide Hälften tragen den Titel; B sieht sie so, wie der Kalender sie zeigt.
      const from = new Date("2026-11-01T00:00:00.000Z");
      const to = new Date("2026-12-03T00:00:00.000Z");
      const rows = (await fetchEventsInRange(from, to, clientB)).filter((r) => r.title === title);
      const days = (half: typeof rows) =>
        expandEvents(half, from, to, lightTheme).map((o) => o.startAt.toISOString());
      expect(days(rows.filter((r) => r.id === id))).toEqual([
        "2026-11-03T07:00:00.000Z",
        "2026-11-10T07:00:00.000Z",
      ]);
      expect(days(rows.filter((r) => r.id !== id))).toEqual([
        "2026-11-18T07:00:00.000Z",
        "2026-11-25T07:00:00.000Z",
        ...last,
      ]);
    },
  );

  it("„Dieser und folgende“ auf einem Termin mit eigenem Ort, Dienstag auf Mittwoch: Die Serie danach läuft mittwochs am Ort der Serie", async () => {
    const { id, title } = await seedEvent({ recurrence: "weekly", recurrenceCount: 5 });
    const key = "2026-11-17";
    const save = async (vars: Pick<UpdateEventVars, "scope" | "changes" | "tailChanges">) =>
      updateEvent(
        {
          ...vars,
          tailFollowsDay: vars.scope === "forward",
          eventId: id,
          occurrenceKey: key,
          isRecurring: true,
          baseVersion: occurrenceVersion(await load(clientA, id), key),
          requestId: crypto.randomUUID(),
          timezone: "Europe/Berlin",
        },
        depsFor(clientA),
      );
    const tuesday = changes(title, "2026-11-17T07:00:00.000Z", "2026-11-17T08:00:00.000Z");
    const wednesday = changes(title, "2026-11-18T07:00:00.000Z", "2026-11-18T08:00:00.000Z");
    await save({ scope: "this", changes: { ...tuesday, location: "Halle" } });

    await save({
      scope: "forward",
      changes: { ...wednesday, location: "Halle" },
      tailChanges: tuesday,
    });

    // Beide Hälften tragen den Titel; B sieht sie so, wie der Kalender sie zeigt.
    const from = new Date("2026-11-01T00:00:00.000Z");
    const to = new Date("2027-01-31T00:00:00.000Z");
    const rows = (await fetchEventsInRange(from, to, clientB)).filter((r) => r.title === title);
    const shown = (half: typeof rows) =>
      expandEvents(half, from, to, lightTheme).map((o) => [o.startAt.toISOString(), o.location]);
    expect(shown(rows.filter((r) => r.id === id))).toEqual([
      ["2026-11-03T07:00:00.000Z", null],
      ["2026-11-10T07:00:00.000Z", null],
      ["2026-11-18T07:00:00.000Z", "Halle"],
    ]);
    expect(shown(rows.filter((r) => r.id !== id))).toEqual([
      ["2026-11-25T07:00:00.000Z", null],
      ["2026-12-02T07:00:00.000Z", null],
    ]);
  });

  it("„Dieser und folgende“ vom ersten Dienstag auf einen abgesagten: Der Termin ist da", async () => {
    const { id, title } = await seedEvent({ recurrence: "weekly", recurrenceCount: 3 });
    const cancelled = await admin
      .from("event_exceptions")
      .insert({ event_id: id, occurrence_date: "2026-11-10", action: "cancelled" });
    if (cancelled.error) throw cancelled.error;
    const key = "2026-11-03";

    await updateEvent(
      {
        scope: "forward",
        eventId: id,
        occurrenceKey: key,
        isRecurring: true,
        baseVersion: occurrenceVersion(await load(clientA, id), key),
        requestId: crypto.randomUUID(),
        changes: changes(title, "2026-11-10T07:00:00.000Z", "2026-11-10T08:00:00.000Z"),
        timezone: "Europe/Berlin",
      },
      depsFor(clientA),
    );

    const shown = expandEvents(
      [await load(clientB, id)],
      new Date("2026-11-01T00:00:00.000Z"),
      new Date("2027-01-31T00:00:00.000Z"),
      lightTheme,
    );
    expect(shown.map((o) => o.occurrenceKey)).toEqual(["2026-11-10", "2026-11-17", "2026-11-24"]);
  });

  it("Regelwechsel durch A, während B dieselbe Occurrence geändert hat: EventConflictError, Exceptions unverändert", async () => {
    const { id } = await seedEvent({ recurrence: "weekly" });
    await seedException(id, "2026-11-17", "Andere Occurrence");
    const key = "2026-11-10";
    const occurrence = changes(`${RUN} B`, "2026-11-10T07:00:00.000Z", "2026-11-10T08:00:00.000Z");

    // Beide laden dieselbe Occurrence und halten damit dieselbe Basis.
    const baseA = occurrenceVersion(await load(clientA, id), key);
    const baseB = occurrenceVersion(await load(clientB, id), key);
    expect(baseA).toBe(baseB);

    await updateEvent(
      {
        scope: "this",
        eventId: id,
        occurrenceKey: key,
        isRecurring: true,
        baseVersion: baseB,
        requestId: crypto.randomUUID(),
        changes: occurrence,
        timezone: "Europe/Berlin",
      },
      depsFor(clientB),
    );
    const afterB = await exceptionsOf(id);
    expect(afterB).toHaveLength(2);

    const conflict = await updateEvent(
      {
        scope: "all",
        eventId: id,
        occurrenceKey: key,
        isRecurring: true,
        baseVersion: baseA,
        requestId: crypto.randomUUID(),
        changes: { ...occurrence, title: `${RUN} A` },
        recurrence: {
          rrule_freq: "daily",
          rrule_interval: 1,
          rrule_byweekday: null,
          rrule_count: null,
          rrule_until: null,
        },
        timezone: "Europe/Berlin",
      },
      depsFor(clientA),
    ).catch((err: unknown) => err);
    expect(conflict).toBeInstanceOf(EventConflictError);

    expect(await exceptionsOf(id)).toEqual(afterB);
    expect((await load(clientA, id)).rrule_freq).toBe("weekly");
  });
});

describe("Ganztägig umschalten über updateEvent", () => {
  /** Speichert als A die Occurrence `key` der Serie `id` im Umfang `scope`. */
  async function save(
    id: string,
    key: string,
    scope: "this" | "all",
    next: ReturnType<typeof changes>,
  ) {
    await updateEvent(
      {
        scope,
        eventId: id,
        occurrenceKey: key,
        isRecurring: true,
        baseVersion: occurrenceVersion(await load(clientA, id), key),
        requestId: crypto.randomUUID(),
        changes: next,
        timezone: "Europe/Berlin",
      },
      depsFor(clientA),
    );
  }

  /** Was B im November sieht: `allDay` je Occurrence. */
  async function allDayByKey(id: string) {
    const out = expandEvents(
      [await load(clientB, id)],
      new Date("2026-11-01T00:00:00.000Z"),
      new Date("2026-11-19T00:00:00.000Z"),
      lightTheme,
    );
    return Object.fromEntries(out.map((o) => [o.occurrenceKey, o.allDay]));
  }

  it("„Nur diesen“ auf ganztägig: der Override trägt es, die Serie behält ihre Uhrzeit", async () => {
    const { id, title } = await seedEvent({ recurrence: "weekly" });
    const before = await load(clientA, id);
    const next = changes(title, "2026-11-09T23:00:00.000Z", "2026-11-10T22:59:00.000Z", true);

    await save(id, "2026-11-10", "this", next);

    const [exception] = await exceptionsOf(id);
    expect(exception!.override).toEqual(next);
    const { event_exceptions: _before, ...masterBefore } = before;
    const { event_exceptions: _after, ...masterAfter } = await load(clientA, id);
    expect(masterAfter).toEqual(masterBefore);
    expect(await allDayByKey(id)).toEqual({
      "2026-11-03": false,
      "2026-11-10": true,
      "2026-11-17": false,
    });
  });

  it("„Alle“ auf ganztägig: die Spalte ist gesetzt, ein einzeln geänderter Termin behält seine Uhrzeit", async () => {
    const { id, title } = await seedEvent({ recurrence: "weekly" });
    await save(
      id,
      "2026-11-10",
      "this",
      changes(title, "2026-11-10T09:00:00.000Z", "2026-11-10T10:00:00.000Z"),
    );

    await save(
      id,
      "2026-11-17",
      "all",
      changes(title, "2026-11-16T23:00:00.000Z", "2026-11-17T22:59:00.000Z", true),
    );

    const master = await load(clientA, id);
    expect(master.all_day).toBe(true);
    // Der Anker bleibt der 03.11., jetzt 00:00–23:59 Berlin.
    expect(new Date(master.start_at).toISOString()).toBe("2026-11-02T23:00:00.000Z");
    expect(new Date(master.end_at).toISOString()).toBe("2026-11-03T22:59:00.000Z");
    expect(await allDayByKey(id)).toEqual({
      "2026-11-03": true,
      "2026-11-10": false,
      "2026-11-17": true,
    });
  });
});

/** Sendet den Anlege-Aufruf zu `id` ein zweites Mal, mit sonst gleichen Werten. */
async function seedEventAgain(id: string) {
  const row = await load(clientA, id);
  await createEvent(
    {
      id,
      familyId: SEED.familyId,
      typeId: familyTypeId,
      childId: null,
      parentId: null,
      title: row.title,
      startAt: START,
      endAt: END,
      allDay: false,
      timezone: "Europe/Berlin",
      location: null,
      description: null,
      recurrence: "none",
      recurrenceCount: null,
      createdBy: SEED.parentA,
    },
    clientA,
  );
}

describe("createEvent gegen die lokale Instanz", () => {
  it("zweimal mit derselben id legt genau einen Termin an", async () => {
    const { id } = await seedEvent();
    await seedEventAgain(id);

    const { data, error } = await admin.from("events").select("id").eq("id", id);
    if (error) throw error;
    expect(data).toHaveLength(1);
  });

  it("mit der id eines Termins der Fremdfamilie: Fehler, der Fremdtermin bleibt unberührt", async () => {
    const before = await admin.from("events").select("*").eq("id", SEED.foreignEvent).single();
    if (before.error) throw before.error;

    // Kein `.rejects`: `@typescript-eslint/await-thenable` kennt es bei @types/bun nicht.
    const failure = await createEvent(
      {
        id: SEED.foreignEvent,
        familyId: SEED.familyId,
        typeId: familyTypeId,
        childId: null,
        parentId: null,
        title: `${RUN} Übernahme`,
        startAt: START,
        endAt: END,
        allDay: false,
        timezone: "Europe/Berlin",
        location: null,
        description: null,
        recurrence: "none",
        recurrenceCount: null,
        createdBy: SEED.parentA,
      },
      clientA,
    ).catch((err: unknown) => err);
    // Die Fehlerart von `createEvent` für diesen Fall: kein PostgREST-Fehler (kein
    // `code`), sondern der eigene Wurf der Sichtbarkeitsprüfung.
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toContain("gehört einem fremden Termin");

    const after = await admin.from("events").select("*").eq("id", SEED.foreignEvent).single();
    if (after.error) throw after.error;
    expect(after.data).toEqual(before.data);
    const { data: stray } = await admin.from("events").select("id").like("title", `${RUN}%`);
    expect(stray).toHaveLength(0);
  });
});

describe("events_in_range gegen die lokale Instanz", () => {
  const AUGUST_START = new Date("2026-08-01T00:00:00Z");
  const AUGUST_END = new Date("2026-08-31T23:59:59Z");

  it("Serie bis Juni, eine Occurrence per Override im August: im August geladen, mit beiden Relationen", async () => {
    // Montags 16:00 Berlin. `rrule_until` setzt `createEvent` nicht, deshalb der Admin danach;
    // ohne das Ende im Juni fände schon das alte Prädikat die Serie.
    const { id } = await seedEvent({
      recurrence: "weekly",
      startAt: "2026-06-01T14:00:00.000Z",
      endAt: "2026-06-01T15:00:00.000Z",
    });
    const until = await admin
      .from("events")
      .update({ rrule_until: "2026-06-30T23:59:59.000Z" })
      .eq("id", id);
    if (until.error) throw until.error;
    const { error } = await admin.from("event_exceptions").insert({
      event_id: id,
      occurrence_date: "2026-06-22",
      action: "modified",
      override: { start_at: "2026-08-10T07:00:00.000Z", end_at: "2026-08-10T08:00:00.000Z" },
    });
    if (error) throw error;

    const rows = await fetchEventsInRange(AUGUST_START, AUGUST_END, clientA);

    const row = rows.find((r) => r.id === id);
    if (!row) throw new Error(`Serie ${id} fehlt im August`);
    expect(row.event_exceptions).toHaveLength(1);
    expect(row.event_types?.id).toBe(familyTypeId);
  });

  it("ein Termin der Fremdfamilie im selben Fenster: nicht im Ergebnis von A", async () => {
    // Der Titel mit `RUN` fängt ihn im Aufräumen.
    const { data, error } = await admin
      .from("events")
      .insert({
        family_id: SEED.foreignFamilyId,
        type_id: familyTypeId,
        title: `${RUN} fremd`,
        start_at: "2026-08-10T07:00:00.000Z",
        end_at: "2026-08-10T08:00:00.000Z",
        timezone: "Europe/Berlin",
      })
      .select("id")
      .single();
    if (error) throw error;

    const rows = await fetchEventsInRange(AUGUST_START, AUGUST_END, clientA);

    expect(rows.map((r) => r.id)).not.toContain(data.id);
  });
});

describe("Eigene Fassung am ersten Serientermin", () => {
  it("„dieser und folgende“ über einem fremden Override: sie gilt dort, die Absage bleibt", async () => {
    const { id } = await seedEvent({ recurrence: "weekly" });
    await seedException(id, "2026-11-03", `${RUN} fremd`);
    const cancel = await admin
      .from("event_exceptions")
      .insert({ event_id: id, occurrence_date: "2026-11-17", action: "cancelled" });
    if (cancel.error) throw cancel.error;
    const mine = `${RUN} meine`;

    // Der Stand nach „Deine Fassung speichern“: frische Version, Formular ohne Override.
    await updateEvent(
      {
        scope: "forward",
        eventId: id,
        occurrenceKey: "2026-11-03",
        isRecurring: true,
        baseVersion: occurrenceVersion(await load(clientA, id), "2026-11-03"),
        requestId: crypto.randomUUID(),
        changes: changes(mine),
        timezone: "Europe/Berlin",
      },
      depsFor(clientA),
    );

    const seen = expandEvents(
      [await load(clientB, id)],
      new Date("2026-11-01T00:00:00.000Z"),
      new Date("2026-11-25T00:00:00.000Z"),
      lightTheme,
    );
    expect(seen.map((o) => [o.occurrenceKey, o.title])).toEqual([
      ["2026-11-03", mine],
      ["2026-11-10", mine],
      ["2026-11-24", mine],
    ]);
  });
});
