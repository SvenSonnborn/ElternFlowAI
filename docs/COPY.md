# Copy Decks (DE / EN)

Conventions

- German = primary. Always _Du_, never _Sie_.
- English fallback is plain, conversational ("Sign in", not "Log in to account").
- All strings live in i18n catalogs (`de.json`, `en.json`) keyed by `screen.element`.
- Date format: DE `Mi, 14. Mai`, EN `Wed, May 14`.
- Time: 24h DE, 24h EN as well (modern family-app convention).
- Placeholders are written `{{name}}`, exactly as in the catalogs.
- A line break inside a text is written `<br>`.
- The deck and both catalogs change in the same commit; `features/i18n/catalogs.test.ts` checks it. `sample.*` is exempt.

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
| `action.retry` | Erneut versuchen | Try again |
| `action.close` | Schließen | Close |
| `action.undo` | Rückgängig | Undo |
| `action.a11y.toastAction` | Aktion verfügbar: {{label}} | Action available: {{label}} |
| `color.mint` | Mint | Mint |
| `color.orange` | Orange | Orange |
| `color.violet` | Violett | Violet |
| `color.pink` | Pink | Pink |
| `color.blue` | Blau | Blue |
| `color.ochre` | Ocker | Ochre |
| `form.discard.title` | Änderungen verwerfen? | Discard changes? |
| `form.discard.body` | Deine Änderungen gehen verloren. | Your changes will be lost. |
| `form.discard.confirm` | Verwerfen | Discard |
| `form.discard.cancel` | Weiter bearbeiten | Keep editing |
| `notFound.title` | Diese Seite gibt es nicht. | This page doesn't exist. |
| `notFound.home` | Zur Startseite | Back to home |

## Sync (cross-screen)

Shown on Dashboard, Calendar, Meals and Tasks when the realtime channel has been
down for more than 10 seconds. Not interactive — it states a fact, it does not ask for an action.

| Key                  | DE                                                      | EN                                        |
| -------------------- | ------------------------------------------------------- | ------------------------------------------ |
| `sync.offline.title` | Keine Verbindung                                        | No connection                             |
| `sync.offline.hint`  | Du siehst möglicherweise nicht die neuesten Änderungen. | You may not be seeing the latest changes. |

## Conflict (cross-screen)

Shown when a save collides with someone else's change to the same row —
calendar and tasks share one dialog. Two ways out, not three: the edit sheet has
already closed by the time the server answers, so "cancel" and "keep theirs"
would be the same thing. Dismissing the dialog keeps the other version.

| Key                             | DE                                                                                              | EN                                                                                         |
| ------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `conflict.title`                | Gleichzeitig bearbeitet                                                                         | Edited at the same time                                                                    |
| `conflict.body.event`           | Jemand anderes hat diesen Termin geändert, während du ihn bearbeitet hast.                      | Someone else changed this event while you were editing it.                                 |
| `conflict.body.task`            | Jemand anderes hat diese Aufgabe geändert, während du sie bearbeitet hast.                      | Someone else changed this task while you were editing it.                                  |
| `conflict.theirs`               | Jetzt gespeichert                                                                               | Saved now                                                                                  |
| `conflict.mine`                 | Deine Fassung                                                                                   | Your version                                                                               |
| `conflict.keepMine`             | Deine Fassung speichern                                                                         | Save your version                                                                          |
| `conflict.keepTheirs`           | Andere Fassung behalten                                                                         | Keep the other version                                                                     |
| `conflict.deleteAnyway`         | Trotzdem löschen                                                                                | Delete anyway                                                                              |
| `conflict.seriesEnd`            | Ende der Serie                                                                                  | End of the series                                                                          |
| `conflict.seriesEndCount_one`   | nach {{count}} Termin                                                                           | after {{count}} event                                                                      |
| `conflict.seriesEndCount_other` | nach {{count}} Terminen                                                                         | after {{count}} events                                                                     |
| `conflict.thisEvent`            | Dieser Termin                                                                                   | This event                                                                                 |
| `conflict.cancelled`            | Abgesagt                                                                                        | Cancelled                                                                                  |
| `conflict.notInSeries`          | Nicht mehr in der Serie                                                                         | No longer in the series                                                                    |
| `conflict.changedAlone`         | Einzeln geändert                                                                                | Changed individually                                                                       |
| `conflict.followingField`       | {{field}}, folgende Termine                                                                     | {{field}}, following events                                                                |
| `conflict.losesChanges_one`     | Speicherst du deine Fassung, geht {{count}} einzeln geänderter oder abgesagter Termin verloren. | If you save your version, {{count}} individually changed or cancelled event will be lost.  |
| `conflict.losesChanges_other`   | Speicherst du deine Fassung, gehen {{count}} einzeln geänderte oder abgesagte Termine verloren. | If you save your version, {{count}} individually changed or cancelled events will be lost. |

