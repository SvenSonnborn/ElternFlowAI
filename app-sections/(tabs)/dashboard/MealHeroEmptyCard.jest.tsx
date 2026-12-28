import { screen } from "@testing-library/react-native";

import { renderScreen } from "@/testing/renderScreen";

import { MealHeroEmptyCard } from "./MealHeroEmptyCard";

describe("MealHeroEmptyCard", () => {
  it("nennt die Mahlzeit", async () => {
    await renderScreen(<MealHeroEmptyCard slot="dinner" onPressPlan={jest.fn()} />);
    expect(screen.getByText("Für das Abendessen steht noch nichts im Wochenplan.")).toBeTruthy();
  });

  it("nennt die Mahlzeit auf Englisch", async () => {
    await renderScreen(<MealHeroEmptyCard slot="breakfast" onPressPlan={jest.fn()} />, {
      language: "en",
    });
    expect(screen.getByText("Nothing in this week's plan for breakfast yet.")).toBeTruthy();
  });

  it("sagt bei unsichtbarem Rezept nicht „nichts geplant“", async () => {
    await renderScreen(
      <MealHeroEmptyCard slot="dinner" recipeUnavailable onPressPlan={jest.fn()} />,
    );
    expect(screen.getByText("Rezept nicht verfügbar")).toBeTruthy();
    expect(screen.getByText("Abendessen")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Anderes Rezept wählen" })).toBeTruthy();
    expect(screen.queryByText("Noch nichts geplant")).toBeNull();
  });
});
