import { addDays, format } from "date-fns";
import { de as deLocale, enUS as enLocale } from "date-fns/locale";
import { router, useNavigation, useRoute } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AccessibilityInfo, Platform, Pressable, View, type HostInstance } from "react-native";

import {
  ChildAvatar,
  EventRow,
  Icon,
  LoadErrorCard,
  SectionHeader,
  SyncNotice,
  TopBar,
  useToast,
} from "@/app-sections/shared";
import { useTheme } from "@/design-system/ThemeProvider";
import { Card, Screen, Text } from "@/design-system/ui";
import {
  onboardingResumeStep,
  useCurrentParent,
  useFamily,
  useFamilyChildren,
  useFamilyParents,
  useFamilyPendingInvitations,
} from "@/features/auth";
import {
  isOptimisticEventId,
  segmentsForDay,
  segmentTimeLabel,
  useFamilyEvents,
} from "@/features/calendar";
import {
  useMealAlternative,
  useRecipeJudge,
  useReplaceMeal,
  useTodaysMeal,
  needsWarning,
} from "@/features/meals";
import { loadFailed, useToday } from "@/features/shared";
import { useFamilyTasks } from "@/features/tasks";

import { buildAvatarRow } from "./avatarRow";
import { greetingKey } from "./greeting";
import { MealHeroCard } from "./MealHeroCard";
import { MealHeroEmptyCard } from "./MealHeroEmptyCard";
import { OnboardingResumeCard } from "./OnboardingResumeCard";
import { PrepRow } from "./PrepRow";
import { swapMeal } from "./swapMeal";
import { buildTomorrowPrep, TOMORROW_PREP_LIMIT } from "./tomorrowPrep";

/**
 * Der populated Dashboard aus [patterns/dashboard.md](../../../patterns/dashboard.md),
 * Variante V1: Avatar-Reihe · Heute · Meal-Hero · Morgen vorbereiten.
 *
 * Zwei Eigenheiten, die man dem Code sonst als Zufall ansieht:
 *
 * - **Keine eigenen Query-Fenster.** `useFamilyEvents(today)`, `useFamilyTasks`
 *   und `useTodaysMeal` treffen dieselben Query-Keys wie Kalender-, Aufgaben-
 *   und Essen-Tab. „Morgen" liegt im selben Monatsfenster wie „Heute", kostet
 *   also keinen zweiten Roundtrip.
 * - **Schweigen statt Behaupten.** Solange eine Query zum ersten Mal lädt,
 *   rendert die betroffene Sektion gar nichts — „alles ruhig" ist eine Aussage
 *   über den Tag, und die lässt sich ohne Daten nicht belegen (ADR-018,
 *   ADR-019). Scheitert das erste Laden (`loadFailed`), steht dort eine Karte
 *   mit erneutem Versuch. Für die Heute-Liste gilt beides nur ohne Serverdaten
 *   (`hasData`): Scheitert ein Neuladen, zeigt sie den letzten Stand weiter —
 *   ein belegter Stand ist keine Behauptung ins Blaue. Dasselbe gilt für den
 *   Meal-Hero und die Prep-Karte (`prepPending`), für Termine wie Aufgaben.
 *   Dieselbe Zurückhaltung trägt die Fortsetzen-Karte (ADR-023), nur über den
 *   Zustand des Accounts statt über den Tag.
 */
