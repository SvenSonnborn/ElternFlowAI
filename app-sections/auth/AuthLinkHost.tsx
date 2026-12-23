import { router } from "expo-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { confirmDestructive } from "@/app-sections/shared";
import { type AuthLink, usePendingAuthLinkStore, useSession, useSignOut } from "@/features/auth";
import { supabase } from "@/features/supabase";

async function redeem(link: AuthLink): Promise<void> {
  const { error } = await supabase.auth.verifyOtp({
    token_hash: link.tokenHash,
    type: link.otpType,
  });
  if (error) console.warn("[AuthLinkHost] verifyOtp failed", error);
  // Nach einer Bestätigung führt `AuthGate` weiter, sobald die Sitzung steht.
  if (link.kind === "auth-recovery") {
    router.replace(error ? "/(auth)/reset-password" : "/(auth)/new-password");
  }
}

/**
 * Löst einen Auth-Link ein, aber nie ungefragt über eine bestehende Sitzung
 * hinweg: Ein zugeschickter Link für ein fremdes Konto tauschte sonst still das
 * Konto, und die Familie trüge ihre Daten dort ein (ADR-076).
 *
 * Nach „Neu anmelden" meldet er erst ab und legt den Link dann zurück in den
 * Store; eingelöst wird er vom Host, der im Login neu mountet. Zurückgelegt wird
 * erst nach dem ganzen `signOut`, denn dessen `qc.clear()` träfe sonst schon die
 * Abfragen des neuen Kontos. Schlägt das Abmelden fehl, verfällt der Link.
 */
export function AuthLinkHost(): null {
  const { t } = useTranslation();
  const { status } = useSession();
  const link = usePendingAuthLinkStore((s) => s.link);
  const { mutateAsync: signOut } = useSignOut();

  useEffect(() => {
    if (!link || status === "loading") return;
    const ask = status === "authenticated";
    // Zuerst entnehmen, vor allem Asynchronen: Der Token gilt nur einmal.
    usePendingAuthLinkStore.setState({ link: null, asking: ask ? link : null });
    const handled = ask
      ? confirmDestructive({
          title: t("auth.link.switchTitle"),
          body: t("auth.link.switchBody"),
          confirm: t("auth.link.switchConfirm"),
          cancel: t("action.cancel"),
        }).then(async (ok) => {
          // Ein neuerer Link kann diesen überholen, solange der Dialog steht (iOS
          // lässt beide stehen) und während des Abmeldens. Dann gilt nur der neuere.
          const isCurrent = () => usePendingAuthLinkStore.getState().asking === link;
          if (!ok || !isCurrent()) return;
          await signOut("local");
          if (isCurrent()) usePendingAuthLinkStore.setState({ link, asking: null });
        })
      : redeem(link);
    handled.catch((e: unknown) => console.warn("[AuthLinkHost] auth link handling failed", e));
  }, [link, status, t, signOut]);

  return null;
}
