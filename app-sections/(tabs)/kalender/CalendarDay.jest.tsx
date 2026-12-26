import type { DateData } from "react-native-calendars";

import { act, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { touchTarget } from "@/design-system";
import i18n from "@/features/i18n";
import { renderScreen } from "@/testing/renderScreen";

import { CalendarDay } from "./CalendarDay";

const date: DateData = {
  year: 2026,
  month: 11,
  day: 4,
  dateString: "2026-11-04",
  timestamp: Date.UTC(2026, 10, 4),
};

describe("CalendarDay", () => {
  afterEach(async () => {
    await act(() => i18n.changeLanguage("de"));
  });

  it("sagt das Datum in der App-Sprache an", async () => {
    await renderScreen(<CalendarDay date={date} />);
    expect(screen.getByRole("button", { name: "Mittwoch, 4. November" })).toBeTruthy();
  });

  it("sagt nach Sprachwechsel Englisch an", async () => {
    await renderScreen(<CalendarDay date={date} />);
    await act(() => i18n.changeLanguage("en"));
    expect(screen.getByRole("button", { name: "Wednesday, November 4" })).toBeTruthy();
  });

  it("markiert den gewählten Tag als ausgewählt", async () => {
    await renderScreen(<CalendarDay date={date} marking={{ selected: true }} />);
    expect(screen.getByRole("button")).toBeSelected();
    await screen.unmount();
    await renderScreen(<CalendarDay date={date} />);
    expect(screen.getByRole("button")).not.toBeSelected();
  });

  it("nimmt den Wochentag aus dateString, nicht aus timestamp", async () => {
    await renderScreen(
      <CalendarDay date={{ ...date, timestamp: Date.UTC(2026, 10, 4) - 5 * 3600_000 }} />,
    );
    expect(screen.getByRole("button", { name: "Mittwoch, 4. November" })).toBeTruthy();
  });

  it("zeigt die Punkte auch heute in ihrer Farbe", async () => {
    await renderScreen(
      <CalendarDay
        date={date}
        state="today"
        marking={{ dots: [{ key: "sport", color: "#FF9F1C" }] }}
      />,
    );
    expect(JSON.stringify(screen.toJSON())).toContain('"backgroundColor":"#FF9F1C"');
  });

  it("füllt die Spalte, damit Balken über Tage hinweg durchlaufen, und bleibt 44 hoch", async () => {
    await renderScreen(<CalendarDay date={date} />);
    const cell = screen.getByRole("button");
    expect(cell).toHaveStyle({ width: "100%" });
    expect(StyleSheet.flatten(cell.props.style).height).toBeGreaterThanOrEqual(touchTarget.min);
  });
});
