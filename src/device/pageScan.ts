import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

export type ScanResult =
  | { kind: 'cancelled' }
  /** The user did not allow the camera. */
  | { kind: 'denied' }
  /** The recogniser is missing or not ready (its model is fetched on first use). */
  | { kind: 'failed' }
  /** The recognised blocks of text, top to bottom. */
  | { kind: 'text'; blocks: string[] };

/**
 * Takes (or picks) a photo of a book page and reads its text on the device.
 * The picture goes nowhere: it is handed to the phone's own text recogniser
 * and deleted as soon as the text is back. Never throws.
 */
export async function scanPage(from: 'camera' | 'library'): Promise<ScanResult> {
  let uri: string | null = null;
  try {
    if (from === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) return { kind: 'denied' };
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      // The crop screen lets the user keep only the paragraph they need.
      allowsEditing: true,
      quality: 1,
    };
    const picked =
      from === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    if (picked.canceled || picked.assets.length === 0) return { kind: 'cancelled' };
    uri = picked.assets[0].uri;
    // Loaded here, not at the top: the module has no web or test version.
    const recogniser =
      (await import('expo-text-extractor')) as typeof import('expo-text-extractor');
    if (!recogniser.isSupported) return { kind: 'failed' };
    return { kind: 'text', blocks: await recogniser.extractTextFromImage(uri) };
  } catch {
    return { kind: 'failed' };
  } finally {
    if (uri) {
      try {
        new File(uri).delete();
      } catch {
        // A leftover copy sits in the app's cache, which the system clears.
      }
    }
  }
}
