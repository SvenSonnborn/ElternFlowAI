# Pattern · Registration / Onboarding flow

Implemented by `app-sections/auth/RegisterScreen.tsx` (step 1) and `app-sections/onboarding/OnboardingStepScreen.tsx` (steps 2–5).

5 steps. Step 1 is the registration screen in the auth group and needs no session. Steps 2–5 each have their own route (`/(onboarding)/2` … `/5`), wrapped in a shared shell.

## Shared shell (steps 2–5)

```
┌──────────────────────────────────────────┐
│  ← back        ▰▰▱▱▱        Überspringen │   ← top bar (no gear)
│                                          │
│  EYEBROW: Schritt N von 5                │
│  H2 Title                                │
│  Sub-copy (1–2 lines)                    │
│                                          │
│  ⏎ Step content                          │
│                                          │
│  ─────────────────                       │
│  [ Primary CTA ]                         │
│  [ Secondary CTA ]                       │
└──────────────────────────────────────────┘
```

- Five step dashes; those up to the current step are mint, the rest `line-strong`.
- The back arrow goes to the previous screen; the user can step back without losing entered data, because the previous step still shows it. Input on the current step is only kept once _Weiter_ has saved it: going back from a half-filled step 4 discards it.
- "Überspringen" exists on steps 3 and 4 only and goes to the next step.
- Errors show as a red banner between the sub-copy and the step content.

## Step 1 · Email + Password

- Title, sub, email and password fields. A back arrow returns to the login; there is no step counter.
- Below password: 4-bar strength meter with a label. The score must reach "good" (three bars).
- Required: terms checkbox. The primary CTA is enabled once the email looks valid, the password is strong enough and the box is checked.
- Submit leads to "Schau in dein Postfach" (check email): the address, _Mail erneut senden_ (once), and "Falsche E-Mail? Zurück".

Email confirmation is required before step 2. The link in the mail signs in the device that registered and continues with step 2; if that does not work any more, see [login](./login.md), "Email confirmed, not signed in".

## Step 2 · Family name + Your name

- Family-name field with `users` leading icon. **Not built yet:** suggestion chips below it ("Familie {Localpart}", "Team {Localpart}", …; tap fills the field).
- Parent-name field with `user` leading icon (your own name). The initials for the avatar are derived from it.
- Avatar color picker: 6 swatches.
- Privacy assurance card at the bottom: "Eure Daten gehören euch", "Verschlüsselt in der EU gespeichert. Keine Werbung." A shield icon on it is **Not built yet**.
- Primary CTA _Weiter_, enabled once each visible name field has at least two characters.

**Commit path:** Step 2 is the only step that must commit a row. Submit creates the family (or accepts the invitation). From then on the user has a `parents` row and could enter the tabs, but the auth gate leaves them in onboarding until step 5 explicitly leaves.

**Coming back to step 2** (from step 3) edits the saved values instead of creating a second family. The family-name field shows only while the user is the only parent. _Weiter_ writes only what changed.

### Invitation path

The invited partner opens `elternflow://invite/<token>`. The app remembers the token, also across a restart.

- Signed out: registration opens (step 1).
- Signed in without a family: step 2 in join mode.
- Signed in with a family: a dialog explains that an account belongs to one family and offers to continue with another account (signs out on this device and opens registration). Cancel discards the token. During onboarding no dialog appears.

In join mode the **family-name field is hidden** — the partner joins the existing family rather than naming a new one — and the CTA reads _Familie beitreten_.

**Expired or already used link:** joining fails with "Der Link ist abgelaufen oder wurde bereits verwendet." plus the advice to ask the partner for a new one and to create a family only if there is none yet. The form switches to creating a family; name and colour stay. That advice is not repeated after an app restart.

## Step 3 · Invite partner

- Title, sub, and a what-is-shared card: calendar, tasks, meal plan, child profiles.
- Primary CTA _Einladung senden_: creates a single-use invitation link and opens the system share sheet, then continues to step 4. The app sends no mail itself, so there is no partner-email field; the user picks the channel.
- Secondary _Später einladen_ (moves to the next step).
- **Not built yet:** a card above showing the current user with an `Admin · Du` pill.

## Step 4 · First child

- Avatar preview with the initial, colour swatches below it.
- Name, then birthday (date picker). Both are required; the age is always derived from the birthday.
- School/Kita single line (optional).
- Allergy chips: all 14 EU allergens in one ungrouped, wrapping row, none preselected. **Not built yet:** pre-tinting a likely chip as a hint, and a lactose-intolerance choice (lactose is an intolerance, not one of these allergies).
- Primary CTA _Weiter_.
- "Lieber per Sprache erzählen" is shown disabled with "Bald verfügbar". **Not built yet** (waits for the voice assistant); it is meant to open the voice variant of the [child profile](./child-profile.md).

Coming back from step 5 and continuing again updates the same child.

## Step 5 · Done

- Big mint orb with check.
- Recap cards: you, partner (name once joined, "Eingeladen (noch nicht angenommen)", or "Niemand eingeladen"), children with their allergies.
- If there is no partner, no invitation and no child, one "Fast geschafft" card replaces the recap.
- Primary CTA _Zum Dashboard_. Secondary _Weiteres Kind anlegen_ (only when a child exists) opens step 4 with fresh fields.

## Persistence

Approach C (per ADR-005): step 2 commits the family. Steps 3 and 4 are optional inserts (skip = nothing written). Step 5 is a read-only recap — it never commits. No draft table, no local-only buffer.

If the user closes the app after step 2: the `parents` row already exists, so on re-open the app opens the dashboard. A card there offers to finish the setup — invite the partner or add a child ([dashboard-empty.md](./dashboard-empty.md)).
