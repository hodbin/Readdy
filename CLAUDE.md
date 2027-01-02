# Readdy

Mobile app for Turkish-speaking adults moving their English from B1 to B2–C1 by
reading. The user reads short levelled texts, saves an unknown word or phrase
together with the sentence it occurs in, sees a Turkish explanation, and reviews
with spaced repetition. The first user is the owner, replacing a hand-kept
vocabulary notebook. The owner is new to mobile development (background:
embedded C, Python, C#).

## Status

Milestones are implemented one at a time; stop at the end of each and wait for
the owner to start the next.

- M1 (done, plus backup/export): skeleton, schema, reader, save word/phrase
  with sentence, manual add form, word list, three sample texts.
- M2 (done): FSRS scheduling, daily review with typed and multiple-choice
  answers, free practice, settings, daily reminder, pronunciation, unit tests,
  standalone APK, e-reader look, justified reader that rotates.
- M3 (done; the Turkish meanings still await the owner's read-through): prepared explanations (analysis in the text file, meanings per
  language), reader and review use them, annotation prompt, evaluation set and
  script; review reworked (options of the same kind of word, teaching answer
  side, one-tap continue, letter hint, list of today's misses, prepared
  example sentences so that a word is not always asked in the same sentence).
  No model call at run time.
- M4 (done in code, still awaiting the owner's check on the phone): add words by
  camera: photo of a book page, text read on the device, tap a word, save it
  with its one sentence (`src/app/capture.tsx`); scanned pages kept on the
  device; on-device automatic translation as a trial. Needs APK 1.6.0.
- M5 (done 2026-12-18; the eight new texts await the owner's opinion and
  read-through): weekly summary (`src/app/summary.tsx`), long texts measured
  in portions, the annotation prompt run with Haiku, Sonnet and Opus on the
  evaluation set (runs 003–005), and texts written from sources (fact-based
  rewrites with the source noted; a paid native editor is still only
  proposed). Texts can carry `sources`, shown under the text. The owner cut
  the plan from 30 texts to these for now: B1 `a-forest-on-the-sand`,
  `the-windmill-from-the-scrapyard`, `a-town-on-the-move` and the story
  `the-wrong-suitcase`; B2 `the-slowest-drop`,
  `the-valley-under-the-atlantic`, `the-empty-wall` and the story
  `the-piano-upstairs`. Many news sites refuse automated reading (NPR,
  Mongabay, HuffPost, Guardian, BBC, NYT, AP, Reuters); use other sources.
  How a text is prepared quickly: one Opus agent writes the explanations and
  the example sets (only for units and words above the level), then the
  unexplained example sentences are split into parts of about 60, one agent
  per part in parallel, and the drafts are applied one after another. Haiku
  on a whole text (2026-12-18) found far fewer units (28 against 46) and
  gave plainer, sometimes wrong meanings: the owner keeps Opus.
- **M6 (current, started 2026-12-18):** the user's own texts. Done so far,
  all on the device: import by paste, .txt, or a part of an EPUB without DRM,
  a Word .docx or a PDF with text in it (added at the owner's request
  2026-12-19; `src/app/import.tsx`, `src/import/`), at most 40,000 words a
  text (20,000 until 2026-12-31),
  kept in
  SQLite (`own_texts`, `src/db/ownTexts.ts`), listed under "Kendi
  metinlerim" in the texts tab and opened in the same reader without
  explanations. The import screen shows a provisional estimate of minutes
  and model cost (`src/import/estimate.ts`), labelled as not a price. An own
  text can carry explanations (2026-12-19): until there is a server the owner
  hands a text over in a Claude Code session, it is annotated there and comes
  back as an annotated text file that the import screen reads. The owner
  decided 2026-12-19 to open no API account yet; a claude.ai subscription is
  never used to serve the app's users (Anthropic does not permit it). Open,
  each needs the owner's decision first: the proxy server and paid API
  account (options and costs shown to the owner 2026-12-19, no choice made
  yet), the analysis itself (through a provider interface, labelled
  automatic), the price and credits. The owner tried picking files, the
  camera add and the automatic translation on the phone (2026-12-20). Added
  2026-12-21 at the owner's request: reading in pages, the place where the
  user stopped, a fast scroll handle, and the figures and tables of a PDF
  (tried on the phone; sharp figures need APK 1.8.0). See "Agreed designs for later milestones".
  Decided with the owner 2026-12-22: no copy-and-paste of a prompt into a
  chat model (tried on the owner's article with a light format: only hard
  words and units, about a sixth of the full output; dropped); no user
  accounts yet; later a trial and a cheap subscription with a monthly word
  allowance for imports and paid packs above it, after a closed beta shows
  that people come back.
- Added 2026-12-21: levels C1 and C2 (`prompts/write-text.md` version 2);
  the owner asked for five C1 and three C2 texts, each prepared whole by
  one Opus agent in a git worktree (`.claude/worktrees/`, skipped by every
  check; about 15 minutes a text, all eight in parallel) and merged with
  the two index files set to `merge=union`. Drafts awaiting the owner's
  read-through: C1 `the-map-in-the-head`, `the-seed-that-slept`,
  `the-smell-on-their-hands`, `the-summer-they-could-not-stop-dancing`,
  `the-box-that-shrank-the-world`; C2 `the-smell-that-moved-parliament`,
  `the-bridge-that-walked-back`, `the-year-the-summer-stayed-away`. The
  agents read most sources through the fetch tool's summaries, and three
  texts took the meanings of common words from the other texts before a
  read-through: check facts and generic meanings when the owner asks.
- Added 2026-12-22 at the owner's request, two texts a level, prepared the
  same way (eight Opus agents in worktrees, about 8 to 15 minutes each;
  this time most agents downloaded the pages and read their own text).
  Drafts awaiting the owner's read-through: B1 `the-day-of-two-noons`,
  `the-library-on-a-camel` (sources read through summaries; the boy's story
  rests on one Voice of America report); B2
  `the-letters-under-your-fingers`, `the-ship-that-kept-its-crew`; C1
  `the-day-the-sun-reached-the-wires`, `the-machine-from-the-sea-floor`; C2
  `the-flower-that-never-ruined-holland`, `the-man-the-textbooks-made`.
  Smithsonian, the Science Museum, History Today and Network Rail also
  refuse automated reading.
- Added 2026-12-24 at the owner's request: **study texts**
  (`prompts/write-text.md` version 3), which explain a subject the way a
  university reading course does (one question, a term explained in the
  sentence, passive, relative clauses, linking words; sentences a little
  longer than in a story of the level). The style was measured on a
  publisher's course book the owner uploaded (about 84,000 words: 21 words
  a sentence, a passive in one sentence of four); none of its text or
  topics' wording is used, and the book stays out of the repository. Eight
  drafts by eight Opus agents in worktrees (6 to 9 minutes each), each with
  explanations, example sentences (no word-by-word explanations of them)
  and a quiz, awaiting the owner's read-through: B1 `why-we-sleep`,
  `the-dance-of-the-bees`, `water-for-a-million-people`,
  `when-the-ground-moves`; B2 `the-medicines-that-stop-working`,
  `why-cities-are-hotter`, `the-lines-on-every-packet`,
  `when-a-language-falls-silent`. The agents read long pages only in the
  parts they used, and several figures rest on Wikipedia alone (their
  reports name them): check facts when the owner asks. Britannica, the CDC,
  Ethnologue, UNESCO and GS1 also refuse automated reading.
- **Every text and book chapter is `reviewed` (the owner, 2026-12-31:**
  nearly all read, all to be marked; 44 texts and 40 chapters). The notes
  above that say "awaiting the owner's read-through" are history. A new
  text still starts as `draft`.
- M7: closed beta prep: privacy-respecting usage metrics, payment, store
  checklist (ML Kit data disclosure included).
  Started 2026-12-31 at the owner's word with what costs nothing, as
  drafts for the owner to read: `docs/checklists/closed-beta.md` (the
  steps; the Play Console account costs a fee, and a personal account
  needs 12 testers for 14 days before production, both read on Google's
  pages that day), `docs/store/privacy-policy.md` (Turkish and English;
  the contact address is the owner's to add), `docs/store/data-safety.md`
  (ML Kit's disclosure read; Expo's own not read yet),
  `docs/store/listing.md`, and a `production` profile in `eas.json`
  (never run; the signing key would be made by Expo's build service, a
  step to take with the owner). Open, the owner's to decide: usage
  metrics (none now), payment, how updates reach a store build.
- M8: other native languages besides Turkish (asked by the owner 2026-12-16;
  the app still teaches English only): interface strings and prepared
  explanations per language, chosen in settings. The explanation files are
  already per language (see Content); first candidates are Spanish and
  Brazilian Portuguese. Each language needs a native speaker to check its
  explanations, as the owner does for Turkish.
  Decided by the owner 2027-01-01: the two languages are Spanish and
  Brazilian Portuguese. Nothing is translated until the owner says so;
  then every text and book goes into both at once, and from then on every
  new text and book is kept current in all three. The owner will have
  someone who knows the two languages read the content. The first opening
  asks which of the three languages is the user's, and the interface
  itself can be in English or in that language (a user may want the app
  in English). None of this is built yet.

Out of scope: speaking practice, social features, teaching a language other
than English, a web version, user accounts, cloud sync.

## Commands

```bash
npm start            # Expo dev server (open on the phone with Expo Go)
npm test             # Jest unit tests
npm run lint         # ESLint
npm run typecheck    # tsc --noEmit
npm run format       # Prettier write
npm run format:check # Prettier check
npm run check        # typecheck + lint + format:check + test
npm run eval         # rerun the evaluation set, write eval/report.md
npm run review-pages # regenerate docs/review/<id>.md from the texts
TEXT=<id> DRAFT=<file> npm run annotate   # put a drafted explanation file into a text (CHECK=1: check a part, write nothing)
SOURCE=<txt> ID=<id> TITLE=<title> LEVEL=C1 BOOK=<book id> npm run book-chapter   # a chapter of a book as a text file
npm run book-index   # rewrite content/books/chapters.json after adding or changing a chapter
TEXT=<id> OUT=<file> npm run example-targets   # list what example sentences can be written for
TEXT=<id> DRAFT=<file> npm run examples   # put drafted example sentences into a text
DRAFT=<file> npm run lexicon              # put drafted entries into the word store (OUT lists what it knows)
LANGUAGE_CODE=es DRAFT=<file> npm run lexicon   # meanings of the word store in another language (OUT lists what it lacks)
TEXT=<id> OUT=<file> npm run annotate-examples    # list the example sentences without an explanation
TEXT=<id> DRAFT=<file> npm run annotate-examples  # put drafted explanations of example sentences in
OWN=<txt> OUT=<file> npm run own-text             # list the sentences of a text of the user's own
OWN=<txt> DRAFT=<file> OUT=<json> npm run own-text  # build its annotated text file (TITLE names it)
```

Run `npm run check` at the end of every step and show the output.

Import `Stack` from `expo-router/stack` and `Tabs` from `expo-router/js-tabs` (SDK 58).

Install Expo-managed packages with `npx expo install <pkg>` so versions match
the SDK. Expo changes between SDK releases: check the installed package's types
in `node_modules` (or the versioned docs) before using an Expo API from memory.

## Architecture

- Expo (React Native) + TypeScript, Expo Router. Development on Ubuntu, test
  device is an Android 13 phone. iOS comes later. Prepared 2027-01-01 (the
  owner means to pay for the Apple Developer Program and try on an iPhone
  and an iPad through TestFlight, with no Mac): `ios` in `app.json`
  (`com.hodbin.readdy`, tablets), the `testflight` profile in `eas.json`,
  steps in `docs/checklists/ios-testflight.md`. Seen in a session: the
  iOS bundle exports and `expo prebuild` makes the iOS project; no iOS
  build was ever run, and nothing was seen on an Apple device.
- All data is on the device in SQLite (`expo-sqlite`). Reading and review work
  offline.

```
src/app/         Expo Router screens only; no business logic
src/db/          driver interface, migrations, repositories
src/reader/      tokenizer, selection and normalisation (pure TS)
src/content/     text types, registry, visibility rules, explanations (glossary, lookup, draft format, evaluation)
src/review/      card types, ts-fsrs wrapper, session queue rules (pure TS)
src/capture/     recognised page text into paragraphs and sentences (pure TS)
src/import/      the user's own texts: plain text, EPUB, DOCX and PDF into paragraphs, estimate (pure TS)
src/device/      thin wrappers around native modules: speech, haptics, reminders, page scan
modules/         the app's own native modules (readdy-pdf: a part of a PDF page as a picture)
src/backup/      backup file, Excel (.xlsx) and PDF page builders (pure TS); device.ts shares files
src/i18n/        i18next setup and tr.json
src/components/  shared UI, theme (palettes, ThemeProvider, useThemed)
content/texts/   in-app texts as JSON (status, level, sentences, analysis)
content/glossary/<language>/  meanings of each text in one language (tr for now)
prompts/         the fixed prompts: write-text.md (texts), annotate.md (explanations), examples.md (example sentences)
eval/            evaluation items, runs and the latest report
scripts/         *.run.ts scripts, run through Jest (it already loads the TypeScript)
docs/review/     generated page per text for the owner's read-through
docs/checklists/ step-by-step lists for first-time tasks
```

### Data layer

- Screens never call `expo-sqlite` directly. They use repositories, which take
  a `DbDriver` (`src/db/driver.ts`). The app uses the Expo adapter; tests use a
  `better-sqlite3` adapter against a real in-memory SQLite.
- Schema changes are numbered migrations in `src/db/migrations.ts`, tracked with
  `PRAGMA user_version`. Never edit a migration that has shipped; add a new one.
- Timestamps are UTC milliseconds (INTEGER).
- The saved unit is one **word or phrase in one sentence**
  (`UNIQUE (normalized, sentence)`). The same word in another sentence is a
  separate entry, because meaning depends on context.
- `spans` is a JSON list of `[start, end)` offsets into `sentence`. A phrase may
  be discontinuous ("gave … up"), so there can be more than one span.
- In-app texts are not stored in the database. Entries point to them by id.
- Transactions on one connection are queued (`src/db/serialize.ts`): the tab bar
  and a screen may start one at the same moment. Keep new transactions on
  `DbDriver.transaction`; never nest them.

### Review

- Scheduling is `ts-fsrs` (MIT), pinned to 5.x: 6.x needs Node 24 and pulls a
  second package. Only `src/review/scheduler.ts` imports it.
- Each entry has up to two cards (`review_cards`, one schedule each):
  `recognize` (sentence shown, recall the meaning) and `recall` (word blanked
  out, typed; the note, if any, is the hint). Entries without a note get both
  cards too. Cards are created lazily by `ensureCards`.
- Session rules live in `buildQueue` (`src/review/queue.ts`): the two directions
  of one word never appear on the same day; at most 20 new cards a day; order is
  learning, reviews, new. A card due again within 20 minutes returns in the
  same session. The study day starts at 04:00; a review card can be answered
  any time during the study day it falls due in.
- The user can undo the last answer, suspend a word ("do not ask"), reset its
  progress, and set new cards per day and practice size (`src/db/reviewSettings.ts`).
- The daily reminder is a set of local notifications planned 14 days ahead
  (`src/device/reminders.ts`), re-planned when the app opens, when today's cards
  are finished and when settings change. No server, no push token.
- Pronunciation uses the phone's own text-to-speech (`src/device/speech.ts`);
  nothing leaves the device. It takes the phone's enhanced offline English
  voice when there is one (`pickVoice`). Nothing is read aloud unasked
  (the owner, 2026-12-22): a listening question waits for a tap on play,
  and speech stops when the review tab is left. **To come back to (the
  owner, 2026-12-23):** the owner finds the phone's voice poor and asked
  about recorded voices. Shown so far: Claude makes no audio; recordings
  from a paid speech service would be a one-off cost for about 8,000
  sentences (rough guess 10 to 20 dollars, prices not checked) but about
  100 MB, so they would have to be fetched per text from a file server;
  the user's own sentences would keep the phone's voice. Needs the owner's
  approval as a paid service. The owner was first to try a better voice in
  the phone's own text-to-speech settings.
- While a word is typed the review screen is padded for the keyboard on
  Android too (`KeyboardAvoidingView`, offset of the tab header) and
  scrolls to the field; not yet confirmed on the phone.
- The user answers before grading (`src/review/answer.ts`): `recall` is typed
  and checked (the first letters can be shown; then the answer counts as
  "hard" at best); `recognize` is a multiple choice of meanings. A prepared
  meaning is asked in its dictionary form among meanings of the same category
  (`buildMeaningChoices`: same kind of word, or units of the same shape), the
  user's own words first and the texts' meanings (`meaningPool`) filling up;
  a user's note is asked among the other notes. Without any meaning the word
  that fits the blank is asked; only with fewer than three entries is a card
  self-assessed. A wrong answer is graded "again" (the user may override a
  slip); a right one continues as "good" in one tap, with "hard" and "easy"
  as small links.
- The answer side teaches: dictionary form and meaning, the meaning in this
  sentence, the user's note, the sentence translated, and every word of the
  sentence can be tapped for its meaning (`GlossedSentence`). The end of a
  session lists the words missed today (`listMissedToday`).
- A card is asked in a sentence picked by `pickContext`
  (`src/review/context.ts`): the first time in the sentence it was saved
  from, later in that or one of the prepared examples at random. A typed
  answer is checked against the form in the sentence shown; the answer side
  of an example also shows the sentence from the text.
- A card keeps its one schedule, but after the first time it is asked in
  different ways (`src/review/formats.ts`, asked by the owner 2026-12-17):
  besides its usual question a `recall` card may hide only the particle of a
  phrase (`part`), have the sentence built from shuffled words (`build`, for
  sentences of 4–12 words with a translation) or be read aloud (`listen`,
  capped at "hard" like a hint); a `recognize` card with meaning options may
  be read aloud instead of shown. Listening can be turned off in settings and
  skipped for one card.
- Any other word of the sentence on a card can be tapped for its meaning,
  before answering too (`GlossedSentence`). In a text's own sentence
  `peekInGloss` keeps shut whatever shares a phrase with the asked word; an
  explained example sentence works the same way. In a sentence without an
  analysis (an unexplained example, the user's own book) `peekByForm` shows
  what that word form means in the texts and the screen says it may differ
  here.
- The weekly summary (`src/review/summary.ts`, opened from the review tab's
  header) shows this week and the one before: answers, share right, days
  studied, words added, texts read and the words missed most. A week starts
  on Monday at the hour the study day starts.
- A card has the link "Artık sorma" above it (asked by the owner
  2026-12-31, for a word known for good): a dialog with three buttons
  (`ConfirmDialog` with `secondLabel`) takes the word out of the review
  (suspended, as "Bunu artık sorma" in the words tab; it can be brought
  back there) or deletes it from the saved words. It is not an answer:
  nothing is logged. Seen in the browser in free practice, not on the
  phone.
- When nothing is due the user can start free practice (`getPracticeItems`),
  which never changes a schedule or writes to the log.
- Every answer is logged in `review_log` (kept for the weekly summary and for
  tuning later). Deleting a word deletes its cards, because row ids are reused.
- Backup is a versioned JSON file (`BACKUP_FORMAT` in `src/backup/backupFile.ts`).
  Restoring merges: it never deletes or overwrites existing entries. Bump the
  format number when the file shape changes and keep reading older formats.

### Camera add

- Chosen with the owner 2026-12-17: `expo-image-picker` opens the phone's own
  camera (or the gallery) with its crop screen; `expo-text-extractor` reads
  the text with Google ML Kit on Android (Apple Vision on iOS later). Both are
  used only in `src/device/pageScan.ts`, which deletes the picture as soon as
  the text is back and never throws.
- The recogniser's model is fetched by Google Play services on first use, so
  the very first scan needs a connection and may fail once; the screen says
  so. ML Kit runs on the device; check its data disclosure for the store
  form in M6.
- `toPageText` (`src/capture/pageText.ts`) joins the recognised lines, mends
  words hyphenated over a line break and splits sentences. The user taps one
  or more words of one sentence and may correct the sentence before saving;
  the entry holds the word, that sentence and the book name
  (`sourceType: 'camera'`).
- The recognised text of a page is kept too (asked by the owner 2026-12-17):
  table `scanned_pages` (`src/db/scannedPages.ts`), listed under "Sayfalarım"
  in the texts tab and reopened with `/capture?page=<id>`. It stays on the
  device: never the picture, and the pages are not in the backup file or any
  export. Deleting a page keeps the words saved from it.

- Automatic translation (trial, approved by the owner 2026-12-18):
  `@react-native-ml-kit/translate-text` (MIT) runs Google ML Kit translation
  on the device, used only in `src/device/translate.ts`; no key, no server,
  the language model (about 30 MB) is fetched on first use. The capture screen
  shows it on request, labelled as automatic, and the user may take it as
  their note; it is never saved by itself and does not replace the prepared
  explanations. Needed APK 1.6.0. Not an Expo module: check that it still
  builds when the SDK is upgraded.

### The user's own texts

- An own text is a row of `own_texts` (title, origin, paragraphs of
  sentences as JSON, word count); its text id is `own-<row id>`
  (`ownTextId`, `parseOwnTextId`), and row ids are never reused. Saved words
  and the "read" mark point to that id like to an in-app text; a saved word
  also carries the title as `sourceLabel`, because lists cannot look an own
  text up. Deleting a text keeps its words.
- Own texts stay on the device: not in the backup file or any export. The
  owner's texts and their annotated files never enter the repository either
  (it is public): work on them in the scratchpad and send the file.
- Explanations of an own text (`OwnExplanations` in
  `src/content/annotated.ts`: analysis plus meanings in one language) are
  JSON in `own_texts.explanations`. They arrive as an annotated text file
  (`readdy-annotated-text`, a `.json` picked in the import screen, origin
  `annotated`), checked on the phone with the same validators as the in-app
  texts; its title cannot be changed, because the title is explained too.
  `toReadingText` joins them, so reader and review use the same code as for
  an in-app text. They are labelled automatic (`reader.automatic`) in the
  reader and on the answer side. No example sentences.
- Saved words find such explanations through `registerOwnText`
  (`src/content/meaning.ts`): at start `loadOwnExplanations` registers the
  explained own texts a word was saved from, the reader registers a text when
  the first word is saved. Only the entry's own meaning comes from them; the
  stock of wrong answers and `peekByForm` stay the app's texts.
- **A book of the user's own** (asked by the owner 2026-12-31, who wanted
  an EPUB brought in whole): a file with several parts (EPUB, DOCX, a
  long PDF) is taken as "Kitabın tamamı" or "Tek bölüm" in the import
  screen; an EPUB starts as the whole book. Every part taken becomes an
  own text that points to a row of `own_books` (`book_id`, `book_order`,
  migration 15; `addOwnBook`, `listOwnBooks`, `getOwnBook`,
  `nextOwnChapter`, `deleteOwnBook`). The word limit holds for
  a chapter, not for the book; parts under 150 words (cover, contents)
  and over the limit start left out, and the user ticks which go in. A
  chapter's opening paragraph is dropped when it only repeats its title.
  "Benimkiler" shows a book as one row (chapters, how many read; a long
  press deletes it with its chapters, the saved words stay);
  `src/app/own-book/[id].tsx` lists the chapters with their state, and
  the reader offers the next chapter (`next` of `Reader`). `listOwnTexts`
  also returns the chapters (`bookId`): the home tab needs their titles,
  the texts tab leaves them out. Seen in the browser with a small EPUB
  made for the test (not the next-chapter button, not a real book, not
  the phone).
  Later the same day (the owner): an own book also stands in the books
  tab, first, under "Benim kitaplarım" (the app's own under "Readdy
  kitapları"), and its screen is in that tab's stack
  (`(tabs)/books/own/[id].tsx`, route `/books/own/<id>`; "Benimkiler"
  leads there too). The EPUB's author (`dc:creator`) and cover picture
  (the item marked `cover-image`, the old `cover` note, else a picture
  named cover; JPEG or PNG) are kept: `own_books.author` and `.cover`
  (migration 16), the picture as a file in the app's folder
  (`src/device/ownCovers.ts`), removed with the book; a book without one
  has the cover set in type. A book brought in before this has no cover
  until it is brought in again. The reader's header shows the book's
  name small above the chapter's title, for the app's books too
  (`inBook`). `useTabBack` (`src/components/tabBack.tsx`) gives a screen
  inside a tab's stack the back arrow in the tab's header. Seen in the
  browser (the cover through a stand-in for the file), not on the phone.
  The limit is 40,000 words a text since 2026-12-31 (the owner's word;
  `MAX_IMPORT_WORDS`; not measured on the phone how the reader does with
  such a text), and nothing is refused for its length: `splitLong`
  (`src/import/book.ts`, tested) puts a chapter over the limit into parts
  of whole paragraphs, about equally long ("Chapter 7 (1/2)",
  `Chapter.part`), and a pasted text or a .txt over the limit is saved as
  a book of parts ("Kısım 1 / 3"). Only an annotated text over the limit
  is still refused. Seen in the browser with a pasted text of about
  100,000 words.
  The owner's first real EPUB came in without a cover (2026-12-31; the
  file was not seen). `readCover` now also takes a GIF or WebP, tells the
  kind by the first bytes, and looks at the cover page (the guide's
  `cover` reference, a page item called cover, or a first page that is
  hardly more than a picture). Not confirmed with the owner's file; the
  owner will say when an EPUB with a cover has been tried.
- The reader's screen component only finds the text (in-app: at once; own:
  from the database) and hands it to `Reader`. An own text has no level;
  without explanations a tapped word shows what that form means in the app's texts
  (`peekByForm`), marked as possibly different here.
- `src/import/plainText.ts` turns raw text into paragraphs (hand-wrapped
  text is split at empty lines, otherwise every line is a paragraph) and
  reuses the sentence splitter of the camera add. `src/import/epub.ts` reads
  an EPUB with `fflate` and regular expressions (no XML parser): reading
  order from the OPF spine, one chapter per page, pictures left out, a book
  with `encryption.xml` (other than scrambled fonts) or `rights.xml` refused.
  `src/import/docx.ts` reads `word/document.xml` the same way and cuts at
  top-level headings when there are several. The file is picked in
  `src/device/importFile.ts`.
- `src/import/pdf.ts` is our own small PDF text reader (no dependency:
  pdf.js is about 2 MB and is not known to run on the phone's JavaScript
  engine). It finds every object by scanning the file, follows the text
  operators, turns glyph codes into characters (the font's ToUnicode table,
  else its encoding and glyph names in `pdfEncodings.ts`) and rebuilds lines
  and paragraphs from positions; running titles and page numbers are
  dropped. It refuses an encrypted file and one without readable text (a
  scan). Checked 2026-12-19 against pdf.js on a LaTeX paper, a two-column
  government guide, a brochure and Chromium and LibreOffice output: word
  counts within 2%. After an IEEE paper of the owner's (2026-12-19): a line
  set tight takes its word gap from its own spaces, a drop capital joins its
  word, a repeated block up to 240 characters (a licence line) is dropped,
  and a paragraph is joined over a page break past a footnote or a caption.
  A long PDF is offered in parts of whole pages
  (`pagesToBook` in `src/import/book.ts`). Not handled: right-to-left text,
  LZW-compressed streams.
- The parts of an article are told apart (asked by the owner 2026-12-21):
  `withHeadings` in `src/import/pdf.ts` marks a block as a heading (large
  type; a short numbered or named line set apart; a short bold line) or as
  small print (type smaller than most of the page: notes, references), and
  `pagesToBook` gives every paragraph one letter in `Chapter.kinds`: `p`
  running text, `h` heading, `c` caption, `s` small print (also everything
  after a "References" heading). They are kept in `own_texts.kinds` (NULL
  when all are running text). The reader sets `c` and `s` at 0.84 of the
  font size with a line height of 1.45 (`blockType`), a heading bold, and a
  page is never cut right below a heading. A PDF that opens with a heading
  is named by it.
- Figures and tables of a PDF are shown as pictures (asked by the owner
  2026-12-21, who approved the package). `findFigures` in `src/import/pdf.ts`
  looks, for every caption ("Fig. 3.", "Figure 3:", "TABLE II", "Table 1-2."
  at the start of a block), for what is drawn next to it: painted paths,
  pictures and turned text, grown together when close, with the labels
  beside them; running text is never taken in, a figure stays in the column
  of its caption, and the rules of a table without side lines are joined.
  The text inside such a region is left out of the reading text; the caption
  stays as a paragraph. The region travels as a block of its own
  (`figureBlock`) to `pagesToBook`, which notes the paragraph it stands
  before. A drawing without a caption, a turned page and a table without
  any rule are not found.
- The pictures are drawn by the app's own small Android module
  (`modules/readdy-pdf`, Kotlin, Android's PdfRenderer, found by Expo's
  autolinking; added 2026-12-21, no package), used only in
  `src/device/pageImages.ts`. It replaced `react-native-pdf-thumbnail`,
  which drew a whole page at no more than its size in points (about 600 px
  across): the owner found the figures blurred. When a PDF is saved, every
  figure is drawn once as a picture of its own, 2400 px wide (at most six
  million pixels), into the app's folder (`figures/<folder>/f<index>.jpg`,
  `OwnFigures.cut`); the PDF itself is not kept. A text saved before APK
  1.8.0 has pictures of whole pages (`<page>.jpg`), cut when shown, and
  stays blurred until the PDF is brought in again. The reader shows the
  picture above the paragraph it belongs to; a tap opens it to be pinched
  larger. If the figures cannot be drawn the text is saved without them.
  Deleting the text removes the pictures. Needs APK 1.8.0. The module is
  Android only: iOS needs its own (PDFKit) when it comes. It cannot be
  compiled in a Claude Code session (no Android SDK): the APK workflow is
  its only build check. Figure detection was checked 2026-12-21 on the
  owner's IEEE paper (11 figures and 3 tables found) and a LaTeX paper (8
  of 9), in the browser with pages drawn beforehand.

