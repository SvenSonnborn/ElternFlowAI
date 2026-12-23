# Copy Decks (DE / EN)

Conventions

- German = primary. Always _Du_, never _Sie_.
- English fallback is plain, conversational ("Sign in", not "Log in to account").
- All strings live in i18n catalogs (`de.json`, `en.json`) keyed by `screen.element`.
- Date format: DE `Mi, 14. Mai`, EN `Wed, May 14`.
- Time: 24h DE, 24h EN as well (modern family-app convention).

## Global

| Key             | DE           | EN          |
| --------------- | ------------ | ----------- |
| `app.name`      | Eltern Flow  | Eltern Flow |
| `nav.dashboard` | Dashboard    | Home        |
| `nav.calendar`  | Kalender     | Calendar    |
| `nav.meals`     | Essen        | Meals       |
| `nav.homework`  | Aufgaben     | Homework    |
| `nav.family`    | Familie      | Family      |
| `action.save`   | Speichern    | Save        |
| `action.next`   | Weiter       | Next        |
| `action.back`   | Zurück       | Back        |
| `action.skip`   | Überspringen | Skip        |
| `action.done`   | Fertig       | Done        |
| `action.seeAll` | Alle ansehen | See all     |
| `action.cancel` | Abbrechen    | Cancel      |

## Sync (cross-screen)

Shown on Calendar and Dashboard when the realtime channel has been down for more
than 10 seconds. Not interactive — it states a fact, it does not ask for an action.

| Key                  | DE                                                      | EN                                        |
| -------------------- | ------------------------------------------------------- | ------------------------------------------ |
| `sync.offline.title` | Keine Verbindung                                        | No connection                             |
| `sync.offline.hint`  | Du siehst möglicherweise nicht die neuesten Änderungen. | You may not be seeing the latest changes. |

## Conflict (cross-screen)

Shown when a save collides with someone else's change to the same row —
calendar and tasks share one dialog. Two ways out, not three: the edit sheet has
already closed by the time the server answers, so "cancel" and "keep theirs"
would be the same thing. Dismissing the dialog keeps the other version.

| Key                     | DE                                                                         | EN                                                         |
| ----------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `conflict.title`        | Gleichzeitig bearbeitet                                                    | Edited at the same time                                    |
| `conflict.body.event`   | Jemand anderes hat diesen Termin geändert, während du ihn bearbeitet hast. | Someone else changed this event while you were editing it. |
| `conflict.body.task`    | Jemand anderes hat diese Aufgabe geändert, während du sie bearbeitet hast. | Someone else changed this task while you were editing it.  |
| `conflict.theirs`       | Jetzt gespeichert                                                          | Saved now                                                  |
| `conflict.mine`         | Deine Fassung                                                              | Your version                                               |
| `conflict.keepMine`     | Deine Fassung speichern                                                    | Save your version                                          |
| `conflict.keepTheirs`   | Andere Fassung behalten                                                    | Keep the other version                                     |
| `conflict.deleteAnyway` | Trotzdem löschen                                                           | Delete anyway                                               |

Not "Ihre Fassung": in German that reads as the polite second person and breaks
the Du rule. Field labels are not new copy — the dialog reuses `cal.edit.field*`
and the `hw.*` form labels.

## Auth