export function DashboardScreen() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const lang = i18n.language.startsWith("de") ? "de" : "en";
  const dateLocale = lang === "de" ? deLocale : enLocale;

  const today = useToday();
  const todayKey = format(today, "yyyy-MM-dd");
  // Passing today's date means the range key matches the calendar tab's on
  // mount — both tabs read the same cached month instead of fetching twice.
  const events = useFamilyEvents(today);
  const { segments, hasData } = events;
  const todaySegments = useMemo(() => segmentsForDay(segments, todayKey), [segments, todayKey]);

  // Der Slot der aktuellen Uhrzeit — `useTodaysMeal` rechnet ihn selbst weiter,
  // wenn die Grenze zwischen Frühstück, Mittag und Abendessen fällt.
  const meal = useTodaysMeal();
  const { entry: mealEntry, slot, hasData: hasMealData } = meal;
  const judge = useRecipeJudge();
  const mealRecipe = mealEntry?.recipe ?? null;
  const mealVerdict = useMemo(() => (mealRecipe ? judge(mealRecipe) : null), [mealRecipe, judge]);
  const replaceMeal = useReplaceMeal();
  const toast = useToast();
  // Der Rezept-Pool wird nur geladen, wenn es tatsächlich etwas auszuweichen
  // gibt; der Seed hält den Vorschlag für die Dauer der Mahlzeit fest.
  const alternative = useMealAlternative({
    enabled: mealVerdict !== null && needsWarning(mealVerdict),
    excludeId: mealRecipe?.id,
    seed: `${todayKey}-${slot}`,
  });

  const parent = useCurrentParent();
  const family = useFamily(parent.data?.family_id);
  const familyChildren = useFamilyChildren(parent.data?.family_id);
  const familyParents = useFamilyParents(parent.data?.family_id);
  // Teilt den Query-Key mit dem Familie-Tab; auf dem Dashboard ist die Liste
  // nur ein Zähler — eine offene Einladung heißt „Step 3 ist erledigt".
  const pendingInvitations = useFamilyPendingInvitations(parent.data?.family_id);

  // Wer das Onboarding nach Step 2 verlassen hat, hat eine `parents`-Zeile und
  // landet deshalb hier statt im Flow (ADR-005, Approach C). `null`, solange
  // eine der vier Quellen nicht geantwortet hat.
  const resumeStep = onboardingResumeStep({
    parentId: parent.data?.id,
    parents: familyParents.data,
    childCount: familyChildren.data?.length,
    pendingInviteCount: pendingInvitations.data?.length,
  });

  const greeting = t(`dash.greeting.${greetingKey(new Date())}`, {
    name: parent.data?.name ?? "",
  });
  const date = format(today, "EEEE, d. MMMM", { locale: dateLocale });
  // Ohne Namen (lädt noch) nur das Datum, sonst stünde dort „ · Montag, …“.
  const subtitle = family.data?.name
    ? t("dash.subtitle", { family: family.data.name, date })
    : date;

  // Vor dem ersten Fetch ist die Reihe leer — der `+`-Chip bleibt trotzdem
  // stehen, Anlegen funktioniert auch ohne geladene Familie.
  const { visible: avatarRow, overflow } = useMemo(
    () => buildAvatarRow(familyParents.data ?? [], familyChildren.data ?? []),
    [familyParents.data, familyChildren.data],
  );

  // Kein zweiter Roundtrip: `useFamilyTasks` teilt sich den Query-Key mit dem
  // Aufgaben-Tab, und die Termine von morgen liegen ohnehin im Monatsfenster,
  // das `useFamilyEvents` oben schon geladen hat.
  const tasks = useFamilyTasks();
  const tomorrowKey = format(addDays(today, 1), "yyyy-MM-dd");
  const prepPeople = useMemo(
    () =>
      [...(familyParents.data ?? []), ...(familyChildren.data ?? [])].map((person) => ({
        id: person.id,
        name: person.name,
      })),
    [familyParents.data, familyChildren.data],
  );
  const [expanded, setExpanded] = useState(false);
  const firstRevealedRef = useRef<HostInstance>(null);
  const prep = useMemo(
    () =>
      buildTomorrowPrep({
        tasks: tasks.data,
        segments,
        date: tomorrowKey,
        people: prepPeople,
        theme,
        lang,
        t,
        limit: expanded ? Infinity : TOMORROW_PREP_LIMIT,
      }),
    [tasks.data, segments, tomorrowKey, prepPeople, theme, lang, t, expanded],
  );
  // Ein Tabwechsel klappt die Karte wieder zu; die Tab-Screens bleiben gemountet,
  // ein bloßer Unmount-Reset griffe nicht. `blur` feuert auch, wenn nur ein Detail
  // (`/task/edit/[id]`, `/event/[id]`) über die Tabs gelegt wird — dann bleibt die
  // Route dieses Tabs im Tab-Zustand die aktive, und die Karte bleibt offen.
  const navigation = useNavigation();
  const route = useRoute();
  useEffect(
    () =>
      navigation.addListener("blur", () => {
        const tabs = navigation.getState();
        if (tabs?.routes[tabs.index]?.key === route.key) return;
        setExpanded(false);
      }),
    [navigation, route.key],
  );
  // Die gedrückte „+X weitere"-Zeile verschwindet beim Aufklappen — ohne Ziel
  // fiele der Fokus auf den Seitenanfang. Er geht auf den ersten neuen Eintrag.
  useEffect(() => {
    const node = firstRevealedRef.current;
    if (!expanded || !node) return;
    if (Platform.OS === "web") {
      // react-native-web: die Instanz ist das DOM-Element; `HostInstance`
      // kennt `focus()` (wie in `RadioGroup`).
      node.focus();
    } else {
      AccessibilityInfo.sendAccessibilityEvent(node, "focus");
    }
  }, [expanded]);
  const prepPending = !hasData || !tasks.hasData;
  // Ohne Netz stehen mehrere Karten untereinander; jeder Knopf lädt deshalb alles
  // Gescheiterte neu, auch die Familien-Abfragen, die keine eigene Karte haben.
  // Beim Zeichnen ausgewertet: React Query zeichnet nur bei gelesenen Feldern neu,
  // im Klick-Handler stünde noch der Stand von vor dem Scheitern.
  const failedFamilyQueries = [family, familyParents, familyChildren, pendingInvitations].filter(
    loadFailed,
  );
  const retryFailed = () => {
    for (const query of [events, tasks, meal]) if (query.loadFailed) query.refetch();
    for (const query of failedFamilyQueries) void query.refetch();
  };

  return (
    <Screen scroll testID="dashboard-screen">
      <TopBar title={greeting} sub={subtitle} />
      <SyncNotice />

      {/*
       * Jede Kachel ist echte 44x44 statt 32px + hitSlop: die Ziele liegen
       * nebeneinander, ein hitSlop würde in den Nachbarn hineinragen. Die
       * 44er-Box zentriert einen 32px-Avatar, lässt also 6px Luft nach links —
       * `-ml-1` zieht die Reihe wieder auf die Kante der Karten darunter.
       * `flex-wrap`, weil die volle Reihe (5 Avatare + Overflow + Anlegen =
       * 308px) auf einem 320pt-Gerät breiter ist als der Inhalt: ohne Umbruch
       * schnitte RN den `+`-Button ab, statt ihn in die zweite Zeile zu legen.
       */}
      <View className="-ml-1 mb-1 flex-row flex-wrap items-center">
        {avatarRow.map((entry) => (
          <Pressable
            key={`${entry.kind}-${entry.id}`}
            onPress={() =>
              entry.kind === "child" ? router.push(`/child/${entry.id}`) : router.push("/familie")
            }
            accessibilityRole="button"
            accessibilityLabel={
              entry.kind === "child"
                ? t("dash.a11y.openChild", { name: entry.name })
                : t("dash.a11y.openFamily", { name: entry.name })
            }
            className="h-11 w-11 items-center justify-center active:opacity-80"
          >
            <ChildAvatar name={entry.name} short={entry.short} color={entry.color} decorative />
          </Pressable>
        ))}
        {overflow > 0 ? (
          <Pressable
            onPress={() => router.push("/familie")}
            accessibilityRole="button"
            accessibilityLabel={t("dash.a11y.moreMembers", { count: overflow })}
            className="h-11 w-11 items-center justify-center active:opacity-80"
          >
            <View className="h-8 w-8 items-center justify-center rounded-pill border border-line bg-card-subtle">
              <Text variant="pill" tone="inkSecondary">{`+${overflow}`}</Text>
            </View>
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => router.push("/child/new")}
          accessibilityRole="button"
          accessibilityLabel={t("dash.addPerson")}
          className="h-11 w-11 items-center justify-center rounded-pill border border-dashed border-line-strong active:opacity-80"
        >
          <Icon name="plus" size={14} color={theme.inkTertiary} />
        </Pressable>
      </View>

      {resumeStep ? <OnboardingResumeCard step={resumeStep} /> : null}

      <SectionHeader
        title={t("dash.section.today")}
        action={t("action.seeAll")}
        onPressAction={() => router.push("/kalender")}
      />
      {/*
       * Nothing until the events have arrived once: "alles ruhig" is a
       * statement about the day, and claiming it before any answer is in would
       * be a claim we cannot back. A failed first load shows the error card.
       * After that the list stays — a failed refetch keeps the last known state
       * instead of blanking the day.
       */}
      {events.loadFailed ? (
        <LoadErrorCard
          message={t("cal.loadError")}
          retrying={events.isLoading}
          onRetry={retryFailed}
        />
      ) : !hasData ? null : todaySegments.length === 0 ? (
        <Card className="items-center py-6">
          <Text variant="caption" tone="inkSecondary">
            {t("dash.today.empty")}
          </Text>
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          {todaySegments.map((seg, i) => {
            const occ = seg.occurrence;
            const person = occ.childId
              ? (familyChildren.data ?? []).find((c) => c.id === occ.childId)
              : occ.parentId
                ? (familyParents.data ?? []).find((p) => p.id === occ.parentId)
                : null;
            const isSpan = seg.total > 1;
            const timeLabel = segmentTimeLabel(seg, t);
            const typeLabel = lang === "de" ? occ.type.labelDe : occ.type.labelEn;
            // Siehe `isOptimisticEventId`: Die synthetische Id eines noch nicht
            // gespeicherten Termins führte im Detail-Screen in einen rohen
            // `22P02`-Datenbankfehler. Derselbe Guard steht in `KalenderScreen`.
            const isOptimistic = isOptimisticEventId(occ.eventId);
            return (
              <EventRow
                key={`${occ.eventId}-${occ.occurrenceKey}-${seg.date}`}
                time={timeLabel}
                timeCompact={isSpan && !occ.allDay}
                title={occ.title}
                meta={person ? `${person.name} · ${typeLabel}` : typeLabel}
                iconName={occ.type.iconName}
                tone={occ.type.color}
                isFirst={i === 0}
                disabled={isOptimistic}
                accessibilityLabel={
                  isSpan
                    ? t("cal.a11y.eventSpan", {
                        title: occ.title,
                        day: t("cal.span.dayOf", { index: seg.index + 1, total: seg.total }),
                        time: timeLabel,
                      })
                    : t("cal.a11y.event", { title: occ.title, time: timeLabel })
                }
                onPress={() => {
                  if (isOptimistic) return;
                  router.push({
                    pathname: "/event/[id]",
                    params: { id: occ.eventId, occ: occ.occurrenceKey },
                  });
                }}
              />
            );
          })}
        </Card>
      )}

      <SectionHeader
        title={t("dash.meal.question")}
        action={t("action.seeAll")}
        onPressAction={() => router.push("/essen")}
      />
      {/*
       * Dieselbe Zurückhaltung wie bei der Terminliste: die Leer-Karte
       * behauptete „nichts geplant", bevor je eine Antwort da war. Scheitert das
       * erste Laden, steht hier die Fehlerkarte; ein gescheitertes Neuladen
       * behält den Stand.
       */}
      {meal.loadFailed ? (
        <LoadErrorCard
          message={t("meals.plan.loadError")}
          retrying={meal.isLoading}
          onRetry={retryFailed}
        />
      ) : !hasMealData ? null : mealRecipe && mealVerdict ? (
        <MealHeroCard
          recipe={mealRecipe}
          slot={slot}
          verdict={mealVerdict}
          alternative={alternative}
          onOpenRecipe={() =>
            router.push({ pathname: "/recipe/[id]", params: { id: mealRecipe.id } })
          }
          onSwapAlternative={
            alternative && mealEntry && !replaceMeal.isPending
              ? () =>
                  void swapMeal(
                    { entry: mealEntry, alternative },
                    {
                      replace: replaceMeal.mutateAsync,
                      showToast: toast.show,
                      t,
                      lang: i18n.language,
                    },
                  )
              : undefined
          }
        />
      ) : (
        <MealHeroEmptyCard
          slot={slot}
          // Ein Eintrag ohne sichtbares Rezept: die Auswahl ersetzt ihn.
          recipeUnavailable={Boolean(mealEntry && !mealRecipe)}
          onPressPlan={() =>
            router.push({
              pathname: "/meal/pick",
              params: {
                date: todayKey,
                slot,
                ...(mealEntry && { entryId: mealEntry.id, seenRecipeId: mealEntry.recipe_id }),
              },
            })
          }
        />
      )}

      <SectionHeader title={t("dash.section.tomorrow")} />
      {/*
       * Dieselbe Zurückhaltung wie bei der Terminliste: „nichts vorzubereiten"
       * ist eine Aussage über morgen, und die lässt sich ohne je geladene Daten
       * beider Queries nicht belegen. Scheitert bei einer das erste Laden, steht
       * hier die Fehlerkarte; ein gescheitertes Neuladen behält den Stand.
       */}
      {events.loadFailed || tasks.loadFailed ? (
        <LoadErrorCard
          message={t("dash.tomorrow.loadError")}
          retrying={
            (events.loadFailed && events.isLoading) || (tasks.loadFailed && tasks.isLoading)
          }
          onRetry={retryFailed}
        />
      ) : prepPending ? null : prep.visible.length === 0 ? (
        <Card className="items-center py-6">
          <Text variant="caption" tone="inkSecondary">
            {t("dash.tomorrow.empty")}
          </Text>
        </Card>
      ) : (
        <Card>
          <View className="gap-1">
            {prep.visible.map((entry, index) => {
              // Siehe `isOptimisticEventId`: Die synthetische Id eines noch
              // nicht gespeicherten Termins führte im Detail-Screen in einen
              // rohen `22P02`-Datenbankfehler. Derselbe Guard steht in der
              // Terminliste weiter oben in diesem Screen und in
              // `KalenderScreen`. Aufgaben haben nie eine synthetische Id.
              const isOptimistic = entry.kind === "event" && isOptimisticEventId(entry.id);
              return (
                <PrepRow
                  key={entry.key}
                  ref={index === TOMORROW_PREP_LIMIT ? firstRevealedRef : undefined}
                  title={entry.title}
                  meta={entry.meta}
                  iconName={entry.iconName}
                  color={entry.color}
                  disabled={isOptimistic}
                  accessibilityLabel={t(
                    entry.kind === "task" ? "dash.a11y.prepTask" : "dash.a11y.prepEvent",
                    { title: entry.title },
                  )}
                  onPress={() => {
                    if (entry.kind === "task") {
                      router.push({ pathname: "/task/edit/[id]", params: { id: entry.id } });
                      return;
                    }
                    if (isOptimistic) return;
                    router.push({
                      pathname: "/event/[id]",
                      params: { id: entry.id, occ: entry.occurrenceKey },
                    });
                  }}
                />
              );
            })}
            {prep.overflow > 0 ? (
              <Pressable
                onPress={() => setExpanded(true)}
                accessibilityRole="button"
                accessibilityLabel={t("dash.a11y.prepMore", { count: prep.overflow })}
                className="min-h-11 flex-row items-center justify-between border-t border-line pt-2 active:opacity-70"
              >
                <Text variant="caption" tone="primaryStrong">
                  {t("dash.tomorrow.more", { count: prep.overflow })}
                </Text>
                <Icon name="chevron-down" size={16} color={theme.inkTertiary} />
              </Pressable>
            ) : null}
          </View>
        </Card>
      )}
    </Screen>
  );
}
