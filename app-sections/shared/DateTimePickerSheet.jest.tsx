import type { AndroidNativeProps, IOSNativeProps } from "@react-native-community/datetimepicker";

import { Platform } from "react-native";

import { lightTheme } from "@/design-system/themes";
import { renderScreen } from "@/testing/renderScreen";

import { DateTimePickerSheet } from "./DateTimePickerSheet";

/** Die Props der nativen Auswahl aus dem letzten Render. */
let mockNativeProps: Partial<IOSNativeProps> | Partial<AndroidNativeProps> = {};

jest.mock("@react-native-community/datetimepicker", () => ({
  __esModule: true,
  default: (props: Partial<IOSNativeProps>) => {
    mockNativeProps = props;
    return null;
  },
}));

describe("DateTimePickerSheet auf iOS", () => {
  it.each([
    { language: "de" as const, mode: "date" as const, locale: "de-DE" },
    { language: "de" as const, mode: "time" as const, locale: "de-DE" },
    // Britisch, damit die Uhrzeit 24-stündig bleibt wie überall in der App.
    { language: "en" as const, mode: "date" as const, locale: "en-GB" },
    { language: "en" as const, mode: "time" as const, locale: "en-GB" },
  ])("$language, $mode: Sprache $locale und Akzentfarbe der App", async (row) => {
    await renderScreen(
      <DateTimePickerSheet
        mode={row.mode}
        value={new Date("2026-12-15T17:00:00.000Z")}
        accessibilityLabel="Start"
        onPick={jest.fn()}
        onClose={jest.fn()}
      />,
      { language: row.language },
    );

    expect(mockNativeProps).toMatchObject({
      mode: row.mode,
      locale: row.locale,
      accentColor: lightTheme.primary,
    });
  });
});

describe("DateTimePickerSheet auf Android", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  // Uhr und Wochenbeginn nähme der Systemdialog sonst vom Gerät.
  it.each([
    { language: "de" as const, done: "Fertig", cancel: "Abbrechen" },
    { language: "en" as const, done: "Done", cancel: "Cancel" },
  ])("$language: 24 Stunden, Woche ab Montag, Knöpfe der App", async (row) => {
    jest.replaceProperty(Platform, "OS", "android");
    await renderScreen(
      <DateTimePickerSheet
        mode="date"
        value={new Date("2026-12-15T17:00:00.000Z")}
        accessibilityLabel="Start"
        onPick={jest.fn()}
        onClose={jest.fn()}
      />,
      { language: row.language },
    );

    expect(mockNativeProps).toMatchObject({
      is24Hour: true,
      firstDayOfWeek: 1,
      positiveButton: { label: row.done },
      negativeButton: { label: row.cancel },
    });
  });
});
