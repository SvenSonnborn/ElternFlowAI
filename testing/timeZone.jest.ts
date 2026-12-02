/**
 * Wächter für jest: Die Suite läuft fest in `Europe/Berlin`, gesetzt in
 * `jest.config.js`. Fiele die Zeile still weg, liefen die Tests wieder in der
 * Zone der Shell (CI: UTC) und blieben grün, obwohl sie von ihr abhängen.
 */
test("Tests laufen in Europe/Berlin, egal welche Zone die Shell hat", () => {
  expect(new Date("2026-01-15T12:00:00Z").getTimezoneOffset()).toBe(-60);
  expect(new Date("2026-07-15T12:00:00Z").getTimezoneOffset()).toBe(-120);
  expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe("Europe/Berlin");
});
