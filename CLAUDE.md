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
- **M3 (current, awaiting the owner's check on the phone and of the Turkish
  meanings):** prepared explanations in the text JSON, reader and review use
  them, annotation prompt, 50-item evaluation set and script. No model call at
  run time.
- M4: add words by camera (on-device OCR).
- M5: content pipeline, 30 texts (B1 and B2), weekly summary.
- M6: closed beta prep: privacy-respecting usage metrics, paywall, store
  checklist; paid or quota-limited automatic explanations for the user's own
  words, with the proxy server design.
- M7: other native languages besides Turkish (asked by the owner 2026-12-16;
  the app still teaches English only): interface strings and prepared
  explanations per language, chosen in settings. Target languages are not
  decided yet. Each language needs a native speaker to check its
  explanations, as the owner does for Turkish.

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
TEXT=<id> DRAFT=<file> npm run annotate   # put a drafted explanation file into a text
```

Run `npm run check` at the end of every step and show the output.

Import `Stack` from `expo-router/stack` and `Tabs` from `expo-router/js-tabs` (SDK 58).

Install Expo-managed packages with `npx expo install <pkg>` so versions match
the SDK. Expo changes between SDK releases: check the installed package's types
in `node_modules` (or the versioned docs) before using an Expo API from memory.

## Architecture

- Expo (React Native) + TypeScript, Expo Router. Development on Ubuntu, test
  device is an Android 13 phone. iOS comes later.
- All data is on the device in SQLite (`expo-sqlite`). Reading and review work
  offline.

```
src/app/         Expo Router screens only; no business logic
src/db/          driver interface, migrations, repositories
src/reader/      tokenizer, selection and normalisation (pure TS)
src/content/     text types, registry, visibility rules, explanations (glossary, lookup, draft format, evaluation)
src/review/      card types, ts-fsrs wrapper, session queue rules (pure TS)
src/device/      thin wrappers around native modules: speech, haptics, reminders
src/backup/      backup file, Excel (.xlsx) and PDF page builders (pure TS); device.ts shares files
src/i18n/        i18next setup and tr.json
src/components/  shared UI, theme (palettes, ThemeProvider, useThemed)
content/texts/   in-app texts as JSON (status, level, sentences)
prompts/         the fixed annotation prompt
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
  nothing leaves the device.
- The user answers before grading (`src/review/answer.ts`): `recall` is typed
  and checked; `recognize` is a multiple choice: the meaning among the user's own notes, or,
  when notes are missing, the word that fits the blank among the saved words.
  Only with fewer than three entries is it self-assessed. A wrong answer is
  graded "again" (the user may override a slip); a right one offers hard / good
  / easy.
- When nothing is due the user can start free practice (`getPracticeItems`),
  which never changes a schedule or writes to the log.
- Every answer is logged in `review_log` (kept for the weekly summary and for
  tuning later). Deleting a word deletes its cards, because row ids are reused.
- Backup is a versioned JSON file (`BACKUP_FORMAT` in `src/backup/backupFile.ts`).
  Restoring merges: it never deletes or overwrites existing entries. Bump the
  format number when the file shape changes and keep reading older formats.

### Look and feel

- The look is deliberately plain, like an e-reader ("Kindle feel", agreed
  2026-12-16): paper background, ink text, ink as the only accent, flat
  surfaces separated by hairlines, serif (`readingFont`) for English text and
  titles. Colour appears only where it carries meaning: right / wrong, saved
  words, destructive actions. No decoration, gradients or shadows.
- Colours come from `src/components/theme.tsx` (`light` and `dark` palettes);
  never hard-code a colour in a screen. Each file declares
  `const makeStyles = (colors: Palette) => StyleSheet.create({...})` and calls
  `useThemed(makeStyles)` in the component.
- The theme follows the phone by default; the user can force light or dark in
  settings (stored under the `theme` settings key). A copy in
  `expo-sqlite/kv-store` is read synchronously for the first frame, so the
  app never starts in the phone's theme and then switches.
- Icons are Ionicons from `@expo/vector-icons`; no emoji as icons.
- The reader lays every word out as its own box (needed to find the word
  under a finger), so text cannot be justified with `textAlign`. Word widths
  are measured once (hidden, then a short fade); after that the reader breaks
  the lines itself (`breakLines` in `src/reader/layout.ts`) and renders one
  row per line, with stretch boxes between the words of a justified line. A
  rotation or a font size change (widths scale with the font size) is
  therefore a plain re-render that needs no new widths. The page is hidden
  while such a change is laid out and fades in once the layout reports have
  stopped (a fade that runs during layout stutters): a font size change
  fades out first; a rotation hides the page the moment the turn is reported.
  The reader measures on the phone how long a change takes to settle
  (`src/reader/settle.ts`, kept in the settings); one and a half times the
  slowest, between 320 and 800 ms, is the longest the page stays hidden. Test
  builds show the measured times at the end of the settings screen.
