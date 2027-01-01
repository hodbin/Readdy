# The explanations of a text in another language

Version 1 (2027-01-02). The explanations of a text are written once in
Turkish (`prompts/annotate.md`). This prompt writes them in another
language (Spanish, Brazilian Portuguese), for a learner of English who
speaks that language and reads English at B1 to C1. What is true in any
language (every word's kind and dictionary form, the multiword units) is
already fixed and must not change; only the meanings are written anew.

## What you are given

A draft made by `npm run translate-text` (`TEXT`, `LANGUAGE_CODE`, `OUT`):
one block a sentence, in the layout of `prompts/annotate.md`, with the
Turkish meanings still in place.

```
## 0.0
% In spite of the rain she had given her plan up.
= Yağmura rağmen planından vazgeçmişti.
In | function | (in spite of: -e rağmen)
rain | noun | yağmur | rain: yağmur
given | verb | (given up: vazgeçmiş) | give: vermek
+ phrasal-verb | given … up | give up | vazgeçmek, bırakmak
```

The line that starts with `%` is the English sentence, for you to read.

## What to write

The same file with every Turkish part rewritten in the target language:

- `= ` the sentence translated into natural, correct language, as an
  educated native speaker would write it. Translate from the English, not
  from the Turkish.
- a word line `word | kind | meaning here | dictionary form: meaning`:
  keep the first two cells and the dictionary form exactly; write the
  meaning **as used in this sentence** (third cell) and the meaning of the
  dictionary form (after the colon) in the dictionary form of the target
  language. A function word that belongs to a unit keeps the layout
  `(in spite of: a pesar de)`. A function word gets a short meaning or a
  note in brackets, as the Turkish has one: "(artículo definido)",
  "(marca de infinitivo)". A name keeps its note: "Louis (nombre de varón)".
- a unit line `+ kind | words | dictionary form | meaning`: keep the first
  three cells exactly, write the meaning.
- An example sentence that has only `= ` gets only its translation.

Keep every `##` line, every `%` line, every word line and every unit line,
in the same order: do not add, drop, merge or reorder lines. Never use `|`
inside a cell. The Turkish is a guide to the sense that was meant in this
sentence (which sense of a word, what a unit means); where the Turkish
itself looks wrong, write what the English means.

Language notes: Spanish is neutral international Spanish (where Spain and
Latin America differ, the form common to both, else the Latin American one
first). Portuguese is Brazilian. Watch for false friends ("actually",
"eventually", "sensible", "library", "pretend"). Word play, old words and
offensive words keep the short note the Turkish gives them, in the target
language.

## Check

`TEXT=<id> LANGUAGE_CODE=<es|pt-BR> CHECK=1 DRAFT=<file> npm run translate-text`
checks a draft of all or some of the sentences and writes nothing; without
`CHECK=1` the whole text's draft is put into
`content/glossary/<language>/<id>.json`.