### Look and feel

- The look is deliberately plain, like an e-reader ("Kindle feel", agreed
  2026-12-16): paper background, ink text, ink as the only accent, flat
  surfaces separated by hairlines, serif (`readingFont`) for English text and
  titles. Colour appears only where it carries meaning: right / wrong, saved
  words, destructive actions. No decoration, gradients or shadows.
- **The look since 2027-01-02** (the owner chose it from numbered sheets and
  two reference pictures, and it replaces much of the bullet above): cream
  paper, near-black ink and one accent of old gold (`primary`, `onPrimary`:
  the main button, the chosen `Chip`, a `ProgressLine`, the open tab and its
  badge; each look has its own gold, the four dark and sepia ones were not
  seen). Controls are pills (`Button`, `Chip` filled with `inset`,
  `AnswerOption`). A box is frosted glass with a soft shadow (`boxLook` in
  the theme: home tab's parts, a saved word, the review card); the light in
  a book's colours is gone from the home tab (`pageLight.ts`, the cover
  colour code and `tones` of a book are left unused). A tab's header is the
  app's name small over the tab's title large (`TabTitle`, 84 high), the
  title in EB Garamond (`useDisplayFont`, loaded at start; the phone's serif
  until then). The nine book covers are one series (flat torn shapes in
  brown-black, brown, sage, cream and gold, paper grain, spaced capitals;
  `content/books/covers/<id>.svg` and `.jpg`, drawn by a script that stayed
  in the scratchpad), and a text's row has a small picture of its topic
  (`content/topics/`, `topicPicture`), a progress line once begun and a
  chevron. Only the light look's colours were changed; whether the other
  looks become the reference's brown, sage and black is the owner's to say.
  The cover set in type of an own book is unchanged. Seen in the browser
  (light look, five tabs, no card due, no saved word); `boxShadow` on
  Android and everything else not on the phone.
