import { screen } from "@testing-library/react-native";

import { useSessionStore } from "@/features/auth/session";
import { renderScreen } from "@/testing/renderScreen";

import { ConflictDialogHost } from "./ConflictDialogHost";
import { useConflictStore } from "./conflictStore";

beforeEach(() => {
  useConflictStore.getState().show({
    title: "Gleichzeitig bearbeitet",
    body: "b",
    rows: [],
    keepMineLabel: "mine",
    keepTheirsLabel: "theirs",
    onKeepMine: () => {},
  });
});

afterEach(() => useConflictStore.setState({ queue: [] }));

describe("ConflictDialogHost", () => {
  it("zeigt den wartenden Konflikt mit Sitzung", async () => {
    await renderScreen(<ConflictDialogHost />);
    expect(screen.getByText("Gleichzeitig bearbeitet")).toBeTruthy();
  });

  it("zeichnet ohne Sitzung nichts", async () => {
    useSessionStore.setState({ session: null });
    await renderScreen(<ConflictDialogHost />);
    expect(screen.queryByText("Gleichzeitig bearbeitet")).toBeNull();
  });
});
