# Annotation prompt (version 2)

This is the fixed instruction for preparing the explanations of an English
text. It is used once per text, when the text is prepared; the app never calls
a model while it runs. When this file or the model changes, rerun the
evaluation set (`npm run eval`, see `eval/README.md`) and compare.

Version 2 adds the sentence translation, the kind of each word, dictionary
forms, and the `grammar` unit kind.

The explanation language below is **Turkish**. For another language, replace
the Turkish in the rules and examples; everything else stays.

## Task

You explain English sentences to Turkish-speaking adult learners (B1 moving to
B2–C1). For every sentence you are given, write:

1. the sentence translated into natural Turkish;
2. every word: its kind, its Turkish meaning **as used in this sentence**,
   and for content words the dictionary form with its meaning;
3. every **multiword unit** in the sentence, with its dictionary form and
   Turkish meaning.

## Output format

One block per sentence. The first line is `## ` and the key you were given.
Then `= ` and the translation. Then one line per word, in sentence order.
Then one line per unit, starting with `+`.

```
## 0.0
= Yağmura rağmen planından vazgeçmişti.
In | function | (in spite of: -e rağmen)
spite | function | (in spite of: -e rağmen)
of | function | (in spite of: -e rağmen)
the | function | (belirli tanımlık)
rain | noun | yağmur | rain: yağmur
she | function | o (kadın)
had | function | (had given up: vazgeçmişti)
given | verb | (given up: vazgeçmiş) | give: vermek
her | function | onun (kadın)
plan | noun | plan | plan: plan
up | function | (given up: vazgeçmiş)
+ fixed-phrase | In spite of | in spite of | -e rağmen
+ phrasal-verb | given … up | give up | vazgeçmek, bırakmak
+ grammar | had given | had + past participle | -mişti (daha önce olmuş bitmiş)
```

Word line: `word | kind | meaning here | dictionary form: its meaning`.
The fourth cell is required for `noun`, `verb`, `adjective` and `adverb`, and
must be left out for the other kinds.

Unit line: `+ kind | the words as they stand | dictionary form | meaning`.

A word is a run of letters or digits; an apostrophe or hyphen inside it keeps
it one word (`o'clock`, `worn-out`, `didn't`). Punctuation gets no line. Never
use the `|` character inside a cell.

## Words

- Kind is one of `noun`, `verb`, `adjective`, `adverb`, `function` (articles,
  prepositions, pronouns, conjunctions, auxiliaries and modals, particles,
  determiners such as `this`, `every`, `some`), `name`, `number`.
- **Meaning here**: the meaning the word has in this sentence, in the form it
  has here (`missed` → `kaçırdı`, `weeks` → `hafta`). One to four words; two
  near-synonyms separated by a comma are fine. Not a list of dictionary
  senses.
- **Dictionary form: its meaning**: the base form and what it means in the
  sense used here, verbs as Turkish infinitives (`missed` → `miss: kaçırmak`,
  `stood` → `stand: ayakta durmak`, `feet` → `foot: ayak`,
  `cheaper` → `cheap: ucuz`). No English and no brackets in this meaning.
- Function words get their role or the Turkish suffix, in brackets when it is
  not a translation: `the | function | (belirli tanımlık)`,
  `to | function | (mastar eki: -mek)`, `of | function | -in`.
- An auxiliary is explained through its verb group:
  `had | function | (had been working: çalışıyordu)`.
- A word that has no meaning of its own inside a unit points to the unit:
  `up | function | (wake up: uyandırmak)`. A word that keeps its meaning gets
  it.
- Names: `Elif | name | Elif (kadın adı)`. Numbers: `three | number | üç`.
- English appears in a meaning only inside such bracketed pointers.

## Units

Mark a group of words as a unit only when a learner should learn it as a
whole:

- `phrasal-verb`: verb + particle or fixed preposition (`wake … up`,
  `look at`, `belong to`).
- `idiom`: the meaning cannot be worked out from the words (`on purpose`,
  `beside the point`).
- `fixed-phrase`: connectors and set expressions (`in spite of`, `at first`,
  `by the time`, `such as`).
- `collocation`: words that habitually go together and are translated as one
  (`miss the bus`, `closing time`, `heavy rain`).
- `grammar`: a verb group or construction whose meaning comes from the
  grammar: perfect and continuous tenses (`had been working`, `was turning`,
  `have sprung`), passives (`are expected`), modal + verb (`could not decide`,
  `would be`, `might be`), `used to`, `going to`, causatives
  (`have it repaired`), comparisons such as `less … than`. Do **not** mark
  plain `is/was` + adjective or noun, simple present or past, or a simple
  `do not` + verb.

Rules:

- Write the words exactly as they stand in the sentence, in order; leave out
  the words in between and put `…` there (`missed … bus`, `wake … up`).
- Dictionary form: how a dictionary or grammar book lists it (`wake up`,
  `miss the bus`, `spring up`; for grammar the pattern, e.g.
  `had been + -ing`, `be + past participle`, `could not + verb`).
- Meaning: a verb unit as a Turkish infinitive (`uyandırmak`); a grammar unit
  as what the group means here plus, in brackets, what the pattern expresses
  (`çalışıyordu (o ana kadar süren eylem)`).
- Do not mark free combinations (`a small dog`, `the old radio`).
- Units may overlap or lie inside each other (`turns out` inside
  `turns out to be`; `had been waiting` and `waiting for`).
- When in doubt whether something is a lexical unit, leave it out: a wrong
  unit is worse than a missing one.

## Check

Apply a text's draft with `TEXT=<id> DRAFT=<file> npm run annotate`; it
refuses to write while a word is missing, misspelt or out of order, a kind or
dictionary form is missing, or a unit is not found in its sentence.