| Key                | DE                                                      | EN                                    |
| ------------------ | ------------------------------------------------------- | ------------------------------------- |
| `auth.signIn`      | Anmelden                                                | Sign in                               |
| `auth.signUp`      | Konto erstellen                                         | Create account                        |
| `auth.email`       | E-Mail                                                  | Email                                 |
| `auth.password`    | Passwort                                                | Password                              |
| `auth.forgot`      | Passwort vergessen?                                     | Forgot password?                      |
| `auth.stay`        | Eingeloggt bleiben                                      | Stay signed in                        |
| `auth.or`          | ODER                                                    | OR                                    |
| `auth.google`      | Mit Google anmelden                                     | Continue with Google                  |
| `auth.apple`       | Mit Apple anmelden                                      | Continue with Apple                   |
| `auth.tagline`     | Der KI-Assistent für moderne Familien.                  | The AI assistant for modern families. |
| `auth.error.title` | E-Mail oder Passwort falsch                             | Email or password incorrect           |
| `auth.error.help`  | Versuch es noch einmal oder setze dein Passwort zurück. | Try again or reset your password.     |
| `auth.magicLink`   | Magic-Link per E-Mail senden                            | Send magic link by email              |
| `auth.newHere`     | Neu hier?                                               | New here?                             |
| `auth.signOut` | Abmelden | Sign out |
| `auth.soon` | Bald verfügbar | Coming soon |
| `auth.register.title` | Konto erstellen | Create your account |
| `auth.register.sub` | Mit dieser E-Mail teilst du später Kalender und Listen mit deinem Partner. | You'll use this email to share calendar and lists with your partner. |
| `auth.register.terms` | Ich stimme den AGB und der Datenschutzerklärung zu. | I agree to the terms and privacy policy. |
| `auth.register.submit` | Konto erstellen | Create account |
| `auth.checkEmail.title` | Schau in dein Postfach | Check your inbox |
| `auth.checkEmail.sub` | Wir haben dir einen Link an {{email}} geschickt. Tippe ihn an, um deine E-Mail zu bestätigen. | We sent a link to {{email}}. Tap it to confirm your email. |
| `auth.checkEmail.resend` | Mail erneut senden | Resend email |
| `auth.checkEmail.wrongEmail` | Falsche E-Mail? Zurück | Wrong email? Go back |
| `auth.reset.title` | Passwort zurücksetzen | Reset password |
| `auth.reset.sub` | Wir senden dir einen Code an deine E-Mail. | We'll send a code to your email. |
| `auth.reset.submit` | Code senden | Send code |
| `auth.reset.success` | Falls die E-Mail registriert ist, findest du gleich einen Code in deinem Postfach. | If that email is registered, you'll find a code in your inbox shortly. |
| `auth.reset.codeField` | Code aus der E-Mail | Code from the email |
| `auth.reset.backToLogin` | Doch wieder eingefallen? Anmelden | Remembered it? Sign in |
| `auth.newPassword.title` | Neues Passwort wählen | Pick a new password |
| `auth.newPassword.sub` | Mind. 8 Zeichen. Buchstaben und Zahlen empfohlen. | At least 8 characters. Letters and numbers recommended. |
| `auth.newPassword.newField` | Neues Passwort | New password |
| `auth.newPassword.confirmField` | Bestätigen | Confirm |
| `auth.newPassword.save` | Passwort speichern | Save password |
| `auth.newPassword.pwMismatch` | Die Passwörter stimmen nicht überein. | Passwords do not match. |
| `auth.newPassword.saved` | Passwort geändert. Bitte erneut anmelden. | Password updated. Please sign in again. |
| `auth.passwordStrength.weak` | Schwach | Weak |
| `auth.passwordStrength.fair` | Okay | OK |
| `auth.passwordStrength.good` | Gut | Good |
| `auth.passwordStrength.strong` | Stark | Strong |
| `auth.error.invalidCredentials` | E-Mail oder Passwort falsch. | Email or password incorrect. |
| `auth.error.emailTaken` | Diese E-Mail ist bereits registriert. | This email is already registered. |
| `auth.error.emailNotConfirmed` | Bitte bestätige zuerst deine E-Mail. | Please confirm your email first. |
| `auth.error.weakPassword` | Mindestens 8 Zeichen, bitte. | At least 8 characters, please. |
| `auth.error.alreadyInFamily` | Du gehörst bereits zu einer Familie. | You're already part of a family. |
| `auth.error.linkExpired` | Der Link ist abgelaufen oder wurde bereits verwendet. | This link has expired or was already used. |
| `auth.error.codeInvalid` | Der Code stimmt nicht oder ist abgelaufen. | That code is wrong or has expired. |
| `auth.error.notAuthenticated` | Bitte erneut anmelden. | Please sign in again. |
| `auth.error.network` | Verbindung fehlgeschlagen. Bitte später erneut versuchen. | Connection failed. Please try again later. |
| `auth.error.generic` | Etwas ist schiefgelaufen. Bitte später erneut versuchen. | Something went wrong. Please try again later. |