Not "Ihre Fassung": in German that reads as the polite second person and breaks
the Du rule. Field labels are not new copy — the dialog reuses `cal.edit.field*`
and the `hw.*` form labels. Only the end of a series and the event itself, which
no form field names, have their own (`conflict.seriesEnd`, `conflict.thisEvent`).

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
| `auth.emailConfirmed` | Deine E-Mail ist bestätigt. Melde dich jetzt an. | Your email is confirmed. Please sign in. |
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
| `auth.invite.otherAccountTitle` | Dieses Konto gehört bereits zu einer Familie. | This account already belongs to a family. |
| `auth.invite.otherAccountBody` | Ein Konto gehört zu genau einer Familie. Für diese Einladung brauchst du ein weiteres Konto mit eigener E-Mail-Adresse – dieses Konto wird dafür auf diesem Gerät abgemeldet. | An account belongs to exactly one family. This invitation needs another account with its own email address – this account will be signed out on this device for that. |
| `auth.invite.otherAccountConfirm` | Mit anderem Konto fortfahren | Continue with another account |

## Onboarding (5 steps)

| Key                    | DE                                                                                 | EN                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `onb.stepCounter` | Schritt {{n}} von {{total}} | Step {{n}} of {{total}} |
| `onb.s1.title`         | Erstelle dein Konto                                                                | Create your account                                                  |
| `onb.s1.sub`           | Mit dieser E-Mail teilst du später Kalender und Listen mit deinem Partner.         | You'll use this email to share calendar and lists with your partner. |
| `onb.s1.terms`         | Ich stimme den AGB und der Datenschutzerklärung zu.                                | I agree to the terms and privacy policy.                             |
| `onb.s2.title`         | Wie heißt deine Familie?                                                           | What's your family called?                                           |
| `onb.s2.sub`           | Du siehst diesen Namen oben auf dem Dashboard.                                     | You'll see this name at the top of your dashboard.                   |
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
| `onb.s2.color.label` | Deine Farbe | Your colour |
| `onb.s2.submit` | Weiter | Next |
| `onb.s2.submitInvite` | Familie beitreten | Join family |
| `onb.s2.linkExpiredHint` | Bitte deinen Partner um einen neuen Link. Gründe hier nur dann eine Familie, wenn ihr noch keine habt. | Ask your partner for a new link. Only create a family here if you don't have one yet. |
| `onb.s3.partnerField` | E-Mail des Partners | Partner's email |
| `onb.s3.shareSubject` | Komm in unsere Eltern-Flow-Familie | Join our Eltern Flow family |
| `onb.s3.shareMessage` | Tritt unserer Familie auf Eltern Flow bei | Join our family on Eltern Flow |
| `onb.s3.pendingPill` | Eingeladen | Invited |
| `onb.s3.shared.calendar` | Gemeinsamer Kalender | Shared calendar |
| `onb.s3.shared.tasks` | Aufgabenlisten | Task lists |
| `onb.s3.shared.meals` | Essensplan | Meal plan |
| `onb.s3.shared.children` | Kinderprofile | Child profiles |
| `onb.s4.nameField` | Name | Name |
| `onb.s4.namePlaceholder` | Ben | Ben |
| `onb.s4.birthdayField` | Geburtstag | Birthday |
| `onb.s4.birthdayPlaceholder` | TT.MM.JJJJ | DD.MM.YYYY |
| `onb.s4.schoolField` | Schule / Kita | School / daycare |
| `onb.s4.schoolPlaceholder` | Grundschule am Park | Riverside Primary |
| `onb.s4.allergiesLabel` | Allergien & Unverträglichkeiten | Allergies & intolerances |
| `onb.s4.avatarFallback` | ? | ? |
| `onb.s4.allergies.peanuts` | Erdnüsse | Peanuts |
| `onb.s4.allergies.milk` | Milch | Milk |
| `onb.s4.allergies.eggs` | Eier | Eggs |
| `onb.s4.allergies.fish` | Fisch | Fish |
| `onb.s4.allergies.gluten` | Gluten | Gluten |
| `onb.s4.allergies.crustaceans` | Krebstiere | Crustaceans |
| `onb.s4.allergies.soy` | Soja | Soy |
| `onb.s4.allergies.nuts` | Nüsse | Nuts |
| `onb.s4.allergies.celery` | Sellerie | Celery |
| `onb.s4.allergies.mustard` | Senf | Mustard |
| `onb.s4.allergies.sesame` | Sesam | Sesame |
| `onb.s4.allergies.sulphites` | Sulfite | Sulphites |
| `onb.s4.allergies.lupin` | Lupinen | Lupin |
| `onb.s4.allergies.molluscs` | Weichtiere | Molluscs |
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
| `dash.greeting.morning` | Guten Morgen, {{name}} | Good morning, {{name}} |
| `dash.greeting.day` | Schönen Tag, {{name}} | Have a great day, {{name}} |
| `dash.greeting.evening` | Guten Abend, {{name}} | Good evening, {{name}} |
| `dash.section.today`       | Heute                                                                                                                          | Today                                                                                                    |
| `dash.section.tomorrow`    | Morgen vorbereiten                                                                                                             | Prep for tomorrow                                                                                        |
| `dash.meal.question`       | Was essen wir heute?                                                                                                           | What are we eating today?                                                                                |
| `dash.meal.openRecipe`     | Rezept öffnen                                                                                                                  | Open recipe                                                                                              |
| `dash.meal.swap` | Stattdessen kochen | Cook this instead |
| `dash.meal.swapped` | Getauscht: {{recipe}} | Swapped: {{recipe}} |
| `dash.meal.toShopping`     | Zur Einkaufsliste                                                                                                              | Add to shopping list                                                                                     |
| `dash.meal.empty.title`    | Noch nichts geplant                                                                                                            | Nothing planned yet                                                                                      |
| `dash.meal.empty.sub`      | Für {{slotPhrase}} steht noch nichts im Wochenplan. | Nothing in this week's plan for {{slotPhrase}} yet. |
| `dash.meal.empty.cta`      | Essen planen                                                                                                                   | Plan meals                                                                                               |
| `dash.tomorrow.empty`      | Für morgen ist nichts vorzubereiten.                                                                                           | Nothing to prep for tomorrow.                                                                            |
| `dash.tomorrow.more` | +{{count}} weitere | +{{count}} more |
| `dash.tomorrow.loadError` | Der Überblick für morgen konnte nicht geladen werden. | Tomorrow's overview could not be loaded. |
| `dash.a11y.openChild` | Profil von {{name}} öffnen | Open {{name}}'s profile |
| `dash.a11y.openFamily` | {{name}} · Familie öffnen | Open the family view for {{name}} |
| `dash.a11y.moreMembers` | {{count}} weitere Familienmitglieder anzeigen | Show {{count}} more family members |
| `dash.a11y.prepTask` | Aufgabe öffnen: {{title}} | Open task: {{title}} |
| `dash.a11y.prepEvent` | Termin öffnen: {{title}} | Open event: {{title}} |
| `dash.a11y.prepMore` | {{count}} weitere Vorbereitungen anzeigen | Show {{count}} more items to prepare |
| `dash.a11y.swapMeal` | Stattdessen {{recipe}} kochen | Cook {{recipe}} instead |
| `dash.empty.addChild`      | Kind hinzufügen                                                                                                                | Add child                                                                                                |
| `dash.empty.invite`        | Partner einladen                                                                                                               | Invite partner                                                                                           |
| `dash.subtitle` | {{family}} · {{date}} | {{family}} · {{date}} |
| `dash.today.empty` | Tagsüber alles ruhig — perfekt für einen Filmabend? | All quiet today — movie night, maybe? |
| `dash.addPerson` | Person hinzufügen | Add person |
| `dash.resume.title` | Einrichtung fortsetzen | Finish setting up |
| `dash.resume.invite` | Lade deinen Partner ein — dann teilt ihr Kalender, Aufgaben und Essensplan. | Invite your partner — then you share the calendar, tasks and meal plan. |
| `dash.resume.child` | Lege das erste Kinderprofil an — Termine, Aufgaben und Allergien hängen daran. | Add the first child profile — events, tasks and allergies build on it. |