- Colours come from `src/components/theme.tsx` (`light` and `dark` palettes);
  never hard-code a colour in a screen. Each file declares
  `const makeStyles = (colors: Palette) => StyleSheet.create({...})` and calls
  `useThemed(makeStyles)` in the component.
- The theme follows the phone by default; the user can force light, dark
  or "Loş" (`dim`, a second dark look added 2026-12-25 because the owner
  was not sure of the first: warm charcoal, less contrast; both stay, the
  owner 2027-01-01) in
  settings (stored under the `theme` settings key). "Telefonla aynı" takes
  the first dark look. A copy in
  `expo-sqlite/kv-store` is read synchronously for the first frame, so the
  app never starts in the phone's theme and then switches.
  Five looks since 2027-01-01 (the owner chose them from numbered
  swatches; light, dark and dim stay as they were): "Sepya" (`sepia`,
  then `#EBE1C7`, a warm yellowish paper (a blend with a rose paper came between), the same evening, as was "Loş" to `#44413C`,
  both chosen by the owner from numbered sheets;
  a second light look: since later that day brown wrapping
  paper with dark ink, which the owner chose in place of the first,
  yellowed paper; as dark as small muted type allows) and "Gece" (called "Gece mavisi" at first)
  (`night`, a cool dark blue, a step lighter since that evening: `#1A1F25`). They are offered from the lightest to the
  darkest after "Telefonla aynı" (`THEME_PREFERENCES`); `dark` of the
  theme is false for light and sepia. The reader's rail shows them as two
  rows of three swatches. The dark look is since then a neutral grey
  with less contrast, like an e-ink screen at night (the owner's choice
  from the same swatches; it was a warm near-black). Seen in the browser (reader, settings, home);
  not on the phone.
- Icons are Ionicons from `@expo/vector-icons`; no emoji as icons. The one
  exception is the reader's options button: `cogs` of
  `MaterialCommunityIcons`, same package (the owner chose it from
  numbered sheets, 2027-01-01).
- The reader lays every word out as its own box (needed to find the word
  under a finger), so text cannot be justified with `textAlign`. Word widths
  are measured once (hidden, then a short fade; see the kept widths below); after that the reader breaks
  the lines itself (`breakLines` in `src/reader/layout.ts`) and renders one
  text view per line (see below). A
  rotation or a font size change (widths scale with the font size) is
  therefore a plain re-render that needs no new widths. The page is hidden
  while such a change is laid out and fades in once the layout reports have
  stopped (a fade that runs during layout stutters): a font size change
  fades out first; a rotation hides the page the moment the turn is reported.
  The reader measures on the phone how long a change takes to settle
  (`src/reader/settle.ts`, kept in the settings); one and a half times the
  slowest, between 320 and 800 ms, is the longest the page stays hidden. Test
  builds show the measured times at the end of the settings screen.
- Only the lines near the screen are drawn (`drawn`, per block a range of
  lines; the room of the others is kept). While a changed page is still
  hidden only what will be seen is drawn, and the rest follows after the
  fade. In page mode this scroll view draws no lines at all (see the pager).