## Onboarding (5 steps)

| Key                    | DE                                                                                 | EN                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `onb.stepCounter`      | Schritt {n} von {total}                                                            | Step {n} of {total}                                                  |
| `onb.s1.title`         | Erstelle dein Konto                                                                | Create your account                                                  |
| `onb.s1.sub`           | Mit dieser E-Mail teilst du später Kalender und Listen mit deinem Partner.         | You'll use this email to share calendar and lists with your partner. |
| `onb.s1.terms`         | Ich stimme den AGB und der Datenschutzerklärung zu.                                | I agree to the terms and privacy policy.                             |
| `onb.s2.title`         | Wie heißt deine Familie?                                                           | What's your family called?                                           |
| `onb.s2.sub`           | Du siehst diesen Namen oben auf dem Dashboard.                                     | You'll see this name at the top of your dashboard.                   |
| `onb.s2.field`         | Familienname                                                                       | Family name                                                          |
| `onb.s2.privacy.title` | Eure Daten gehören euch                                                            | Your data is yours                                                   |
| `onb.s2.privacy.sub`   | Verschlüsselt in der EU gespeichert. Keine Werbung.                                | Encrypted, stored in the EU. No ads.                                 |
| `onb.s3.title`         | Lade deinen Partner ein                                                            | Invite your partner                                                  |
| `onb.s3.sub`           | Termine, Aufgaben und Einkaufslisten werden in Echtzeit geteilt.                   | Events, tasks and shopping lists sync in real time.                  |
| `onb.s3.send`          | Einladung senden                                                                   | Send invite                                                          |
| `onb.s3.later`         | Später einladen                                                                    | Invite later                                                         |
| `onb.s4.title`         | Erzähl uns von deinem Kind                                                         | Tell us about your child                                             |
| `onb.s4.sub`           | Du kannst weitere Kinder später anlegen — oder die KI mit deiner Stimme bitten.    | You can add more kids later — or use your voice.                     |
| `onb.s4.voice`         | Lieber per Sprache erzählen                                                        | Or tell us by voice                                                  |
| `onb.s5.title`         | Alles bereit!                                                                      | All set!                                                             |
| `onb.s5.sub`           | Eltern Flow ist eingerichtet.                                                      | Eltern Flow is ready.                                                |
| `onb.s5.cta`           | Zum Dashboard                                                                      | Open dashboard                                                       |
| `onb.actions.next` | Weiter | Next |
| `onb.actions.back` | Zurück | Back |
| `onb.actions.skip` | Überspringen | Skip |
| `onb.s2.familyField` | Familienname | Family name |
| `onb.s2.familyPlaceholder` | Familie Becker | The Becker family |
| `onb.s2.parentName.label` | Dein Name | Your name |
| `onb.s2.parentName.placeholder` | Anna | Anna |
| `onb.s2.color.label` | Deine Farbe | Your color |
| `onb.s2.submit` | Weiter | Next |
| `onb.s2.submitInvite` | Familie beitreten | Join family |
| `onb.s3.partnerField` | E-Mail des Partners | Partner's email |
| `onb.s3.shareSubject` | Komm in unsere Eltern-Flow-Familie | Join our Eltern Flow family |
| `onb.s3.shareMessage` | Tritt unserer Familie auf Eltern Flow bei | Join our family on Eltern Flow |
| `onb.s3.pendingPill` | Eingeladen | Invited |
| `onb.s3.shared.calendar` | Gemeinsamer Kalender | Shared calendar |
| `onb.s3.shared.tasks` | Aufgabenlisten | Task lists |
| `onb.s3.shared.meals` | Essensplan | Meal plan |
| `onb.s3.shared.children` | Kinderprofile | Child profiles |
| `onb.s4.nameField` | Name | Name |
| `onb.s4.birthdayField` | Geburtstag | Birthday |
| `onb.s4.schoolField` | Schule / Kita | School / daycare |
| `onb.s4.allergiesLabel` | Allergien & Unverträglichkeiten | Allergies & intolerances |
| `onb.s4.avatarFallback` | ? | ? |
| `onb.s4.allergies.peanuts` | Erdnüsse | Peanuts |
| `onb.s4.allergies.milk` | Milch | Milk |
| `onb.s4.allergies.eggs` | Eier | Eggs |
| `onb.s4.allergies.gluten` | Gluten | Gluten |
| `onb.s4.allergies.soy` | Soja | Soy |
| `onb.s4.allergies.nuts` | Nüsse | Nuts |
| `onb.s4.save` | Weiter | Next |
| `onb.s4.skip` | Überspringen | Skip |
| `onb.s5.secondary` | Weiteres Kind anlegen | Add another child |
| `onb.s5.checkmark` | ✓ | ✓ |
| `onb.s5.recap.you` | Du | You |
| `onb.s5.recap.partner` | Partner | Partner |
| `onb.s5.recap.partnerPending` | Eingeladen (noch nicht angenommen) | Invited (not yet accepted) |
| `onb.s5.recap.partnerNone` | Niemand eingeladen | Nobody invited |
| `onb.s5.recap.children` | Kinder | Children |
| `onb.s5.recap.childrenNone` | Noch kein Kind angelegt | No child added yet |
| `onb.s5.empty.title` | Fast geschafft | Almost done |
| `onb.s5.empty.sub` | Du kannst Partner und Kinder jederzeit hinzufügen. | You can add a partner and children anytime. |

