import { fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import { useToastStore } from "@/app-sections/shared";
import i18n from "@/features/i18n";
import { refocus } from "@/testing/focusEffect";
import { renderScreen } from "@/testing/renderScreen";
import { tapTwice } from "@/testing/tapTwice";

import { NewPasswordScreen } from "./NewPasswordScreen";

const mockUpdate = { mutateAsync: jest.fn(), isPending: false, error: null };
const mockSignOut = { mutateAsync: jest.fn(), isPending: false, error: null };

jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useUpdatePassword: () => mockUpdate,
  useSignOut: () => mockSignOut,
}));

jest.mock("expo-router", () => ({
  useFocusEffect:
    jest.requireActual<typeof import("@/testing/focusEffect")>("@/testing/focusEffect")
      .useFocusEffectMock,
  router: { replace: jest.fn() },
}));

async function fill() {
  await renderScreen(<NewPasswordScreen />);
  await fireEvent.changeText(
    screen.getByLabelText(i18n.t("auth.newPassword.newField")),
    "Sicher#2026",
  );
  await fireEvent.changeText(
    screen.getByLabelText(i18n.t("auth.newPassword.confirmField")),
    "Sicher#2026",
  );
}

async function submit() {
  await fill();
  await fireEvent.press(screen.getByText(i18n.t("auth.newPassword.save")));
}

describe("NewPasswordScreen: Erfolgsmeldung", () => {
  beforeEach(() => {
    useToastStore.getState().clear();
    jest.clearAllMocks();
    mockUpdate.mutateAsync.mockResolvedValue(undefined);
    mockSignOut.mutateAsync.mockResolvedValue(undefined);
  });

  it("meldet den Passwortwechsel als success-Toast und wechselt zum Login", async () => {
    await submit();
    expect(useToastStore.getState().toasts[0]).toMatchObject({
      title: i18n.t("auth.newPassword.saved"),
      variant: "success",
      position: "top",
    });
    // `local` entfernt die Sitzung auch ohne Netz; sonst hielte `AuthGate` den Nutzer hier fest.
    expect(mockSignOut.mutateAsync).toHaveBeenCalledWith("local");
    expect(router.replace).toHaveBeenCalledWith("/(auth)/login");
  });

  it("zeigt den Toast auch, wenn das Abmelden scheitert", async () => {
    mockSignOut.mutateAsync.mockRejectedValue(new Error("signOut"));
    await submit();
    expect(useToastStore.getState().toasts).toHaveLength(1);
    expect(router.replace).toHaveBeenCalledWith("/(auth)/login");
  });

  it("ohne gespeichertes Passwort kein Toast", async () => {
    mockUpdate.mutateAsync.mockRejectedValue(new Error("update"));
    await submit();
    expect(useToastStore.getState().toasts).toHaveLength(0);
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe("NewPasswordScreen: Sperre", () => {
  const saveButton = () => screen.getByRole("button", { name: i18n.t("auth.newPassword.save") });

  beforeEach(() => {
    jest.clearAllMocks();
    mockUpdate.mutateAsync.mockResolvedValue(undefined);
    mockSignOut.mutateAsync.mockResolvedValue(undefined);
  });

  it("Doppeltipp: ein Update, ein replace", async () => {
    await fill();
    await tapTwice(saveButton());
    expect(mockUpdate.mutateAsync).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledTimes(1);
  });

  it("Speichern scheitert: erneuter Tipp speichert", async () => {
    mockUpdate.mutateAsync.mockRejectedValueOnce(new Error("update"));
    await fill();
    await fireEvent.press(saveButton());
    await fireEvent.press(saveButton());
    expect(mockUpdate.mutateAsync).toHaveBeenCalledTimes(2);
  });

  it("Abmelden scheitert: trotzdem replace, Speichern bleibt bis refocus gesperrt", async () => {
    mockSignOut.mutateAsync.mockRejectedValue(new Error("signOut"));
    await fill();
    await fireEvent.press(saveButton());
    expect(router.replace).toHaveBeenCalledTimes(1);
    await fireEvent.press(saveButton());
    expect(mockUpdate.mutateAsync).toHaveBeenCalledTimes(1);
    await refocus();
    await fireEvent.press(saveButton());
    expect(mockUpdate.mutateAsync).toHaveBeenCalledTimes(2);
  });
});
