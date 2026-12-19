import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';

/** A file the user picked to read in the app; the copy made for reading is deleted at once. */
export type ImportedFile =
  | { kind: 'txt'; name: string; text: string }
  | { kind: 'annotated'; name: string; text: string }
  | { kind: 'epub' | 'docx' | 'pdf'; name: string; bytes: Uint8Array }
  | { kind: 'unsupported'; name: string };

/** Lets the user pick a .txt, .epub, .docx, .pdf or annotated .json file; null if they cancelled. */
export async function pickImportFile(): Promise<ImportedFile | null> {
  // Any type: file managers label .epub files inconsistently.
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (result.canceled || result.assets.length === 0) return null;
  const asset = result.assets[0];
  const name = asset.name ?? '';
  const copy = new File(asset.uri);
  try {
    const binary = /\.(epub|docx|pdf)$/i.exec(name)?.[1].toLowerCase();
    const kind = binary ?? (asset.mimeType === 'application/pdf' ? 'pdf' : undefined);
    if (kind === 'epub' || kind === 'docx' || kind === 'pdf') {
      return { kind, name, bytes: new Uint8Array(await copy.arrayBuffer()) };
    }
    if (/\.txt$/i.test(name) || asset.mimeType === 'text/plain') {
      return { kind: 'txt', name, text: await copy.text() };
    }
    // A text with its explanations, made for this app.
    if (/\.json$/i.test(name)) return { kind: 'annotated', name, text: await copy.text() };
    return { kind: 'unsupported', name };
  } finally {
    if (copy.exists) copy.delete();
  }
}
