/** The browser preview has no Skia: a cover picture's colours are not worked out there. */
export async function readCoverPixels(_name: string): Promise<Uint8Array | null> {
  return null;
}
