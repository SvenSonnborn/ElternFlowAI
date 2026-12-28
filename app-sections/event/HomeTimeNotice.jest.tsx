import { screen } from "@testing-library/react-native";

import { renderScreen } from "@/testing/renderScreen";

import { HomeTimeNotice } from "./HomeTimeNotice";

/** Das Gerät bleibt in Berlin (feste Zone der Suite), getauscht wird das Zuhause. */
let mockHome = "America/New_York";
jest.mock("@/features/calendar/homeTimeZone", () => ({
  get HOME_TIME_ZONE() {
    return mockHome;
  },
}));

const sameDay = new Date("2027-01-12T14:00:00.000Z");
/** Hier schon der 13., zu Hause noch der 12. */
const otherDay = new Date("2027-01-13T01:00:00.000Z");

describe("HomeTimeNotice", () => {
  afterEach(() => {
    mockHome = "America/New_York";
  });

  it.each([
    ["hier", "here", sameDay, "15:00 hier ist 09:00 in Deutschland."],
    ["zuhause", "home", sameDay, "09:00 in Deutschland ist 15:00 hier."],
    [
      "hier, drüben ein anderer Tag",
      "here",
      otherDay,
      "02:00 hier ist Di., 12. Jan., 20:00 in Deutschland.",
    ],
    [
      "zuhause, hier ein anderer Tag",
      "home",
      otherDay,
      "20:00 in Deutschland ist Mi., 13. Jan., 02:00 hier.",
    ],
  ] as const)("%s", async (_name, reading, startAt, text) => {
    await renderScreen(<HomeTimeNotice startAt={startAt} reading={reading} />);

    expect(screen.getByText(text)).toBeTruthy();
  });

  it("Englisch", async () => {
    await renderScreen(<HomeTimeNotice startAt={sameDay} reading="here" />, { language: "en" });

    expect(screen.getByText("15:00 here is 09:00 in Germany.")).toBeTruthy();
  });

  it("zeichnet nichts, wenn die Uhr zu Hause dieselbe Zeit zeigt", async () => {
    mockHome = "Europe/Vienna";
    await renderScreen(<HomeTimeNotice startAt={sameDay} reading="here" />);

    expect(screen.queryByText(/hier/)).toBeNull();
  });
});
