import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  BackHandler,
  Dimensions,
  Easing,
  Image,
  Linking,
  PixelRatio,
  ActivityIndicator,
  Pressable,
  ScrollView,
  Share,
  StatusBar,
  Keyboard,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type LayoutRectangle,
  type ScaledSize,
} from 'react-native';
import { BlurTargetView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glass } from '@/components/Glass';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { SpeakButton } from '@/components/SpeakButton';
import { ZoomView } from '@/components/ZoomView';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { READING_MAX, useGutter } from '@/components/column';
import { useHidingBar, type ScrollEvent } from '@/components/hidingBar';
import { TextLink } from '@/components/TextLink';
import {
  spacing,
  THEME_PREFERENCES,
  useTheme,
  useThemed,
  palettes,
  type Palette,
  radius,
  readingFont,
} from '@/components/theme';
import { findText, isVisible, SHOW_DRAFTS } from '@/content';
import { findChapter } from '@/content/chapters';
import { findBook, nextChapter } from '@/content/books';
import type { ReadingText } from '@/content/types';
import { lookupSelection, type UnitInfo } from '@/content/glossary';
import { knownUnits, storeExamples } from '@/content/lexicon';
import { peekByForm, registerOwnText } from '@/content/meaning';
import { useDb } from '@/db/DbProvider';
import type { DbDriver } from '@/db/driver';
import {
  addHighlight,
  listHighlights,
  removeHighlight,
  setHighlightColor,
  setHighlightNote,
} from '@/db/highlights';
import { deleteWord, listWords, saveWord, type SavedWord } from '@/db/savedWords';
import { getSetting, setSetting } from '@/db/settings';
import {
  getOwnText,
  nextOwnChapter,
  ownBookOf,
  ownTextId,
  parseOwnTextId,
  toReadingText,
} from '@/db/ownTexts';
import { getFrameCache, keepFrameCache } from '@/db/frameStore';
import { loadChapter } from '@/device/bookFiles';
import { figureImageUri, pageImageUri } from '@/device/pageImages';
import { translateFromEnglish } from '@/device/translate';
import type { TextFigure } from '@/import/book';
import {
  addBookmark,
  listBookmarks,
  removeBookmark,
  renameBookmark,
  type Bookmark,
} from '@/db/bookmarks';
import { Field } from '@/components/Field';
import { copyText } from '@/device/clipboard';
import { CURL_AVAILABLE, PageCurl, type CurlHost } from '@/components/PageCurl';
import { PageSheet } from '@/components/PageSheet';
import { getReadingPosition, noteTextOpened, setReadingPosition } from '@/db/readingPositions';
import { isTextRead, setTextRead } from '@/db/textProgress';
import {
  lineAt,
  lineIndex,
  mapLines,
  pageOf,
  pageStarts,
  TEXT_START,
  topOf,
  type Anchor,
  type LineMap,
} from '@/reader/pages';
import {
  FONT_SIZE_SETTING,
  lineHeightFor,
  parseFontSize,
  pinchStep,
  stepFontSize,
  FONT_SIZES,
} from '@/reader/fontSize';
import {
  chunkTokens,
  isInsideRun,
  nearestRect,
  wordAtFraction,
  wordRange,
  type Chunk,
  type Line,
  type Rect,
  breakLinesOnce,
  estimateLineCount,
  portionEnd,
} from '@/reader/layout';
import {
  MARK_COLORS,
  highlightAt,
  markedKeeper,
  planStroke,
  strokeAcross,
  type Highlight,
  type MarkColor,
} from '@/reader/highlights';
import { entryAtWord, findEntry, savedWordIndexes, wordIndexesOfEntry } from '@/reader/saved';
import { buildSelection } from '@/reader/selection';
import {
  maxSettleWait,
  parseSettleTimes,
  SETTLE_SETTING,
  withMeasurement,
  type SettleTimes,
} from '@/reader/settle';
import { frameOf, noteFrame } from '@/reader/frameCache';
import { OPEN_SETTING, openingBegan, type OpenTimes } from '@/reader/openTimes';
import { addFrame, noSmoothness, SMOOTH_SETTING } from '@/reader/smooth';
import { tokenize } from '@/reader/tokenize';
import { noteWidth as learnWidth, widthKey } from '@/reader/widthCache';
import { getWidthCache, keepWidthCache } from '@/db/widthStore';
import { loadReaderFont } from '@/device/readerFonts';
import {
  FONT_FAMILIES,
  parseReaderFont,
  READER_FONT_SETTING,
  READER_FONTS,
  type ReaderFont,
} from '@/reader/fonts';
import { caps } from '@/i18n/caps';

/** Words picked so far; they always belong to a single sentence. */
interface Picked {
  paragraph: number;
  sentence: number;
  wordIndexes: number[];
}

const NOTICE_MS = 2500;
/** The sign in the margin beside the line that holds the bookmark. */
const MARK_SIZE = 10;
/** How long a finger must rest on a word before sliding selects. */
const HOLD_MS = 350;
/**
 * A word is picked only when the finger rested on it at least this long: a
 * touch shorter than that is a tap on the paper (the owner, 2027-01-01).
 */
const PICK_MS = 110;
/** Movement, in pixels, that turns a touch into a scroll before then. */
const HOLD_SLOP = 10;
/** How far a finger goes before the highlighter takes it for a stroke. */
const PEN_SLOP = 6;
/** A change has settled when no layout report has come for this long. */
const SETTLE_QUIET_MS = 400;
/** The page fades in when no layout report has come for this long. */
const REVEAL_QUIET_MS = 30;
const FADE_IN_MS = 200;
/** The text's own fade when a text is opened: as long as any other screen's (`SCREEN_FADE_MS`). */
const FADE_IN_OPENING_MS = 200;
/** After a rotation nothing fades out first, so the page comes back faster. */
const FADE_IN_AFTER_TURN_MS = 160;
const PARAGRAPH_GAP = spacing.md + 2;
/** The drawn paragraphs are looked at again each time the page has scrolled this far. */
const SCROLL_BAND_PX = 100;
/** Paragraphs this close to the screen are drawn ahead of time. */
const DRAW_AHEAD_MIN_PX = 400;
const timeNow = () => Date.now();
/** How long the round options button stays after the last touch or scroll. */
const FAB_STAY_MS = 3000;
const FADE_OUT_MS = 180;
const WIDTHS_QUIET_MS = 30;
/** A measured page width this close to the expected one is from the current orientation. */
const SAME_ORIENTATION_PX = 40;
/** Stretch boxes overlap their neighbours by this much, so a highlight shows no seam. */
const SEAM = 1;
/** Width of a space in the reading font, as a share of the font size (serif fonts: about a quarter). */
const SPACE_WIDTH_IN_FONT_SIZES = 0.25;
const NOTHING_PICKED: ReadonlySet<number> = new Set();
/** How the text is moved through: by scrolling, or page by page like a book. */
type ReaderMode = 'scroll' | 'page';
const READER_MODE_SETTING = 'reader.mode';
/** Room above the first line of a page. */
const PAGE_TOP_PAD = spacing.xs;
/** How far the last line of a page may reach under the page's foot: the empty part of its line height. */
const PAGE_OVERHANG = 0.2;
/** The handle for scrolling fast: its height, and how wide the strip is that takes the finger. */
const THUMB_HEIGHT = 44;
/** How long the handle stays large after the finger has left it. */
const THUMB_LARGE_MS = 1500;
const THUMB_STRIP = 40;
/** How far the handle stands in from the edge: a thumb reaches it without the edge of the phone. */
const THUMB_INSET = 10;
/** A caption or small print, against the size of the running text. */
const SMALL_TYPE = 0.84;
/** Its line height against its own size (the running text has about 1.7). */
const SMALL_LEADING = 1.45;
/** Space below a figure. */
const FIGURE_GAP = spacing.sm;
/** A press this soon after a pull was the pull, not a press. */
const PULL_PRESS_MS = 400;
/** A tap this soon after a figure was touched was meant for the figure. */
const FIGURE_TAP_MS = 700;
/** How many pages on either side of the one being read are kept drawn. */
const PAGES_BESIDE = 2;
/** Height of the header's row. */
const HEADER_ROW = 48;
/** How long a place the reader scrolled to is asked for again while the text is laid out. */
const PLACE_AGAIN_MS = 1000;
/** The measured numbers of a page are kept once they have stood this long. */
const FRAME_KEEP_MS = 600;
/** The bar of the page mode follows a finger that has gone this far sideways. */
const SCRUB_START_PX = 6;
/** A finger that has gone this far up or down, and less sideways, is not using the bar. */
const SCRUB_AWAY_PX = 10;
/**
 * How a page is turned: beside the next one, away over the next one, which
 * lies still, or curled like paper under the finger.
 */
const READER_TURN_SETTING = 'reader.turn';
const TURNS = ['slide', 'over', 'curl'] as const;
type Turn = (typeof TURNS)[number];
/** The bar for going through the pages: its height for the finger, and its knob's width. */
const TRACK_HEIGHT = 44;
/** The arrows and the page number that share the row with the bar. */
const PAGE_ARROW = 44;
/** The height of one sign in the rail of options. */
const RAIL_CELL = 46;
type RailKey = 'full' | 'pen' | 'bookmark' | 'turn' | 'mode' | 'font' | 'size' | 'theme';
const PAGE_NUMBER = 60;
const TRACK_KNOB = 28;
/** The pager is taken to rest when it has reported nothing for this long. */
const STRIP_REST_MS = 120;
/** How long after a rotation the pager's own reports are not taken for a pull. */
const STRIP_QUIET_MS = 900;
/** Between drawing the pages beside a page that has just been laid out anew. */
const BESIDE_GAP_MS = 120;
/** Pages gone forward or back by the jump buttons. */
const JUMP_PAGES = 10;
/** Scrolled less than this, the text is at its start. */
const AT_START_PX = 40;
/** The place is written down when the page has rested this long. */
const POSITION_SAVE_MS = 600;

/** An in-progress press-and-slide selection. */
interface Drag {
  paragraph: number;
  sentence: number;
  anchor: number;
}

/** What the reader needs before its first frame, so that nothing changes after it. */
interface ReaderStart {
  fontSize: number;
  /** The typeface of the text; its files are loaded before the reader is built. */
  font: ReaderFont;
  mode: ReaderMode;
  turn: Turn;
  settle: SettleTimes;
  /** Where the text was left; null: at its start, or it is opened at a saved word. */
  place: Anchor | null;
  read: boolean;
  bookmarks: Bookmark[];
  /** What the user marked with a highlighter in this text. */
  highlights: Highlight[];
  /** The saved words: those of this text are marked in it. */
  saved: SavedWord[];
  /** When the opening began and how far it had come when the reader was mounted. */
  began: number;
  screenAt: number;
}

/**
 * The reader's styles with the text set in a typeface of the app's own: the
 * running text in its regular file, a heading and the title in its bold one
 * (a weight asked of a one-weight file would only be smeared bold).
 */
function inTypeface<S extends ReturnType<typeof makeStyles>>(styles: S, font: ReaderFont): S {
  const families = FONT_FAMILIES[font];
  if (!families) return styles;
  return {
    ...styles,
    chunk: { ...styles.chunk, fontFamily: families.regular },
    headingChunk: { fontFamily: families.bold, fontWeight: 'normal' },
    titleChunk: { ...styles.titleChunk, fontFamily: families.bold, fontWeight: 'normal' },
  };
}

/** Reads it all at once; what cannot be read keeps its default. */
async function readStart(
  db: DbDriver,
  textId: string,
  atEntry: boolean,
): Promise<Omit<ReaderStart, 'began' | 'screenAt'>> {
  const safe = <T,>(asked: Promise<T>, otherwise: T) => asked.catch(() => otherwise);
  const [size, face, mode, turn, settle, position, read, bookmarks, saved, highlights] =
    await Promise.all([
      safe(getSetting(db, FONT_SIZE_SETTING), null),
      safe(getSetting(db, READER_FONT_SETTING), null).then(async (stored) => {
        const font = parseReaderFont(stored);
        return (await loadReaderFont(font)) ? font : 'serif';
      }),
      safe(getSetting(db, READER_MODE_SETTING), null),
      safe(getSetting(db, READER_TURN_SETTING), null),
      safe(getSetting(db, SETTLE_SETTING), null),
      atEntry ? null : safe(getReadingPosition(db, textId), null),
      safe(isTextRead(db, textId), false),
      safe(listBookmarks(db, textId), []),
      safe(listWords(db), []),
      safe(listHighlights(db, textId), []),
    ]);
  return {
    fontSize: parseFontSize(size),
    font: face,
    mode: mode === 'page' ? 'page' : 'scroll',
    turn: TURNS.find((one) => one === turn) ?? 'slide',
    settle: parseSettleTimes(settle),
    place:
      position && position.paragraph > 0
        ? { paragraph: position.paragraph, chunk: position.chunk }
        : null,
    read,
    bookmarks,
    saved,
    highlights,
  };
}

/**
 * What stands on the screen while a text is being found and the reader is
 * built: the paper and the reader's header in its place, so that the text
 * fades in under a header that is already there and the screen is never
 * bare. The four controls come with the reader; their room is kept, so the
 * title is cut where it will be.
 */
function ReaderShell({ title, book }: { title: string; book: string | null }) {
  const { styles, colors } = useThemed(makeStyles);
  const gutter = useGutter(READING_MAX);
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.screen}>
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top,
            paddingLeft: insets.left + gutter + spacing.sm,
            paddingRight: insets.right + gutter + spacing.sm,
          },
        ]}
      >
        <Pressable
          hitSlop={8}
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel={t('reader.back')}
          style={styles.headerBack}
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <View style={styles.headerTitleArea}>
          {book !== null && (
            <Text numberOfLines={1} style={styles.headerBook}>
              {book}
            </Text>
          )}
          <Text
            numberOfLines={1}
            style={[styles.headerTitle, book !== null && styles.headerChapter]}
          >
            {title}
          </Text>
        </View>
      </View>
    </View>
  );
}

/**
 * Finds the text: an in-app one at once, one of the user's own from the
 * database, a chapter of a book from the device or, the first time, fetched.
 */
export default function ReaderScreen() {
  const { styles, colors } = useThemed(makeStyles);
  const { t } = useTranslation();
  const router = useRouter();
  // `entry` is the id of a saved word to scroll to and select on opening.
  const { id, entry } = useLocalSearchParams<{ id: string; entry?: string }>();
  const db = useDb();
  const ownId = parseOwnTextId(id);
  const listed = ownId === null ? findChapter(id) : null;
  const chapter = listed && isVisible(listed, SHOW_DRAFTS) ? listed : null;
  // A failed fetch is tried again under a new key.
  const [attempt, setAttempt] = useState(0);
  const chapterKey = `${id}:${attempt}`;
  // undefined while the chapter is read from the device or fetched.
  const [fetched, setFetched] = useState<{ key: string; text: ReadingText | null }>();
  useEffect(() => {
    if (!chapter) return;
    let cancelled = false;
    loadChapter(chapter.id).then((text) => {
      if (!cancelled) setFetched({ key: chapterKey, text });
    });
    return () => {
      cancelled = true;
    };
  }, [chapter, chapterKey]);
  // undefined while an own text is still being read from the database.
  const [own, setOwn] = useState<
    | {
        id: number;
        text: ReadingText | null;
        figures: ReaderFigure[];
        kinds: string | null;
        next: NextText | null;
        book: string | null;
      }
    | undefined
  >();

  useEffect(() => {
    if (ownId === null) return;
    let cancelled = false;
    Promise.all([getOwnText(db, ownId), nextOwnChapter(db, ownId), ownBookOf(db, ownId)])
      .then(([found, after, book]) => {
        if (cancelled) return;
        const folder = found?.figures?.folder;
        setOwn({
          id: ownId,
          text: found ? toReadingText(found) : null,
          kinds: found?.kinds ?? null,
          next: after ? { id: ownTextId(after.id), title: after.title } : null,
          book: book?.title ?? null,
          figures: folder
            ? (found.figures?.figures ?? []).map((figure, index) =>
                found.figures?.cut
                  ? // A picture of its own: all of it is the figure.
                    { ...figure, box: WHOLE_PICTURE, uri: figureImageUri(folder, index) }
                  : { ...figure, uri: pageImageUri(folder, figure.page) },
              )
            : [],
        });
      })
      .catch(() => {
        if (!cancelled)
          setOwn({ id: ownId, text: null, figures: [], kinds: null, next: null, book: null });
      });
    return () => {
      cancelled = true;
    };
  }, [db, ownId]);

  // The kept settings and the kept place, read while the text is found: the
  // reader's first frame is then already the page as it will stay.
  /**
   * Counts up when another typeface was chosen: the reader is then built
   * anew, as if the text were opened again. Changing the typeface inside a
   * standing reader left the page empty on the phone (the owner, 2027-01-01).
   */
  const [round, setRound] = useState(0);
  const retype = useCallback(() => setRound((n) => n + 1), []);
  const atEntry = round === 0 ? entry : undefined;
  const startKey = `${id}:${entry ?? ''}:${round}`;
  const [start, setStart] = useState<{ key: string; value: ReaderStart }>();
  // The opening is timed from the touch that asked for it (src/reader/openTimes.ts).
  const [opening] = useState(() => {
    const now = timeNow();
    return { began: openingBegan(now), screenAt: now };
  });
  // Asked for during the first render, not after it: the answer is there sooner.
  const asked = useMemo(
    () => readStart(db, id, Boolean(entry) && round === 0),
    [db, id, entry, round],
  );
  useEffect(() => {
    let cancelled = false;
    asked.then((value) => {
      if (!cancelled) setStart({ key: startKey, value: { ...value, ...opening } });
    });
    return () => {
      cancelled = true;
    };
  }, [asked, startKey, opening]);
  const ready = start?.key === startKey ? start.value : null;

  if (chapter) {
    if (fetched?.key !== chapterKey) {
      return (
        <View style={styles.center}>
          <ActivityIndicator color={colors.muted} />
          <Text style={styles.muted}>{t('book.fetching')}</Text>
        </View>
      );
    }
    if (!fetched.text) {
      return (
        <View style={styles.center}>
          <Text style={styles.muted}>{t('book.fetchFailed')}</Text>
          <Button
            kind="secondary"
            label={t('book.retry')}
            style={styles.retry}
            onPress={() => setAttempt((n) => n + 1)}
          />
          <TextLink label={t('book.back')} tone="muted" onPress={() => router.back()} />
        </View>
      );
    }
    if (!ready) {
      return <ReaderShell title={chapter.title} book={findBook(chapter.book)?.title ?? null} />;
    }
    return (
      <Reader
        key={`${id}:${round}`}
        text={fetched.text}
        entryParam={atEntry}
        start={ready}
        onTypeface={retype}
      />
    );
  }
  if (ownId === null) {
    const found = findText(id, SHOW_DRAFTS);
    if (!ready) return <ReaderShell title={found?.title ?? ''} book={null} />;
    return (
      <Reader
        key={`${id}:${round}`}
        text={found}
        entryParam={atEntry}
        start={ready}
        onTypeface={retype}
      />
    );
  }
  if (own?.id !== ownId || !ready) {
    const known = own?.id === ownId ? own : null;
    return <ReaderShell title={known?.text?.title ?? ''} book={known?.book ?? null} />;
  }
  return (
    <Reader
      key={`${id}:${round}`}
      text={own.text}
      entryParam={atEntry}
      onTypeface={retype}
      own
      figures={own.figures}
      kinds={own.kinds}
      next={own.next}
      bookTitle={own.book}
      start={ready}
    />
  );
}

/** A figure or a table of the text: a part of a page's picture. */
interface ReaderFigure extends TextFigure {
  uri: string;
}
const NO_FIGURES: ReaderFigure[] = [];
const WHOLE_PICTURE: [number, number, number, number] = [0, 0, 1, 1];

/** An opened figure fitted whole into the screen; from there it is pinched larger. */
const zoomFit = (aspect: number, areaWidth: number, areaHeight: number) => {
  const width = Math.min(areaWidth, areaHeight * aspect);
  return { width, height: width / aspect };
};

/** The part of a page's picture that is the figure: the whole page is drawn, cut to its box. */
function FigureCut(props: {
  figure: ReaderFigure;
  width: number;
  height: number;
  background: string;
  /** Opened to be looked at closely: the picture keeps all its pixels. */
  sharp?: boolean;
}) {
  const { figure, width, height } = props;
  const [left, top, right, bottom] = figure.box;
  return (
    <View style={{ width, height, overflow: 'hidden', backgroundColor: props.background }}>
      <Image
        source={{ uri: figure.uri }}
        resizeMode="stretch"
        resizeMethod={props.sharp ? 'scale' : 'auto'}
        style={{
          position: 'absolute',
          width: width / (right - left),
          height: height / (bottom - top),
          left: (-width * left) / (right - left),
          top: (-height * top) / (bottom - top),
        }}
      />
    </View>
  );
}

type ReaderStyles = ReturnType<typeof makeStyles>;

/** The type a block is set in. */
interface BlockType {
  font: number;
  lineHeight: number;
  kind: string | undefined;
}

/** The selection, for the paragraph it is in. */
interface PickedHere {
  paragraph: number;
  sentence: number;
  set: ReadonlySet<number>;
}

/** Which lines of a block are drawn: those near the screen. */
interface DrawnRange {
  near: boolean;
  from: number;
  to: number;
}
const DRAW_ALL: DrawnRange = { near: true, from: 0, to: Infinity };
const DRAW_NONE: DrawnRange = { near: false, from: 0, to: 0 };

