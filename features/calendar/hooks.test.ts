/**
 * Ladetest: hält fest, dass `bun:test`-Suiten in `features/calendar` die Hooks
 * importieren dürfen. `hooks.ts` zieht über `useTheme` NativeWind und
 * `expo-status-bar` herein; der Preload (`bun.test.preload.ts`) stubbt beide.
 */
import { expect, test } from "bun:test";

import * as hooks from "./hooks";

test("hooks.ts lädt unter bun test", () => {
  expect(typeof hooks.useEventTypes).toBe("function");
});
