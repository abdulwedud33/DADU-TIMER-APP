import { Stack, usePathname, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { COLORS } from '../src/constants/theme';
import { LibraryProvider } from '../src/context/LibraryContext';
import { TimerProvider, useTimer } from '../src/context/TimerContext';
import { listenForShortcuts } from '../src/services/quickAccess';

export { ErrorScreen as ErrorBoundary } from '../src/components/ErrorScreen';

// Keep the ZERO wordmark up until saved data is ready, then fade into the app
void SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ fade: true, duration: 300 });

function SplashGate() {
  const { isHydrated } = useTimer();

  useEffect(() => {
    if (isHydrated) SplashScreen.hide();
  }, [isHydrated]);

  return null;
}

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

/** Leaves room for the screen that started the countdown to open it by itself. */
const LOCK_REDIRECT_DELAY_MS = 500;

/** Brings a locked countdown back if a link or shortcut opened another screen. */
function LockGuard() {
  const router = useRouter();
  const pathname = usePathname();
  const { isLocked } = useTimer();

  useEffect(() => {
    if (!isLocked || pathname === '/countdown') return;
    const timeoutId = setTimeout(() => router.dismissTo('/countdown'), LOCK_REDIRECT_DELAY_MS);
    return () => clearTimeout(timeoutId);
  }, [isLocked, pathname, router]);

  return null;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <LibraryProvider>
        <TimerProvider>
          <View style={styles.root}>
            <StatusBar style="light" />
            <SplashGate />
            <ShortcutListener />
            <LockGuard />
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
