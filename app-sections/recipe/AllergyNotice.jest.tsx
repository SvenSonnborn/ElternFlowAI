import { screen } from "@testing-library/react-native";
import { View } from "react-native";

import type { RecipeAllergenVerdict } from "@/features/meals";

import { renderScreen } from "@/testing/renderScreen";

import { AllergyNotice } from "./AllergyNotice";

const render = (verdict: RecipeAllergenVerdict) =>
  renderScreen(
    <View testID="rahmen">
      <AllergyNotice verdict={verdict} />
    </View>,
  );

/** Die Ansagen der Karten in der Reihenfolge, in der sie stehen. */
const announcements = () =>
  screen.getAllByLabelText(/./).map((card) => card.props.accessibilityLabel as string);

describe("AllergyNotice", () => {
  it("zeigt eine Karte pro Stufe in der Rangfolge, ohne den Deklarationscode", async () => {
    await render({
      status: "found",
      findings: [
        { key: "milk", level: "contains", evidence: "milk" },
        { key: "sesame", level: "maybe", evidence: "Tahini" },
        {
          key: "soy",
          level: "traces",
          evidence: "Kichererbsen (kann Spuren von Soja enthalten)",
        },
        { key: "mustard", level: "check", evidence: "Currypulver" },
      ],
      alsoUnverified: false,
    });
    expect(announcements()).toEqual([
      "Enthalten: Milch. Im Rezept angegeben",
      "Möglicherweise enthalten: Sesam. Gefunden in: Tahini",
      "Spuren möglich: Soja. Kichererbsen (kann Spuren von Soja enthalten)",
      "Rezeptur prüfen: Senf. Oft enthalten in: Currypulver",
    ]);
    expect(screen.getByText("Gefunden in: Tahini")).toBeTruthy();
  });

  it("teilt eine Karte je Stufe und nennt jeden Beleg einmal", async () => {
    await render({
      status: "found",
      findings: [
        { key: "gluten", level: "maybe", evidence: "Weizenmilch" },
        { key: "milk", level: "maybe", evidence: "Weizenmilch" },
        { key: "sesame", level: "maybe", evidence: "Tahini" },
      ],
      alsoUnverified: false,
    });
    expect(announcements()).toEqual([
      "Möglicherweise enthalten: Gluten, Milch, Sesam. Gefunden in: Weizenmilch, Tahini",
    ]);
  });

  it("zeigt ein ungeprüftes Rezept als eine Karte", async () => {
    await render({ status: "unverified" });
    expect(screen.getByText("Allergene unbekannt")).toBeTruthy();
    expect(announcements()).toHaveLength(1);
  });

  it("setzt unter einen Prüfhinweis die Karte für das ungeprüfte Rezept", async () => {
    await render({
      status: "found",
      findings: [{ key: "eggs", level: "check", evidence: "Nudelpfanne" }],
      alsoUnverified: true,
    });
    expect(announcements()).toEqual([
      "Rezeptur prüfen: Eier. Oft enthalten in: Nudelpfanne",
      "Allergene unbekannt. Für dieses Rezept liegt keine geprüfte Angabe vor — schau die Zutaten bitte selbst durch.",
    ]);
  });

  it("rendert bei safe nichts, auch keinen leeren Rahmen", async () => {
    await render({ status: "safe" });
    expect(screen.getByTestId("rahmen").children).toHaveLength(0);
  });
});