- Only the paragraphs near the screen are drawn; the others are empty boxes
  of the right height (lines times line height). While a changed page is
  still hidden only what will be seen is drawn, and the rest follows after
  the fade.
- Screens change at once (`animation: 'none'`): slides and fades both looked
  rough on the test phone.
- The app rotates (`"orientation": "default"`). Screens that draw to the
  screen edge add the safe-area insets to their side padding.

### Content

- Texts live in `content/texts/*.json`, already split into paragraphs and
  sentences, so the sentence of a tapped word is never guessed at run time.
- Explanations are stored with the text (`glossary`, one entry per sentence,
  and `titleGloss`; types in `src/content/glossary.ts`): every word with its
  Turkish meaning in that sentence, and the multiword units (word positions,
  kind, meaning). `validateText` checks them word by word against the
  sentence, so editing a sentence without its explanation fails the tests. A
  reviewed text must have them.
- They are written with `prompts/annotate.md` in a line format
  (`src/content/draft.ts`) and applied with `npm run annotate`. The first
  three texts were annotated in a Claude Code session (two of them and the
  evaluation run by a cheaper model, then corrected); no API key is involved.
- `lookupSelection` answers what a selection is: a word, a unit, a part of a
  unit (the reader offers saving the whole unit) or loose words (each
  explained on its own). The app never makes a meaning up.
- A saved entry's meaning is not copied into the database: `meaningOf`
  (`src/content/meaning.ts`) gives the user's note if there is one, else the
  prepared meaning found through the entry's text id, sentence and spans.
  Review asks with `quizMeaning`, which drops bracketed remarks because they
  can name the English word. Excel and PDF export use `meaningOf`; the backup
  file holds only the user's own notes.
- After changing a text or its explanations run `npm run review-pages`; a
  test fails when `docs/review/` is stale.
- Every text starts as `"status": "draft"`. Only the owner sets `"reviewed"`.
  Drafts are visible, with a badge, in development and in test APKs built with
  `EXPO_PUBLIC_SHOW_DRAFTS=1` (`SHOW_DRAFTS` in `src/content/index.ts`). Store
  builds never set it and show reviewed texts only.
- `.github/workflows/android-apk.yml` builds a test APK and publishes it as the
  `apk-latest` pre-release. It runs only when native inputs change
  (`package.json`, `package-lock.json`, `app.json`, `assets/`). It is signed
  with the debug key: fine for the owner's phone, not for the store.
- `.github/workflows/eas-update.yml` publishes the JavaScript bundle to the EAS
  Update `preview` channel on every push; the test APK fetches it at launch
  (`src/updates/useAutoUpdate.ts`). It needs the `EXPO_TOKEN` repository secret.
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
- **Long texts (for M5):** the reader measures every word of a text when it
  is opened, which is fine for the short texts so far; a long text needs the
  widths measured in portions. If a rotation still feels slow, place each
  word at a computed position instead of in per-line rows, so that words are
  moved rather than recreated.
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
  the repository. In-app texts are original. From their own book the user adds
  only a word and a one-sentence context. Show the owner the licence before
  adding any word list or dictionary data. Evaluation-set sentences are
  original too.
- **Secrets:** no API key in the app bundle or the repository. In release,
  any run-time call goes through a small proxy server (designed together, M6).
- **Explanation quality is measured:** a fixed evaluation set of 50 words with
  contexts lives in the repository, with a script that reruns it when the
  prompt or model changes and shows outputs side by side with the previous run
  (`eval/README.md`). The annotator sees only the sentences. Items are not
  edited once a run exists, and a miss in a run is left as it is.
- **Tests:** review scheduling and the data layer come with unit tests.
- **Language:** UI is Turkish, every string goes through i18n
  (`src/i18n/tr.json`); no hard-coded UI text. Code, comments and commit
  messages are English.
- **Commits:** small and focused.
- **First-time tasks** (running on a device, building, store submission): give
  the owner a step-by-step checklist in `docs/checklists/`; assume nothing.
- Talk to the owner in Turkish.
