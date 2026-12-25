import { Link, Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { Button, Screen, Text } from "@/design-system/ui";

export default function NotFoundScreen() {
  const { t } = useTranslation();

  return (
    <>
      <Stack.Screen options={{ title: "404" }} />
      <Screen>
        <Text variant="hero">404</Text>
        <Text variant="body" tone="inkSecondary" className="mt-3">
          {t("notFound.title")}
        </Text>
        <Link href="/" asChild>
          <Button label={t("notFound.home")} className="mt-6" />
        </Link>
      </Screen>
    </>
  );
}
