import { Stack } from "expo-router";

import { useTheme } from "@/design-system/ThemeProvider";

export default function AuthLayout() {
  const { theme } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: "fade",
        // Die Auth-Screens zeichnen keinen eigenen Hintergrund; ohne diese Farbe
        // schiene das Grau des Navigators durch, im dunklen Design unter heller
        // Schrift. Die Login-Maske steht beim Kaltstart im gespeicherten Design.
        contentStyle: { backgroundColor: theme.bg },
      }}
    />
  );
}
