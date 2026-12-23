import { webcrypto } from "node:crypto";

jest.mock("expo-crypto", () => ({
  getRandomValues: jest.fn((array: Uint32Array) => array.fill(7)),
  digest: jest.fn((algorithm: string, data: NodeJS.BufferSource) =>
    jest
      .requireActual<typeof import("node:crypto")>("node:crypto")
      .webcrypto.subtle.digest(algorithm, data),
  ),
}));

const original = Object.getOwnPropertyDescriptor(globalThis, "crypto");
const setCrypto = (value: unknown) =>
  Object.defineProperty(globalThis, "crypto", { value, configurable: true, writable: true });

describe("webCrypto", () => {
  afterEach(() => {
    if (original) Object.defineProperty(globalThis, "crypto", original);
  });

  it("ohne WebCrypto (Hermes): Zufall und SHA-256 kommen aus expo-crypto", async () => {
    setCrypto(undefined);
    jest.isolateModules(() => void jest.requireActual("./webCrypto"));

    expect(Array.from(crypto.getRandomValues(new Uint32Array(2)))).toEqual([7, 7]);
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("abc"));
    expect(Buffer.from(hash).toString("hex")).toMatch(/^ba7816bf8f01cfea/);
  });

  it("vorhandenes WebCrypto (Web) bleibt stehen", () => {
    setCrypto(webcrypto);
    jest.isolateModules(() => void jest.requireActual("./webCrypto"));
    expect(crypto).toBe(webcrypto);
  });
});
