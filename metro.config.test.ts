/**
 * `EXPO_NO_DOTENV` muss auch das Dev-Bundle erreichen. Expo beachtet den Schalter nur beim Laden
 * der `.env*`-Dateien in `process.env`; im Dev-Bundle zieht `expo/virtual/env` sie trotzdem per
 * `require.context` hinein und legt `.env.local` über die Prozessumgebung. Ein Dev-Server gegen die
 * lokale Supabase spräche dann mit live. Fiele die Bedingung in `metro.config.js` still weg, bliebe
 * nur noch die Bundle-Prüfung beim Start als Sperre (SETUP.md §7).
 *
 * Läuft in einem eigenen Prozess, weil `metro.config.js` die Umgebung beim Laden liest.
 */
import { expect, test } from "bun:test";

const root = import.meta.dir;

const probe = `
const { resolver } = require("./metro.config.js");
const paths = JSON.parse(process.env.PROBE_PATHS);
console.log(JSON.stringify(paths.filter((p) => resolver.blockList.some((r) => r.test(p)))));
`;

function blocked(noDotenv: string | undefined, paths: string[]): string[] {
  const env: Record<string, string | undefined> = {
    ...process.env,
    PROBE_PATHS: JSON.stringify(paths),
  };
  delete env.EXPO_NO_DOTENV;
  if (noDotenv !== undefined) env.EXPO_NO_DOTENV = noDotenv;
  const run = Bun.spawnSync([process.execPath, "-e", probe], { cwd: root, env });
  expect(run.stderr.toString()).toBe("");
  return JSON.parse(run.stdout.toString()) as string[];
}

const dotenvFiles = [`${root}/.env.local`, `${root}/.env`, ".env.local"];
const neighbours = [`${root}/expo-env.d.ts`, `${root}/features/supabase/client.ts`];

test("EXPO_NO_DOTENV=1 nimmt die .env*-Dateien aus Metros Datei-Index, sonst nichts", () => {
  expect(blocked("1", [...dotenvFiles, ...neighbours])).toEqual(dotenvFiles);
  expect(blocked("true", dotenvFiles)).toEqual(dotenvFiles);
});

test("ohne EXPO_NO_DOTENV oder mit 0 bleiben die .env*-Dateien im Index", () => {
  expect(blocked(undefined, dotenvFiles)).toEqual([]);
  expect(blocked("0", dotenvFiles)).toEqual([]);
});
