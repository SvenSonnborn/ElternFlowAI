# Pattern · Settings sheet & Voice overlay

## Settings — bottom sheet

Implemented by `app-sections/settings/SettingsScreen.tsx` (route `/settings`).

Opened by tapping the gear in the top bar of any of the five tabs. A bottom sheet over the current screen with a grabber; closed by swiping it down or with _Fertig_ at the top right.

### Sections

1. **Profile card** — avatar, name, email and a "Bald verfügbar" pill where the Plus subscription will show. Not tappable. **Not built yet:** the account detail route behind it, and the subscription pill (waits for payments).
2. **App preferences group** (headed "Einstellungen")
   - Sprache → shows the current language; a tap switches between DE and EN. A radio sheet is **Not built yet**.
   - Dunkles Design → toggle
   - Mitteilungen → opens the system settings of the app. No on/off value, because the app cannot know it yet (waits for push notifications). "Bald verfügbar" on web. A detail screen is **Not built yet**.
   - Sprachassistent → "Bald verfügbar". **Not built yet:** voice settings with persona ("Eltern Flow Stimme"), language and wake word (waits for the voice assistant).
3. **Familie & Daten group** (headed "Familienmitglieder & Datenschutz")
   - Familienmitglieder → number of parents and children; a tap closes the sheet and opens the Familie tab
   - Datenschutz → "Bald verfügbar"
   - Verknüpfte Apps → "Bald verfügbar" (Apple Health, Google Calendar later)
4. **Konto group** (headed "Eltern Flow Plus")
   - Eltern Flow Plus → accent-tinted row with sparkle icon, "Bald verfügbar". **Not built yet** (waits for payments).
   - Hilfe & Support → "Bald verfügbar"
   - Abmelden → danger styling, no chevron. Asks for confirmation, then signs the account out on every device.

Development builds add a debug row before Abmelden.

Footer: `Eltern Flow · v{semver} · Made in Berlin` in `text-tertiary`.

Language and theme are remembered per device, not per account: they already apply on the login screen and survive signing out. Language, theme and sign-out stay usable while family data is loading or has failed.

### Row pattern

```
[icon-container]  [label]                  [value · chev]
[icon-container]  [label]                  [toggle]
```

Icon container uses neutral `bg-2`. The accent-tinted version is for Plus only. A row whose feature is missing shows "Bald verfügbar" in tertiary ink, has no chevron and does nothing. A toggle row is one switch: the whole row is tappable.

---

## Voice overlay — full screen

The marquee feature: full-bleed, takes over the screen, dismissed with a chevron-down at top-left. **Not built yet** (waits for speech-to-text and a language model). Everything from "Layout" down is the design for it.

### What exists today

The mic FAB sits on the five tabs, not in settings or onboarding. It opens a placeholder dialog (`app-sections/shared/VoiceAssistantFAB.tsx`): the eyebrow "Sprachassistent", the prompt, one example sentence and _Abbrechen_. It records nothing. The other voice entry points are not wired either: onboarding step 4 and the child profile show disabled buttons, and the voice buttons on Kalender and Aufgaben do nothing.

### Layout

```
┌──────────────────────────────────────────────────┐
│ ⌄         SPRACHASSISTENT             ⋯          │  top row
│                                                  │
│                                                  │
│              ╭─────────╮                         │
│              │  big    │   ← 200×200 animated   │
│              │  orb    │     mint/orange/pink   │
│              ╰─────────╯     conic gradient     │
│                                                  │
│            ● Höre zu                             │
│         „Sprich mit Eltern Flow…"                │
│  „Trag Ben morgen um 16 Uhr Fußball ein."        │
│                                                  │
│       ▁▃▅▆▇█▇▆▅▃▁▃▅▆▇                            │  waveform
│                                                  │
│  [Termin]  [Aufgabe für Leo]  [Was kochen?]      │  chips
│                                                  │
│   📓        ⬤ MIC 84       +                     │  controls
└──────────────────────────────────────────────────┘
```

### Components

- **Top row** — chevron-down (close), eyebrow "Sprachassistent", `more` for options.
- **Orb** — animated, 200 px. Conic gradient layer + radial highlight. Breathing animation (1200ms `motion.duration.voice`). When listening: opacity scales to amplitude.
- **Status pill** — orange-tinted `Höre zu` while STT runs; mint-tinted `Verstanden` after a successful intent; danger-tinted `Hab dich nicht verstanden` on failure.
- **Heading** — primary listening prompt; sub-line is a rotating example.
- **Waveform** — 16 vertical bars, amplitude bound to mic level. Use orange. Idle state: low-amplitude sine.
- **Suggestion chips** — 4 maximum, rotating. Tap = inserts that command as if spoken.
- **Bottom controls** — left: "history" (last 5 voice commands), centre: big mic (84 px, primary action), right: "+" for manual entry escape hatch.

### State machine

```
idle → tap-mic → recording → stt-streaming → llm-thinking → confirming → executing → success
                                ↓                ↓                       ↓
                              error            error                  error
```

Each non-idle state renders:

- idle: prompt + chips
- recording: waveform live, "Höre zu", chips dim
- thinking: orb pulsing, "Denke nach…"
- confirming: card slides up from below the orb with parsed result + Speichern button
- success: check animation on orb, fade back to idle after 1.4 s

### Examples (DE)

| User says                                  | Tool        | Parsed payload                             |
| ------------------------------------------ | ----------- | ------------------------------------------ |
| "Trag Ben morgen 16 Uhr Fußball ein"       | createEvent | child=Ben, type=Sport, time=tomorrow 16:00 |
| "Mia verträgt keine Laktose"               | updateChild | child=Mia, intolerances+=lactose           |
| "Was essen wir heute?"                     | suggestMeal | now → meal pick                            |
| "Leo hat bis Freitag Englisch-Vokabeln"    | createTask  | child=Leo, subject=Englisch, due=Fri       |
| "Schreib auf die Einkaufsliste: 1 kg Reis" | addToList   | items=[{Reis, 1kg}]                        |

The app has no shopping list yet, so `addToList` needs one first. Lactose is an intolerance, not an allergy, and is stored separately; nothing in the app writes or shows it yet.

### Privacy

- Show a 1-line tooltip on first launch: "Audio wird sicher in der EU verarbeitet und nicht gespeichert."
- Settings → Sprachassistent has a "Aufnahmen löschen" action.
