# Pattern · Parent profile (own / partner)

Implemented by `app-sections/parent-profile/ParentProfileScreen.tsx`.

One screen at `/parent/[id]`, opened from a parent row on the Familie tab. A parent can edit only their own profile; the partner's opens read-only, because the database would reject a change.

## Goal

- Let a parent set how they appear in the family: **name, initials, colour**.
- Let them look up the partner's name and initials without offering a form that cannot save.

## Fields

| Field    | Own profile | Partner   | Notes                                                                    |
| -------- | ----------- | --------- | ------------------------------------------------------------------------ |
| Name     | required    | read-only | Single line. Cleared: "Bitte gib einen Namen ein."                       |
| Initials | optional    | read-only | _Kürzel_, up to 3 characters, upper-cased. Empty = derived from the name |
| Colour   | 6 swatches  | not shown | Same swatches as the [child profile](./child-profile.md)                 |
| Email    | read-only   | not shown | The sign-in address, with a hint that it cannot be changed here          |

## Variants

### Own profile

Top bar with back arrow, title "{name} bearbeiten" and subtitle "Dein Profil"; no gear. Then the avatar with the colour swatches, error banner if saving failed, name, initials with a hint, email with a hint, _Speichern_.

### Partner (read-only)

Title is the partner's name, subtitle "Eltern-Profil". Avatar, name and initials only; no swatches, email or button.

## Avatar

- Large, shows the initials in the chosen colour.
- On the own profile it previews what saving would store, so clearing the initials field shows the derived ones at once.

## States

- Spinner while loading; a card for "could not load" and for "profile not found".
- _Speichern_ is disabled while the name is empty and shows a spinner while saving.

```
own profile ── save ──► back to the family list
```

There is no success toast: the updated list behind the screen is the confirmation. Leaving without saving discards the input without asking.

## Not built yet

- Changing the email address (needs its own confirmation flow).
- Allergies of a parent and lactose intolerance.
- Account management such as deleting the account. Whether the profile card in the [settings](./settings-voice.md) leads here or to its own account screen is not decided.
