import { format } from "date-fns";
import { de, enUS } from "date-fns/locale";

/**
 * Datum im halbbreiten Formularfeld. Wochentag und Jahr passen dort nicht
 * zusammen hinein: im laufenden Jahr steht der Wochentag, sonst das Jahr.
 */
export function formatFieldDate(date: Date, today: Date, lang: "de" | "en"): string {
  const sameYear = date.getFullYear() === today.getFullYear();
  if (lang === "de") return format(date, sameYear ? "E, d. MMM" : "d. MMM yyyy", { locale: de });
  return format(date, sameYear ? "E, MMM d" : "MMM d, yyyy", { locale: enUS });
}
