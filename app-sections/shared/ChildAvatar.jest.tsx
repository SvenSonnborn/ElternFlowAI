import { screen } from "@testing-library/react-native";

import { renderScreen } from "@/testing/renderScreen";

import { ChildAvatar } from "./ChildAvatar";

describe("ChildAvatar", () => {
  it("sagt standardmäßig den Namen an, nicht die Initialen", async () => {
    await renderScreen(<ChildAvatar name="Mia Sonnborn" color="#000" />);
    expect(screen.getByRole("image", { name: "Mia Sonnborn" })).toBeTruthy();
    expect(screen.queryByRole("image", { name: "MS" })).toBeNull();
  });

  it("mit short sagt er trotzdem den Namen an", async () => {
    await renderScreen(<ChildAvatar name="Sven" short="SV" color="#000" />);
    expect(screen.getByRole("image", { name: "Sven" })).toBeTruthy();
  });

  it("decorative ist für Screenreader versteckt", async () => {
    await renderScreen(<ChildAvatar name="Mia Sonnborn" color="#000" decorative />);
    expect(screen.queryByRole("image")).toBeNull();
    expect(screen.queryByText("MS", { includeHiddenElements: false })).toBeNull();
    expect(screen.getByText("MS", { includeHiddenElements: true })).toBeTruthy();
  });
});
