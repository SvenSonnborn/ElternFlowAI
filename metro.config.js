const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);

// `EXPO_NO_DOTENV` hält Expo nur davon ab, die .env*-Dateien in die Prozessumgebung zu laden. Im
// Dev-Bundle zieht `expo/virtual/env` sie trotzdem per `require.context` hinein und legt sie über
// `process.env` — ein Dev-Server gegen die lokale Supabase (`Metro (lokal)`, SETUP.md §7) bekäme so
// die Live-Werte aus `.env.local`. Mit dem Schalter verschwinden die Dateien aus Metros Datei-Index,
// der Kontext bleibt leer und die Werte kommen aus der Prozessumgebung. Gleiche Lesart wie Expo:
// `1` oder `true`.
if (/^(1|true)$/i.test(process.env.EXPO_NO_DOTENV ?? "")) {
  config.resolver.blockList = [...config.resolver.blockList, /(?:^|[\\/])\.env[^\\/]*$/];
}

module.exports = withNativeWind(config, { input: "./global.css", inlineRem: 16 });
