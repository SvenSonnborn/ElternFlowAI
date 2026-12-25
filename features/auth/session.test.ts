import type { AuthChangeEvent } from "@supabase/supabase-js";

import { describe, expect, test } from "bun:test";

import { selectStatus, type SessionStoreSnapshot, useSessionStore } from "./session";

const empty: SessionStoreSnapshot = { session: null, initialized: false };
const ready: SessionStoreSnapshot = { session: null, initialized: true };
const authed: SessionStoreSnapshot = {
  session: { user: { id: "u1" }, access_token: "x" } as never,
  initialized: true,
};

describe("selectStatus", () => {
  test("returns 'loading' before init completes", () => {
    expect(selectStatus(empty)).toBe("loading");
  });
  test("returns 'unauthenticated' after init with no session", () => {
    expect(selectStatus(ready)).toBe("unauthenticated");
  });
  test("returns 'authenticated' once a session is set", () => {
    expect(selectStatus(authed)).toBe("authenticated");
  });
});

describe("applyAuthEvent", () => {
  const session = authed.session;
  const apply = (event: AuthChangeEvent, next = session) => {
    useSessionStore.getState().applyAuthEvent(event, next);
    return useSessionStore.getState().recovery;
  };

  test("eine Reset-Sitzung bleibt eine, bis sich jemand abmeldet", () => {
    expect(apply("PASSWORD_RECOVERY")).toBe(true);
    expect(useSessionStore.getState().session).toBe(session);
    expect(apply("TOKEN_REFRESHED")).toBe(true);
    expect(apply("USER_UPDATED")).toBe(true);
    expect(apply("SIGNED_OUT", null)).toBe(false);
    expect(useSessionStore.getState().session).toBeNull();
  });

  test("auf Web meldet auth-js bei jeder Rückkehr zum Tab SIGNED_IN: die Reset-Sitzung bleibt", () => {
    apply("PASSWORD_RECOVERY");
    expect(apply("SIGNED_IN")).toBe(true);
  });

  test("meldet sich ein anderes Konto an, ist es keine Reset-Sitzung mehr", () => {
    apply("PASSWORD_RECOVERY");
    expect(apply("SIGNED_IN", { user: { id: "u2" }, access_token: "y" } as never)).toBe(false);
  });

  test("der Bestätigungs-Merker übersteht den Start ohne Sitzung und endet mit einer Sitzung", () => {
    const merker = (event: AuthChangeEvent, next: typeof session) => {
      useSessionStore.getState().applyAuthEvent(event, next);
      return useSessionStore.getState().emailConfirmed;
    };
    useSessionStore.setState({ emailConfirmed: true });
    expect(merker("INITIAL_SESSION", null)).toBe(true);
    expect(merker("SIGNED_IN", session)).toBe(false);
    expect(merker("SIGNED_OUT", null)).toBe(false);
  });
});
