import { useFonts } from "expo-font";
import { DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import "react-native-reanimated";
import { Theme } from "@/constants/theme";
import { hydrateRuntimeConfig } from "@/lib/config";

export { ErrorBoundary } from "expo-router";

export const unstable_settings = {
  anchor: "(tabs)",
};

SplashScreen.preventAutoHideAsync();

const WearCheckLightTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: Theme.bg,
    card: Theme.surface,
    text: Theme.ink,
    border: Theme.border,
    primary: Theme.ink,
  },
};

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require("../assets/fonts/SpaceMono-Regular.ttf"),
  });
  const [configReady, setConfigReady] = useState(false);

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    let active = true;
    hydrateRuntimeConfig().finally(() => {
      if (active) setConfigReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (loaded && configReady) {
      SplashScreen.hideAsync();
    }
  }, [loaded, configReady]);

  if (!loaded || !configReady) {
    return null;
  }

  return (
    <ThemeProvider value={WearCheckLightTheme}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: Theme.bg },
          headerTintColor: Theme.ink,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: Theme.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="result/[id]"
          options={{
            title: "WearCheck Studio",
            headerBackTitle: "Back",
          }}
        />
      </Stack>
    </ThemeProvider>
  );
}