- The words are drawn by memoised components (`BlockLines`, `TextLine`,
  `LooseWords` in the reader's file) with props that stay the same between
  renders: the reader itself re-renders on every stretch scrolled and every
  page turned, and must not rebuild the words on the screen each time (found
  2026-12-21, when the owner saw stutter). Keep it so: no new function or
  object per render in what is handed to them.
- A set line is one text view (`TextLine`, tried 2026-12-22 as the first
  step towards pages that slide side by side; a view per word made about
  250 views a screen, this makes about 25). Its words are nested pieces of
  text; a justified line is spread by giving the space after each word
  extra room (`letterSpacing` on the space, `lineGap`). The room of the
  space after the last word is left over at the right, and half a pixel
  per word is allowed for the rounding of measured widths, at most 0.15 of
  the font size (more cut the last letter of long lines in landscape), so
  that a line never comes out wider than the page (it would be clipped,
  not wrapped).
  Where a word is under a finger is worked out from the kept widths
  (`rectsOf`, the same `lineGap`). Only words still to be measured are
  views of their own (`LooseWords`, `chunkNode`). A line reports its layout
  once: the sign that the page has settled. Not handled: a change of the
  phone's font without a change of font scale is no longer noticed (the
  kept widths would be wrong until the app's data is cleared). Not yet
  seen on the phone: check that the right edge is even and no last letter
  is cut. The drawn lines are looked at again every 100 px scrolled.
- Smoothness is measured on the phone (`src/reader/smooth.ts`): while the
  page scrolls or turns the gaps between frames are counted (over 34 ms is a
  stutter), with the longest page turn and the longest wait for new lines.
  Of a page turn only the frames while the pager moves are counted, and
  the time is how long a newly reached page took to prepare (since
  2026-12-22; earlier readings are not comparable). The last reading is kept in the settings
  (`reader_smooth`) and shown at the end of the settings screen in test
  builds.
- Word widths are kept on the phone (asked by the owner 2026-12-21;
  `src/reader/widthCache.ts`, stored with `expo-sqlite/kv-store` by
  `src/db/widthStore.ts` and read at once for the first frame): one number
  per word (its characters, the space after it, bold or not) for a font
  size of 1, shared by all texts, sizes and both orientations. Only words
  not yet known are laid out to be measured; a text read before, or made of
  known words, has its lines and its pages from the first frame. A reported
  width that differs by more than 0.6 dp replaces the kept one (the phone's
  font changed); the cache starts empty for another font scale or density.
  It stays on the device and is not in the backup.
- Lines come from `breakLinesOnce`, which hands back the same array while
  widths, page width and font size are unchanged, so learning a width does
  not redraw the paragraphs it does not concern.
- The page boundaries are not stored (the owner asked, 2026-12-21): with
  the widths known they are plain arithmetic over the lines (`mapLines`,
  `pageStarts`, a few milliseconds), fixed from the first frame, and a
  stored copy would have to be thrown away with every change of screen
  size, inset or figure height.
- A long text with unknown words is measured in portions of about 400 words
  (`portionEnd` in `src/reader/layout.ts`): the page is shown when the first
  portion is set; the others are measured one after another behind it, and
  until then a paragraph is an empty box of an estimated height (the box
  keeps that height while its unknown words are measured in it). Opening a
  saved word far down has its paragraph measured with the first portion.
- The reader has two modes, switched in its header and kept in the settings
  (`reader.mode`, asked by the owner 2026-12-21): scrolling, and pages turned
  with a sideways swipe or the buttons of the bar below. Pages are cut from
  the lines (`src/reader/pages.ts`: whole lines, the tail on a page of its
  own when it does not fit). The place is an anchor (block and first
  chunk of the top line), so it survives a rotation and a font size change.
  A figure above a paragraph counts as a line of its own height, numbered
  below zero, and is never cut by a page. A page turn slides the page and
  the next one side by side (see the strip below). A real page curl (asked by the owner 2026-12-21) would need a
  graphics library such as Skia: not added, the owner has not decided.
- Page mode is a pager (2026-12-22, the third design; `stripRef`): one
  sideways paging scroll view that holds every page of the book side by
  side, as the scroll view of the other mode holds every line. Page `n`
  lies at `n` screen widths; nothing is ever swapped or put back. Only the
  page being read and two on either side (`PAGES_BESIDE`) are drawn, each
  a `PageCopy` under its page number (its lines and figures put where the
  page arithmetic says, the title above the first page, the sources and
  the "read" button after the last); one empty view before them and one
  after keep the room of the others. The reader is told the page
  (`showPage`) when the pager comes to rest on it, found by a report
  exactly on a page or by 120 ms without a report (`STRIP_REST_MS`), so
  that the page which then comes into reach is built while nothing moves;
  in a run of quick turns it is told as soon as the last page built is on
  its way in. A page change that did not come from the pager (a jump, the
  kept place, a rotation, a new font size, the mode) moves the pager
  there in a layout effect; `fromPager` tells the two apart, and for 900
  ms after a rotation the pager's own reports are not taken for a pull
  (`stripQuiet`). An arrow only changes the page number (`aim`) and
  scrolls the pager, which tells the page as for a pull (`turnPage`):
  telling it at every press made quick presses stutter (the owner,
  2026-12-22). After a new layout or a far jump the page comes first and
  its neighbours in steps (`spread`).
- Above the arrows lies a bar for going through the pages quickly (asked
  by the owner 2026-12-22): the finger's place along it is a page, the
  number shows it while the finger is down, and the page is opened when it
  is lifted (`scrubTo`, `endScrub`, through `jumpToPage`, so "back to
  where I was" works). It makes the page bar 28 px taller.
- In page mode the vertical scroll view stays mounted but unseen and
  draws no lines: it measures (first paragraph's top, page width, height
  of what follows the text, the title's words, words not yet known).
  Touches on a page are worked out, not looked up: the page lies at the
  pager's corner, a block's place comes from the line map (`offsetOf`),
  and only the lines of that page can be hit (`pageSpan`). A touch on the
  sources or the button is not a tap on the paper.
- Why the two earlier designs went (do not go back to them): moving the
  page aside and sliding the next one in let the old page show for a
  moment; a strip of copies around the page, with the page moved behind a
  copy and the strip put back to the middle, built three pages of lines a
  turn, stuttered when turned quickly and still showed the old page now
  and then (the owner, 2026-12-22). Measured in the browser on a slowed
  processor, 14 turns: about 2000 to 3000 ms of long tasks with the strip
  of copies, about 600 to 1000 ms with the pager. Not yet seen on the
  phone (the owner found pulling good, 2026-12-22). A link, a figure and the "read" button
  ignore a press that comes within 400 ms of a pull (`notPulled`). The
  height of a page (`viewport`) is that of the area both scroll views
  share.
- Shortcuts (asked by the owner 2026-12-21): a tap on the title in the
  header goes to the start in both modes, and a second tap there goes back
  to where the user was (`returnPlace`, forgotten at the next page turn).
  In page mode a tap on the page number opens a row above the bar: first
  page, ten back, ten forward, last page, back to where the user was; a
  long press on an arrow goes to the first or last page. Jumps go through
  `jumpTo`, at once, without the page turn.
- A tap on empty paper with nothing selected puts the header, the status
  bar and the page bar away and brings them back (`fullScreen`, asked by
  the owner 2026-12-21; not kept between openings). A tap on a figure opens
  it and leaves the bars. The reader's header is its own view (back, title,
  mode, font size; `headerShown: false` for the stack), since 2026-12-22:
  taking the stack's header away resized the screen and the owner saw a
  black band at the bottom for a moment (gone, the owner confirmed).
- An opened figure is fitted into the screen and can be pinched larger,
  moved with one finger and double-tapped (`src/components/ZoomView.tsx`;
  the arithmetic is `src/reader/zoom.ts`, tested). No gesture library. It
  is a view over the reader, not a `Modal`, and reads plain touch events
  like the words do (2026-12-22: the owner could not zoom on the phone with
  the first version, a `PanResponder` inside a `Modal`; which of the two
  was at fault is not known). The phone's back button closes it.
- In scroll mode a text longer than three screens has a handle at the right
  edge that can be dragged to move through it quickly; it replaces the
  system's scroll indicator. It stands 10 px in from the edge with a touch
  strip 50 px wide (the owner uses the phone one-handed).
- Where the user stopped is remembered per text (`reading_positions`,
  `src/db/readingPositions.ts`), written a moment after the page comes to
  rest and restored when the text is opened, unless it is opened from a
  saved word. It stays on the device, not in the backup file.
- The reader's header has an options button (asked by the owner
  2026-12-25) that opens a panel under the header: the theme, so that the
  look can be changed without leaving the text, and the bookmark. A text
  has one bookmark at most (`bookmarks`, `src/db/bookmarks.ts`, an anchor
  like the kept place): "Buraya koy" puts or moves it, "Yer imine git"
  jumps there through `jumpTo` (so "back to where I was" works),
  "Kaldır" removes it. Not in the backup file. Tried in the browser in
  scroll mode; not in page mode and not on the phone.
- An agent reviewed the whole interface from screenshots of the browser
  preview (2026-12-26, asked by the owner; 50 findings, the report stayed
  in the scratchpad). Done from it, at the owner's word: capitals of a
  label are written by `caps` (`src/i18n/caps.ts`), never by
  `textTransform: 'uppercase'`, which follows the phone's language and
  gave "SEVIYE"; a control is at least 44 high by its own box, not by
  `hitSlop` (reader header and options panel, jump row, filters of the
  texts tab, links of the book screen); the sheet of a saved word in the
  reader has "Tamam" as its main button and "Kayıttan sil" as a quiet
  one; the words tab has its two add buttons under the search field (no
  floating buttons), "Sil" in the word's sheet instead of on every row
  and a bottom bar for deleting a selection; "Zor" and "Kolay" after a
  right answer are two buttons of half the width (not seen in the
  browser: no card was due); what follows the text on the last page
  scrolls when it is taller than the page (landscape). Still open from
  the report: the books grid and the smaller findings.
  The owner's word 2026-12-27: saved words stay marked as they are; a
  review card stands a little above the middle (two parts of the free
  room above it, three below: not at the top, the options must stay
  within reach of a thumb; not seen with a card due); the add buttons
  of the words tab are two quiet text buttons.
- **Shared controls** (2026-12-27, the owner's word on the review's
  points 9 and 10): a screen takes its controls from `src/components/`
  and never builds its own: `Button` (primary, secondary, danger,
  dangerQuiet; 48 high, `compact` 44 for the reader's sheet; a button
  that cannot be pressed is muted words on the border colour, never an
  opacity), `TextLink` (a quiet action as underlined words, 44 high),
  `Chip` (one choice of a few; `plain` without an outline for a row under
  another row of chips), `SectionLabel` (the small label in capitals,
  `rule` with a line under it), `Field` (the sunken text field; the typed
  answer of a review card stays a line), `AnswerOption` and
  `ProgressLine` (review and quiz). "Selected" is one look, filled with
  ink: chips, the level filter, the theme in the reader's panel, the
  level mark of the first questions, the chosen part of an imported book;
  a row marked in the words tab's multi-selection keeps its tint. An
  underline means a link or quiet action, and a saved word in a text,
  nothing else: a looked-up word of a review sentence and the asked word
  of a quiz sentence have the `selected` tint. The quiz is laid out like
  a review card (how far, the question a little above the middle with its
  kind as the label, the button that goes on at the bottom, off until
  answered). Seen in the browser on every screen; not on the phone.
- The top part of the words tab (search, add buttons, filters) and of
  the texts tab (the two chips, the filter rows) lies over the list and
  moves with the finger (asked by the owner 2026-12-27, who found a first
  version that slid away by itself after 24 px choppy): it leaves by as
  much as the list goes down and returns by as much as it comes up,
  anywhere in the list (`useHidingBar` in `src/components/hidingBar.ts`:
  `Animated.diffClamp` on the list's offset with the native driver, no
  JavaScript per frame; the list must be an `Animated.FlatList` or
  `Animated.ScrollView`; `reset` when another list takes its place). In
  the words tab it stays while words are being picked or a search is
  typed. Seen in the browser, not on the phone.
- The reader's header follows the scroll too (asked by the owner
  2026-12-27): in scroll mode it lies over the text (`overHeader`), the
  text starts under a spacer of its height, and it leaves and returns
  with the finger (`useHidingBar` with `keep`, the status bar's room,
  which stays covered, and `listener`, the reader's own scroll handler);
  it stays while the options panel is open. After a move the reader made
  itself (the kept place, a jump, the mode) it is shown again (`jumped`,
  `bar.show(y)`). In page mode the header keeps its room, and so does the
  page bar, also while a tap has put them away (empty views of their
  heights, `barRoom`): the pages are not cut anew and the text does not
  move. The options panel and the jump row lie over the text. The
  bookmark can also be put at the line of a picked word ("Bu satıra yer
  imi koy" in the word's sheet); a small bookmark sign in the left margin
  marks its line in both modes (`markLine`). The fast-scroll handle grows
  and darkens when touched and stays so for 1.5 s. Seen in the browser
  (not the full screen in page mode); not on the phone. The owner saw
  the words of a page come and go after switching from scrolling to
  pages (2026-12-27, before these changes): not reproduced in the
  browser, cause not found.
- Later the same day (the owner, 2026-12-27): a text may have several
  bookmarks (`bookmark_list`, migration 14; `listBookmarks`,
  `addBookmark`, `renameBookmark`, `removeBookmark`): each has a number
  within its text and shows as "Yer imi 3" until the user names it; the
  options panel lists them (tap: go there; pencil: name; cross: remove)
  and every one has its sign in the margin. The page bar is one row of
  44 (arrow, bar, page number, arrow) and a page starts 8 px under the
  header (`PAGE_TOP_PAD`), which gives a line more. A page is turned as
  a leaf (`src/components/PageLeaf.tsx`): each page of the pager stays on
  the screen while the pager moves and turns about its left edge over
  the next page, driven by the pager's offset on the native side
  (`stripAt`, set by hand too wherever the reader places the pager);
  "Sayfa geçişi" in the options panel switches between "Yaprak" and
  "Kaydırma" (`reader.turn`, leaf by default). It is not a page curl
  (that still needs a graphics library). In the browser the pager wraps
  every page, so the leaves only stack right with the order set by
  hand; on Android they are direct children. The picked words can be
  handed to the phone's share sheet ("Kopyala / paylaş", React Native's
  own `Share`); a copy button of our own would need `expo-clipboard` (a
  native package: asked, not added). None of this was seen on the
  phone.
- 2026-12-28, the owner's word after seeing these on the phone: the leaf
  turn was "very bad" and is gone (`PageLeaf` deleted, pages slide as
  before; do not bring a hinged leaf back). The owner wants a real curl
  from the edge that follows the finger, like Google Play Books. Looked
  into by an agent: the only path with public working code is
  `@shopify/react-native-skia` (MIT) with a curl shader on a picture of
  the page (`makeImageFromView`), driven by reanimated and
  gesture-handler: three native packages, about 4 MB a device in a store
  bundle but about 41 MB on the universal test APK; a Kotlin view of our
  own would add nothing to the size but cannot be compiled in a session;
  `react-native-page-flipper` is a fold, unmaintained. The owner chose
  Skia (see "Page turns"). To fit a line more in page mode the header
  is 48 high, a page starts 4 px under it and its last line may reach
  0.2 of the font size under the foot (`PAGE_OVERHANG`, the empty part
  of a line's height; `overhang` in `pageStarts`). The bookmark list
  opens from "Yer imleri (n)" in the options panel. "Kopyala" and
  "Paylaş" are two links in the word's sheet; copying uses
  `expo-clipboard` (approved by the owner, only in
  `src/device/clipboard.ts`): **needs APK 1.9.0**. The fast-scroll
  handle is a thin line (3 px, muted) that turns to ink when touched and
  shows how far through the text it is ("%42") in a small label beside
  it.
- **Page turns** (the owner said yes to the packages 2026-12-28):
  "Sayfa geçişi" in the reader's options panel (`reader.turn`, default
  `slide`) chooses between pages side by side ("Kaydırma"), a page that
  slides away over the next one, which lies still ("Üstten", like the
  slide of Apple Books: `src/components/PageSheet.tsx`, driven by the
  pager's offset `stripAt` on the native side, a thin shadow at the edge
  only while the page moves; seen in the browser with the order of the
  pages set by hand), and a real curl ("Kıvrılma",
  `src/components/PageCurl.tsx`). The curl: `@shopify/react-native-skia`,
  `react-native-reanimated` with `react-native-worklets`, and
  `react-native-gesture-handler` (all MIT, used only there; **needs APK
  1.10.0**). The pager is not pulled then: a sideways pull takes a
  picture of the page (`makeImageFromView` of the page's own view,
  `pageViews`), a shader curls it on a canvas over the pager
  (`src/reader/curlShader.ts`: the paper wound once round a cylinder,
  its back, its shadow) and the pager is put on the other page at once
  under the picture (`stepPage`); for a turn back the page before is the
  picture and a picture of this page lies under it. The finger is
  followed on the interface thread (`src/reader/curl.ts`, tested: where
  the edge is, how the fold leans, when a let-go page turns). Without a
  picture the page simply changes. The browser has no curl
  (`PageCurl.web.tsx`, the choice is not offered there). The shader was
  drawn in Node with CanvasKit and looked at, and the Android bundle was
  exported; **the curl itself was never run**: the first try is the
  owner's phone. If it misbehaves, the other two turns do not touch it.
  The arrows of the page bar still slide the pager.
  The owner saw the pages out of place and a turn shake and stick after
  changing the kind of turn (2026-12-31). Likely cause, not reproduced:
  a page of "Üstten" is moved by the pager's offset on the native side
  and kept that place when the style was taken away. The pages are now
  built anew when "Üstten" is switched on or off (the key of
  `PageSheet`). The owner thinks it is gone (2026-12-31).
  On the phone (the owner, 2026-12-29) the curl works and is smooth.
  Two things found there: the distance gone is zero when gesture-handler
  recognises a pull, so the way is read from where the finger came down
  (`downX`); and a second pull while the page before was still coming to
  rest was lost, so such a pull now ends that turn at once and begins
  the next (`restart`, `turnId`, `goal`; the owner sees no fault, 2027-01-01).
  The waits at the start of a pull were cut to one or two frames and a
  pull is recognised after 8 px (the owner asked for less delay).
- **How the reader opens** (2026-12-31, after the owner saw a text and a
  chapter being laid out and shaking as they opened, then, after a first
  fix, a blank screen, a black band at the bottom and a wait of a second
  or two). Two causes found in the code. The stack's own header was
  switched off by the reader itself, so it stood for a frame whenever the
  screen first showed something else (a chapter or an own text being
  found) and its going resized the screen: `headerShown: false` is now
  set in `src/app/_layout.tsx`, keep it there. And the kept settings
  (type size, mode, kind of turn, settle times), the kept place, the
  read mark and the bookmarks arrived after the first frame and changed
  the page: the screen component now reads them all (`readStart`) while
  it finds the text and hands them to `Reader` as `start`, which begins
  with them; nothing of it changes after the mount. Do not hold the page
  back with a flag set after the mount: the lines are laid out by then,
  no layout report follows, and the reveal waits its whole limit (the
  first fix did that). The opening fade is 200 ms. In the browser, page
  mode at a kept place: about 70 ms from the mounted reader to the first
  words, about 230 ms to full. Not confirmed on the phone.
  The same day the owner found a text left on its last page opening
  empty in page mode until a page was turned. Not reproduced in the
  browser. Likely cause: what follows the text gets a page of its own
  only once its height is measured, the pager is sent to that new page
  in the same moment and Android keeps it within what it held, a page
  short, where nothing is drawn. Whenever the reader places the pager
  its reports are now quiet for a moment (`stripQuiet`; an arrow ends
  the quiet) and it is put in place again after 50, 200 and 500 ms. The
  owner confirmed on the phone that it is gone (2026-12-31).
  The bar of the page mode took the phone's swipe up from the bottom
  edge for a touch and opened the page under the finger (the owner,
  2026-12-31). A touch on the bar is no page yet (`scrubTouch`): the
  pages follow once the finger has gone 6 px sideways, a finger lifted
  in place opens the page there, a finger that goes 10 px up or down
  first is ignored, and a touch the phone takes away puts the reader
  back where it was. The owner confirmed on the phone that it works
  (2027-01-01).
  The owner still saw a bare screen before a text (2026-12-31, later).
  The opening is now timed on the phone (`src/reader/openTimes.ts`, from
  the touch that asked for it, noted in the root layout, to the page
  beginning to show; kept as `reader_open`, shown at the end of the
  settings in test builds). In the browser on a processor slowed six
  times the page began to show after 1.7 to 2.0 s, and the reader was
  drawn three times first. Done: the saved words are read with the rest
  before the mount (`start.saved`; they came after it and drew every
  marked line again); what the reader measures of a page (height of the
  reading area and of the header, page width, top of the first paragraph,
  height of what follows the text) is kept on the phone for the 60 texts
  opened last (`src/reader/frameCache.ts`, tested;
  `src/db/frameStore.ts`, kv-store, read at once) and the reader starts
  with it, so the first frame is the page as it stays (a number that no
  longer fits is put right by the measurement; in scroll mode the kept
  place is asked for again while the text gets its height,
  `placeAgain`); `Reader` is memoised and sets no screen options; while
  the text is found the screen shows the header on paper
  (`ReaderShell`), and the text fades in under it. Slowed six times the
  page now begins to show after about 0.65 s, of which 0.3 s is the
  database in the browser. On the phone (the owner, 2026-12-31, a text
  of 800 words opened before): screen 35 ms after the touch, text found
  64, reader mounted 120, page beginning to show 158; the owner is
  content. The database takes about 30 ms there: a cache of the settings
  and places in memory is not worth building.
  The options panel has
  "Tam ekran" (finding 8 of the second review: a full page has no empty
  paper to tap); in page mode a tap where the header or the page bar was
  brings them back. The user-facing word is "filtre", not "süzgeç" (the
  owner); the state chip says "Devam eden" (the owner keeps it, 2027-01-01).
- For one hand (the owner, 2027-01-01, who found the top bar hard to
  reach): the reader's options panel opens at the foot of the screen
  (above the page bar in page mode; under the header only while a bookmark
  is named, because of the keyboard) and also holds the reading mode and
  the type size. It is opened from the header as before, from a button in
  the page bar, and in scroll mode from a round button at the lower right
  beside the fast-scroll handle (away while a word is picked). The home
  tab ends with links to the weekly summary and the settings. The top
  bars are unchanged. Seen in the browser, not on the phone.
  Later the same day (the owner): the header's four controls (mode, the
  two "A", options) are gone, the header is the back arrow and the title;
  mode and size are in the panel only. The round button shows itself when
  the page is touched or scrolls and goes three seconds after the last of
  either (`wakeFab`, `FAB_STAY_MS`), and stands 44 from the edge.
  Then the panel became a rail (the owner chose it from three drawn
  proposals, 2027-01-01): a strip of signs 44 wide that stands up from
  the options button (the round one in scroll mode, the page bar's in
  page mode) and ends in a filled close button: full screen, bookmark,
  kind of turn (page mode only), reading mode, type size, theme. A sign
  opens its few choices in a small box to its left (`section`,
  `railItems`, `pressRail`); the theme is four round swatches in each
  look's own colours (`palettes`). The box stands under the header while
  a bookmark is named. The owner means to adjust it after trying. Seen in
  the browser in both modes and the dark look; not the naming, not on the
  phone.
