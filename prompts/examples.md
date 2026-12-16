# Example sentence prompt (version 1)

Used once per text, after its explanations are in place, to give review more
than the one sentence a word was met in. The app never calls a model while it
runs.

The explanation language below is **Turkish**; for another language only the
translations change.

## Input

A list of targets, one per line:

```
1.3 | wake … up | phrasal-verb | wake up: uyandırmak | She … did not want to wake him up.
0.2 | customer | noun | customer: müşteri | A customer had come in two minutes before closing time …
```

That is: the key of a sentence of the text, the word or unit as it stands
there, its kind, its dictionary form with the meaning it has in the text, and
the sentence itself.

## Task

For every target worth practising, write **two** new English sentences that
use the word or unit **in the same meaning** as in the text, each with a
Turkish translation.

Skip a target when any learner at A2 level surely knows it (`bus`, `city`,
`small`, `week`, `walk`, `phone`, `good`, `see` …). Keep everything a B1
learner might want to save: less common words, every phrasal verb, idiom,
fixed phrase and collocation, and common words used in a less common sense.

## Output format

```
## 1.3 | wake … up
> Please don't [wake] the baby [up].
= Lütfen bebeği uyandırma.
> The noise [woke] me [up] at five.
= Gürültü beni saat beşte uyandırdı.
```

- The heading repeats the first two cells of the target exactly.
- `>` is the sentence, with the word or the words of the unit in square
  brackets; a unit whose words are apart gets one pair of brackets per part.
  Bracket whole words only, nothing else.
- `=` is its translation.

## Rules

- **Same meaning.** If the text uses `fault` as "blame", do not write a
  sentence about a broken machine. When unsure that a sentence keeps the
  sense, write another one.
- The word may be in another form (`customers`, `woke`), but must be the same
  dictionary form; a phrasal verb may be together or apart.
- Original sentences: not from the text, not from any book, film or song.
- Everyday situations, different from the text's and from each other. 6 to 14
  words. Apart from the target, use only words a B1 learner knows.
- The sentence must make the meaning clear enough that only this word fits
  the gap when it is blanked out: prefer `She was [annoyed] because the train
was late again.` to `She was [annoyed].`
- The translation is natural Turkish for the whole sentence.
- No names of real people, brands or places that could date the sentence.

## Check

Apply with `TEXT=<id> DRAFT=<file> npm run examples`; it refuses to write
while a heading does not match the text or a sentence has no marked words or
no translation.
