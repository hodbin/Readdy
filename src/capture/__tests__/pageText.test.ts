import { joinLines, splitSentences, toPageText } from '../pageText';

describe('joinLines', () => {
  it('makes one line of a block and mends words split by a hyphen', () => {
    expect(joinLines('She had been wait-\ning for an\n  hour.')).toBe(
      'She had been waiting for an hour.',
    );
  });

  it('writes joined letters out and parts two sentences set against each other', () => {
    expect(joinLines('a coarse classi\uFB01cation of the o\uFB03ce \uFB02oor')).toBe(
      'a coarse classification of the office floor',
    );
    expect(joinLines('Digital Multimedia Broadcasting.She was an editor.')).toBe(
      'Digital Multimedia Broadcasting. She was an editor.',
    );
    expect(joinLines('See www.example.com and e.g.Paris at 3.30 p.m.')).toBe(
      'See www.example.com and e.g.Paris at 3.30 p.m.',
    );
  });

  it('keeps a real hyphen', () => {
    expect(joinLines('a well-known writer')).toBe('a well-known writer');
    expect(joinLines('the Anglo-\nSaxon kings')).toBe('the Anglo- Saxon kings');
  });
});

describe('splitSentences', () => {
  it('splits after a full stop, question mark or exclamation mark', () => {
    expect(splitSentences('He stopped. Was it late? It was! Then he ran.')).toEqual([
      'He stopped.',
      'Was it late?',
      'It was!',
      'Then he ran.',
    ]);
  });

  it('keeps closing quotes with their sentence and opening quotes with the next', () => {
    expect(splitSentences('"Come in," she said. "It is cold." He nodded.')).toEqual([
      '"Come in," she said.',
      '"It is cold."',
      'He nodded.',
    ]);
  });

  it('does not split after an abbreviation, an initial or inside a number', () => {
    expect(
      splitSentences('It is shown in Fig. 1 and by Hall et al. in Sec. 2. See Eq. 3.'),
    ).toEqual(['It is shown in Fig. 1 and by Hall et al. in Sec. 2.', 'See Eq. 3.']);
    expect(splitSentences('Mr. Reeve met Dr. Hall at 3.30 p.m. on Monday.')).toEqual([
      'Mr. Reeve met Dr. Hall at 3.30 p.m. on Monday.',
    ]);
    expect(splitSentences('J. K. Hall wrote it. Nobody read it.')).toEqual([
      'J. K. Hall wrote it.',
      'Nobody read it.',
    ]);
  });

  it('keeps text without an end mark as one sentence', () => {
    expect(splitSentences('the last line of the page is cut')).toEqual([
      'the last line of the page is cut',
    ]);
    expect(splitSentences('   ')).toEqual([]);
  });
});

describe('toPageText', () => {
  it('turns blocks into paragraphs of sentences and drops page numbers', () => {
    expect(
      toPageText(['42', 'The door was\nopen. Nobody an-\nswered.', ' — ', 'Chapter Two']),
    ).toEqual([['The door was open.', 'Nobody answered.'], ['Chapter Two']]);
  });
});