## Dashboard

| Key                        | DE                                                                                                                             | EN                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `dash.greeting.morning`    | Guten Morgen, {name}                                                                                                           | Good morning, {name}                                                                                     |
| `dash.greeting.day`        | Schönen Tag, {name}                                                                                                            | Have a great day, {name}                                                                                 |
| `dash.section.today`       | Heute                                                                                                                          | Today                                                                                                    |
| `dash.section.tomorrow`    | Morgen vorbereiten                                                                                                             | Prep for tomorrow                                                                                        |
| `dash.meal.question`       | Was essen wir heute?                                                                                                           | What are we eating today?                                                                                |
| `dash.meal.openRecipe`     | Rezept öffnen                                                                                                                  | Open recipe                                                                                              |
| `dash.meal.toShopping`     | Zur Einkaufsliste                                                                                                              | Add to shopping list                                                                                     |
| `dash.meal.empty.title`    | Noch nichts geplant                                                                                                            | Nothing planned yet                                                                                      |
| `dash.meal.empty.sub`      | Für diese Mahlzeit steht noch nichts im Wochenplan.                                                                            | Nothing in this week's plan for this meal yet.                                                           |
| `dash.meal.empty.cta`      | Essen planen                                                                                                                   | Plan meals                                                                                               |
| `dash.tomorrow.empty`      | Für morgen ist nichts vorzubereiten.                                                                                           | Nothing to prep for tomorrow.                                                                            |
| `dash.tomorrow.more`       | +{count} weitere                                                                                                               | +{count} more                                                                                            |
| `dash.a11y.openChild`      | Profil von {name} öffnen                                                                                                       | Open {name}'s profile                                                                                    |
| `dash.a11y.openFamily`     | {name} · Familie öffnen                                                                                                        | Open the family view for {name}                                                                          |
| `dash.a11y.moreMembers`    | {count} weitere Familienmitglieder anzeigen                                                                                    | Show {count} more family members                                                                         |
| `dash.a11y.prepTask`       | Aufgabe öffnen: {title}                                                                                                        | Open task: {title}                                                                                       |
| `dash.a11y.prepEvent`      | Termin öffnen: {title}                                                                                                         | Open event: {title}                                                                                      |
| `dash.a11y.prepMore`       | {count} weitere Vorbereitungen anzeigen                                                                                        | Show {count} more items to prepare                                                                       |
| `dash.empty.title`         | Deine Familie wartet                                                                                                           | Your family awaits                                                                                       |
| `dash.empty.sub`           | Lege Profile für deine Kinder an oder lade deinen Partner ein. Eltern Flow plant dann automatisch Termine, Essen und Aufgaben. | Add child profiles or invite your partner. Eltern Flow then plans events, meals and tasks automatically. |
| `dash.empty.addChild`      | Kind hinzufügen                                                                                                                | Add child                                                                                                |
| `dash.empty.invite`        | Partner einladen                                                                                                               | Invite partner                                                                                           |

