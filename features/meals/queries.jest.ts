import { fetchMealPlanWeek } from "./queries";

const mockFetch = jest.fn<Promise<never>, []>(() => Promise.reject(new TypeError("offline")));

// Der echte Client, weil die Wiederholung in dessen Query-Builder steckt.
jest.mock("@/features/supabase", () => {
  const { createClient } =
    jest.requireActual<typeof import("@supabase/supabase-js")>("@supabase/supabase-js");
  return {
    supabase: createClient("https://test.supabase.invalid", "sb_publishable_test", {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (() => mockFetch()) as unknown as typeof fetch },
    }),
  };
});

describe("fetchMealPlanWeek", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("scheitert nach genau einem Request", async () => {
    const failed = expect(fetchMealPlanWeek(new Date(2026, 11, 28))).rejects.toMatchObject({
      message: expect.stringContaining("offline") as unknown,
    });
    // Über die Wartezeiten von postgrest-js (1 + 2 + 4 s) hinaus, ohne echtes Warten.
    await jest.advanceTimersByTimeAsync(10_000);
    await failed;

    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});
