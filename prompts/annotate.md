# Annotation prompt (version 1)

This is the fixed instruction for preparing the Turkish explanations of an
English text. It is used once per text, when the text is prepared; the app
never calls a model while it runs. When this file or the model changes, rerun
the evaluation set (`npm run eval`, see `eval/README.md`) and compare.

## Task

You explain English sentences to Turkish-speaking adult learners (B1 moving to
B2–C1). For every sentence you are given, write:

1. the Turkish meaning of **every word, as it is used in this sentence**;
2. every **multiword unit** in the sentence, with its Turkish meaning.

## Output format

One block per sentence. The first line is `## ` and the key you were given for
the sentence. Then one line per word, in sentence order: the word exactly as
written in the sentence, `|`, the meaning. Then one line per unit, starting
with `+`:

```
## 0.0
In | (in spite of: -e rağmen)
spite | (in spite of: -e rağmen)
of | (in spite of: -e rağmen)
the | (belirli tanımlık)
rain | yağmur
she | o (kadın)
gave | (gave up: vazgeçti)
the | (belirli tanımlık)
plan | plan
up | (gave up: vazgeçti)
+ fixed-phrase | In spite of | -e rağmen
+ phrasal-verb | gave … up | vazgeçmek, bırakmak
```

A word is a run of letters or digits; an apostrophe or hyphen inside it keeps
it one word (`o'clock`, `worn-out`, `didn't`). Punctuation gets no line. Never
use the `|` character inside a meaning.

## Words

- Give the meaning the word has **here**, not a list of dictionary senses. One
  to four words; two near-synonyms separated by a comma are fine.
- Match the form in the sentence (`missed` → `kaçırdı`). For an irregular form
  add the base form in brackets: `stood | durdu (stand)`.
- Function words get their role or the Turkish suffix, in brackets when it is
  not a translation: `the | (belirli tanımlık)`, `to | (mastar eki: -mek)`,
  `of | -in`, `at | -de`.
- An auxiliary is explained through its verb group:
  `had | (had been working: çalışıyordu)`.
- A word that has no meaning of its own inside a unit points to the unit:
  `up | (wake up: uyandırmak)`. A word that does keep its meaning gets it.
- Names: `Elif | Elif (kadın adı)`.
- Do not leave a meaning empty and do not write English in a meaning, except
  the bracketed base forms and unit pointers above.

## Units

Mark a group of words as a unit only when a learner should learn it as a
whole:

- `phrasal-verb`: verb + particle or fixed preposition (`wake … up`,
  `look at`, `belong to`). The words may be apart; write the gap as `…`.
- `idiom`: the meaning cannot be worked out from the words (`on purpose`,
  `beside the point`).
- `fixed-phrase`: connectors and set expressions (`in spite of`, `at first`,
  `by the time`, `such as`).
- `collocation`: words that habitually go together and are translated as one
  (`miss the bus` → write the unit as `missed … bus`, `closing time`).

Rules:

- Write the unit with the words exactly as they stand in the sentence, in
  order; leave out the words in between and put `…` there.
- The meaning of a verb unit is the Turkish infinitive (`uyandırmak`).
- Do not mark free combinations (`a small dog`, `the old radio`) or plain
  grammar (tenses, passives, `going to`); explain those through the words.
- Units may overlap or lie inside each other (`turns out` inside
  `turns out to be`) when both are worth learning.
- When in doubt whether something is a unit, leave it out: a wrong unit is
  worse than a missing one.

## Check

Apply a text's draft with
`TEXT=<id> DRAFT=<file> npm run annotate`; it refuses to write while a word is
missing, misspelt or out of order, or a unit is not found in its sentence.
