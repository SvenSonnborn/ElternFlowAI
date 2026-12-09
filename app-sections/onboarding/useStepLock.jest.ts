import { renderHook } from "@testing-library/react-native";

import { refocus } from "@/testing/focusEffect";

import { useStepLock } from "./useStepLock";

jest.mock("expo-router", () => ({
  useFocusEffect:
    jest.requireActual<typeof import("@/testing/focusEffect")>("@/testing/focusEffect")
      .useFocusEffectMock,
}));

describe("useStepLock", () => {
  it("sperrt bis zum nächsten Fokus", async () => {
    const { result } = await renderHook(() => useStepLock());
    expect(result.current.tryLock()).toBe(true);
    expect(result.current.tryLock()).toBe(false);
    await refocus();
    expect(result.current.tryLock()).toBe(true);
  });

  it("hält dieselbe Sperre über Renders", async () => {
    const { result, rerender } = await renderHook(() => useStepLock());
    expect(result.current.tryLock()).toBe(true);
    await rerender({});
    expect(result.current.tryLock()).toBe(false);
  });
});
