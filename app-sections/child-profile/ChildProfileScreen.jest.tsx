import { act, fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import { useToastStore, type DateTimePickerSheetProps } from "@/app-sections/shared";
import { touchTarget } from "@/design-system";
import { NAME_MAX_LENGTH } from "@/features/auth";
import i18n from "@/features/i18n";
import { refocus } from "@/testing/focusEffect";
import { renderScreen } from "@/testing/renderScreen";
import { tapTwice } from "@/testing/tapTwice";

import { ChildProfileScreen } from "./ChildProfileScreen";

let mockPickerProps: DateTimePickerSheetProps | null = null;
let mockParams: { id?: string } = { id: "c1" };
const mockConfirm = jest.fn<Promise<boolean>, [unknown]>();
const mutation = () => ({ mutateAsync: jest.fn(), isPending: false, error: null });
const mockCreate = mutation();
const mockUpdate = mutation();
const mockDelete = mutation();

jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useCurrentParent: () => ({ data: { id: "p1", family_id: "f1" } }),
  useChild: () => ({
    data: {
      id: "c1",
      name: "Mia",
      birthday: "2018-03-01",
      color: "#14B8A6",
      school: null,
      grade: null,
      allergies: ["gluten"],
      likes: ["Nudeln"],
      dislikes: [],
    },
    isLoading: false,
    isLoadingError: false,
  }),
  useCreateChild: () => mockCreate,
  useUpdateChild: () => mockUpdate,
  useDeleteChild: () => mockDelete,
}));

jest.mock("@/app-sections/shared", () => ({
  ...jest.requireActual<typeof import("@/app-sections/shared")>("@/app-sections/shared"),
  confirmDestructive: (labels: unknown) => mockConfirm(labels),
  DateTimePickerSheet: (props: DateTimePickerSheetProps) => {
    mockPickerProps = props;
    return null;
  },
}));

jest.mock("expo-router", () => ({
  useFocusEffect:
    jest.requireActual<typeof import("@/testing/focusEffect")>("@/testing/focusEffect")
      .useFocusEffectMock,
  useLocalSearchParams: () => mockParams,
  router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn(), push: jest.fn() },
  Stack: { Screen: () => null },
}));

const box = { minWidth: touchTarget.min, minHeight: touchTarget.min };

describe("ChildProfileScreen: Tippflächen im Inhalt", () => {
  it("das Namensfeld nimmt höchstens NAME_MAX_LENGTH Zeichen an", async () => {
    await renderScreen(<ChildProfileScreen />);
    expect(screen.getByLabelText(i18n.t("child.name")).props.maxLength).toBe(NAME_MAX_LENGTH);
  });

  it("Tag-Pillen sind Knöpfe mit Namen aus dem Text und 44er-Box", async () => {
    await renderScreen(<ChildProfileScreen />);
    expect(screen.getByRole("button", { name: "Nudeln" })).toHaveStyle(box);
  });

  it("Allergie-Chips liegen in 44er-Boxen", async () => {
    await renderScreen(<ChildProfileScreen />);
    expect(screen.getByRole("checkbox", { name: i18n.t("onb.s4.allergies.gluten") })).toHaveStyle(
      box,
    );
    expect(screen.getByRole("checkbox", { name: i18n.t("onb.s4.allergies.eggs") })).toHaveStyle(
      box,
    );
  });

  it("die Farbgruppe hat einen Namen", async () => {
    await renderScreen(<ChildProfileScreen />);
    // Die Gruppe ist nicht `accessible` (sonst verschluckte sie die Farben), also
    // findet `getByRole` sie nicht; Label und Rolle prüfen wir am Element.
    const group = screen.getByLabelText(i18n.t("child.colorOption"), { exact: true });
    expect(group.props.accessibilityRole).toBe("radiogroup");
  });

  it("das Plus im Tag-Feld ist eine 44er-Box und fügt hinzu", async () => {
    await renderScreen(<ChildProfileScreen />);
    const input = screen.getByLabelText(i18n.t("child.likes"));
    await fireEvent.changeText(input, "Pizza");
    const plus = screen.getByRole("button", { name: i18n.t("child.likesAdd") });
    expect(plus).toHaveStyle(box);
    await fireEvent.press(plus);
    expect(screen.getByRole("button", { name: "Pizza" })).toBeTruthy();
  });

  it("das Tag-Feld füllt die Zeilenhöhe, damit die ganze Zeile antippbar ist", async () => {
    await renderScreen(<ChildProfileScreen />);
    expect(screen.getByLabelText(i18n.t("child.likes"))).toHaveStyle({ alignSelf: "stretch" });
  });
});