/** What the words of one block need to be drawn. */
interface BlockWords {
  p: number;
  chunks: (Chunk & { sentence: number })[];
  /** Null for the title, which has a style of its own. */
  type: BlockType | null;
  /** The saved words of each sentence of the block. */
  saved: ReadonlySet<number>[];
  /** The words of each sentence marked with a highlighter, with their colour. */
  marked: ReadonlyMap<number, MarkColor>[];
  /** The selection when it is in this block. */
  picked: PickedHere | null;
  styles: ReaderStyles;
  onChunkLayout: (p: number, c: number, layout: LayoutRectangle) => void;
  /** A set line has been laid out. */
  onLineLayout: () => void;
  /** What the width of each chunk is kept under, and the kept widths (for a font size of 1). */
  keys: string[] | null;
  known: ReadonlyMap<string, number>;
  pageWidth: number;
}

/**
 * A measured word is a little wider than the same word inside a line: its
 * box was rounded up to whole pixels of the screen, half a pixel on average.
 */
const WORD_ROUNDING = 0.5 / PixelRatio.get();

/**
 * The extra room after each word of a justified line, so that the line fills
 * the page. The room of the space after the last word is left over at the
 * end: a line then never comes out wider than the page.
 */
function lineGap(
  line: Line,
  keys: string[] | null,
  known: ReadonlyMap<string, number>,
  font: number,
  pageWidth: number,
): number {
  const count = line.end - line.start;
  if (!line.justified || count < 2 || !keys) return 0;
  let sum = 0;
  for (let c = line.start; c < line.end; c++) sum += (known.get(keys[c]) ?? 0) * font;
  // The allowance stays below the room of the last word's space (about a
  // quarter of the font size), or a long line would come out wider than the
  // page and lose its last letter.
  const allowance = Math.min(count * WORD_ROUNDING, 0.15 * font);
  return Math.max(0, (pageWidth - sum + allowance) / (count - 1));
}

const NO_MARKS: ReadonlyMap<number, MarkColor> = new Map();
const MARK_STYLE = {
  yellow: 'markYellow',
  green: 'markGreen',
  pink: 'markPink',
  blue: 'markBlue',
} as const;

/** The colour of the room after a word: marked when the next word is marked too. */
function markAfter(
  marked: ReadonlyMap<number, MarkColor>[],
  chunk: Chunk & { sentence: number },
  next: (Chunk & { sentence: number }) | undefined,
): MarkColor | undefined {
  const marks = marked[chunk.sentence];
  const color = marks?.get(chunk.endsAfter);
  if (!color || !next) return undefined;
  if (next.sentence === chunk.sentence) return marks.has(chunk.endsAfter + 1) ? color : undefined;
  // A stroke that runs on into the next sentence.
  return marked[next.sentence]?.has(0) ? color : undefined;
}

/** The words of a chunk, with what is saved, highlighted and selected marked. */
function chunkPieces(
  chunk: Chunk & { sentence: number },
  saved: ReadonlySet<number>[],
  marked: ReadonlyMap<number, MarkColor>[],
  pickedHere: ReadonlySet<number>,
  styles: ReaderStyles,
) {
  const marks = marked[chunk.sentence] ?? NO_MARKS;
  return chunk.pieces.map((piece, index) => {
    if (piece.wordIndex < 0) {
      // Punctuation between two selected words joins the highlight.
      const between = marks.has(piece.after + 1) ? marks.get(piece.after) : undefined;
      return isInsideRun(pickedHere, piece.after) ? (
        <Text key={index} style={styles.picked}>
          {piece.text}
        </Text>
      ) : between ? (
        <Text key={index} style={styles[MARK_STYLE[between]]}>
          {piece.text}
        </Text>
      ) : (
        piece.text
      );
    }
    const mark = marks.get(piece.wordIndex);
    return (
      <Text
        key={index}
        style={[
          saved[chunk.sentence].has(piece.wordIndex) && styles.saved,
          mark && styles[MARK_STYLE[mark]],
          pickedHere.has(piece.wordIndex) && styles.picked,
        ]}
      >
        {piece.text}
      </Text>
    );
  });
}

function chunkNode(
  { p, chunks, type, saved, marked, picked, styles, onChunkLayout }: BlockWords,
  c: number,
  stretch: boolean,
  report = true,
) {
  const chunk = chunks[c];
  const s = chunk.sentence;
  const pickedHere = picked && picked.sentence === s ? picked.set : NOTHING_PICKED;
  const spaceIsPicked = isInsideRun(pickedHere, chunk.endsAfter);
  const spaceMark = markAfter(marked, chunk, chunks[c + 1]);
  const spaceStyle = spaceIsPicked
    ? styles.picked
    : spaceMark
      ? styles[MARK_STYLE[spaceMark]]
      : undefined;
  return (
    <Fragment key={c}>
      <Text
        style={
          type === null
            ? styles.titleChunk
            : [
                styles.chunk,
                { fontSize: type.font, lineHeight: type.lineHeight },
                type.kind === 'h' && styles.headingChunk,
              ]
        }
        onLayout={report ? (event) => onChunkLayout(p, c, event.nativeEvent.layout) : undefined}
      >
        {chunkPieces(chunk, saved, marked, pickedHere, styles)}
        {c < chunks.length - 1 && <Text style={spaceStyle}> </Text>}
      </Text>
      {stretch && (
        // Takes up the extra space of a justified line; part of the
        // highlight when the words on both sides are selected.
        <View style={[styles.stretch, spaceStyle]} />
      )}
    </Fragment>
  );
}

// The words are drawn by components of their own that only draw again when
// something of theirs changes. The reader itself is drawn again all the time
// (every stretch scrolled, every page turned); the words on the screen are
// then left alone, and only the lines that come near are new.
const TextLine = memo(function TextLine({ line, ...words }: BlockWords & { line: Line }) {
  // A line is one piece of text (tried 2026-12-22: a view per word made
  // about 250 views a screen, this makes about 25). A justified line is
  // spread by giving the space after each word extra room. Where a word is
  // under a finger follows from the kept widths (see rectsOf).
  const { chunks, type, saved, marked, picked, styles } = words;
  const font = type?.font ?? 0;
  const gap = lineGap(line, words.keys, words.known, font, words.pageWidth);
  const last = line.end - 1;
  return (
    <Text
      numberOfLines={1}
      ellipsizeMode="clip"
      onLayout={words.onLineLayout}
      style={[
        styles.chunk,
        { fontSize: font, lineHeight: type?.lineHeight, height: type?.lineHeight },
        type?.kind === 'h' && styles.headingChunk,
      ]}
    >
      {chunks.slice(line.start, line.end).map((chunk, i) => {
        const c = line.start + i;
        const pickedHere =
          picked && picked.sentence === chunk.sentence ? picked.set : NOTHING_PICKED;
        const spaceMark = markAfter(marked, chunk, chunks[c + 1]);
        return (
          <Fragment key={c}>
            {chunkPieces(chunk, saved, marked, pickedHere, styles)}
            {c < last && (
              <Text
                style={[
                  gap > 0 && { letterSpacing: gap },
                  spaceMark && styles[MARK_STYLE[spaceMark]],
                  isInsideRun(pickedHere, chunk.endsAfter) && styles.picked,
                ]}
              >
                {' '}
              </Text>
            )}
          </Fragment>
        );
      })}
    </Text>
  );
});

/** The lines `from` to `to` of a block; the room of the lines above them is kept. */
const BlockLines = memo(function BlockLines({
  lines,
  from,
  to,
  ...words
}: BlockWords & { lines: Line[]; from: number; to: number }) {
  const end = Math.min(to, lines.length);
  if (from >= end) return null;
  return (
    <>
      {from > 0 && <View style={{ height: from * (words.type?.lineHeight ?? 0) }} />}
      {lines.slice(from, end).map((line, i) => (
        <TextLine key={from + i} line={line} {...words} />
      ))}
    </>
  );
});

/**
 * The words of a block that has no lines yet, laid out once to be measured:
 * only those whose width is not known (`keys` and `known`; all of them for
 * the title, which is not set in lines). `learnt` has it drawn again when
 * widths have come in.
 */
const LooseWords = memo(function LooseWords(words: BlockWords & { learnt: number }) {
  const { keys, known } = words;
  return (
    <>
      {words.chunks.map((_, c) => (keys && known.has(keys[c]) ? null : chunkNode(words, c, false)))}
    </>
  );
});

const NO_REPORT = () => {};

/**
 * A page of the book. Only its lines (and figures) are drawn, each where the page arithmetic puts it; `head` is what
 * stands above the first line of the text, `tail` what follows the last.
 */
const PageCopy = memo(function PageCopy(props: {
  /** The lines that hold a bookmark, joined by commas (a plain value: the page is memoised). */
  marks: string;
  markColor: string;
  page: number;
  starts: number[];
  map: LineMap;
  lines: (Line[] | null | undefined)[];
  chunks: (Chunk & { sentence: number })[][];
  types: BlockType[];
  saved: ReadonlySet<number>[][];
  marked: ReadonlyMap<number, MarkColor>[][];
  keys: string[][];
  known: ReadonlyMap<string, number>;
  figures: { figure: ReaderFigure; width: number; height: number }[][];
  pageWidth: number;
  left: number;
  tailTop: number;
  /** The height of a page: what follows the text scrolls when it is taller than its room. */
  viewport: number;
  background: string;
  styles: ReaderStyles;
  /** The selection, when it is in this text's page. */
  picked: PickedHere | null;
  onLineLayout: () => void;
  onFigure: (figure: ReaderFigure) => void;
  onFigureTouch: () => void;
  figureLabel: string;
  head: ReactNode;
  tail: ReactNode;
}) {
  const { page, starts, map, styles } = props;
  const marks = props.marks === '' ? [] : props.marks.split(',').map(Number);
  const top = starts[page];
  const next = starts[page + 1];
  // What the masks leave of the page in the reader itself.
  const from = top + (page > 0 ? PAGE_TOP_PAD : 0) - 0.5;
  const limit = next === undefined ? Infinity : next + (next === map.end ? 0 : PAGE_TOP_PAD) - 0.5;
  const rows: ReactNode[] = [];
  for (let i = lineAt(map, from); i < map.tops.length && map.tops[i] < limit; i++) {
    const p = map.paragraphs[i];
    const l = map.lines[i];
    const place = {
      position: 'absolute' as const,
      top: map.tops[i] - top,
      left: props.left,
      width: props.pageWidth,
    };
    if (l < 0) {
      const list = props.figures[p] ?? [];
      const one = list[l + list.length];
      if (!one) continue;
      rows.push(
        <View key={i} style={[styles.figure, place, { height: map.heights[i] }]}>
          <Pressable
            onTouchStart={props.onFigureTouch}
            onPress={() => props.onFigure(one.figure)}
            accessibilityLabel={props.figureLabel}
          >
            <FigureCut
              figure={one.figure}
              width={one.width}
              height={one.height}
              background={props.background}
            />
          </Pressable>
        </View>,
      );
      continue;
    }
    const line = props.lines[p]?.[l];
    if (!line) continue;
    if (marks.includes(i)) {
      rows.push(
        <Ionicons
          key={`mark${i}`}
          name="bookmark"
          size={MARK_SIZE}
          color={props.markColor}
          style={[
            styles.mark,
            {
              top: map.tops[i] - top + (map.heights[i] - MARK_SIZE) / 2,
              left: props.left - spacing.md + 3,
            },
          ]}
        />,
      );
    }
    rows.push(
      <View key={i} style={place}>
        <TextLine
          line={line}
          p={p}
          chunks={props.chunks[p]}
          type={props.types[p]}
          saved={props.saved[p]}
          marked={props.marked[p]}
          picked={props.picked?.paragraph === p ? props.picked : null}
          styles={styles}
          onChunkLayout={NO_REPORT}
          onLineLayout={props.onLineLayout}
          keys={props.keys[p]}
          known={props.known}
          pageWidth={props.pageWidth}
        />
      </View>,
    );
  }
  return (
    <>
      {props.head}
      {rows}
      {props.tail && props.tailTop < limit && (
        // A touch on the sources or the button is not a tap on the paper.
        <ScrollView
          style={[
            styles.copyTail,
            {
              top: props.tailTop - top,
              maxHeight: Math.max(0, props.viewport - (props.tailTop - top)),
            },
          ]}
          onTouchStart={props.onFigureTouch}
        >
          {props.tail}
        </ScrollView>
      )}
    </>
  );
});

/** A text the reader offers to go on with. */
interface NextText {
  id: string;
  title: string;
}

interface ReaderProps {
  text: ReadingText | null;
  entryParam: string | undefined;
  /** A text the user brought in: no level, no prepared explanations. */
  own?: boolean;
  /** The figures and tables of a text brought in from a PDF. */
  figures?: ReaderFigure[];
  /** What each paragraph is, one letter each (p, h, c, s); nothing when all are running text. */
  kinds?: string | null;
  /** The chapter after this one, for a chapter of a book of the user's own. */
  next?: NextText | null;
  /** The book it is a chapter of, for a book of the user's own. */
  bookTitle?: string | null;
  /** What was kept for this text and this reader, read before the first frame. */
  start: ReaderStart;
  /** Another typeface was chosen and kept: the reader is to be built anew. */
  onTypeface: () => void;
}

