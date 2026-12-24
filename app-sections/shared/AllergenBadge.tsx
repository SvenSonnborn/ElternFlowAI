import { useTranslation } from "react-i18next";

import type { RecipeAllergenVerdict } from "@/features/meals";

import { allergenTone } from "./allergenLevels";
import { Pill } from "./Pill";

/** Mehr als zwei Labels sprengen die Zeile — der Rest wird gezählt. */
const MAX_LABELS = 2;

interface AllergenBadgeProps {
  verdict: RecipeAllergenVerdict;
}

/**
 * Übersetzt ein Urteil in eine Pille: die höchste Stufe mit ihren ersten
 * Allergenen, „+n“ zählt alle übrigen Funde, auch die niedrigerer Stufen. Eine
 * zweite sagt neben reinen Prüfhinweisen, dass das Rezept ungeprüft ist
 * (`alsoUnverified`). Beide ohne eigenen Rahmen: Der umgebende Container ordnet sie an.
 *
 * Liegt in `shared/`, weil ihn drei Oberflächen zeigen — Wochenraster,
 * Rezept-Browser und der Meal-Hero des Dashboards.
 */
export function AllergenBadge({ verdict }: AllergenBadgeProps) {
  const { t } = useTranslation();

  if (verdict.status === "safe") return null;

  const unverifiedPill = <Pill label={t("meals.allergen.unverified")} tone="ink" />;
  if (verdict.status === "unverified") return unverifiedPill;

  // `found` führt nie eine leere Liste, und der erste Fund trägt die höchste Stufe.
  const { level } = verdict.findings[0]!;
  const shown = verdict.findings.filter((finding) => finding.level === level).slice(0, MAX_LABELS);
  const rest = verdict.findings.length - shown.length;

  const list =
    shown.map((finding) => t(`onb.s4.allergies.${finding.key}`)).join(", ") +
    (rest > 0 ? ` ${t("meals.allergen.more", { n: rest })}` : "");

  return (
    <>
      <Pill label={t(`meals.allergen.${level}`, { list })} tone={allergenTone[level]} />
      {verdict.alsoUnverified ? unverifiedPill : null}
    </>
  );
}