## Voice assistant

| Key                          | DE                                                         | EN                                                |
| ---------------------------- | ---------------------------------------------------------- | ------------------------------------------------- |
| `voice.fab.label`            | Sprachassistent                                            | Voice assistant                                   |
| `voice.overlay.eyebrow`      | Sprachassistent                                            | Voice assistant                                   |
| `voice.overlay.listening`    | Höre zu                                                    | Listening                                         |
| `voice.overlay.prompt`       | „Sprich mit Eltern Flow…"                                  | "Talk to Eltern Flow…"                            |
| `voice.overlay.exampleEvent` | „Trag bitte für Ben morgen um 16 Uhr Fußballtraining ein." | "Add football practice for Ben tomorrow at 4 pm." |
| `voice.chip.event`           | Termin anlegen                                             | Add event                                         |
| `voice.chip.task`            | Aufgabe für {name}                                         | Task for {name}                                   |
| `voice.chip.meal`            | Was kochen wir?                                            | What's for dinner?                                |
| `voice.chip.shopping`        | Einkauf hinzufügen                                         | Add to shopping                                   |

## Calendar

| Key                 | DE                 | EN                 |
| ------------------- | ------------------ | ------------------ |
| `cal.title.month`   | {monthName} {year} | {monthName} {year} |
| `cal.title.week`    | Diese Woche        | This week          |
| `cal.title.agenda`  | Agenda             | Agenda             |
| `cal.add.voice`     | Termin per Sprache | Add by voice       |
| `cal.legend.arzt`   | Arzt               | Doctor             |
| `cal.legend.schule` | Schule             | School             |
| `cal.legend.sport`  | Sport              | Sport              |
| `cal.legend.ha`     | HA                 | Tasks              |

## Meals

| Key                          | DE                                       | EN                               |
| ---------------------------- | ---------------------------------------- | -------------------------------- |
| `meals.title`                | Essensplanung                            | Meal plan                        |
| `meals.aiPlan`               | KI plant die Woche                       | Let AI plan the week             |
| `meals.aiPlan.sub`           | In 5 Sek. auf eure Familie zugeschnitten | Tailored to your family in 5 sec |
| `meals.tabs.dinner`          | Abendessen                               | Dinner                           |
| `meals.tabs.lunch`           | Mittag                                   | Lunch                            |
| `meals.tabs.breakfast`       | Frühstück                                | Breakfast                        |
| `meals.shopping.title`       | Einkaufsliste                            | Shopping list                    |
| `meals.shopping.sub`         | {n} Zutaten · automatisch aus Plan       | {n} ingredients · auto from plan |
| `meals.suggest.why`          | Warum dieser Vorschlag                   | Why this pick                    |
| `meals.suggest.other`        | Anderer Vorschlag                        | Other suggestion                 |
| `meals.suggest.alternatives` | {n} Alternativen                         | {n} alternatives                 |
| `meals.coach.title`          | Essens-Coach                             | Meal coach                       |
| `meals.coach.note`           | KI auf Familie angepasst                 | AI tuned to your family          |
| `meals.recipe.cta`           | Kochen starten                           | Start cooking                    |
| `meals.recipe.note`          | Hinweis                                  | Note                             |

## Homework

| Key            | DE                  | EN           |
| -------------- | ------------------- | ------------ |
| `hw.title`     | Hausaufgaben        | Homework     |
| `hw.dueToday`  | Heute fällig        | Due today    |
| `hw.thisWeek`  | Diese Woche         | This week    |
| `hw.longTerm`  | Langfristig         | Long term    |
| `hw.upcoming`  | Demnächst           | Upcoming     |
| `hw.doneToday` | Erledigt heute      | Done today   |
| `hw.add.voice` | Aufgabe per Sprache | Add by voice |

## Child profile

