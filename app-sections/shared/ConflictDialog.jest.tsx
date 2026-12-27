import { fireEvent, screen } from "@testing-library/react-native";

import { textStyles } from "@/design-system";
import { renderScreen } from "@/testing/renderScreen";

import type { ConflictEntry } from "./conflictStore";

import { ConflictDialog } from "./ConflictDialog";

const TITLE_ROW = { label: "Titel", theirs: "Jetzt gespeichert: A", mine: "Deine Fassung: B" };
const WARNING = "Speicherst du deine Fassung, gehen 2 Termine verloren.";

async function renderDialog(overrides: Partial<ConflictEntry> = {}, onKeepTheirs = () => {}) {
  await renderScreen(
    <ConflictDialog
      entry={{
        id: "c1",
        title: "Gleichzeitig bearbeitet",
        body: "Jemand anderes hat diesen Termin geändert.",
        rows: [TITLE_ROW],
        keepMineLabel: "Deine Fassung speichern",
        keepTheirsLabel: "Andere Fassung behalten",
        onKeepMine: () => {},
        ...overrides,
      }}
      onKeepMine={() => {}}
      onKeepTheirs={onKeepTheirs}
    />,
  );
}

/** Alle sichtbaren Texte in Lesereihenfolge. */
const texts = () => screen.getAllByText(/./).flatMap((node) => node.children);

describe("ConflictDialog", () => {
  it("ohne Warnung: Vergleichszeilen, dann direkt die Knöpfe", async () => {
    await renderDialog();
    expect(texts()).toEqual([
      "Gleichzeitig bearbeitet",
      "Jemand anderes hat diesen Termin geändert.",
      "Titel",
      "Jetzt gespeichert: A",
      "Deine Fassung: B",
      "Deine Fassung speichern",
      "Andere Fassung behalten",
    ]);
  });

  it("eine Zeile ohne eigene Seite zeigt nur die fremde, ohne leeren Text darunter", async () => {
    await renderDialog({
      rows: [{ label: "Dieser Termin", theirs: "Jetzt gespeichert: Abgesagt" }],
    });
    const theirs = screen.getByText("Jetzt gespeichert: Abgesagt");
    expect(theirs.parent!.children).toHaveLength(2);
  });

  it("die Warnung steht zwischen Vergleich und Knöpfen", async () => {
    await renderDialog({ warning: WARNING });
    expect(texts().slice(-4)).toEqual([
      "Deine Fassung: B",
      WARNING,
      "Deine Fassung speichern",
      "Andere Fassung behalten",
    ]);
  });

  it("die Warnung scrollt nicht mit und sieht aus wie der Hinweis im Formular", async () => {
    await renderDialog({ warning: WARNING });
    const warning = screen.getByText(WARNING);
    expect(warning.props.className).toBe("text-accent-strong");
    expect(warning).toHaveStyle({ fontSize: textStyles.caption.fontSize });
    const box = warning.parent!;
    expect(box.props.className).toContain("bg-warning-soft");
    // Der Kasten liegt direkt in der Karte, neben der Überschrift, nicht in der Liste.
    expect(box.parent).toBe(screen.getByText("Gleichzeitig bearbeitet").parent);
  });

  it("die Warnung erscheint auch ohne Vergleichszeilen", async () => {
    await renderDialog({ rows: [], warning: WARNING });
    expect(screen.getByText(WARNING)).toBeTruthy();
  });

  // Nimmt ein Element über der Liste die Berührung an, sperrt React Native auf
  // iOS ihr Scrollen (`_shouldDisableScrollInteraction`): Zeilen blieben unsichtbar.
  it("über der Liste nimmt nichts Berührungen an, damit sie scrollt", async () => {
    await renderDialog();
    const claiming: string[] = [];
    for (let node = screen.getByText("Titel").parent; node; node = node.parent) {
      if (node.type !== "RCTScrollView" && node.props.onStartShouldSetResponder) {
        claiming.push(node.type);
      }
    }
    expect(claiming).toEqual([]);
  });

  it("ein Tipp neben die Karte behält die andere Fassung, einer auf die Karte nicht", async () => {
    const onKeepTheirs = jest.fn();
    await renderDialog({}, onKeepTheirs);
    await fireEvent.press(screen.getByText("Gleichzeitig bearbeitet"));
    expect(onKeepTheirs).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId("conflict-scrim"));
    expect(onKeepTheirs).toHaveBeenCalledTimes(1);
  });
});
