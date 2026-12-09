import { useCallback, useEffect, useRef, useState } from 'react';

const DEFAULT_IDLE_MS = 15 * 60 * 1000; // 15 minutes

/**
 * Spark-plan bandwidth saver:
 * Automatically pauses Firestore real-time listeners when the browser tab goes to background
 * or after extended spectator inactivity, and provides a one-tap resume callback.
 */
export function useVisibilityPause(idleMs = DEFAULT_IDLE_MS) {
  const [isVisible, setIsVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible'
  );
  const [isIdlePaused, setIsIdlePaused] = useState(false);
  const timerRef = useRef<number | null>(null);

  const resetIdleTimer = useCallback(() => {
    setIsIdlePaused(false);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setIsIdlePaused(true);
    }, idleMs);
  }, [idleMs]);

  useEffect(() => {
    const onVisibility = () => {
      const visible = document.visibilityState === 'visible';
      setIsVisible(visible);
      if (visible) {
        resetIdleTimer();
      }
    };

    resetIdleTimer();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, [resetIdleTimer]);

  const resume = useCallback(() => {
    setIsVisible(document.visibilityState === 'visible');
    resetIdleTimer();
  }, [resetIdleTimer]);

  return {
    isActive: isVisible && !isIdlePaused,
    isIdlePaused,
    resume,
  };
}
