/**
 * Pages of a PDF of the user's own drawn as pictures, so that its figures
 * and tables can be shown as they are printed. The pictures stay on the
 * device, in the app's own folder, like the text they belong to.
 */
import { Directory, File, Paths } from 'expo-file-system';
import PdfThumbnail from 'react-native-pdf-thumbnail';

/** Wide enough for a figure of half a page to stay sharp on a phone. */
const PAGE_WIDTH_PX = 1800;

const folderOf = (name: string) => new Directory(Paths.document, 'figures', name);

/**
 * Draws the given pages (counted from 0) of the PDF at `pdfUri` and keeps
 * them. Returns the name of the folder they are in, or null when the pages
 * could not be drawn (an app built before this was added, a broken file):
 * the text is then simply shown without its figures. Never throws.
 */
export async function drawPages(pdfUri: string, pages: number[]): Promise<string | null> {
  if (pages.length === 0) return null;
  const name = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const folder = folderOf(name);
  try {
    folder.create({ intermediates: true, idempotent: true });
    for (const page of [...new Set(pages)]) {
      const drawn = await PdfThumbnail.generate(pdfUri, page, {
        maxWidth: PAGE_WIDTH_PX,
        quality: 85,
      });
      await new File(drawn.uri).move(new File(folder, `${page}.jpg`));
    }
    return name;
  } catch {
    deletePageImages(name);
    return null;
  }
}

/** Where the picture of a page is. */
export const pageImageUri = (folder: string, page: number): string =>
  new File(folderOf(folder), `${page}.jpg`).uri;

/** Removes the pictures of a text. Never throws. */
export function deletePageImages(folder: string): void {
  try {
    const directory = folderOf(folder);
    if (directory.exists) directory.delete();
  } catch {
    // Nothing to remove, or it cannot be removed: a few pictures stay behind.
  }
}