## Voice assistant

| Key                          | DE                                                         | EN                                                |
| ---------------------------- | ---------------------------------------------------------- | ------------------------------------------------- |
| `voice.fab.label`            | Sprachassistent                                            | Voice assistant                                   |
| `voice.overlay.eyebrow`      | Sprachassistent                                            | Voice assistant                                   |
| `voice.overlay.listening`    | Höre zu                                                    | Listening                                         |
| `voice.overlay.prompt` | „Sprich mit Eltern Flow…“ | "Talk to Eltern Flow…" |
| `voice.overlay.exampleEvent` | „Trag bitte für Ben morgen um 16 Uhr Fußballtraining ein.“ | "Add football practice for Ben tomorrow at 4 pm." |
| `voice.chip.event`           | Termin anlegen                                             | Add event                                         |
| `voice.chip.task` | Aufgabe für {{name}} | Task for {{name}} |
| `voice.chip.meal`            | Was kochen wir?                                            | What's for dinner?                                |
| `voice.chip.shopping`        | Einkauf hinzufügen                                         | Add to shopping                                   |

## Calendar

| Key                 | DE                 | EN                 |
| ------------------- | ------------------ | ------------------ |
| `cal.title.family` | Familien-Kalender | Family calendar |
| `cal.title.week`    | Diese Woche        | This week          |
| `cal.title.agenda`  | Agenda             | Agenda             |
| `cal.month.prev` | Vorheriger Monat | Previous month |
| `cal.month.next` | Nächster Monat | Next month |
| `cal.add.new` | Termin hinzufügen | Add event |
| `cal.add.requiresAuth` | Melde dich an, um Termine hinzuzufügen. | Sign in to add events. |
| `cal.legend.arzt`   | Arzt               | Doctor             |
| `cal.legend.schule` | Schule             | School             |
| `cal.legend.sport`  | Sport              | Sport              |
| `cal.legend.family` | Familie | Family |
| `cal.legend.meal` | Essen | Meal |
| `cal.empty` | Keine Termine an diesem Tag | No events on this day |
| `cal.loadError` | Termine konnten nicht geladen werden. | Events could not be loaded. |
| `cal.error.notAuthenticated` | Bitte erneut anmelden. | Please sign in again. |
| `cal.error.eventGone` | Der Termin existiert nicht mehr. | This event no longer exists. |
| `cal.error.conflict` | Jemand anderes hat den Termin geändert. | Someone else changed this event. |
| `cal.error.network` | Verbindung fehlgeschlagen. Bitte später erneut versuchen. | Connection failed. Please try again later. |
| `cal.error.generic` | Etwas ist schiefgelaufen. Bitte später erneut versuchen. | Something went wrong. Please try again later. |
| `cal.duration.hourShort` | Std. | hr |
| `cal.duration.minuteShort` | Min. | min |
| `cal.span.allDay` | Ganztägig | All day |
| `cal.span.from` | ab {{time}} | from {{time}} |
| `cal.span.until` | bis {{time}} | until {{time}} |
| `cal.span.through` | durchgehend | ongoing |
| `cal.span.dayOf` | Tag {{index}}/{{total}} | Day {{index}}/{{total}} |
| `cal.a11y.event` | {{title}}, {{time}} | {{title}}, {{time}} |
| `cal.a11y.eventSpan` | {{title}}, {{day}}, {{time}} | {{title}}, {{day}}, {{time}} |
| `cal.detail.title` | Termin | Event |
| `cal.detail.reminder24h` | Erinnerung 24 Std. vorher | Remind 24 hr before |
| `cal.detail.reminder1h` | Erinnerung 1 Std. vorher | Remind 1 hr before |
| `cal.detail.reminderError` | Erinnerung konnte nicht gespeichert werden | Could not save the reminder |
| `cal.detail.notes` | Notizen | Notes |
| `cal.detail.edit` | Bearbeiten | Edit |
| `cal.detail.delete` | Löschen | Delete |
| `cal.detail.close` | Schließen | Close |
| `cal.edit.title` | Termin bearbeiten | Edit event |
| `cal.edit.fieldTitle` | Titel | Title |
| `cal.edit.fieldStartDate` | Von (Datum) | From (date) |
| `cal.edit.fieldEndDate` | Bis (Datum) | To (date) |
| `cal.edit.fieldStart` | Von | From |
| `cal.edit.fieldEnd` | Bis | To |
| `cal.edit.fieldLocation` | Ort | Location |
| `cal.edit.fieldNotes` | Notizen | Notes |
| `cal.edit.save` | Speichern | Save |
| `cal.edit.recurrenceAppliesToAll` | Änderungen an der Wiederholung gelten für alle Termine der Serie. | Changes to the repeat apply to every event in the series. |
| `cal.edit.recurrenceLosesChanges_one` | Dabei geht {{count}} einzeln geänderter oder abgesagter Termin verloren. | {{count}} individually changed or cancelled event will be lost. |
| `cal.edit.recurrenceLosesChanges_other` | Dabei gehen {{count}} einzeln geänderte oder abgesagte Termine verloren. | {{count}} individually changed or cancelled events will be lost. |
| `cal.edit.dateStaysForAll` | Unter „Alle Termine“ ändert sich nur die Uhrzeit. Das Datum der Serie bleibt gleich. | Under “All events”, only the time changes. The dates of the series stay the same. |
| `cal.edit.error.titleRequired` | Titel darf nicht leer sein | Title cannot be empty |
| `cal.edit.error.invalidTimeRange` | Endzeit muss nach Startzeit liegen | End time must be after start time |
| `cal.edit.error.invalidDateRange` | Enddatum darf nicht vor dem Startdatum liegen | End date cannot be before the start date |
| `cal.edit.error.saveFailed` | Änderung konnte nicht gespeichert werden | Couldn't save changes |
| `cal.delete.confirmTitle` | Termin löschen? | Delete event? |
| `cal.delete.confirmBody` | Du kannst das direkt danach rückgängig machen. | You can undo this right afterwards. |
| `cal.delete.confirmOk` | Löschen | Delete |
| `cal.delete.error` | Löschen fehlgeschlagen | Delete failed |
| `cal.delete.undoTitle` | Termin gelöscht | Event deleted |
| `cal.delete.undoScopeForward` | ab {{date}} | from {{date}} |
| `cal.delete.undoScopeAll` | ganze Serie | entire series |
| `cal.scope.title` | Welche Termine? | Which events? |
| `cal.scope.this` | Nur diesen | Only this one |
| `cal.scope.forward` | Diesen und alle folgenden | This and all following |
| `cal.scope.all` | Alle Termine | All events |
| `cal.create.title` | Termin hinzufügen | Add event |
| `cal.create.fieldType` | Typ | Type |
| `cal.create.fieldMember` | Familienmitglied | Family member |
| `cal.create.fieldAllDay` | Ganztägig | All day |
| `cal.create.fieldRecurrence` | Wiederholung | Repeat |
| `cal.create.fieldRecurrenceCount` | Endet nach … Terminen | Ends after … events |
| `cal.create.recurrenceCountUnlimited` | Unbegrenzt | Unlimited |
| `cal.create.noMember` | Niemand | Nobody |
| `cal.create.save` | Hinzufügen | Add |
| `cal.create.conflict_one` | Kollision mit {{title}} · {{when}} | Conflicts with {{title}} · {{when}} |
| `cal.create.conflict_other` | {{count}} Kollisionen — {{title}} · {{when}} u.a. | {{count}} conflicts — {{title}} · {{when}} and more |
| `cal.create.seriesConflict_one` | {{count}} Termin der Serie überschneidet sich, am {{date}} | {{count}} event in the series clashes, on {{date}} |
| `cal.create.seriesConflict_other` | {{count}} Termine der Serie überschneiden sich, zuerst am {{date}} | {{count}} events in the series clash, first on {{date}} |
| `cal.create.error.typeRequired` | Bitte einen Typ wählen | Pick a type |
| `cal.create.error.invalidCount` | Bitte eine Zahl ab 1 eingeben oder leer lassen | Enter a number of 1 or more, or leave it empty |
| `cal.create.error.noFamily` | Familie noch nicht eingerichtet | Family not set up yet |
| `cal.create.error.saveFailed` | Termin konnte nicht angelegt werden | Couldn't create event |
| `cal.recur.none` | Keine | None |
| `cal.recur.daily` | Täglich | Daily |
| `cal.recur.weekdays` | Werktags | Weekdays |
| `cal.recur.weekly` | Wöchentlich | Weekly |
| `cal.recur.monthly` | Monatlich | Monthly |

