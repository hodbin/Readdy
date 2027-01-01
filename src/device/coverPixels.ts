/**
 * A small copy of a kept cover picture as pixels, for working out its
 * colours. Skia (in the app for the page curl) decodes the picture and draws
 * it small; nothing leaves the device. Never throws.
 */
import { AlphaType, ColorType, Skia } from '@shopify/react-native-skia';
import { Directory, File, Paths } from 'expo-file-system';

const WIDTH = 24;
const HEIGHT = 36;

/** RGBA, four bytes a pixel; null when the picture could not be read. */
export async function readCoverPixels(name: string): Promise<Uint8Array | null> {
  try {
    const file = new File(new Directory(Paths.document, 'own-covers'), name);
    if (!file.exists) return null;
    const image = Skia.Image.MakeImageFromEncoded(Skia.Data.fromBytes(await file.bytes()));
    if (!image) return null;
    const surface = Skia.Surface.MakeOffscreen(WIDTH, HEIGHT);
    if (!surface) return null;
    surface
      .getCanvas()
      .drawImageRect(
        image,
        { x: 0, y: 0, width: image.width(), height: image.height() },
        { x: 0, y: 0, width: WIDTH, height: HEIGHT },
        Skia.Paint(),
      );
    surface.flush();
    const pixels = surface.makeImageSnapshot().readPixels(0, 0, {
      width: WIDTH,
      height: HEIGHT,
      colorType: ColorType.RGBA_8888,
      alphaType: AlphaType.Unpremul,
    });
    return pixels instanceof Uint8Array ? pixels : null;
  } catch {
    return null;
  }
}
