import { AndroidConfig, withAndroidManifest, type ConfigPlugin } from "expo/config-plugins";

/**
 * Erlaubt `http://` im Android-Manifest, aber nur, wenn beim Prebuild
 * `ELTERNFLOW_E2E=1` gesetzt ist. Jeder andere Wert und eine fehlende Variable
 * entfernen das Attribut: Ein Prebuild ohne `--clean` liest das vorhandene
 * Manifest in `android/`, und ein früherer E2E-Prebuild ließe sonst Klartext im
 * nächsten Build stehen. Das frische Manifest der Vorlage kennt das Attribut nicht.
 *
 * Warum es das braucht: Android-Release-Builds blockieren Klartext-Verkehr ab
 * API 28, der E2E-Lauf spricht aber die lokale Supabase über
 * `http://127.0.0.1:54321` an. Warum nur dort: Ein Produktions-Build darf kein
 * Klartext zulassen (Anti-Ziel 2 der E2E-Spec). Warum ein Plugin und kein `sed`
 * auf das generierte Manifest: Ändert sich die Vorlage, ersetzt ein `sed` still
 * nichts, und der Lauf scheitert erst am Netz. Das Plugin setzt das Attribut
 * über die Manifest-API und bricht laut ab, wenn `<application>` fehlt.
 */
const withE2eCleartext: ConfigPlugin = (config) =>
  withAndroidManifest(config, (mod) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    if (process.env.ELTERNFLOW_E2E === "1") {
      application.$["android:usesCleartextTraffic"] = "true";
    } else {
      delete application.$["android:usesCleartextTraffic"];
    }
    return mod;
  });

export default withE2eCleartext;
