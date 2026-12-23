import { Image, StyleSheet, Text, View } from 'react-native';
import { COLORS, FONT_FAMILY } from '../constants/theme';

const WORDMARK_ASPECT = 380 / 100;

/** The ZERO wordmark and tagline. Never shown on the setup or countdown screens. */
export function Brand({ width = 120 }: { width?: number }) {
  return (
    <View style={styles.brand} accessible accessibilityLabel="ZERO. Time. Without distraction.">
      <Image
        source={require('../../assets/wordmark.png')}
        style={{ width, height: width / WORDMARK_ASPECT }}
        resizeMode="contain"
      />
      <Text style={styles.tagline} allowFontScaling={false}>
        TIME. WITHOUT DISTRACTION.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: 'center', gap: 16 },
  tagline: {
    color: COLORS.muted,
    fontFamily: FONT_FAMILY,
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 2.4,
  },
});
