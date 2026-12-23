import { Column, Text } from '@expo/ui/jetpack-compose';
import { background, fillMaxSize, openURL, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

interface LastTimerWidgetProps {
  hours: string;
  minutes: string;
  seconds: string;
  label: string;
}

/**
 * Shows the last-used timer; a tap opens the app and starts it. It doesn't count
 * down live: Android limits how often widgets may refresh.
 * Everything used here must be declared inside the function (see 'widget' docs).
 */
const LastTimerWidget = (props: LastTimerWidgetProps) => {
  'widget';
  const digits = { fontSize: 30 };
  return (
    <Column
      horizontalAlignment="center"
      verticalArrangement="center"
      modifiers={[
        fillMaxSize(),
        background('#000000'),
        paddingAll(8),
        openURL('dadutimer://start?last=1'),
      ]}
    >
      <Text color="#FFFFFF" style={digits}>{props.hours}</Text>
      <Text color="#FFFFFF" style={digits}>{props.minutes}</Text>
      <Text color="#FFFFFF" style={digits}>{props.seconds}</Text>
      <Text color="#8A8A8A" style={{ fontSize: 12 }} maxLines={1}>
        {props.label}
      </Text>
    </Column>
  );
};

export default createWidget('LastTimerWidget', LastTimerWidget, {
  hours: '00',
  minutes: '25',
  seconds: '00',
  label: 'Tap to start',
});
