/**
 * The figures and tables of a PDF of the user's own drawn as pictures, so
 * that they can be shown as they are printed. The pictures stay on the
 * device, in the app's own folder, like the text they belong to.
 *
 * They are drawn by the app's own small Android module (`modules/readdy-pdf`,
 * Android's PdfRenderer): each figure straight at the width asked for. The
 * package used before drew a whole page at no more than its size in points
 * (about 600 px across), which is why figures looked blurred.
 */
import { requireOptionalNativeModule } from 'expo';
import { Directory, File, Paths } from 'expo-file-system';

interface ReaddyPdf {
  drawRegion(
    uri: string,
    page: number,
    left: number,
    top: number,
    right: number,
    bottom: number,
    widthPx: number,
  ): Promise<string>;
}

const native = requireOptionalNativeModule<ReaddyPdf>('ReaddyPdf');

/** Wide enough to stay sharp when a figure is opened and pinched to several times its size. */
const FIGURE_WIDTH_PX = 2400;

const folderOf = (name: string) => new Directory(Paths.document, 'figures', name);

/** A part of a page: the page counted from 0, the box as shares of the page. */
export interface PagePart {
  page: number;
  box: [number, number, number, number];
}

/**
 * Draws the given parts of the PDF at `pdfUri` and keeps them, one picture
 * each, in their order. Returns the name of the folder they are in, or null
 * when they could not be drawn (no Android module in this build, a broken
 * file): the text is then simply shown without its figures. Never throws.
 */
export async function drawFigures(pdfUri: string, parts: PagePart[]): Promise<string | null> {
  if (parts.length === 0 || !native) return null;
  const name = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const folder = folderOf(name);
  try {
    folder.create({ intermediates: true, idempotent: true });
    for (let index = 0; index < parts.length; index++) {
      const { page, box } = parts[index];
      const drawn = await native.drawRegion(
        pdfUri,
        page,
        box[0],
        box[1],
        box[2],
        box[3],
        FIGURE_WIDTH_PX,
      );
      await new File(drawn).move(new File(folder, `f${index}.jpg`));
    }
    return name;
  } catch {
    deletePageImages(name);
    return null;
  }
}

/** Where the picture of figure `index` is. */
export const figureImageUri = (folder: string, index: number): string =>
  new File(folderOf(folder), `f${index}.jpg`).uri;

/** Where the picture of a whole page is: texts saved before figures had pictures of their own. */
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
