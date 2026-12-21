import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';

/**
 * A file the user picked to read in the app; the copy made for reading is
 * deleted at once. Only the copy of a PDF stays, at `uri`, until
 * `discardImportCopy`: its pages may still have to be drawn for the figures.
 */
export type ImportedFile =
  | { kind: 'txt'; name: string; text: string }
  | { kind: 'annotated'; name: string; text: string }
  | { kind: 'epub' | 'docx'; name: string; bytes: Uint8Array }
  | { kind: 'pdf'; name: string; bytes: Uint8Array; uri: string }
  | { kind: 'unsupported'; name: string };

/** Deletes the copy of a picked PDF. Never throws. */
export function discardImportCopy(uri: string): void {
  try {
    const copy = new File(uri);
    if (copy.exists) copy.delete();
  } catch {
    // It is in the cache folder: the phone clears it sooner or later.
  }
}

/** Lets the user pick a .txt, .epub, .docx, .pdf or annotated .json file; null if they cancelled. */
export async function pickImportFile(): Promise<ImportedFile | null> {
  // Any type: file managers label .epub files inconsistently.
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (result.canceled || result.assets.length === 0) return null;
  const asset = result.assets[0];
  const name = asset.name ?? '';
  const copy = new File(asset.uri);
  let keep = false;
  try {
    const binary = /\.(epub|docx|pdf)$/i.exec(name)?.[1].toLowerCase();
    const kind = binary ?? (asset.mimeType === 'application/pdf' ? 'pdf' : undefined);
    if (kind === 'pdf') {
      const bytes = new Uint8Array(await copy.arrayBuffer());
      keep = true;
      return { kind, name, bytes, uri: asset.uri };
    }
    if (kind === 'epub' || kind === 'docx') {
      return { kind, name, bytes: new Uint8Array(await copy.arrayBuffer()) };
    }
    if (/\.txt$/i.test(name) || asset.mimeType === 'text/plain') {
      return { kind: 'txt', name, text: await copy.text() };
    }
    // A text with its explanations, made for this app.
    if (/\.json$/i.test(name)) return { kind: 'annotated', name, text: await copy.text() };
    return { kind: 'unsupported', name };
  } finally {
    if (!keep && copy.exists) copy.delete();
  }
}
