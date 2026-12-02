import type { PostgrestError } from "@supabase/supabase-js";

/**
 * Die Antwort einer Listen-Abfrage, wie sie zur Laufzeit ankommen kann — als
 * Annotation an `const { data, error }: RowsResponse<…> = await …`.
 *
 * supabase-js typisiert `data` nach `if (error) throw error` als nicht-null.
 * postgrest-js lässt `data` aber ohne Fehler auf `null`, wenn die Antwort keinen
 * Body hat (2xx oder 404 ohne Body, etwa von einem Proxy). Die `data ?? []` der
 * Abfragen fangen genau diesen Fall; ohne die Annotation hielte
 * `@typescript-eslint/no-unnecessary-condition` sie für tot.
 */
export type RowsResponse<T> = { data: T[] | null; error: PostgrestError | null };
