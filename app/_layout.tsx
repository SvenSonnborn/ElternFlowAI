import "@/global.css";
import "@/features/i18n";
import "@/features/supabase/webCrypto";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useMemo } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { InviteLinkHost } from "@/app-sections/auth/InviteLinkHost";
import { useClearOnAccountChange } from "@/app-sections/auth/useClearOnAccountChange";
import { ScopeSheetHost } from "@/app-sections/event/ScopeSheetHost";
import { ConflictDialogHost, ToastProvider } from "@/app-sections/shared";
import { useAppFonts } from "@/design-system/fonts";
import { ThemedStatusBar, ThemeProvider, useTheme } from "@/design-system/ThemeProvider";
import { AuthGate, initDeepLinkHandler, useInitSession } from "@/features/auth";
import { useFamilyRealtime } from "@/features/realtime";
import { useHydrateDevicePreferences } from "@/features/settings";
import { useFlushPendingDeletes } from "@/features/shared";

// Auf Modul-Ebene, damit es vor dem ersten Render von expo-routers `Content`
// läuft — sonst versteckt expo-router den nativen Splash selbst, bevor Design
// und Sprache des Geräts gelesen sind. Freigegeben wird er von
// `useHydrateDevicePreferences` in `RootLayout`.
void SplashScreen.preventAutoHideAsync();

function ThemedStack() {
  const { theme, themeName } = useTheme();
  // Vor `useInitSession`, damit das Abo schon vor dem ersten Sitzungswechsel steht.
  useClearOnAccountChange();
  useInitSession();
  useEffect(() => initDeepLinkHandler(), []);
  // Offene Undo-Fenster schließen, wenn die App in den Hintergrund geht.
  useFlushPendingDeletes();
  // Der eine Familien-Kanal. Steht bewusst hier und nicht in `useFamilyEvents`
  // (drei Aufrufer, zwei dauerhaft gemountet) und nicht unter `<AuthGate>`:
  // Der Gate rendert beim Kaltstart und bei einem Redirect ohne Sitzung Splash
  // bzw. `<Redirect>` statt seiner Kinder — ein Abo darunter stünde dann noch
  // nicht oder wäre mit den Kindern wieder abgebaut — siehe ADR-030, ADR-040.
  useFamilyRealtime();
  return (
    <AuthGate>
      {/* Über dem Navigator, damit ein Toast den Screenwechsel überlebt, der
          ihn ausgelöst hat. */}
      <ToastProvider>
        {/* Auf iOS fragt der Root-View-Controller über react-native-screens den
            obersten Screen nach dem Statusleisten-Stil; `ThemedStatusBar`
            (expo-status-bar) kommt dort nicht mehr an. Ohne diese Option folgt
            die Leiste dem System statt dem App-Theme. Gilt auch für Screens
            verschachtelter Navigatoren, solange sie keinen eigenen Stil setzen. */}
        <Stack
          screenOptions={{
            headerShown: false,
            statusBarStyle: themeName === "dark" ? "light" : "dark",
          }}
        >
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(onboarding)" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="recipe/[id]"
            options={{ presentation: "modal", headerShown: false }}
          />
          <Stack.Screen
            name="event/[id]"
            options={{
              presentation: "formSheet",
              headerShown: false,
              gestureEnabled: true,
              sheetAllowedDetents: [0.72],
              sheetCornerRadius: 26,
              sheetGrabberVisible: true,
              sheetExpandsWhenScrolledToEdge: false,
              contentStyle: { flex: 1, backgroundColor: theme.card },
            }}
          />
          <Stack.Screen
            name="event/edit/[id]"
            options={{
              presentation: "formSheet",
              headerShown: false,
              gestureEnabled: true,
              sheetAllowedDetents: [0.85],
              sheetCornerRadius: 26,
              sheetGrabberVisible: true,
              sheetExpandsWhenScrolledToEdge: false,
              contentStyle: { flex: 1, backgroundColor: theme.card },
            }}
          />
          <Stack.Screen
            name="event/new"
            options={{
              presentation: "formSheet",
              headerShown: false,
              gestureEnabled: true,
              sheetAllowedDetents: [0.9],
              sheetCornerRadius: 26,
              sheetGrabberVisible: true,
              sheetExpandsWhenScrolledToEdge: false,
              contentStyle: { flex: 1, backgroundColor: theme.card },
            }}
          />
          <Stack.Screen
            name="meal/pick"
            options={{
              presentation: "formSheet",
              headerShown: false,
              gestureEnabled: true,
              sheetAllowedDetents: [0.9],
              sheetCornerRadius: 26,
              sheetGrabberVisible: true,
              sheetExpandsWhenScrolledToEdge: false,
              contentStyle: { flex: 1, backgroundColor: theme.card },
            }}
          />
          <Stack.Screen
            name="meal/schedule"
            options={{
              presentation: "formSheet",
              headerShown: false,
              gestureEnabled: true,
              sheetAllowedDetents: [0.9],
              sheetCornerRadius: 26,
              sheetGrabberVisible: true,
              sheetExpandsWhenScrolledToEdge: false,
              contentStyle: { flex: 1, backgroundColor: theme.card },
            }}
          />
          <Stack.Screen
            name="task/new"
            options={{
              presentation: "formSheet",
              headerShown: false,
              gestureEnabled: true,
              sheetAllowedDetents: [0.9],
              sheetCornerRadius: 26,
              sheetGrabberVisible: true,
              sheetExpandsWhenScrolledToEdge: false,
              contentStyle: { flex: 1, backgroundColor: theme.card },
            }}
          />
          <Stack.Screen
            name="task/edit/[id]"
            options={{
              presentation: "formSheet",
              headerShown: false,
              gestureEnabled: true,
              sheetAllowedDetents: [0.85],
              sheetCornerRadius: 26,
              sheetGrabberVisible: true,
              sheetExpandsWhenScrolledToEdge: false,
              contentStyle: { flex: 1, backgroundColor: theme.card },
            }}
          />
          <Stack.Screen name="child/[id]" options={{ presentation: "card", headerShown: false }} />
          <Stack.Screen name="child/new" options={{ presentation: "card", headerShown: false }} />
          <Stack.Screen
            name="settings"
            options={{
              presentation: "formSheet",
              headerShown: false,
              gestureEnabled: true,
              sheetAllowedDetents: [0.82],
              sheetCornerRadius: 26,
              sheetGrabberVisible: true,
              sheetExpandsWhenScrolledToEdge: false,
              contentStyle: { flex: 1, backgroundColor: theme.bg },
            }}
          />
          <Stack.Screen
            name="debug/realtime"
            options={{ presentation: "card", headerShown: false }}
          />
          <Stack.Screen name="+not-found" options={{ presentation: "modal" }} />
        </Stack>
        {/* Neben den Toasts und aus demselben Grund: Der Dialog überlebt den
            Screenwechsel, der ihn ausgelöst hat. */}
        <ConflictDialogHost />
        {/* Unter dem Gate, weil er den gemounteten Navigator braucht; dass der
            Gate ihn beim Abmelden mit abbaut, ist gewollt (s. `InviteLinkHost`). */}
        <InviteLinkHost />
        {/* Ohne ihn löst `pickScope` auf Web und Android nie auf. */}
        <ScopeSheetHost />
      </ToastProvider>
    </AuthGate>
  );
}

export default function RootLayout() {
  useAppFonts();
  useHydrateDevicePreferences();
  const queryClient = useMemo(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: 1, staleTime: 30_000 },
        },
      }),
    [],
  );

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <ThemedStatusBar />
            <ThemedStack />
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
