import * as Updates from 'expo-updates';
import { useEffect } from 'react';

/**
 * In test builds, fetches a newer JavaScript bundle at launch and restarts
 * into it, so code changes arrive without reinstalling the APK. Does nothing
 * in development or when the build has no update server configured.
 */
export function useAutoUpdate(): void {
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;
    let cancelled = false;
    (async () => {
      try {
        const check = await Updates.checkForUpdateAsync();
        if (!check.isAvailable || cancelled) return;
        await Updates.fetchUpdateAsync();
        if (!cancelled) await Updates.reloadAsync();
      } catch {
        // Offline or server unreachable: keep running the installed version.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
}