- A tap on a word picks that word alone (the owner, 2027-01-01): a tap on
  a second word of the same sentence no longer adds to the selection,
  since the phrase a word belongs to is offered anyway. Several words are
  picked by holding a word and sliding. The camera add still takes taps
  one after another (no phrase is offered there). Not seen on the phone.
  Later the same day: a word is picked only when the finger rested on it
  for 110 ms (`PICK_MS`); a quicker touch counts as a tap on the paper
  (it lets a selection go, or puts the bars away). The length is a first
  guess, to be set with the owner on the phone.
- Five type sizes (16 to 28). The rail's size box has five "A", small to
  large, that choose a size directly, the chosen one tinted (2027-01-01;
  for a few hours there were three sizes, the owner took that back). Not
  seen in the browser or on the phone.
- **Typefaces of the reader** (the owner chose five from numbered
  samples, 2027-01-01; `src/reader/fonts.ts`, kept as `reader.font`): the
  phone's serif as before, Inter, EB Garamond, Raleway and Courier Prime.
  The four are files of the app (`assets/fonts`, regular and bold, SIL
  Open Font License, each with its licence text beside it), loaded with
  `expo-font` the first time they are asked for (`src/device/readerFonts.ts`;
  `readStart` loads the kept one before the reader is built, and falls back
  to the serif). Only the text and its title change (`inTypeface`: bold is
  the bold file, never a weight asked of the regular one); headers, sheets
  and the other screens keep `readingFont`. Every typeface has word widths
  of its own (`getWidthCache` with a slot), so a change measures the words
  once and going back finds them. Chosen in the rail ("Yazı tipi", the
  names set in their own faces), with the fade of a size change. EB
  Garamond looks smaller at the same size, and Courier Prime leaves many
  lines unjustified (the gap rule). A change of typeface builds the
  reader anew (`round` in the screen, `onTypeface`): changed inside a
  standing reader the page stayed empty on the owner's phone, cause not
  found, while opening the text again showed it. The typefaces are loaded
  a moment after the app starts (`src/app/_layout.tsx`). Seen in the
  browser in both modes; the rebuild not on the phone (whether the update alone brings the
  files to APK 1.10.0 is not known: `expo-font` is in that APK).
