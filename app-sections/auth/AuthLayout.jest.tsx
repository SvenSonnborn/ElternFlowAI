import { Stack } from "expo-router";
import { renderRouter, screen } from "expo-router/testing-library";
import { StyleSheet, Text } from "react-native";

import AuthLayout from "@/app/(auth)/_layout";
import { themes } from "@/design-system";
import { ThemeProvider } from "@/design-system/ThemeProvider";
import { useThemeStore } from "@/design-system/themeStore";

/** Die erste deckende Hintergrundfarbe über dem Text — das, was hinter ihm zu sehen ist. */
function backgroundBehind(text: string): unknown {
  let node: ReturnType<typeof screen.getByText> | null = screen.getByText(text);
  while (node) {
    const style = StyleSheet.flatten(node.props.style) as { backgroundColor?: unknown } | undefined;
    const bg = style?.backgroundColor;
    if (bg !== undefined && bg !== "transparent") return bg;
    node = node.parent;
  }
  return undefined;
}

// Die Auth-Screens zeichnen keinen eigenen Hintergrund. Seit die Designwahl vor
// dem Login gilt, steht die Login-Maske beim Kaltstart im gespeicherten Design.
it.each(["light", "dark"] as const)(
  "die Auth-Screens stehen auf dem Hintergrund des Designs (%s)",
  async (themeName) => {
    useThemeStore.setState({ themeName });
    await renderRouter(
      {
        _layout: () => <Stack screenOptions={{ headerShown: false }} />,
        "(auth)/_layout": AuthLayout,
        "(auth)/login": () => <Text>Login-Inhalt</Text>,
      },
      { initialUrl: "/login", wrapper: ThemeProvider },
    );
    expect(backgroundBehind("Login-Inhalt")).toBe(themes[themeName].bg);
  },
);
