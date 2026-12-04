import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const REPO = join(import.meta.dir, "..");

const FALLE = [undefined, "1", "0", "true", ""] as const;
type Wert = (typeof FALLE)[number];

/** Das Manifest-Attribut je Fall, einmal in `beforeAll` gelesen. */
const ergebnis = new Map<Wert, string | undefined>();

/**
 * Projektkopie ohne `android/`: `expo config --type introspect` liest ein
 * vorhandenes, per Prebuild erzeugtes Manifest von der Platte. Ein lokales
 * `android/` mit Klartext-Eintrag (etwa von einem früheren E2E-Bau) färbte
 * sonst jeden Fall grün oder rot, ohne dass das Plugin etwas damit zu tun hätte.
 */
let projekt = "";

function kopiereProjekt(praefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), praefix));
  for (const name of ["app.json", "package.json", "plugins", "assets"]) {
    cpSync(join(REPO, name), join(dir, name), { recursive: true });
  }
  symlinkSync(join(REPO, "node_modules"), join(dir, "node_modules"));
  return dir;
}

/**
 * Startet `expo config` mit dem Wert von `ELTERNFLOW_E2E` und liest
 * `usesCleartextTraffic` aus dem echten Manifest. Kein Mock: das Plugin muss
 * durch Expos eigenen Ladeweg laufen, sonst fiele ein nicht ladbares `.ts`
 * nicht auf.
 */
async function liesCleartext(wert: Wert, cwd = projekt): Promise<string | undefined> {
  const env: Record<string, string | undefined> = { ...process.env };
  delete env.ELTERNFLOW_E2E;
  if (wert !== undefined) env.ELTERNFLOW_E2E = wert;

  const proc = Bun.spawn(["bunx", "expo", "config", "--type", "introspect", "--json"], {
    cwd,
    env,
    stdout: "pipe",
    stderr: "pipe",
    timeout: 60_000,
    killSignal: "SIGKILL",
  });
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (code !== 0) throw new Error(`expo config endete mit ${code}: ${err}${out}`);

  // Vor dem JSON können Log-Zeilen stehen.
  const config = JSON.parse(out.slice(out.indexOf("{"))) as {
    _internal: {
      modResults: {
        android: { manifest: { manifest: { application: { $: Record<string, string> }[] } } };
      };
    };
  };
  return config._internal.modResults.android.manifest.manifest.application[0]!.$[
    "android:usesCleartextTraffic"
  ];
}

describe("withE2eCleartext", () => {
  beforeAll(async () => {
    projekt = kopiereProjekt("e2e-cleartext-");
    const werte = await Promise.all(FALLE.map((f) => liesCleartext(f)));
    FALLE.forEach((f, i) => ergebnis.set(f, werte[i]));
  }, 60_000);

  afterAll(() => rmSync(projekt, { recursive: true, force: true }));

  test("ohne ELTERNFLOW_E2E: kein usesCleartextTraffic", () =>
    expect(ergebnis.get(undefined)).toBeUndefined());
  test("ELTERNFLOW_E2E=1: usesCleartextTraffic true", () => expect(ergebnis.get("1")).toBe("true"));
  test.each(["0", "true", ""] as const)("ELTERNFLOW_E2E=%p: kein usesCleartextTraffic", (v) =>
    expect(ergebnis.get(v)).toBeUndefined(),
  );
});

describe("withE2eCleartext über einem früheren E2E-Prebuild", () => {
  let alt = "";

  beforeAll(() => {
    alt = kopiereProjekt("e2e-cleartext-alt-");
    const main = join(alt, "android", "app", "src", "main");
    mkdirSync(main, { recursive: true });
    writeFileSync(
      join(main, "AndroidManifest.xml"),
      '<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n' +
        '  <application android:name=".MainApplication" android:usesCleartextTraffic="true">\n' +
        '    <activity android:name=".MainActivity"/>\n' +
        "  </application>\n" +
        "</manifest>\n",
    );
  });

  afterAll(() => rmSync(alt, { recursive: true, force: true }));

  test("ohne ELTERNFLOW_E2E fliegt der Klartext-Eintrag raus", async () => {
    expect(await liesCleartext(undefined, alt)).toBeUndefined();
  }, 60_000);
});
