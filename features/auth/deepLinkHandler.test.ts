import { describe, expect, spyOn, test } from "bun:test";
import * as Linking from "expo-linking";

import {
  initDeepLinkHandler,
  parseDeepLink,
  redirectSystemPath,
  type ParsedDeepLink,
} from "./deepLinkHandler";
import { usePendingAuthLinkStore } from "./pendingAuthLink";
import { markInviteLinkDone, usePendingInviteStore } from "./pendingInvite";

describe("parseDeepLink", () => {
  test("confirm URL with token_hash and type=email", () => {
    const result = parseDeepLink("elternflow://auth/confirm?token_hash=abc123&type=email");
    const expected: ParsedDeepLink = {
      kind: "auth-confirm",
      tokenHash: "abc123",
      otpType: "email",
    };
    expect(result).toEqual(expected);
  });

  test("recovery URL", () => {
    const result = parseDeepLink("elternflow://auth/recovery?token_hash=xyz789&type=recovery");
    expect(result).toEqual({
      kind: "auth-recovery",
      tokenHash: "xyz789",
      otpType: "recovery",
    });
  });

  test("invite URL with token in path", () => {
    const result = parseDeepLink("elternflow://invite/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee");
    expect(result).toEqual({
      kind: "invite",
      token: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
    });
  });

  test("missing token_hash → null (malformed)", () => {
    expect(parseDeepLink("elternflow://auth/confirm?type=email")).toBeNull();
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

  test("Auth-Links landen nie auf +not-found, auch in der Form aus der Mail", () => {
    for (const path of [
      "elternflow://auth/confirm?token_hash=x&type=email",
      "elternflow://auth/recovery#access_token=x&type=recovery",
      "/auth/confirm?token_hash=x&type=email",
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

  test("merkt einen Auth-Link nur, statt ihn selbst einzulösen", () => {
    // Eingelöst ersetzte er eine bestehende Sitzung ungefragt; das entscheidet `AuthLinkHost`.
    let deliver: (event: { url: string }) => void = () => {};
    const listen = spyOn(Linking, "addEventListener").mockImplementation((_type, handler) => {
      deliver = handler;
      return { remove: () => {} };
    });
    usePendingAuthLinkStore.setState({ link: null });

    initDeepLinkHandler();
    deliver({ url: "elternflow://auth/confirm?token_hash=fremd&type=email" });

    expect(usePendingAuthLinkStore.getState().link).toEqual({
      kind: "auth-confirm",
      tokenHash: "fremd",
      otpType: "email",
    });
    listen.mockRestore();
  });
});
