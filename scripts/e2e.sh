#!/usr/bin/env bash
# E2E-Lauf mit Konto auf Android, im Job von .github/workflows/e2e.yml und
# lokal: Installiert die Release-App im Emulator und lässt
# .maestro/e2e/flush.yaml gegen die lokale Supabase laufen. Werkzeuge
# installiert das Skript nicht, auch Maestro nicht: Das holt der Workflow über
# `startcheck.sh install-maestro`.
#
# Warum ein eigenes Skript und nicht `startcheck.sh run`: Der Startcheck bleibt
# unverändert (ein Flow, kein Konto, kein Server), und es gibt weiter genau
# einen Maestro-Pin, den Renovate hebt. Hier kommt dazu, was der Startcheck
# nicht kennt: der Key der lokalen Supabase, `adb reverse` und das Urteil über
# mehr Schritte als den einen Lauf.
#
# Aufruf, immer aus Sicht der Repo-Wurzel:
#   scripts/e2e.sh run <apk-pfad>
#       Bis zu zwei Versuche (reverse, installieren, Flow). Exit 0 = Flow grün;
#       ein grüner Versuch meldet die Flush-Zeit als Notice.
#   scripts/e2e.sh verdict
#       Urteil für den Workflow, liest SETUP_OUTCOME, SUPABASE_OUTCOME,
#       BUILD_OUTCOME, KVM_OUTCOME und MAESTRO_OUTCOME (die `outcome`-Werte der
#       Steps) und e2e-artifacts/result.
#
# `run` schreibt nach e2e-artifacts/result zuerst `fail` und danach:
#   ok     der Flow ist durchgelaufen.
#   env    kein Key, oder beide Versuche scheiterten mit `Umgebung:`. Der Flow
#          meldet damit, dass nicht die App, sondern Server oder Konto fehlten.
#   fail   alles andere, auch ein erster Fehlschlag mit App-Meldung und ein
#          zweiter mit `Umgebung:`: Der App-Fehler kann echt gewesen sein.
# Bricht das Skript dazwischen ab, steht dort nie ein falsches `ok`.
#
# Vor Versuch 2 setzt `supabase db reset` die Datenbank zurück: Der erste
# Versuch hat die Seed-Aufgabe womöglich schon gelöscht (Konto und Aufgabe
# kommen aus supabase/seed.sql); ohne Reset fände der zweite sie nicht.
#
# Die Diagnose nach einem Fehlschlag darf nie das Urteil kippen: Jede Zeile
# darf scheitern (`|| true`), auch `free -m`, das es nur unter Linux gibt.
set -euo pipefail

usage() {
  echo "Aufruf: $0 run <apk-pfad> | verdict" >&2
  exit 2
}

run_e2e() {
  local apk="$1" key flow n
  # Alte Logs eines lokalen Laufs würden das Urteil färben: `flow-N.log` mit
  # `Umgebung:` aus früher machte aus einem App-Fehler ein `env`.
  rm -rf e2e-artifacts
  mkdir -p e2e-artifacts
  echo fail >e2e-artifacts/result
  # Der Key kommt aus der laufenden lokalen Supabase, nie aus einem Secret und
  # nie von live. Ein Fehlschlag von `supabase status` zählt wie ein leerer Key.
  key="$(supabase status -o env 2>/dev/null | sed -n 's/^PUBLISHABLE_KEY="\(.*\)"$/\1/p' || true)"
  if [ -z "$key" ]; then
    echo "Umgebung: kein PUBLISHABLE_KEY aus supabase status" >&2
    echo env >e2e-artifacts/result
    exit 1
  fi

  # Der Logpuffer des Emulators ist ab Werk klein; ohne den größeren fehlte in
  # device-N.log der Start der App.
  adb logcat -G 16M || true

  export MAESTRO_CLI_NO_ANALYTICS=1
  export MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true
  export MAESTRO_DRIVER_STARTUP_TIMEOUT=180000

  # Absoluter Pfad: Im Spike brach ein relativer Flow-Pfad, als Maestro unter
  # `mise exec -C` lief.
  flow="$PWD/.maestro/e2e/flush.yaml"

  for n in 1 2; do
    if attempt "$apk" "$key" "$flow" "$n"; then
      echo ok >e2e-artifacts/result
      report_flush "$n"
      return 0
    fi
    echo "e2e: Flow fehlgeschlagen (Versuch ${n})." >&2
    diagnose "$n"
    if [ "$n" = 1 ]; then
      echo "::warning title=E2E::erster Versuch fehlgeschlagen, zweiter läuft"
      supabase db reset || true
    fi
  done

  # Maestro hängt der `throw`-Meldung des Flows `maestro.js.JsEvaluationException:
  # Error:` voran, `Umgebung:` steht also nie am Zeilenanfang: nicht verankern.
  if grep -q 'Umgebung:' e2e-artifacts/flow-1.log 2>/dev/null &&
    grep -q 'Umgebung:' e2e-artifacts/flow-2.log 2>/dev/null; then
    echo env >e2e-artifacts/result
  fi
  exit 1
}