| Key               | DE                              | EN                       |
| ----------------- | ------------------------------- | ------------------------ |
| `child.name`               | Name                                                                       | Name                                                       |
| `child.namePlaceholder`    | Vorname                                                                     | First name                                                 |
| `child.age`                | Alter                                                                       | Age                                                        |
| `child.birthday`           | Geburtstag                                                                  | Birthday                                                   |
| `child.birthdayPlaceholder`| TT.MM.JJJJ                                                                  | DD.MM.YYYY                                                 |
| `child.school`             | Schule / Kita                                                              | School                                                     |
| `child.schoolPlaceholder`  | z. B. Grundschule am Park                                                   | e.g. Park Primary School                                   |
| `child.grade`              | Klasse                                                                      | Grade                                                      |
| `child.gradePlaceholder`   | z. B. 2. Klasse                                                             | e.g. Year 2                                                |
| `child.allergies`          | Allergien & Unverträglichkeiten                                            | Allergies & intolerances                                  |
| `child.likes`              | Lieblingsessen                                                              | Favourite foods                                           |
| `child.likesAdd`           | Lieblingsessen hinzufügen                                                   | Add a favourite food                                      |
| `child.dislikes`           | Mag nicht                                                                   | Dislikes                                                   |
| `child.dislikesAdd`        | Mag-nicht hinzufügen                                                        | Add a dislike                                             |
| `child.voiceAdd`           | Per Sprache ergänzen                                                        | Add by voice                                               |
| `child.saved`              | Profil gespeichert                                                         | Profile saved                                             |
| `child.notFound`           | Profil nicht gefunden.                                                     | Profile not found.                                       |
| `child.colorOption`        | Farbe wählen                                                               | Choose colour                                            |
| `child.delete`             | Kind löschen                                                               | Delete child                                              |
| `child.deleteConfirmTitle` | Kind löschen?                                                              | Delete child?                                             |
| `child.deleteConfirmMsg`   | Das Profil wird dauerhaft entfernt. Das lässt sich nicht rückgängig machen. | This profile will be permanently removed. This can't be undone. |
| `familie.empty`            | Noch kein Kind angelegt. Leg das erste Profil an.                          | No child yet. Create the first profile.                  |
| `familie.loadError`        | Familie konnte nicht geladen werden.                                       | Couldn't load the family.                                 |

## Settings

| Key                 | DE                 | EN               |
| ------------------- | ------------------ | ---------------- |
| `set.title`         | Einstellungen      | Settings         |
| `set.language`      | Sprache            | Language         |
| `set.darkMode`      | Dunkles Design     | Dark mode        |
| `set.notifications` | Mitteilungen       | Notifications    |
| `set.voice`         | Sprachassistent    | Voice assistant  |
| `set.familyMembers` | Familienmitglieder | Family members   |
| `set.privacy`       | Datenschutz        | Privacy          |
| `set.connectedApps` | Verknüpfte Apps    | Connected apps   |
| `set.subscription`  | Eltern Flow Plus   | Eltern Flow Plus |
| `set.help`          | Hilfe & Support    | Help & support   |
| `set.logout`        | Abmelden           | Sign out         |

## Sample family (German plausibility)

The mock data below is what's used in the screens. Designers and engineers can use it for QA fixtures.

- **Familie Becker** — Anna (Admin) · Tobias
- **Ben**, 8 — Grundschule am Park, 2. Klasse — Allergie: Erdnüsse — mag: Spaghetti, Pizza, Erdbeeren — mag nicht: Pilze, Spinat
- **Mia**, 5 — Kita Sonnenblume, Vorschule — Allergie: Laktose — mag: Joghurt, Banane, Reis — mag nicht: Tomaten
- **Leo**, 12 — Goethe-Gymnasium, 7. Klasse — keine Allergien — mag: Burger, Sushi — mag nicht: Fisch, Brokkoli

## Sample event titles (German)

Use these for QA fixtures and AI prompt examples.

- "Kinderarzt Dr. Weber · U10"
- "Fußballtraining TSV"
- "Klavier · Leo"
- "Schwimmen · Mia"
- "Geburtstag Lisa"
- "Elternabend Schule"
- "Vokabeln Englisch Unit 6"
- "Referat: Photosynthese"
