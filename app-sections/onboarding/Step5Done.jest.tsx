import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ThemeProvider } from "@/design-system/ThemeProvider";
import { refocus } from "@/testing/focusEffect";
import { renderScreen } from "@/testing/renderScreen";
import { tapTwice } from "@/testing/tapTwice";

import { Step5Done } from "./Step5Done";

const PARENT = { id: "p1", family_id: "f1", auth_user_id: "test-user-id", name: "Anna" };
const CHILD = { id: "c1", family_id: "f1", name: "Mia", allergies: [] as string[] };

let mockLoading = false;

jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useCurrentParent: () => ({ data: mockLoading ? undefined : PARENT, isLoading: mockLoading }),
  useFamily: () => ({ data: mockLoading ? undefined : { id: "f1" }, isLoading: mockLoading }),
  useFamilyParents: () => ({ data: mockLoading ? undefined : [PARENT], isLoading: mockLoading }),
  useFamilyChildren: () => ({ data: mockLoading ? undefined : [CHILD], isLoading: mockLoading }),
  useFamilyPendingInvitations: () => ({
    data: mockLoading ? undefined : [],
    isLoading: mockLoading,
  }),
}));

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useFocusEffect:
    jest.requireActual<typeof import("@/testing/focusEffect")>("@/testing/focusEffect")
      .useFocusEffectMock,
}));

// `rerender` ersetzt den ganzen Baum aus `renderScreen`; mit denselben Providern
// an derselben Stelle bleibt der Screen gemountet (Lade- zu Datenrender).
function gleicherBaum(queryClient: QueryClient) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, left: 0, right: 0, bottom: 34 },
      }}
    >
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <Step5Done />
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe("Step5Done", () => {
  beforeEach(() => {
    mockLoading = false;
    CHILD.allergies = [];
    jest.mocked(router.push).mockReset();
    jest.mocked(router.replace).mockReset();
  });

  it.each([
    ["de", "Mia · Erdnüsse, Milch"],
    ["en", "Mia · Peanuts, Milk"],
  ] as const)("Allergien stehen mit Namen da, nicht als Schlüssel (%s)", async (language, text) => {
    CHILD.allergies = ["peanuts", "milk"];
    await renderScreen(<Step5Done />, { language });
    expect(screen.getByText(text)).toBeOnTheScreen();
  });

  it("Doppeltipp auf Zum Dashboard: ein replace", async () => {
    await renderScreen(<Step5Done />);
    await tapTwice(screen.getByRole("button", { name: "Zum Dashboard" }));
    expect(router.replace).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith("/(tabs)");
  });

  it("nach Weiteres Kind anlegen: Zum Dashboard tut nichts bis zur Rückkehr", async () => {
    await renderScreen(<Step5Done />);
    await fireEvent.press(screen.getByRole("button", { name: "Weiteres Kind anlegen" }));
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith("/(onboarding)/4");

    await fireEvent.press(screen.getByRole("button", { name: "Zum Dashboard" }));
    expect(router.replace).not.toHaveBeenCalled();

    await refocus();
    await fireEvent.press(screen.getByRole("button", { name: "Zum Dashboard" }));
    expect(router.replace).toHaveBeenCalledTimes(1);
  });

  it("erst laden, dann Daten: Zum Dashboard geht", async () => {
    mockLoading = true;
    const { rerender, queryClient } = await renderScreen(<Step5Done />);
    mockLoading = false;
    await rerender(gleicherBaum(queryClient));

    await fireEvent.press(screen.getByRole("button", { name: "Zum Dashboard" }));
    expect(router.replace).toHaveBeenCalledTimes(1);
  });
});
