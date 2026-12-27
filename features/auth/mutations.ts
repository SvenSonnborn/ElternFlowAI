import { useMutation } from "@tanstack/react-query";

import { usePendingDeleteStore } from "@/features/shared";
import { supabase } from "@/features/supabase";

interface SignUpVars {
  email: string;
  password: string;
}

interface SignInVars {
  email: string;
  password: string;
}

interface ResetVars {
  email: string;
}

interface VerifyResetCodeVars {
  email: string;
  code: string;
}

interface UpdatePasswordVars {
  password: string;
}

export function useSignUp() {
  return useMutation({
    mutationFn: async ({ email, password }: SignUpVars) => {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: "elternflow://auth/confirm" },
      });
      if (error) throw error;
      return data;
    },
  });
}

export function useSignIn() {
  return useMutation({
    mutationFn: async ({ email, password }: SignInVars) => {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      return data;
    },
  });
}

/**
 * Meldet ab — und schließt vorher alle offenen Undo-Fenster.
 *
 * Das `flush()` steht **vor** dem `signOut`, weil eine verzögerte Löschung nur
 * unter der Session gelingt, die sie ausgelöst hat: Der Toast steht direkt
 * über der Tab-Bar, Einstellungen ist ein Tap — sich innerhalb der fünf
 * Sekunden abzumelden ist erreichbar. Danach scheiterte das Löschen: `anon`
 * darf `delete_task` nicht ausführen, und bei einem Termin wirft
 * `fetchEventById`. Gelöscht wäre nichts, der Eintrag stünde beim nächsten Login
 * wieder da, und der Fehler-Toast stünde erst über dem Login: Sein Store liegt
 * auf Modulebene und überdauert den `ToastProvider`.
 *
 * Query-Cache, Toasts, Konflikte, optimistische Termine und den Aufgabenfilter
 * räumt nicht dieser Hook, sondern `useClearOnAccountChange`: So trifft es auch
 * eine Sitzung, die von selbst endet. Ein Fehler von `signOut` heißt nicht, dass
 * sie noch da ist: Ohne Netz behält auth-js sie bei `global`, bei `"local"`
 * entfernt es sie vor der Anfrage. Geräumt wird, sobald sie weg ist.
 *
 * Ohne Argument meldet `signOut` das Konto auf allen Geräten ab (Supabase-Default
 * `global`). `"local"` braucht der Kontowechsel über einen Einladungslink: Sein
 * Dialog verspricht „auf diesem Gerät", und auf einem fremden Gerät soll der
 * Besitzer auf seinen eigenen angemeldet bleiben.
 */
export function useSignOut() {
  return useMutation({
    // `void`, damit `mutate()` ohne Argument weiter typisiert.
    mutationFn: async (scope: "global" | "local" | void) => {
      // Warten, nicht nur anstoßen: `signOut` entfernt die lokale Session, und
      // ein Löschen, das seinen Token erst danach auflöst, liefe unangemeldet und
      // scheiterte; der Fehler-Toast stünde erst über dem Login.
      // Der Watchdog in `commit` begrenzt, wie lange das Abmelden dafür wartet.
      await usePendingDeleteStore.getState().flush();
      const { error } = await supabase.auth.signOut({ scope: scope ?? "global" });
      if (error) throw error;
    },
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: async ({ email }: ResetVars) => {
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      if (error) throw error;
    },
  });
}

/**
 * Löst den Code aus der Reset-Mail ein. Ein Code statt eines Links, weil ein
 * PKCE-Link nur fünf Minuten ab der Anforderung gilt (ADR-076). Supabase meldet
 * danach `PASSWORD_RECOVERY`, und `AuthGate` führt zu „Neues Passwort“.
 */
export function useVerifyResetCode() {
  return useMutation({
    mutationFn: async ({ email, code }: VerifyResetCodeVars) => {
      const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "recovery" });
      if (error) throw error;
    },
  });
}

export function useUpdatePassword() {
  return useMutation({
    mutationFn: async ({ password }: UpdatePasswordVars) => {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
    },
  });
}
