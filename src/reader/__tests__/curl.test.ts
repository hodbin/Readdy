import { pinchStep } from '../fontSize';
import { edgeFor, settleMs, tiltFor, turnsOver } from '../curl';

describe('page curl arithmetic', () => {
  it('keeps the edge under a finger that starts at the right side', () => {
    expect(edgeFor(1, 400, 400, 400)).toBe(400);
    expect(edgeFor(1, 400, 400, 250)).toBe(250);
    // From the middle of the page the edge moves faster than the finger.
    expect(edgeFor(1, 400, 200, 100)).toBe(200);
    expect(edgeFor(1, 400, 200, 900)).toBe(400);
  });

  it('brings the page before in from beyond the left side', () => {
    expect(edgeFor(-1, 400, 50, 50)).toBe(-400);
    expect(edgeFor(-1, 400, 50, 400)).toBeGreaterThan(200);
    expect(edgeFor(-1, 400, 50, 0)).toBe(-400);
  });

  it('leans the fold with the finger, within limits', () => {
    expect(tiltFor(1, 400, -200, 0)).toBeCloseTo(0);
    expect(tiltFor(1, 400, -200, -100)).toBeGreaterThan(0);
    expect(tiltFor(-1, 400, 200, -100)).toBeLessThan(0);
    expect(tiltFor(1, 400, -10, -900)).toBe(0.3);
  });

  it('turns the page after a long pull or a fling', () => {
    expect(turnsOver(1, 400, -150, 0)).toBe(true);
    expect(turnsOver(1, 400, -40, 0)).toBe(false);
    expect(turnsOver(1, 400, -40, -900)).toBe(true);
    expect(turnsOver(1, 400, -300, 900)).toBe(false);
    expect(turnsOver(-1, 400, 150, 0)).toBe(true);
    expect(turnsOver(-1, 400, 30, 800)).toBe(true);
  });

  it('settles faster from nearby', () => {
    expect(settleMs(400, 400, 400)).toBe(140);
    expect(settleMs(400, 400, -400)).toBe(440);
  });

  it('steps the type size with two fingers', () => {
    expect(pinchStep(1)).toBe(0);
    expect(pinchStep(1.1)).toBe(0);
    expect(pinchStep(1.2)).toBe(1);
    expect(pinchStep(0.8)).toBe(-1);
    expect(pinchStep(0)).toBe(0);
  });
});