Shown only where the phone is not on German time, e.g. on holiday:

| Key | DE | EN |
| --- | --- | --- |
| `cal.zone.label` | Zeiten gelten | Times are for |
| `cal.zone.here` | Hier | Here |
| `cal.zone.home` | Zuhause | Home |
| `cal.zone.hereIsHome` | {{here}} hier ist {{home}} in Deutschland. | {{here}} here is {{home}} in Germany. |
| `cal.zone.homeIsHere` | {{home}} in Deutschland ist {{here}} hier. | {{home}} in Germany is {{here}} here. |
| `cal.zone.detail` | In Deutschland: {{from}} – {{to}} | In Germany: {{from}} – {{to}} |

## Meals

| Key                          | DE                                       | EN                               |
| ---------------------------- | ---------------------------------------- | -------------------------------- |
| `meals.title`                | Essensplanung                            | Meal plan                        |
| `meals.aiPlan`               | KI plant die Woche                       | Let AI plan the week             |
| `meals.aiPlanSub` | In 5 Sek. auf eure Familie zugeschnitten | Tailored to your family in 5 sec |
| `meals.tabs.dinner`          | Abendessen                               | Dinner                           |
| `meals.tabs.lunch`           | Mittag                                   | Lunch                            |
| `meals.tabs.breakfast`       | Frühstück                                | Breakfast                        |
| `meals.tabs.snack` | Snack | Snack |
| `meals.shopping.title`       | Einkaufsliste                            | Shopping list                    |
| `meals.shopping.sub` | {{n}} Zutaten · automatisch aus Plan | {{n}} ingredients · auto from plan |
| `meals.suggest.why`          | Warum dieser Vorschlag                   | Why this pick                    |
| `meals.suggest.other`        | Anderer Vorschlag                        | Other suggestion                 |
| `meals.suggest.alternatives` | {{n}} Alternativen | {{n}} alternatives |
| `meals.coach.title`          | Essens-Coach                             | Meal coach                       |
| `meals.coach.note`           | KI auf Familie angepasst                 | AI tuned to your family          |
| `meals.recipe.cta`           | Kochen starten                           | Start cooking                    |
| `meals.recipe.note`          | Hinweis                                  | Note                             |
| `meals.weekLabel` | Woche {{week}} · {{range}} | Week {{week}} · {{range}} |
| `meals.error.generic` | Das hat leider nicht geklappt. Versuch es bitte noch einmal. | That didn't work. Please try again. |
| `meals.error.notAuthenticated` | Du bist nicht angemeldet oder darfst das nicht ändern. | You're signed out or not allowed to change this. |
| `meals.error.recipeGone` | Dieses Rezept gibt es nicht mehr. | This recipe no longer exists. |
| `meals.error.changed` | Der Eintrag wurde inzwischen geändert. | The entry has been changed in the meantime. |
| `meals.error.deleteFailed` | Eintrag konnte nicht entfernt werden | Entry could not be removed |
| `meals.week.prev` | Vorherige Woche | Previous week |
| `meals.week.next` | Nächste Woche | Next week |
| `meals.week.current` | Diese Woche | This week |
| `meals.row.change` | Anderes Rezept wählen | Choose a different recipe |
| `meals.row.delete` | Löschen | Delete |
| `meals.row.deleted` | Aus dem Plan entfernt | Removed from the plan |
| `meals.slotPhrase.dinner` | das Abendessen | dinner |
| `meals.slotPhrase.lunch` | das Mittagessen | lunch |
| `meals.slotPhrase.breakfast` | das Frühstück | breakfast |
| `meals.slotPhrase.snack` | den Snack | a snack |
| `meals.planning.replaceTitle` | Schon etwas geplant | Already planned |
| `meals.planning.replaceBody` | Am {{day}}, ist für {{slotPhrase}} schon „{{recipe}}“ eingetragen. Möchtest du das ersetzen? | On {{day}}, “{{recipe}}” is already planned for {{slotPhrase}}. Do you want to replace it? |
| `meals.planning.replaceConfirm` | Ja, ersetzen | Yes, replace |
| `meals.planning.replaceCancel` | Nein | No |
| `meals.planning.allergyTitle` | Allergie-Hinweis | Allergy notice |
| `meals.planning.allergyBody` | „{{recipe}}“<br>{{levels}}<br>Trotzdem einplanen? | “{{recipe}}”<br>{{levels}}<br>Plan it anyway? |
| `meals.planning.allergyUnknownBody` | Die Allergien eurer Familie konnten nicht geprüft werden. Trotzdem einplanen? | We couldn't check your family's allergies. Plan it anyway? |
| `meals.planning.allergyConfirm` | Trotzdem hinzufügen | Add anyway |
| `meals.plan.emptyDay` | Noch nichts geplant | Nothing planned |
| `meals.plan.recipeUnavailable` | Rezept nicht verfügbar | Recipe not available |
| `meals.plan.loadError` | Der Wochenplan konnte nicht geladen werden. | The weekly plan could not be loaded. |
| `meals.shoppingSub` | 23 Zutaten · automatisch aus Plan | 23 ingredients · auto from plan |
| `meals.today` | heute | today |
| `meals.duration` | {{n}} Min. | {{n}} min |
| `meals.browse.title` | Rezepte durchsuchen | Browse recipes |
| `meals.browse.search` | Suche | Search |
| `meals.browse.searchPlaceholder` | Nudeln, Suppe, schnell … | Pasta, soup, quick … |
| `meals.browse.empty` | Keine Rezepte gefunden. | No recipes found. |
| `meals.browse.loadError` | Rezepte konnten nicht geladen werden. | Recipes could not be loaded. |
| `meals.allergen.contains` | enthält {{list}} | contains {{list}} |
| `meals.allergen.maybe` | möglicherweise {{list}} | may contain {{list}} |
| `meals.allergen.traces` | Spuren möglich: {{list}} | possible traces: {{list}} |
| `meals.allergen.check` | Rezeptur prüfen: {{list}} | check the recipe: {{list}} |
| `meals.allergen.unverified` | Allergene unbekannt | allergens unknown |
| `meals.allergen.more` | +{{n}} | +{{n}} |
| `meals.allergen.title.contains` | Enthalten: {{list}} | Contains: {{list}} |
| `meals.allergen.title.maybe` | Möglicherweise enthalten: {{list}} | May contain: {{list}} |
| `meals.allergen.title.traces` | Spuren möglich: {{list}} | Possible traces: {{list}} |
| `meals.allergen.title.check` | Rezeptur prüfen: {{list}} | Check the recipe: {{list}} |
| `meals.schedule.cta` | Zum Essensplan hinzufügen | Add to meal plan |
| `meals.schedule.title` | Einplanen | Schedule |
| `meals.schedule.dateLabel` | Datum | Date |
| `meals.schedule.slotLabel` | Mahlzeit | Meal |
| `meals.schedule.submit` | Einplanen | Schedule |
| `meals.schedule.done` | Eingeplant: {{slot}} am {{day}} | Scheduled: {{slot}} on {{day}} |
| `meals.pick.title` | {{slot}} · {{day}} | {{slot}} · {{day}} |
| `meals.a11y.planDay` | {{slot}} am {{day}} planen | Plan {{slot}} on {{day}} |
| `meals.a11y.rowMenu` | Aktionen für {{day}} | Actions for {{day}} |
| `meals.a11y.recipeWithLevels` | {{title}} — {{levels}} | {{title}} — {{levels}} |
| `meals.a11y.unverifiedRecipe` | {{title}} — Allergene unbekannt | {{title}} — allergens unknown |

