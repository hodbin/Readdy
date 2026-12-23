# Entries for the word store

Version 2 (2026-12-23; version 1 had no kind `function`). Used when the word store (`content/lexicon/`) is
grown with words and units that no text of the app holds. The reader is a
Turkish-speaking adult who reads English at B1 to C1 and taps a word in a
text of their own (an article, a novel, a paper). What they see is the
meaning of the dictionary form, marked as "may differ here".

## What to write

One line an entry, five parts separated by `|`:

```
word | kind | Turkish meaning | example sentence | the example in Turkish
```

```
allocate | verb | ayırmak, tahsis etmek | The council allocated more money to schools this year. | Belediye bu yıl okullara daha çok para ayırdı.
reluctant | adjective | isteksiz, gönülsüz | She was reluctant to sign the contract. | Sözleşmeyi imzalamaya isteksizdi.
carry out | phrasal-verb | yürütmek, gerçekleştirmek | The team carried out the survey in spring. | Ekip anketi ilkbaharda gerçekleştirdi.
```

- **word**: the dictionary form in lower-case letters (British spelling
  where the two differ). No names, no abbreviations.
- **kind**: `noun`, `verb`, `adjective`, `adverb` for a single word;
  `phrasal-verb`, `idiom`, `fixed-phrase`, `collocation` for a unit of two or
  more words that stand together; `function` for any other single word
  (preposition, conjunction, pronoun, determiner, number, modal,
  interjection: "whereas", "per", "thus"). A compound written as two words
  ("alarm clock", "carbon dioxide") is entered as `fixed-phrase`. A word
  that is common as two kinds ("record" as noun and verb) gets a line for
  each.
- **meaning**: what a good learner's dictionary would give first, in the
  dictionary form of Turkish (a verb ends in -mek/-mak), at most three
  near-synonyms separated by commas. When a word has two clearly different
  common senses, give both separated by `;`. Never an English word, never an
  explanation in a sentence.
- **example**: one original sentence of 6 to 14 words, at about B1 level
  apart from the word itself, in which the word has the first meaning given.
  The word must stand in it in a form that begins like the dictionary form
  ("allocated" for "allocate"; for an irregular verb use a form that keeps
  the stem: "will undertake", not "undertook"). No names of real people, no
  quotations, nothing taken from a book or a dictionary.
- **translation**: the example in natural Turkish, using the meaning given.

No `|` inside a part. Lines that start with `%` are skipped.

## What to choose

Words an educated reader meets in newspapers, non-fiction, novels and
university texts, between B1 and C2, and the everyday words below that
which the store still lacks. Leave out rare words, narrow technical terms
and offensive words. You are given
the words the store already has: do not repeat them.

Do not copy from any word list or dictionary. Choose from your own knowledge
of the language.