- **Designs of the whole app** ("Temalar", asked by the owner
  2027-01-02, who means to have three or four and let the reader choose):
  a design is apart from the five looks. `Design` (`classic`, `museum`, `brand`, `nature`, `winter`) is
  kept with kv-store (`src/db/designStore.ts`) and handed out by the theme
  (`useTheme().design`, `setDesign`); a box at the end of the home tab
  leads to `src/app/themes.tsx`, where one is chosen. The first extra one
  is "Müze" (chosen from drawn proposals, the tenth): in the light look it
  has a palette of its own (`museum` in `theme.tsx`; the other looks keep
  theirs), the home tab opens with a painting that darkens behind the day
  and ends in the page's colour (`museumHero`), a book of the app has a
  ticket for a cover (`BookCover` with `book` and `year`: a painting, its
  number and year, the title in capitals, a dotted line, the author; five
  grounds), the books tab shows the tickets three in a row, and a text's
  row has a painting under an arch. The paintings are reduced copies from
  the open collection of The Metropolitan Museum of Art
  (`content/museum/`, 17 files, about 580 KB; `SOURCES.md` names each
  with its object number). Each record said `isPublicDomain: true`; the
  museum's Open Access policy page refused automated reading and was not
  read in a session: the owner is to read it before a store build. The
  museum is named in the themes screen. Not built from the proposal: the
  arched tab bar, the large day in two lines. A new book needs a painting
  in `MUSEUM_COVERS` (without one it keeps its own cover) and a new design
  its entry in `DESIGNS`, both language files and the themes screen. Seen
  in the browser (light look: themes screen, home, books, a book, texts);
  not the dark looks, not on the phone (the gradient over the painting
  and the dotted line may differ on Android).
  Then built (the owner asked for the rest): the tab bar of the museum
  design stands under arches, the open tab filled with ink and its sign
  in gilt (`tabBarItemStyle` in `(tabs)/_layout.tsx`, `ARCHES`), and the
  day is large in two lines over the painting. Seen in the browser; the
  arches on Android not.
  Later the same day: a topic has three to five paintings and a text
  takes one by its id (`museumPicture`; the owner found the seven
  repeated too often), 33 files, about 950 KB. **"Brand"** is the third
  design (chosen from the eleventh drawn proposal): in the light look
  beige, cream cards and brown-black ink as the accent, no gold (`brand`
  in `theme.tsx`); a book's cover is a square photograph over its number,
  the title in capitals and the author in italics, on cream, beige or
  brown (`CARDS` in `BookCover`); the home tab's book box is the title on
  a beige panel beside the photograph (`brandPanel`, `split`); a text's
  row has a square photograph of its topic (one a topic, so they repeat).
  The photographs are nineteenth-century ones from the same museum's open
  collection, cut square and toned brown (`content/brand/`, 16 files,
  about 550 KB, `SOURCES.md`; the same note on the policy page holds).
  Not built from the proposal: numbered rows and capitals in the texts
  list, underlined filters, sharp corners on the other boxes, the day in
  capitals with an italic weekday. A design with covers of its own shows
  the books three in a row. Seen in the browser (light look), not on the
  phone.
  **"Forest"** (id `nature`; shown as "Nature" for a few hours, renamed at the owner's word) is the fourth design (2027-01-02; the owner gave an example
  picture after two drawn proposals were refused as stifling): in the
  light look (`forest` of the theme) a forest lies behind the tabs
  (`content/nature/forest.jpg`, drawn in `(tabs)/_layout.tsx` behind the
  navigator and again in each tab's header, so that the two meet), the
  home tab's page is clear over it with the day in cream, the other tabs
  are a cream page that begins under the header with round corners, and
  the tab bar is the floating one in dark green. Palette `nature` (cream,
  dark green as ink and accent), `natureForest` for the type over the
  forest. A book's cover is a landscape with the title on a cream label
  (`NATURE_COVERS`; chosen as landscapes, not for the book's content), a
  text's row has a landscape (`naturePicture`, only loosely by topic).
  The pictures are paintings from the Met's open collection
  (`content/nature/`, 27 pictures, about 1.2 MB, `SOURCES.md`; the same
  note on the policy page holds); the owner's example picture is not
  used. Seen in the browser (light look: home, texts, books); not the
  review and words tabs closely, not the dark looks, not on the phone
  (the gradient over the forest may not be drawn on Android).
  **"Winter"** is the fifth design (2027-01-02; the owner gave a palette
  over a snowy mountain and a travel site as references and approved the
  twentieth sheet): palette `winter` (snow white, steel blue, navy as ink
  and accent, boxes with a radius of 14). The designs with a picture
  behind the tabs share `scene` of the theme (`Scene`: ink, tab bar,
  ground, how much of the height the picture takes, shades, `plain` for
  titles in a bold sans face; `forest` is true for both): Winter's
  mountain takes the upper 0.64 of the screen and ends in steel blue. A
  book's cover is a photograph over a white panel with the number, the
  title in bold sans and "by" the author (`WINTER_COVERS`); a text's row
  has a mountain photograph (`winterPicture`, not matched to the topic).
  The pictures are nineteenth-century photographs from the Met's open
  collection, toned blue in a session (`content/winter/`, 25 pictures,
  about 790 KB, `SOURCES.md`; the same note on the policy page holds);
  the owner's reference pictures are not used. Only the tab titles are sans; the day of the home tab and the titles
  inside the boxes stay serif (the owner chose the home tab so from a
  screenshot). Seen in the
  browser (light look: home, books); not the other tabs closely, not the
  dark looks, not on the phone.
  **The floating tab bar lies over the page since 2027-01-03** (the
  owner: no opaque ground around it, corners less round, its signs in the
  middle): in the classic light look and in the designs with a scene it
  is `position: 'absolute'` (`FLOAT_BAR` in `src/components/tabBarRoom.ts`:
  62 high, radius 22, 14 from the sides), the lists scroll under it and
  leave `useTabBarRoom()` at their foot (home, texts, words, books, a
  book's screen); the review tab ends above it as a whole (its buttons
  stand at the foot). A new tab screen must add that room. Seen in the
  browser (classic and Winter); not on the phone.
  **The main design is black and white since 2027-01-02** (the owner
  chose it from drawn proposals, the fourth of the thirteenth sheet, and
  it replaces the cream and gold of "The look since 2027-01-02" in the
  light look of the `classic` design): a light grey page, white boxes
  with a radius of 24 and no edge, shadow or glass (`boxLook` for the
  `light` palette), black ink as the one accent, no round signs in the
  home tab's boxes, and a black tab bar with round ends that stands
  clear of the edges (`mono` of the theme: the classic design in the
  light look; the bar stays in the flow, nothing scrolls under it). The
  museum and brand palettes keep their own edge and shadow. The nine
  covers of the app's books are new (the owner gave a reference picture:
  white paper with the title, a photograph with a torn upper edge under
  it): the title in EB Garamond bold, a short rule, the author, the
  book's number, and a grey photograph that fits the book, from the Met's
  open collection (`content/books/covers/<id>.jpg`, `SOURCES.md` there;
  drawn by a script that stayed in the scratchpad; the `.svg` files are
  the series before). A new book needs such a cover. The pictures beside
  the texts are in the same manner without lettering (the owner, the same
  day, from a numbered sheet): two a topic and three for a story
  (`content/topics/<topic>-<n>.jpg`, `SOURCES.md` there), and a text
  takes one by its id (`topicPicture`). A book without a
  picture has, in the classic design, a plain binding: dark or light grey in turn, a black spine, a
  white label with the title and the author (`BINDINGS` in `BookCover`;
  the cloth binding in twenty colours stays for the other designs). The
  other four looks are unchanged. Seen in the browser (five tabs, light
  look); the binding not, the phone not.
- **Highlighter and notes** (asked by the owner 2027-01-02, apart from
  the saved words and the translations): the rail's brush takes the pen
  and shows a bar of its own at the lower left (four colours, the list
  with its count, a check mark that puts the pen away). With the pen in
  the hand a finger slid over the words marks them, over lines,
  sentences and paragraphs (`strokeAcross`), live, and the stroke is kept
  when the finger is lifted; nothing is picked meanwhile. In scroll mode
  a stroke begins sideways (a finger that sets off up or down scrolls);
  in page mode the pager and the curl are off while the pen is in the
  hand, and pages are turned with the arrows. A highlight is a run of
  words of one sentence (`highlights`, migration 17,
  `src/db/highlights.ts`; rules in `src/reader/highlights.ts`, tested):
  a stroke that touches or overlaps older ones of the sentence becomes
  one with them in the new colour and keeps their note. A tap on a
  highlight with the pen in the hand opens its box under the header (the
  words, the colour, a note of up to 1,000 characters, remove); the list
  leads to each and shows the notes. The colours are palette keys
  (`markYellow` and so on; see-through in the three dark looks). The
  marks reach the lines as `marked` of `BlockWords`, and a paragraph
  whose marks did not change keeps its array (`markedKeeper`). They stay
  on the device, not in the backup. Not built: a sign in the text that a
  highlight has a note, reaching the note with the pen put away, marks
  in the title. Seen in the browser in scroll mode (light look); not page
  mode, not the dark looks, not on the phone. In the browser preview a
  touch at the end of a text lands about 50 px too high, for picking a
  word as well (seen 2027-01-02, older than this change, cause not
  looked for; the owner has not seen it on the phone).
- Two fingers on the page set the type size (asked by the owner
  2026-12-29): the reader's own touch handlers see the second finger,
  stop the page from scrolling or turning (`dragging`) and step the size
  each time the fingers are a sixth further apart or a seventh closer
  (`pinchStep` in `src/reader/fontSize.ts`, through `changeFontSize`, so
  the page fades as for the buttons). Not seen in the browser or on the
  phone.
- A second review of the whole interface by an agent (2026-12-29, asked
  by the owner; 337 screenshots of the browser preview in three themes
  and landscape, 62 findings, the report stayed in the scratchpad). The
  owner has the five gravest put right first and goes through the others
  group by group: do none of them unasked. Done: the sheet of a word
  picked low on a page stands under the header, not behind it; a touch
  beside the open options panel closes it and does nothing else, and so
  do a change of mode and a turn of the phone; `show` of `useHidingBar`
  takes no place and only ever raises its base (setting it back counted
  as a way down, so after pages, then scrolling, then a tap on the title
  the header stayed away); the read button says "Okundu · geri al" with
  one check mark; a `Chip` is one line cut with an ellipsis and never
  wider than its row (the chips after a review). The owner's word the
  same day: a saved word is marked wherever it occurs in a text, and a
  saved phrase too, where its words stand together in the saved form
  (`savedWordIndexes`). Seen in the browser, not on the phone.
  Second group, the reader (the owner, 2026-12-29): bookmark, copy and
  share are three icons in the head row of the word's sheet beside the
  speaker, so the translation link follows the meaning; the sources
  under a text are folded behind "Kaynaklar (n)" and "Okudum olarak
  işaretle" is the primary button until the text is read; a row of the
  bookmark list says where it is (page or share, and the words there);
  a notice in page mode stands above the page bar; the jump row has no
  ten-page steps under 20 pages; the bookmark sign is 10 px at 3 px
  from the edge; the panel says "Buraya koy" in scroll mode. Then, at
  the owner's word: the header's five controls are 44 wide and the
  large "A" is a weight lighter, so the two letters have strokes alike;
  the word's sheet has a 1 px edge in `sheetEdge`, a palette colour
  plainer to see than `border` in the two dark looks. Left as they are:
  the fast-scroll handle's place (the owner set it for one hand), a
  label for the scrub bar, and the line length in landscape (the owner
  said no to a narrower column, 2026-12-29).
  Third group, the review screen (the owner, 2026-12-29): the row
  above the progress line is always 44 high and a card keeps the place it
  had when it is answered (`aboveAt`: the room above it is fixed, the
  answer grows downwards and scrolls); the speaker stands in the label
  row, so the sentence has the whole width; a phrase is marked as one
  piece, spaces included (`GlossedSentence`); "Devam" says only that, the
  grade and the wait are a muted line under it; the build card has an
  answer area in `inset` of two lines, tiles 44 high, a used tile leaves
  an empty box; the end screen says "yarın" or "bugün 18:40" (`dueDay`),
  its missed rows are 44 high with two lines of meaning, and free
  practice is a labelled part of its own: the sentence, the chips, then
  the button as a secondary one; the tab's badge stands beside the icon.
  Seen in the browser in free practice (not the build card, not the
  badge). The same day: the two "A" of the reader's header lean towards
  each other inside their boxes of 44, and the pages follow the finger
  on the bar of the page mode (`scrubTo` jumps as the page under the
  finger changes; the place before is kept once for "back to where I
  was"); seen in the browser, the speed on the phone is not known.
  On the phone the reader then went to and fro between two pages (the
  owner, 2026-12-30): the pager reports each place it was put a moment
  late, and a late report was taken for a pull. While the bar is used
  the pager's reports are quiet (`stripQuiet`, as after a rotation).
  The fault was not reproduced in the browser; the owner confirmed on
  the phone that it is gone (2026-12-31).
  Fourth group, the words tab (the owner, 2026-12-29): a row shows at
  most two lines of the sentence and two of the meaning (upright,
  muted) and one line of source and next review ("The Piano Upstairs ·
  tekrar 13 Oca"; the date added is no longer in the row, a long title
  is cut at 28 characters), about five entries a screen; in selection
  mode the top part stays as it is and the count, "Tümünü seç",
  "Vazgeç" and a compact "Sil (n)" stand in one bar at the bottom; in
  the word's sheet "Sil" stands at the right end of its row and the
  button says "Tamam"; an empty list is an `EmptyState`
  (`src/components/EmptyState.tsx`: title, one sentence, one action),
  used in the words tab only so far. On a review card a touch beside
  the sentence shuts the looked-up word (`closeSignal` of
  `GlossedSentence`, counted by a `Pressable` around the card area).
  Seen in the browser, not on the phone.
  Fifth group, the quiz and the forms (the owner, 2026-12-29): the
  quiz's result says "5 / 10" as the large figure with "%50 doğru"
  muted under it, a missed question also shows the user's own answer,
  the inset is that of a review card, and a question about a sentence
  is labelled "Soru n" (its line under the sentence already asks). In
  the add-word form and the camera add the optional book name is the
  last field, and a complaint stands under the field it is about
  (`errorAt`); in the import screen a complaint about the file or the
  text stands with them, one about saving at the button. A pick on a
  scanned page has the `selected` tint, not the tint of a saved word.
  The opening lines of the camera add and the import are two lines.
  The camera add's panel stays in the flow (laid over the page it might
  go under the keyboard). Seen in the browser: the add-word form and a
  quiz question; not the quiz result, not on the phone.
  Sixth group, the home tab (the owner, 2026-12-30): every section
  label has the rule; the text to go on with is a row ("Kaldığın
  metin": title, "%88 okundu" as words and not at 0, a compact "Devam
  et" button at the right) without the progress line; "Bugünlük tekrar
  tamam." has the link "Serbest çalış" under it; the tab headers' title
  stands at 24 like the content under it
  (`headerTitleContainerStyle`), the last icon likewise. Seen in the
  browser, not on the phone.
  Seventh group, the texts tab (the owner, 2026-12-30): under
  "Benimkiler" a text or a scanned page is deleted by a long press on
  its row (the trash icons are gone; one muted line at the end says so
  and says once that these stay on the phone), a scanned page shows its
  time beside the date, the chip has no count, and "Sana göre" in a
  row is regular weight. Not done: the number of words saved from a
  page (an entry does not point to its page), and the chip "Yarım" is
  unchanged. Seen in the browser (not the long press), not on the
  phone.
  Eighth group, the books (the owner, 2026-12-30): a row of the books
  tab has a cover 64 wide and three lines, the third with the chapters
  read ("C1 · 3 / 12 bölüm", "Bitti") and no progress line, about six
  books a screen; the book screen tells a whole book in hours ("13 sa
  23 dk") and has "Tümünü indir" as a compact secondary button under
  its sentence. Seen in the browser (no book begun there), not on the
  phone.
  Ninth group, settings, backup and the first questions (the owner,
  2026-12-30): a settings row that leads somewhere has a chevron; the
  reading history is a row with its sentence and a compact
  `dangerQuiet` button; a row with a switch is pressable as a whole; a
  refused notification permission has the link "Bildirim ayarlarını
  aç" (`Linking.openSettings`). The backup rows look like settings rows
  (title 16, chevron), and the wheel and the message of an action
  stand in its own row. In the first questions an unchosen level is
  ink with an outlined mark; a `Chip` is at least 44 wide. Seen in the
  browser: settings and backup; not the first questions, the
  permission link or the phone. The summary was left as it is.
  Last group, across the screens (the owner, 2026-12-31): the tab labels
  and the badge are 12 px; a header icon of the tabs is 44 high; `muted`
  is darker in the light look and lighter in "Loş", so that small muted
  type has a contrast of at least 4.5 on the page, on `inset` and on
  `selectedCard` (keep that when a palette changes); the two delete
  dialogs of the words tab say that the review progress goes too; the
  empty lists of the texts tab and the books tab are an `EmptyState`.
  Seen in the browser (the light look), not on the phone. The owner
  looked at everything of the earlier groups on the phone the same day:
  all fine. The review's groups are done.
- A row or button looks pressed only after the finger has rested on it
  for 130 ms (`PRESS_DELAY` in `src/components/pressDelay.ts`, as
  `unstable_pressDelay` on every `Pressable` with a ripple; the owner,
  2026-12-30: a row flashed under a finger that began to scroll). Give
  it to any new pressable with a ripple. Not seen on the phone (the
  browser has no ripple).
- **Five tabs** (asked by the owner 2026-12-27): "Ana sayfa", "Metinler",
  "Kitaplar", "Tekrar", "Kelimeler". The app opens on the home tab
  (`src/app/(tabs)/index.tsx`, header "Readdy"): the text to go on with
  (the "Devam et" strip left the texts tab), today's cards with a button
  to the review, three texts to read next (by the first questions'
  answers, else the first unread ones), one book (`pickBook` in
  `src/content/home.ts`, tested: the unfinished book opened last, else
  the first of the user's level, never a finished one) and this week in
  four numbers with a link to the weekly summary. Every part leads to its
  tab; nothing new is stored. Since 2027-01-01 the order is book, text
  to go on with, today's cards, texts to read next, this week (the
  owner). The same day the parts became boxes (the owner chose it
  from drawn proposals: each part a bordered box on `surface` with its
  small label, a round sign and its own button or link, so that none
  reads as a line under the book; the book's cover is 64 wide and its
  button opens the next chapter), and the tab's header shows the day
  ("1 Ocak Cuma") in place of "Readdy". Seen in the browser without a
  text begun or a card due; not on the phone. Then, at the owner's word
  ("buzlu cam", chosen from five drawn depth treatments; it departs from
  "no decoration" on this one screen): the home tab's page carries three
  soft lights (`glowA`, `glowB`, `glowC` of the palette, radial gradients
  as `backgroundImage` of the scroll view) and the boxes are half seen
  through (`glass`, `glassEdge`). No blur package: behind a box is only
  that light, so a blur would change nothing. The tab bar and header
  stay solid. Seen in the browser in the light look only; whether
  Android draws the gradients is not known (without them the page is
  plain paper). The owner saw no glass on the phone and wanted
  the light in the book's colours: a book has `tones` (two colours of
  its cover, set by hand in `content/books/index.ts`; give a new book
  its own), mixed half into the page colour (a third in the dark looks;
  `src/components/mix.ts`), and the light lies on a plain view around
  the scroll view, stronger than before. Seen in the browser; the phone
  not confirmed.
- **Glass bars** (the owner asked, 2027-01-01, after being told it needs
  a package and a new APK): `expo-blur` (MIT, part of Expo), used only in
  `src/components/Glass.tsx`: a blur in the page's colour (`glassBar`)
  over a `BlurTargetView` (Android blurs that view; before Android 12 it
  is a half clear sheet without blur). The home tab has no stack header:
  it draws its own bar (the day, the settings gear) as glass over its
  page, status bar included, and the boxes scroll under it. In the
  reader's scroll mode the header and the cover of the status bar are
  glass over the text (`underRef` on the view around the scroll view).
  **Needs APK 1.11.0.** Seen in the browser (light look); never on the
  phone: watch the reader's smoothness there, the blur is drawn anew
  while the text moves under it. If it stutters, drop `Glass` from the
  reader's header (`overHeader && styles.headerClear`) and keep the home
  tab's. On the phone (the owner, the same night, APK 1.11.0): the
  home tab's light was gone (it lay on the blur's target; it is on a plain
  view inside it now), the day was not to stay (it scrolls away with the
  page; only the status bar's room is glass), and the reader's hidden
  header showed through the clear cover of the status bar (the header
  fades as it leaves, `opacity` of `useHidingBar`, and its own glass
  begins under the status bar). Not confirmed on the phone.
- **A cover set in type** (a book without a picture: the user's own
  books; the owner chose it from drawn proposals, 2027-01-01): a cloth
  binding in one of twenty earth colours the owner put together
  (`src/components/coverTones.ts`, tested: `COVER_TONES`, `coverTone`),
  a darker spine at the left, a thin frame (light gilt on a dark cloth,
  bronze on a light one) and a cream paper label with the title and the
  author in dark ink, because lettering on the cloth itself was hard to
  read. The colour goes by the own book's row id, so each new book takes
  the next colour (`tone` of `BookCover`; without it the title decides).
  The colours are the book's own and the same in every look. Over the
  colour lie a fine grain (`assets/cover-cloth.png`, a tile made in a
  session) and a sheen (a gradient as `backgroundImage`; whether Android
  draws it is not known), and the label is set in spaced capitals. Drawn
  as a sheet and approved from it; the component itself was not seen in the
  browser or on the phone. The home tab also offers a book of the user's
  own once it is begun (the unfinished book opened last, the app's or the
  user's; `ShelfBook` in the home tab), and its light then takes the
  cover's colour and the gilt; an own book with a cover picture gets the two
  colours its picture is mostly made of (`coverPalette` in
  `src/import/coverPalette.ts`, tested; the pixels from a small copy drawn
  by Skia, `src/device/coverPixels.ts`, never run in a session; worked out
  the first time the book stands on the home tab and kept by the file's
  name, `src/db/coverToneStore.ts`). Its chapters are taken in the order of their row ids.
  Not seen in the browser or on the phone. The light in the
  book's colours is the home tab's alone (the owner, 2027-01-02, who had
  it behind every tab for a few hours and took that back;
  `usePageLight` in `src/components/pageLight.ts`); the other tabs are
  plain paper. The same day the lettering of a cover set in type was made
  smaller, the author's name always smaller than the title, and it no
  longer grows with the phone's font size; a title with a long word is
  set smaller still, by the room of the label's line, so that the word is
  not cut in two (seen in the browser on covers 64 and 120 wide, whose
  serif is wider than the phone's; not on the phone, where
  `adjustsFontSizeToFit` also plays a part). On a cover 64 wide the
  author's name is under 3 px and cannot be read: the row beside it
  names the author. The books are a tab of their own
  (`books.tsx`): a list with cover, author, year, level and how many
  chapters are read, in place of the grid of covers. The texts tab
  (`texts.tsx`) keeps two chips, "Metinler" and "Benimkiler". Seen in the
  browser (where the kept answers do not persist, so the suggestions by
  level were not seen); not on the phone.
- A book opens inside the books tab, with the tab bar (asked by the owner
  2026-12-31): the tab is a stack of its own (`(tabs)/books/_layout.tsx`,
  `index.tsx`, `[id].tsx`, route `/books/<id>`) without a header; the
  header stays the tab's, and the book screen gives it a back arrow while
  it is open (`setOptions` on the parent). A press on a tab leads to its
  first screen: the books tab to the list from its start, the texts tab
  to "Metinler" from its start (`tabPress` listeners in the screens). A
  book opened from the home tab goes back to the list of books. Seen in
  the browser, not on the phone.
- Before an answer the review card's buttons ("Bilmiyorum", "Kontrol
  et", "Cevabı göster") stand right under the card, 44 high, with the
  quiet link (first letters, cannot listen) under them, not at the
  bottom of the screen (the owner, 2026-12-27: too low and too big).
  "Devam" after the answer stays at the bottom.
- `createScheduler` takes an answer given before the card's last answer
  (the phone's clock was set back) as given at that last answer: the
  engine throws otherwise and the review stood still (found 2026-12-27
  in the browser preview, whose kept data was ahead of the clock).
- The settings have "Okuma geçmişini sıfırla" (asked by the owner
  2026-12-27; `clearReadingHistory` in `src/db/readingPositions.ts`):
  after a confirmation it forgets the kept places and the "read" marks
  of every text; saved words, bookmarks and quiz results stay.
- The texts tab (reworked 2026-12-22 and again 2026-12-25 at the owner's
  request, who found it cluttered; rules in `src/content/shelf.ts`,
  tested; since 2026-12-27 the books and the "Devam et" strip are in
  tabs of their own, see "Five tabs") had three parts chosen by chips:
  "Metinler", "Kitaplar" (the
  covers, with level and number of chapters) and "Benimkiler" (the user's
  own texts and the scanned pages under two headings, each with its add
  button). "Metinler" shows one thin "Devam et" strip, the text opened
  last and not marked read, the user's own or a chapter among them (the
  reader notes every opening in `reading_positions`, `noteTextOpened`),
  with a line for the share read; then one row with the level filter
  (all, B1 to C2) and a funnel that opens the state filter (unread,
  started, read; a second tap clears it; the row stays open while a state
  is chosen), kept with `expo-sqlite/kv-store` (`src/db/shelfStore.ts`)
  and read at once. The list is one list without level headings; within a
  level the read texts come last, in muted type. A row shows level,
  genre, minutes (130 words a minute), saved words, and the share read
  once the text is begun. Whether the kept filter survives a restart was
  not seen in the browser (its store does not persist there): check on
  the phone. Not built, proposed only: sorting, topic tags, search.
- The first opening asks three questions (asked by the owner 2026-12-22,
  who dropped user accounts for now): level, what the user likes to read
  about (the topics and stories) and why they read (`src/app/welcome.tsx`,
  rules in `src/content/profile.ts`, kept with `expo-sqlite/kv-store` by
  `src/db/profileStore.ts`). Each may be left open; the answers stay on the
  phone and can be changed from the settings. The level becomes the level
  filter of the texts tab, and three unread texts of that level, the liked
  topics first (`suggest`), stand first in the list there marked "Sana
  göre" when the filter leaves them in (`suggestedFirst`; not seen in the
  browser, which has no answers kept). The goal is only kept.
  The tab layout sends a user without answers to `/welcome` from an effect
  (a `Redirect` there did nothing in the browser). Not yet seen on the phone.
- Every in-app text has a `genre` (`story`, `real`, `article`; checked:
  `real` exactly when it has `sources`). The three early sample pieces
  without sources (`why-we-forget-new-words`, `the-map-of-quiet-places`,
  `the-repair-cafe`) are `article`, the choice awaits the owner's word.
  A text that is not a story also has a `topic` from a fixed list (asked
  by the owner 2026-12-22: technology, science, history, geography,
  nature, society; described in `docs/content/topics.md`), shown in its
  row; a story shows "Hikâye". The topics of the 26 texts were set in a
  session and await the owner's word; new texts get one when written. The
  "Taslak" badge is no longer shown in the list (the owner, 2026-12-22);
  the draft status and its rules are unchanged.
- All the tabs are built when the app starts (`lazy: false`) and load
  their data then, not on the first visit: the owner saw a tab being laid
  out (2026-12-22). A tab reads everything before it shows anything. The
  review tab keeps an unanswered card as it is when the tab comes back.
- Screens change by the app's own fade (the owner, 2027-01-01, so that
  Android and iOS look alike; the stack's `fade`, tried the day before,
  has a length only the phone sets on Android and was hardly noticed):
  the two stacks have `animation: 'none'` and wrap every screen in
  `ScreenFade` (`src/components/ScreenFade.tsx`, through `screenLayout`):
  the content of a screen that is opened or returned to appears in
  `SCREEN_FADE_MS` (200), and a screen that is left is emptied, so that it
  never stands whole for a frame before fading in. The tabs fade among
  themselves in `TAB_FADE_MS` (`src/app/(tabs)/_layout.tsx`); the reader
  is not wrapped, its text fades in by itself in the same 200 ms. Never a
  slide: it would read like a page turn. Seen in the browser (a screen
  opens, going back shows the one before); not on the phone, and not the
  swipe back of iOS, where the screen underneath would be empty while the
  finger pulls.
- **Tablets** (the owner, 2027-01-01: many will use the app on one, and
  no other screen size had been tried): on a screen whose shorter side is
  at least 600 the content is a column in the middle (`src/components/column.ts`,
  tested: `gutterOf`, `useGutter`, `columnStyle`), 720 wide for lists and
  forms, 700 for the reader's page. The tabs take it as `sceneStyle` (their
  header lies inside the column too), the other screens as side padding of
  the stack's `contentStyle` (their header keeps the whole width), and the
  reader adds the gutter to the screen's insets (`sideLeft`, `sideRight`;
  the fast-scroll handle and the cross of an opened figure stay at the
  screen's edge). A phone is never narrowed, upright or turned (the owner
  said no to that, 2026-12-29). Seen in the browser at 820 x 1180 and
  1180 x 820 (tabs, settings, reader in scroll mode with a picked word);
  not page mode, not a real tablet. The owner tries it first and then
  goes on, Android tablets and the iPad looked at separately.
