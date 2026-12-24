# Meanings of the word store in another language

Version 1 (2026-12-24). The word store (`content/lexicon/`) holds English
words and units with one example sentence each (`en.json`). Its meanings
were first written in Turkish (`prompts/lexicon.md`); this prompt writes
them in another language, for a learner of English who speaks that language
and reads English at B1 to C1. What they see is the meaning of the
dictionary form under a tapped word, and the example with its translation.

## What you are given

One line an entry, four parts separated by `|`:

```
word | kind | example sentence | the meaning in Turkish
```

The Turkish meaning is only a guide to which senses the entry covers, so
that every language explains the same senses. Do not translate the Turkish:
write the meaning from the English word and its example.

## What to write

One line for every line given, in the same order, four parts:

```
word | kind | meaning | the example in the target language
```

```
allocate | verb | asignar, destinar | El ayuntamiento asignó más dinero a las escuelas este año.
carry out | phrasal-verb | llevar a cabo, realizar | El equipo llevó a cabo la encuesta en primavera.
```

- **word** and **kind**: copied unchanged.
- **meaning**: what a good bilingual learner's dictionary gives, in the
  dictionary form of the target language (a verb in the infinitive, a noun
  in the singular without an article, an adjective in the masculine
  singular), at most three near-synonyms separated by commas; clearly
  different senses separated by `;`, as many as the Turkish guide shows.
  Never the English word itself unless the language really uses it as a
  loanword ("software"). Never a sentence. For a word with no neat
  equivalent a short phrase is fine.
- **example**: the example sentence in natural, correct language as an
  educated native speaker would write it, using the meaning given (its
  first sense). Not word for word.

Watch for false friends ("actually", "eventually", "sensible", "library",
"pretend", "push"). Keep the register of the English word (formal, neutral,
informal). No `|` inside a part. No comments, no empty lines.
