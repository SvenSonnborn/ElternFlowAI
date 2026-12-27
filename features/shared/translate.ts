/**
 * Structural subset of i18next's `t` — narrow enough that the `TFunction` from
 * `useTranslation()` and one from a bare `createInstance()` both satisfy it.
 * i18next 27 distinguishes a key alone from a key with options. An optional
 * second parameter would also allow an explicit `undefined`. Numbers are allowed
 * for `count`: i18next picks no plural form for a string.
 *
 * Sample fixtures take this as an argument instead of reaching for i18next's
 * module-level `t`. That global resolves against whatever language the running
 * app happens to have initialised, and before `i18n.init()` it returns an
 * empty string — not the key, not even `defaultValue` — so fixtures would
 * silently carry blank copy. Passing the caller's own `t` also means the
 * fixtures follow a language switch instead of freezing at import time.
 */
export type Translate = {
  (key: string): string;
  (key: string, params: Record<string, string | number>): string;
};
