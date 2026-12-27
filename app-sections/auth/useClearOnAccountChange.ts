import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { useConflictStore } from "@/app-sections/shared/conflictStore";
import { useToastStore } from "@/app-sections/shared/toastStore";
import { useSessionStore } from "@/features/auth/session";
import { useOptimisticEventsStore } from "@/features/calendar/optimisticEvents";
import { useTaskFilterStore } from "@/features/tasks/filterStore";

/**
 * Räumt weg, was vom bisherigen Konto noch da ist, sobald die Konto-Id der
 * Sitzung wechselt: Konflikt-Dialoge, Toasts, Query-Cache, optimistische Termine
 * und den Aufgabenfilter. Die Keys von Terminen, Aufgaben und Essensplänen tragen
 * weder Konto noch Familie, das nächste sähe sonst diese Daten.
 *
 * Am Store statt am Knopf „Abmelden“, weil eine Sitzung auch von selbst endet.
 * Auch beim Anmelden, weil ohne Sitzung noch etwas eintreffen kann.
 *
 * Als Abo statt als Effekt auf `useSession()`: So ist geräumt, bevor `signOut`
 * auflöst, und ein Toast direkt danach bleibt stehen.
 */
export function useClearOnAccountChange(): void {
  const queryClient = useQueryClient();
  useEffect(
    () =>
      useSessionStore.subscribe((state, prev) => {
        if (state.session?.user.id === prev.session?.user.id) return;
        useConflictStore.setState({ queue: [] });
        useToastStore.getState().clear();
        queryClient.clear();
        useOptimisticEventsStore.getState().clear();
        useTaskFilterStore.getState().reset();
      }),
    [queryClient],
  );
}
