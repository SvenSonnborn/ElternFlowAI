import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";

// server.js läuft in Maestro unter GraalJS mit Globals statt Imports. Hier läuft
// es in einem vm-Kontext mit gefälschtem `http` und gefälschter Uhr: Jeder
// Request stellt die Uhr um seine Latenz vor, so lässt sich die Fristregel
// (gesendet vor, empfangen nach dem Request) ohne echte Wartezeit prüfen.
const repo = join(import.meta.dir, "..");
const source = readFileSync(join(repo, ".maestro/e2e/server.js"), "utf8");

type Reply = { status: number; body: string };
type Call = { method: string; url: string; headers: Record<string, string> };

const row = JSON.stringify([{ id: "t1" }]);
const empty = "[]";

function run(
  vars: Record<string, unknown>,
  replies: Reply[] = [],
  opts: { clock?: number; latency?: number } = {},
) {
  let clock = opts.clock ?? 0;
  const latency = opts.latency ?? 0;
  const calls: Call[] = [];
  const queue = [...replies];
  const request =
    (method: string) => (url: string, init?: { headers?: Record<string, string> }) => {
      calls.push({ method, url, headers: init?.headers ?? {} });
      clock += latency;
      // Die letzte Antwort bleibt stehen, so wiederholt sich ein Poll.
      const reply = queue.length > 1 ? queue.shift() : queue[0];
      if (!reply) throw new Error("keine Antwort in der Warteschlange");
      return reply;
    };
  const output: Record<string, unknown> = {};
  const ctx = {
    http: { get: request("GET"), post: request("POST") },
    json: JSON.parse,
    console: { log: () => undefined },
    Date: { now: () => clock },
    output,
    SUPABASE_URL: "http://127.0.0.1:54321",
    SUPABASE_KEY: "key",
    TASK_ID: "t1",
    E2E_EMAIL: "a@test.local",
    E2E_PASSWORD: "pw",
    UNDO_WINDOW_MS: "5000",
    ...vars,
  };
  const go = () => {
    runInNewContext(source, ctx);
  };
  return { go, calls, output };
}

const login: Reply = { status: 200, body: JSON.stringify({ access_token: "tok" }) };

describe("server.js seed", () => {
  test("meldet sich an und merkt sich das Token", () => {
    const { go, calls, output } = run({ STEP: "seed" }, [login, { status: 200, body: row }]);
    go();
    expect(calls[0]!.method).toBe("POST");
    expect(calls[0]!.url).toContain("/auth/v1/token?grant_type=password");
    expect(calls[0]!.headers.apikey).toBe("key");
    expect(calls[1]!.method).toBe("GET");
    expect(calls[1]!.url).toContain("/rest/v1/tasks?id=eq.t1&select=id");
    expect(calls[1]!.headers.Authorization).toBe("Bearer tok");
    expect(output.token).toBe("tok");
  });

  test("Aufgabe fehlt → Umgebung mit Hinweis auf db reset", () => {
    const { go } = run({ STEP: "seed" }, [login, { status: 200, body: empty }]);
    expect(go).toThrow(/^Umgebung: .*supabase db reset/);
  });

  test("Anmeldung scheitert → Umgebung", () => {
    const { go } = run({ STEP: "seed" }, [{ status: 400, body: "{}" }]);
    expect(go).toThrow(/^Umgebung: Anmeldung als a@test.local scheiterte \(HTTP 400\)/);
  });

  test("Aufgaben-Abfrage scheitert → Umgebung", () => {
    const { go } = run({ STEP: "seed" }, [login, { status: 500, body: "" }]);
    expect(go).toThrow(/^Umgebung: REST-Abfrage scheiterte \(HTTP 500\)/);
  });
});

