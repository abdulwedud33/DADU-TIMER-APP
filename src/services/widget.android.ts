import { requireOptionalNativeModule } from 'expo';
import type { SessionSpec } from '../types/timer';
import { sessionLabel } from '../utils/session';
import { formatTwoDigits, msToDuration } from '../utils/time';

export function updateLastTimerWidget(last: SessionSpec): void {
  // Expo Go doesn't include widgets, and importing the library there would throw
  if (!requireOptionalNativeModule('ExpoWidgets')) return;
  const { hours, minutes, seconds } = msToDuration(last.durationMs);
  void import('../widgets/LastTimerWidget')
    .then(({ default: widget }) =>
      widget.updateSnapshot({
        hours: formatTwoDigits(hours),
        minutes: formatTwoDigits(minutes),
        seconds: formatTwoDigits(seconds),
        label: last.repeat ? `${sessionLabel(last)} × ${last.repeat.count}` : sessionLabel(last),
      }),
    )
    .catch(() => {
      // A widget problem must never affect the timer
    });
}
