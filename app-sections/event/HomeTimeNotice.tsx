import { format } from "date-fns";
import { useTranslation } from "react-i18next";

import { Text } from "@/design-system/ui";
import { differsFromHome, homeClock } from "@/features/calendar";

import { hereTimeText, homeTimeText } from "./homeTimeText";

interface HomeTimeNoticeProps {
  /** Der echte Zeitpunkt, nicht die getippte Uhrzeit. */
  startAt: Date;
  /** Welche Uhrzeit im Formular steht. Sie kommt im Satz zuerst. */
  reading: "here" | "home";
}

/**
 * Der Satz unter den Uhrzeiten: was die getippte Zeit am anderen Ort bedeutet.
 *
 * Er prüft selbst, ob die Uhr zu Hause anders geht, weil das am Tag des Termins
 * hängt: Tunis weicht nur im Sommer ab. Der Tag steht höchstens an der zweiten
 * Uhrzeit, der erste ist der im Formular.
 */
export function HomeTimeNotice({ startAt, reading }: HomeTimeNoticeProps) {
  const { t, i18n } = useTranslation();
  if (!differsFromHome(startAt)) return null;

  const lang = i18n.language.startsWith("de") ? "de" : "en";
  return (
    <Text variant="caption" tone="inkSecondary">
      {reading === "here"
        ? t("cal.zone.hereIsHome", {
            here: format(startAt, "HH:mm"),
            home: homeTimeText(startAt, lang),
          })
        : t("cal.zone.homeIsHere", {
            home: homeClock(startAt),
            here: hereTimeText(startAt, lang),
          })}
    </Text>
  );
}