describe("server.js Vorprüfungen", () => {
  for (const url of [
    "https://abcdefghijklmnopqrst.supabase.co",
    "http://localhost.evil.com",
    "http://127.0.0.1.nip.io",
  ]) {
    test(`nicht lokale URL ${url} → Umgebung, kein Request`, () => {
      for (const STEP of ["seed", "flush"]) {
        const { go, calls } = run({ STEP, SUPABASE_URL: url });
        expect(go).toThrow(/^Umgebung: SUPABASE_URL ist nicht lokal/);
        expect(calls).toHaveLength(0);
      }
    });
  }

  test("localhost mit Port ist lokal", () => {
    const { go } = run({ STEP: "seed", SUPABASE_URL: "http://localhost:54321" }, [
      login,
      { status: 200, body: row },
    ]);
    expect(go).not.toThrow();
  });

  test("fehlender Key → Umgebung, kein Request", () => {
    for (const STEP of ["seed", "flush"]) {
      // Key ganz aus dem Kontext lassen, wie Maestro es bei fehlendem -e tut.
      const calls: string[] = [];
      const ctx = {
        STEP,
        http: { get: () => calls.push("get"), post: () => calls.push("post") },
        output: {},
        SUPABASE_URL: "http://127.0.0.1:54321",
      };
      expect(() => {
        runInNewContext(source, ctx);
      }).toThrow(/^Umgebung: SUPABASE_KEY fehlt/);
      expect(calls).toHaveLength(0);
    }
  });

  test("leerer Key → Umgebung, kein Request", () => {
    const { go, calls } = run({ STEP: "seed", SUPABASE_KEY: "" });
    expect(go).toThrow(/^Umgebung: SUPABASE_KEY fehlt, mit -e SUPABASE_KEY=… übergeben/);
    expect(calls).toHaveLength(0);
  });
});

describe("server.js flush", () => {
  const flush = (replies: Reply[], opts: { clock?: number; latency?: number } = {}) => {
    const r = run({ STEP: "flush" }, replies, opts);
    r.output.t0 = 0;
    r.output.token = "tok";
    return r;
  };

  test("Zeile weg vor der Frist → grün", () => {
    const { go, calls } = flush(
      [
        { status: 200, body: row },
        { status: 200, body: row },
        { status: 200, body: empty },
      ],
      { latency: 100 },
    );
    expect(go).not.toThrow();
    expect(calls).toHaveLength(3);
  });

  test("Zeile bleibt → App", () => {
    const { go } = flush([{ status: 200, body: row }], { latency: 400 });
    expect(go).toThrow(/^App: Flush kam nicht/);
  });

  test("erster Poll nach der Frist → Umgebung", () => {
    const { go, calls } = flush([{ status: 200, body: row }], { clock: 5001 });
    expect(go).toThrow(/^Umgebung: zu langsam/);
    expect(calls).toHaveLength(0);
  });

  test("leer, aber Antwort nach der Frist → Umgebung, nicht grün", () => {
    const { go } = flush([{ status: 200, body: empty }], { clock: 4900, latency: 200 });
    expect(go).toThrow(/^Umgebung: zu langsam/);
  });

  test("t0 fehlt → Umgebung, kein Request", () => {
    // Ohne t0 wäre die Frist NaN und jeder Vergleich false: Auch ein Timer-Löschen gälte als Flush.
    const { go, calls, output } = flush(
      [
        { status: 200, body: row },
        { status: 200, body: empty },
      ],
      { latency: 100 },
    );
    delete output.t0;
    expect(go).toThrow(/^Umgebung: t0 fehlt/);
    expect(calls).toHaveLength(0);
  });

  test("HTTP-Fehler → Umgebung, nie grün", () => {
    const { go } = flush([{ status: 401, body: empty }]);
    expect(go).toThrow(/^Umgebung: REST/);
  });
});

describe("flush.yaml", () => {
  const VAR = "EXPO_PUBLIC_E2E_UNDO_WINDOW_MS";
  const workflow = readFileSync(join(repo, ".github/workflows/e2e.yml"), "utf8");
  const buildValue = () => {
    const definition = new RegExp(`^\\s*${VAR}:\\s*"?(\\d+)"?`, "gm");
    const matches = [...workflow.matchAll(definition)];
    expect(matches).toHaveLength(1);
    return matches[0]![1]!;
  };

  test("UNDO_WINDOW_MS im Flow gleicht dem Wert des E2E-Builds", () => {
    const yaml = readFileSync(join(repo, ".maestro/e2e/flush.yaml"), "utf8");
    const match = /^\s*UNDO_WINDOW_MS:\s*"?(\d+)"?/m.exec(yaml);
    expect(match).not.toBeNull();
    expect(Number(match![1])).toBe(Number(buildValue()));
    expect(Number(buildValue())).toBeGreaterThan(5000);
  });

  // Kindprozess: Die Konstante wird beim Import ausgewertet, im Testprozess
  // ist das Modul längst geladen.
  test("die App übernimmt den Wert des E2E-Builds", () => {
    const value = buildValue();
    const child = Bun.spawnSync(
      [
        process.execPath,
        "-e",
        'import("./features/shared/pendingDeletes.ts").then((m) => console.log(String(m.UNDO_WINDOW_MS)))',
      ],
      { cwd: repo, env: { ...process.env, [VAR]: value } },
    );
    expect(child.stderr.toString()).toBe("");
    expect(child.stdout.toString().trim()).toBe(value);
  });
});
