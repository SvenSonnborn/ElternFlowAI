import type { AuthChangeEvent, Session } from "@supabase/supabase-js";

import { useEffect } from "react";
import { create } from "zustand";

import { supabase } from "@/features/supabase";

export type SessionStatus = "loading" | "unauthenticated" | "authenticated";

export interface SessionStoreSnapshot {
  session: Session | null;
  initialized: boolean;
}

interface SessionState extends SessionStoreSnapshot {
  /**
   * Stammt die Sitzung aus einem Reset-Code? Nur im Speicher: Nach einem
   * Neustart ist sie eine gewöhnliche Sitzung.
   */
  recovery: boolean;
  /**
   * Bestätigt, aber nicht angemeldet: Der Login sagt es. Ein Merker statt eines
   * Route-Parameters, weil beim Kaltstart auch `AuthGate` auf den Login umleitet
   * und ein Parameter dabei verlorenginge, käme es nach dem Handler dran.
   */
  emailConfirmed: boolean;
  setSession: (s: Session | null) => void;
  /** Setzt Sitzung und `recovery` in einem Schritt, sonst leitete `AuthGate` dazwischen falsch um. */
  applyAuthEvent: (event: AuthChangeEvent, s: Session | null) => void;
  setInitialized: (b: boolean) => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  session: null,
  initialized: false,
  recovery: false,
  emailConfirmed: false,
  setSession: (s) => set({ session: s }),
  applyAuthEvent: (event, session) =>
    set((state) => ({
      session,
      emailConfirmed: !session && state.emailConfirmed,
      recovery:
        event === "PASSWORD_RECOVERY" ||
        // Am Konto festgemacht, nicht an `SIGNED_IN`: Das meldet auth-js auf Web
        // für dieselbe Sitzung bei jeder Rückkehr zum Tab.
        (state.recovery && session?.user.id === state.session?.user.id),
    })),
  setInitialized: (b) => set({ initialized: b }),
}));

export function selectStatus(snapshot: SessionStoreSnapshot): SessionStatus {
  if (!snapshot.initialized) return "loading";
  return snapshot.session ? "authenticated" : "unauthenticated";
}

export function useSession(): {
  status: SessionStatus;
  session: Session | null;
  userId: string | null;
} {
  // Subscribe to each field individually — Zustand compares with Object.is,
  // so a selector that returns a fresh object every call would trigger an
  // infinite render loop (the new object reference always !== the previous).
  const session = useSessionStore((s) => s.session);
  const initialized = useSessionStore((s) => s.initialized);
  const status = selectStatus({ session, initialized });
  return { status, session, userId: session?.user.id ?? null };
}

/**
 * `true` nur mit gültiger Sitzung. Familien-Queries (Spec §4 C) binden ihr
 * `enabled` daran, wenn sie keine eigene Sitzungs-Id im Key haben: Ohne
 * Sitzung fragten sie anonym ab, bekämen `42501` und blieben danach im
 * Fehlerzustand, obwohl der Login sie kurz darauf hätte füllen können. Mit
 * `enabled` läuft die Abfrage sofort los, sobald die Sitzung da ist, und bei
 * Abmeldung ruht auch eine Invalidierung. Aufrufer importieren aus
 * `@/features/auth/session`, nicht aus dem Barrel: Das zieht unter `bun test`
 * nativewind nach.
 */
export function useIsSignedIn(): boolean {
  return useSession().status === "authenticated";
}

export function useInitSession(): void {
  const setSession = useSessionStore((s) => s.setSession);
  const applyAuthEvent = useSessionStore((s) => s.applyAuthEvent);
  const setInitialized = useSessionStore((s) => s.setInitialized);

  useEffect(() => {
    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setSession(data.session);
      })
      .catch((err: unknown) => {
        if (!mounted) return;
        console.warn("supabase.auth.getSession failed", err);
        setSession(null);
      })
      .finally(() => {
        if (!mounted) return;
        setInitialized(true);
      });
    const { data: sub } = supabase.auth.onAuthStateChange((event, sess) => {
      if (!mounted) return;
      applyAuthEvent(event, sess);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [setSession, applyAuthEvent, setInitialized]);
}
