# Pattern · Reset Password & New Password

Implemented by `app-sections/auth/ResetPasswordScreen.tsx` and `app-sections/auth/NewPasswordScreen.tsx`.

## Goal

Recover account access without admin contact. Two screens; a code from the email is the bridge between them. A password can only be changed with a valid session, which on this path comes from that code.

## Why a code, not a link

A reset link would expire a few minutes after it was requested, and that limit cannot be changed. A typed code stays valid for an hour, as the mail says, and also works when the mail is read on another device. And a link that carries a token would sign in any device that opens it, so someone could send a parent a link to a foreign account.

## Anatomy — Screen 1: Reset Password

1. Back arrow only (no progress)
2. H2 `auth.reset.title`
3. Sub `auth.reset.sub`
4. Email field
5. Primary CTA `auth.reset.submit`, enabled once the email looks valid
6. After submit: success banner (`auth.reset.success`) under the button — _always_, regardless of whether the email exists or the request failed (enumeration protection)
7. After submit, below the banner: code field (`auth.reset.codeField`, number pad, one-time-code autofill)
8. Error banner for a rejected code, between the code field and the next button
9. Primary CTA _Weiter_, enabled once there is a valid email and a code
10. Footer link `auth.reset.backToLogin`

After the first submit the send button turns soft, so _Weiter_ is the main action; pressing it again sends a new code.

A wrong, expired or unknown code all give the same message (`auth.error.codeInvalid`). Editing the email or the code clears it. A valid code starts a recovery session and the auth gate moves to screen 2; the screen does not navigate itself.

## Anatomy — Screen 2: New Password

Reached through the recovery session. While that session lasts, the auth gate keeps the user on this screen; there is no back arrow. After an app restart the session counts as an ordinary one and the user is simply signed in.

Without any session the screen does not redirect away: the form renders, and saving fails with an error banner.

1. H2 `auth.newPassword.title`
2. Sub `auth.newPassword.sub`
3. Error banner, when saving failed
4. Password field + 4-bar strength meter with its label (shown once typing starts)
5. Confirm password field
6. Primary CTA `auth.newPassword.save`
7. Success: sign out on this device + redirect to login + toast `auth.newPassword.saved`. Other devices are signed out by the server.

## Validation

- Screen 1: the email format is checked while typing and only gates the button; no inline message.
- Screen 2: the strength score must reach "good". Length counts towards it, but a short password with mixed characters can also pass, although the sub-copy asks for 8.
- Confirm match — `auth.newPassword.pwMismatch` inline if mismatch.

## Why force sign-out after password change

Recovery sessions are a special transient state. Letting the user remain authenticated after a password change would grant tabs access without a fresh login — sloppy. Force a sign-out and prompt for the new password. One extra step; clean state.

## Accessibility

- Both password fields wire to `autoComplete="new-password"`.
- Strength meter labels (`weak`/`fair`/`good`/`strong`) are shown as text below the bars, as supplementary information, not as the only error message.
- Banners have `accessibilityRole="alert"`. **Not built yet:** VoiceOver and TalkBack do not announce them when they appear.