## Recipe

| Key | DE | EN |
| --- | --- | --- |
| `recipe.servings_one` | {{count}} Portion | {{count}} serving |
| `recipe.servings_other` | {{count}} Portionen | {{count}} servings |
| `recipe.tab.ingredients` | Zutaten | Ingredients |
| `recipe.tab.steps` | Zubereitung | Steps |
| `recipe.tab.nutrition` | Nährwerte | Nutrition |
| `recipe.difficulty.easy` | einfach | easy |
| `recipe.difficulty.medium` | mittel | medium |
| `recipe.difficulty.hard` | aufwendig | advanced |
| `recipe.empty.ingredients` | Für dieses Rezept sind keine Zutaten hinterlegt. | No ingredients on file for this recipe. |
| `recipe.empty.steps` | Für dieses Rezept ist keine Zubereitung hinterlegt. | No steps on file for this recipe. |
| `recipe.empty.nutrition` | Nährwerte haben wir für dieses Rezept noch nicht. | We don't have nutrition data for this recipe yet. |
| `recipe.allergy.containsBody` | Im Rezept angegeben | Stated in the recipe |
| `recipe.allergy.maybeBody` | Gefunden in: {{evidence}} | Found in: {{evidence}} |
| `recipe.allergy.tracesBody` | {{evidence}} | {{evidence}} |
| `recipe.allergy.checkBody` | Oft enthalten in: {{evidence}} | Often found in: {{evidence}} |
| `recipe.allergy.unverified` | Allergene unbekannt | Allergens unknown |
| `recipe.allergy.unverifiedBody` | Für dieses Rezept liegt keine geprüfte Angabe vor — schau die Zutaten bitte selbst durch. | There's no verified allergen info for this recipe — please check the ingredients yourself. |
| `recipe.loadError` | Das Rezept konnte nicht geladen werden. | The recipe could not be loaded. |
| `recipe.notFound` | Dieses Rezept gibt es nicht mehr. | This recipe no longer exists. |
| `recipe.close` | Schließen | Close |
| `recipe.shopping` | Einkauf | List |
| `recipe.startCooking` | Kochen starten | Start cooking |

