# Where the word store's data comes from

- `en.json`, `tr.json`: written for Readdy with `prompts/lexicon.md`. No
  word list or dictionary was copied.
- `levels.json`: the levels A1 to B2 of **The CEFR-J Wordlist Version 1.5**,
  compiled by Yukio Tono, Tokyo University of Foreign Studies, retrieved
  2026-12-23 from https://github.com/openlanguageprofiles/olp-en-cefrj (the
  copy the CEFR-J project provided to Open Language Profiles; the list's own
  page is http://www.cefr-j.org/download.html). Terms of use, read in that
  repository's README on 2026-12-23: "CEFR-J vocabulary and grammar profile
  datasets can be used for research and commercial purposes with no charge,
  provided that you cite the dataset properly. The copyright belongs to Tono
  Laboratory at TUFS." The app cites it at the end of the settings screen.
  Changes made here: headwords in lower case, spelling variants as entries
  of their own, parts of speech reduced to noun, verb, adjective, adverb
  and "function", the lowest level kept where a word had several.
  The owner approved its use on 2026-12-23.

Not used, on purpose: the Octanove C1/C2 profile in the same repository
(CC BY-SA 4.0: share-alike), NGSL and NAWL (CC BY-SA 4.0), Oxford 3000/5000
and the English Vocabulary Profile (proprietary).
