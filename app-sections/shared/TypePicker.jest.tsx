import { screen } from "@testing-library/react-native";

import { lightTheme } from "@/design-system/themes";
import { renderScreen } from "@/testing/renderScreen";

import { TypePicker } from "./TypePicker";

describe("TypePicker", () => {
  it("beschriftet den gewählten Typ in Textfarbe, nicht in der Typfarbe", async () => {
    await renderScreen(
      <TypePicker
        label="Typ"
        items={[{ id: "1", label: "Essen", color: "#AB70C6" }]}
        selectedId="1"
        onSelect={() => {}}
      />,
    );
    expect(screen.getByText("Essen")).toHaveStyle({ color: lightTheme.ink });
  });
});