## Homework

| Key            | DE                  | EN           |
| -------------- | ------------------- | ------------ |
| `hw.title`     | Hausaufgaben        | Homework     |
| `hw.dueToday`  | Heute fällig        | Due today    |
| `hw.dueTile`   | Fällig              | Due          |
| `hw.thisWeek`  | Diese Woche         | This week    |
| `hw.longTerm`  | Langfristig         | Long term    |
| `hw.upcoming`  | Demnächst           | Upcoming     |
| `hw.doneToday` | Erledigt heute      | Done today   |
| `hw.addVoice` | Aufgabe per Sprache | Add by voice |
| `hw.sub` | {{weekday}} · {{open}} offen · {{done}} erledigt | {{weekday}} · {{open}} open · {{done}} done |
| `hw.loadError` | Aufgaben konnten nicht geladen werden. | Tasks could not be loaded. |
| `hw.empty.title` | Nichts zu tun | Nothing to do |
| `hw.empty.sub` | Sobald Aufgaben anstehen, findest du sie hier. | Tasks will show up here once there are any. |
| `hw.overdue` | Überfällig | Overdue |
| `hw.doneRecent` | Zuletzt erledigt | Recently done |
| `hw.doneRate` | Quote | Done rate |
| `hw.due` | Fällig: {{when}} | Due: {{when}} |
| `hw.add` | Neue Aufgabe | New task |
| `hw.notFound` | Aufgabe nicht gefunden | Task not found |
| `hw.create.title` | Aufgabe hinzufügen | Add task |
| `hw.create.save` | Hinzufügen | Add |
| `hw.create.saving` | Speichere… | Saving… |
| `hw.create.error.saveFailed` | Aufgabe konnte nicht hinzugefügt werden | Couldn't add the task |
| `hw.edit.title` | Aufgabe bearbeiten | Edit task |
| `hw.edit.save` | Speichern | Save |
| `hw.edit.saving` | Speichere… | Saving… |
| `hw.edit.error.saveFailed` | Änderung konnte nicht gespeichert werden | Couldn't save your change |
| `hw.form.fieldType` | Typ | Type |
| `hw.form.fieldChild` | Kind | Child |
| `hw.form.noChild` | Ohne Kind | No child |
| `hw.form.fieldTitle` | Titel | Title |
| `hw.form.fieldSubject` | Fach | Subject |
| `hw.form.fieldDue` | Fällig am | Due date |
| `hw.form.fieldDueTime` | Uhrzeit | Time |
| `hw.form.clearTime` | Uhrzeit entfernen | Remove time |
| `hw.form.fieldNotes` | Notizen | Notes |
| `hw.delete.confirmTitle` | Aufgabe löschen? | Delete task? |
| `hw.delete.confirmBody` | Du kannst das direkt danach rückgängig machen. | You can undo this right afterwards. |
| `hw.delete.confirmOk` | Löschen | Delete |
| `hw.delete.error` | Löschen fehlgeschlagen | Delete failed |
| `hw.delete.undoTitle` | Aufgabe gelöscht | Task deleted |
| `hw.type.hausaufgaben` | Hausaufgaben | Homework |
| `hw.type.besorgung` | Besorgung | Errand |
| `hw.type.elternAufgabe` | Eltern-Aufgabe | Parent task |
| `hw.filter.all` | Alle | All |
| `hw.filter.open` | Offen | Open |
| `hw.filter.done` | Erledigt | Done |
| `hw.filter.today` | Heute | Today |
| `hw.filter.reset` | Filter zurücksetzen | Clear filters |
| `hw.filter.empty.title` | Keine Treffer | No matches |
| `hw.filter.empty.sub` | Für diese Filter gibt es gerade keine Aufgaben. | No tasks match these filters right now. |
| `hw.filter.a11y.status` | Status filtern | Filter by status |
| `hw.filter.a11y.due` | Fälligkeit filtern | Filter by due date |
| `hw.filter.a11y.child` | Nach Kind filtern | Filter by child |
| `hw.error.notAuthenticated` | Bitte erneut anmelden. | Please sign in again. |
| `hw.error.staleReference` | Kind oder Aufgabentyp existiert nicht mehr. | That child or task type no longer exists. |
| `hw.error.conflict` | Jemand anderes hat die Aufgabe geändert. | Someone else changed this task. |
| `hw.error.network` | Verbindung fehlgeschlagen. Bitte später erneut versuchen. | Connection failed. Please try again later. |
| `hw.error.generic` | Etwas ist schiefgelaufen. Bitte später erneut versuchen. | Something went wrong. Please try again later. |
| `hw.error.titleRequired` | Bitte einen Titel eingeben | Please enter a title |
| `hw.error.typeRequired` | Bitte einen Typ wählen | Please pick a type |
| `hw.error.dateRequired` | Bitte ein Fälligkeitsdatum wählen | Please pick a due date |

