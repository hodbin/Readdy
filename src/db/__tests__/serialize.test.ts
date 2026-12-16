import { createSerialQueue } from '../serialize';

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('createSerialQueue', () => {
  it('never runs two tasks at once and keeps their order', async () => {
    const queue = createSerialQueue();
    const events: string[] = [];
    const task = (name: string, ms: number) => async () => {
      events.push(`${name} start`);
      await pause(ms);
      events.push(`${name} end`);
      return name;
    };
    const results = await Promise.all([queue(task('a', 20)), queue(task('b', 1))]);
    expect(results).toEqual(['a', 'b']);
    expect(events).toEqual(['a start', 'a end', 'b start', 'b end']);
  });

  it('reports a failure to its caller and still runs the next task', async () => {
    const queue = createSerialQueue();
    const failing = queue(async () => {
      throw new Error('boom');
    });
    const next = queue(async () => 'ok');
    await expect(failing).rejects.toThrow('boom');
    await expect(next).resolves.toBe('ok');
  });
});
