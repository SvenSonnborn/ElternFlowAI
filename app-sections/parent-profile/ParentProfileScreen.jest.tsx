import { fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import i18n from "@/features/i18n";
import { refocus } from "@/testing/focusEffect";
import { renderScreen } from "@/testing/renderScreen";
import { tapTwice } from "@/testing/tapTwice";

import { ParentProfileScreen } from "./ParentProfileScreen";

const mockMutation = { mutateAsync: jest.fn(), isPending: false, error: null };

jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useSession: () => ({ session: { user: { email: "anna@example.com" } } }),
  useCurrentParent: () => ({
    data: { id: "p1", family_id: "f1" },
    isLoading: false,
    isLoadingError: false,
  }),
  useParent: () => ({
    data: { id: "p1", name: "Anna", short: "A", color: "#14B8A6" },
    isLoading: false,
    isLoadingError: false,
  }),
  useUpdateParent: () => mockMutation,
}));

jest.mock("expo-router", () => ({
  useFocusEffect:
    jest.requireActual<typeof import("@/testing/focusEffect")>("@/testing/focusEffect")
      .useFocusEffectMock,
  useLocalSearchParams: () => ({ id: "p1" }),
  router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn(), push: jest.fn() },
  Stack: { Screen: () => null },
}));

describe("ParentProfileScreen: Speichern", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockMutation.mutateAsync.mockResolvedValue(undefined);
  });

  const save = () => screen.getByRole("button", { name: i18n.t("action.save") });

  it("Doppeltipp auf Speichern: ein Update, ein back", async () => {
    await renderScreen(<ParentProfileScreen />);
    await tapTwice(save());
    expect(mockMutation.mutateAsync).toHaveBeenCalledTimes(1);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("Speichern scheitert: erneuter Tipp speichert", async () => {
    mockMutation.mutateAsync.mockRejectedValue(new Error("boom"));
    await renderScreen(<ParentProfileScreen />);
    await fireEvent.press(save());
    await fireEvent.press(save());
    expect(mockMutation.mutateAsync).toHaveBeenCalledTimes(2);
  });

  it("nach dem Speichern wirkt Speichern erst nach refocus", async () => {
    await renderScreen(<ParentProfileScreen />);
    await fireEvent.press(save());
    await fireEvent.press(save());
    expect(mockMutation.mutateAsync).toHaveBeenCalledTimes(1);
    await refocus();
    await fireEvent.press(save());
    expect(mockMutation.mutateAsync).toHaveBeenCalledTimes(2);
  });
});
