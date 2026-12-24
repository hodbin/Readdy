# Writing an in-app text (version 3)

A text retells something real in our own words, for adults whose English is
B1 to C2. The facts come from sources that were opened and read; the wording
never does.

## Before writing

1. Open at least two independent sources for the topic (an encyclopedia
   article counts as one; a news report or the institution's own page as
   another). A search result's summary is not a source.
2. Write a fact sheet: one fact a line, in your own words, each with the
   source it is in. Where sources disagree, keep both versions and say so.
3. Leave out whatever only one weak source says.

## Writing

- Work from the fact sheet, with the sources closed. Never keep a sentence, a
  striking phrase or the order of paragraphs of a source. No quotations
  longer than a few words, and only when the words themselves are the point.
- Every statement of fact must be on the fact sheet. Do not add colour that
  sounds like fact (a number, a date, what somebody said or felt).
- Where sources disagree, either leave the detail out or say that accounts
  differ.
- Tell it as a story with a beginning and an end, not as an encyclopedia
  entry: one person or one question the reader can follow.
- B1: 300–450 words, sentences of about 12–15 words on average and none over
  25; everyday words, a harder word only when the sentence makes it clear.
- B2: 600–900 words, about 16–20 words a sentence on average and none over
  35; phrasal verbs, collocations and a few idioms used naturally.
- A long text (asked by the owner 2026-12-18) is about twice that: B1
  700–900 words, B2 1,200–1,500, with the same sentence limits.
- C1 (asked by the owner 2026-12-21): 900–1,200 words, about 20–24 words a
  sentence on average and none over 45; the vocabulary of a good newspaper
  feature: less common words, idiom, collocation and some figurative
  language, with subordinate clauses where they read naturally.
- C2: 1,100–1,500 words, no fixed sentence limit but every sentence must
  read clearly at first go; the register of a literary essay: rare and
  precise words, irony and understatement, allusion that the sentence itself
  makes clear, varied rhythm. Hard because the writing is rich, never
  because it is muddled or shows off.
- British spelling. No headings, lists or footnotes inside the text.

## Study texts

Asked by the owner 2026-12-24: besides texts told as a story, texts that
explain a subject the way a university reading course does, because that is
what many readers will meet in exams and course books. The profile below was
measured on such a course book (about 84,000 running words); nothing of its
wording is used, and no text retells one of its texts. A study text has
sources and a fact sheet like any other `real` text, and instead of
following one person it follows one question: what something is, how it
works, why it happens, what follows from it.

- One idea a paragraph: a sentence that states it, then the explanation, an
  example or a figure, and where it fits a sentence that leads on.
- A term is explained where it first comes up, inside the sentence ("the
  water table, which is the level of the water under the ground").
- The passive where the doer does not matter (about one sentence in four),
  relative clauses with which, who and whose (about one in six), and linking
  words that show the reasoning: however, therefore, as a result, for
  instance, in fact, although, whereas, unless (about one sentence in seven).
- Words that point back, so that the reader has to keep the thread: this,
  these, such, the former, the latter, one of these, both.
- Figures, comparisons and cause and effect stated plainly; modal verbs for
  what is likely or possible (may, might, could).
- Sentences a little longer than in a story of the same level: B1 about
  14–17 words on average and none over 28, B2 about 18–22 and none over 38.
  Lengths as for an ordinary text of the level.
- No "you" addressed to the reader, no rhetorical openings, no jokes.

## Stories

A story is invented and has no `sources`: its people and places are made up,
and nothing in it claims to be fact. B1 about 500–600 words, B2 about
800–1,000, with the sentence limits above. A line of speech is a sentence of
its own.

## The file

`content/texts/<id>.json` with `"status": "draft"`, a `genre` (`real` for a
text retold from sources, `story` for an invented one), for a text that is
not a story a `topic` (technology, science, history, geography, nature,
society: the one a reader would look for it under), the paragraphs split into
sentences, and `sources`: title, publisher and https address of every page
the facts were taken from. Then the explanations (`prompts/annotate.md`), the
example sentences (`prompts/examples.md`) and `npm run review-pages`. Only
the owner sets `"reviewed"`.
