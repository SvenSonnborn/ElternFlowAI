import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import type { DateTimePickerSheetProps } from "@/app-sections/shared";

import { refocus } from "@/testing/focusEffect";
import { renderScreen } from "@/testing/renderScreen";
import { tapTwice } from "@/testing/tapTwice";

import { Step4FirstChild } from "./Step4FirstChild";

interface Response {
  data: unknown;
  error: unknown;
}

const PARENT = { id: "p1", family_id: "f1", auth_user_id: "test-user-id", name: "Anna" };

const mockInsert = jest.fn<Promise<Response>, [values: Record<string, unknown>]>();
/** Die Props des zuletzt gerenderten Pickers; über sein `onPick` wählt ein Test den Geburtstag. */
let mockPickerProps: DateTimePickerSheetProps | null = null;

jest.mock("@/app-sections/shared", () => ({
  ...jest.requireActual<typeof import("@/app-sections/shared")>("@/app-sections/shared"),
  DateTimePickerSheet: (props: DateTimePickerSheetProps) => {
    mockPickerProps = props;
    return null;
  },
}));

// Echte Kind-Mutation aus dem Barrel; gemockt ist nur der Lese-Hook, damit die
// Familie gesetzt ist.
jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useCurrentParent: () => ({ data: PARENT }),
}));

jest.mock("@/features/supabase", () => ({
  supabase: {
    from: () => ({
      insert: (values: Record<string, unknown>) => ({
        select: () => ({ single: () => mockInsert(values) }),
      }),
    }),
  },
}));

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useFocusEffect:
    jest.requireActual<typeof import("@/testing/focusEffect")>("@/testing/focusEffect")
      .useFocusEffectMock,
}));

const OK = { data: { id: "c1", family_id: "f1", name: "Mia" }, error: null };

async function tippe(name: string) {
  await fireEvent.press(screen.getByRole("button", { name }));
}

async function ausfuellen() {
  await fireEvent.changeText(screen.getByLabelText("Name"), "Mia");
  await act(() => mockPickerProps?.onPick(new Date(2019, 4, 1)));
}

describe("Step4FirstChild", () => {
  beforeEach(() => {
    mockInsert.mockReset().mockResolvedValue(OK);
    jest.mocked(router.push).mockReset();
    mockPickerProps = null;
  });

  it("Doppeltipp auf Weiter: ein Kind, ein Push", async () => {
    await renderScreen(<Step4FirstChild />);
    await ausfuellen();
    await tapTwice(screen.getByRole("button", { name: "Weiter" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/(onboarding)/5"));
    expect(mockInsert).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it("nach dem Speichern: Weiter und Überspringen tun nichts bis zur Rückkehr", async () => {
    await renderScreen(<Step4FirstChild />);
    await ausfuellen();
    await tippe("Weiter");
    await waitFor(() => expect(router.push).toHaveBeenCalledTimes(1));
    await tippe("Weiter");
    expect(mockInsert).toHaveBeenCalledTimes(1);
    await tippe("Überspringen");
    expect(router.push).toHaveBeenCalledTimes(1);
    await refocus();
    await tippe("Überspringen");
    expect(router.push).toHaveBeenCalledTimes(2);
  });

  it("Speichern scheitert: Meldung, Weiter speichert erneut", async () => {
    // Der QueryClient der Tests meldet jede gescheiterte Mutation per console.error.
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockInsert.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "denied" } });
    await renderScreen(<Step4FirstChild />);
    await ausfuellen();
    await tippe("Weiter");
    await screen.findByText("Bitte erneut anmelden.");
    expect(router.push).not.toHaveBeenCalled();
    await tippe("Weiter");
    await waitFor(() => expect(router.push).toHaveBeenCalledTimes(1));
    expect(mockInsert).toHaveBeenCalledTimes(2);
  });
});
