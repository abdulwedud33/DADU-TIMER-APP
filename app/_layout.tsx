import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { COLORS } from '../src/constants/theme';
import { TimerProvider } from '../src/context/TimerContext';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <TimerProvider>
        <View style={styles.root}>
          <StatusBar style="light" />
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
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
});
