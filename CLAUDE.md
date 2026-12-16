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
- **M2 (current):** FSRS scheduling, daily review screen, unit tests, standalone APK on the
  owner's phone.
- M3: explanation service, JSON schema, cache, 50-item evaluation set and
  script, proxy server design.
- M4: add words by camera (on-device OCR).
- M5: content pipeline, 30 texts (B1 and B2), weekly summary.
- M6: closed beta prep: privacy-respecting usage metrics, paywall, store
  checklist.

Out of scope: speaking practice, social features, a second language pair, a web
version, user accounts, cloud sync.

## Commands

```bash
npm start            # Expo dev server (open on the phone with Expo Go)
npm test             # Jest unit tests
npm run lint         # ESLint
npm run typecheck    # tsc --noEmit
npm run format       # Prettier write
npm run format:check # Prettier check
npm run check        # typecheck + lint + format:check + test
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
src/content/     text types, registry, visibility rules
src/review/      card types, ts-fsrs wrapper, session queue rules (pure TS)
src/backup/      backup file, Excel (.xlsx) and PDF page builders (pure TS); device.ts shares files
src/i18n/        i18next setup and tr.json
src/components/  shared UI
content/texts/   in-app texts as JSON (status, level, sentences)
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
  same session.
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

### Content

- Texts live in `content/texts/*.json`, already split into paragraphs and
  sentences, so the sentence of a tapped word is never guessed at run time.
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

- **Arbitrary selections (M3):** the reader does not restrict what can be
  selected inside a sentence. The explanation service judges the selection. Its
  JSON schema carries (1) the unit type: single word, phrasal verb, idiom,
  fixed phrase, collocation, or "not a unit"; (2) the Turkish meaning in this
  sentence; (3) a suggested correction: the spans of the real unit when the
  selection is part of a larger one ("spite of" -> "in spite of"), offered as a
  one-tap "save the whole phrase". For "not a unit" the app says so and
  explains the words separately; it never invents a translation. The
  evaluation set must include discontinuous phrasal verbs, partial selections
  and non-units.
- **Pre-marked phrases (M5, to be evaluated then):** multiword units in in-app
  texts may be annotated once at content-preparation time and stored in the
  text JSON (reviewed by the owner), so the reader can suggest the full phrase
  offline. No model call when a user opens a text; cost is one-off per text.

## Decided, do not change without asking

Ask first, with reasons, before changing any of these or adding a dependency.
Never add a paid service without asking.

- Spaced repetition uses an open-source FSRS implementation; do not write one.
- Explanations come from a language-model API behind a provider interface, with
  output validated against a fixed JSON schema and cached on the device.
- Camera add uses on-device OCR; the image never leaves the device.
- No ORM; hand-written SQL.

## Rules

- **Copyright:** text from publishers' graded readers never enters the app or
  the repository. In-app texts are original. From their own book the user adds
  only a word and a one-sentence context. Show the owner the licence before
  adding any word list or dictionary data. Evaluation-set sentences are
  original too.
- **Secrets:** no API key in the app bundle or the repository. In release,
  calls go through a small proxy server (designed together in M3).
- **Explanation quality is measured:** a fixed evaluation set of 50 words with
  contexts lives in the repository, with a script that reruns it when the
  prompt or model changes and shows outputs side by side with the previous run.
- **Tests:** review scheduling and the data layer come with unit tests.
- **Language:** UI is Turkish, every string goes through i18n
  (`src/i18n/tr.json`); no hard-coded UI text. Code, comments and commit
  messages are English.
- **Commits:** small and focused.
- **First-time tasks** (running on a device, building, store submission): give
  the owner a step-by-step checklist in `docs/checklists/`; assume nothing.
- Talk to the owner in Turkish.
