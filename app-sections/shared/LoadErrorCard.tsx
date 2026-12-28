import { useTranslation } from "react-i18next";

import { Button, Card, Text } from "@/design-system/ui";

/**
 * Die Karte für einen Abschnitt, dessen erstes Laden gescheitert ist.
 *
 * Während des erneuten Versuchs `disabled` statt `loading`: Beschriftung und
 * Breite des Knopfs bleiben. Ohne Ansage für Screenreader, siehe docs/TODO.md.
 */
export function LoadErrorCard({
  message,
  retrying,
  onRetry,
}: {
  message: string;
  retrying: boolean;
  onRetry: () => void;
}) {
  const { t } = useTranslation();

  return (
    <Card className="items-start gap-2">
      <Text variant="bodyEmph">{message}</Text>
      {/* Default-Größe (h-11): `sm` fiele unter das 44×44-Ziel. */}
      <Button label={t("action.retry")} variant="soft" disabled={retrying} onPress={onRetry} />
    </Card>
  );
}
