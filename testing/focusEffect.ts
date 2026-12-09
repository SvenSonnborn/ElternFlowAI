import { act } from "@testing-library/react-native";
import { useEffect, type EffectCallback } from "react";

const effects = new Set<EffectCallback>();

/**
 * Ersatz für `useFocusEffect` aus `expo-router` in Jest: verhält sich wie
 * `useEffect` (läuft beim Mount, wird beim Unmount abgemeldet) und merkt sich
 * den Effekt, damit `refocus()` eine Rückkehr auf den Screen nachstellen kann.
 *
 * Einbinden im Test (die `requireActual`-Form teilt die Modulinstanz mit dem
 * normalen Import von `refocus`):
 *
 * ```ts
 * jest.mock("expo-router", () => ({
 *   useFocusEffect: jest.requireActual<typeof import("@/testing/focusEffect")>("@/testing/focusEffect")
 *     .useFocusEffectMock,
 * }));
 * ```
 */
export function useFocusEffectMock(effect: EffectCallback): void {
  useEffect(() => {
    effects.add(effect);
    return effect();
  }, [effect]);
  useEffect(
    () => () => {
      effects.delete(effect);
    },
    [effect],
  );
}

/** Stellt eine Rückkehr auf den Screen nach: ruft jeden registrierten Fokus-Effekt erneut auf, in `act`. */
export async function refocus(): Promise<void> {
  await act(() => {
    effects.forEach((effect) => {
      effect();
    });
  });
}