## Family

| Key | DE | EN |
| --- | --- | --- |
| `familie.parents` | Eltern | Parents |
| `familie.children` | Kinder | Children |
| `familie.parentsCount` | {{n}} Eltern | {{n}} parents |
| `familie.childrenCount_one` | {{count}} Kind | {{count}} child |
| `familie.childrenCount_other` | {{count}} Kinder | {{count}} children |
| `familie.addChild` | Kind hinzufügen | Add child |
| `familie.invitePartner` | Partner einladen | Invite partner |
| `familie.invitePending` | Einladung ausstehend | Invitation pending |
| `familie.invitedPill` | Eingeladen | Invited |
| `familie.inviteExpiringSoon` | Läuft bald ab | Expiring soon |
| `familie.inviteExpiresIn_one` | Läuft in {{count}} Tag ab | Expires in {{count}} day |
| `familie.inviteExpiresIn_other` | Läuft in {{count}} Tagen ab | Expires in {{count}} days |
| `familie.inviteExpired` | Abgelaufen | Expired |
| `familie.inviteReshare` | Erneut teilen | Share again |
| `familie.inviteAnother` | Weitere Person einladen | Invite another person |
| `familie.inviteRegenerate` | Neu generieren | Regenerate |
| `familie.inviteRevoke` | Widerrufen | Revoke |
| `familie.inviteRevokeTitle` | Einladung widerrufen? | Revoke invitation? |
| `familie.inviteRevokeBody` | Der geteilte Link funktioniert danach nicht mehr. Du kannst jederzeit neu einladen. | The shared link will stop working. You can invite again any time. |
| `familie.inviteRevokeConfirm` | Widerrufen | Revoke |
| `familie.inviteRevokeError` | Einladung konnte nicht widerrufen werden. | Couldn't revoke the invitation. |
| `familie.inviteRegenerateError` | Einladung konnte nicht neu erzeugt werden. | Couldn't regenerate the invitation. |
| `familie.yearsOld_one` | {{count}} Jahr | {{count}} year |
| `familie.yearsOld_other` | {{count}} Jahre | {{count}} years |
| `familie.empty`            | Noch kein Kind angelegt. Leg das erste Profil an.                          | No child yet. Create the first profile.                  |
| `familie.loadError`        | Familie konnte nicht geladen werden.                                       | Couldn't load the family.                                 |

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
| `child.editTitle` | {{name}} bearbeiten | Edit {{name}} |
| `child.editSub` | Kind-Profil · {{age}} Jahre | Child profile · age {{age}} |
| `child.newTitle` | Neues Kind | New child |
| `child.newSub` | Profil anlegen | Create profile |
| `child.addOther` | Andere | Other |

