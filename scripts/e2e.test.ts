import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Wie startcheck.test.ts: Das Skript wechselt in seine Repo-Wurzel, als Kopie
// unter <tmp>/scripts/ ist das Temp-Verzeichnis die Wurzel. adb, maestro und
// supabase sind Attrappen vorn im PATH, die ihre Aufrufe nach $FAKE_DIR/calls
// protokollieren. Kein echtes Gerät, keine echte Supabase.
let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "e2e-"));
  mkdirSync(join(root, "scripts"));
  copyFileSync(join(import.meta.dir, "e2e.sh"), join(root, "scripts", "e2e.sh"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function artifact(name: string) {
  return join(root, "e2e-artifacts", name);
}

function writeResult(content: string) {
  mkdirSync(join(root, "e2e-artifacts"), { recursive: true });
  writeFileSync(artifact("result"), `${content}\n`);
}

const okEnv = {
  SETUP_OUTCOME: "success",
  SUPABASE_OUTCOME: "success",
  BUILD_OUTCOME: "success",
  KVM_OUTCOME: "success",
  MAESTRO_OUTCOME: "success",
};

function verdict(env: Record<string, string> = {}) {
  const proc = Bun.spawnSync(["bash", join(root, "scripts", "e2e.sh"), "verdict"], {
    cwd: root,
    env: { ...process.env, ...okEnv, ...env },
  });
  return { exitCode: proc.exitCode, stdout: proc.stdout.toString() };
}

describe("e2e.sh verdict", () => {
  test("Einrichtung gescheitert: Prüfumgebung", () => {
    writeResult("ok");
    const run = verdict({ SETUP_OUTCOME: "failure" });
    expect(run.exitCode).toBe(1);
    expect(run.stdout).toContain("::error title=E2E · Prüfumgebung::");
    expect(run.stdout).toContain("Einrichtung");
  });

  test("Supabase gescheitert: Prüfumgebung", () => {
    const run = verdict({ SUPABASE_OUTCOME: "failure" });
    expect(run.exitCode).toBe(1);
    expect(run.stdout).toContain("::error title=E2E · Prüfumgebung::");
    expect(run.stdout).toContain("Supabase");
  });

  test("Build gescheitert: App", () => {
    const run = verdict({ BUILD_OUTCOME: "failure" });
    expect(run.exitCode).toBe(1);
    expect(run.stdout).toContain("::error title=E2E · App::");
    expect(run.stdout).toContain("Gradle");
  });

  test("KVM gescheitert: Prüfumgebung", () => {
    const run = verdict({ KVM_OUTCOME: "failure" });
    expect(run.exitCode).toBe(1);
    expect(run.stdout).toContain("::error title=E2E · Prüfumgebung::");
    expect(run.stdout).toContain("KVM");
  });

  test("Maestro-Installation gescheitert: Prüfumgebung", () => {
    const run = verdict({ MAESTRO_OUTCOME: "failure" });
    expect(run.exitCode).toBe(1);
    expect(run.stdout).toContain("::error title=E2E · Prüfumgebung::");
    expect(run.stdout).toContain("Maestro");
  });

  test("result fehlt: Prüfumgebung, Emulator bootete nicht", () => {
    const run = verdict();
    expect(run.exitCode).toBe(1);
    expect(run.stdout).toContain("::error title=E2E · Prüfumgebung::");
    expect(run.stdout).toContain("Emulator");
  });

  test("Supabase gescheitert, result fehlt: Supabase, nicht Emulator", () => {
    const run = verdict({ SUPABASE_OUTCOME: "failure" });
    expect(run.stdout).toContain("Supabase");
    expect(run.stdout).not.toContain("Emulator");
  });

  test("result env: Prüfumgebung mit Verweis auf flow-N.log", () => {
    writeResult("env");
    const run = verdict();
    expect(run.exitCode).toBe(1);
    expect(run.stdout).toContain("::error title=E2E · Prüfumgebung::");
    expect(run.stdout).toContain("flow-N.log");
  });

  test("result ok: grün, keine Annotation", () => {
    writeResult("ok");
    const run = verdict();
    expect(run.exitCode).toBe(0);
    expect(run.stdout).not.toContain("::error");
  });

  test("result fail: App", () => {
    writeResult("fail");
    const run = verdict();
    expect(run.exitCode).toBe(1);
    expect(run.stdout).toContain("::error title=E2E · App::");
    expect(run.stdout).toContain("e2e-android");
  });

  test("unbekannter Inhalt zählt als App", () => {
    writeResult("garbage");
    const run = verdict();
    expect(run.exitCode).toBe(1);
    expect(run.stdout).toContain("::error title=E2E · App::");
  });
});

// Die Attrappe `maestro` meldet Fehler in der Form, in der Maestro sie wirklich
// ausgibt: Die Meldung aus `throw` steht hinter dem Präfix der JS-Ausnahme,
// nicht am Zeilenanfang.
const fakes: Record<string, string> = {
  adb: `#!/usr/bin/env bash
echo "adb $*" >>"$FAKE_DIR/calls"
case "$1" in
  exec-out) echo png ;;
  logcat) [ "$2" = -d ] && echo log ;;
  install) [ -z "\${FAKE_INSTALL_FAILS:-}" ] || exit 1 ;;
esac
exit 0
`,
  supabase: `#!/usr/bin/env bash
echo "supabase $*" >>"$FAKE_DIR/calls"
if [ "$1 $2 $3" = "status -o env" ] && [ -z "\${FAKE_NO_KEY:-}" ]; then
  echo 'API_URL="http://127.0.0.1:54321"'
  echo 'PUBLISHABLE_KEY="sb_publishable_fake"'
fi
exit 0
`,
  maestro: `#!/usr/bin/env bash
echo "maestro $*" >>"$FAKE_DIR/calls"
[ "$1" = test ] || exit 0
cat "$FAKE_DIR/e2e-artifacts/result" >>"$FAKE_DIR/result-during-flow"
while [ "$#" -gt 0 ]; do
  [ "$1" = --debug-output ] && mkdir -p "$2" && debug_dir="$2"
  shift
done
flows=$(( $(cat "$FAKE_DIR/flows" 2>/dev/null || echo 0) + 1 ))
echo "$flows" >"$FAKE_DIR/flows"
if [ "$flows" -le "$FAKE_FLOW_FAILS" ]; then
  case " $FAKE_FLOW_ENV_FAILS " in
    *" $flows "*) echo "maestro.js.JsEvaluationException: Error: Umgebung: Server nicht erreichbar" ;;
    *) echo "maestro.js.JsEvaluationException: Error: App: Aufgabe blieb stehen" ;;
  esac
  exit 1
fi
if [ -n "\${FAKE_FLUSH_MS:-}" ]; then
  echo "12:07:37.901 [ INFO] maestro.orchestra.Orchestra.executeCommands: logMessages=[Flush nach $FAKE_FLUSH_MS ms], x" >"$debug_dir/maestro.log"
  echo "12:07:38.158 [ INFO] maestro.orchestra.Orchestra.executeCommands\$lambda\$26\$lambda\$24: JsConsole: Flush nach $FAKE_FLUSH_MS ms" >>"$debug_dir/maestro.log"
fi
exit 0
`,
};

function runE2e(flowFails: number, envFails = "", extra: Record<string, string> = {}) {
  const proc = Bun.spawnSync(["bash", join(root, "scripts", "e2e.sh"), "run", "app.apk"], {
    cwd: root,
    env: {
      ...process.env,
      PATH: `${join(root, "bin")}:${process.env.PATH}`,
      FAKE_DIR: root,
      FAKE_FLOW_FAILS: String(flowFails),
      FAKE_FLOW_ENV_FAILS: envFails,
      ...extra,
    },
  });
  return {
    exitCode: proc.exitCode,
    stdout: proc.stdout.toString(),
    stderr: proc.stderr.toString(),
    result: readFileSync(artifact("result"), "utf8"),
    calls: readFileSync(join(root, "calls"), "utf8").trimEnd().split("\n"),
  };
}

describe("e2e.sh run", () => {
  beforeEach(() => {
    mkdirSync(join(root, "bin"));
    for (const [name, script] of Object.entries(fakes)) {
      writeFileSync(join(root, "bin", name), script, { mode: 0o755 });
    }
  });

  test("grün im ersten Versuch: ok, Key an Maestro, adb reverse vor dem Flow", () => {
    const run = runE2e(0);
    expect(run.exitCode).toBe(0);
    expect(run.result).toBe("ok\n");
    const flowIndex = run.calls.findIndex((call) =>
      call.includes("maestro test -e SUPABASE_KEY=sb_publishable_fake"),
    );
    expect(flowIndex).toBeGreaterThan(-1);
    expect(run.calls[flowIndex]).toContain("flush.yaml");
    const reverseIndex = run.calls.indexOf("adb reverse tcp:54321 tcp:54321");
    expect(reverseIndex).toBeGreaterThan(-1);
    expect(reverseIndex).toBeLessThan(flowIndex);
    expect(run.calls.some((call) => call.startsWith("supabase db reset"))).toBe(false);
    expect(run.stdout).not.toContain("::warning");
  });

  test("während des Flows steht fail in result", () => {
    runE2e(0);
    expect(readFileSync(join(root, "result-during-flow"), "utf8")).toBe("fail\n");
  });

  test("erster Versuch scheitert, zweiter besteht: db reset dazwischen, Warnung", () => {
    const run = runE2e(1, "1");
    expect(run.exitCode).toBe(0);
    expect(run.result).toBe("ok\n");
    expect(run.stdout).toContain(
      "::warning title=E2E::erster Versuch fehlgeschlagen, zweiter läuft",
    );
    const resets = run.calls.filter((call) => call === "supabase db reset");
    expect(resets).toHaveLength(1);
    const flows = run.calls.flatMap((call, i) => (call.startsWith("maestro test") ? [i] : []));
    expect(flows).toHaveLength(2);
    const resetIndex = run.calls.indexOf("supabase db reset");
    expect(resetIndex).toBeGreaterThan(flows[0]!);
    expect(resetIndex).toBeLessThan(flows[1]!);
    expect(existsSync(artifact("screen-1.png"))).toBe(true);
    expect(existsSync(artifact("device-1.log"))).toBe(true);
  });

  test("beide scheitern als App: fail, Exit 1 (pipefail trägt den Maestro-Exit durch tee)", () => {
    const run = runE2e(2);
    expect(run.exitCode).toBe(1);
    expect(run.result).toBe("fail\n");
    expect(readFileSync(artifact("flow-2.log"), "utf8")).toContain("App:");
    expect(existsSync(artifact("device-2.log"))).toBe(true);
    expect(run.calls.filter((call) => call.startsWith("maestro test"))).toHaveLength(2);
  });

  test("beide scheitern mit Umgebung: env", () => {
    const run = runE2e(2, "1 2");
    expect(run.exitCode).toBe(1);
    expect(run.result).toBe("env\n");
  });

  test("erst App, dann Umgebung: fail", () => {
    const run = runE2e(2, "2");
    expect(run.exitCode).toBe(1);
    expect(run.result).toBe("fail\n");
  });

  test("grün im ersten Versuch: Flush-Zeit als Notice", () => {
    const run = runE2e(0, "", { FAKE_FLUSH_MS: "3421" });
    expect(run.exitCode).toBe(0);
    expect(run.result).toBe("ok\n");
    expect(run.stdout).toContain("::notice title=E2E::Flush nach 3421 ms (Versuch 1)");
  });

  test("grün im zweiten Versuch: Notice nennt Versuch 2", () => {
    const run = runE2e(1, "1", { FAKE_FLUSH_MS: "3900" });
    expect(run.stdout).toContain("::notice title=E2E::Flush nach 3900 ms (Versuch 2)");
    expect(run.stdout.split("\n").filter((line) => line.startsWith("::notice"))).toHaveLength(1);
  });

  test("grün ohne Flush-Zeile im Log: ok bleibt, Hinweis auf stderr", () => {
    const run = runE2e(0);
    expect(run.exitCode).toBe(0);
    expect(run.result).toBe("ok\n");
    expect(run.stdout).not.toContain("::notice");
    expect(run.stderr).toContain(
      "Flush-Zeit nicht in e2e-artifacts/maestro-1/maestro.log gefunden",
    );
  });

  test("alte Logs eines früheren Laufs färben das Urteil nicht", () => {
    mkdirSync(join(root, "e2e-artifacts"));
    for (const name of ["flow-1.log", "flow-2.log"]) {
      writeFileSync(artifact(name), "Error: Umgebung: Server nicht erreichbar\n");
    }
    const run = runE2e(0, "", { FAKE_INSTALL_FAILS: "1" });
    expect(run.exitCode).toBe(1);
    expect(run.result).toBe("fail\n");
  });

  test("kein Key: env, nichts installiert", () => {
    const run = runE2e(0, "", { FAKE_NO_KEY: "1" });
    expect(run.exitCode).toBe(1);
    expect(run.result).toBe("env\n");
    expect(run.stderr).toContain("Umgebung: kein PUBLISHABLE_KEY aus supabase status");
    expect(run.calls.some((call) => call.startsWith("adb install"))).toBe(false);
    expect(run.calls.some((call) => call.startsWith("maestro test"))).toBe(false);
  });
});
