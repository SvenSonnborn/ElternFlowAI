import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";

import { hydrateDevicePreferences, useDevicePreferencesStore } from "./devicePreferences";

/**
 * Liest beim Kaltstart Design- und Sprachwahl des Geräts und gibt danach den
 * nativen Splash frei — das Gegenstück zum `preventAutoHideAsync()` auf
 * Modul-Ebene in `app/_layout.tsx`. Hat die App das Verstecken übernommen,
 * versteckt expo-router den Splash nicht mehr selbst; ohne diesen Hook bliebe
 * er stehen.
 *
 * Versteckt wird einen Frame nach dem Hydrieren, wie expo-routers eigenes
 * `maybeHideSplashScreen`: Das erste Bild unter dem Splash steht dann schon im
 * gespeicherten Design und in der gespeicherten Sprache (Spec Nr. 8). Auch ein
 * gescheitertes Lesen setzt `hydrated`, der Splash bleibt also nie hängen.
 *
 * Auf Web sind beide Splash-Aufrufe No-ops; dort deckt allein `gateLayout` den
 * Start ab, das auf jeder Plattform die Kinder zurückhält, bis `hydrated` steht.
 */
export function useHydrateDevicePreferences(): void {
  const hydrated = useDevicePreferencesStore((s) => s.hydrated);

  useEffect(() => {
    void hydrateDevicePreferences();
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const frame = requestAnimationFrame(() => SplashScreen.hide());
    return () => cancelAnimationFrame(frame);
  }, [hydrated]);
}