- The app rotates (`"orientation": "default"`). Screens that draw to the
  screen edge add the safe-area insets to their side padding.

### Content

- Texts live in `content/texts/*.json`, already split into paragraphs and
  sentences, so the sentence of a tapped word is never guessed at run time.
- Explanations are in two parts (types and checks in
  `src/content/glossary.ts`). What is true in any language is the `analysis`
  in the text file: every word with its kind (noun, verb, … function) and
  dictionary form, and the multiword units (word positions, kind, dictionary
  form; kinds are phrasal-verb, idiom, fixed-phrase, collocation, grammar).
  The meanings are in `content/glossary/<language>/<id>.json`, aligned by
  position: the sentence translated, per word the meaning here and the meaning
  of the dictionary form, per unit its meaning. `src/content/index.ts` joins
  the two for `EXPLANATION_LANGUAGE` when the texts are loaded
  (`text.glossary`, `text.titleGloss`). A second language is a new folder,
  registered in `content/glossary/index.ts`; the analysis is not repeated.
- The checks compare the analysis word by word with the sentence, and the
  meanings with the analysis, so editing a sentence without its explanation
  fails the tests. A reviewed text must have an analysis.
- Explanations are written with `prompts/annotate.md` in a line format
  (`src/content/draft.ts`) and applied with `npm run annotate`, which writes
  both files. The first three texts were annotated in a Claude Code session,
  mostly by a cheaper model and then corrected; no API key is involved.
- `lookupSelection` answers what a selection is: a word, a unit, a part of a
  unit (the reader offers saving the whole unit) or loose words (each
  explained on its own). The app never makes a meaning up.
- A saved entry's meaning is not copied into the database: `explainEntry`
  (`src/content/meaning.ts`) finds it through the entry's text id, sentence
  and spans, and `meaningOf` puts the user's note first. Excel and PDF export
  use `meaningOf`; the backup file holds only the user's own notes.
- **The word store** (`src/content/lexicon.ts`, asked by the owner
  2026-12-22 as the start of a database that grows): every prepared meaning
  of the texts and of their explained example sentences, found by word form,
  the meaning met most often first (2026-12-22: about 4,100 dictionary
  forms). A form never seen is tried without a regular ending (`stemsOf`,
  only against known dictionary forms). `knownUnits` finds the store's
  units in a sentence without an explanation: only units whose words stand
  together, inflected forms included, no grammar patterns. `peekByForm`
  lives there; the reader shows the units for an own text. Measured on the
  owner's article: 70% of the running words known, 175 units found. Meanings
  from the store were written for another sentence and the screens say so.
  The store has a **prepared part** (2026-12-23, the owner asked to grow it
  in general, not only with academic words): `content/lexicon/en.json`
  holds words and units no text holds, each with one original example
  sentence, and `content/lexicon/<language>.json` their meanings by
  `word|kind` (types and checks in `src/content/store.ts`). They are
  written with `prompts/lexicon.md` (the model chooses the words from its
  own knowledge; no word list is copied, so no licence is involved: NGSL
  and NAWL are CC BY-SA 4.0 and were not used) and put in with
  `npm run lexicon` (`OUT` lists what is known, `CHECK=1 DRAFT` checks a
  draft, `DRAFT` applies it). First round: 12 Opus agents in parallel, one
  per slice of the alphabet and two for units, about 8 minutes, 7,866
  entries (6,606 words, 721 phrasal verbs, 539 other units), about 1.7 MB.
  A prepared meaning is shown after the meanings the texts give. On the
  owner's article the known running words rose from 70% to 83%; what is
  still missing is names, technical terms and derived forms
  ("compression" beside "compress"). The Turkish has not been read by the
  owner.
  A word the store lacks is tried in British spelling (`respell`), then as
  the word it is built from (`rootsOf`, shown with `related` and a note;
  no prefixes and no "-less", the root would mislead), then by the parts
  of a hyphenated word: 86% on the owner's article.
  Ready-made data was looked into 2026-12-23 (a research agent; licences
  read on the primary pages where they opened): nothing with Turkish
  meanings can be bundled (Wiktionary, FreeDict, KeNet are copyleft, PanLex
  non-commercial; Wikidata lexemes are CC0 but thin). For levels only the
  CEFR-J Wordlist (7,799 words, A1 to B2, its own terms: commercial use
  with citation, no share-alike) is clean; Oxford 3000/5000, English
  Vocabulary Profile, Kelly, the Academic Collocation List are not usable;
  Octanove C1/C2, NGSL, NAWL are CC BY-SA. Nothing was added: the owner
  has to see the licence and say yes first.
  The owner approved the CEFR-J Wordlist 2026-12-23: its levels A1 to B2
  are in `content/lexicon/levels.json` by `word|kind` (`levelOf`, shown
  beside a looked-up word in an own text), the terms and the changes made
  are in `content/lexicon/SOURCES.md`, and the settings screen cites it
  under "Kaynaklar" (the terms require the citation: keep it). C1 and C2
  words have no level. Second round the same day (`prompts/lexicon.md`
  version 2 with the kind `function` and two-word compounds as
  `fixed-phrase`): six agents by letters, each given the CEFR-J words the
  store lacked plus words of their own choice, and three by field
  (academic and science; computing, mathematics, engineering; society),
  5,004 entries more: 12,870 prepared entries, about 3 MB with the levels.
  On the owner's article 90% of the running words are known; the rest is
  names, abbreviations and narrow terms.
  Third round 2026-12-24 (the owner asked for a seriously good store,
  other languages too, with parallel agents; two workflows): every one of
  the 12,870 entries was read again by a reviewer (20 slices; 538
  corrected, 36 taken out: false friends, calques, wrong first senses,
  inflected forms entered as words), and 18 Opus writers by field (derived
  words, C1 to C2 vocabulary, phrasal verbs, collocations, idioms, fixed
  phrases, six subject fields) wrote 15,830 new entries, each draft read
  whole by a second agent on the session's model. The writers checked
  candidates against a list of the known words with `grep`. Now 28,664
  prepared entries, about 6.7 MB with the levels; building the store took
  288 ms under Node (not measured on the phone: watch the start time). On
  the owner's article 326 units are found (244 before); known running
  words stay at 90%, the rest is names and narrow terms.
  Fourth round 2026-12-26 (the owner asked for scientific words from
  articles in several fields): about 34,000 abstracts (7 million words) in
  13 fields were fetched (arXiv; open-access abstracts of Europe PMC) and
  only counted: which words and word groups the store does not know and
  in how many articles; no sentence of them is kept and the corpus stays
  out of the repository. 16 Opus writers, one per field or half field,
  chose from those lists and their own knowledge (19,145 lines, 14,482
  after what two fields both wrote was dropped), and 16 second readers
  read every line (about 900 meanings corrected, about 510 entries taken
  out: hyphenated words plain from their parts, chance pairs, plurals,
  terms of one subfield). 13,951 entries were added: 42,615 prepared
  entries. The share of running words the store does not know fell in
  every field (chemistry 11.5% to 5.0%, biology 9.8% to 4.6%, medicine
  8.6% to 3.5%, society 4.4% to 2.4%); the rest is names, abbreviations
  and species. Terms with a person's name are entered in lower case
  ("kalman filter"), generic drug names were kept, and the reports name
  many terms without a settled Turkish form: no specialist has read
  them. The new entries have no Spanish or Portuguese meanings yet.
  `stemsOf` now knows the plurals from Latin and Greek ("spectra",
  "nuclei", "matrices", "hypotheses") and `respell` the American
  spellings of medicine and chemistry ("anemia", "pediatric", "edema",
  "sulfate", "aluminum", "tumor" inside a word).
  **Other languages** (`prompts/lexicon-translate.md`,
  `LANGUAGE_CODE=<code> npm run lexicon`): `content/lexicon/es.json`
  (neutral international Spanish) and `pt-BR.json` hold the meanings and
  example translations by the same keys for all 28,664 entries, each
  slice written by an Opus agent and reviewed by a second one (about 14 to
  48 corrections in a slice of 780). Spanish words without a form common
  to Spain and Latin America (coche/auto, patata/papa, ordenador/
  computadora) are mixed: a native reader has to choose one region. They are drafts no native speaker
  has read, and the app does not load them (not in
  `content/lexicon/index.ts`, so the bundle does not grow); a test checks
  them against the entries. The two languages were the candidates noted
  for M8; the owner has not confirmed the choice. `REPLACE=1` puts
  corrected entries in and drops their meanings in the other languages,
  so that `OUT` with a language code lists what must be written again.
  Agents leave backup files beside their output: collect drafts with an
  exact pattern (`out-[0-9][0-9].txt`).
  The example sentences are used since 2026-12-23 (`storeExamples`, found
  by the picked word's dictionary form, with the place of the word in the
  sentence): the reader shows one under a looked-up word of an own text,
  and a saved word without an explanation (own text, camera, by hand) is
  asked in it as well as in its own sentence (`examplesOf`, marked
  `loose`). The answer side then shows the user's own sentence and says
  the meaning may differ. Not seen in the browser or on the phone.
  Planned, not built: asking a model only for what the store lacks and
  adding the answers to it (needs the server and the owner's decision).
- **Example sentences** (`src/content/examples.ts`, asked by the owner
  2026-12-16 because review kept showing the same sentence): for the content
  words and lexical units of a text worth practising, two original sentences
  with the same meaning are written with `prompts/examples.md` when the text
  is prepared. The English is in the text file (`examples`), the translations
  in the glossary file. `examplesOf` finds them by text, dictionary form,
  category and meaning, so the same word saved from another sentence in the
  same sense gets them too. Words any A2 learner knows, function words,
  grammar units and the user's own-book words have none and keep their one
  sentence.
- An example sentence may be explained word by word like a sentence of the
  text (asked by the owner 2026-12-17): its `analysis` sits beside it in the
  text file and the glossary file holds, in place of the bare translation,
  the translation with the word meanings (`ExampleMeaning`). They are written
  with the same `prompts/annotate.md` and applied with
  `npm run annotate-examples` (keys `e<set>.<sentence>`). Applying
  `npm run examples` again replaces the sets and drops these explanations.
- **Questions after a text** (asked by the owner 2026-12-24, who wants
  them only behind a button: some users just read): a text may carry
  `quiz` (`src/content/quiz.ts`, checked with the text): true or false, a
  choice of four, and what a word of one sentence refers to (the sentence
  copied exactly from the text). The reader shows "Sınav" above the
  "read" button of a text that has one (`src/app/quiz/[id].tsx`): one
  question at a time, the right answer shown, a result with the missed
  ones at the end. Every finished run is kept as statistics (asked by the
  owner 2026-12-24; table `quiz_results`, `src/db/quizResults.ts`): the
  result screen lists the earlier runs of that text, the weekly summary
  shows how many quizzes were taken and the share right. Not in the backup
  file. Written with `prompts/quiz.md` by
  four Opus agents, 272 questions for the 28 texts; not read by the
  owner, not seen in the browser or on the phone. An own text has none.
  The owner offered a publisher's reading book (METU's "Reader at Work")
  as a source of texts: refused, the copyright rule stands; only its
  kinds of exercise were taken as ideas.
