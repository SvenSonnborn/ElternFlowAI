# Pattern · Unfinished setup (dashboard card)

Implemented by `app-sections/(tabs)/dashboard/OnboardingResumeCard.tsx`.

Onboarding saves the family in step 2; inviting a partner (step 3) and adding a first child (step 4) can be skipped or abandoned. Such a user lands on the normal [dashboard](dashboard.md). One card there offers the missing step. There is no separate empty screen and no redirect back into onboarding: the user skipped on purpose, so the app offers instead of insisting.

## Anatomy

A card under the avatar row, above "Heute":

1. **Title** — "Einrichtung fortsetzen".
2. **One sentence** explaining why the step matters.
3. **One button**, mint solid.

The rest of the dashboard stays as it is, with its own empty states.

## Which step it offers

Only one at a time, the earliest open one:

| Open                                          | Button           | Leads to          |
| --------------------------------------------- | ---------------- | ----------------- |
| No second parent and no open invitation       | Partner einladen | onboarding step 3 |
| Partner invited or joined, but no child added | Kind hinzufügen  | onboarding step 4 |

An invitation that is unused and not expired counts as done: the next move is the partner's.

## States

- **Shown** only once everything needed to decide has loaded. A card that flashes up for a fully set-up family would be wrong.
- **Gone** as soon as the data says the step is done.
- **No dismiss button.** It can be ignored.

## Ideas, **not built yet**

- **Setup checklist:** a progress card and a list of setup steps with one button per row.
- **AI conversation:** a greeting from the assistant with suggested replies ("Ich habe 2 Kinder, 8 und 5", "Lieber durch ein Formular"), for an A/B cohort. Waits for the voice assistant.
