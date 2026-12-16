import fs from 'fs';
import path from 'path';

import { buildReport, evaluate, selectedWords, type EvalItem } from '../evaluation';

const GAVE = `She | o
gave | (gave up: bıraktı)
it | onu
up | (gave up: bıraktı)
+ phrasal-verb | gave … up | bırakmak`;
const HOME = `Go | git
home | eve`;
const RUN = `% a comment
## a1
${GAVE}
## a2
${GAVE}
## a3
${GAVE}
## b1
${HOME}
## b2
${HOME}
## b3
${HOME}
`;
const items: EvalItem[] = [
  { id: 'a1', sentence: 'She gave it up.', select: 'gave … up', expect: 'unit', reference: 'x' },
  { id: 'a2', sentence: 'She gave it up.', select: 'gave', expect: 'word', unit: 'gave … up' },
  { id: 'a3', sentence: 'She gave it up.', select: 'She gave', expect: 'loose' },
  { id: 'b1', sentence: 'Go home.', select: 'Go home', expect: 'unit' },
  { id: 'b2', sentence: 'Go home.', select: 'home', expect: 'word', unit: 'go home' },
  { id: 'c', sentence: 'Not there.', select: 'Not', expect: 'word' },
  { id: 'b3', sentence: 'Go home now.', select: 'Go', expect: 'word' },
];

describe('evaluate', () => {
  const results = evaluate(items, RUN);

  it('passes what comes out as expected', () => {
    expect(results.slice(0, 3).map((result) => result.problems)).toEqual([[], [], []]);
    expect(results[0].output).toBe('bırakmak (phrasal-verb)');
    expect(results[1].output).toBe('(gave up: bıraktı) [gave … up: bırakmak]');
    expect(results[2].output).toBe('She: o; gave: (gave up: bıraktı)');
  });

  it('reports a missed unit, a missing sentence and an explanation that does not fit', () => {
    expect(results[3].problems).toEqual(['expected unit, got loose']);
    expect(results[4].problems).toEqual(['expected the unit "go home", got "none"']);
    expect(results[5].problems).toEqual(['sentence is not in the run']);
    expect(results[6].problems).toEqual(['has 2 explained words for 3 words']);
  });

  it('puts two runs side by side and marks what changed', () => {
    const previous = evaluate(items, RUN.replace('| bırakmak', '| terk etmek'));
    const report = buildReport({ name: '002', results }, { name: '001', results: previous });
    expect(report).toContain('Expected outcome in 3 of 7 items (run 001: 3).');
    expect(report).toContain(
      '| terk etmek (phrasal-verb) | bırakmak (phrasal-verb) | yes | changed |',
    );
    expect(buildReport({ name: '001', results }, null)).not.toContain('Changed');
  });
});

describe('the evaluation set', () => {
  const dir = path.join(__dirname, '../../../eval');
  const set = JSON.parse(fs.readFileSync(path.join(dir, 'items.json'), 'utf8')) as EvalItem[];

  it('has at least 50 items with unique ids whose selections are in their sentences', () => {
    expect(set.length).toBeGreaterThanOrEqual(50);
    expect(new Set(set.map((item) => item.id)).size).toBe(set.length);
    for (const item of set) {
      expect(selectedWords(item.sentence, item.select)).not.toBeNull();
      if (item.unit) expect(selectedWords(item.sentence, item.unit)).not.toBeNull();
    }
  });

  it('covers split phrasal verbs, parts of units and words that are no unit', () => {
    expect(set.filter((item) => item.select.includes('…')).length).toBeGreaterThanOrEqual(6);
    expect(set.filter((item) => item.expect === 'part').length).toBeGreaterThanOrEqual(5);
    expect(set.filter((item) => item.expect === 'loose').length).toBeGreaterThanOrEqual(5);
  });

  it('every stored run can be evaluated; a fault in a run is a result, not an error', () => {
    for (const name of fs.readdirSync(path.join(dir, 'runs'))) {
      const run = fs.readFileSync(path.join(dir, 'runs', name), 'utf8');
      for (const result of evaluate(set, run)) {
        if (result.output === null) expect(result.problems).not.toEqual([]);
      }
    }
  });
});
