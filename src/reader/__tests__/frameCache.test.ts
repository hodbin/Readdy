import {
  emptyFrameCache,
  frameOf,
  KEPT_TEXTS,
  noteFrame,
  parseFrames,
  serializeFrames,
} from '../frameCache';

const frame = { viewport: 700, bar: 72, width: 360, top: 96, tail: 180 };

describe('frameCache', () => {
  it('knows nothing of a text never opened, but the screen once any text was', () => {
    const cache = emptyFrameCache();
    expect(frameOf(cache, 'a', 's', 's:0')).toEqual({
      viewport: 0,
      bar: 0,
      width: 0,
      top: 0,
      tail: 0,
    });
    expect(noteFrame(cache, 'a', 's', 's:0', frame)).toBe(true);
    expect(frameOf(cache, 'a', 's', 's:0')).toEqual(frame);
    expect(frameOf(cache, 'b', 's', 's:0')).toEqual({ ...frame, top: 0, tail: 0 });
  });

  it('does not use a text’s numbers for another screen or state', () => {
    const cache = emptyFrameCache();
    noteFrame(cache, 'a', 's', 's:0', frame);
    expect(frameOf(cache, 'a', 's', 's:1')).toEqual({ ...frame, top: 0, tail: 0 });
    expect(frameOf(cache, 'a', 't', 't:0').viewport).toBe(0);
  });

  it('is dirty only when something new was measured', () => {
    const cache = emptyFrameCache();
    noteFrame(cache, 'a', 's', 's:0', frame);
    cache.dirty = false;
    expect(noteFrame(cache, 'a', 's', 's:0', { ...frame, tail: 180.2 })).toBe(false);
    expect(cache.dirty).toBe(false);
    expect(noteFrame(cache, 'a', 's', 's:0', { ...frame, tail: 240 })).toBe(true);
    expect(cache.dirty).toBe(true);
  });

  it('keeps the texts opened last', () => {
    const cache = emptyFrameCache();
    for (let n = 0; n < KEPT_TEXTS + 5; n++) noteFrame(cache, `t${n}`, 's', 's:0', frame);
    noteFrame(cache, 't10', 's', 's:0', frame);
    expect(cache.order).toHaveLength(KEPT_TEXTS);
    expect(cache.texts.t4).toBeUndefined();
    expect(cache.order[cache.order.length - 1]).toBe('t10');
    expect(Object.keys(cache.texts)).toHaveLength(KEPT_TEXTS);
  });

  it('survives being written and read, and a broken copy', () => {
    const cache = emptyFrameCache();
    noteFrame(cache, 'a', 's', 's:0', frame);
    const again = parseFrames(serializeFrames(cache));
    expect(frameOf(again, 'a', 's', 's:0')).toEqual(frame);
    expect(again.dirty).toBe(false);
    expect(parseFrames('{"shared":3').order).toEqual([]);
    expect(parseFrames('{"order":["x"],"texts":{"x":{"key":1}}}').order).toEqual([]);
  });
});
