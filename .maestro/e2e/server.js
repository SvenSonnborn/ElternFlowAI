/* global http, json, output, SUPABASE_URL, SUPABASE_KEY, TASK_ID, E2E_EMAIL, E2E_PASSWORD, UNDO_WINDOW_MS, STEP */
// Server-Prüfung für .maestro/e2e/flush.yaml. Ein Skript, zwei Schritte über
// STEP: `seed` meldet sich an und prüft, dass die Seed-Aufgabe da ist, `flush`
// fragt die REST-API ab, bis die Zeile weg ist.
//
// Fristregel (Anti-Ziel 1 der Spec): Grün gibt es nur, wenn die Antwort
// „Zeile weg“ vor t0 + UNDO_WINDOW_MS eingetroffen ist. Eine spätere Antwort
// ist von einem Löschen durch den Timer des Toasts nicht zu unterscheiden,
// belegt also nicht den Flush beim Hintergrundwechsel. `sent` wird vor,
// `received` nach dem Request genommen: Ein Poll, der erst nach der Frist
// startet, ist nicht aussagekräftig; ein App-Fehler liegt erst vor, wenn ein
// rechtzeitiger Poll die Zeile noch gesehen hat.
//
// Fehlertexte beginnen mit `Umgebung:` oder `App:`; scripts/e2e.sh sucht nach
// `Umgebung:`, um Ausfälle der Umgebung nicht der App anzulasten. Jeder
// HTTP-Fehler ist deshalb `Umgebung:` und nie grün, auch mit leerem Body.
// Nichts spricht mit einem anderen Host als dem lokalen Stack.

if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(String(SUPABASE_URL))) {
  throw new Error(
    "Umgebung: SUPABASE_URL ist nicht lokal (" +
      SUPABASE_URL +
      "), nur 127.0.0.1 und localhost sind erlaubt",
  );
}
// `typeof`, weil Maestro eine nicht gesetzte Variable je nach Weg als
// undefined liefert; so wirft auch ein nie deklarierter Name nicht.
if (typeof SUPABASE_KEY !== "string" || SUPABASE_KEY === "") {
  throw new Error("Umgebung: SUPABASE_KEY fehlt, mit -e SUPABASE_KEY=… übergeben");
}

let base = String(SUPABASE_URL).replace(/\/$/, "");
let taskUrl = base + "/rest/v1/tasks?id=eq." + TASK_ID + "&select=id";

function queryTask() {
  return http.get(taskUrl, {
    headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + output.token },
  });
}

function restFailed(status) {
  return new Error("Umgebung: REST-Abfrage scheiterte (HTTP " + status + ")");
}

if (STEP === "seed") {
  let login = http.post(base + "/auth/v1/token?grant_type=password", {
    headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email: E2E_EMAIL, password: E2E_PASSWORD }),
  });
  if (login.status !== 200) {
    throw new Error(
      "Umgebung: Anmeldung als " + E2E_EMAIL + " scheiterte (HTTP " + login.status + ")",
    );
  }
  output.token = json(login.body).access_token;

  let seeded = queryTask();
  if (seeded.status !== 200) throw restFailed(seeded.status);
  if (json(seeded.body).length === 0) {
    throw new Error(
      "Umgebung: Aufgabe " +
        TASK_ID +
        " fehlt für " +
        E2E_EMAIL +
        ", Seed verbraucht — supabase db reset",
    );
  }
} else if (STEP === "flush") {
  let deadline = Number(output.t0) + Number(UNDO_WINDOW_MS);
  // Ohne t0 wäre die Frist NaN, jeder Vergleich false und ein Timer-Löschen gälte als Flush.
  if (!Number.isFinite(deadline)) {
    throw new Error("Umgebung: t0 fehlt, Ergebnis nicht aussagekräftig");
  }
  let first = true;
  while (true) {
    let sent = Date.now();
    if (sent > deadline) {
      throw new Error(
        first
          ? "Umgebung: zu langsam — erster Poll lag hinter der Frist, Ergebnis nicht aussagekräftig"
          : "App: Flush kam nicht vor Ablauf des Undo-Fensters an (Aufgabe " +
              TASK_ID +
              " noch da)",
      );
    }
    first = false;
    let reply = queryTask();
    let received = Date.now();
    if (reply.status !== 200) throw restFailed(reply.status);
    if (json(reply.body).length === 0) {
      if (received > deadline) {
        throw new Error(
          "Umgebung: zu langsam — Antwort kam nach der Frist, Timer und Flush nicht zu unterscheiden",
        );
      }
      console.log("Flush nach " + (received - Number(output.t0)) + " ms");
      break;
    }
  }
} else {
  throw new Error("Umgebung: unbekannter STEP " + STEP);
}
