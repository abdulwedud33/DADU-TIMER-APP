import Feather from '@expo/vector-icons/Feather';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../constants/theme';
import { canLockApp } from '../services/appLock';
import { Brand } from './Brand';
import { Button, styles as ui } from './ui';

const TIPS = [
  { icon: 'plus', text: 'Set hours, minutes and seconds with − and +. Hold to go faster.' },
  { icon: 'play', text: 'Press Start, or pick a preset.' },
  ...(canLockApp
    ? ([
        { icon: 'lock', text: 'The phone then stays on the countdown until it ends.' },
        {
          icon: 'volume-2',
          text: 'To stop early, press volume up twice, then volume down. The app closes.',
        },
      ] as const)
    : ([
        { icon: 'smartphone', text: 'Tap the screen during a countdown to show the controls.' },
        { icon: 'pause', text: 'Pause and resume from there.' },
      ] as const)),
] as const;

/** Shown once, on first use. Can be reopened from Settings. */
export function IntroCard({ onDismiss }: { onDismiss: () => void }) {
  return (
    <View style={styles.overlay} accessibilityViewIsModal>
      <Brand />
      <View style={styles.tips}>
        {TIPS.map((tip) => (
          <View key={tip.icon} style={styles.tip}>
            <Feather name={tip.icon} size={18} color={COLORS.foreground} />
            <Text style={[ui.rowLabel, styles.tipText]}>{tip.text}</Text>
          </View>
        ))}
      </View>
      <Button label="Got it" onPress={onDismiss} />
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.97)',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 40,
  },
  tips: { gap: 24 },
  tip: { flexDirection: 'row', alignItems: 'flex-start', gap: 18 },
  tipText: { flex: 1, lineHeight: 23 },
});
