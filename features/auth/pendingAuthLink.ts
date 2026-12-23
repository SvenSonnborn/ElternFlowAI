import { create } from "zustand";

import type { ParsedDeepLink } from "./deepLinkHandler";

/** Ein Link, der beim Einlösen eine Sitzung herstellt (E-Mail bestätigen, Passwort zurücksetzen). */
export type AuthLink = Exclude<ParsedDeepLink, { kind: "invite" }>;

/**
 * Übergabe vom Link-Handler an `AuthLinkHost`. `link` wartet auf seine
 * Behandlung, `asking` ist der Link, dessen Rückfrage gerade offen ist. Beides
 * liegt im Store und nicht im Host, weil `AuthGate` den Host beim Abmelden
 * abbaut und im Login neu mountet.
 *
 * Bewusst nur im Speicher: Der Token gilt einmal und meldet an, er gehört nicht
 * nach AsyncStorage.
 */
export const usePendingAuthLinkStore = create<{ link: AuthLink | null; asking: AuthLink | null }>(
  () => ({ link: null, asking: null }),
);
