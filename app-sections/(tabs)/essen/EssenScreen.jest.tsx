import { screen } from "@testing-library/react-native";

import { useSessionStore } from "@/features/auth";
import { useRealtimeStatusStore } from "@/features/realtime";
import { renderScreen } from "@/testing/renderScreen";

import { EssenScreen } from "./EssenScreen";

jest.mock("expo-router", () => ({
  useFocusEffect:
    jest.requireActual<typeof import("@/testing/focusEffect")>("@/testing/focusEffect")
      .useFocusEffectMock,
  router: { push: jest.fn() },
}));

describe("EssenScreen: Verbindungshinweis", () => {
  // Ohne Sitzung ruhen alle Familien-Queries, der Hinweis hängt nur am Store.
  beforeEach(() => {
    useSessionStore.setState({ session: null });
    useRealtimeStatusStore.setState({ degraded: false });
  });

  it.each([
    [true, 1],
    [false, 0],
  ])("degraded %s", async (degraded, anzahl) => {
    useRealtimeStatusStore.setState({ degraded });
    await renderScreen(<EssenScreen />);
    expect(screen.queryAllByText("Keine Verbindung")).toHaveLength(anzahl);
  });
});
