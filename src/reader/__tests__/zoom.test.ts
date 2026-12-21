import { NO_ZOOM, clampZoom, doubleTap, pinch, type ZoomFrame } from '../zoom';

const frame: ZoomFrame = { width: 400, height: 200, areaWidth: 400, areaHeight: 800, maxScale: 6 };

describe('looking closely at a picture', () => {
  it('keeps a fitted picture in the middle', () => {
    expect(clampZoom({ scale: 1, x: 50, y: -70 }, frame)).toEqual({ scale: 1, x: 0, y: 0 });
  });

  it('lets an enlarged picture move only as far as its edge', () => {
    // Twice as large: 800 wide on a screen of 400, so 200 to either side; still lower than the screen.
    expect(clampZoom({ scale: 2, x: 500, y: 90 }, frame)).toEqual({ scale: 2, x: 200, y: 0 });
    expect(clampZoom({ scale: 2, x: -150, y: 0 }, frame)).toEqual({ scale: 2, x: -150, y: 0 });
  });

  it('never goes below the fitted size or above the limit', () => {
    expect(clampZoom({ scale: 0.4, x: 0, y: 0 }, frame).scale).toBe(1);
    expect(clampZoom({ scale: 40, x: 0, y: 0 }, frame).scale).toBe(6);
  });

  it('keeps the place between the fingers where it is', () => {
    // The fingers are 100 right of the middle and spread to three times the distance.
    const zoom = pinch(NO_ZOOM, { x: 100, y: 0 }, { x: 100, y: 0 }, 3, frame);
    expect(zoom.scale).toBe(3);
    // That place was 100 from the picture's middle; at three times it is 300 from it.
    expect(zoom.x + 100 * 3).toBeCloseTo(100);
  });

  it('moves the picture with the fingers while it is pinched', () => {
    const zoom = pinch({ scale: 2, x: 0, y: 0 }, { x: 0, y: 0 }, { x: 60, y: 0 }, 1, frame);
    expect(zoom).toEqual({ scale: 2, x: 60, y: 0 });
  });

  it('goes closer on a double tap and back on the next', () => {
    const close = doubleTap(NO_ZOOM, { x: 0, y: 0 }, frame);
    expect(close.scale).toBe(2.5);
    expect(doubleTap(close, { x: 0, y: 0 }, frame)).toEqual(NO_ZOOM);
  });
});
