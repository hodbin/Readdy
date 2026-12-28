import * as Clipboard from 'expo-clipboard';

/** Puts words on the phone's clipboard. Never throws; false when it could not. */
export async function copyText(text: string): Promise<boolean> {
  try {
    return await Clipboard.setStringAsync(text);
  } catch {
    return false;
  }
}
