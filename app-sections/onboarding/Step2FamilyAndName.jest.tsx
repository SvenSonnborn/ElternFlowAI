import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ThemeProvider } from "@/design-system/ThemeProvider";
import { usePendingInviteStore } from "@/features/auth";
import { refocus } from "@/testing/focusEffect";
import { renderScreen } from "@/testing/renderScreen";
import { tapTwice } from "@/testing/tapTwice";

import { Step2FamilyAndName } from "./Step2FamilyAndName";

interface Response {
  data: unknown;
  error: unknown;
}

const PARENT = {
  id: "p1",
  family_id: "f1",
  auth_user_id: "test-user-id",
  name: "Anna Becker",
  short: "AB",
  color: "#E8A56A", // Orange
};
const FAMILY = { id: "f1", name: "Familie Becker" };
const OTHER = { ...PARENT, id: "p2", auth_user_id: "u2", name: "Ben" };

let mockParent: typeof PARENT | null = null;
let mockFamily: typeof FAMILY | undefined;
let mockParents: (typeof PARENT)[] | undefined;

const mockRpc = jest.fn<Promise<Response>, [fn: string, args: unknown]>();
const mockWrite = jest.fn<
  Promise<Response>,
  [table: string, values: Record<string, unknown>, filters: Record<string, unknown>]
>();

// Echte Mutationen und echter Store aus dem Barrel; gemockt sind nur die drei
// Lese-Hooks, damit jeder Test die Eltern-Zeile, die Familie und die
// Elternliste selbst setzt.
jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useCurrentParent: () => ({ data: mockParent }),
  useFamily: () => ({ data: mockFamily }),
  useFamilyParents: () => ({ data: mockParents }),
}));

jest.mock("@/features/supabase", () => ({
  supabase: {
    rpc: (fn: string, args: unknown) => mockRpc(fn, args),
    from: (table: string) => ({
      update: (values: Record<string, unknown>) => {
        const filters: Record<string, unknown> = {};
        const chain = {
          eq: (col: string, val: unknown) => {
            filters[col] = val;
            return chain;
          },
          select: () => chain,
          single: () => mockWrite(table, values, filters),
        };
        return chain;
      },
    }),
  },
}));

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useFocusEffect:
    jest.requireActual<typeof import("@/testing/focusEffect")>("@/testing/focusEffect")
      .useFocusEffectMock,
}));

function bearbeiten() {
  mockParent = PARENT;
  mockFamily = FAMILY;
  mockParents = [PARENT];
}

async function tippe(label: string, text: string) {
  await fireEvent.changeText(screen.getByLabelText(label), text);
}

async function weiter() {
  await fireEvent.press(screen.getByRole("button", { name: "Weiter" }));
}

async function gruenden() {
  await tippe("Familienname", "Familie Becker");
  await tippe("Dein Name", "Anna Becker");
  await weiter();
  await waitFor(() => expect(router.push).toHaveBeenCalledWith("/(onboarding)/3"));
}

const LINK_ABGELAUFEN = "Der Link ist abgelaufen oder wurde bereits verwendet.";
const NEUER_LINK =
  "Bitte deinen Partner um einen neuen Link. Gründe hier nur dann eine Familie, wenn ihr noch keine habt.";

// Beitritt mit gemerktem Token "T", den der Server mit `code` ablehnt.
async function abgelaufen(code = "22023") {
  // Der QueryClient der Tests meldet jede gescheiterte Mutation per console.error.
  jest.spyOn(console, "error").mockImplementation(() => {});
  usePendingInviteStore.setState({ token: "T", hydrated: true, done: null });
  mockRpc.mockImplementation((fn) =>
    Promise.resolve(
      fn === "accept_invitation"
        ? { data: null, error: { code, message: "invitation invalid or expired" } }
        : { data: PARENT, error: null },
    ),
  );
  await renderScreen(<Step2FamilyAndName />);
  await tippe("Dein Name", "Anna Becker");
  await fireEvent.press(screen.getByRole("radio", { name: "Blau" }));
  await fireEvent.press(screen.getByRole("button", { name: "Familie beitreten" }));
}

