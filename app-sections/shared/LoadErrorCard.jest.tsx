import { fireEvent, screen } from "@testing-library/react-native";

import { renderScreen } from "@/testing/renderScreen";

import { LoadErrorCard } from "./LoadErrorCard";

describe("LoadErrorCard", () => {
  const retry = () => screen.getByRole("button", { name: "Erneut versuchen" });

  it("zeigt den Text, ein Druck lädt einmal neu", async () => {
    const onRetry = jest.fn();
    await renderScreen(<LoadErrorCard message="Ging schief." retrying={false} onRetry={onRetry} />);

    expect(screen.getByText("Ging schief.")).toBeTruthy();
    await fireEvent.press(retry());
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("ist während des Versuchs gesperrt und behält die Beschriftung", async () => {
    const onRetry = jest.fn();
    await renderScreen(<LoadErrorCard message="Ging schief." retrying onRetry={onRetry} />);

    await fireEvent.press(retry());
    expect(onRetry).not.toHaveBeenCalled();
  });
});
