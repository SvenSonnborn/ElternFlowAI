import { describe, expect, spyOn, test } from "bun:test";
import * as Linking from "expo-linking";

import {
  initDeepLinkHandler,
  parseDeepLink,
  redirectSystemPath,
  type ParsedDeepLink,
} from "./deepLinkHandler";
import { markInviteLinkDone, usePendingInviteStore } from "./pendingInvite";

describe("parseDeepLink", () => {
  test("der Bestätigungs-Link trägt einen Code", () => {
    const expected: ParsedDeepLink = { kind: "auth-confirm", code: "abc123" };
    expect(parseDeepLink("elternflow://auth/confirm?code=abc123")).toEqual(expected);
  });

  // Beide Formen melden jedes Gerät an, auch eines, das nichts angefordert hat (ADR-076).
  test("Links mit fremd einlösbarer Anmeldung zählen nicht", () => {
    for (const url of [
      "elternflow://auth/confirm?token_hash=abc123&type=email",
      "elternflow://auth/confirm#access_token=x&refresh_token=y&type=signup",
    ]) {
      expect(parseDeepLink(url)).toBeNull();
    }
  });

  test("invite URL with token in path", () => {
    const result = parseDeepLink("elternflow://invite/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee");
    expect(result).toEqual({
      kind: "invite",
      token: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
    });
  });

  // Der Reset läuft über den eingetippten Code, nicht über einen Link.
  test("Reset-Links gibt es nicht", () => {
    expect(parseDeepLink("elternflow://auth/recovery?code=xyz789")).toBeNull();
  });

  test("fehlender Code → null", () => {
    expect(parseDeepLink("elternflow://auth/confirm")).toBeNull();
  });

  test("unknown host → null", () => {
    expect(parseDeepLink("elternflow://settings")).toBeNull();
  });

  test("non-elternflow scheme → null", () => {
    expect(parseDeepLink("https://example.com/auth/confirm")).toBeNull();
  });

  test("invalid URL string → null", () => {
    expect(parseDeepLink("not a url")).toBeNull();
    expect(parseDeepLink("")).toBeNull();
  });
});

describe("redirectSystemPath", () => {
  const uuid = "0b9a4a52-5f0e-4c8e-9a43-2d1f6a7c9e10";
  test("Einladungslinks gehen beim Kaltstart auf /", () => {
    const initial = true;
    expect(redirectSystemPath({ path: `elternflow://invite/${uuid}`, initial })).toBe("/");
    expect(redirectSystemPath({ path: `/invite/${uuid}`, initial })).toBe("/");
  });

  test("Einladungslinks bei laufender App lassen den Screen stehen", () => {
    const initial = false;
    expect(redirectSystemPath({ path: `elternflow://invite/${uuid}`, initial })).toBeNull();
    expect(redirectSystemPath({ path: `/invite/${uuid}`, initial })).toBeNull();
  });

  test("Bestätigungs-Links landen nie auf +not-found", () => {
    for (const path of [
      "elternflow://auth/confirm?code=x",
      "/auth/confirm?code=x",
      "elternflow:///auth/confirm?code=x",
      "elternflow://auth/confirm?error=access_denied&error_code=otp_expired",
    ]) {
      expect(redirectSystemPath({ path, initial: true })).toBe("/");
      expect(redirectSystemPath({ path, initial: false })).toBeNull();
    }
  });

  for (const initial of [true, false]) {
    test(`alles andere bleibt unverändert (initial=${initial})`, () => {
      for (const path of ["elternflow://event/abc", "/event/abc", "/authx/confirm", "::::"]) {
        expect(redirectSystemPath({ path, initial })).toBe(path);
      }
    });
  }
});

describe("initDeepLinkHandler", () => {
  test("behandelt die Start-URL nur beim ersten Mount", async () => {
    // Das Root-Layout wird beim Kaltstart zweimal gemountet; jeder Mount ruft
    // `initDeepLinkHandler`, `getInitialURL` liefert jedes Mal denselben Link.
    const token = "3f2b8c1e-0000-4000-8000-000000000001";
    const initial = spyOn(Linking, "getInitialURL").mockResolvedValue(
      `elternflow://invite/${token}`,
    );
    usePendingInviteStore.setState({ token: null, hydrated: false, done: null });
    const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

    initDeepLinkHandler()();
    await settle();
    expect(usePendingInviteStore.getState().token).toBe(token);
    // Der Host hat die Registrierung geöffnet.
    markInviteLinkDone({ token, action: "openRegister" });

    initDeepLinkHandler()();
    await settle();
    // Ein zweites Merken setzte `done` zurück, der Host pushte erneut.
    expect(usePendingInviteStore.getState().done).toEqual({ token, action: "openRegister" });
    initial.mockRestore();
  });
});