// Memoised: the screen above is rendered again when the navigation settles,
// and the reader need not be.
const Reader = memo(function Reader({
  text,
  entryParam,
  own = false,
  figures = NO_FIGURES,
  kinds,
  next,
  bookTitle,
  start,
  onTypeface,
}: ReaderProps) {
  const { colors, styles: plainStyles } = useThemed(makeStyles);
  const font = start.font;
  /** The typeface asked for; `font` follows once the page has faded out. */
  const wantedFont = useRef<ReaderFont>(start.font);
  /** The names in the list are set in their own typefaces once those are loaded. */
  const [facesReady, setFacesReady] = useState(false);
  const styles = useMemo(() => inTypeface(plainStyles, font), [plainStyles, font]);
  const { t } = useTranslation();
  const db = useDb();
  const insets = useSafeAreaInsets();

  const [picked, setPicked] = useState<Picked | null>(null);
  const [saved, setSaved] = useState<SavedWord[]>(start.saved);
  const [notice, setNotice] = useState<string | null>(null);
  /** The sentence whose translation the user asked to see. */
  const [translatedFor, setTranslatedFor] = useState<string | null>(null);
  /**
   * Sentences translated on the phone, by key: for a text of the user's own
   * whose explanations came without sentence translations. Null: it failed.
   */
  const [autoTranslations, setAutoTranslations] = useState<Record<string, string | null>>({});
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [fontSize, setFontSize] = useState(start.fontSize);
  /** The size asked for; `fontSize` follows once the page has faded out. */
  const wantedFontSize = useRef(start.fontSize);
  const fadingOut = useRef(false);
  const [fadeIns, setFadeIns] = useState(0);
  const [isRead, setIsRead] = useState(start.read);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const focusedEntry = useRef(false);

  const [dragging, setDragging] = useState(false);
  // The highlighter: what is marked in this text, the pen in the hand (null:
  // put away), the stroke under the finger, the highlight whose box is open.
  const [highlights, setHighlights] = useState<Highlight[]>(start.highlights);
  const [pen, setPen] = useState<MarkColor | null>(null);
  const [penColor, setPenColor] = useState<MarkColor>('yellow');
  const [stroke, setStroke] = useState<Highlight[] | null>(null);
  const [markOpen, setMarkOpen] = useState<{ id: number; note: string } | null>(null);
  const [marksListed, setMarksListed] = useState(false);
  const [keepMarked] = useState(markedKeeper);
  const penDown = useRef(false);
  const strokeFrom = useRef<Drag | null>(null);
  const strokeCounts = useRef<number[][]>([]);
  const strokeKey = useRef('');
  const strokeLive = useRef<Highlight[] | null>(null);
  const marksNow = useRef(start.highlights);
  const markQueue = useRef<Promise<void>>(Promise.resolve());
  const drag = useRef<Drag | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdStart = useRef({ x: 0, y: 0 });
  /**
   * In page mode the page lies in the middle of a strip that the finger
   * pulls sideways (the phone's own scrolling, so it follows at once); an
   * empty leaf of paper is on either side.
   */
  const stripRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const pagerRef = useRef<ComponentRef<typeof View>>(null);
  /** When the page was last pulled: a link or a button under the finger is not meant then. */
  const pulledAt = useRef(0);
  /** While two fingers are on the page: their distance at the last step of the type size. */
  const pinch = useRef<number | null>(null);
  /** When a figure was last touched. */
  const figureTouchedAt = useRef(0);
  const notPulled = () => timeNow() - pulledAt.current > PULL_PRESS_MS;
  /** True while the current touch can still turn out to be a short tap. */
  const touchIsTap = useRef(false);
  const touchedAt = useRef(0);
  const contentRef = useRef<ComponentRef<typeof View>>(null);
  // What the header's glass blurs in scroll mode: the text under it.
  const underRef = useRef<ComponentRef<typeof View>>(null);
  /** Page position of the page content, measured when a touch starts. */
  const contentOrigin = useRef({ x: 0, y: 0 });
  const paragraphOffsets = useRef<{ x: number; y: number }[]>([]);
  /** Measured boxes of each chunk, per paragraph, relative to its line (or, for the title, its block). */
  const chunkRects = useRef<(Rect | undefined)[][]>([]);
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const lineHeight = lineHeightFor(fontSize);
  /** Font size and screen width: what the lines depend on. */
  const layoutKey = `${fontSize}:${windowWidth}`;
  /** The `layoutKey` whose page has been shown; until then the page is being set. */
  const [settledFor, setSettledFor] = useState('');
  /** How far the page is scrolled, in steps of SCROLL_BAND_PX. */
  const [scrollBand, setScrollBand] = useState(0);
  // What was measured of this page the last time (src/reader/frameCache.ts):
  // with it the first frame is the page as it will stay. What no longer fits
  // is put right by the measurement.
  const frameKeys = (size: number, as: ReaderMode, read: boolean) => {
    const key = `${windowWidth}x${windowHeight}:${insets.top}:${insets.bottom}:${size}:${as}`;
    return { key, textKey: `${key}:${read ? 1 : 0}` };
  };
  const [keptFrame] = useState(() => {
    const { key, textKey } = frameKeys(start.fontSize, start.mode, start.read);
    return frameOf(getFrameCache(), text?.id ?? '', key, textKey);
  });
  /** Top of the first paragraph within the page. */
  const [firstParagraphTop, setFirstParagraphTop] = useState(keptFrame.top);
  // How wide every word is comes from the widths kept on the phone
  // (src/reader/widthCache.ts); a word that is not known yet is laid out once
  // to be measured. Lines are then worked out here, so turning the phone or
  // changing the font size needs no new measuring before the page is right.
  const widthCache = useMemo(
    () =>
      getWidthCache(
        `${FONT_FAMILIES[font]?.regular ?? readingFont}:${PixelRatio.getFontScale()}:${PixelRatio.get()}`,
        font === 'serif' ? '' : font,
      ),
    [font],
  );
  /** Counts up when a width was learnt: the lines that waited for it can be set. */
  const [widthsLearnt, setWidthsLearnt] = useState(0);
  /** What a reported width belongs to; filled in below, once the words are known. */
  const widthInfo = useRef<{ keys: string[][]; kinds: string | null | undefined }>({
    keys: [],
    kinds: undefined,
  });
  const pendingWidths = useRef<{ p: number; c: number; width: number; fontSize: number }[]>([]);
  const widthTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushWidths = useCallback(() => {
    widthTimer.current = null;
    const fresh = pendingWidths.current;
    pendingWidths.current = [];
    const { keys, kinds: blockKinds } = widthInfo.current;
    let learnt = false;
    for (const { p, c, width, fontSize: at } of fresh) {
      const key = keys[p]?.[c];
      if (key === undefined) continue;
      const kind = blockKinds?.[p - 1];
      const font = kind === 'c' || kind === 's' ? at * SMALL_TYPE : at;
      if (learnWidth(widthCache, key, width, font)) learnt = true;
    }
    if (learnt) setWidthsLearnt((count) => count + 1);
  }, [widthCache]);
  useEffect(
    () => () => {
      if (widthTimer.current) clearTimeout(widthTimer.current);
      widthTimer.current = null;
      keepWidthCache(widthCache);
    },
    [widthCache],
  );
  const noteWidth = (p: number, c: number, width: number) => {
    pendingWidths.current.push({ p, c, width, fontSize });
    if (widthTimer.current) clearTimeout(widthTimer.current);
    widthTimer.current = setTimeout(flushWidths, WIDTHS_QUIET_MS);
  };
  /** Width of the page as last laid out. */
  const [measuredPageWidth, setMeasuredPageWidth] = useState(keptFrame.width);

  // The title is block 0, so its words can be saved like any other; the
  // paragraphs follow. "paragraph" indexes below refer to these blocks.
  const blocks = useMemo(() => (text ? [[text.title], ...text.paragraphs] : []), [text]);

  const tokens = useMemo(() => blocks.map((block) => block.map(tokenize)), [blocks]);

  // Each block as a flat list of chunks, remembering their sentence.
  const paragraphChunks = useMemo(
    () =>
      tokens.map((sentences) =>
        sentences.flatMap((sentenceTokens, sentence) =>
          chunkTokens(sentenceTokens).map((chunk) => ({ ...chunk, sentence })),
        ),
      ),
    [tokens],
  );
  /** What each chunk's width is kept under: a heading is set bold. */
  const chunkKeys = useMemo(
    () =>
      paragraphChunks.map((chunks, p) =>
        p === 0
          ? []
          : chunks.map((chunk, c) =>
              widthKey(chunk, c < chunks.length - 1, kinds?.[p - 1] === 'h'),
            ),
      ),
    [paragraphChunks, kinds],
  );
  useLayoutEffect(() => {
    widthInfo.current = { keys: chunkKeys, kinds };
  }, [chunkKeys, kinds]);
  /** For the opening times: the words of the text and those not known when it opened. */
  const [openCount] = useState(() => {
    let words = 0;
    let unknown = 0;
    for (const keys of chunkKeys) {
      words += keys.length;
      for (const key of keys) if (!widthCache.widths.has(key)) unknown += 1;
    }
    return { words, unknown };
  });

  // On a tablet the page is a column in the middle: the room beside it
  // counts as part of the screen's edge everywhere below.
  const gutter = useGutter(READING_MAX);
  const sideLeft = insets.left + gutter;
  const sideRight = insets.right + gutter;
  const paddingLeft = spacing.md + sideLeft;
  // Each line ends with the space after its last word.
  const paddingRight = Math.max(0, spacing.md + sideRight - fontSize * SPACE_WIDTH_IN_FONT_SIZES);
  // The window size is known at once after a rotation; the measured width
  // follows a moment later and wins when it belongs to this orientation.
  const expectedPageWidth = windowWidth - paddingLeft - paddingRight;
  const pageWidth =
    Math.abs(measuredPageWidth - expectedPageWidth) < SAME_ORIENTATION_PX
      ? measuredPageWidth
      : expectedPageWidth;

  // A long text is measured in portions: the first one before the page is
  // shown, the others one after another once it is up. Paragraphs up to
  // `measureUpTo` have their words laid out to be measured; those after it
  // are empty boxes of an estimated height until their turn comes.
  const chunkCounts = useMemo(
    () => paragraphChunks.map((chunks) => chunks.length),
    [paragraphChunks],
  );
  const firstPortionEnd = useMemo(() => portionEnd(chunkCounts, 1), [chunkCounts]);
  const [measureUpTo, setMeasureUpTo] = useState(0);
  const measuring = Math.max(measureUpTo, firstPortionEnd);

  const [mode, setMode] = useState<ReaderMode>(start.mode);
  const modeRef = useRef<ReaderMode>(start.mode);
  /** In page mode: the place the shown page holds. The page follows it through every new layout. */
  const [pageAnchor, setPageAnchor] = useState<Anchor>(start.place ?? TEXT_START);
  /** While scrolling: the line at the top and how far the page is from it; follows the finger without a render. */
  const anchorRef = useRef<Anchor & { dy: number }>(
    start.place ? { ...start.place, dy: -PAGE_TOP_PAD } : { ...TEXT_START, dy: 0 },
  );
  const scrollY = useRef(0);
  /** The block where the user is: its portion is measured ahead of its turn. */
  const [nearParagraph, setNearParagraph] = useState(start.place?.paragraph ?? 0);
  /** True from opening a text at the place it was left until that place is shown. */
  const [restoring, setRestoring] = useState(start.place !== null);
  const nearEnd = useMemo(
    () => portionEnd(chunkCounts, nearParagraph),
    [chunkCounts, nearParagraph],
  );
  const measuredAhead = (p: number) => p <= measuring || (p >= nearParagraph && p <= nearEnd);
  /** Height of the part of the screen the text is read in. */
  const [viewport, setViewport] = useState(keptFrame.viewport);
  /** Height of what follows the text: sources and the "read" button. */
  const [tailHeight, setTailHeight] = useState(keptFrame.tail);
  // The pages of the book lie side by side in one sideways scroll view (the
  // pager), like the lines in the scroll view of the other mode.
  /** Where the pager stands. */
  const stripX = useRef(-1);
  /** The width the pager was last put in place for. */
  const stripWidth = useRef(0);
  /** True while a finger holds the pager. */
  const stripHeld = useRef(false);
  /** The page the pager itself asked for and no render has shown yet. */
  const fromPager = useRef<number | null>(null);
  // The page an arrow or the bar below is heading for, while the reader is
  // not there yet: the page number shows it at once, the pages follow.
  const aimRef = useRef<number | null>(null);
  const [aim, setAim] = useState<number | null>(null);
  /** Counts the far jumps: after one the page comes first, its neighbours in steps. */
  const [jumps, setJumps] = useState(0);
  /** Until when the pager is being put in place after the pages were cut anew. */
  const stripQuiet = useRef(0);
  /** When the pager last moved: only frames of a moving page count as stutter. */
  const stripMovedAt = useRef(0);
  /** The page last asked for, which a render may not show yet. */
  const shownPage = useRef(0);
  /** When a page was asked for; 0 when none is awaited. */
  const turnAsked = useRef(0);
  /** Runs when the pager has sent no report for a moment. */
  const restTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // After the page has been laid out anew its neighbours are drawn one step
  // at a time, not with it.
  const [spread, setSpread] = useState({ key: '', beside: 0 });
  /** Where the user was before jumping somewhere; null when there is nowhere to go back to. */
  const [returnPlace, setReturnPlace] = useState<Anchor | null>(null);
  /** The bar of the pages while a finger is on it: where it began and the page it is at. */
  const scrub = useRef<{ from: Anchor | null; at: number | null }>({ from: null, at: null });
  const [scrubbing, setScrubbing] = useState(false);
  // A touch on the bar is no page yet: the phone's own swipe up from the
  // bottom edge passes over it (the owner, 2026-12-31). The pages follow once
  // the finger has gone sideways; a finger that goes up or down is ignored.
  const scrubTouch = useRef<{ x: number; y: number; state: 'wait' | 'follow' | 'dead' }>({
    x: 0,
    y: 0,
    state: 'dead',
  });
  /** True while the row of jump buttons is shown above the page bar. */
  const [jumpOpen, setJumpOpen] = useState(false);
  /** True while the panel under the header is open: the look and the bookmark. */
  // The panel belongs to the screen as it was when opened: a turn of the
  // phone closes it.
  const [optionsFor, setOptionsFor] = useState<number | null>(null);
  const optionsOpen = optionsFor === windowWidth;
  /** Which sign of the open rail shows its choices beside it. */
  const [section, setSection] = useState<RailKey | null>(null);
  const setOptionsOpen = (open: boolean) => {
    setSection(null);
    setOptionsFor(open ? windowWidth : null);
  };
  /** The place the user marked by hand in this text, if any. */
  const [bookmarks, setBookmarks] = useState<Bookmark[]>(start.bookmarks);
  /** The bookmark being named, with what has been typed. */
  /** The sources under the text are a list behind a link until asked for. */
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [naming, setNaming] = useState<{ id: number; value: string } | null>(null);
  const { preference, setPreference } = useTheme();
  // The handle at the right edge, for getting through a long text quickly.
  const [contentHeight, setContentHeight] = useState(0);
  /** Where what follows the text starts within the scrolled content. */
  const [tailTop, setTailTop] = useState(0);
  const [thumbY] = useState(() => new Animated.Value(0));
  const [thumbHeld, setThumbHeld] = useState(false);
  /** How far through the text the handle is, in hundredths: shown while it is held. */
  const [thumbShare, setThumbShare] = useState(0);
  const thumb = useRef({ at: 0, from: 0, startY: 0, held: false, scrollRange: 0, thumbRange: 0 });
  const scrollRange = Math.max(0, contentHeight - viewport);
  const thumbRange = Math.max(0, viewport - THUMB_HEIGHT - 2 * spacing.xs);
  useEffect(() => {
    thumb.current.scrollRange = scrollRange;
    thumb.current.thumbRange = thumbRange;
  }, [scrollRange, thumbRange]);
  // The handle stays large for a moment after the finger: easier to take again.
  const thumbTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const releaseThumb = () => {
    thumb.current.held = false;
    if (thumbTimer.current) clearTimeout(thumbTimer.current);
    thumbTimer.current = setTimeout(() => setThumbHeld(false), THUMB_LARGE_MS);
  };
  useEffect(
    () => () => {
      if (thumbTimer.current) clearTimeout(thumbTimer.current);
    },
    [],
  );
  /** The figure shown large; null when none is. */
  const [zoomed, setZoomed] = useState<ReaderFigure | null>(null);
  /** Height of the screen an opened figure is shown on; the window's until it is laid out. */
  const openFigure = useCallback((figure: ReaderFigure) => {
    if (timeNow() - pulledAt.current > PULL_PRESS_MS) setZoomed(figure);
  }, []);
  const noteFigureTouch = useCallback(() => {
    figureTouchedAt.current = timeNow();
  }, []);
  const [zoomAreaHeight, setZoomAreaHeight] = useState(windowHeight);
  // The phone's back button closes an opened figure.
  useEffect(() => {
    if (!zoomed) return;
    const watch = BackHandler.addEventListener('hardwareBackPress', () => {
      setZoomed(null);
      return true;
    });
    return () => watch.remove();
  }, [zoomed]);
  /** Only the text on the screen: the header, the status bar and the page bar are put away. */
  const [fullScreen, setFullScreen] = useState(false);
  /** The height of the page bar, kept as empty room while the bars are put away. */
  const [barRoom, setBarRoom] = useState(0);
  // While scrolling the header lies over the text and leaves with it; the
  // text starts below it (a spacer of its height), so every place in the
  // text is the line right under the header's room, as before.
  const overHeader = mode === 'scroll' && !fullScreen;
  /** What a scroll report does; written further down, where its parts are known. */
  /** True when the reader itself moved the text: the header does not leave for that. */
  const jumped = useRef(false);
  const [turn, setTurn] = useState<Turn>(start.turn);
  // The pager's offset, for pages that wait under each other; the reader
  // hears every report too.
  const [stripAt] = useState(() => new Animated.Value(0));
  const stripHeard = useRef<((event: ScrollEvent) => void) | null>(null);
  const hearStrip = useCallback((event: ScrollEvent) => stripHeard.current?.(event), []);
  const onStripScrolled = useMemo(
    () =>
      // The handler is read when the pager reports, never while rendering.
      // eslint-disable-next-line react-hooks/refs
      Animated.event([{ nativeEvent: { contentOffset: { x: stripAt } } }], {
        useNativeDriver: true,
        listener: hearStrip,
      }),
    [stripAt, hearStrip],
  );
  /** The views of the pages in the pager, by page number: the curl takes a picture of one. */
  const pageViews = useRef(new Map<number, ComponentRef<typeof View>>());
  /** What the curl may ask of the pager; written further down. */
  const curlDoes = useRef<CurlHost | null>(null);
  const curlHost = useMemo<CurlHost>(
    () => ({
      view: () => curlDoes.current?.view() ?? null,
      has: (by) => curlDoes.current?.has(by) ?? false,
      step: (by) => curlDoes.current?.step(by) ?? false,
      taken: () => curlDoes.current?.taken(),
    }),
    [],
  );
  // The round options button of the scroll mode shows itself when the page
  // is touched or moves and goes `FAB_STAY_MS` after the last of either.
  const [fabOpacity] = useState(() => new Animated.Value(0));
  const [fabOn, setFabOn] = useState(false);
  const fabTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fabAwake = useRef(false);
  const wakeFab = useCallback(() => {
    if (fabTimer.current) clearTimeout(fabTimer.current);
    if (!fabAwake.current) {
      fabAwake.current = true;
      setFabOn(true);
      Animated.timing(fabOpacity, { toValue: 1, duration: 150, useNativeDriver: true }).start();
    }
    fabTimer.current = setTimeout(() => {
      fabAwake.current = false;
      setFabOn(false);
      Animated.timing(fabOpacity, { toValue: 0, duration: 300, useNativeDriver: true }).start();
    }, FAB_STAY_MS);
  }, [fabOpacity]);
  useEffect(() => {
    wakeFab();
    return () => {
      if (fabTimer.current) clearTimeout(fabTimer.current);
    };
  }, [wakeFab]);
  const scrolledRef = useRef<((event: ScrollEvent) => void) | null>(null);
  const hearScroll = useCallback((event: ScrollEvent) => scrolledRef.current?.(event), []);
  const bar = useHidingBar(!overHeader || optionsOpen, {
    keep: insets.top,
    listener: hearScroll,
    // Known before it is laid out: the row of the header under the status bar.
    startHeight: keptFrame.bar || insets.top + HEADER_ROW,
  });
  // Kept for the next opening, once the page is shown as it stays.
  const barHeight = bar.height;
  useEffect(() => {
    if (!text || settledFor !== layoutKey || fullScreen || zoomed || sourcesOpen) return;
    if (viewport <= 0 || barHeight <= 0) return;
    const timer = setTimeout(() => {
      const { key, textKey } = frameKeys(fontSize, mode, isRead);
      const cache = getFrameCache();
      const frame = {
        viewport,
        bar: barHeight,
        width: measuredPageWidth,
        top: firstParagraphTop,
        tail: tailHeight,
      };
      if (noteFrame(cache, text.id, key, textKey, frame)) keepFrameCache(cache);
    }, FRAME_KEEP_MS);
    return () => clearTimeout(timer);
    // frameKeys depends only on what is listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    text,
    settledFor,
    layoutKey,
    fullScreen,
    zoomed,
    sourcesOpen,
    viewport,
    barHeight,
    measuredPageWidth,
    firstParagraphTop,
    tailHeight,
    fontSize,
    mode,
    isRead,
    windowHeight,
    insets.top,
    insets.bottom,
  ]);
  const router = useRouter();
  // The book a chapter belongs to, shown above its title in the header.
  const inBook = bookTitle ?? (text?.book ? (findBook(text.book)?.title ?? null) : null);
  // The chapter after this one, for a chapter of a book.
  const following = useMemo(
    () => next ?? (text ? nextChapter(text, SHOW_DRAFTS) : null),
    [next, text],
  );

  // The type of each block: a caption and small print (notes, references) are
  // set smaller and tighter, as in print. Widths scale with the font size, so
  // a block's own size is all its lines need.
  const blockType = useMemo(
    () =>
      paragraphChunks.map((_, p) => {
        const kind = p > 0 ? kinds?.[p - 1] : undefined;
        if (kind !== 'c' && kind !== 's') return { font: fontSize, lineHeight, kind };
        const font = fontSize * SMALL_TYPE;
        return { font, lineHeight: Math.round(font * SMALL_LEADING), kind };
      }),
    [paragraphChunks, kinds, fontSize, lineHeight],
  );

  const headingBlocks = useMemo(() => {
    const found = new Set<number>();
    for (let k = 0; k < (kinds?.length ?? 0); k++) if (kinds?.[k] === 'h') found.add(k + 1);
    return found;
  }, [kinds]);

  // Lines of each paragraph: null for the title, undefined until every width
  // of the paragraph is known.
  const lines = useMemo(
    () =>
      paragraphChunks.map((chunks, p) => {
        if (p === 0) return null;
        const { font } = blockType[p];
        const widths: number[] = [];
        for (let c = 0; c < chunks.length; c++) {
          const unit = widthCache.widths.get(chunkKeys[p][c]);
          if (unit === undefined) return undefined;
          widths.push(unit * font);
        }
        // The same lines as before where nothing changed: they are not drawn again.
        return breakLinesOnce(chunks, widths, pageWidth, font);
      }),
    // widthsLearnt stands for what the cache holds.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [paragraphChunks, chunkKeys, widthCache, widthsLearnt, pageWidth, blockType],
  );
  /** The first paragraph that still has to be measured; past the end when none is left. */
  const firstUnset = useMemo(() => {
    const index = lines.findIndex((blockLines) => blockLines === undefined);
    return index < 0 ? lines.length : index;
  }, [lines]);
  // Every word of the text is known: what was learnt is kept for next time.
  useEffect(() => {
    if (firstUnset >= lines.length) keepWidthCache(widthCache);
  }, [firstUnset, lines.length, widthCache]);
  const nearSet = useMemo(() => {
    for (let p = Math.max(1, nearParagraph); p <= nearEnd; p++) {
      if (lines[p] === undefined) return false;
    }
    return true;
  }, [lines, nearParagraph, nearEnd]);
  // The page can be shown as soon as its first portion is set; a page of a
  // book, or the place a text is opened at, also needs its own lines.
  const pageSet = firstUnset > firstPortionEnd && (nearSet || !(mode === 'page' || restoring));
  /** Height of a paragraph that has not been measured yet. */
  const estimatedHeight = (p: number) =>
    estimateLineCount(
      paragraphChunks[p].reduce(
        (sum, chunk) => sum + chunk.pieces.reduce((n, piece) => n + piece.text.length, 1),
        0,
      ),
      pageWidth,
      blockType[p].font,
    ) * blockType[p].lineHeight;

  // The figures above each block's text, each as high as it is shown: as wide
  // as the page when that fits a screen, smaller otherwise.
  const blockFigures = useMemo(() => {
    const perBlock: { figure: ReaderFigure; width: number; height: number }[][] = [];
    const tallest = Math.max(120, (viewport || windowHeight * 0.75) - PAGE_TOP_PAD - FIGURE_GAP);
    for (const figure of figures) {
      // Block 0 is the title; a figure after the last paragraph stands before it.
      const p = Math.max(1, Math.min(figure.paragraph + 1, paragraphChunks.length - 1));
      const height = Math.min(tallest, Math.round(pageWidth / Math.max(0.05, figure.aspect)));
      (perBlock[p] ??= []).push({ figure, width: height * figure.aspect, height });
    }
    return perBlock;
  }, [figures, paragraphChunks.length, pageWidth, viewport, windowHeight]);
  const leads = useMemo(
    () => blockFigures.map((list) => list.map((one) => one.height + FIGURE_GAP)),
    [blockFigures],
  );
  const leadOf = (p: number) => (leads[p] ?? []).reduce((sum, height) => sum + height, 0);

  // Only the paragraphs near the screen are drawn; the others keep their
  // height (lines times line height) and are filled in when they come close.
  // A rotation or a new font size then sets a screenful of words, not a text.
  const drawn = useMemo(() => {
    if (!pageSet) return null;
    // While a changed page is still hidden only what will be seen is drawn,
    // so that it comes back sooner; the rest follows once it is back.
    const margin = settledFor !== layoutKey ? 0 : Math.max(DRAW_AHEAD_MIN_PX, windowHeight / 2);
    const from = scrollBand * SCROLL_BAND_PX - margin;
    const to = (scrollBand + 1) * SCROLL_BAND_PX + windowHeight + margin;
    let top = firstParagraphTop;
    return lines.map((blockLines, p): DrawnRange => {
      if (blockLines === null) return DRAW_ALL;
      if (!blockLines) {
        top += leadOf(p) + estimatedHeight(p) + PARAGRAPH_GAP;
        return DRAW_ALL;
      }
      const height = blockType[p].lineHeight;
      const first = top + leadOf(p);
      const bottom = first + blockLines.length * height;
      const near = bottom >= from && top <= to;
      top = bottom + PARAGRAPH_GAP;
      // The pages of a book draw their own lines (PageCopy).
      if (mode === 'page') return DRAW_NONE;
      // A selection can be drawn out over the whole of its paragraph.
      if (picked?.paragraph === p) return DRAW_ALL;
      if (!near) return DRAW_NONE;
      return {
        near,
        from: Math.max(0, Math.floor((from - first) / height)),
        to: Math.min(blockLines.length, Math.ceil((to - first) / height)),
      };
    });
    // estimatedHeight depends only on what is listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    lines,
    pageSet,
    pageWidth,
    blockType,
    scrollBand,
    windowHeight,
    viewport,
    mode,
    firstParagraphTop,
    picked?.paragraph,
    settledFor,
    layoutKey,
    leads,
  ]);
  // Once the page is up and a portion is done, the next one is measured.
  useEffect(() => {
    if (settledFor !== layoutKey || firstUnset <= measuring || firstUnset >= lines.length) return;
    const timer = setTimeout(() => setMeasureUpTo(portionEnd(chunkCounts, firstUnset)), 0);
    return () => clearTimeout(timer);
  }, [settledFor, layoutKey, firstUnset, measuring, lines.length, chunkCounts]);
  /** For code that runs later than the render it was created in. */
  const latestLayout = useRef({ lines, blockType, layoutKey });
  useEffect(() => {
    latestLayout.current = { lines, blockType, layoutKey };
  }, [lines, blockType, layoutKey]);

  // Where every line is, worked out from the lines alone (a block that is not
  // measured yet counts with its estimate): pages are cut from it, and the
  // place being read is found again after the lines have changed.
  const lineMap = useMemo(
    () =>
      mapLines(
        lines.map((blockLines, p) =>
          blockLines === null
            ? 0
            : blockLines
              ? blockLines.length
              : Math.round(estimatedHeight(p) / blockType[p].lineHeight),
        ),
        lineHeight,
        firstParagraphTop,
        PARAGRAPH_GAP,
        leads,
        blockType.map((type) => type.lineHeight),
      ),
    // estimatedHeight depends only on what is listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lines, lineHeight, firstParagraphTop, pageWidth, blockType, leads],
  );
  const starts = useMemo(
    () =>
      mode === 'page'
        ? pageStarts(
            lineMap,
            lineHeight,
            viewport,
            tailHeight,
            PAGE_TOP_PAD,
            headingBlocks,
            PAGE_OVERHANG * fontSize,
          )
        : [0],
    [mode, lineMap, lineHeight, viewport, tailHeight, headingBlocks, fontSize],
  );
  /** Top of the line an anchor names; the title's block is the top of the text. */
  const anchorTop = (anchor: Anchor): number =>
    anchor.paragraph === 0 ? 0 : topOf(lineMap, anchorLine(anchor));
  /** The line of the map an anchor names. */
  const anchorLine = (anchor: Anchor): number => {
    // Below zero: one of the figures above the block's text.
    const line =
      anchor.chunk < 0
        ? anchor.chunk
        : Math.max(
            0,
            lines[anchor.paragraph]?.findIndex(
              (one) => anchor.chunk >= one.start && anchor.chunk < one.end,
            ) ?? 0,
          );
    return lineIndex(lineMap, anchor.paragraph, line);
  };
  /** The place a line of the map stands for. */
  const anchorOfLine = (index: number): Anchor => {
    const paragraph = lineMap.paragraphs[index];
    if (paragraph === undefined) return { paragraph: lines.length, chunk: 0 };
    const line = lineMap.lines[index];
    return { paragraph, chunk: line < 0 ? line : (lines[paragraph]?.[line]?.start ?? 0) };
  };
  const page = mode === 'page' ? pageOf(starts, anchorTop(pageAnchor)) : 0;
  const placed = useRef({ y: 0, until: 0 });
  const placeAgain = () => {
    if (modeRef.current !== 'scroll' || timeNow() > placed.current.until) return;
    scrollRef.current?.scrollTo({ y: placed.current.y, animated: false });
  };
  // The page is kept where it is being read: at its page of the book, or,
  // while scrolling, at the same line when lines above it have changed.
  useLayoutEffect(() => {
    // In page mode this scroll view is not seen: it only measures.
    if (!pageSet || viewport <= 0 || mode === 'page') return;
    const target = Math.max(0, anchorTop(anchorRef.current) + anchorRef.current.dy);
    if (Math.abs(target - scrollY.current) < 1) return;
    scrollY.current = target;
    jumped.current = true;
    scrollRef.current?.scrollTo({ y: target, animated: false });
    // With the kept numbers this runs before the phone has laid the text
    // out, and a place beyond what is laid out is not taken: it is asked
    // for again as the text gets its height.
    placed.current = { y: target, until: timeNow() + PLACE_AGAIN_MS };
    // anchorTop depends only on what is listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageSet, viewport, mode, lineMap]);

  // The place is written down a moment after the page has come to rest.
  const positionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingPosition = useRef<(() => void) | null>(null);
  const notePosition = (anchor: Anchor) => {
    if (!text) return;
    const id = text.id;
    const fraction = anchorTop(anchor) / Math.max(1, lineMap.end);
    pendingPosition.current = () => {
      pendingPosition.current = null;
      setNearParagraph(anchor.paragraph);
      setReadingPosition(db, id, { ...anchor, fraction }).catch(() => {});
    };
    if (positionTimer.current) clearTimeout(positionTimer.current);
    positionTimer.current = setTimeout(() => pendingPosition.current?.(), POSITION_SAVE_MS);
  };
  useEffect(
    () => () => {
      if (positionTimer.current) clearTimeout(positionTimer.current);
      pendingPosition.current?.();
    },
    [],
  );

  /** Boxes of a block's chunks, relative to the block. */
  const rectsOf = (p: number): (Rect | undefined)[] => {
    const rects = chunkRects.current[p] ?? [];
    const blockLines = lines[p];
    if (!blockLines) return rects;
    const result: (Rect | undefined)[] = [];
    const range = mode === 'page' ? DRAW_ALL : (drawn?.[p] ?? DRAW_ALL);
    blockLines.forEach((line, l) => {
      // Boxes of a line that is not drawn are leftovers.
      if (l < range.from || l >= range.to) return;
      // Where a word of a set line is follows from the widths the line was
      // broken with: the words are not asked for their boxes.
      const { font, lineHeight } = blockType[p];
      const top = l * lineHeight;
      const widths: number[] = [];
      for (let c = line.start; c < line.end; c++) {
        widths.push((widthCache.widths.get(chunkKeys[p][c]) ?? 0) * font);
      }
      const gap = lineGap(line, chunkKeys[p], widthCache.widths, font, pageWidth);
      let x = 0;
      for (let c = line.start; c < line.end; c++) {
        const width = widths[c - line.start];
        result[c] = { x, y: top, width, height: lineHeight };
        x += width + gap;
      }
    });
    return result;
  };

  // The page fades in once its words have been measured, and again after
  // every change of its lines: a rotation (the old lines are gone at once) or
  // a new font size (which first fades the old page out, see changeFontSize).
  const [pageOpacity] = useState(() => new Animated.Value(0));
  // How long the opening took, for the settings screen of a test build.
  const opened = useRef<{ found: number; mounted: number; set: number; done: boolean }>({
    found: timeNow(),
    mounted: 0,
    set: 0,
    done: false,
  });
  useLayoutEffect(() => {
    opened.current.mounted = timeNow();
  }, []);
  // How long the page takes to settle after such a change is measured here,
  // on this phone, and the fade-in lasts as long as the slowest one so far.
  const settleTimes = useRef(start.settle);
  const settle = useRef({ kind: null as keyof SettleTimes | null, start: 0, last: 0 });
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shownWindowWidth = useRef(windowWidth);
  const finishSettle = useCallback(() => {
    settleTimer.current = null;
    const { kind, start, last } = settle.current;
    settle.current.kind = null;
    if (!kind) return;
    const next = withMeasurement(settleTimes.current, kind, last - start);
    if (next === settleTimes.current) return;
    settleTimes.current = next;
    setSetting(db, SETTLE_SETTING, JSON.stringify(next)).catch(() => {});
  }, [db]);
  // The page stays hidden until its layout reports have stopped, and only
  // then fades in: a fade that runs while the phone is still laying the page
  // out stutters, however long it is.
  const revealTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const revealDeadline = useRef(0);
  const revealDuration = useRef(FADE_IN_MS);
  const reveal = useCallback(() => {
    revealTimer.current = null;
    // What is drawn after this, off the screen, is not part of the wait.
    if (settleTimer.current) clearTimeout(settleTimer.current);
    finishSettle();
    if (!opened.current.done) {
      opened.current.done = true;
      const since = (at: number) => Math.max(0, Math.round(at - start.began));
      const { words, unknown } = openCount;
      const times: OpenTimes = {
        screen: since(start.screenAt),
        found: since(opened.current.found),
        mounted: since(opened.current.mounted),
        set: since(opened.current.set),
        shown: since(timeNow()),
        words,
        unknown,
      };
      setSetting(db, OPEN_SETTING, JSON.stringify(times)).catch(() => {});
    }
    Animated.timing(pageOpacity, {
      toValue: 1,
      duration: revealDuration.current,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (!finished) return;
      setSettledFor(latestLayout.current.layoutKey);
      // The place the text was left at is on the screen now.
      setRestoring(false);
    });
  }, [pageOpacity, finishSettle, db, start, openCount]);
  // Turning the phone lays the old lines out at the new width at once, before
  // the new lines are ready: hide the page the moment the turn is reported.
  useEffect(() => {
    const subscription = Dimensions.addEventListener(
      'change',
      ({ window }: { window: ScaledSize }) => {
        // Only a new width sets the lines again and brings the page back.
        if (window.width === shownWindowWidth.current) return;
        pageOpacity.stopAnimation();
        pageOpacity.setValue(0);
      },
    );
    return () => subscription.remove();
  }, [pageOpacity]);
  /** Every layout report while a change is settling pushes its end further out. */
  const noteLayout = () => {
    const now = timeNow();
    if (settle.current.kind) {
      settle.current.last = now;
      if (settleTimer.current) clearTimeout(settleTimer.current);
      settleTimer.current = setTimeout(finishSettle, SETTLE_QUIET_MS);
    }
    // The page shows once the reports have stopped for a moment.
    if (revealTimer.current) {
      clearTimeout(revealTimer.current);
      const left = revealDeadline.current - now;
      revealTimer.current = setTimeout(reveal, Math.max(0, Math.min(REVEAL_QUIET_MS, left)));
    }
  };
  useEffect(
    () => () => {
      if (settleTimer.current) clearTimeout(settleTimer.current);
      settleTimer.current = null;
    },
    [],
  );
  useLayoutEffect(() => {
    pageOpacity.stopAnimation();
    pageOpacity.setValue(0);
    if (!pageSet) return;
    if (opened.current.set === 0) opened.current.set = timeNow();
    // What changed: the screen width (rotation) or, after a fade-out, the font size.
    const now = Date.now();
    const turned = shownWindowWidth.current !== windowWidth;
    shownWindowWidth.current = windowWidth;
    if (turned || fadeIns > 0) {
      settle.current = { kind: turned ? 'rotation' : 'size', start: now, last: now };
      if (settleTimer.current) clearTimeout(settleTimer.current);
      settleTimer.current = setTimeout(finishSettle, SETTLE_QUIET_MS);
    }
    const wait = maxSettleWait(settleTimes.current);
    revealDeadline.current = now + wait;
    // The opening: the header stands at once and the text appears like any screen's content.
    const opening = !opened.current.done;
    revealDuration.current = turned
      ? FADE_IN_AFTER_TURN_MS
      : opening
        ? FADE_IN_OPENING_MS
        : FADE_IN_MS;
    revealTimer.current = setTimeout(reveal, wait);
    return () => {
      if (revealTimer.current) clearTimeout(revealTimer.current);
      revealTimer.current = null;
    };
  }, [pageSet, fadeIns, windowWidth, pageOpacity, finishSettle, reveal]);

  const savedIndexes = useMemo(
    () =>
      blocks.map((block, p) =>
        block.map((sentence, s) => savedWordIndexes(saved, sentence, tokens[p][s])),
      ),
    [saved, blocks, tokens],
  );
  const shape = useMemo(() => blocks.map((block) => block.length), [blocks]);
  const markedIndexes = useMemo(
    () => keepMarked(stroke ? [...highlights, ...stroke] : highlights, shape),
    [keepMarked, highlights, stroke, shape],
  );
  const pickedHere = useMemo<PickedHere | null>(
    () =>
      picked && {
        paragraph: picked.paragraph,
        sentence: picked.sentence,
        set: new Set(picked.wordIndexes),
      },
    [picked],
  );
  // One function for every word, the same on every render, so that a word's
  // line is not drawn again for it; it reaches the latest code through a ref.
  const layoutNotes = useRef({ noteLayout, noteWidth });
  useLayoutEffect(() => {
    layoutNotes.current = { noteLayout, noteWidth };
  });
  const onChunkLayout = useCallback((p: number, c: number, layout: LayoutRectangle) => {
    (chunkRects.current[p] ??= [])[c] = layout;
    layoutNotes.current.noteLayout();
    if (p > 0) layoutNotes.current.noteWidth(p, c, layout.width);
  }, []);
  const onLineLayout = useCallback(() => {
    layoutNotes.current.noteLayout();
  }, []);

  // How smoothly the page moves is measured here (see src/reader/smooth.ts):
  // while it scrolls or turns, the gap between every two frames is noted.
  const smooth = useRef(noSmoothness());
  const frameWatch = useRef({
    kind: 'scroll' as 'scroll' | 'turn',
    until: 0,
    last: 0,
    running: false,
  });
  const keepSmoothness = useCallback(() => {
    const measured = smooth.current;
    if (measured.scroll.frames + measured.turn.frames === 0) return;
    setSetting(db, SMOOTH_SETTING, JSON.stringify(measured)).catch(() => {});
  }, [db]);
  // Kept when the reader is left, and each time the page comes to rest.
  useEffect(() => keepSmoothness, [keepSmoothness]);
  const watchFrames = useCallback(
    (kind: 'scroll' | 'turn', ms: number) => {
      const watch = frameWatch.current;
      watch.kind = kind;
      watch.until = timeNow() + ms;
      if (watch.running) return;
      watch.running = true;
      watch.last = 0;
      const tick = () => {
        const now = timeNow();
        // Of a page turn only the frames while the strip moves count: what
        // is built once it rests is not seen.
        if (watch.last > 0 && (watch.kind !== 'turn' || watch.last - stripMovedAt.current < 80))
          addFrame(smooth.current[watch.kind], now - watch.last);
        watch.last = now;
        if (now < watch.until) requestAnimationFrame(tick);
        else {
          watch.running = false;
          keepSmoothness();
        }
      };
      requestAnimationFrame(tick);
    },
    [keepSmoothness],
  );
  /** When the lines of a new stretch were asked for; 0 when none are awaited. */
  const bandAsked = useRef(0);
  useLayoutEffect(() => {
    if (bandAsked.current === 0) return;
    const took = timeNow() - bandAsked.current;
    bandAsked.current = 0;
    if (took > smooth.current.drawWorst) smooth.current.drawWorst = took;
  }, [scrollBand]);
  /** Where the strip rests: the page in the middle, one screen in. */
  /** The place of page `index`. */
  const anchorOfPage = (index: number): Anchor =>
    index <= 0 ? TEXT_START : anchorOfLine(lineAt(lineMap, starts[index] + PAGE_TOP_PAD - 0.5));
  // The pager stands at the page being read. It is put there when the page
  // changed by something other than the finger: a jump, a rotation, a new
  // font size, the mode, the place kept from last time.
  useLayoutEffect(() => {
    if (turnAsked.current > 0) {
      smooth.current.turnWorst = Math.max(smooth.current.turnWorst, timeNow() - turnAsked.current);
      turnAsked.current = 0;
    }
    if (mode !== 'page' || !pageSet || windowWidth <= 0) return;
    const turned = stripWidth.current !== windowWidth;
    stripWidth.current = windowWidth;
    if (turned) {
      // What the pager reports while the pages are cut anew is not a pull.
      stripQuiet.current = timeNow() + STRIP_QUIET_MS;
      fromPager.current = null;
      aimRef.current = null;
    } else if (fromPager.current !== null) {
      // The pager is already there, or on its way: it is not moved.
      if (fromPager.current === page) fromPager.current = null;
      return;
    }
    shownPage.current = page;
    const x = page * windowWidth;
    if (turned || Math.abs(stripX.current - x) >= 0.5) {
      stripX.current = x;
      stripAt.setValue(x);
      stripRef.current?.scrollTo({ x, animated: false });
    }
    // Android does not take a place beyond what the pager holds at that
    // moment: when the pages have just become more (what follows the text got
    // a page of its own once its height was known), the pager stayed a page
    // short, on a page that is not drawn (the owner saw an empty last page,
    // 2026-12-31). What it reports meanwhile is no pull, and it is put in
    // place again once the new pages are laid out.
    stripQuiet.current = timeNow() + STRIP_QUIET_MS;
    const again = () => {
      if (stripHeld.current || fromPager.current !== null || aimRef.current !== null) return;
      if (shownPage.current !== page) return;
      stripRef.current?.scrollTo({ x, animated: false });
    };
    const timers = [50, 200, 500].map((ms) => setTimeout(again, ms));
    return () => timers.forEach(clearTimeout);
  }, [mode, pageSet, page, windowWidth, starts.length, stripAt]);
  const spreadKey = `${layoutKey}:${mode}:${jumps}`;
  const beside = spread.key === spreadKey ? spread.beside : 0;
  useEffect(() => {
    if (mode !== 'page' || settledFor !== layoutKey || beside >= PAGES_BESIDE) return;
    const timer = setTimeout(
      () => setSpread({ key: spreadKey, beside: beside + 1 }),
      BESIDE_GAP_MS,
    );
    return () => clearTimeout(timer);
  }, [mode, settledFor, layoutKey, spreadKey, beside]);
  const latestBand = useRef(scrollBand);
  useLayoutEffect(() => {
    latestBand.current = scrollBand;
  }, [scrollBand]);

  // When opened from a saved word, select that entry and scroll to it once.
  const focusOnEntry = (words: SavedWord[]) => {
    if (focusedEntry.current || !entryParam) return;
    focusedEntry.current = true;
    const entry = words.find((word) => String(word.id) === entryParam);
    if (!entry) return;
    for (let p = 0; p < blocks.length; p++) {
      const s = blocks[p].indexOf(entry.sentence);
      if (s < 0) continue;
      const wordIndexes = wordIndexesOfEntry(entry, tokens[p][s]);
      if (wordIndexes.length === 0) return;
      setPicked({ paragraph: p, sentence: s, wordIndexes });
      // A word far down a long text: have its paragraph measured with the first portion.
      setMeasureUpTo((previous) => Math.max(previous, p));
      // The layout is measured asynchronously; retry briefly until it is known.
      let attempts = 0;
      const scroll = () => {
        const offset = paragraphOffsets.current[p];
        const chunk = paragraphChunks[p].findIndex(
          (candidate) => candidate.sentence === s && candidate.firstWord >= 0,
        );
        // The paragraph may not be drawn yet: its line is enough to know where it is.
        const layout = latestLayout.current;
        const line = layout.lines[p]?.findIndex((l) => chunk >= l.start && chunk < l.end) ?? -1;
        if (modeRef.current === 'page') {
          // The page that holds the word is shown.
          setPageAnchor({ paragraph: p, chunk: Math.max(0, chunk) });
          setNearParagraph(p);
        } else if (offset && line >= 0) {
          scrollRef.current?.scrollTo({
            y: Math.max(offset.y + line * (layout.blockType[p]?.lineHeight ?? 0) - 96, 0),
            animated: true,
          });
        } else if (attempts++ < 40) {
          setTimeout(scroll, 100);
        }
      };
      setTimeout(scroll, 100);
      return;
    }
  };

  // Reload on focus so words added elsewhere are marked too.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        // They were read before the reader was mounted.
        firstFocus.current = false;
        focusOnEntry(start.saved);
        return;
      }
      let cancelled = false;
      listWords(db)
        .then((words) => {
          if (cancelled) return;
          setSaved(words);
          focusOnEntry(words);
        })
        .catch(() => {
          // Marking saved words is a convenience; reading still works without it.
        });
      return () => {
        cancelled = true;
      };
      // focusOnEntry only acts once, on the first load.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [db]),
  );

  const textId = text?.id;
  useEffect(() => {
    // The list of texts offers the ones opened last.
    if (textId) noteTextOpened(db, textId).catch(() => {});
  }, [db, textId]);

  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
      if (holdTimer.current) clearTimeout(holdTimer.current);
    },
    [],
  );

  const showNotice = (message: string) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice(message);
    noticeTimer.current = setTimeout(() => setNotice(null), NOTICE_MS);
  };

  if (!text) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>{t('texts.notFound')}</Text>
      </View>
    );
  }

  /** Finds the word at a point of the screen, if there is one. */
  /** What of the text page `index` shows: from `from` up to `limit`. */
  const pageSpan = (index: number) => {
    const next = starts[index + 1];
    return {
      from: starts[index] + (index > 0 ? PAGE_TOP_PAD : 0) - 0.5,
      limit: next === undefined ? Infinity : next + (next === lineMap.end ? 0 : PAGE_TOP_PAD) - 0.5,
    };
  };
  /** Where a block stands in the text: laid out in the scroll view, worked out for a page. */
  const offsetOf = (p: number): { x: number; y: number } | undefined =>
    mode === 'page' && p > 0
      ? lines[p]
        ? { x: paddingLeft, y: topOf(lineMap, lineIndex(lineMap, p, 0)) }
        : undefined
      : paragraphOffsets.current[p];
  const wordAt = (pageX: number, pageY: number): Drag | null => {
    const x = pageX - contentOrigin.current.x;
    const y = pageY - contentOrigin.current.y;
    // Of a page of the book only its own lines can be touched.
    const span = mode === 'page' ? pageSpan(page) : null;
    if (span && (y < span.from || y >= span.limit)) return null;
    const near = span ? lineMap.paragraphs[lineAt(lineMap, y)] : 0;
    for (let p = 0; p < paragraphChunks.length; p++) {
      if (span && p !== 0 && Math.abs(p - near) > 1) continue;
      const offset = offsetOf(p);
      // Boxes of a paragraph that is not drawn are leftovers.
      if (!offset || (!span && drawn?.[p]?.near === false)) continue;
      const rects = rectsOf(p);
      const localX = x - offset.x;
      const localY = y - offset.y;
      const hit = rects.findIndex(
        (rect) =>
          rect &&
          localX >= rect.x &&
          localX <= rect.x + rect.width &&
          localY >= rect.y &&
          localY <= rect.y + rect.height,
      );
      const rect = rects[hit];
      if (!rect) continue;
      const chunk = paragraphChunks[p][hit];
      const wordIndex = wordAtFraction(chunk, (localX - rect.x) / rect.width);
      return wordIndex < 0 ? null : { paragraph: p, sentence: chunk.sentence, anchor: wordIndex };
    }
    return null;
  };

  /** The word under the finger, or the one beside it when the finger is on a space. */
  const wordNear = (pageX: number, pageY: number): Drag | null => {
    for (const dx of [0, -8, 8, -16, 16, -24, 24]) {
      const word = wordAt(pageX + dx, pageY);
      if (word) return word;
    }
    return null;
  };

  const showThumb = mode === 'scroll' && pageSet && viewport > 0 && contentHeight > 3 * viewport;
  /** Where the text is being read now. */
  const placeNow = (): Anchor =>
    mode === 'page'
      ? pageAnchor
      : { paragraph: anchorRef.current.paragraph, chunk: anchorRef.current.chunk };
  /**
   * Goes straight to a place, in either mode, without the page turn. The
   * place left is remembered, so that the user can come back to it.
   */
  const jumpTo = (anchor: Anchor, remember = true) => {
    setReturnPlace(remember ? placeNow() : null);
    setPicked(null);
    setNotice(null);
    setNearParagraph(Math.min(anchor.paragraph, lines.length - 1));
    fromPager.current = null;
    aimRef.current = null;
    setAim(null);
    if (mode === 'page') {
      // Far away none of the pages drawn now is of use: the page itself
      // comes first.
      if (Math.abs(pageOf(starts, anchorTop(anchor)) - page) > 1) setJumps((n) => n + 1);
      anchorRef.current = { ...anchor, dy: anchor.paragraph === 0 ? 0 : -PAGE_TOP_PAD };
      setPageAnchor(anchor);
    } else {
      anchorRef.current = { ...anchor, dy: 0 };
      const y = Math.max(0, anchorTop(anchor));
      // Already there: no report follows that would bring the header back.
      if (Math.abs(y - scrollY.current) < 1) bar.show();
      else jumped.current = true;
      scrollRef.current?.scrollTo({ y, animated: false });
    }
    notePosition(anchor);
  };
  const bookmarkName = (one: Bookmark) =>
    one.name ?? t('reader.bookmarkName', { number: one.number });
  /** Where a bookmark is, for its row in the list: the page or the share, and the words there. */
  const bookmarkWhere = (one: Bookmark) => {
    const top = pageSet ? anchorTop(one) : 0;
    const place =
      mode === 'page'
        ? t('reader.pageShort', { page: pageOf(starts, top) + 1 })
        : `%${Math.round((100 * top) / Math.max(1, lineMap.end))}`;
    const words = (paragraphChunks[one.paragraph] ?? [])
      .slice(Math.max(0, one.chunk), Math.max(0, one.chunk) + 8)
      .map((chunk) => chunk.pieces.map((piece) => piece.text).join(''))
      .join(' ');
    return words ? `${place} · ${words}` : place;
  };
  /** Puts a new bookmark at a place; the others stay. */
  const putBookmark = (place: Anchor) => {
    if (!textId) return;
    addBookmark(db, textId, place)
      .then((one) => {
        setBookmarks((list) =>
          [...list, one].sort((x, y) => x.paragraph - y.paragraph || x.chunk - y.chunk),
        );
        showNotice(t('reader.bookmarkPlaced', { name: bookmarkName(one) }));
      })
      .catch(() => {});
  };
  /** A bookmark where the text is being read now. */
  const placeBookmark = () => {
    setOptionsOpen(false);
    putBookmark(placeNow());
  };
  /** A bookmark at the line of the picked word. */
  const placeBookmarkAtPicked = () => {
    if (!picked) return;
    const first = Math.min(...picked.wordIndexes);
    const chunk = paragraphChunks[picked.paragraph].findIndex(
      (one) => one.sentence === picked.sentence && first >= one.firstWord && first <= one.lastWord,
    );
    setPicked(null);
    putBookmark({ paragraph: picked.paragraph, chunk: Math.max(0, chunk) });
  };
  const goToBookmark = (one: Bookmark) => {
    setOptionsOpen(false);
    setNaming(null);
    jumpTo({ paragraph: one.paragraph, chunk: one.chunk });
  };
  const dropBookmark = (one: Bookmark) => {
    setBookmarks((list) => list.filter((other) => other.id !== one.id));
    removeBookmark(db, one.id).catch(() => {});
  };
  const nameBookmark = () => {
    if (!naming) return;
    const name = naming.value.trim();
    setBookmarks((list) =>
      list.map((one) => (one.id === naming.id ? { ...one, name: name === '' ? null : name } : one)),
    );
    renameBookmark(db, naming.id, name).catch(() => {});
    setNaming(null);
  };
  const copyPicked = (words: string) => {
    copyText(words)
      .then((done) => showNotice(t(done ? 'reader.copied' : 'reader.copyFailed')))
      .catch(() => {});
    setPicked(null);
  };
  /** Hands the picked words to the phone's share sheet. */
  const sharePicked = (words: string) => {
    Share.share({ message: words }).catch(() => {});
  };
  const jumpToPage = (index: number) =>
    jumpTo(anchorOfPage(Math.max(0, Math.min(starts.length - 1, index))));
  /** The title in the header: to the start; from the start, back to where the user was. */
  const onTitlePress = () => {
    const atStart = mode === 'page' ? page === 0 : scrollY.current < AT_START_PX;
    if (atStart && returnPlace) jumpTo(returnPlace, false);
    else if (!atStart) jumpTo(TEXT_START);
  };
  /** The page the pager has come to: the reader is told, and the pages beside it are drawn. */
  const showPage = (index: number) => {
    shownPage.current = index;
    fromPager.current = index;
    if (aimRef.current === null || aimRef.current === index) {
      aimRef.current = null;
      setAim(null);
    }
    turnAsked.current = timeNow();
    smooth.current.turns += 1;
    const anchor = anchorOfPage(index);
    anchorRef.current = { ...anchor, dy: anchor.paragraph === 0 ? 0 : -PAGE_TOP_PAD };
    setReturnPlace(null);
    setPicked(null);
    setNotice(null);
    setPageAnchor(anchor);
    // A page of a long text that is still being measured.
    if (!lines[anchor.paragraph]) setNearParagraph(anchor.paragraph);
    notePosition(anchor);
  };
  /** The arrows of the bar: the pager is scrolled as a finger would. */
  const turnPage = (direction: 1 | -1) => {
    const next = (aimRef.current ?? shownPage.current) + direction;
    if (next < 0 || next >= starts.length) return;
    watchFrames('turn', 1000);
    // Only the number changes now. The pager goes there by itself and the
    // pages are told as for a pull: pressed quickly, an arrow that told
    // the reader each page at once made it stutter (the owner, 2026-12-22).
    aimRef.current = next;
    setAim(next);
    setPicked(null);
    setNotice(null);
    // What the pager reports from here on is the turn asked for.
    stripQuiet.current = 0;
    stripRef.current?.scrollTo({ x: next * windowWidth, animated: true });
  };
  /** The bar under the page: the finger's place along it is a page. */
  const trackLeft = spacing.xs + sideLeft + PAGE_ARROW;
  const trackWidth = Math.max(
    1,
    windowWidth - 2 * spacing.xs - sideLeft - sideRight - 3 * PAGE_ARROW - PAGE_NUMBER,
  );
  const scrubTo = (pageX: number) => {
    const share = Math.max(
      0,
      Math.min(1, (pageX - trackLeft - TRACK_KNOB / 2) / (trackWidth - TRACK_KNOB)),
    );
    const target = Math.round(share * (starts.length - 1));
    // The pages follow the finger (the owner, 2026-12-29); where the user
    // was is kept once, for "back to where I was".
    if (scrub.current.from === null) {
      scrub.current.from = placeNow();
      setScrubbing(true);
    }
    // The pager reports each place it was put a moment late. Taken for a
    // pull, a late report of the page before sent the reader back there,
    // and it went to and fro between two pages (the owner, 2026-12-30).
    stripQuiet.current = timeNow() + STRIP_QUIET_MS;
    if (target === scrub.current.at) return;
    scrub.current.at = target;
    jumpTo(anchorOfPage(target), false);
  };
  const endScrub = () => {
    const { from, at } = scrub.current;
    scrub.current = { from: null, at: null };
    setScrubbing(false);
    stripQuiet.current = timeNow() + STRIP_QUIET_MS;
    if (from && at !== null) setReturnPlace(from);
  };
  const onStripScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (mode !== 'page' || windowWidth <= 0) return;
    const x = event.nativeEvent.contentOffset.x;
    if (timeNow() < stripQuiet.current && !stripHeld.current) {
      // The pages were cut anew (a rotation): the pager stays at the page.
      const want = shownPage.current * windowWidth;
      if (Math.abs(x - want) > 0.5) stripRef.current?.scrollTo({ x: want, animated: false });
      stripX.current = want;
      stripAt.setValue(want);
      return;
    }
    if (Math.abs(x - stripX.current) > 0.5) {
      stripMovedAt.current = timeNow();
      pulledAt.current = stripMovedAt.current;
      watchFrames('turn', 400);
    }
    stripX.current = x;
    // The page is the one that fills most of the screen. The reader is told
    // once the pager rests there, so that the page which then comes into
    // reach is not built while this one slides; in a run of quick turns,
    // when the last page already built is on its way in, it is told at once.
    const pageAt = (offset: number) =>
      Math.max(0, Math.min(starts.length - 1, Math.round(offset / windowWidth)));
    const at = pageAt(x);
    if (restTimer.current) clearTimeout(restTimer.current);
    restTimer.current = null;
    if (at === shownPage.current) return;
    const resting = !stripHeld.current && Math.abs(x - at * windowWidth) < 0.5;
    if (resting || Math.abs(at - shownPage.current) >= PAGES_BESIDE) {
      showPage(at);
      return;
    }
    // The last report of a pull is not always exactly on a page.
    restTimer.current = setTimeout(() => {
      restTimer.current = null;
      const now = pageAt(stripX.current);
      if (!stripHeld.current && now !== shownPage.current) showPage(now);
    }, STRIP_REST_MS);
  };

  /** A page on or back at once, for the curl: the pager is put there under its picture. */
  const stepPage = (by: 1 | -1) => {
    const next = shownPage.current + by;
    if (next < 0 || next >= starts.length || windowWidth <= 0) return false;
    if (restTimer.current) clearTimeout(restTimer.current);
    restTimer.current = null;
    stripX.current = next * windowWidth;
    stripAt.setValue(stripX.current);
    stripRef.current?.scrollTo({ x: stripX.current, animated: false });
    showPage(next);
    return true;
  };
  const curlNow: CurlHost = {
    view: () => pageViews.current.get(shownPage.current) ?? null,
    has: (by) => shownPage.current + by >= 0 && shownPage.current + by < starts.length,
    step: stepPage,
    taken: () => {
      pulledAt.current = timeNow();
      touchIsTap.current = false;
      clearHold();
      aimRef.current = null;
      setAim(null);
    },
  };

  const toggleMode = () => {
    const next: ReaderMode = mode === 'page' ? 'scroll' : 'page';
    if (next === 'page') {
      const { paragraph, chunk } = anchorRef.current;
      setPageAnchor({ paragraph, chunk });
      // The pager is new: it is put in place whatever it was before.
      stripX.current = -1;
    } else {
      anchorRef.current = { ...pageAnchor, dy: pageAnchor.paragraph === 0 ? 0 : -PAGE_TOP_PAD };
    }
    setPicked(null);
    setOptionsOpen(false);
    modeRef.current = next;
    setMode(next);
    setSetting(db, READER_MODE_SETTING, next).catch(() => {});
  };

  const measureContent = (then?: () => void) => {
    if (mode === 'page') {
      // The page at rest lies at the pager's corner; its lines are counted
      // from the top of the whole text.
      pagerRef.current?.measure((_x, _y, _width, _height, pageX, pageY) => {
        contentOrigin.current = { x: pageX, y: pageY - starts[page] };
        then?.();
      });
      return;
    }
    contentRef.current?.measure((_x, _y, _width, _height, pageX, pageY) => {
      contentOrigin.current = { x: pageX, y: pageY };
      then?.();
    });
  };

  const clearHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };

  // A touch that rested on a word picks it alone (a second one lets it go); a
  // quick tap, or a tap anywhere else, clears the selection.
  const onTap = (pageX: number, pageY: number, quick: boolean) => {
    const word = quick ? null : wordAt(pageX, pageY);
    setNotice(null);
    // A tap on empty paper, with nothing selected, puts the bars away or brings them back.
    if (!word && !picked) {
      // The tap was on a figure: it opens, the bars stay.
      if (timeNow() - figureTouchedAt.current < FIGURE_TAP_MS) return;
      setJumpOpen(false);
      setFullScreen((full) => !full);
      return;
    }
    setPicked((current) => {
      if (!word) return null;
      const { paragraph, sentence, anchor: wordIndex } = word;
      // A tap never adds to a selection (the owner, 2027-01-01: a second
      // word of the sentence is a new pick; the phrase a word belongs to is
      // offered anyway). Several words are picked by holding and sliding.
      if (current?.paragraph === paragraph && current.sentence === sentence) {
        const only = current.wordIndexes.length === 1 && current.wordIndexes[0] === wordIndex;
        if (only) return null;
      }
      // Tapping a word saved from this sentence selects the whole saved
      // entry, so that a phrase can be removed in one go.
      const sentenceTokens = tokens[paragraph][sentence];
      const entry = entryAtWord(saved, blocks[paragraph][sentence], sentenceTokens, wordIndex);
      return {
        paragraph,
        sentence,
        wordIndexes: entry ? wordIndexesOfEntry(entry, sentenceTokens) : [wordIndex],
      };
    });
  };

  // The highlighter. With the pen in the hand a finger slid over the words
  // marks them; when it is lifted the stroke is kept. A stroke that touches
  // an older highlight of the sentence becomes one with it.
  const takePen = (color: MarkColor) => {
    setPenColor(color);
    setPen(color);
    setPicked(null);
    setNotice(null);
  };
  const dropPen = () => {
    setPen(null);
    setMarksListed(false);
    strokeFrom.current = null;
    strokeLive.current = null;
    setStroke(null);
  };
  const strokeTo = (end: Drag) => {
    const from = strokeFrom.current;
    if (!from || pen === null) return;
    const key = `${end.paragraph}.${end.sentence}.${end.anchor}`;
    if (key === strokeKey.current) return;
    strokeKey.current = key;
    const live = strokeAcross(
      { paragraph: from.paragraph, sentence: from.sentence, word: from.anchor },
      { paragraph: end.paragraph, sentence: end.sentence, word: end.anchor },
      strokeCounts.current,
    ).map((run) => ({ ...run, id: -1, color: pen, note: null }));
    strokeLive.current = live;
    setStroke(live);
  };
  const keepStroke = () => {
    const live = strokeLive.current;
    strokeLive.current = null;
    strokeKey.current = '';
    if (!live || live.length === 0 || !text) {
      setStroke(null);
      return;
    }
    const id = text.id;
    // One stroke after another: each is planned on what the one before left.
    markQueue.current = markQueue.current.then(async () => {
      let list = marksNow.current;
      for (const run of live) {
        const plan = planStroke(list, run.paragraph, run);
        const mark = { ...run, from: plan.from, to: plan.to, note: plan.note };
        try {
          const added = await addHighlight(db, id, mark, plan.remove);
          list = [...list.filter((one) => !plan.remove.includes(one.id)), added];
        } catch {
          break;
        }
      }
      // As they stand in the text: the list shows them in that order.
      list = [...list].sort(
        (a, b) => a.paragraph - b.paragraph || a.sentence - b.sentence || a.from - b.from,
      );
      marksNow.current = list;
      setHighlights(list);
      if (!strokeFrom.current) setStroke(null);
    });
  };
  const changeMarks = (change: (list: Highlight[]) => Highlight[]) => {
    marksNow.current = change(marksNow.current);
    setHighlights(marksNow.current);
  };
  const openMark = (one: Highlight) => {
    setMarksListed(false);
    setMarkOpen({ id: one.id, note: one.note ?? '' });
  };
  const closeMark = () => {
    if (!markOpen) return;
    const { id, note } = markOpen;
    const trimmed = note.trim() === '' ? null : note.trim();
    setMarkOpen(null);
    Keyboard.dismiss();
    const old = marksNow.current.find((one) => one.id === id);
    if (!old || old.note === trimmed) return;
    changeMarks((list) => list.map((one) => (one.id === id ? { ...one, note: trimmed } : one)));
    setHighlightNote(db, id, note).catch(() => {});
  };
  const colorMark = (id: number, color: MarkColor) => {
    changeMarks((list) => list.map((one) => (one.id === id ? { ...one, color } : one)));
    setHighlightColor(db, id, color).catch(() => {});
  };
  const dropMark = (id: number) => {
    setMarkOpen(null);
    Keyboard.dismiss();
    changeMarks((list) => list.filter((one) => one.id !== id));
    removeHighlight(db, id).catch(() => {});
  };
  /** The marked words as they stand in the text. */
  const markText = (one: Highlight) =>
    (paragraphChunks[one.paragraph] ?? [])
      .filter(
        (chunk) =>
          chunk.sentence === one.sentence &&
          chunk.firstWord >= 0 &&
          chunk.lastWord >= one.from &&
          chunk.firstWord <= one.to,
      )
      .map((chunk) => chunk.pieces.map((piece) => piece.text).join(''))
      .join(' ');
  const goToMark = (one: Highlight) => {
    setMarksListed(false);
    const chunk = (paragraphChunks[one.paragraph] ?? []).findIndex(
      (other) =>
        other.sentence === one.sentence &&
        one.from >= other.firstWord &&
        one.from <= other.lastWord,
    );
    jumpTo({ paragraph: one.paragraph, chunk: Math.max(0, chunk) });
  };

  // All touches on the page are handled here rather than with Text.onPress, so
  // that one finger can tap, hold, and then slide. Holding a word selects it;
  // sliding on from there extends the selection within the sentence.
  /** The distance between two fingers on the page, or null with fewer. */
  const fingerGap = (event: GestureResponderEvent) => {
    const [a, b] = event.nativeEvent.touches ?? [];
    return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : null;
  };
  const onTouchStart = (event: GestureResponderEvent) => {
    clearHold();
    wakeFab();
    const gap = fingerGap(event);
    if (gap !== null) {
      // Two fingers set the size of the type: no tap, no hold, and the page
      // does not scroll or turn under them.
      touchIsTap.current = false;
      drag.current = null;
      pulledAt.current = timeNow();
      pinch.current = Math.max(gap, 1);
      setDragging(true);
      return;
    }
    const touch = event.nativeEvent.touches?.[0] ?? event.nativeEvent;
    const start = { x: touch.pageX, y: touch.pageY };
    holdStart.current = start;
    touchedAt.current = timeNow();
    touchIsTap.current = true;
    measureContent();
    if (pen !== null) {
      // With the pen in the hand nothing is picked: the finger marks.
      penDown.current = true;
      return;
    }
    holdTimer.current = setTimeout(() => {
      holdTimer.current = null;
      touchIsTap.current = false;
      const word = wordAt(start.x, start.y);
      if (!word) return;
      drag.current = word;
      setNotice(null);
      setPicked({
        paragraph: word.paragraph,
        sentence: word.sentence,
        wordIndexes: [word.anchor],
      });
      setDragging(true); // stops the page scrolling under the finger
    }, HOLD_MS);
  };

  const onTouchMove = (event: GestureResponderEvent) => {
    if (pinch.current !== null) {
      const gap = fingerGap(event);
      const step = gap === null ? 0 : pinchStep(gap / pinch.current);
      if (gap !== null && step !== 0) {
        // The next step is counted from here.
        pinch.current = Math.max(gap, 1);
        changeFontSize(step);
      }
      return;
    }
    const touch = event.nativeEvent.touches?.[0] ?? event.nativeEvent;
    if (pen !== null) {
      if (!penDown.current) return;
      if (!strokeFrom.current) {
        const dx = Math.abs(touch.pageX - holdStart.current.x);
        const dy = Math.abs(touch.pageY - holdStart.current.y);
        if (dx + dy < PEN_SLOP) return;
        touchIsTap.current = false;
        // A finger that sets off up or down scrolls the text; a stroke
        // begins sideways, along the line.
        const word =
          mode === 'scroll' && dy > dx ? null : wordNear(holdStart.current.x, holdStart.current.y);
        if (!word) {
          penDown.current = false;
          return;
        }
        strokeFrom.current = word;
        strokeKey.current = '';
        strokeCounts.current = paragraphChunks.map((chunks) => {
          const counts: number[] = [];
          for (const chunk of chunks) {
            counts[chunk.sentence] = Math.max(counts[chunk.sentence] ?? 0, chunk.lastWord + 1);
          }
          return counts;
        });
        setDragging(true); // stops the page scrolling under the finger
        strokeTo(word);
      }
      const at = wordAt(touch.pageX, touch.pageY);
      if (at) strokeTo(at);
      return;
    }
    const current = drag.current;
    if (!current) {
      // Moving before the hold time is a scroll, not a selection.
      const moved =
        Math.abs(touch.pageX - holdStart.current.x) + Math.abs(touch.pageY - holdStart.current.y);
      if (moved > HOLD_SLOP) {
        touchIsTap.current = false;
        clearHold();
      }
      return;
    }
    const offset = offsetOf(current.paragraph) ?? { x: 0, y: 0 };
    const span = mode === 'page' ? pageSpan(page) : null;
    const textY = touch.pageY - contentOrigin.current.y;
    const x = touch.pageX - contentOrigin.current.x - offset.x;
    // On a page of the book the finger cannot reach the lines of the next one.
    const y = (span ? Math.max(span.from, Math.min(span.limit - 1, textY)) : textY) - offset.y;

    // Only chunks of the sentence the drag started in can be reached.
    const chunks = paragraphChunks[current.paragraph];
    const rects = rectsOf(current.paragraph).map((rect, index) =>
      chunks[index]?.sentence === current.sentence && chunks[index].firstWord >= 0
        ? rect
        : undefined,
    );
    const hit = nearestRect(rects, x, y);
    if (hit < 0) return;
    const wordIndexes = wordRange(current.anchor, chunks[hit]);
    setPicked((previous) =>
      previous &&
      previous.wordIndexes.length === wordIndexes.length &&
      previous.wordIndexes[0] === wordIndexes[0]
        ? previous
        : { paragraph: current.paragraph, sentence: current.sentence, wordIndexes },
    );
  };

  const onTouchEnd = () => {
    clearHold();
    if (pinch.current !== null) {
      pinch.current = null;
      touchIsTap.current = false;
      setDragging(false);
      return;
    }
    if (pen !== null) {
      const tapped = touchIsTap.current && penDown.current;
      penDown.current = false;
      touchIsTap.current = false;
      if (strokeFrom.current) {
        strokeFrom.current = null;
        setDragging(false);
        keepStroke();
      } else if (tapped) {
        // A tap on a highlight opens its box: colour, note, remove.
        const { x, y } = holdStart.current;
        measureContent(() => {
          const word = wordNear(x, y);
          const hit =
            word &&
            highlightAt(marksNow.current, word.paragraph, {
              sentence: word.sentence,
              word: word.anchor,
            });
          if (hit) openMark(hit);
        });
      }
      return;
    }
    if (drag.current) {
      // The selection stays; lifting the finger only ends the slide.
      drag.current = null;
      setDragging(false);
    } else if (touchIsTap.current) {
      const { x, y } = holdStart.current;
      const quick = timeNow() - touchedAt.current < PICK_MS;
      measureContent(() => onTap(x, y, quick));
    }
    touchIsTap.current = false;
  };

  // The system took the touch away, usually because the page started scrolling.
  const onTouchCancel = () => {
    clearHold();
    touchIsTap.current = false;
    if (pinch.current !== null) {
      pinch.current = null;
      setDragging(false);
      return;
    }
    penDown.current = false;
    if (strokeFrom.current) {
      // The stroke made so far is kept.
      strokeFrom.current = null;
      setDragging(false);
      keepStroke();
      return;
    }
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
  };

  const pickedSentence = picked ? blocks[picked.paragraph][picked.sentence] : null;
  const selection =
    picked && pickedSentence
      ? buildSelection(
          pickedSentence,
          tokens[picked.paragraph][picked.sentence],
          picked.wordIndexes,
        )
      : null;

  const savedEntry =
    selection && pickedSentence
      ? findEntry(saved, pickedSentence, selection.normalized)
      : undefined;

  // What the prepared explanations say about the selection. Block 0 is the title.
  const pickedGloss = !picked
    ? undefined
    : picked.paragraph === 0
      ? text.titleGloss
      : text.glossary?.[picked.paragraph - 1]?.[picked.sentence];
  const found = picked && pickedGloss ? lookupSelection(pickedGloss, picked.wordIndexes) : null;
  // An own text without explanations: show what a single word means in the app's texts.
  // No prepared meanings: an own text without explanations, or a text of the
  // app in a language its meanings are not written in yet.
  const unexplained = !text.glossary;
  const ownPeeks =
    unexplained && selection && picked?.wordIndexes.length === 1
      ? peekByForm(selection.surface)
      : [];
  // A sentence the word store has for the picked word or phrase.
  const ownExample = unexplained && selection ? storeExamples(selection.surface)[0] : undefined;
  // Units of the word store that the picked words are part of in this sentence.
  const ownUnits =
    unexplained && picked
      ? knownUnits(
          tokens[picked.paragraph][picked.sentence]
            .filter((token) => token.isWord)
            .map((token) => token.text),
        ).filter((unit) => picked.wordIndexes.some((at) => unit.words.includes(at)))
      : [];
  const pickedKey = picked ? `${picked.paragraph}.${picked.sentence}` : null;
  const translated = pickedKey !== null && translatedFor === pickedKey;
  // The unit this selection is only a part of, offered as a whole.
  const widerUnit = found?.kind === 'part' || found?.kind === 'word' ? found.unit : null;

  /** In page mode: whether the picked words are in the lower half of the page. */
  const pickedLow = (() => {
    if (mode !== 'page' || !picked || picked.paragraph === 0) return false;
    const chunk = paragraphChunks[picked.paragraph].findIndex(
      (one) =>
        one.sentence === picked.sentence &&
        one.firstWord <= picked.wordIndexes[0] &&
        one.lastWord >= picked.wordIndexes[0],
    );
    const top = anchorTop({ paragraph: picked.paragraph, chunk: Math.max(0, chunk) });
    return top - starts[page] > viewport / 2;
  })();

  const onAutoTranslate = (key: string, sentence: string) => {
    setTranslatedFor(key);
    if (autoTranslations[key]) return;
    setAutoTranslations(({ [key]: _failed, ...rest }) => rest);
    translateFromEnglish(sentence).then((result) =>
      setAutoTranslations((current) => ({ ...current, [key]: result })),
    );
  };

  const onDelete = async () => {
    if (!savedEntry) return;
    try {
      await deleteWord(db, savedEntry.id);
      setSaved((current) => current.filter((entry) => entry.id !== savedEntry.id));
      setPicked(null);
      showNotice(t('reader.deleted', { word: savedEntry.surface }));
    } catch {
      showNotice(t('reader.deleteFailed'));
    }
  };

  const changeFontSize = (direction: 1 | -1) =>
    chooseFontSize(stepFontSize(wantedFontSize.current, direction));

  const chooseFont = async (next: ReaderFont) => {
    if (next === wantedFont.current) return;
    if (!(await loadReaderFont(next))) {
      showNotice(t('reader.fontFailed'));
      return;
    }
    wantedFont.current = next;
    // The place is written now, so that the new reader opens at it.
    pendingPosition.current?.();
    await setSetting(db, READER_FONT_SETTING, next).catch(() => {});
    Animated.timing(pageOpacity, {
      toValue: 0,
      duration: FADE_OUT_MS,
      easing: Easing.in(Easing.quad),
      useNativeDriver: false,
    }).start(() => onTypeface());
  };

  const chooseFontSize = (next: number) => {
    if (next === wantedFontSize.current) return;
    wantedFontSize.current = next;
    setSetting(db, FONT_SIZE_SETTING, String(next)).catch(() => {});
    fadeToChange();
  };

  /** Fades the page out, sets the size and typeface asked for, and lets it fade back in. */
  const fadeToChange = () => {
    // Taps during the fade only move what will be shown.
    if (fadingOut.current) return;
    fadingOut.current = true;
    Animated.timing(pageOpacity, {
      toValue: 0,
      duration: FADE_OUT_MS,
      easing: Easing.in(Easing.quad),
      useNativeDriver: false,
    }).start(() => {
      fadingOut.current = false;
      setFontSize(wantedFontSize.current);
      // Fade in even when the size ended up where it started.
      setFadeIns((count) => count + 1);
    });
  };

  const toggleRead = () => {
    const next = !isRead;
    setIsRead(next);
    setTextRead(db, text.id, next).catch(() => setIsRead(!next));
  };

  const save = async (wanted: typeof selection) => {
    if (!wanted || !pickedSentence) return;
    try {
      const result = await saveWord(db, {
        ...wanted,
        sentence: pickedSentence,
        sourceType: 'text',
        sourceTextId: text.id,
        // The title goes along: the word list cannot look an own text up.
        ...(own ? { sourceLabel: text.title } : {}),
      });
      setPicked(null);
      showNotice(
        t(result.created ? 'reader.saved' : 'reader.alreadySaved', { word: wanted.surface }),
      );
      if (result.created) setSaved((current) => [result.word, ...current]);
      // From now on review and the word list need this text's explanations.
      if (own && text.glossary) registerOwnText(text);
    } catch {
      showNotice(t('reader.saveFailed'));
    }
  };
  const onSave = () => save(selection);
  const onSaveUnit = (unit: UnitInfo) => {
    if (!picked || !pickedSentence) return;
    save(buildSelection(pickedSentence, tokens[picked.paragraph][picked.sentence], unit.words));
  };

  const tailBody = (
    <>
      {text.sources && pageSet && (
        <View
          style={[styles.sources, { marginLeft: paddingLeft, marginRight: spacing.md + sideRight }]}
        >
          <TextLink
            label={t('reader.sourcesCount', { count: text.sources.length })}
            style={styles.unitLink}
            onPress={() => notPulled() && setSourcesOpen((open) => !open)}
          />
          {sourcesOpen && <Text style={styles.sourcesNote}>{t('reader.sources')}</Text>}
          {(sourcesOpen ? text.sources : []).map((source) => (
            <Pressable
              key={source.url}
              style={styles.sourceRow}
              accessibilityRole="link"
              onPress={() => {
                if (notPulled()) void Linking.openURL(source.url).catch(() => undefined);
              }}
            >
              <Text style={styles.source}>
                {source.title}
                <Text style={styles.sourcePublisher}> · {source.publisher}</Text>
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {text.quiz && (
        <Button
          kind="secondary"
          label={t('reader.quiz')}
          style={[styles.readButton, styles.quizButton]}
          onPress={() => notPulled() && router.push(`/quiz/${text.id}`)}
        />
      )}
      <Button
        kind={isRead ? 'secondary' : 'primary'}
        icon={isRead ? 'checkmark' : undefined}
        label={t(isRead ? 'reader.read' : 'reader.markRead')}
        style={styles.readButton}
        onPress={() => notPulled() && toggleRead()}
      />
      {following && (
        <Button
          label={t('reader.nextChapter', { title: following.title })}
          style={[styles.readButton, styles.nextButton]}
          onPress={() => notPulled() && router.replace(`/reader/${following.id}`)}
        />
      )}
    </>
  );
  // A page of the pager. Under its page number, so that after a turn the
  // pages still needed are kept.
  const pageLeaf = (index: number) => (
    <PageSheet
      // Built anew when the kind of turn changes: a page that was moved by
      // the pager's offset on the native side must not keep that place.
      key={`page${index}${turn === 'over' ? 'o' : ''}`}
      index={index}
      count={starts.length}
      width={windowWidth}
      offset={stripAt}
      over={turn === 'over'}
      background={colors.background}
      shade={colors.backdrop}
      style={styles.pageLeaf}
      onView={(view) => {
        if (view) pageViews.current.set(index, view);
        else pageViews.current.delete(index);
      }}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchCancel}
    >
      {
        <PageCopy
          marks={markLines.join()}
          markColor={colors.text}
          page={index}
          starts={starts}
          map={lineMap}
          lines={lines}
          chunks={paragraphChunks}
          types={blockType}
          saved={savedIndexes}
          marked={markedIndexes}
          keys={chunkKeys}
          known={widthCache.widths}
          figures={blockFigures}
          pageWidth={pageWidth}
          left={paddingLeft}
          tailTop={tailTop}
          viewport={viewport}
          background={colors.printed}
          picked={pickedHere}
          onLineLayout={onLineLayout}
          onFigure={openFigure}
          onFigureTouch={noteFigureTouch}
          figureLabel={t('reader.openFigure')}
          styles={styles}
          head={
            index === 0 ? (
              <View style={[styles.copyHead, { paddingLeft, paddingRight }]}>
                {text.level && (
                  <Text style={styles.level}>{caps(t('texts.level', { level: text.level }))}</Text>
                )}
                {own && text.glossary && (
                  <Text style={styles.level}>{caps(t('reader.automatic'))}</Text>
                )}
                <View style={styles.titleBlock}>
                  <LooseWords
                    learnt={0}
                    p={0}
                    chunks={paragraphChunks[0]}
                    type={null}
                    saved={savedIndexes[0]}
                    marked={markedIndexes[0]}
                    picked={pickedHere?.paragraph === 0 ? pickedHere : null}
                    styles={styles}
                    onChunkLayout={NO_REPORT}
                    onLineLayout={NO_REPORT}
                    keys={null}
                    known={widthCache.widths}
                    pageWidth={pageWidth}
                  />
                </View>
              </View>
            ) : null
          }
          tail={index === starts.length - 1 ? tailBody : null}
        />
      }
    </PageSheet>
  );
  // While a changed page is still hidden only the page itself is drawn.
  /** Pages are curled: the pager is not pulled by the finger then. */
  const curls = CURL_AVAILABLE && turn === 'curl';
  const firstLeaf = Math.max(0, page - beside);
  const lastLeaf = Math.min(starts.length - 1, page + beside);
  /** The page the bar shows: where an arrow or the bar is heading, else the page itself. */
  const labelPage = Math.max(0, Math.min(starts.length - 1, aim ?? page));
  const leaves: number[] = [];
  for (let index = firstLeaf; index <= lastLeaf; index++) leaves.push(index);

  const onScrolled = (event: ScrollEvent) => {
    wakeFab();
    const y = event.nativeEvent.contentOffset.y;
    if (jumped.current) {
      jumped.current = false;
      bar.show();
    }
    const band = Math.floor(y / SCROLL_BAND_PX);
    if (band !== latestBand.current) {
      bandAsked.current = timeNow();
      setScrollBand(band);
    }
    if (mode === 'scroll') watchFrames('scroll', 150);
    scrollY.current = y;
    if (!thumb.current.held && thumb.current.scrollRange > 0) {
      const share = Math.max(0, Math.min(1, y / thumb.current.scrollRange));
      thumb.current.at = share * thumb.current.thumbRange;
      thumbY.setValue(thumb.current.at);
    }
    if (mode !== 'scroll' || !pageSet) return;
    // Above the first line the title is still on the screen: the top of the text.
    const index = lineAt(lineMap, y);
    const anchor = index === 0 ? TEXT_START : anchorOfLine(index);
    anchorRef.current = {
      ...anchor,
      dy: y - (index === 0 ? 0 : topOf(lineMap, index)),
    };
    notePosition(anchor);
  };
  // Nothing marks the very top: there a bookmark is the start of the text.
  const markLines = pageSet
    ? bookmarks.filter((one) => one.paragraph > 0).map((one) => anchorLine(one))
    : [];
  // Not a hook's place (the text may still be missing above): the latest
  // handler is simply kept for the next report.
  // eslint-disable-next-line react-hooks/refs
  scrolledRef.current = onScrolled;
  // eslint-disable-next-line react-hooks/refs
  stripHeard.current = onStripScroll;
  // eslint-disable-next-line react-hooks/refs
  curlDoes.current = curlNow;

  // The rail of options: from the round button when the text scrolls, from
  // the button of the page bar otherwise. The signs from the top down.
  const railRight = mode === 'page' ? sideRight + PAGE_ARROW : insets.right + 44;
  const railBottom =
    mode === 'page' ? barRoom + spacing.xs : Math.max(insets.bottom, spacing.sm) + spacing.sm;
  const railItems: { key: RailKey; icon: keyof typeof Ionicons.glyphMap; label: string }[] = [
    { key: 'full', icon: 'expand-outline', label: t('reader.fullScreen') },
    { key: 'pen', icon: 'brush-outline', label: t('reader.pen') },
    { key: 'bookmark', icon: 'bookmark-outline', label: t('reader.bookmark') },
    ...(mode === 'page'
      ? [{ key: 'turn' as const, icon: 'layers-outline' as const, label: t('reader.turn') }]
      : []),
    {
      key: 'mode',
      icon: mode === 'page' ? 'book-outline' : 'reorder-four-outline',
      label: t('reader.modeLabel'),
    },
    { key: 'font', icon: 'text-outline', label: t('reader.font') },
    { key: 'size', icon: 'text-outline', label: t('reader.size') },
    { key: 'theme', icon: 'contrast-outline', label: t('settings.theme') },
  ];
  const railBoxMax = windowWidth - railRight - 44 - spacing.sm - sideLeft - spacing.sm;
  const pressRail = (key: RailKey) => {
    if (key === 'font' && !facesReady) {
      Promise.all(READER_FONTS.map(loadReaderFont)).then((all) => {
        if (all.every(Boolean)) setFacesReady(true);
      });
    }
    if (key === 'full') {
      setOptionsOpen(false);
      setPicked(null);
      setFullScreen(true);
      return;
    }
    if (key === 'pen') {
      // The pen has a bar of its own: colours, the list, done.
      setOptionsOpen(false);
      takePen(penColor);
      return;
    }
    setNaming(null);
    setSection((open) => (open === key ? null : key));
  };
  const markShown = markOpen ? highlights.find((one) => one.id === markOpen.id) : undefined;

  return (
    <View style={styles.screen}>
      {overHeader && !zoomed && (
        // The room of the status bar stays covered when the header has gone.
        <Glass target={underRef} style={[styles.statusCover, { height: insets.top }]} />
      )}
      {optionsOpen && !fullScreen && !zoomed && (
        // A touch beside the open panel closes it and does nothing else.
        <Pressable
          style={styles.optionsShield}
          onPress={() => setOptionsOpen(false)}
          accessibilityRole="button"
          accessibilityLabel={t('reader.closeOptions')}
        />
      )}
      <Animated.View
        style={[
          styles.headerLayer,
          overHeader && [
            styles.overHeader,
            // It fades as it leaves: the cover of the status bar is glass too.
            { opacity: bar.opacity, transform: [{ translateY: bar.translateY }] },
          ],
        ]}
      >
        {!fullScreen && !zoomed && (
          <View
            onLayout={bar.onLayout}
            style={[
              styles.header,
              overHeader && styles.headerClear,
              {
                paddingTop: insets.top,
                paddingLeft: sideLeft + spacing.sm,
                paddingRight: sideRight + spacing.sm,
              },
            ]}
          >
            {overHeader && (
              // Over the text the header is frosted glass (the owner, 2027-01-01).
              <Glass target={underRef} style={[styles.headerGlass, { top: insets.top }]} />
            )}
            <Pressable
              hitSlop={8}
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel={t('reader.back')}
              style={styles.headerBack}
            >
              <Ionicons name="arrow-back" size={24} color={colors.text} />
            </Pressable>
            <Pressable
              hitSlop={8}
              onPress={onTitlePress}
              accessibilityLabel={t('reader.toStart')}
              style={styles.headerTitleArea}
            >
              {inBook !== null && (
                <Text numberOfLines={1} style={styles.headerBook}>
                  {inBook}
                </Text>
              )}
              <Text
                numberOfLines={1}
                style={[styles.headerTitle, inBook !== null && styles.headerChapter]}
              >
                {text.title}
              </Text>
            </Pressable>
          </View>
        )}
        {mode === 'page' && (fullScreen || zoomed) && (
          // The header's room is kept: the pages must not be cut anew. A
          // full page has no empty paper to tap, so a tap here brings the bars back.
          <Pressable
            accessibilityLabel={t('reader.fullScreenOff')}
            style={{ height: bar.height }}
            onPress={() => setFullScreen(false)}
          />
        )}
      </Animated.View>
      <StatusBar hidden={fullScreen || zoomed !== null} />
      <View
        style={[styles.pageArea, fullScreen && mode === 'scroll' && { paddingTop: insets.top }]}
      >
        <View
          style={styles.strip}
          onLayout={(event) => {
            const { height } = event.nativeEvent.layout;
            setViewport((previous) => (Math.abs(previous - height) < 0.5 ? previous : height));
            placeAgain();
          }}
        >
          <BlurTargetView
            ref={underRef}
            // In page mode the scroll view is not seen: it measures the text
            // for the pages.
            pointerEvents={mode === 'page' ? 'none' : 'auto'}
            style={[styles.strip, mode === 'page' && styles.unseen]}
          >
            <Animated.ScrollView
              ref={scrollRef}
              onContentSizeChange={(_width, height) => {
                setContentHeight(height);
                placeAgain();
              }}
              contentContainerStyle={[
                styles.scroll,
                // Every page of a book can be brought to the top, the last one too.
                { paddingBottom: insets.bottom },
              ]}
              scrollEnabled={!dragging && mode === 'scroll'}
              showsVerticalScrollIndicator={mode === 'scroll' && !showThumb}
              scrollEventThrottle={16}
              onScroll={bar.onScroll}
            >
              {overHeader && <View style={{ height: bar.height }} />}
              <Animated.View
                ref={contentRef}
                collapsable={false}
                style={[
                  styles.content,
                  {
                    opacity: pageSet ? pageOpacity : 0,
                    paddingLeft,
                    paddingRight,
                  },
                ]}
                onLayout={(event) => {
                  // What follows the text starts where the text's column ends.
                  const { height } = event.nativeEvent.layout;
                  setTailTop((previous) => (Math.abs(previous - height) < 0.5 ? previous : height));
                }}
                onTouchStart={onTouchStart}
                onTouchMove={onTouchMove}
                onTouchEnd={onTouchEnd}
                onTouchCancel={onTouchCancel}
              >
                {text.level && (
                  <Text style={styles.level}>{caps(t('texts.level', { level: text.level }))}</Text>
                )}
                {own && text.glossary && (
                  <Text style={styles.level}>{caps(t('reader.automatic'))}</Text>
                )}
                {mode === 'scroll' &&
                  markLines.map((line) => (
                    <Ionicons
                      key={`mark${line}`}
                      name="bookmark"
                      size={MARK_SIZE}
                      color={colors.text}
                      style={[
                        styles.mark,
                        {
                          top: lineMap.tops[line] + (lineMap.heights[line] - MARK_SIZE) / 2,
                          left: paddingLeft - spacing.md + 3,
                        },
                      ]}
                    />
                  ))}
                {paragraphChunks.map((chunks, p) => {
                  const range = drawn?.[p] ?? DRAW_ALL;
                  const words: BlockWords = {
                    p,
                    chunks,
                    type: p === 0 ? null : blockType[p],
                    saved: savedIndexes[p],
                    marked: markedIndexes[p],
                    picked: pickedHere?.paragraph === p ? pickedHere : null,
                    styles,
                    onChunkLayout,
                    onLineLayout,
                    keys: p === 0 ? null : chunkKeys[p],
                    known: widthCache.widths,
                    pageWidth,
                  };
                  const blockLines = lines[p];
                  return (
                    <Fragment key={p}>
                      {blockFigures[p]?.map(({ figure, width, height }, k) => (
                        <View key={k} style={[styles.figure, { height: height + FIGURE_GAP }]}>
                          {pageSet && range.near && (
                            <Pressable
                              onTouchStart={() => {
                                figureTouchedAt.current = timeNow();
                              }}
                              onPress={() => notPulled() && setZoomed(figure)}
                              accessibilityLabel={t('reader.openFigure')}
                            >
                              <FigureCut
                                figure={figure}
                                width={width}
                                height={height}
                                background={colors.printed}
                              />
                            </Pressable>
                          )}
                        </View>
                      ))}
                      <View
                        style={
                          p === 0
                            ? styles.titleBlock
                            : blockLines
                              ? [
                                  styles.paragraph,
                                  { height: blockLines.length * blockType[p].lineHeight },
                                ]
                              : !measuredAhead(p)
                                ? [styles.paragraph, { height: estimatedHeight(p) }]
                                : // Its unknown words are measured behind the page once it
                                  // is up: not for the eye, and in the room it is given.
                                  [
                                    styles.unset,
                                    { height: estimatedHeight(p) },
                                    pageSet && styles.unseen,
                                  ]
                        }
                        onLayout={(event) => {
                          const { x, y, width } = event.nativeEvent.layout;
                          paragraphOffsets.current[p] = { x, y };
                          if (p === 1) {
                            const top = y - leadOf(1);
                            setFirstParagraphTop((previous) =>
                              Math.abs(previous - top) < 0.5 ? previous : top,
                            );
                          }
                          // Every block is as wide as the page.
                          if (p === 0) {
                            setMeasuredPageWidth((previous) =>
                              Math.abs(previous - width) < 0.1 ? previous : width,
                            );
                          }
                        }}
                      >
                        {blockLines ? (
                          <BlockLines
                            lines={blockLines}
                            from={range.from}
                            to={range.to}
                            {...words}
                          />
                        ) : (
                          measuredAhead(p) && <LooseWords learnt={widthsLearnt} {...words} />
                        )}
                      </View>
                    </Fragment>
                  );
                })}
              </Animated.View>
              <View
                onLayout={(event) => {
                  const { height } = event.nativeEvent.layout;
                  setTailHeight((previous) =>
                    Math.abs(previous - height) < 0.5 ? previous : height,
                  );
                }}
              >
                {tailBody}
              </View>
            </Animated.ScrollView>
          </BlurTargetView>
          {mode === 'page' && (
            <Animated.View
              ref={pagerRef}
              collapsable={false}
              style={[styles.pager, { opacity: pageSet ? pageOpacity : 0 }]}
            >
              <PageCurl
                enabled={curls && pageSet && !dragging && pen === null}
                paper={colors.background}
                host={curlHost}
              >
                <Animated.ScrollView
                  ref={stripRef}
                  horizontal
                  pagingEnabled
                  bounces={false}
                  overScrollMode="never"
                  showsHorizontalScrollIndicator={false}
                  scrollEnabled={pageSet && !dragging && !curls && pen === null}
                  contentOffset={{ x: page * windowWidth, y: 0 }}
                  scrollEventThrottle={16}
                  onScrollBeginDrag={() => {
                    // The finger has taken the page: this touch is no tap and no hold.
                    pulledAt.current = timeNow();
                    touchIsTap.current = false;
                    clearHold();
                    stripHeld.current = true;
                    aimRef.current = null;
                    setAim(null);
                    stripQuiet.current = 0;
                    watchFrames('turn', 2000);
                  }}
                  onScrollEndDrag={(event) => {
                    stripHeld.current = false;
                    onStripScroll(event);
                  }}
                  onScroll={onStripScrolled}
                  onMomentumScrollEnd={onStripScroll}
                  onContentSizeChange={() => {
                    // The pages were cut anew: the pager may have been moved.
                    if (stripHeld.current || aimRef.current !== null) return;
                    if (fromPager.current !== null) return;
                    stripX.current = shownPage.current * windowWidth;
                    stripAt.setValue(stripX.current);
                    stripRef.current?.scrollTo({ x: stripX.current, animated: false });
                  }}
                  style={styles.strip}
                >
                  {firstLeaf > 0 && (
                    <View key="before" style={{ width: firstLeaf * windowWidth }} />
                  )}
                  {leaves.map(pageLeaf)}
                  {lastLeaf < starts.length - 1 && (
                    <View
                      key="after"
                      style={{ width: (starts.length - 1 - lastLeaf) * windowWidth }}
                    />
                  )}
                </Animated.ScrollView>
              </PageCurl>
            </Animated.View>
          )}
        </View>
        {showThumb && (
          <Animated.View
            onStartShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={(event) => {
              thumb.current.held = true;
              thumb.current.from = thumb.current.at;
              thumb.current.startY = event.nativeEvent.pageY;
              if (thumbTimer.current) clearTimeout(thumbTimer.current);
              if (thumb.current.thumbRange > 0) {
                setThumbShare(Math.round((thumb.current.at / thumb.current.thumbRange) * 100));
              }
              setThumbHeld(true);
            }}
            onResponderMove={(event) => {
              const { from, startY, scrollRange: range, thumbRange: track } = thumb.current;
              if (track <= 0) return;
              const at = Math.max(0, Math.min(track, from + event.nativeEvent.pageY - startY));
              thumb.current.at = at;
              thumbY.setValue(at);
              setThumbShare(Math.round((at / track) * 100));
              scrollRef.current?.scrollTo({ y: (at / track) * range, animated: false });
            }}
            onResponderRelease={releaseThumb}
            onResponderTerminate={releaseThumb}
            accessibilityLabel={t('reader.fastScroll')}
            style={[
              styles.thumbStrip,
              { right: insets.right, transform: [{ translateY: thumbY }] },
            ]}
          >
            {thumbHeld && (
              <View style={styles.thumbLabel}>
                <Text style={styles.thumbLabelText}>{`%${thumbShare}`}</Text>
              </View>
            )}
            <View style={[styles.thumb, thumbHeld && styles.thumbHeld]} />
          </Animated.View>
        )}
      </View>
      {zoomed && (
        // Over the whole reader, not in a window of its own: the touches are
        // the reader's own, as for the words.
        <View
          style={styles.zoom}
          onLayout={(event) => setZoomAreaHeight(event.nativeEvent.layout.height)}
        >
          <ZoomView
            key={`${zoomed.uri}:${zoomed.box.join()}:${windowWidth}`}
            width={zoomFit(zoomed.aspect, windowWidth, zoomAreaHeight).width}
            height={zoomFit(zoomed.aspect, windowWidth, zoomAreaHeight).height}
            areaWidth={windowWidth}
            areaHeight={zoomAreaHeight}
          >
            <FigureCut
              figure={zoomed}
              width={zoomFit(zoomed.aspect, windowWidth, zoomAreaHeight).width}
              height={zoomFit(zoomed.aspect, windowWidth, zoomAreaHeight).height}
              background={colors.printed}
              sharp
            />
          </ZoomView>
          <Pressable
            style={[
              styles.zoomClose,
              { top: insets.top + spacing.sm, right: insets.right + spacing.sm },
            ]}
            hitSlop={12}
            onPress={() => setZoomed(null)}
            accessibilityLabel={t('reader.closeFigure')}
          >
            <Ionicons name="close" size={24} color={colors.text} />
          </Pressable>
        </View>
      )}
      {mode === 'page' && jumpOpen && !fullScreen && (
        // Shortcuts through the text, opened by a tap on the page number.
        <View
          style={[
            styles.jumpRow,
            { bottom: barRoom },
            { paddingLeft: spacing.md + sideLeft, paddingRight: spacing.md + sideRight },
          ]}
        >
          {(
            [
              ['reader.jumpFirst', 0, page > 0],
              ['reader.jumpBack', page - JUMP_PAGES, page > 0],
              ['reader.jumpForward', page + JUMP_PAGES, page + 1 < starts.length],
              ['reader.jumpLast', starts.length - 1, page + 1 < starts.length],
            ] as const
          )
            // Ten pages at a time is of no use in a short text.
            .filter(
              ([label]) =>
                starts.length >= 2 * JUMP_PAGES ||
                (label !== 'reader.jumpBack' && label !== 'reader.jumpForward'),
            )
            .map(([label, target, enabled]) => (
              <TextLink
                key={label}
                label={t(label, { pages: JUMP_PAGES })}
                style={styles.jumpCell}
                disabled={!enabled}
                onPress={() => jumpToPage(target)}
              />
            ))}
          <TextLink
            label={t('reader.jumpReturn')}
            style={styles.jumpCell}
            disabled={!returnPlace}
            onPress={() => returnPlace && jumpTo(returnPlace, false)}
          />
        </View>
      )}
      {mode === 'page' && fullScreen && (
        <Pressable
          accessibilityLabel={t('reader.fullScreenOff')}
          style={{ height: barRoom }}
          onPress={() => setFullScreen(false)}
        />
      )}
      {mode === 'page' && !fullScreen && (
        <View
          onLayout={(event) => {
            const { height } = event.nativeEvent.layout;
            setBarRoom((previous) => (Math.abs(previous - height) < 0.5 ? previous : height));
          }}
          style={[
            styles.pageBar,
            {
              paddingBottom: insets.bottom,
              paddingLeft: spacing.xs + sideLeft,
              paddingRight: spacing.xs + sideRight,
            },
          ]}
        >
          <View style={styles.pageBarRow}>
            <Pressable
              style={styles.pageArrow}
              disabled={labelPage === 0}
              onPress={() => turnPage(-1)}
              onLongPress={() => jumpToPage(0)}
              accessibilityLabel={t('reader.previousPage')}
            >
              <Ionicons
                name="chevron-back"
                size={22}
                color={labelPage === 0 ? colors.border : colors.text}
              />
            </Pressable>
            {starts.length > 1 ? (
              // Along this bar the finger goes through the whole text, and
              // the pages are shown as it goes.
              <View
                style={styles.pageTrack}
                onStartShouldSetResponder={() => true}
                onResponderTerminationRequest={() => false}
                onResponderGrant={(event) => {
                  const { pageX, pageY } = event.nativeEvent;
                  scrubTouch.current = { x: pageX, y: pageY, state: 'wait' };
                }}
                onResponderMove={(event) => {
                  const touch = scrubTouch.current;
                  const { pageX, pageY } = event.nativeEvent;
                  if (touch.state === 'wait') {
                    const dx = Math.abs(pageX - touch.x);
                    const dy = Math.abs(pageY - touch.y);
                    if (dy > SCRUB_AWAY_PX && dy > dx) touch.state = 'dead';
                    else if (dx > SCRUB_START_PX) touch.state = 'follow';
                  }
                  if (touch.state === 'follow') scrubTo(pageX);
                }}
                onResponderRelease={() => {
                  // A finger put down and lifted in place: the page there.
                  if (scrubTouch.current.state === 'wait') scrubTo(scrubTouch.current.x);
                  endScrub();
                }}
                onResponderTerminate={() => {
                  // The phone took the touch for itself: nothing was asked for.
                  const { from } = scrub.current;
                  scrub.current = { from: null, at: null };
                  setScrubbing(false);
                  if (from) jumpTo(from, false);
                }}
                accessibilityLabel={t('reader.pageTrack')}
              >
                <View style={styles.pageTrackLine} />
                <View
                  style={[
                    styles.pageTrackKnob,
                    (aim !== null || scrubbing) && styles.pageTrackKnobHeld,
                    { left: (labelPage / (starts.length - 1)) * (trackWidth - TRACK_KNOB) },
                  ]}
                />
              </View>
            ) : (
              <View style={styles.pageTrack} />
            )}
            <Pressable
              style={styles.pageNumberCell}
              onPress={() => setJumpOpen((open) => !open)}
              accessibilityLabel={t('reader.jump')}
            >
              <Text style={styles.pageNumber}>
                {t('reader.pageOf', { page: labelPage + 1, pages: starts.length })}
              </Text>
            </Pressable>
            <Pressable
              style={styles.pageArrow}
              onPress={() => {
                setPicked(null);
                setJumpOpen(false);
                setOptionsOpen(!optionsOpen);
              }}
              accessibilityRole="button"
              accessibilityLabel={t('reader.options')}
              accessibilityState={{ expanded: optionsOpen }}
            >
              <MaterialCommunityIcons name="cogs" size={22} color={colors.text} />
            </Pressable>
            <Pressable
              style={styles.pageArrow}
              disabled={labelPage + 1 >= starts.length}
              onPress={() => turnPage(1)}
              onLongPress={() => jumpToPage(starts.length - 1)}
              accessibilityLabel={t('reader.nextPage')}
            >
              <Ionicons
                name="chevron-forward"
                size={22}
                color={labelPage + 1 >= starts.length ? colors.border : colors.text}
              />
            </Pressable>
          </View>
        </View>
      )}

      {optionsOpen && !fullScreen && !zoomed && (
        // A rail of signs that stands up from the options button (the owner,
        // 2027-01-01); a sign opens its few choices in a box beside it. Over
        // the text: opening it changes nothing of the page.
        <>
          <View style={[styles.rail, { right: railRight, bottom: railBottom }]}>
            {railItems.map((one) => (
              <Pressable
                key={one.key}
                style={[styles.railCell, section === one.key && styles.railCellOn]}
                onPress={() => pressRail(one.key)}
                accessibilityRole="button"
                accessibilityLabel={one.label}
                accessibilityState={{ expanded: section === one.key }}
              >
                {one.key === 'size' ? (
                  <Text style={styles.railLetters}>Aa</Text>
                ) : one.key === 'font' ? (
                  <MaterialCommunityIcons name="format-font" size={21} color={colors.text} />
                ) : (
                  <Ionicons name={one.icon} size={20} color={colors.text} />
                )}
              </Pressable>
            ))}
            <Pressable
              style={styles.railClose}
              onPress={() => setOptionsOpen(false)}
              accessibilityRole="button"
              accessibilityLabel={t('reader.closeOptions')}
            >
              <Ionicons name="close" size={20} color={colors.background} />
            </Pressable>
          </View>
          {section !== null && (
            <View
              style={[
                styles.railBox,
                { right: railRight + 44 + spacing.sm, maxWidth: railBoxMax },
                // The looks stand in two rows of three.
                section === 'theme' && { width: 3 * 48 + 2 * spacing.sm + 2 },
                section === 'bookmark' &&
                  bookmarks.length > 0 && { width: Math.min(railBoxMax, 320) },
                // Beside its sign; under the header while a bookmark is
                // named, where the keyboard would cover it.
                naming
                  ? { top: bar.height + spacing.sm }
                  : {
                      bottom:
                        railBottom +
                        44 +
                        RAIL_CELL *
                          (railItems.length -
                            1 -
                            railItems.findIndex((one) => one.key === section)),
                    },
              ]}
            >
              {section === 'theme' && (
                <View style={styles.railRow}>
                  {THEME_PREFERENCES.map((value) => {
                    const look = value === 'system' ? null : palettes[value];
                    return (
                      <Pressable
                        key={value}
                        style={[styles.swatchCell, value === preference && styles.swatchCellOn]}
                        onPress={() => setPreference(value)}
                        accessibilityRole="button"
                        accessibilityLabel={t(`settings.themes.${value}`)}
                        accessibilityState={{ selected: value === preference }}
                      >
                        <View
                          style={[
                            styles.swatch,
                            look && { backgroundColor: look.background, borderColor: look.border },
                          ]}
                        >
                          {look ? (
                            <Text style={[styles.swatchLetter, { color: look.text }]}>A</Text>
                          ) : (
                            <Ionicons name="phone-portrait-outline" size={16} color={colors.text} />
                          )}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
              {section === 'size' && (
                <View style={styles.railRow}>
                  {FONT_SIZES.map((size, index) => (
                    <Pressable
                      key={size}
                      style={[styles.sizeCell, size === fontSize && styles.sizeCellOn]}
                      onPress={() => chooseFontSize(size)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: size === fontSize }}
                      accessibilityLabel={t('reader.sizeStep', {
                        n: index + 1,
                        of: FONT_SIZES.length,
                      })}
                    >
                      <Text style={[styles.sizeLetter, { fontSize: 13 + index * 3 }]}>A</Text>
                    </Pressable>
                  ))}
                </View>
              )}
              {section === 'font' && (
                <View style={styles.fontList}>
                  {READER_FONTS.map((one) => (
                    <Pressable
                      key={one}
                      style={[styles.fontRow, one === font && styles.sizeCellOn]}
                      onPress={() => chooseFont(one)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: one === font }}
                    >
                      <Text
                        style={[
                          styles.fontName,
                          facesReady && FONT_FAMILIES[one]
                            ? { fontFamily: FONT_FAMILIES[one].regular }
                            : one === 'serif' && { fontFamily: readingFont },
                        ]}
                        numberOfLines={1}
                      >
                        {t(`reader.fonts.${one}`)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
              {section === 'mode' && (
                <View style={styles.railRow}>
                  {(['scroll', 'page'] as const).map((one) => (
                    <Chip
                      key={one}
                      plain
                      label={t(`reader.modes.${one}`)}
                      selected={mode === one}
                      onPress={() => {
                        if (mode !== one) toggleMode();
                      }}
                    />
                  ))}
                </View>
              )}
              {section === 'turn' && (
                <View style={styles.railRow}>
                  {TURNS.filter((one) => one !== 'curl' || CURL_AVAILABLE).map((one) => (
                    <Chip
                      key={one}
                      plain
                      label={t(`reader.turns.${one}`)}
                      selected={turn === one}
                      onPress={() => {
                        setTurn(one);
                        setSetting(db, READER_TURN_SETTING, one).catch(() => {});
                      }}
                    />
                  ))}
                </View>
              )}
              {section === 'bookmark' && (
                <>
                  <View style={styles.railRow}>
                    <TextLink
                      label={t(mode === 'page' ? 'reader.bookmarkSet' : 'reader.bookmarkSetHere')}
                      style={styles.optionsCell}
                      onPress={placeBookmark}
                    />
                  </View>
                  <ScrollView style={styles.bookmarkList} keyboardShouldPersistTaps="handled">
                    {bookmarks.map((one) =>
                      naming?.id === one.id ? (
                        <View key={one.id} style={styles.bookmarkRow}>
                          <Field
                            autoFocus
                            value={naming.value}
                            placeholder={t('reader.bookmarkName', { number: one.number })}
                            onChangeText={(value) => setNaming({ id: one.id, value })}
                            onSubmitEditing={nameBookmark}
                            returnKeyType="done"
                            maxLength={40}
                            style={styles.bookmarkField}
                          />
                          <TextLink label={t('reader.done')} onPress={nameBookmark} />
                        </View>
                      ) : (
                        <View key={one.id} style={styles.bookmarkRow}>
                          <Pressable
                            style={styles.bookmarkGo}
                            onPress={() => goToBookmark(one)}
                            accessibilityRole="button"
                            accessibilityHint={t('reader.bookmarkGo')}
                          >
                            <Ionicons name="bookmark" size={14} color={colors.text} />
                            <View style={styles.bookmarkWords}>
                              <Text numberOfLines={1} style={styles.bookmarkText}>
                                {bookmarkName(one)}
                              </Text>
                              <Text numberOfLines={1} style={styles.bookmarkWhere}>
                                {bookmarkWhere(one)}
                              </Text>
                            </View>
                          </Pressable>
                          <Pressable
                            style={styles.bookmarkIcon}
                            onPress={() => setNaming({ id: one.id, value: one.name ?? '' })}
                            accessibilityLabel={t('reader.bookmarkRename')}
                          >
                            <Ionicons name="create-outline" size={18} color={colors.muted} />
                          </Pressable>
                          <Pressable
                            style={styles.bookmarkIcon}
                            onPress={() => dropBookmark(one)}
                            accessibilityLabel={t('reader.bookmarkRemove')}
                          >
                            <Ionicons name="close" size={18} color={colors.muted} />
                          </Pressable>
                        </View>
                      ),
                    )}
                  </ScrollView>
                </>
              )}
            </View>
          )}
        </>
      )}
      {pen !== null && !zoomed && !optionsOpen && !markOpen && (
        <>
          {marksListed && (
            <View
              style={[
                styles.railBox,
                styles.markList,
                {
                  left: sideLeft + spacing.md,
                  bottom: railBottom + 44 + spacing.sm,
                  width: Math.min(windowWidth - sideLeft - sideRight - 2 * spacing.md, 340),
                },
              ]}
            >
              {highlights.length === 0 ? (
                <Text style={styles.markEmpty}>{t('reader.marksEmpty')}</Text>
              ) : (
                <ScrollView style={styles.markRows}>
                  {highlights.map((one) => (
                    <View key={one.id} style={styles.bookmarkRow}>
                      <Pressable
                        style={styles.bookmarkGo}
                        onPress={() => goToMark(one)}
                        accessibilityRole="button"
                        accessibilityHint={t('reader.bookmarkGo')}
                      >
                        <View style={[styles.markDot, styles[MARK_STYLE[one.color]]]} />
                        <View style={styles.bookmarkWords}>
                          <Text numberOfLines={1} style={styles.bookmarkText}>
                            {markText(one)}
                          </Text>
                          {one.note !== null && (
                            <Text numberOfLines={1} style={styles.bookmarkWhere}>
                              {one.note}
                            </Text>
                          )}
                        </View>
                      </Pressable>
                      <Pressable
                        style={styles.bookmarkIcon}
                        onPress={() => openMark(one)}
                        accessibilityLabel={t('reader.markNote')}
                      >
                        <Ionicons name="create-outline" size={18} color={colors.muted} />
                      </Pressable>
                    </View>
                  ))}
                </ScrollView>
              )}
            </View>
          )}
          <View style={[styles.penBar, { left: sideLeft + spacing.md, bottom: railBottom }]}>
            {MARK_COLORS.map((color) => (
              <Pressable
                key={color}
                style={styles.penCell}
                onPress={() => takePen(color)}
                accessibilityRole="button"
                accessibilityLabel={t(`reader.penColors.${color}`)}
                accessibilityState={{ selected: color === pen }}
              >
                <View
                  style={[
                    styles.penDot,
                    styles[MARK_STYLE[color]],
                    color === pen && styles.penDotOn,
                  ]}
                />
              </Pressable>
            ))}
            <Pressable
              style={styles.penList}
              onPress={() => setMarksListed((open) => !open)}
              accessibilityRole="button"
              accessibilityLabel={t('reader.marks', { n: highlights.length })}
              accessibilityState={{ expanded: marksListed }}
            >
              <Ionicons name="list-outline" size={20} color={colors.text} />
              <Text style={styles.penCount}>{highlights.length}</Text>
            </Pressable>
            <Pressable
              style={styles.railClose}
              onPress={dropPen}
              accessibilityRole="button"
              accessibilityLabel={t('reader.penDone')}
            >
              <Ionicons name="checkmark" size={20} color={colors.background} />
            </Pressable>
          </View>
        </>
      )}
      {markOpen && markShown && (
        <>
          <Pressable
            style={[styles.optionsShield, styles.markShield]}
            onPress={closeMark}
            accessibilityRole="button"
            accessibilityLabel={t('reader.done')}
          />
          <View
            style={[
              styles.railBox,
              styles.markBox,
              {
                // Under the header: the keyboard comes up from below.
                top: (fullScreen ? insets.top : bar.height) + spacing.sm,
                left: sideLeft + spacing.md,
                right: sideRight + spacing.md,
              },
            ]}
          >
            <Text numberOfLines={2} style={[styles.markQuote, styles[MARK_STYLE[markShown.color]]]}>
              {markText(markShown)}
            </Text>
            <View style={styles.railRow}>
              {MARK_COLORS.map((color) => (
                <Pressable
                  key={color}
                  style={styles.penCell}
                  onPress={() => colorMark(markShown.id, color)}
                  accessibilityRole="button"
                  accessibilityLabel={t(`reader.penColors.${color}`)}
                  accessibilityState={{ selected: color === markShown.color }}
                >
                  <View
                    style={[
                      styles.penDot,
                      styles[MARK_STYLE[color]],
                      color === markShown.color && styles.penDotOn,
                    ]}
                  />
                </Pressable>
              ))}
            </View>
            <Field
              multiline
              value={markOpen.note}
              placeholder={t('reader.markNotePlaceholder')}
              onChangeText={(note) => setMarkOpen({ id: markShown.id, note })}
              maxLength={1000}
              style={styles.markField}
            />
            <View style={styles.markActions}>
              <TextLink label={t('reader.markRemove')} onPress={() => dropMark(markShown.id)} />
              <Button compact label={t('reader.done')} onPress={closeMark} />
            </View>
          </View>
        </>
      )}
      {mode === 'scroll' &&
        pen === null &&
        !fullScreen &&
        !zoomed &&
        !optionsOpen &&
        !selection &&
        !notice && (
          // The options within reach of a thumb, beside the fast-scroll handle:
          // there while the page is touched or moves, gone a moment after.
          <Animated.View
            pointerEvents={fabOn ? 'auto' : 'none'}
            style={[
              styles.optionsFab,
              {
                opacity: fabOpacity,
                right: insets.right + 44,
                bottom: Math.max(insets.bottom, spacing.sm) + spacing.sm,
              },
            ]}
          >
            <Pressable
              style={styles.optionsFabPress}
              onPress={() => setOptionsOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={t('reader.options')}
            >
              <MaterialCommunityIcons name="cogs" size={22} color={colors.text} />
            </Pressable>
          </Animated.View>
        )}
      {(selection || notice) && (
        <View
          style={[
            styles.bar,
            // Over the page of a book, so that the page keeps its size: at
            // the top when the picked words are in the lower half.
            // Under the header, never behind it.
            mode === 'page' &&
              (pickedLow
                ? [styles.barOverTop, { top: fullScreen ? insets.top : bar.height }]
                : // A short word of the reader's leaves the page bar free.
                  [styles.barOver, !selection && { bottom: barRoom }]),
            {
              paddingBottom: Math.max(insets.bottom, spacing.md),
              paddingLeft: spacing.md + sideLeft,
              paddingRight: spacing.md + sideRight,
            },
          ]}
        >
          {selection ? (
            <>
              <View style={styles.barWordRow}>
                <Text style={[styles.barWord, styles.barWordText]} numberOfLines={2}>
                  {selection.surface}
                </Text>
                <Pressable
                  style={styles.barIcon}
                  onPress={placeBookmarkAtPicked}
                  accessibilityRole="button"
                  accessibilityLabel={t('reader.bookmarkHere')}
                >
                  <Ionicons name="bookmark-outline" size={20} color={colors.muted} />
                </Pressable>
                <Pressable
                  style={styles.barIcon}
                  onPress={() => copyPicked(selection.surface)}
                  accessibilityRole="button"
                  accessibilityLabel={t('reader.copy')}
                >
                  <Ionicons name="copy-outline" size={20} color={colors.muted} />
                </Pressable>
                <Pressable
                  style={styles.barIcon}
                  onPress={() => sharePicked(selection.surface)}
                  accessibilityRole="button"
                  accessibilityLabel={t('reader.share')}
                >
                  <Ionicons name="share-social-outline" size={20} color={colors.muted} />
                </Pressable>
                <SpeakButton text={selection.surface} />
              </View>
              {ownPeeks.map((peek, index) => (
                <Text key={index} style={styles.piece}>
                  <Text style={styles.pieceWord}>{peek.word}</Text>
                  {peek.level ? <Text style={styles.pieceLevel}>{`  ${peek.level}`}</Text> : null}
                  {`  ${peek.meaning}`}
                </Text>
              ))}
              {ownUnits.map((unit) => (
                <Text key={unit.words[0]} style={styles.piece}>
                  <Text style={styles.pieceWord}>{unit.base}</Text>
                  {`  ${unit.meaning}`}
                </Text>
              ))}
              {ownExample && (
                <Text style={styles.barExample}>
                  {ownExample.sentence}
                  <Text style={styles.barExampleTr}>{`  ${ownExample.translation}`}</Text>
                </Text>
              )}
              {unexplained && (
                <Text style={styles.barHint}>
                  {t(
                    ownPeeks.some((peek) => peek.related)
                      ? 'reader.peekRelated'
                      : ownPeeks.length + ownUnits.length > 0
                        ? 'review.peekElsewhere'
                        : 'reader.ownHint',
                  )}
                </Text>
              )}
              {found?.kind === 'word' && (
                <>
                  <Text style={styles.meaning}>{found.word.meaning}</Text>
                  {found.word.lemma &&
                    (found.word.baseMeaning !== found.word.meaning ||
                      found.word.lemma !== found.word.text.toLowerCase()) && (
                      <Text style={styles.barHint}>
                        {`${found.word.lemma}: ${found.word.baseMeaning}`}
                      </Text>
                    )}
                </>
              )}
              {found?.kind === 'unit' && (
                <>
                  <Text style={styles.meaning}>{found.unit.meaning}</Text>
                  <Text style={styles.barHint}>
                    {`${t(`reader.kinds.${found.unit.kind}`)} · ${found.unit.base}`}
                  </Text>
                </>
              )}
              {found?.kind === 'loose' && (
                <>
                  <Text style={styles.barHint}>{t('reader.notUnit')}</Text>
                  <ScrollView style={styles.pieces}>
                    {found.pieces.map((piece, index) => (
                      <Text key={index} style={styles.piece}>
                        <Text style={styles.pieceWord}>{piece.text}</Text>
                        {`  ${piece.meaning}`}
                      </Text>
                    ))}
                  </ScrollView>
                </>
              )}
              {widerUnit && (
                <View style={styles.unitBox}>
                  <Text style={styles.barHint}>{t('reader.partOf')}</Text>
                  <Text style={styles.piece}>
                    <Text style={styles.pieceWord}>{widerUnit.text}</Text>
                    {`  ${widerUnit.meaning}`}
                  </Text>
                  <TextLink
                    label={t('reader.saveUnit')}
                    style={styles.unitLink}
                    onPress={() => onSaveUnit(widerUnit)}
                  />
                </View>
              )}
              {pickedGloss?.translation &&
                (translated ? (
                  <Text style={styles.translation}>{pickedGloss.translation}</Text>
                ) : (
                  <TextLink
                    label={t('reader.showTranslation')}
                    style={styles.unitLink}
                    onPress={() => setTranslatedFor(pickedKey)}
                  />
                ))}
              {pickedGloss && !pickedGloss.translation && pickedKey !== null && pickedSentence && (
                <>
                  {!translated && (
                    <TextLink
                      label={t('capture.translate')}
                      style={styles.unitLink}
                      onPress={() => onAutoTranslate(pickedKey, pickedSentence)}
                    />
                  )}
                  {translated && autoTranslations[pickedKey] === undefined && (
                    <Text style={styles.barHint}>{t('capture.translating')}</Text>
                  )}
                  {translated && autoTranslations[pickedKey] === null && (
                    <Text style={styles.barHint}>{t('capture.translateFailed')}</Text>
                  )}
                  {translated && autoTranslations[pickedKey] && (
                    <>
                      <Text style={styles.translation}>{autoTranslations[pickedKey]}</Text>
                      <Text style={styles.barHint}>{t('capture.autoLabel')}</Text>
                    </>
                  )}
                </>
              )}
              {savedEntry?.note && (
                <Text style={styles.barHint}>
                  {t('reader.yourNote', { note: savedEntry.note })}
                </Text>
              )}
              {savedEntry && <Text style={styles.barHint}>{t('reader.savedHint')}</Text>}
              {savedEntry ? (
                <View style={styles.barButtons}>
                  <Button
                    compact
                    kind="dangerQuiet"
                    label={t('reader.unsave')}
                    style={styles.button}
                    onPress={onDelete}
                  />
                  <Button
                    compact
                    label={t('reader.done')}
                    style={styles.button}
                    onPress={() => setPicked(null)}
                  />
                </View>
              ) : (
                <View style={styles.barButtons}>
                  <Button
                    compact
                    kind="secondary"
                    label={t('reader.cancel')}
                    style={styles.button}
                    onPress={() => setPicked(null)}
                  />
                  <Button compact label={t('reader.save')} style={styles.button} onPress={onSave} />
                </View>
              )}
            </>
          ) : (
            <Text style={styles.notice}>{notice}</Text>
          )}
        </View>
      )}
    </View>
  );
});

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
    muted: { color: colors.muted },
    scroll: { flexGrow: 1 },
    pageArea: { flex: 1, overflow: 'hidden' },
    pageBar: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    pageBarRow: { flexDirection: 'row', alignItems: 'center' },
    pageArrow: {
      width: PAGE_ARROW,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pageNumberCell: {
      width: PAGE_NUMBER,
      height: 44,
      alignItems: 'flex-end',
      justifyContent: 'center',
    },
    pageTrack: { flex: 1, height: TRACK_HEIGHT, justifyContent: 'center' },
    pageTrackLine: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
    pageTrackKnob: {
      position: 'absolute',
      top: (TRACK_HEIGHT - 4) / 2,
      width: TRACK_KNOB,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.muted,
    },
    pageTrackKnobHeld: { backgroundColor: colors.text },
    pageNumber: { fontSize: 13, color: colors.muted },
    jumpRow: {
      position: 'absolute',
      left: 0,
      right: 0,
      zIndex: 2,
      backgroundColor: colors.background,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    jumpCell: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
    barOver: { position: 'absolute', left: 0, right: 0, bottom: 0 },
    barOverTop: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
      borderTopWidth: 0,
      borderBottomWidth: 1,
      borderBottomColor: colors.sheetEdge,
    },
    mark: { position: 'absolute' },
    bookmarkList: { maxHeight: 190 },
    barIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    bookmarkRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: spacing.xs },
    bookmarkGo: {
      flex: 1,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    bookmarkWords: { flex: 1, paddingVertical: spacing.xs },
    bookmarkText: { fontSize: 15, color: colors.text },
    bookmarkWhere: { fontSize: 12, color: colors.muted, marginTop: 1 },
    bookmarkIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    bookmarkField: { flex: 1 },
    headerLayer: { zIndex: 2 },
    optionsShield: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1 },
    overHeader: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2 },
    statusCover: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      zIndex: 3,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.background,
    },
    headerClear: { backgroundColor: 'transparent' },
    // Under the status bar only: its cover is glass already.
    headerGlass: { position: 'absolute', left: 0, right: 0, bottom: 0 },
    headerBack: { height: 48, width: 44, alignItems: 'center', justifyContent: 'center' },
    headerTitleArea: {
      flex: 1,
      height: 48,
      justifyContent: 'center',
      paddingLeft: spacing.xs,
      paddingRight: spacing.md,
    },
    headerButton: { height: 48, width: 44, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { fontFamily: readingFont, fontWeight: '600', fontSize: 19, color: colors.text },
    // A chapter: the book's name stands small above its title.
    headerBook: { fontSize: 12, lineHeight: 15, color: colors.muted },
    headerChapter: { fontSize: 16, lineHeight: 21 },
    optionsFab: {
      position: 'absolute',
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    optionsFabPress: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    rail: {
      position: 'absolute',
      width: 44,
      borderRadius: 22,
      overflow: 'hidden',
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.sheetEdge,
      zIndex: 2,
    },
    railCell: { width: 44, height: RAIL_CELL, alignItems: 'center', justifyContent: 'center' },
    railCellOn: { backgroundColor: colors.selectedCard },
    railLetters: { fontFamily: readingFont, fontSize: 17, color: colors.text },
    railClose: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.text,
    },
    railBox: {
      position: 'absolute',
      borderRadius: 14,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.sheetEdge,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      zIndex: 2,
    },
    railRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
    swatchCell: {
      width: 48,
      height: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: 'transparent',
    },
    swatchCellOn: { borderColor: colors.text },
    swatch: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    swatchLetter: { fontFamily: readingFont, fontSize: 15 },
    sizeCell: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md,
    },
    sizeCellOn: { backgroundColor: colors.selectedCard },
    fontList: { width: 176 },
    fontRow: {
      height: 44,
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      borderRadius: radius.md,
    },
    fontName: { fontSize: 18, color: colors.text },
    sizeLetter: { fontFamily: readingFont, fontWeight: '600', color: colors.text },
    sources: {
      marginBottom: spacing.lg,
      paddingTop: spacing.xs,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    sourceRow: { minHeight: 44, justifyContent: 'center', paddingVertical: spacing.xs },
    sourcesNote: { fontSize: 13, lineHeight: 19, color: colors.muted },
    source: { fontSize: 14, lineHeight: 20, color: colors.text, textDecorationLine: 'underline' },
    sourcePublisher: { color: colors.muted },
    quizButton: { marginBottom: spacing.sm },
    nextButton: { marginTop: spacing.sm },
    content: {
      flexGrow: 1,
      paddingTop: spacing.md,
      paddingBottom: spacing.lg,
    },
    level: {
      fontSize: 12,
      fontWeight: '600',
      letterSpacing: 1.2,
      color: colors.muted,
    },
    titleBlock: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      marginTop: spacing.sm,
      marginBottom: spacing.lg,
    },
    titleChunk: {
      fontFamily: readingFont,
      fontSize: 28,
      lineHeight: 38,
      fontWeight: '700',
      color: colors.text,
    },
    paragraph: { marginBottom: PARAGRAPH_GAP },
    figure: { alignItems: 'center' },
    strip: { flex: 1 },
    pager: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
      backgroundColor: colors.background,
    },
    pageLeaf: { overflow: 'hidden' },
    copyHead: { paddingTop: spacing.md },
    copyTail: { position: 'absolute', left: 0, right: 0 },
    thumbStrip: {
      position: 'absolute',
      top: spacing.xs,
      // Up to the edge too, so that a touch beside the handle still takes it.
      width: THUMB_STRIP + THUMB_INSET,
      height: THUMB_HEIGHT,
      alignItems: 'flex-end',
      paddingRight: THUMB_INSET,
    },
    thumb: { width: 3, height: THUMB_HEIGHT, borderRadius: 2, backgroundColor: colors.muted },
    thumbHeld: { width: 5, borderRadius: 3, backgroundColor: colors.text },
    thumbLabel: {
      position: 'absolute',
      right: THUMB_INSET + 14,
      top: (THUMB_HEIGHT - 28) / 2,
      height: 28,
      minWidth: 52,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.sm,
      backgroundColor: colors.text,
      alignItems: 'center',
      justifyContent: 'center',
    },
    thumbLabelText: { fontSize: 13, fontWeight: '600', color: colors.background },
    zoom: {
      ...StyleSheet.absoluteFill,
      zIndex: 5,
      elevation: 5,
      backgroundColor: colors.background,
    },
    zoomClose: {
      position: 'absolute',
      padding: spacing.xs,
      borderRadius: radius.md,
      backgroundColor: colors.background,
      // Above the picture when it is pulled large.
      zIndex: 2,
      elevation: 2,
    },
    /** A paragraph whose words are still being measured. */
    unset: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      overflow: 'hidden',
      marginBottom: PARAGRAPH_GAP,
    },
    unseen: { opacity: 0 },
    line: { flexDirection: 'row' },
    stretch: { flexGrow: 1, marginHorizontal: -SEAM },
    chunk: { fontFamily: readingFont, fontSize: 19, lineHeight: 32, color: colors.text },
    headingChunk: { fontWeight: '700' },
    picked: { backgroundColor: colors.selected },
    markYellow: { backgroundColor: colors.markYellow },
    markGreen: { backgroundColor: colors.markGreen },
    markPink: { backgroundColor: colors.markPink },
    markBlue: { backgroundColor: colors.markBlue },
    penBar: {
      position: 'absolute',
      flexDirection: 'row',
      alignItems: 'center',
      height: 44,
      borderRadius: 22,
      paddingLeft: spacing.xs,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.sheetEdge,
      zIndex: 2,
    },
    penCell: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
    penDot: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
    penDotOn: { borderWidth: 2, borderColor: colors.text },
    penList: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      height: 44,
      paddingHorizontal: spacing.sm,
    },
    penCount: { fontSize: 14, color: colors.text },
    markShield: { zIndex: 3 },
    markList: { paddingVertical: spacing.xs },
    markRows: { maxHeight: 240 },
    markEmpty: { fontSize: 14, color: colors.muted, padding: spacing.sm },
    markDot: { width: 14, height: 14, borderRadius: 7 },
    markBox: { padding: spacing.md, gap: spacing.sm, zIndex: 4 },
    markQuote: {
      fontFamily: readingFont,
      fontSize: 16,
      lineHeight: 24,
      color: colors.text,
      alignSelf: 'flex-start',
    },
    markField: { minHeight: 88 },
    markActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    saved: { color: colors.savedText, textDecorationLine: 'underline' },
    bar: {
      borderTopWidth: 1,
      borderTopColor: colors.sheetEdge,
      backgroundColor: colors.background,
      paddingTop: spacing.md,
    },
    barWordRow: { flexDirection: 'row', alignItems: 'center' },
    barWordText: { flex: 1, marginRight: spacing.sm },
    barWord: { fontFamily: readingFont, fontSize: 21, fontWeight: '700', color: colors.text },
    barHint: { fontSize: 13, color: colors.muted, marginTop: 2 },
    barExample: {
      fontFamily: readingFont,
      fontSize: 14,
      color: colors.text,
      marginTop: spacing.xs,
    },
    barExampleTr: { fontFamily: undefined, fontSize: 13, color: colors.muted, fontStyle: 'italic' },
    meaning: { fontSize: 17, color: colors.text, marginTop: spacing.xs },
    pieces: { maxHeight: 132, marginTop: spacing.xs },
    translation: { fontSize: 15, color: colors.muted, marginTop: spacing.sm, fontStyle: 'italic' },
    piece: { fontSize: 15, color: colors.text, marginTop: 2 },
    pieceWord: { fontFamily: readingFont, fontWeight: '700' },
    pieceLevel: { fontSize: 12, color: colors.muted },
    unitBox: {
      marginTop: spacing.sm,
      paddingTop: spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    notice: { fontSize: 15, fontWeight: '600', color: colors.text, marginTop: 2 },
    retry: { marginTop: spacing.md },
    readButton: { marginHorizontal: spacing.md, marginBottom: spacing.lg },
    optionsCell: { paddingHorizontal: spacing.sm },
    unitLink: { alignSelf: 'flex-start' },
    button: { flex: 1 },
    barButtons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  });
