# Pattern · Essensplanung (Meals)

Implemented by `app-sections/(tabs)/essen/EssenScreen.tsx`.

The differentiator. The AI's job is to suggest _the right thing_ for _this family_ _right now_, and to show its work. The AI part is **Not built yet** (AI planner): today the family plans the week by hand and the app watches the allergies.

## Goal

- Always answer "Was essen wir?" with **one defendable pick**. Today the answer is what the family planned.
- Make the reasoning visible (`Ben liebt Nudeln · keine Allergien · 20 Min.`). **Not built yet** (AI planner).
- One-tap actions: _Rezept öffnen_ and _Zur Einkaufsliste_. The second is **Not built yet** (shopping list).

## Variants

### V1 · Weekly grid (the built Essen tab)

Top to bottom:

1. **Top bar** — "Essensplanung", week number and date range, settings gear.
2. **Keine Verbindung** — warning card while the live connection has been down for more than ten seconds.
3. **Week arrows** — previous and next week, without limit; a "Diese Woche" pill jumps back from other weeks.
4. **AI plan card** — mint banner "KI plant die Woche". Disabled, **Not built yet** (AI planner).
5. **Meal tabs** — Abendessen · Mittag · Frühstück · Snack. The tab for the time of day is preselected: before 11 Frühstück, 11–15 Mittag, else Abendessen. Snack is never preselected.
6. **7 day rows** (Mo–So).
7. **Shopping list card** — gradient peach. Disabled, **Not built yet** (shopping list); the ingredient count on it is a fixed placeholder.
8. **Recipe browser** — "Rezepte durchsuchen" with a search field that finds German and English names. Rows show title, duration and allergen badge; recipes with a warning are dimmed but can still be opened.

**Day row:** weekday and date · emoji · meal name · duration (and "heute") · allergen badge. Today's row is tinted mint. Tapping a planned row opens the recipe. "⋯" opens a menu in the row:

- "Anderes Rezept wählen" — opens the recipe picker for this day and meal.
- "Löschen" — removes the entry, with undo.

An empty row reads "Noch nichts geplant" with a "+" that opens the picker.

**States:** spinner while the week loads. If loading fails, an error card with a retry stands in place of the rows. A failed reload keeps the last state.

### V2 · Today hero — idea, **not built yet**

The dashboard's meal hero covers part of this ([dashboard.md](dashboard.md)).

- Hero image (or gradient placeholder) at top.
- AI badge pill, meal name, meta row (time · spice · price).
- **Reason card** with 3 check rows ("Mia mag Reis · keine Tomaten", "Bens Erdnuss-Allergie beachtet", "Kürbis ist Saison & im Kühlschrank").
- Primary "Rezept öffnen" + neutral "Zur Einkaufsliste".
- Below: "Anderer Vorschlag" ghost button + "3 Alternativen" sparkle button.
- Week strip horizontally scrollable.
- Shopping summary at the bottom.

### V3 · Conversational coach — idea, **not built yet**

- Constraint chips at top (visible filters: allergies + time + budget).
- Chat thread with the AI (left bubbles = AI, right = user).
- Recipe cards appear _inside_ the thread, aligned to the AI's last message.
- Quick reply chips ("Veggie bitte", "Was Süßes", "Reste verwerten", "Anderes Kind?").
- Sticky composer at the bottom with mic + text.

## Adding a meal to the plan

Every way in (empty row, "Anderes Rezept wählen", recipe screen, the dashboard's "Essen planen") behaves the same:

- If the recipe has an allergen warning for someone in the family, a dialog "Allergie-Hinweis" names it and asks "Trotzdem hinzufügen". It also asks when the family's allergies could not be checked.
- If the slot is already taken, the app asks before replacing (not when the user chose "Anderes Rezept wählen").
- Errors appear as a line inside the sheet.

The dashboard's "Stattdessen kochen" swaps directly, because the alternative is already checked.

The picker is a sheet titled with meal and day. From a recipe, "Zum Essensplan hinzufügen" opens an "Einplanen" sheet with date and meal (all four), and a toast confirms.

## Recipe screen

Opened from a planned row, the recipe browser or "Rezept öffnen". Shown as a modal.

- Header image: real photo when available, gradient + emoji placeholder otherwise.
- Diet tags, title, description, duration · servings · difficulty.
- Allergy notices above the tabs: one card per warning level, plus one if the allergens are unknown.
- Tabs: **Zutaten** · **Zubereitung** · **Nährwerte**. Nutrition values are **Not built yet** (the recipes carry none); the tab says so.
- "Zum Essensplan hinzufügen" above the footer.
- Sticky bottom row: secondary `Einkauf` + primary `Kochen starten`. Both **Not built yet** (shopping list, cooking mode): `Einkauf` only closes the screen, `Kochen starten` does nothing.

The app does not adjust recipes for allergies; it warns.

## Allergen warnings

Recipes are checked against the allergies of all children and parents (the 14 EU allergens). Each allergen found gets one level, strongest first:

| Level           | Meaning                                                                                         |
| --------------- | ----------------------------------------------------------------------------------------------- |
| Enthalten       | the recipe declares it                                                                          |
| Möglicherweise  | clearly named in an ingredient, or in the dish name if the recipe lists no readable ingredients |
| Spuren möglich  | the recipe mentions traces                                                                      |
| Rezeptur prüfen | only a hint: an ambiguous ingredient, or a dish name that the ingredients do not confirm        |

- "Spuren möglich" and stronger count as a warning: the recipe is dimmed in the browser, planning asks first, and the dashboard may offer an alternative. "Rezeptur prüfen" alone does none of this.
- "Allergene unbekannt" shows when the family's allergies are not known, or when the family has allergies and the recipe was never fully checked and carries no warning. A safe recipe shows no badge, and neither does any recipe for a family without allergies.
- Meals already in the plan are never dimmed, only badged.

## Behaviour rules

- The app never suggests a recipe with a warning by itself (the dashboard alternative is checked). The user may still plan one after confirming.
- Bias toward week variety — don't suggest the same meal within 5 days. **Not built yet** (AI planner).
- Use the fridge inventory (manual entry / receipt scan) — preferential ranking, not hard filter. **Not built yet** (AI planner).

## AI suggestion contract — **not built yet** (AI planner)

```ts
type MealPick = {
  id: string;
  title: string; // "Spaghetti mit Tomatensauce"
  emoji: string; // "🍝"
  durationMin: number;
  reason: string; // "Ben liebt Nudeln · keine Allergien · 20 Min."
  reasonItems: string[]; // 3 atomic facts for the V2 reason card
  alternates: MealPick[]; // 2 more, ranked
  ingredients: Ingredient[];
  flags: Flag[]; // 'allergy-safe-adjusted', 'uses-fridge-leftovers', etc.
};
```

The `reason` string is meant to show on the Dashboard hero. The `reasonItems` array is what V2 renders.

## Shopping list integration — **not built yet**

- "Zur Einkaufsliste" appends ingredients to today's list, deduped against pantry.
- A toast confirms: `"{n} Zutaten hinzugefügt"`.
- The shopping list itself is its own route (`/meals/shopping`) — design TBD in v2.
