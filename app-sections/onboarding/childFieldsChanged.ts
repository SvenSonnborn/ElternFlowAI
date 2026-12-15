import type { ChildRow } from "@/features/auth";

/** Die Felder, die Schritt 4 zeigt und schreibt. */
export type ChildFields = Pick<ChildRow, "name" | "birthday" | "color" | "school" | "allergies">;

/**
 * Ob das Formular von Schritt 4 vom bereits angelegten Kind abweicht.
 *
 * Verglichen werden nur die fünf Felder, die Schritt 4 zeigt; `grade`, `likes`
 * und `dislikes` kennt das Formular nicht und reicht der Aufrufer unverändert
 * durch. `fields` muss schon so normalisiert sein, wie gespeichert würde
 * (getrimmter Name, `yyyy-MM-dd`, `school || null`); Allergien zählen als
 * Menge, die Reihenfolge des Antippens ändert nichts. Spec:
 * `docs/superpowers/specs/2026-12-15-schreib-knoepfe-sperren-design.md`.
 */
export function childFieldsChanged(created: ChildRow, fields: ChildFields): boolean {
  return (
    created.name !== fields.name ||
    created.birthday !== fields.birthday ||
    created.color !== fields.color ||
    created.school !== fields.school ||
    created.allergies.length !== fields.allergies.length ||
    !fields.allergies.every((a) => created.allergies.includes(a))
  );
}