// `rerender` ersetzt den ganzen Baum aus `renderScreen` samt Providern, der
// Screen montierte neu. Mit denselben Providern an derselben Stelle bleibt er
// gemountet wie Schritt 2 im Stack hinter Schritt 3.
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
          <Step2FamilyAndName />
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe("Step2FamilyAndName", () => {
  beforeEach(() => {
    usePendingInviteStore.setState({ token: null, hydrated: true, done: null });
    mockParent = null;
    mockFamily = undefined;
    mockParents = undefined;
    mockRpc.mockReset().mockResolvedValue({ data: PARENT, error: null });
    mockWrite.mockReset().mockImplementation((table, values) =>
      Promise.resolve({
        data: { ...(table === "parents" ? PARENT : FAMILY), ...values },
        error: null,
      }),
    );
    jest.mocked(router.push).mockReset();
    jest.mocked(router.replace).mockReset();
  });

  it("ohne Eltern-Zeile: Gründen-Formular wie bisher", async () => {
    // läuft schon vor der Änderung grün — Wächter für den Umbau auf Step2Fields
    await renderScreen(<Step2FamilyAndName />);
    await gruenden();

    expect(mockRpc).toHaveBeenCalledWith("create_family", {
      p_family_name: "Familie Becker",
      p_parent_name: "Anna Becker",
      p_short: "AB",
      p_color: "#7DB6A8",
    });
    expect(router.push).toHaveBeenCalledWith("/(onboarding)/3");
  });

  it("Doppeltipp auf Weiter: gründet einmal", async () => {
    await renderScreen(<Step2FamilyAndName />);
    await tippe("Familienname", "Familie Becker");
    await tippe("Dein Name", "Anna Becker");
    await tapTwice(screen.getByRole("button", { name: "Weiter" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/(onboarding)/3"));

    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it("mit Eltern-Zeile: füllt Familienname, Name und Farbe vor", async () => {
    bearbeiten();
    await renderScreen(<Step2FamilyAndName />);

    expect(screen.getByLabelText("Familienname")).toHaveDisplayValue("Familie Becker");
    expect(screen.getByLabelText("Dein Name")).toHaveDisplayValue("Anna Becker");
    expect(screen.getByRole("radio", { name: "Orange" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Weiter" })).toBeEnabled();
  });

  it("nach dem Gründen und Zurück: dieselbe Instanz zeigt die Bearbeitung", async () => {
    // der eigentliche Fehler aus Nr. 2 — Schritt 2 bleibt im Stack gemountet
    const { rerender, queryClient } = await renderScreen(<Step2FamilyAndName />);
    await gruenden();
    bearbeiten();
    await rerender(gleicherBaum(queryClient));

    expect(screen.getByLabelText("Familienname")).toHaveDisplayValue("Familie Becker");
    expect(screen.queryByRole("button", { name: "Familie beitreten" })).toBeNull();
    // Lücke 2: Die Bearbeiten-Maske erbt die Sperre vom Gründen, ein Tap
    // während des Übergangs zu Schritt 3 tut nichts.
    await weiter();
    expect(router.push).toHaveBeenCalledTimes(1);

    // Zurück auf Schritt 2 gibt frei. Ohne das Absenden bliebe der Test auch
    // vor dem Umbau auf die Bearbeitung grün: Das alte Formular behielt die
    // getippten Werte und legte erst beim Absenden eine zweite Familie an.
    await refocus();
    await weiter();
    expect(router.push).toHaveBeenCalledTimes(2);
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockWrite).not.toHaveBeenCalled();
  });

  it("unverändert: kein Schreiben, weiter zu Schritt 3", async () => {
    bearbeiten();
    await renderScreen(<Step2FamilyAndName />);
    await weiter();

    expect(mockWrite).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith("/(onboarding)/3");
  });

  it("nur Leerzeichen am Rand geändert: kein Schreiben", async () => {
    bearbeiten();
    await renderScreen(<Step2FamilyAndName />);
    await tippe("Familienname", "Familie Becker ");
    await weiter();

    expect(mockWrite).not.toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith("/(onboarding)/3");
  });

  it("nur der Familienname geändert: schreibt nur die Familie", async () => {
    bearbeiten();
    await renderScreen(<Step2FamilyAndName />);
    await tippe("Familienname", "Familie Neu");
    await weiter();
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/(onboarding)/3"));

    expect(mockWrite).toHaveBeenCalledTimes(1);
    expect(mockWrite).toHaveBeenCalledWith("families", { name: "Familie Neu" }, { id: "f1" });
  });

  it("Name und Farbe geändert: schreibt nur die Eltern-Zeile, Kürzel abgeleitet", async () => {
    bearbeiten();
    await renderScreen(<Step2FamilyAndName />);
    await tippe("Dein Name", "Ben Krüger");
    await fireEvent.press(screen.getByRole("radio", { name: "Blau" }));
    await weiter();
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/(onboarding)/3"));

    expect(mockWrite).toHaveBeenCalledTimes(1);
    expect(mockWrite).toHaveBeenCalledWith(
      "parents",
      expect.objectContaining({ name: "Ben Krüger", short: "BK", color: "#5BB0E0" }),
      { id: "p1", auth_user_id: "test-user-id" },
    );
  });

  it("Bearbeitung, Doppeltipp: schreibt einmal", async () => {
    bearbeiten();
    await renderScreen(<Step2FamilyAndName />);
    await tippe("Dein Name", "Ben");
    await tapTwice(screen.getByRole("button", { name: "Weiter" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/(onboarding)/3"));

    expect(mockWrite).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it("per Einladung beigetreten: kein Familienfeld", async () => {
    bearbeiten();
    mockParents = [PARENT, OTHER];
    await renderScreen(<Step2FamilyAndName />);

    expect(screen.queryByLabelText("Familienname")).toBeNull();
    expect(screen.getByLabelText("Dein Name")).toHaveDisplayValue("Anna Becker");
  });

  it("Familie und Elternliste laden noch: kein Familienfeld, Name speicherbar", async () => {
    mockParent = PARENT;
    await renderScreen(<Step2FamilyAndName />);

    expect(screen.queryByLabelText("Familienname")).toBeNull();
    await tippe("Dein Name", "Anna B.");
    await weiter();
    await waitFor(() =>
      expect(mockWrite).toHaveBeenCalledWith(
        "parents",
        expect.objectContaining({ name: "Anna B." }),
        expect.anything(),
      ),
    );
  });

  it("Eltern-Zeile und neuer Link: Bearbeiten gewinnt", async () => {
    bearbeiten();
    usePendingInviteStore.setState({ token: "T", hydrated: true, done: null });
    await renderScreen(<Step2FamilyAndName />);

    expect(screen.queryByRole("button", { name: "Familie beitreten" })).toBeNull();
    await weiter();
    expect(mockRpc).not.toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith("/(onboarding)/3");
  });

  it("Name auf ein Zeichen gekürzt: Weiter gesperrt", async () => {
    bearbeiten();
    await renderScreen(<Step2FamilyAndName />);
    await tippe("Dein Name", "A");

    expect(screen.getByRole("button", { name: "Weiter" })).toBeDisabled();
  });

  it("Eltern-Zeile scheitert: Meldung, bleibt auf Schritt 2", async () => {
    // Der QueryClient der Tests meldet jede gescheiterte Mutation per console.error.
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockWrite.mockImplementation((table, values) =>
      Promise.resolve(
        table === "parents"
          ? { data: null, error: { code: "42501", message: "denied" } }
          : { data: { ...FAMILY, ...values }, error: null },
      ),
    );
    bearbeiten();
    await renderScreen(<Step2FamilyAndName />);
    await tippe("Familienname", "Familie Neu");
    await tippe("Dein Name", "Ben");
    await weiter();

    // Nach Text, nicht nach Rolle: Der Fehlerkasten ist eine `View` ohne
    // `accessible`, und RNTL findet per Rolle nur Accessibility-Elemente.
    expect(await screen.findByText("Bitte erneut anmelden.")).toBeOnTheScreen();
    expect(mockWrite).toHaveBeenCalledWith("families", { name: "Familie Neu" }, { id: "f1" });
    expect(router.push).not.toHaveBeenCalled();
  });

  it("Eltern-Zeile scheitert, dann gespeicherter Name zurück: alte Meldung weg", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockWrite.mockResolvedValue({ data: null, error: { code: "42501", message: "denied" } });
    bearbeiten();
    await renderScreen(<Step2FamilyAndName />);
    await tippe("Dein Name", "Ben");
    await weiter();
    expect(await screen.findByText("Bitte erneut anmelden.")).toBeOnTheScreen();

    await tippe("Dein Name", "Anna Becker");
    await weiter();

    expect(router.push).toHaveBeenCalledWith("/(onboarding)/3");
    expect(screen.queryByText("Bitte erneut anmelden.")).toBeNull();
  });

  // Meldungen nach Text, nicht nach Rolle (siehe oben): `queryByRole("alert")`
  // wäre auch bei sichtbarer Meldung null.
  it("22023: Token weg, Gründen-Formular, Meldung, Name und Farbe bleiben", async () => {
    await abgelaufen();
    await waitFor(() => expect(usePendingInviteStore.getState().token).toBeNull());

    expect(screen.getByText(LINK_ABGELAUFEN)).toBeOnTheScreen();
    expect(screen.getByText(NEUER_LINK)).toBeOnTheScreen();
    expect(screen.getByLabelText("Familienname")).toBeTruthy();
    expect(screen.getByLabelText("Dein Name")).toHaveDisplayValue("Anna Becker");
    expect(screen.getByRole("radio", { name: "Blau" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Weiter" })).toBeTruthy();
  });

  it("danach ein neuer Link: wieder Beitritt, ohne alte Meldung", async () => {
    await abgelaufen();
    await screen.findByLabelText("Familienname");
    await act(() => usePendingInviteStore.setState({ token: "T2", hydrated: true, done: null }));

    expect(screen.getByRole("button", { name: "Familie beitreten" })).toBeTruthy();
    expect(screen.queryByText(LINK_ABGELAUFEN)).toBeNull();
    expect(screen.queryByText(NEUER_LINK)).toBeNull();
    expect(screen.queryByLabelText("Familienname")).toBeNull();
  });

  it("nach dem Umschalten gründen: Name und Farbe gehen mit, alte Meldung weg", async () => {
    await abgelaufen();
    await screen.findByLabelText("Familienname");
    await tippe("Familienname", "Familie Becker");
    await weiter();
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/(onboarding)/3"));

    expect(mockRpc).toHaveBeenCalledWith("create_family", {
      p_family_name: "Familie Becker",
      p_parent_name: "Anna Becker",
      p_short: "AB",
      p_color: "#5BB0E0",
    });
    expect(screen.queryByText(LINK_ABGELAUFEN)).toBeNull();
  });

  it("anderer Fehler (42501): Token bleibt, Beitritt bleibt", async () => {
    await abgelaufen("42501");

    expect(await screen.findByText("Bitte erneut anmelden.")).toBeOnTheScreen();
    expect(screen.queryByText(NEUER_LINK)).toBeNull();
    expect(usePendingInviteStore.getState().token).toBe("T");
    expect(screen.getByRole("button", { name: "Familie beitreten" })).toBeTruthy();
  });

  it("Gründen scheitert, dann Link abgelaufen: die Link-Meldung verdrängt die alte", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockRpc.mockImplementation((fn) =>
      Promise.resolve(
        fn === "create_family"
          ? { data: null, error: { code: "42501", message: "denied" } }
          : { data: null, error: { code: "22023", message: "invitation invalid or expired" } },
      ),
    );
    await renderScreen(<Step2FamilyAndName />);
    await tippe("Familienname", "Familie Becker");
    await tippe("Dein Name", "Anna Becker");
    await weiter();
    expect(await screen.findByText("Bitte erneut anmelden.")).toBeOnTheScreen();

    await act(() => usePendingInviteStore.setState({ token: "T", hydrated: true, done: null }));
    await fireEvent.press(screen.getByRole("button", { name: "Familie beitreten" }));
    await waitFor(() => expect(usePendingInviteStore.getState().token).toBeNull());

    expect(screen.getByText(LINK_ABGELAUFEN)).toBeOnTheScreen();
    expect(screen.queryByText("Bitte erneut anmelden.")).toBeNull();
  });
});
