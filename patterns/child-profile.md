# Pattern · Child profile (create / edit)

Implemented by `app-sections/child-profile/ChildProfileScreen.tsx`.

A single screen serves both — create starts empty, edit pre-fills. The route distinguishes (`/child/new` vs `/child/[id]`). It opens from the Familie tab and the dashboard.

## Goal

- Capture enough about a child for the AI to be useful: **name, birthday, school, allergies, likes, dislikes**.
- Make the allergy step _feel important_ — it gates meal logic.
- Offer voice as an alternative to filling everything by hand. **Not built yet** (waits for the voice assistant).

## Fields

| Field         | Required | Notes                                                                       |
| ------------- | -------- | --------------------------------------------------------------------------- |
| Name          | yes      | Single line                                                                 |
| Birthday      | yes      | Date picker, format `DD.MM.YYYY`, not in the future. Age is derived from it |
| School / Kita | no       | Free text                                                                   |
| Grade         | no       | Free text                                                                   |
| Allergies     | no       | Multi-select chips, the 14 EU allergens. `+ Andere` is **Not built yet**    |
| Likes         | no       | Free-text tags (_Lieblingsessen_)                                           |
| Dislikes      | no       | Free-text tags (_Mag nicht_)                                                |

A tag is added with the keyboard's done key or the plus, and removed by tapping it. **Not built yet:** tag suggestions from the AI corpus (waits for the language model).

## Variants

### V1 · Standard form (built)

Top bar with back arrow, title ("Neues Kind" or "{name} bearbeiten") and subtitle (with the age when editing); no gear. Then avatar with colour swatches, error banner if a save or delete failed, labeled inputs, allergies, likes, dislikes, the voice button, _Speichern_, and on edit _Kind löschen_.

### V2 · Card-section (idea, not built)

Hero card with avatar + name + 6-colour picker. Sections below collapse into card groups: Quick fields · Allergies · Taste profile. Best for _editing_ a complete profile.

### V3 · Voice chat (idea, not built)

A back-and-forth with the AI captures the same data. Captured pills appear in a sticky summary card at the top so the user can see what's been collected. Listen waveform when the user holds the FAB. Includes a "Lieber per Formular" escape hatch. Waits for the voice assistant; today the form only has a disabled button "Per Sprache ergänzen · Bald verfügbar".

## Allergy emphasis

- A set allergy chip uses **warn tone** (orange) with a check, never mint. Set chips come first, the rest follow in one ungrouped, wrapping row.
- Recipes warn about the family's allergens (see [meals.md](./meals.md)).
- **Not built yet:** recipes that adapt for a child must show the omission inline ("Ben: ohne Erdnüsse zubereitet — Erdnussöl ersetzt.").
- **Not built yet:** lactose intolerance. It is not an allergy and gets its own choice on the profile and a note on the recipe, next to the allergy warning.

## Avatar

- Initials on a colour from 6 swatches; a new child starts on the first one and the parent picks.
- Large on this screen.
- **Not built yet:** a default colour derived from the name; photo upload.

## States

- Edit: spinner while loading; a card for "could not load" and for "profile not found".
- _Speichern_ is enabled once name and birthday are set, and shows a spinner while saving.

```
empty form (create) ── save ──► toast "Profil gespeichert", back
edit (id)           ── save ──► toast "Profil gespeichert", back
edit (id)           ── delete ──► confirm dialog ──► back
```

Leaving without saving discards the input without asking.
