import { Link, router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Field, useScreenLock } from "@/app-sections/shared";
import { touchTarget } from "@/design-system";
import { Button, Text } from "@/design-system/ui";
import { mapAuthError, useSessionStore, useSignIn } from "@/features/auth";

export function LoginScreen() {
  const { t } = useTranslation();
  const signIn = useSignIn();
  const lock = useScreenLock();
  const emailConfirmed = useSessionStore((s) => s.emailConfirmed);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const errorKey = signIn.error ? mapAuthError(signIn.error) : null;
  const wrongCredentials = errorKey === "auth.error.invalidCredentials";
  const canSubmit = email.trim().length > 0 && password.length > 0 && !signIn.isPending;

  async function onSubmit() {
    if (!canSubmit || !lock.tryLock()) return;
    try {
      await signIn.mutateAsync({ email: email.trim(), password });
      // AuthGate routes based on parent presence.
    } catch {
      // error rendered via signIn.error → errorKey
      // Beim nächsten Versuch ist `signIn.error` wieder null; der Hinweis spränge zurück.
      useSessionStore.setState({ emailConfirmed: false });
      lock.unlock();
    }
  }

  return (
    // testID: Daran erkennt der Startcheck (.maestro/startcheck.yaml), dass die App gestartet ist.
    <SafeAreaView testID="login-screen" style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, padding: 24, justifyContent: "center" }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ alignItems: "center", marginBottom: 32 }}>
          <Text variant="h1" tone="ink">
            {t("app.name")}
          </Text>
          <Text variant="body" tone="inkSecondary" style={{ marginTop: 8, textAlign: "center" }}>
            {t("auth.tagline")}
          </Text>
        </View>

        {errorKey ? (
          <View
            className="mb-4 rounded-xl border border-danger bg-danger-soft p-3"
            accessibilityRole="alert"
          >
            {wrongCredentials ? (
              <Text variant="bodyEmph" tone="danger">
                {t("auth.error.title")}
              </Text>
            ) : null}
            <Text variant="body" tone="danger">
              {t(wrongCredentials ? "auth.error.help" : errorKey)}
            </Text>
          </View>
        ) : emailConfirmed ? (
          <View
            className="mb-4 rounded-xl border border-primary bg-primary-soft p-3"
            accessibilityRole="alert"
          >
            <Text variant="body" tone="primaryStrong">
              {t("auth.emailConfirmed")}
            </Text>
          </View>
        ) : null}

        <View style={{ gap: 16 }}>
          <Field
            label={t("auth.email")}
            testID="login-email"
            iconName="mail"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            placeholder="name@example.com"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
          />
          <Field
            label={t("auth.password")}
            testID="login-password"
            iconName="lock"
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="current-password"
            textContentType="password"
          />
        </View>

        <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
          <Link href={"/(auth)/reset-password"} asChild>
            <Pressable style={{ minHeight: touchTarget.min, justifyContent: "center" }}>
              <Text variant="caption" tone="primaryStrong">
                {t("auth.forgot")}
              </Text>
            </Pressable>
          </Link>
        </View>

        <Button
          testID="login-submit"
          label={signIn.isPending ? "…" : t("auth.signIn")}
          tone="primary"
          variant="solid"
          size="lg"
          block
          loading={signIn.isPending}
          onPress={() => {
            void onSubmit();
          }}
          disabled={!canSubmit}
          className="mt-6"
        />

        <View className="my-6 flex-row items-center gap-3">
          <View className="h-px flex-1 bg-line" />
          <Text variant="caption" tone="inkTertiary">
            {t("auth.or")}
          </Text>
          <View className="h-px flex-1 bg-line" />
        </View>

        <View style={{ gap: 12 }}>
          <Button
            label={`${t("auth.google")} (${t("auth.soon")})`}
            tone="neutral"
            variant="soft"
            size="lg"
            block
            disabled
          />
          <Button
            label={`${t("auth.apple")} (${t("auth.soon")})`}
            tone="neutral"
            variant="soft"
            size="lg"
            block
            disabled
          />
        </View>

        <Pressable
          onPress={() => router.push("/(auth)/register")}
          accessibilityRole="button"
          style={{
            flexDirection: "row",
            justifyContent: "center",
            alignItems: "center",
            marginTop: 24,
            gap: 4,
            minHeight: touchTarget.min,
          }}
        >
          <Text variant="body" tone="inkSecondary">
            {t("auth.newHere")}
          </Text>
          <Text variant="bodyEmph" tone="primaryStrong">
            {t("auth.signUp")}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
