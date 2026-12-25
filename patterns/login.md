# Pattern · Login & Login Failed

Implemented by `app-sections/auth/LoginScreen.tsx`.

## Goal

- Fast for returning users. One-tap social login is **Not built yet** (waits for the Google and Apple providers).
- For errors, **never blame the user** — phrase recovery first ("Versuch es noch einmal oder setze dein Passwort zurück."). **Not built yet:** the error banner does not show this line today.

## Anatomy

### Login (default — V1 Centered)

1. Status bar
2. Brand name + tagline, centred. The logo orb cluster above them is **Not built yet**.
3. Email field (with `mail` leading icon)
4. Password field (with `lock` leading icon). The `eye` toggle that reveals the password is **Not built yet**.
5. "Passwort vergessen?" right-aligned. An "Eingeloggt bleiben" checkbox is **Not built yet**; today the session is always kept.
6. Primary CTA: _Anmelden_ — enabled once both fields are filled, shows a spinner while signing in
7. Divider "ODER"
8. Google button — disabled, labelled "(Bald verfügbar)". **Not built yet** (waits for the Google provider).
9. Apple button — disabled, same label. **Not built yet** (waits for the Apple provider).
10. Footer "Neu hier? Konto erstellen" → [onboarding](./onboarding.md), step 1

No tab bar on auth screens. There is no navigation after a successful sign-in here: the auth gate routes to the dashboard, or to onboarding if the account has no family yet.

### Login — V2 Hero card (idea, not built)

A coloured hero panel on top with the orb cluster and a 2-line tagline ("Familienleben, entspannter."). Form takes the bottom half. Meant as the **marketing variant** (deeplinks from landing page).

### Email confirmed, not signed in

The confirmation link from registration signs the user in only when it is opened within a few minutes on the device that registered. Otherwise the address is still confirmed, but the app lands on this screen with a mint banner above the form: `auth.emailConfirmed`. The banner goes away once a sign-in attempt fails or the user is signed in; an error banner takes its place.

**Not built yet:** a hint for an expired confirmation mail. Today that link opens the login without any message, signing in then reports that the email still needs confirming, and there is no button to send the mail again.

### Login Failed

Identical to V1 but:

- Above the form: red error banner with headline `auth.error.title` and, below it, a sentence for the actual cause (wrong credentials, unconfirmed email, no connection, …). The headline is the same for every cause today.

**Not built yet:**

- A `warning` icon in the banner.
- `shadow.ringDanger` on both fields.
- An inline tip below the email field if a likely typo is detected ("Tippfehler? Vielleicht „gmail.com"").
- A secondary ghost CTA _Magic-Link per E-Mail senden_.

## Validation

- Wrong credentials give one combined message; the app never says whether the email or the password was wrong.
- The login form does not check email format or password length; the server decides.

**Not built yet:**

- Email format check on blur.
- Surfacing the magic-link option more prominently on the second failed attempt.
- Rate-limit handling: after repeated failures, switch the primary CTA to "Magic-Link senden" and disable the password input.

## Accessibility

- Fields are wired to `autocomplete=email` and `current-password`.
- Both banners have the `alert` role. **Not built yet:** VoiceOver and TalkBack do not announce them when they appear.
- **Not built yet:** the eye toggle, which should expose `aria-pressed`.
