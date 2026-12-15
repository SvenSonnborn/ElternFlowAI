import AsyncStorage from "@react-native-async-storage/async-storage";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";

import { useThemeStore } from "@/design-system/themeStore";
import i18n from "@/features/i18n";
import { refocus } from "@/testing/focusEffect";
import { renderScreen } from "@/testing/renderScreen";
import { tapTwice } from "@/testing/tapTwice";

import { SettingsScreen } from "./SettingsScreen";

const mockConfirm = jest.fn<Promise<boolean>, unknown[]>();
const mockShowAlert = jest.fn();
const mockSignOutMutate = jest.fn();

jest.mock("@/app-sections/shared", () => ({
  ...jest.requireActual<typeof import("@/app-sections/shared")>("@/app-sections/shared"),
  confirmDestructive: (...args: unknown[]) => mockConfirm(...args),
  showAlert: (...args: unknown[]) => {
    mockShowAlert(...args);
  },
}));

jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useSession: () => ({ session: null }),
  useCurrentParent: () => ({ data: undefined }),
  useFamilyParents: () => ({ data: undefined }),
  useFamilyChildren: () => ({ data: undefined }),
  useSignOut: () => ({ mutate: mockSignOutMutate }),
}));

jest.mock("expo-router", () => ({
  useFocusEffect:
    jest.requireActual<typeof import("@/testing/focusEffect")>("@/testing/focusEffect")
      .useFocusEffectMock,
  router: { back: jest.fn(), push: jest.fn(), canGoBack: () => true },
  Stack: { Screen: () => null },
}));

beforeEach(async () => {
  await AsyncStorage.clear();
  useThemeStore.setState({ themeName: "light" });
  // Sonst sucht ein späterer Test „Deutsch" in einer englischen Oberfläche.
  await i18n.changeLanguage("de");
});

describe("SettingsScreen: Dunkles Design ist eine Bedienstelle", () => {
  it("die Zeile ist der einzige Schalter und wechselt das Theme", async () => {
    await renderScreen(<SettingsScreen />);
    const name = i18n.t("set.darkMode");

    // Der RN-Schalter in der Zeile ist verborgen und zählt nicht mit.
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    expect(screen.getByRole("switch", { name })).not.toBeChecked();
    await fireEvent.press(screen.getByRole("switch", { name }));

    expect(useThemeStore.getState().themeName).toBe("dark");
    expect(screen.getByRole("switch", { name })).toBeChecked();
  });

  it("der Dunkelmodus-Schalter merkt die Wahl auf dem Gerät", async () => {
    await renderScreen(<SettingsScreen />);
    await fireEvent.press(screen.getByRole("switch", { name: i18n.t("set.darkMode") }));
    await waitFor(async () => expect(await AsyncStorage.getItem("settings.theme")).toBe("dark"));
  });
});

describe("SettingsScreen: Sprache", () => {
  it("die Sprachzeile wechselt auf Englisch und merkt die Wahl", async () => {
    await renderScreen(<SettingsScreen />);
    await fireEvent.press(screen.getByText("Deutsch"));
    await waitFor(async () => expect(await AsyncStorage.getItem("settings.language")).toBe("en"));
    expect(i18n.language).toBe("en");
  });
});

describe("SettingsScreen: Abmelden sperrt synchron", () => {
  const logout = () => screen.getByText(i18n.t("set.logout"));

  beforeEach(() => {
    jest.clearAllMocks();
    mockSignOutMutate.mockReset();
    mockConfirm.mockResolvedValue(true);
  });

  it("Doppeltipp auf Abmelden: ein Dialog", async () => {
    await renderScreen(<SettingsScreen />);
    await tapTwice(screen.getByRole("button", { name: new RegExp(i18n.t("set.logout")) }));
    expect(mockConfirm).toHaveBeenCalledTimes(1);
  });

  it("Abmelden abgebrochen: erneuter Tipp fragt", async () => {
    mockConfirm.mockResolvedValue(false);
    await renderScreen(<SettingsScreen />);
    await fireEvent.press(logout());
    await fireEvent.press(logout());
    expect(mockConfirm).toHaveBeenCalledTimes(2);
    expect(mockSignOutMutate).not.toHaveBeenCalled();
  });

  it("Abmelden scheitert: erneuter Tipp fragt", async () => {
    mockSignOutMutate.mockImplementation(
      (_: unknown, options: { onError: (err: Error) => void }) => {
        options.onError(Object.assign(new Error("signOut"), { code: "42501" }));
      },
    );
    await renderScreen(<SettingsScreen />);
    await fireEvent.press(logout());
    await fireEvent.press(logout());
    expect(mockShowAlert).toHaveBeenCalledTimes(2);
    expect(mockConfirm).toHaveBeenCalledTimes(2);
  });

  it("Abmelden erfolgreich: gesperrt bis refocus", async () => {
    await renderScreen(<SettingsScreen />);
    await fireEvent.press(logout());
    await fireEvent.press(logout());
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    await refocus();
    await fireEvent.press(logout());
    expect(mockConfirm).toHaveBeenCalledTimes(2);
  });
});
