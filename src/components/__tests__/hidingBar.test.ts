import { BAR_SHOWN, barAfterScroll, type BarState } from '../hidingBar';

const scroll = (ys: number[], height = 150): BarState =>
  ys.reduce((state, y) => barAfterScroll(state, y, height), BAR_SHOWN);

describe('barAfterScroll', () => {
  it('stays while the bar itself is still in reach', () => {
    expect(scroll([20, 80, 150]).hidden).toBe(false);
  });

  it('goes away when the user reads on', () => {
    expect(scroll([140, 160]).hidden).toBe(false);
    expect(scroll([100, 160, 200, 260]).hidden).toBe(true);
  });

  it('comes back after a little way up, not at a tremble', () => {
    expect(scroll([200, 400, 600, 590]).hidden).toBe(true);
    expect(scroll([200, 400, 600, 590, 580, 570]).hidden).toBe(false);
  });

  it('goes away again when the user turns down once more', () => {
    expect(scroll([200, 600, 560, 570, 580]).hidden).toBe(false);
    expect(scroll([200, 600, 560, 570, 590]).hidden).toBe(true);
  });

  it('is always there at the top of the list', () => {
    expect(scroll([200, 600, 900, 100]).hidden).toBe(false);
  });
});
