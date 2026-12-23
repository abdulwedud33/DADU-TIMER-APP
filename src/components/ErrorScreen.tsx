import type { ErrorBoundaryProps } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Button, styles as ui } from './ui';

/** Shown instead of a blank screen if something unexpected breaks. */
export function ErrorScreen({ retry }: ErrorBoundaryProps) {
  return (
    <View style={[ui.screen, styles.center]}>
      <Text style={ui.rowLabel}>Something went wrong</Text>
      <Text style={[ui.rowHint, styles.body]}>
        Your presets, history and any running timer are saved.
      </Text>
      <Button label="Try again" onPress={() => void retry()} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { justifyContent: 'center', paddingHorizontal: 32, gap: 12 },
  body: { textAlign: 'center', marginBottom: 16 },
});
