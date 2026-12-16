import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

/** A fresh, empty file in the cache directory, replacing one left by an earlier export. */
function cacheFile(name: string): File {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  return file;
}

/** Opens the system share sheet so the user picks where the file goes. */
async function share(file: File, mimeType: string, dialogTitle: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available');
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle });
}

export async function shareFile(
  name: string,
  content: string | Uint8Array,
  mimeType: string,
  dialogTitle: string,
): Promise<void> {
  const file = cacheFile(name);
  file.create();
  await file.write(content);
  await share(file, mimeType, dialogTitle);
}

/** Renders the page to a PDF on the device and shares it. */
export async function sharePdf(name: string, html: string, dialogTitle: string): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html });
  const target = cacheFile(name);
  await new File(uri).move(target);
  await share(target, 'application/pdf', dialogTitle);
}

/** Lets the user pick a file; returns its text, or null if they cancelled. */
export async function pickTextFile(): Promise<string | null> {
  // Any type: file managers label our .readdy files inconsistently.
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (result.canceled || result.assets.length === 0) return null;
  const copy = new File(result.assets[0].uri);
  try {
    return await copy.text();
  } finally {
    if (copy.exists) copy.delete();
  }
}
