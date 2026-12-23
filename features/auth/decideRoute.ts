import type { SessionStatus } from "./session";

export type RouteGroup = "auth" | "onboarding" | "tabs" | "other";

/**
 * Die eine Zuordnung, die `AuthGate` und `InviteLinkHost` teilen, damit beide
 * dieselbe Gruppe sehen. `"other"` sind Root-Routen wie `settings`, `event/*`
 * und `task/*`: `decideRoute` lässt dort einen Familiennutzer stehen und
 * leitet alle anderen um; `decideInviteLink` fragt dort wie in den Tabs.
 */
export function segmentToGroup(segment: string | undefined): RouteGroup {
  if (segment === "(auth)") return "auth";
  if (segment === "(onboarding)") return "onboarding";
  if (segment === "(tabs)") return "tabs";
  return "other";
}

export interface RouteDecisionInput {
  sessionStatus: SessionStatus;
  hasParent: boolean;
  parentIsLoading: boolean;
  currentGroup: RouteGroup;
  /** Kommt die Sitzung aus einem Reset-Code (`useSessionStore`)? */
  recovery: boolean;
  /** Steht der Nutzer schon auf „Neues Passwort“? */
  onNewPassword: boolean;
}

export type RoutePath = "/(auth)/login" | "/(auth)/new-password" | "/(onboarding)/2" | "/(tabs)";

/**
 * Decide whether to redirect, given session + parent + current location.
 * Returns `null` to mean "stay where you are".
 *
 * Critical rule: a user inside (onboarding) is never auto-redirected to
 * (tabs) when the parent row appears mid-flow (which happens right after
 * Step 2 commits via create_family RPC). Only Step 5's explicit "Zum
 * Dashboard" button leaves the onboarding group.
 *
 * Eine Reset-Sitzung führt nur zu „Neues Passwort“ (patterns/reset-password.md):
 * Ohne diese Regel schickte die Gruppe `auth` sie sofort in die Tabs oder ins
 * Onboarding.
 */
export function decideRoute(input: RouteDecisionInput): RoutePath | null {
  if (input.sessionStatus === "loading") return null;
  if (input.sessionStatus === "authenticated" && input.parentIsLoading) return null;

  if (input.sessionStatus === "unauthenticated") {
    return input.currentGroup === "auth" ? null : "/(auth)/login";
  }

  if (input.recovery) return input.onNewPassword ? null : "/(auth)/new-password";

  // authenticated
  if (!input.hasParent) {
    return input.currentGroup === "onboarding" ? null : "/(onboarding)/2";
  }

  // authenticated + has parent
  if (input.currentGroup === "auth") return "/(tabs)";
  return null;
}