# Ein Versuch ist reverse, Installieren und Flow, damit auch ein Aussetzer von
# `adb` die eine Wiederholung bekommt. Als `if`-Bedingung läuft die Funktion
# ohne `set -e`, daher die `&&`-Kette. `pipefail` lässt den Exit von Maestro
# durch `tee` kommen. `--flatten-debug-output` legt die Ausgabe direkt unter
# maestro-N/, das Artefakt-Upload übergeht versteckte Verzeichnisse.
attempt() {
  local apk="$1" key="$2" flow="$3" n="$4"
  adb reverse tcp:54321 tcp:54321 &&
    adb install -r "$apk" &&
    maestro test -e "SUPABASE_KEY=$key" --debug-output "e2e-artifacts/maestro-$n" --flatten-debug-output "$flow" 2>&1 |
    tee "e2e-artifacts/flow-$n.log"
}

# Die Flush-Zeit steht nur im Debug-Log von Maestro, und das lädt der Workflow
# nur nach einem Fehlschlag hoch. Als Notice sieht man im grünen Lauf, wie knapp
# der Flush vor dem Undo-Fenster lag. Das Urteil steht schon in `result`; ein
# Fund oder Fehlfund ändert daran nichts.
report_flush() {
  local n="$1" log="e2e-artifacts/maestro-$1/maestro.log" ms
  ms="$(grep -oE 'Flush nach [0-9]+ ms' "$log" 2>/dev/null | tail -n 1 | grep -oE '[0-9]+' || true)"
  if [ -n "$ms" ]; then
    echo "::notice title=E2E::Flush nach ${ms} ms (Versuch ${n})"
  else
    echo "e2e: Flush-Zeit nicht in ${log} gefunden." >&2
  fi
}

# Screenshot, Gerätelog und Kurzfassung fürs Job-Log, wie `diagnose_android` im
# Startcheck, dazu der Speicher des Runners (Verdacht bei Emulator-Aussetzern).
diagnose() {
  local n="$1" dir=e2e-artifacts
  adb exec-out screencap -p >"$dir/screen-$n.png" || true
  adb logcat -d >"$dir/device-$n.log" 2>&1 || true
  echo "e2e: Diagnose (android)" >&2
  adb shell dumpsys window | grep -E 'mCurrentFocus|mFocusedApp' || true
  adb shell pidof com.elternflow.app || echo "e2e: App-Prozess läuft nicht." >&2
  adb logcat -d -b crash || true
  adb logcat -d -s ReactNativeJS:V ReactNative:V AndroidRuntime:E | tail -n 80 || true
  maestro hierarchy | grep -oE '"(resource-id|text|accessibilityText)" *: *"[^"]+"' | head -n 60 || true
  free -m || true
}

# Der erste zutreffende Fall gewinnt, in der Reihenfolge der Schritte: Ein
# früher Ausfall erklärt alles Spätere, und `result` fehlt dann ohnehin.
verdict() {
  local env_title="E2E · Prüfumgebung" app_title="E2E · App" result
  if [ "${SETUP_OUTCOME:?SETUP_OUTCOME fehlt}" != success ]; then
    echo "::error title=${env_title}::Einrichtung scheiterte (mise, Pins, bun install)."
    exit 1
  fi
  if [ "${SUPABASE_OUTCOME:?SUPABASE_OUTCOME fehlt}" != success ]; then
    echo "::error title=${env_title}::Supabase startete nicht."
    exit 1
  fi
  if [ "${BUILD_OUTCOME:?BUILD_OUTCOME fehlt}" != success ]; then
    echo "::error title=${app_title}::Prebuild oder Gradle-Build scheiterte."
    exit 1
  fi
  if [ "${KVM_OUTCOME:?KVM_OUTCOME fehlt}" != success ]; then
    echo "::error title=${env_title}::KVM ließ sich nicht freischalten."
    exit 1
  fi
  if [ "${MAESTRO_OUTCOME:?MAESTRO_OUTCOME fehlt}" != success ]; then
    echo "::error title=${env_title}::Maestro-Installation scheiterte."
    exit 1
  fi
  if [ ! -e e2e-artifacts/result ]; then
    echo "::error title=${env_title}::Emulator bootete nicht (zwei Anläufe)."
    exit 1
  fi
  result="$(cat e2e-artifacts/result)"
  case "$result" in
    ok) return 0 ;;
    env)
      echo "::error title=${env_title}::Server oder Konto fehlten, nicht die App. Ursache im Log des Schritts E2E und in flow-N.log im Artefakt e2e-android."
      exit 1
      ;;
    *)
      echo "::error title=${app_title}::Der Flow scheiterte. Ablauf in flow-N.log, Screenshot und Gerätelog im Artefakt e2e-android."
      exit 1
      ;;
  esac
}

# Relative Pfade (Artefakte, Flow, App) gelten ab der Repo-Wurzel, egal aus
# welchem Verzeichnis der Workflow-Step aufruft. Ohne CDPATH, sonst könnte `cd`
# den relativen Pfad in einem fremden Verzeichnis auflösen.
CDPATH='' cd -- "$(dirname -- "$0")/.." >/dev/null

case "${1:-}" in
  run)
    [ "$#" -eq 2 ] || usage
    run_e2e "$2"
    ;;
  verdict)
    [ "$#" -eq 1 ] || usage
    verdict
    ;;
  *) usage ;;
esac
