import * as Updates from 'expo-updates';
import { DevSettings, Platform } from 'react-native';

/**
 * Starts the app's JavaScript again, for a choice that is read once at start
 * (the language words are explained in). Returns false when it could not:
 * the caller then tells the user to close and open the app. Never throws.
 */
export async function restartApp(): Promise<boolean> {
  try {
    if (Platform.OS === 'web') {
      globalThis.location?.reload();
      return true;
    }
    if (__DEV__) {
      DevSettings.reload();
      return true;
    }
    await Updates.reloadAsync();
    return true;
  } catch {
    return false;
  }
}
