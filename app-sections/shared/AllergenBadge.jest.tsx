import { screen } from "@testing-library/react-native";
import { View } from "react-native";

import type { AllergenFinding, RecipeAllergenVerdict } from "@/features/meals";

import { renderScreen } from "@/testing/renderScreen";

import { AllergenBadge } from "./AllergenBadge";

function finding(key: AllergenFinding["key"], level: AllergenFinding["level"]): AllergenFinding {
  return { key, level, evidence: key };
}

const render = (verdict: RecipeAllergenVerdict) =>
  renderScreen(
    <View testID="rahmen">
      <AllergenBadge verdict={verdict} />
    </View>,
  );

describe("AllergenBadge", () => {
  it("nennt zwei Allergene der höchsten Stufe und zählt alle übrigen", async () => {
    await render({
      status: "found",
      findings: [
        finding("milk", "maybe"),
        finding("eggs", "maybe"),
        finding("soy", "maybe"),
        finding("mustard", "check"),
      ],
      alsoUnverified: false,
    });
    expect(screen.getByText("möglicherweise Milch, Eier +2")).toBeTruthy();
  });

  it("zeigt einen check-Fund als Prüfhinweis", async () => {
    await render({
      status: "found",
      findings: [finding("mustard", "check")],
      alsoUnverified: false,
    });
    expect(screen.getByText("Rezeptur prüfen: Senf")).toBeTruthy();
    expect(screen.queryByText("Allergene unbekannt")).toBeNull();
  });

  it("stellt an einem ungeprüften Rezept beide Hinweise nebeneinander", async () => {
    await render({
      status: "found",
      findings: [finding("mustard", "check")],
      alsoUnverified: true,
    });
    expect(screen.getByText("Rezeptur prüfen: Senf")).toBeTruthy();
    expect(screen.getByText("Allergene unbekannt")).toBeTruthy();
  });

  it("rendert bei safe nichts", async () => {
    await render({ status: "safe" });
    expect(screen.getByTestId("rahmen").children).toHaveLength(0);
  });
});