## Parent profile

| Key | DE | EN |
| --- | --- | --- |
| `parent.editTitle` | {{name}} bearbeiten | Edit {{name}} |
| `parent.editSub` | Dein Profil | Your profile |
| `parent.viewSub` | Eltern-Profil | Parent profile |
| `parent.name` | Name | Name |
| `parent.namePlaceholder` | Anna | Anna |
| `parent.short` | Kürzel | Initials |
| `parent.shortHint` | Bis zu drei Zeichen für deinen Avatar. Lässt du das Feld leer, bilden wir es aus dem Namen. | Up to three characters for your avatar. Leave it empty and we derive it from the name. |
| `parent.color` | Farbe | Colour |
| `parent.colorOption` | Farbe wählen | Choose colour |
| `parent.email` | E-Mail | Email |
| `parent.emailHint` | Deine Anmelde-Adresse. Lässt sich hier noch nicht ändern. | Your sign-in address. Not editable here yet. |
| `parent.notFound` | Profil nicht gefunden. | Profile not found. |
| `parent.nameRequired` | Bitte gib einen Namen ein. | Please enter a name. |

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
| `set.footer` | Eltern Flow · v{{version}} · Made in Berlin | Eltern Flow · v{{version}} · Made in Berlin |

## Sample family (German plausibility)

The mock data below is what's used in the screens. Designers and engineers can use it for QA fixtures.

- **Familie Becker** — Anna (Admin) · Tobias
- **Ben**, 8 — Grundschule am Park, 2. Klasse — Allergie: Erdnüsse — mag: Spaghetti, Pizza, Erdbeeren — mag nicht: Pilze, Spinat
- **Mia**, 5 — Kita Sonnenblume, Vorschule — Unverträglichkeit: Laktose — mag: Joghurt, Banane, Reis — mag nicht: Tomaten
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
