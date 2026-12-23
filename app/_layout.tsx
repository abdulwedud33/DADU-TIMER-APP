import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { COLORS } from '../src/constants/theme';
import { LibraryProvider } from '../src/context/LibraryContext';
import { TimerProvider, useTimer } from '../src/context/TimerContext';
import { listenForShortcuts } from '../src/services/quickAccess';

export { ErrorBoundary } from 'expo-router';

/** Opens app-icon shortcuts once saved data is loaded. */
function ShortcutListener() {
  const router = useRouter();
  const { isHydrated } = useTimer();

  useEffect(() => {
    if (!isHydrated) return;
    return listenForShortcuts((href) => router.navigate(href as '/start'));
  }, [isHydrated, router]);

  return null;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <LibraryProvider>
        <TimerProvider>
          <View style={styles.root}>
            <StatusBar style="light" />
            <ShortcutListener />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: COLORS.background },
                animation: 'fade',
                animationDuration: 220,
              }}
            >
              <Stack.Screen name="index" />
              <Stack.Screen
                name="countdown"
                options={{
                  gestureEnabled: false,
                  animation: 'fade',
                  animationDuration: 260,
                }}
              />
              <Stack.Screen
                name="settings"
                options={{
                  animation: 'fade',
                  animationDuration: 200,
                }}
              />
            </Stack>
          </View>
        </TimerProvider>
      </LibraryProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
});
