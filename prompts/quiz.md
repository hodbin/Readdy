# Questions on a text

Version 1 (2026-12-24). Written once when a text is prepared and kept in the
text file under `quiz` (types and checks in `src/content/quiz.ts`). The
reader opens them with a button after the text; they ask whether the text
was understood, not single words. The questions are in English, at the
level of the text or a little below it.

## What to write

Eight to ten questions on a text, in the order of the text, as a JSON list.
Three kinds, mixed:

```json
[
  { "kind": "true-false", "statement": "…", "answer": false },
  { "kind": "choice", "question": "…", "options": ["…", "…", "…", "…"], "answer": 2 },
  { "kind": "reference", "sentence": "…", "word": "they", "options": ["…", "…", "…"], "answer": 0 }
]
```

- **true-false** (three or four): a statement the text makes true or false.
  A false one changes something the text says (a number, who did it, the
  order, cause and effect); never a matter of opinion, never something the
  text does not speak of. About half true, half false.
- **choice** (three or four): a question with four options, one right
  according to the text. Ask for the reason, the result, the main point, what
  can be concluded, what a paragraph is for; not only for a detail that can
  be found by matching words. Wrong options are believable and come from the
  world of the text. `answer` is the position of the right option, counted
  from 0; spread the positions.
- **reference** (two): `sentence` is one sentence of the text copied exactly,
  `word` a pronoun or pointing word in it ("they", "it", "this", "which",
  "there", "the latter", "such a move") that stands for something named
  earlier, three options, the right one a short noun phrase. Choose a place
  where a reader could really pick the wrong thing.

Every question can be answered from the text alone and has exactly one right
answer. Do not copy a sentence of the text as a true statement: say it in
other words. No trick questions, no "all of the above".