- **Books** (asked by the owner 2026-12-25; `src/content/books.ts`,
  `content/books/index.ts`): a book is a title, author, year, level and a
  list of chapters; a chapter is an ordinary text file with `book` set
  (genre `story`, no quiz: the owner wants none in books, checked), so
  reader, saved words and review work unchanged. Chapters are left out of
  the texts list and of "Sana göre"; the texts tab shows "Kitaplar" as a
  row of covers, `src/app/book/[id].tsx` lists the chapters with their
  state, and the reader offers the next chapter after the "read" button.
  A book has a cover of its own (asked by the owner 2026-12-25, who
  doubts that old cover pictures are free of copyright): an original
  design for the book's content, made by an agent as an SVG of 600 x 870
  in flat shapes with title and author set in it, rendered to a PNG with
  Playwright and looked at in several rounds
  (`content/books/covers/<book id>.svg` and `.png`, about 50 KB; the PNG
  is imported in `content/books/index.ts` as `cover`). The app shows the
  PNG (`BookCover`, with a hairline so that a dark cover stands apart in
  the dark theme); a book without one gets a cover set in type. No SVG
  package is needed. Never imitate an existing edition's cover. A chapter is cut with `npm run book-chapter` (SOURCE, ID, TITLE,
  LEVEL, BOOK) from a file holding the chapter alone, and explained in
  parts of about 1,100 words, one Opus agent a part writing a draft in
  the scratchpad and checking it with `CHECK=1 npm run annotate`; the
  parts are joined and applied once. No example sentences for books.
  Books come in batches (the owner: one go would exceed the limits). An
  explained book is about 100 KB for 1,000 words in the bundle, so long
  novels will need the file server first. First book: Oscar Wilde, "The
  Happy Prince and Other Tales" (1888, C1, five tales, 16,150 words).
  Second batch (2026-12-25): Arthur Conan Doyle, "The Adventures of
  Sherlock Holmes" (1892, C1), the first three of its twelve stories
  (`a-scandal-in-bohemia`, `the-red-headed-league`, `a-case-of-identity`,
  24,600 words, 19 agents of about 3.5 minutes each; the others follow in
  later batches). After cutting, sentences split at "Mr." and "No." were
  joined and the section numbers taken out by hand. The parts chose
  different Turkish for the same thing (client, assistant, hansom, place
  names translated or not): fix the recurring words in the brief before
  the next batch, and write "Mr", "Mrs", "Miss" as kind `name`. Third
  batch (2026-12-25): stories four to six (`the-boscombe-valley-mystery`,
  `the-five-orange-pips`, `the-man-with-the-twisted-lip`, 26,100 words, 20
  agents) with the recurring words fixed in the brief
  (`pd/brief-holmes.md` in the scratchpad, gone with the session: its list
  is client müşteri, case vaka, hansom iki tekerlekli kira arabası, cab
  kira arabası, brougham kupa arabası, names of streets, houses and ships
  left in English, "Quite so" Aynen öyle, curly apostrophe before a
  Turkish suffix). The parts still differed on words of one story (pool,
  Lascar, opium den, coat) and were made equal by hand; a wrongly cut
  "26s. 4d." and a wrongly joined "No." were put right, and the emphasis
  marks of a ship's name taken out. Fourth batch (2026-12-25): the last
  six stories (`the-adventure-of-the-blue-carbuncle`, `-speckled-band`,
  `-engineers-thumb`, `-noble-bachelor`, `-beryl-coronet`,
  `-copper-beeches`, 53,600 words, 41 agents in two waves of about four
  minutes), so the book is whole: twelve stories. The brief named the
  words of each story beforehand, which left only a handful of
  differences to mend by hand (dressing-gown, lens, cousin, cellar). In
  The Noble Bachelor one sentence is still cut at "Doran. / Esq." (the
  explanations follow the cut). Third book (2026-12-25): H. G. Wells, "The Time Machine" (1895, C1),
  whole: sixteen chapters and the epilogue with the chapter titles of the
  old edition (`the-time-machine-01-introduction` to `-17-epilogue`,
  32,300 words, 30 agents of about three minutes, brief
  `pd/brief-wells.md` with the names and the chapter titles fixed
  beforehand). The emphasis marks were taken out before cutting (the
  script misses those that run over a line), a one-paragraph chapter has
  to be joined into one line first, and "I said." cut from its speech
  was joined by hand. The author's footnote in chapter 11 stands as a
  sentence. "negro" in chapter 8 is glossed as old and offensive. The
  books now take about 17.2 MB of the bundle: watch the start time on
  the phone; the next books should wait for the file server or be
  short.
  **Chapters are fetched, not bundled (2026-12-25, the owner asked for the
  server):** the app carries only `content/books/chapters.json` (id, book,
  title, level, status, words per chapter; written by `npm run book-index`,
  a test fails when it is stale) and the covers. The chapter files stay in
  `content/texts/` and `content/glossary/<language>/` but are no longer in
  the two index files. The reader fetches a chapter the first time it is
  opened (`src/device/bookFiles.ts`): the two files from our own address
  at Cloudflare (2026-12-26, asked by the owner: the Worker
  `readdy-content` on the owner's account, free plan, at
  `readdy-content.readdy-app.workers.dev`; source
  `server/content-worker.js`, put there through the Cloudflare connector;
  it hands on the repository's files, keeps them five minutes, holds no
  key; `docs/checklists/content-server.md`), then through jsDelivr, then
  from raw.githubusercontent.com
  (`CONTENT_BASES` in `src/content/chapters.ts`), checked with the
  same validators (`toChapter`), then kept as one file in the app's folder
  (`books/<language>/<id>.json`) and read from there without a connection.
  No key, nothing paid; nothing about the user is sent. The book screen has "Tümünü indir" and "İndirilenleri sil".
  Words saved from a chapter find their meaning through `registerOwnText`
  (at start `loadSavedChapters` reads the kept chapters a word was saved
  from); if such a chapter was removed, the word keeps its sentence and
  shows no prepared meaning until the chapter is opened again. The books'
  words are not among the wrong answers. The word store has a summary of
  them (2026-12-26, `content/books/words/<language>.json`, `BookWords` and
  `summariseBooks` in `src/content/lexicon.ts`, written by
  `npm run book-index` too; a test fails when it is stale): only what no
  text and no prepared entry knows, shown last: 1,539 meanings, 178
  written forms that lead to a dictionary form ("strode"), 3,974 units,
  about 360 KB. To add
  a chapter: write the files, add the id to the book, run
  `npm run book-index` and `npm run review-pages`, push; jsDelivr serves a
  branch up to 12 hours late, so a changed chapter may arrive late (new
  files come at once through the last address); the Worker serves a
  change within five minutes. If the branch or the repository is renamed
  or made private, change `ORIGIN` in the Worker and load it again: the
  app keeps its address (a private repository would need a token kept as
  a Worker secret, or the files in R2, which needs billing turned on). Seen in the browser: a chapter fetched and opened,
  "Tümünü indir" for five chapters, the screen without a connection. Not
  seen on the phone: keeping the file and reading it offline.
  Fifth batch (2026-12-26, the first after the chapters left the bundle):
  Lewis Carroll, "Alice’s Adventures in Wonderland" (1865, B2, twelve
  chapters `alice-01-down-the-rabbit-hole` to `alice-12-alices-evidence`,
  26,100 words), Charlotte Perkins Gilman, "The Yellow Wallpaper" (1892,
  C1, one text, 6,100 words) and Ambrose Bierce, "An Occurrence at Owl
  Creek Bridge" (1890, C1, one text, 3,700 words; its three section
  numbers taken out); a one-story book has the same id as its chapter. 33
  agents of about three minutes and three cover agents, briefs
  `pd/brief-alice.md`, `-gilman.md`, `-bierce.md` in the scratchpad. In
  Alice the lines of a verse stand joined as ordinary sentences (the
  reader has no verse layout); word play is not imitated but named in the
  meaning of the word ("kelime oyunu: …"); two notes of the transcriber
  ("[later editions continued as follows …]", with verses of the 1886
  edition) were taken out of chapter 10; "two p ennyworth" there is the
  author's own. The verses quoted again in chapter 12 and "You are old,
  Father William" in chapters 5 and 10 were made to agree by hand; smaller
  differences between parts (queer and curious as tuhaf or acayip, "Oh
  dear") were left.
- After changing a text or its explanations run `npm run review-pages`; a
  test fails when `docs/review/` is stale.
- Every text starts as `"status": "draft"`. Only the owner sets `"reviewed"`.
  Drafts are visible, with a badge, in development and in test APKs built with
  `EXPO_PUBLIC_SHOW_DRAFTS=1` (`SHOW_DRAFTS` in `src/content/index.ts`). Store
  builds never set it and show reviewed texts only.
- `.github/workflows/android-apk.yml` builds a test APK and publishes it as the
  `apk-latest` pre-release. It runs only when native inputs change
  (`package.json`, `package-lock.json`, `app.json`, `assets/`, `modules/`). It is signed
  with the debug key: fine for the owner's phone, not for the store.
- `.github/workflows/eas-update.yml` publishes the JavaScript bundle to the EAS
  Update `preview` channel on every push; the test APK fetches it at launch
  (`src/updates/useAutoUpdate.ts`). It needs the `EXPO_TOKEN` repository secret.
- When GitHub Actions does not start its runs (2026-12-30: every run stayed
  queued, the owner's billing page said "usage blocked" although the usage
  was far under the free amounts; cause not found), the update is published
  from Expo's servers instead: `.eas/workflows/publish-update.yml`, started
  by hand through the Expo connector (`workflow_run` with the branch), about
  two minutes of the free plan's 60 workflow minutes a run. It runs no
  checks: run `npm run check` first. The drafts are shown in an update
  published that way (the owner, 2026-12-31). The APK workflow keeps its
  artifact one day only (the copies of 90 days were deleted).
- The update runtime version is the app `version` in `app.json`. **Bump
  `version` whenever a native dependency or native config changes**, so an old
  APK never loads JavaScript that needs native code it does not have; then tell
  the owner to install the new APK.

## Agreed designs for later milestones

- **No model call at run time for in-app texts (agreed 2026-12-16):** each
  text is annotated once when it is prepared, and the result is stored in the
  text JSON and reviewed by the owner together with the text: the Turkish
  meaning of every word in its sentence, and every multiword unit (phrasal
  verb, idiom, fixed phrase, collocation) with its spans and meaning. Cost is
  one-off per text and does not grow with users; no server or key is needed.
- **Arbitrary selections:** the reader does not restrict what can be selected
  inside a sentence. The app looks the selection up in the annotations: a
  single word shows its meaning; a marked unit shows the unit's meaning; part
  of a unit ("spite of") offers a one-tap "save the whole phrase"; unrelated
  words are reported as "not a unit" with each word explained separately. The
  app never invents a translation. The evaluation set must include
  discontinuous phrasal verbs, partial selections and non-units.
- **Long texts:** if a rotation still feels slow, place each word at a
  computed position instead of in per-line rows, so that words are moved
  rather than recreated.
- **Importing and analysing the user's own texts (M6, asked by the owner
  2026-12-18; proposal, the open points are not decided):** the only run-time
  model use. The phone reads the file and splits sentences, counts the words
  and shows a fixed price and the estimated minutes; nothing is sent before
  the user agrees. The proxy sends the sentences to the model with
  `prompts/annotate.md` and keeps nothing; the phone runs the existing checks
  and stores the result in SQLite; reader and review are the same code. Such
  explanations are labelled automatic (the owner has not read them).
  Proposed: a cap of about 20,000 words per job, books chapter by chapter,
  failed sentences retried and never charged, credits through Google Play,
  example sentences only for saved words on demand. Rough cost per 1,000
  words (estimate, not measured): Opus 5.5 $0.45, Sonnet 5.5 $0.22, Haiku 5.5
  $0.012. Measured 2026-12-18 on the evaluation set (runs 003–005, kind of
  selection right): Haiku 54, Sonnet 54, Opus 55 of 56; Haiku's meanings
  were right but plainer. The set is short single sentences, so check Haiku
  on a whole text before choosing it. Formats:
  paste and .txt, EPUB without DRM, web article; PDF later (scanned ones
  through the OCR); no MOBI. Images: EPUB inline later, for PDF a "show the
  original page" button. Scientific papers need their own mode. Open: chapters
  or whole book, PDF in the first version or not, the paid API account and
  server. This changes "importing whole texts is not in the MVP" and the
  one-sentence rule; settle the wording with the owner when it starts.
- **The user's own content:** a word and one sentence from their own book stay
  free with the user's own note. Automatic explanation for those is the only
  run-time model use: paid or quota-limited, behind the proxy server, decided
  in M6. Importing whole texts is not in the MVP.

## Decided, do not change without asking

Ask first, with reasons, before changing any of these or adding a dependency.
Never add a paid service without asking.

- Spaced repetition uses an open-source FSRS implementation; do not write one.
- Explanations for in-app texts are prepared in advance with a language model
  and shipped in the text JSON, validated against a fixed JSON schema. Any
  run-time model call (the user's own words, later) goes behind a provider
  interface and a proxy server, and is cached on the device.
- Camera add uses on-device OCR; the image never leaves the device.
- No ORM; hand-written SQL.

## Rules

- **Copyright:** text from publishers' graded readers never enters the app or
  the repository. Books whose copyright has run out are the one exception to
  "in-app texts are original" (the owner's decision 2026-12-25): the author
  died more than 70 years ago AND the work was published in the United
  States' public domain years (before 1931 in 2026), a translation only when
  its translator meets the same test. They stand in their own section
  ("Kitaplar"), in the author's words, never among the texts. Nothing of the
  transcription a book was taken from is kept or named in the app or in the
  content files (Project Gutenberg's name is a trademark: with it kept, a
  paid app owes 20% of gross profit; read on its licence page 2026-12-25).
  In-app texts are original: since 2026-12-18 (the owner's
  decision) a text retells something real from sources that were opened and
  read, in our own words, and names them in `sources`
  (`prompts/write-text.md`; topics to choose from in `docs/content/topics.md`).
  Never write such a text from memory or from search summaries. From their own book the user adds
  only a word and a one-sentence context; a scanned page of it is kept only
  on their own device and is never exported, shared or sent anywhere. Show the owner the licence before
  adding any word list or dictionary data. Evaluation-set sentences are
  original too.
- **Secrets:** no API key in the app bundle or the repository. In release,
  any run-time call goes through a small proxy server (designed together, M6).
- **Explanation quality is measured:** a fixed evaluation set (50 items plus
  6 for grammar patterns) with contexts lives in the repository, with a script that reruns it when the
  prompt or model changes and shows outputs side by side with the previous run
  (`eval/README.md`). The annotator sees only the sentences. Items are not
  edited once a run exists, and a miss in a run is left as it is.
- **Tests:** review scheduling and the data layer come with unit tests.
- **Language:** every string of the interface goes through i18n; no
  hard-coded UI text. The interface is Turkish (`src/i18n/tr.json`) or,
  chosen in the settings, English (`src/i18n/en.json`, added 2027-01-01
  at the owner's word; written by an agent, not read by the owner; a test
  keeps its keys and placeholders equal to the Turkish). A new string goes
  into both files. The choice is kept with `expo-sqlite/kv-store`
  (`src/db/languageStore.ts`: the user's own language or English) and the
  phone's language does not decide. English endings after a number are
  written "{{n}} word{{n, s}}" and "entr{{n, ies}}" (formatters in
  `src/i18n/index.ts`); dates take `dateLocale()` (`src/i18n/locale.ts`),
  capitals `caps`. Seen in the browser: the switch in the settings and
  the home tab in English (the browser forgets the choice at a reload). Code, comments and commit
  messages are English.
- **Commits:** small and focused.
- **First-time tasks** (running on a device, building, store submission): give
  the owner a step-by-step checklist in `docs/checklists/`; assume nothing.
- Talk to the owner in Turkish.
