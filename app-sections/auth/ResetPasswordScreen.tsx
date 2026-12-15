import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Field, Icon, useScreenLock } from "@/app-sections/shared";
import { touchTarget } from "@/design-system";
import { useTheme } from "@/design-system/ThemeProvider";
import { Button, Text } from "@/design-system/ui";
import { useResetPassword } from "@/features/auth";

export function ResetPasswordScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const reset = useResetPassword();
  const lock = useScreenLock();
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const emailLooksValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  async function onSubmit() {
    if (!emailLooksValid || reset.isPending || !lock.tryLock()) return;
    try {
      await reset.mutateAsync({ email: email.trim() });
    } catch {
      /* enumeration-safe: ignore errors, always show success */
    }
    setSubmitted(true);
    lock.unlock();
  }

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 24 }} keyboardShouldPersistTaps="handled">
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel={t("action.back")}
          // 44er-Box um den Pfeil, bündig links. Die Ränder (-9 oben, 7 statt
          // 16 unten) lassen Pfeil und Titel dort, wo sie ohne Box standen.
          style={{
            width: touchTarget.min,
            height: touchTarget.min,
            justifyContent: "center",
            alignItems: "flex-start",
            marginTop: -9,
            marginBottom: 7,
          }}
        >
          <Icon name="chevron-left" size={24} color={theme.ink} />
        </Pressable>
        <Text variant="h2" tone="ink">
          {t("auth.reset.title")}
        </Text>
        <Text variant="body" tone="inkSecondary" style={{ marginTop: 8 }}>
          {t("auth.reset.sub")}
        </Text>
        <View style={{ marginTop: 24 }}>
          <Field
            label={t("auth.email")}
            iconName="mail"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            placeholder="name@example.com"
          />
        </View>
        <Button
          label={t("auth.reset.submit")}
          tone="primary"
          variant="solid"
          size="lg"
          block
          loading={reset.isPending}
          onPress={() => {
            void onSubmit();
          }}
          disabled={!emailLooksValid || reset.isPending}
          className="mt-6"
        />
        {submitted ? (
          <View
            className="mt-4 rounded-xl border border-primary bg-primary-soft p-3"
            accessibilityRole="alert"
          >
            <Text variant="body" tone="primaryStrong">
              {t("auth.reset.success")}
            </Text>
          </View>
        ) : null}
        <Pressable
          onPress={() => router.replace("/(auth)/login")}
          accessibilityRole="button"
          style={{
            marginTop: 24,
            alignSelf: "center",
            minHeight: touchTarget.min,
            justifyContent: "center",
          }}
        >
          <Text variant="caption" tone="primaryStrong">
            {t("auth.reset.backToLogin")}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
