package expo.modules.applocale

import androidx.appcompat.app.AppCompatDelegate
import androidx.core.os.LocaleListCompat
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.Locale

/** Setzt die Sprache, in der Android die Systemdialoge dieser App zeigt (ADR-092). */
class AppLocaleModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AppLocale")

    // Hauptthread, weil AppCompat vor Android 13 die laufende Activity selbst umstellt.
    AsyncFunction("setLanguage") { tag: String ->
      val wanted = Locale.forLanguageTag(tag)
      val current = AppCompatDelegate.getApplicationLocales()[0] ?: Locale.getDefault()
      // Android merkt sich die Sprache dauerhaft, und ab dann folgt die App dem Gerät
      // nicht mehr. Deshalb nur setzen, wenn beide wirklich auseinanderliegen.
      if (current.language != wanted.language) {
        AppCompatDelegate.setApplicationLocales(LocaleListCompat.create(wanted))
      }
    }.runOnQueue(Queues.MAIN)
  }
}
