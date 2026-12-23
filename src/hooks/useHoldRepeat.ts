import { useCallback, useEffect, useRef } from 'react';
import { triggerSelectionHaptic } from '../services/haptics';

const HOLD_DELAY_MS = 380;
const HOLD_REPEAT_MS = 85;

/**
 * Press handlers for − / + buttons: one step per tap, repeating while held.
 * Screen readers only send onPress, without onPressIn, so that steps too.
 */
export function useHoldRepeat(
  onStep: (delta: number) => void,
  canStep: (delta: number) => boolean,
) {
  const latestRef = useRef({ onStep, canStep });
  const delayRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const steppedRef = useRef(false);

  useEffect(() => {
    latestRef.current = { onStep, canStep };
  });

  const stop = useCallback(() => {
    if (delayRef.current) clearTimeout(delayRef.current);
    if (repeatRef.current) clearInterval(repeatRef.current);
    delayRef.current = null;
    repeatRef.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const step = useCallback(
    (delta: number) => {
      if (!latestRef.current.canStep(delta)) {
        stop();
        return;
      }
      triggerSelectionHaptic();
      latestRef.current.onStep(delta);
    },
    [stop],
  );

  return useCallback(
    (delta: number) => ({
      onPressIn: () => {
        stop();
        steppedRef.current = true;
        step(delta);
        delayRef.current = setTimeout(() => {
          repeatRef.current = setInterval(() => step(delta), HOLD_REPEAT_MS);
        }, HOLD_DELAY_MS);
      },
      onPressOut: stop,
      onPress: () => {
        if (!steppedRef.current) step(delta);
        steppedRef.current = false;
      },
    }),
    [step, stop],
  );
}