describe("ChildProfileScreen: Speichern", () => {
  beforeEach(() => {
    useToastStore.getState().clear();
    jest.clearAllMocks();
    mockParams = { id: "c1" };
    for (const m of [mockCreate, mockUpdate, mockDelete])
      m.mutateAsync.mockResolvedValue(undefined);
    mockConfirm.mockResolvedValue(true);
  });

  it("meldet das Speichern als success-Toast und geht zurück", async () => {
    await renderScreen(<ChildProfileScreen />);
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("action.save") }));
    const { toasts } = useToastStore.getState();
    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toMatchObject({
      title: i18n.t("child.saved"),
      variant: "success",
      position: "top",
    });
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  const save = () => screen.getByRole("button", { name: i18n.t("action.save") });

  it("Doppeltipp auf Speichern: ein Update, ein back", async () => {
    await renderScreen(<ChildProfileScreen />);
    await tapTwice(save());
    expect(mockUpdate.mutateAsync).toHaveBeenCalledTimes(1);
    expect(mockCreate.mutateAsync).not.toHaveBeenCalled();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("Doppeltipp auf Speichern beim Anlegen: ein Kind, ein back", async () => {
    mockParams = {};
    await renderScreen(<ChildProfileScreen />);
    await fireEvent.changeText(screen.getByLabelText(i18n.t("child.name")), "Mia");
    await act(() => mockPickerProps?.onPick(new Date(2018, 2, 1)));
    await tapTwice(save());
    expect(mockCreate.mutateAsync).toHaveBeenCalledTimes(1);
    expect(mockUpdate.mutateAsync).not.toHaveBeenCalled();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("Speichern scheitert: erneuter Tipp speichert", async () => {
    mockUpdate.mutateAsync.mockRejectedValue(new Error("boom"));
    await renderScreen(<ChildProfileScreen />);
    await fireEvent.press(save());
    await fireEvent.press(save());
    expect(mockUpdate.mutateAsync).toHaveBeenCalledTimes(2);
  });

  it("Doppeltipp auf Löschen: ein Dialog", async () => {
    await renderScreen(<ChildProfileScreen />);
    await tapTwice(screen.getByRole("button", { name: i18n.t("child.delete") }));
    expect(mockConfirm).toHaveBeenCalledTimes(1);
  });

  it("Löschen abgebrochen: Speichern wirkt sofort", async () => {
    mockConfirm.mockResolvedValue(false);
    await renderScreen(<ChildProfileScreen />);
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("child.delete") }));
    expect(mockDelete.mutateAsync).not.toHaveBeenCalled();
    await fireEvent.press(save());
    expect(mockUpdate.mutateAsync).toHaveBeenCalledTimes(1);
  });

  it("nach dem Speichern wirkt Speichern erst nach refocus", async () => {
    await renderScreen(<ChildProfileScreen />);
    await fireEvent.press(save());
    await fireEvent.press(save());
    expect(mockUpdate.mutateAsync).toHaveBeenCalledTimes(1);
    await refocus();
    await fireEvent.press(save());
    expect(mockUpdate.mutateAsync).toHaveBeenCalledTimes(2);
  });
});
