import type { IOSNativeProps } from "@react-native-community/datetimepicker";

import { lightTheme } from "@/design-system/themes";
import { renderScreen } from "@/testing/renderScreen";

import { DateTimePickerSheet } from "./DateTimePickerSheet";

/** Die Props der nativen Auswahl aus dem letzten Render. */
let mockNativeProps: Partial<IOSNativeProps> = {};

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
