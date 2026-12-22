import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Stack } from 'expo-router/stack';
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
  AppState,
  BackHandler,
  Dimensions,
  Easing,
  Image,
  Linking,
  PixelRatio,
  Pressable,
  ScrollView,
  StatusBar,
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';

import { SpeakButton } from '@/components/SpeakButton';
import { ZoomView } from '@/components/ZoomView';
import { spacing, useThemed, type Palette, radius, readingFont } from '@/components/theme';
import { findText, SHOW_DRAFTS } from '@/content';
import type { ReadingText } from '@/content/types';
import { lookupSelection, type UnitInfo } from '@/content/glossary';
import { peekByForm, registerOwnText } from '@/content/meaning';
import { useDb } from '@/db/DbProvider';
import { deleteWord, listWords, saveWord, type SavedWord } from '@/db/savedWords';
import { getSetting, setSetting } from '@/db/settings';
import { getOwnText, parseOwnTextId, toReadingText } from '@/db/ownTexts';
import { figureImageUri, pageImageUri } from '@/device/pageImages';
import { translateFromEnglish } from '@/device/translate';
import type { TextFigure } from '@/import/book';
import { getReadingPosition, setReadingPosition } from '@/db/readingPositions';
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
  DEFAULT_FONT_SIZE,
  FONT_SIZE_SETTING,
  lineHeightFor,
  parseFontSize,
  stepFontSize,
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
import { entryAtWord, findEntry, savedWordIndexes, wordIndexesOfEntry } from '@/reader/saved';
import { buildSelection } from '@/reader/selection';
import {
  maxSettleWait,
  NO_SETTLE_TIMES,
  parseSettleTimes,
  SETTLE_SETTING,
  withMeasurement,
  type SettleTimes,
} from '@/reader/settle';
import { addFrame, noSmoothness, SMOOTH_SETTING } from '@/reader/smooth';
import { tokenize } from '@/reader/tokenize';
import { noteWidth as learnWidth, widthKey } from '@/reader/widthCache';
import { getWidthCache, keepWidthCache } from '@/db/widthStore';

/** Words picked so far; they always belong to a single sentence. */
interface Picked {
  paragraph: number;
  sentence: number;
  wordIndexes: number[];
}

const NOTICE_MS = 2500;
/** How long a finger must rest on a word before sliding selects. */
const HOLD_MS = 350;
/** Movement, in pixels, that turns a touch into a scroll before then. */
const HOLD_SLOP = 10;
/** A change has settled when no layout report has come for this long. */
const SETTLE_QUIET_MS = 400;
/** The page fades in when no layout report has come for this long. */
const REVEAL_QUIET_MS = 30;
const FADE_IN_MS = 280;
/** After a rotation nothing fades out first, so the page comes back faster. */
const FADE_IN_AFTER_TURN_MS = 160;
const PARAGRAPH_GAP = spacing.md + 2;
/** The drawn paragraphs are looked at again each time the page has scrolled this far. */
const SCROLL_BAND_PX = 100;
/** Paragraphs this close to the screen are drawn ahead of time. */
const DRAW_AHEAD_MIN_PX = 400;
const timeNow = () => Date.now();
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
const PAGE_TOP_PAD = spacing.md;
/** The handle for scrolling fast: its height, and how wide the strip is that takes the finger. */
const THUMB_HEIGHT = 44;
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
/** The longest a turned page is waited for before the strip is put back. */
const PAGE_SHOWN_MS = 250;
/** The strip's middle leaf, with the page itself: three copies lie on either side. */
const HOME_LEAF = 3;
const SIDE_LEAVES = Array.from({ length: HOME_LEAF }, (_, i) => i + 1);
/** The strip must have stood still this long before the page is moved to where it rests. */
const REST_MS = 90;
const NO_PAGES: number[] = [];
/** The longest newly drawn lines are waited for before the strip is put back. */
const LINES_SHOWN_MS = 300;
/** Between building one page copy and the next, while the strip stands still. */
const LEAF_GAP_MS = 90;
/** After this long a turn by an arrow is taken as scrolled. */
const ARROW_TURN_MS = 600;
/** A page turn that has not ended after this long was cut off (the app was left): the next one may start. */
const TURN_STUCK_MS = 1500;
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

/** Finds the text: an in-app one at once, one of the user's own from the database. */
export default function ReaderScreen() {
  const { styles } = useThemed(makeStyles);
  // `entry` is the id of a saved word to scroll to and select on opening.
  const { id, entry } = useLocalSearchParams<{ id: string; entry?: string }>();
  const db = useDb();
  const ownId = parseOwnTextId(id);
  // undefined while an own text is still being read from the database.
  const [own, setOwn] = useState<
    | { id: number; text: ReadingText | null; figures: ReaderFigure[]; kinds: string | null }
    | undefined
  >();

  useEffect(() => {
    if (ownId === null) return;
    let cancelled = false;
    getOwnText(db, ownId)
      .then((found) => {
        if (cancelled) return;
        const folder = found?.figures?.folder;
        setOwn({
          id: ownId,
          text: found ? toReadingText(found) : null,
          kinds: found?.kinds ?? null,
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
        if (!cancelled) setOwn({ id: ownId, text: null, figures: [], kinds: null });
      });
    return () => {
      cancelled = true;
    };
  }, [db, ownId]);

  if (ownId === null) {
    return <Reader key={id} text={findText(id, SHOW_DRAFTS)} entryParam={entry} />;
  }
  if (own?.id !== ownId) return <View style={styles.center} />;
  return (
    <Reader
      key={id}
      text={own.text}
      entryParam={entry}
      own
      figures={own.figures}
      kinds={own.kinds}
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

/** The words of a chunk, with what is saved and what is selected marked. */
function chunkPieces(
  chunk: Chunk & { sentence: number },
  saved: ReadonlySet<number>[],
  pickedHere: ReadonlySet<number>,
  styles: ReaderStyles,
) {
  return chunk.pieces.map((piece, index) => {
    if (piece.wordIndex < 0) {
      // Punctuation between two selected words joins the highlight.
      return isInsideRun(pickedHere, piece.after) ? (
        <Text key={index} style={styles.picked}>
          {piece.text}
        </Text>
      ) : (
        piece.text
      );
    }
    return (
      <Text
        key={index}
        style={[
          saved[chunk.sentence].has(piece.wordIndex) && styles.saved,
          pickedHere.has(piece.wordIndex) && styles.picked,
        ]}
      >
        {piece.text}
      </Text>
    );
  });
}

function chunkNode(
  { p, chunks, type, saved, picked, styles, onChunkLayout }: BlockWords,
  c: number,
  stretch: boolean,
  report = true,
) {
  const chunk = chunks[c];
  const s = chunk.sentence;
  const pickedHere = picked && picked.sentence === s ? picked.set : NOTHING_PICKED;
  const spaceIsPicked = isInsideRun(pickedHere, chunk.endsAfter);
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
        {chunkPieces(chunk, saved, pickedHere, styles)}
        {c < chunks.length - 1 && <Text style={spaceIsPicked && styles.picked}> </Text>}
      </Text>
      {stretch && (
        // Takes up the extra space of a justified line; part of the
        // highlight when the words on both sides are selected.
        <View style={[styles.stretch, spaceIsPicked && styles.picked]} />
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
  const { chunks, type, saved, picked, styles } = words;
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
        return (
          <Fragment key={c}>
            {chunkPieces(chunk, saved, pickedHere, styles)}
            {c < last && (
              <Text
                style={[
                  gap > 0 && { letterSpacing: gap },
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
 * A page of the book drawn by itself, for the leaves beside the page being
 * read: what the finger pulls in is the real next page. Only its lines (and
 * figures) are drawn, each where the page arithmetic puts it; `head` is what
 * stands above the first line of the text, `tail` what follows the last.
 */
const PageCopy = memo(function PageCopy(props: {
  page: number;
  starts: number[];
  map: LineMap;
  lines: (Line[] | null | undefined)[];
  chunks: (Chunk & { sentence: number })[][];
  types: BlockType[];
  saved: ReadonlySet<number>[][];
  keys: string[][];
  known: ReadonlyMap<string, number>;
  figures: { figure: ReaderFigure; width: number; height: number }[][];
  pageWidth: number;
  left: number;
  tailTop: number;
  background: string;
  styles: ReaderStyles;
  head: ReactNode;
  tail: ReactNode;
}) {
  const { page, starts, map, styles } = props;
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
          <FigureCut
            figure={one.figure}
            width={one.width}
            height={one.height}
            background={props.background}
          />
        </View>,
      );
      continue;
    }
    const line = props.lines[p]?.[l];
    if (!line) continue;
    rows.push(
      <View key={i} style={place}>
        <TextLine
          line={line}
          p={p}
          chunks={props.chunks[p]}
          type={props.types[p]}
          saved={props.saved[p]}
          picked={null}
          styles={styles}
          onChunkLayout={NO_REPORT}
          onLineLayout={NO_REPORT}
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
        <View style={[styles.copyTail, { top: props.tailTop - top }]}>{props.tail}</View>
      )}
    </>
  );
});

interface ReaderProps {
  text: ReadingText | null;
  entryParam: string | undefined;
  /** A text the user brought in: no level, no prepared explanations. */
  own?: boolean;
  /** The figures and tables of a text brought in from a PDF. */
  figures?: ReaderFigure[];
  /** What each paragraph is, one letter each (p, h, c, s); nothing when all are running text. */
  kinds?: string | null;
}

function Reader({ text, entryParam, own = false, figures = NO_FIGURES, kinds }: ReaderProps) {
  const { colors, styles } = useThemed(makeStyles);
  const { t } = useTranslation();
  const db = useDb();
  const insets = useSafeAreaInsets();

  const [picked, setPicked] = useState<Picked | null>(null);
  const [saved, setSaved] = useState<SavedWord[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  /** The sentence whose translation the user asked to see. */
  const [translatedFor, setTranslatedFor] = useState<string | null>(null);
  /**
   * Sentences translated on the phone, by key: for a text of the user's own
   * whose explanations came without sentence translations. Null: it failed.
   */
  const [autoTranslations, setAutoTranslations] = useState<Record<string, string | null>>({});
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [fontSize, setFontSize] = useState(DEFAULT_FONT_SIZE);
  /** The size asked for; `fontSize` follows once the page has faded out. */
  const wantedFontSize = useRef(DEFAULT_FONT_SIZE);
  const fadingOut = useRef(false);
  const [fadeIns, setFadeIns] = useState(0);
  const [isRead, setIsRead] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const focusedEntry = useRef(false);

  const [dragging, setDragging] = useState(false);
  const drag = useRef<Drag | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdStart = useRef({ x: 0, y: 0 });
  /**
   * In page mode the page lies in the middle of a strip that the finger
   * pulls sideways (the phone's own scrolling, so it follows at once); an
   * empty leaf of paper is on either side.
   */
  const stripRef = useRef<ComponentRef<typeof ScrollView>>(null);
  /** When the page was last pulled: a link or a button under the finger is not meant then. */
  const pulledAt = useRef(0);
  /** When a figure was last touched. */
  const figureTouchedAt = useRef(0);
  const notPulled = () => timeNow() - pulledAt.current > PULL_PRESS_MS;
  /** True while the current touch can still turn out to be a short tap. */
  const touchIsTap = useRef(false);
  const contentRef = useRef<ComponentRef<typeof View>>(null);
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
  /** Top of the first paragraph within the page. */
  const [firstParagraphTop, setFirstParagraphTop] = useState(0);
  // How wide every word is comes from the widths kept on the phone
  // (src/reader/widthCache.ts); a word that is not known yet is laid out once
  // to be measured. Lines are then worked out here, so turning the phone or
  // changing the font size needs no new measuring before the page is right.
  const widthCache = useMemo(
    () => getWidthCache(`${readingFont}:${PixelRatio.getFontScale()}:${PixelRatio.get()}`),
    [],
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
  const [measuredPageWidth, setMeasuredPageWidth] = useState(0);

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

  const paddingLeft = spacing.md + insets.left;
  // Each line ends with the space after its last word.
  const paddingRight = Math.max(
    0,
    spacing.md + insets.right - fontSize * SPACE_WIDTH_IN_FONT_SIZES,
  );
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

  const [mode, setMode] = useState<ReaderMode>('scroll');
  const modeRef = useRef<ReaderMode>('scroll');
  /** In page mode: the place the shown page holds. The page follows it through every new layout. */
  const [pageAnchor, setPageAnchor] = useState<Anchor>(TEXT_START);
  /** While scrolling: the line at the top and how far the page is from it; follows the finger without a render. */
  const anchorRef = useRef<Anchor & { dy: number }>({ ...TEXT_START, dy: 0 });
  const scrollY = useRef(0);
  /** The block where the user is: its portion is measured ahead of its turn. */
  const [nearParagraph, setNearParagraph] = useState(0);
  /** True from opening a text at the place it was left until that place is shown. */
  const [restoring, setRestoring] = useState(false);
  const nearEnd = useMemo(
    () => portionEnd(chunkCounts, nearParagraph),
    [chunkCounts, nearParagraph],
  );
  const measuredAhead = (p: number) => p <= measuring || (p >= nearParagraph && p <= nearEnd);
  /** Height of the part of the screen the text is read in. */
  const [viewport, setViewport] = useState(0);
  /** Height of what follows the text: sources and the "read" button. */
  const [tailHeight, setTailHeight] = useState(0);
  // A page is turned like a leaf: it slides out to its side, the next one
  // comes in from the other. The pages change places while none is seen.
  // While a turned page is being put in place, the leaves beside it stay as
  // they were: the page they are counted from.
  // It holds for the screen width it was taken at: a rotation ends it.
  const [held, setHeldBase] = useState<{ base: number; width: number } | null>(null);
  const heldBase = held && held.width === windowWidth ? held.base : null;
  /** The same for the arithmetic of a turn, which cannot wait for the next render. */
  const heldRef = useRef<number | null>(null);
  // The pages that have a copy. They are built one at a time and only while
  // the strip stands still: a page of lines built while it moves makes it
  // stutter. They hold for one font size and screen width.
  const [copies, setCopies] = useState<{ key: string; pages: number[] }>({ key: '', pages: [] });
  const copyPages = copies.key === layoutKey ? copies.pages : NO_PAGES;
  /** The way of the last turn: copies on that side are built first. */
  const turnWay = useRef<1 | -1>(1);
  const [leafWay, setLeafWay] = useState<1 | -1>(1);
  /** Where the strip came to rest, and when. */
  const stripRest = useRef({ x: -1, at: 0 });
  /** When the strip last moved: only frames of a moving page count as stutter. */
  const stripMovedAt = useRef(0);
  /** Waiting for the page to report that it stands at `y`. */
  const pageShown = useRef<{ y: number; done: () => void } | null>(null);
  const stripX = useRef(HOME_LEAF * windowWidth);
  const stripHeld = useRef(false);
  /** The page the reader is being moved to, and whether it has reported standing there. */
  const turnTo = useRef<{ page: number; shown: boolean } | null>(null);
  const settleRef = useRef<() => void>(() => {});
  /** Waiting for newly drawn lines to be laid out. */
  const linesShown = useRef<(() => void) | null>(null);
  const turnAsked = useRef(0);
  const turning = useRef(false);
  const turnBegan = useRef(0);
  /** Where the user was before jumping somewhere; null when there is nowhere to go back to. */
  const [returnPlace, setReturnPlace] = useState<Anchor | null>(null);
  /** True while the row of jump buttons is shown above the page bar. */
  const [jumpOpen, setJumpOpen] = useState(false);
  // The handle at the right edge, for getting through a long text quickly.
  const [contentHeight, setContentHeight] = useState(0);
  /** Where what follows the text starts within the scrolled content. */
  const [tailTop, setTailTop] = useState(0);
  const [thumbY] = useState(() => new Animated.Value(0));
  const [thumbHeld, setThumbHeld] = useState(false);
  const thumb = useRef({ at: 0, from: 0, startY: 0, held: false, scrollRange: 0, thumbRange: 0 });
  const scrollRange = Math.max(0, contentHeight - viewport);
  const thumbRange = Math.max(0, viewport - THUMB_HEIGHT - 2 * spacing.xs);
  useEffect(() => {
    thumb.current.scrollRange = scrollRange;
    thumb.current.thumbRange = thumbRange;
  }, [scrollRange, thumbRange]);
  const releaseThumb = () => {
    thumb.current.held = false;
    setThumbHeld(false);
  };
  /** The figure shown large; null when none is. */
  const [zoomed, setZoomed] = useState<ReaderFigure | null>(null);
  /** Height of the screen an opened figure is shown on; the window's until it is laid out. */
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
  const router = useRouter();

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
    // so that it comes back sooner; the rest follows once it is back. A page
    // of a book has its neighbours drawn too: turning to one then draws
    // nothing new while the page moves.
    const margin =
      settledFor !== layoutKey
        ? 0
        : mode === 'page'
          ? Math.max(DRAW_AHEAD_MIN_PX, viewport)
          : Math.max(DRAW_AHEAD_MIN_PX, windowHeight / 2);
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
        ? pageStarts(lineMap, lineHeight, viewport, tailHeight, PAGE_TOP_PAD, headingBlocks)
        : [0],
    [mode, lineMap, lineHeight, viewport, tailHeight, headingBlocks],
  );
  /** Top of the line an anchor names; the title's block is the top of the text. */
  const anchorTop = (anchor: Anchor): number => {
    if (anchor.paragraph === 0) return 0;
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
    return topOf(lineMap, lineIndex(lineMap, anchor.paragraph, line));
  };
  /** The place a line of the map stands for. */
  const anchorOfLine = (index: number): Anchor => {
    const paragraph = lineMap.paragraphs[index];
    if (paragraph === undefined) return { paragraph: lines.length, chunk: 0 };
    const line = lineMap.lines[index];
    return { paragraph, chunk: line < 0 ? line : (lines[paragraph]?.[line]?.start ?? 0) };
  };
  const page = mode === 'page' ? pageOf(starts, anchorTop(pageAnchor)) : 0;
  // The page is kept where it is being read: at its page of the book, or,
  // while scrolling, at the same line when lines above it have changed.
  useLayoutEffect(() => {
    if (!pageSet || viewport <= 0) return;
    const target =
      mode === 'page'
        ? starts[page]
        : Math.max(0, anchorTop(anchorRef.current) + anchorRef.current.dy);
    if (Math.abs(target - scrollY.current) < 1) return;
    scrollY.current = target;
    scrollRef.current?.scrollTo({ y: target, animated: false });
    // anchorTop depends only on what is listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageSet, viewport, mode, starts, page, lineMap, pageAnchor]);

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
    const range = drawn?.[p] ?? DRAW_ALL;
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
  // How long the page takes to settle after such a change is measured here,
  // on this phone, and the fade-in lasts as long as the slowest one so far.
  const settleTimes = useRef(NO_SETTLE_TIMES);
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
  }, [pageOpacity, finishSettle]);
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
    revealDuration.current = turned ? FADE_IN_AFTER_TURN_MS : FADE_IN_MS;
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
    linesShown.current?.();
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
  const stripHome = useRef(HOME_LEAF * windowWidth);
  // Leaving the app in the middle of a page turn (a link was opened) cuts
  // the turn off and its end is never reported: back in the app the page is
  // put straight, or no page could be turned any more.
  useEffect(() => {
    const watch = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      stripRef.current?.scrollTo({ x: stripHome.current, animated: false });
      stripX.current = stripHome.current;
      stripHeld.current = false;
      if (!turning.current) return;
      turning.current = false;
      pageShown.current = null;
      turnTo.current = null;
      heldRef.current = null;
      setHeldBase(null);
    });
    return () => watch.remove();
  }, []);
  useLayoutEffect(() => {
    stripHome.current = HOME_LEAF * windowWidth;
    stripX.current = stripHome.current;
    stripRef.current?.scrollTo({ x: stripHome.current, animated: false });
    // A turn the rotation fell into is over: the page is where its anchor says.
    turning.current = false;
    pageShown.current = null;
    turnTo.current = null;
    heldRef.current = null;
  }, [windowWidth]);
  /** The place of page `index`. */
  const anchorOfPage = (index: number): Anchor =>
    index <= 0 ? TEXT_START : anchorOfLine(lineAt(lineMap, starts[index] + PAGE_TOP_PAD - 0.5));
  /** The page the strip's leaves are counted from. */
  const leafBase = heldBase ?? page;
  /** Gives these pages a copy and forgets the copies too far from page `around`. */
  const addCopies = (pages: number[], around: number) =>
    setCopies((previous) => {
      const kept = (previous.key === layoutKey ? previous.pages : NO_PAGES).filter(
        (index) => Math.abs(index - around) <= HOME_LEAF && !pages.includes(index),
      );
      return { key: layoutKey, pages: [...kept, ...pages] };
    });
  // The copies still missing are built one at a time, nearest first and the
  // side of the last turn before the other, and never while a finger holds
  // the strip or a page is being put in place.
  const missingCopy =
    mode === 'page' && pageSet && settledFor === layoutKey && heldBase === null
      ? SIDE_LEAVES.flatMap((n) => [page + leafWay * n, page - leafWay * n]).find(
          (index) => index >= 0 && index < starts.length && !copyPages.includes(index),
        )
      : undefined;
  useEffect(() => {
    if (missingCopy === undefined) return;
    let timer: ReturnType<typeof setTimeout>;
    const build = () => {
      if (stripHeld.current || turning.current) timer = setTimeout(build, LEAF_GAP_MS);
      else addCopies([missingCopy], page);
    };
    timer = setTimeout(build, LEAF_GAP_MS);
    return () => clearTimeout(timer);
    // addCopies changes with every render and does the same each time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missingCopy, page, layoutKey]);
  /**
   * The strip has seven leaves: the page in the middle and, on either side,
   * copies of the three pages before and the three after (counted from
   * `leafBase`). When it comes to rest on a copy, the page itself is moved
   * to that place behind it; the copies stay as they are meanwhile, so a
   * second pull finds its page without waiting for any of this. Only when
   * the page reports that it stands where the strip rests is the strip put
   * back to the middle and are the copies counted from the new page.
   * Nothing changes for the eye. A leaf without a page scrolls back.
   */
  const settleStrip = () => {
    if (mode !== 'page' || stripHeld.current || windowWidth <= 0) return;
    const x = stripX.current;
    const leaf = Math.round(x / windowWidth);
    const base = heldRef.current ?? page;
    if (Math.abs(x - leaf * windowWidth) > 0.5) return;
    const want = base + leaf - HOME_LEAF;
    const target = Math.max(0, Math.min(starts.length - 1, want));
    if (target !== want) {
      stripRef.current?.scrollTo({
        x: (target - base + HOME_LEAF) * windowWidth,
        animated: true,
      });
      return;
    }
    if (leaf === HOME_LEAF && heldRef.current === null) return;
    if (target !== page) {
      if (turnTo.current?.page === target) return;
      // In a run of quick turns the strip rests only for a moment: moving
      // the page there would be work for nothing, done while the next pull
      // starts.
      if (stripRest.current.x !== x) {
        stripRest.current = { x, at: timeNow() };
        setTimeout(() => settleRef.current(), REST_MS + 4);
        return;
      }
      if (timeNow() - stripRest.current.at < REST_MS) return;
      if (!turning.current) {
        turning.current = true;
        turnBegan.current = turnAsked.current || timeNow();
        turnAsked.current = 0;
      }
      turnTo.current = { page: target, shown: false };
      setReturnPlace(null);
      setPicked(null);
      setNotice(null);
      const anchor = anchorOfPage(target);
      heldRef.current = base;
      setHeldBase({ base, width: windowWidth });
      anchorRef.current = { ...anchor, dy: anchor.paragraph === 0 ? 0 : -PAGE_TOP_PAD };
      setPageAnchor(anchor);
      setNearParagraph(anchor.paragraph);
      notePosition(anchor);
      const shown = () => {
        const turn = turnTo.current;
        if (!turn || turn.page !== target || turn.shown) return;
        pageShown.current = null;
        const ready = () => {
          if (turn.shown || turnTo.current !== turn) return;
          turn.shown = true;
          linesShown.current = null;
          requestAnimationFrame(() => requestAnimationFrame(() => settleRef.current()));
        };
        // Past the page next door the lines of the new place are not drawn
        // yet (the owner saw part of a page come empty after two or three
        // quick turns): the strip waits for the first of them to be laid out.
        // (What is drawn now: see `drawn`.)
        const margin = Math.max(DRAW_AHEAD_MIN_PX, viewport);
        const drawnFrom = scrollBand * SCROLL_BAND_PX - margin;
        const drawnTo = (scrollBand + 1) * SCROLL_BAND_PX + windowHeight + margin;
        if (starts[target] >= drawnFrom && starts[target] + viewport <= drawnTo) ready();
        else {
          linesShown.current = ready;
          setTimeout(ready, LINES_SHOWN_MS);
        }
      };
      pageShown.current = { y: starts[target], done: shown };
      setTimeout(shown, PAGE_SHOWN_MS);
      return;
    }
    // The page stands where the strip rests.
    if (heldRef.current === null) return;
    if (turnTo.current && !turnTo.current.shown) return;
    turnWay.current = target >= heldRef.current ? 1 : -1;
    turnTo.current = null;
    heldRef.current = null;
    stripRef.current?.scrollTo({ x: stripHome.current, animated: false });
    stripX.current = stripHome.current;
    turning.current = false;
    frameWatch.current.until = 0;
    smooth.current.turns += 1;
    smooth.current.turnWorst = Math.max(smooth.current.turnWorst, timeNow() - turnBegan.current);
    requestAnimationFrame(() => {
      if (turning.current) return;
      setHeldBase(null);
      // The copy the next pull that way needs is built now; the others
      // follow one by one (see the effect below).
      const way = turnWay.current;
      setLeafWay(way);
      const next = SIDE_LEAVES.map((n) => target + way * n).find(
        (index) => index >= 0 && index < starts.length && !copyPages.includes(index),
      );
      if (next !== undefined) addCopies([next], target);
    });
  };
  useEffect(() => {
    settleRef.current = settleStrip;
  });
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
  useFocusEffect(
    useCallback(() => {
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
    let cancelled = false;
    getSetting(db, SETTLE_SETTING)
      .then((stored) => {
        if (!cancelled) settleTimes.current = parseSettleTimes(stored);
      })
      .catch(() => {});
    getSetting(db, FONT_SIZE_SETTING)
      .then((stored) => {
        if (cancelled) return;
        wantedFontSize.current = parseFontSize(stored);
        setFontSize(wantedFontSize.current);
      })
      .catch(() => {});
    getSetting(db, READER_MODE_SETTING)
      .then((stored) => {
        if (cancelled || stored !== 'page') return;
        modeRef.current = 'page';
        setMode('page');
      })
      .catch(() => {});
    if (textId) {
      isTextRead(db, textId)
        .then((read) => {
          if (!cancelled) setIsRead(read);
        })
        .catch(() => {});
      // Opened from a saved word the text goes to that word instead.
      if (!entryParam) {
        getReadingPosition(db, textId)
          .then((position) => {
            if (cancelled || !position || position.paragraph === 0) return;
            const anchor = { paragraph: position.paragraph, chunk: position.chunk };
            anchorRef.current = { ...anchor, dy: -PAGE_TOP_PAD };
            setPageAnchor(anchor);
            setNearParagraph(anchor.paragraph);
            setRestoring(true);
          })
          .catch(() => {});
      }
    }
    return () => {
      cancelled = true;
    };
  }, [db, textId, entryParam]);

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
  const wordAt = (pageX: number, pageY: number): Drag | null => {
    const x = pageX - contentOrigin.current.x;
    const y = pageY - contentOrigin.current.y;
    for (let p = 0; p < paragraphChunks.length; p++) {
      const offset = paragraphOffsets.current[p];
      // Boxes of a paragraph that is not drawn are leftovers.
      if (!offset || drawn?.[p]?.near === false) continue;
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

  const showThumb = mode === 'scroll' && pageSet && viewport > 0 && contentHeight > 3 * viewport;
  /** Ends a page turn that was cut off (the app was left in the middle of it). */
  const endStuckTurn = () => {
    if (!turning.current) return;
    turning.current = false;
    stripRef.current?.scrollTo({ x: stripHome.current, animated: false });
    stripX.current = stripHome.current;
    pageShown.current = null;
    turnTo.current = null;
    heldRef.current = null;
    setHeldBase(null);
  };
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
    if (mode === 'page') {
      anchorRef.current = { ...anchor, dy: anchor.paragraph === 0 ? 0 : -PAGE_TOP_PAD };
      setPageAnchor(anchor);
    } else {
      anchorRef.current = { ...anchor, dy: 0 };
      scrollRef.current?.scrollTo({ y: Math.max(0, anchorTop(anchor)), animated: false });
    }
    notePosition(anchor);
  };
  const jumpToPage = (index: number) =>
    jumpTo(anchorOfPage(Math.max(0, Math.min(starts.length - 1, index))));
  /** The title in the header: to the start; from the start, back to where the user was. */
  const onTitlePress = () => {
    const atStart = mode === 'page' ? page === 0 : scrollY.current < AT_START_PX;
    if (atStart && returnPlace) jumpTo(returnPlace, false);
    else if (!atStart) jumpTo(TEXT_START);
  };
  /** A pull from leaf `leaf` may show the pages beside it: they get their copies at once. */
  const needBeside = (leaf: number) => {
    const base = heldRef.current ?? page;
    const at = base + leaf - HOME_LEAF;
    const wanted = [at - 1, at + 1].filter(
      (index) =>
        index >= 0 && index < starts.length && index !== base && !copyPages.includes(index),
    );
    if (wanted.length > 0) addCopies(wanted, base);
  };
  /** The arrows of the bar: the strip is scrolled as a finger would. */
  const turnPage = (direction: 1 | -1) => {
    if (turning.current && timeNow() - turnBegan.current > TURN_STUCK_MS) endStuckTurn();
    const leaf = Math.round(stripX.current / windowWidth) + direction;
    const next = (heldRef.current ?? page) + leaf - HOME_LEAF;
    if (next < 0 || next >= starts.length || leaf < 0 || leaf > 2 * HOME_LEAF) return;
    setPicked(null);
    setNotice(null);
    watchFrames('turn', 2000);
    if (!turning.current) turnAsked.current = timeNow();
    stripRest.current.x = -1;
    needBeside(leaf - direction);
    stripRef.current?.scrollTo({ x: leaf * windowWidth, animated: true });
    // The end of that scroll is not always reported.
    setTimeout(() => {
      if (Math.abs(stripX.current - leaf * windowWidth) > windowWidth / 2) return;
      if (Math.abs(stripX.current - leaf * windowWidth) > 0.5) {
        stripRef.current?.scrollTo({ x: leaf * windowWidth, animated: false });
        stripX.current = leaf * windowWidth;
      }
      settleRef.current();
    }, ARROW_TURN_MS);
  };
  const onStripScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (mode !== 'page') return;
    const x = event.nativeEvent.contentOffset.x;
    if (Math.abs(x - stripX.current) > 0.5) stripMovedAt.current = timeNow();
    stripX.current = x;
    if (Math.abs(x - stripHome.current) > 1) pulledAt.current = timeNow();
    settleStrip();
  };

  const toggleMode = () => {
    const next: ReaderMode = mode === 'page' ? 'scroll' : 'page';
    if (next === 'page') {
      const { paragraph, chunk } = anchorRef.current;
      setPageAnchor({ paragraph, chunk });
    } else {
      anchorRef.current = { ...pageAnchor, dy: pageAnchor.paragraph === 0 ? 0 : -PAGE_TOP_PAD };
    }
    setPicked(null);
    modeRef.current = next;
    setMode(next);
    setSetting(db, READER_MODE_SETTING, next).catch(() => {});
  };

  const measureContent = (then?: () => void) => {
    contentRef.current?.measure((_x, _y, _width, _height, pageX, pageY) => {
      contentOrigin.current = { x: pageX, y: pageY };
      then?.();
    });
  };

  const clearHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };

  // A short tap on a word adds it to (or removes it from) the selection; a tap
  // anywhere else clears the selection.
  const onTap = (pageX: number, pageY: number) => {
    const word = wordAt(pageX, pageY);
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
      const sameSentence =
        current && current.paragraph === paragraph && current.sentence === sentence;
      if (!sameSentence) {
        // Tapping a word saved from this sentence selects the whole saved
        // entry, so that a phrase can be removed in one go.
        const sentenceTokens = tokens[paragraph][sentence];
        const entry = entryAtWord(saved, blocks[paragraph][sentence], sentenceTokens, wordIndex);
        return {
          paragraph,
          sentence,
          wordIndexes: entry ? wordIndexesOfEntry(entry, sentenceTokens) : [wordIndex],
        };
      }
      const wordIndexes = current.wordIndexes.includes(wordIndex)
        ? current.wordIndexes.filter((index) => index !== wordIndex)
        : [...current.wordIndexes, wordIndex];
      return wordIndexes.length > 0 ? { ...current, wordIndexes } : null;
    });
  };

  // All touches on the page are handled here rather than with Text.onPress, so
  // that one finger can tap, hold, and then slide. Holding a word selects it;
  // sliding on from there extends the selection within the sentence.
  const onTouchStart = (event: GestureResponderEvent) => {
    clearHold();
    const touch = event.nativeEvent.touches?.[0] ?? event.nativeEvent;
    const start = { x: touch.pageX, y: touch.pageY };
    holdStart.current = start;
    touchIsTap.current = true;
    measureContent();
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
    const touch = event.nativeEvent.touches?.[0] ?? event.nativeEvent;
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
    const offset = paragraphOffsets.current[current.paragraph] ?? { x: 0, y: 0 };
    const x = touch.pageX - contentOrigin.current.x - offset.x;
    const y = touch.pageY - contentOrigin.current.y - offset.y;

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
    if (drag.current) {
      // The selection stays; lifting the finger only ends the slide.
      drag.current = null;
      setDragging(false);
    } else if (touchIsTap.current) {
      const { x, y } = holdStart.current;
      measureContent(() => onTap(x, y));
    }
    touchIsTap.current = false;
  };

  // The system took the touch away, usually because the page started scrolling.
  const onTouchCancel = () => {
    clearHold();
    touchIsTap.current = false;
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
  const unexplained = own && !text.glossary;
  const ownPeeks =
    unexplained && selection && picked?.wordIndexes.length === 1
      ? peekByForm(selection.surface)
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

  const changeFontSize = (direction: 1 | -1) => {
    const next = stepFontSize(wantedFontSize.current, direction);
    if (next === wantedFontSize.current) return;
    wantedFontSize.current = next;
    setSetting(db, FONT_SIZE_SETTING, String(next)).catch(() => {});
    // Fade the page out, change the size, and let it fade back in. Taps
    // during the fade only move the size that will be shown.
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
          style={[
            styles.sources,
            { marginLeft: paddingLeft, marginRight: spacing.md + insets.right },
          ]}
        >
          <Text style={styles.sourcesNote}>{t('reader.sources')}</Text>
          {text.sources.map((source) => (
            <Pressable
              key={source.url}
              hitSlop={4}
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
      <Pressable
        style={[styles.readButton, isRead && styles.readButtonDone]}
        onPress={() => notPulled() && toggleRead()}
      >
        <Text style={[styles.readButtonText, isRead && styles.readButtonTextDone]}>
          {t(isRead ? 'reader.read' : 'reader.markRead')}
        </Text>
      </Pressable>
    </>
  );
  // Under its page number, so that after a turn the copies that are still
  // needed are kept and only moved along.
  const sideLeaf = (offset: number) => {
    const index = leafBase + offset;
    const has =
      mode === 'page' &&
      pageSet &&
      index >= 0 &&
      index < starts.length &&
      copyPages.includes(index);
    return (
      <Animated.View
        key={has ? `copy${index}` : `none${offset}`}
        pointerEvents="none"
        // Hidden with the page while a rotation or a new font size is laid out.
        style={[styles.pageLeaf, { width: windowWidth, opacity: pageOpacity }]}
      >
        {has && (
          <PageCopy
            page={index}
            starts={starts}
            map={lineMap}
            lines={lines}
            chunks={paragraphChunks}
            types={blockType}
            saved={savedIndexes}
            keys={chunkKeys}
            known={widthCache.widths}
            figures={blockFigures}
            pageWidth={pageWidth}
            left={paddingLeft}
            tailTop={tailTop}
            background={colors.printed}
            styles={styles}
            head={
              index === 0 ? (
                <View style={[styles.copyHead, { paddingLeft, paddingRight }]}>
                  {text.level && (
                    <Text style={styles.level}>{t('texts.level', { level: text.level })}</Text>
                  )}
                  {own && text.glossary && (
                    <Text style={styles.level}>{t('reader.automatic')}</Text>
                  )}
                  <View style={styles.titleBlock}>
                    <LooseWords
                      learnt={0}
                      p={0}
                      chunks={paragraphChunks[0]}
                      type={null}
                      saved={savedIndexes[0]}
                      picked={null}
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
        )}
      </Animated.View>
    );
  };

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          title: text.title,
          // The reader draws its own header: taking the phone's away and
          // bringing it back resized the screen, and for a moment an empty
          // band showed at the bottom (the owner saw it black, 2026-12-22).
          headerShown: false,
        }}
      />
      {!fullScreen && !zoomed && (
        <View
          style={[
            styles.header,
            {
              paddingTop: insets.top,
              paddingLeft: insets.left + spacing.sm,
              paddingRight: insets.right + spacing.sm,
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
          <Pressable
            hitSlop={8}
            onPress={onTitlePress}
            accessibilityLabel={t('reader.toStart')}
            style={styles.headerTitleArea}
          >
            <Text numberOfLines={1} style={styles.headerTitle}>
              {text.title}
            </Text>
          </Pressable>
          <View style={styles.headerButtons}>
            <Pressable
              hitSlop={8}
              onPress={toggleMode}
              accessibilityLabel={t(mode === 'page' ? 'reader.scrollMode' : 'reader.pageMode')}
            >
              <Ionicons
                name={mode === 'page' ? 'reorder-four-outline' : 'book-outline'}
                size={20}
                color={colors.text}
              />
            </Pressable>
            <Pressable
              hitSlop={8}
              onPress={() => changeFontSize(-1)}
              accessibilityLabel={t('reader.smallerText')}
            >
              <Text style={styles.headerButtonSmall}>A</Text>
            </Pressable>
            <Pressable
              hitSlop={8}
              onPress={() => changeFontSize(1)}
              accessibilityLabel={t('reader.largerText')}
            >
              <Text style={styles.headerButtonLarge}>A</Text>
            </Pressable>
          </View>
        </View>
      )}
      <StatusBar hidden={fullScreen || zoomed !== null} />
      <View
        style={[
          styles.pageArea,
          fullScreen && {
            paddingTop: insets.top,
            paddingBottom: mode === 'page' ? insets.bottom : 0,
          },
        ]}
      >
        <ScrollView
          ref={stripRef}
          horizontal
          pagingEnabled
          bounces={false}
          overScrollMode="never"
          showsHorizontalScrollIndicator={false}
          scrollEnabled={mode === 'page' && pageSet && !dragging}
          contentOffset={{ x: HOME_LEAF * windowWidth, y: 0 }}
          scrollEventThrottle={16}
          onScrollBeginDrag={() => {
            // The finger has taken the page: this touch is no tap and no hold.
            pulledAt.current = timeNow();
            touchIsTap.current = false;
            clearHold();
            stripHeld.current = true;
            stripRest.current.x = -1;
            // The pages beside the one the strip rests on are needed now.
            needBeside(Math.round(stripX.current / windowWidth));
            watchFrames('turn', 2000);
          }}
          onScrollEndDrag={(event) => {
            stripHeld.current = false;
            onStripScroll(event);
          }}
          onScroll={onStripScroll}
          onMomentumScrollEnd={onStripScroll}
          onContentSizeChange={() => {
            if (turning.current) return;
            stripRef.current?.scrollTo({ x: stripHome.current, animated: false });
          }}
          onLayout={(event) => {
            const { height } = event.nativeEvent.layout;
            setViewport((previous) => (Math.abs(previous - height) < 0.5 ? previous : height));
          }}
          style={styles.strip}
        >
          {SIDE_LEAVES.map((n) => sideLeaf(n - HOME_LEAF - 1))}
          <View key="page" style={[styles.pageLeaf, { width: windowWidth }]}>
            <ScrollView
              ref={scrollRef}
              onContentSizeChange={(_width, height) => setContentHeight(height)}
              contentContainerStyle={[
                styles.scroll,
                // Every page of a book can be brought to the top, the last one too.
                { paddingBottom: mode === 'page' ? viewport : insets.bottom },
              ]}
              scrollEnabled={!dragging && mode === 'scroll'}
              showsVerticalScrollIndicator={mode === 'scroll' && !showThumb}
              scrollEventThrottle={32}
              onScroll={(event) => {
                const y = event.nativeEvent.contentOffset.y;
                const band = Math.floor(y / SCROLL_BAND_PX);
                // During a turn too: the page is behind its copy, and the
                // strip waits for these lines.
                if (band !== latestBand.current) {
                  bandAsked.current = timeNow();
                  setScrollBand(band);
                }
                const shown = pageShown.current;
                if (shown && Math.abs(y - shown.y) < 1) shown.done();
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
              }}
            >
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
                  <Text style={styles.level}>{t('texts.level', { level: text.level })}</Text>
                )}
                {own && text.glossary && <Text style={styles.level}>{t('reader.automatic')}</Text>}
                {paragraphChunks.map((chunks, p) => {
                  const range = drawn?.[p] ?? DRAW_ALL;
                  const words: BlockWords = {
                    p,
                    chunks,
                    type: p === 0 ? null : blockType[p],
                    saved: savedIndexes[p],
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
            </ScrollView>
            {mode === 'page' && page + 1 < starts.length && (
              // Hides the lines of the next page that would show cut off below this one.
              <View
                pointerEvents="none"
                style={[
                  styles.pageMask,
                  {
                    top:
                      starts[page + 1] -
                      starts[page] +
                      (starts[page + 1] === lineMap.end ? 0 : PAGE_TOP_PAD),
                  },
                ]}
              />
            )}
            {mode === 'page' && page > 0 && (
              // The space above a page's first line would show the foot of the line before it.
              <View pointerEvents="none" style={[styles.pageMaskTop, { height: PAGE_TOP_PAD }]} />
            )}
          </View>
          {SIDE_LEAVES.map(sideLeaf)}
        </ScrollView>
        {showThumb && (
          <Animated.View
            onStartShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={(event) => {
              thumb.current.held = true;
              thumb.current.from = thumb.current.at;
              thumb.current.startY = event.nativeEvent.pageY;
              setThumbHeld(true);
            }}
            onResponderMove={(event) => {
              const { from, startY, scrollRange: range, thumbRange: track } = thumb.current;
              if (track <= 0) return;
              const at = Math.max(0, Math.min(track, from + event.nativeEvent.pageY - startY));
              thumb.current.at = at;
              thumbY.setValue(at);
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
            { paddingLeft: spacing.md + insets.left, paddingRight: spacing.md + insets.right },
          ]}
        >
          {(
            [
              ['reader.jumpFirst', 0, page > 0],
              ['reader.jumpBack', page - JUMP_PAGES, page > 0],
              ['reader.jumpForward', page + JUMP_PAGES, page + 1 < starts.length],
              ['reader.jumpLast', starts.length - 1, page + 1 < starts.length],
            ] as const
          ).map(([label, target, enabled]) => (
            <Pressable
              key={label}
              hitSlop={8}
              disabled={!enabled}
              onPress={() => jumpToPage(target)}
            >
              <Text style={[styles.jumpText, !enabled && styles.jumpTextOff]}>
                {t(label, { pages: JUMP_PAGES })}
              </Text>
            </Pressable>
          ))}
          <Pressable
            hitSlop={8}
            disabled={!returnPlace}
            onPress={() => returnPlace && jumpTo(returnPlace, false)}
          >
            <Text style={[styles.jumpText, !returnPlace && styles.jumpTextOff]}>
              {t('reader.jumpReturn')}
            </Text>
          </Pressable>
        </View>
      )}
      {mode === 'page' && !fullScreen && (
        <View
          style={[
            styles.pageBar,
            {
              paddingBottom: Math.max(insets.bottom, spacing.sm),
              paddingLeft: spacing.md + insets.left,
              paddingRight: spacing.md + insets.right,
            },
          ]}
        >
          <Pressable
            hitSlop={12}
            disabled={page === 0}
            onPress={() => turnPage(-1)}
            onLongPress={() => jumpToPage(0)}
            accessibilityLabel={t('reader.previousPage')}
          >
            <Ionicons
              name="chevron-back"
              size={22}
              color={page === 0 ? colors.border : colors.text}
            />
          </Pressable>
          <Pressable
            hitSlop={12}
            onPress={() => setJumpOpen((open) => !open)}
            accessibilityLabel={t('reader.jump')}
          >
            <Text style={styles.pageNumber}>
              {t('reader.pageOf', { page: page + 1, pages: starts.length })}
            </Text>
          </Pressable>
          <Pressable
            hitSlop={12}
            disabled={page + 1 >= starts.length}
            onPress={() => turnPage(1)}
            onLongPress={() => jumpToPage(starts.length - 1)}
            accessibilityLabel={t('reader.nextPage')}
          >
            <Ionicons
              name="chevron-forward"
              size={22}
              color={page + 1 >= starts.length ? colors.border : colors.text}
            />
          </Pressable>
        </View>
      )}

      {(selection || notice) && (
        <View
          style={[
            styles.bar,
            // Over the page of a book, so that the page keeps its size: at
            // the top when the picked words are in the lower half.
            mode === 'page' && (pickedLow ? styles.barOverTop : styles.barOver),
            {
              paddingBottom: Math.max(insets.bottom, spacing.md),
              paddingLeft: spacing.md + insets.left,
              paddingRight: spacing.md + insets.right,
            },
          ]}
        >
          {selection ? (
            <>
              <View style={styles.barWordRow}>
                <Text style={[styles.barWord, styles.barWordText]} numberOfLines={2}>
                  {selection.surface}
                </Text>
                <SpeakButton text={selection.surface} />
              </View>
              {ownPeeks.map((peek, index) => (
                <Text key={index} style={styles.piece}>
                  <Text style={styles.pieceWord}>{peek.word}</Text>
                  {`  ${peek.meaning}`}
                </Text>
              ))}
              {unexplained && (
                <Text style={styles.barHint}>
                  {t(ownPeeks.length > 0 ? 'review.peekElsewhere' : 'reader.ownHint')}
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
                  <Pressable onPress={() => onSaveUnit(widerUnit)} hitSlop={6}>
                    <Text style={styles.unitLink}>{t('reader.saveUnit')}</Text>
                  </Pressable>
                </View>
              )}
              {pickedGloss?.translation &&
                (translated ? (
                  <Text style={styles.translation}>{pickedGloss.translation}</Text>
                ) : (
                  <Pressable onPress={() => setTranslatedFor(pickedKey)} hitSlop={6}>
                    <Text style={styles.unitLink}>{t('reader.showTranslation')}</Text>
                  </Pressable>
                ))}
              {pickedGloss && !pickedGloss.translation && pickedKey !== null && pickedSentence && (
                <>
                  {!translated && (
                    <Pressable
                      onPress={() => onAutoTranslate(pickedKey, pickedSentence)}
                      hitSlop={6}
                    >
                      <Text style={styles.unitLink}>{t('capture.translate')}</Text>
                    </Pressable>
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
              <View style={styles.barButtons}>
                <Pressable
                  style={[styles.button, styles.buttonSecondary]}
                  onPress={() => setPicked(null)}
                >
                  <Text style={styles.buttonSecondaryText}>{t('reader.cancel')}</Text>
                </Pressable>
                {savedEntry ? (
                  <Pressable style={[styles.button, styles.buttonDanger]} onPress={onDelete}>
                    <Text style={styles.buttonPrimaryText}>{t('reader.delete')}</Text>
                  </Pressable>
                ) : (
                  <Pressable style={[styles.button, styles.buttonPrimary]} onPress={onSave}>
                    <Text style={styles.buttonPrimaryText}>{t('reader.save')}</Text>
                  </Pressable>
                )}
              </View>
            </>
          ) : (
            <Text style={styles.notice}>{notice}</Text>
          )}
        </View>
      )}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    muted: { color: colors.muted },
    scroll: { flexGrow: 1 },
    pageArea: { flex: 1, overflow: 'hidden' },
    pageMask: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: colors.background,
    },
    pageMaskTop: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
      backgroundColor: colors.background,
    },
    pageBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    pageNumber: { fontSize: 13, color: colors.muted },
    jumpRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    jumpText: { fontSize: 14, color: colors.text },
    jumpTextOff: { color: colors.border },
    barOver: { position: 'absolute', left: 0, right: 0, bottom: 0 },
    barOverTop: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
      borderTopWidth: 0,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.background,
    },
    headerBack: { height: 56, width: 40, alignItems: 'center', justifyContent: 'center' },
    headerTitleArea: { flex: 1, height: 56, justifyContent: 'center', paddingLeft: spacing.sm },
    headerButtons: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: spacing.md,
      paddingHorizontal: spacing.sm,
    },
    headerTitle: { fontFamily: readingFont, fontWeight: '600', fontSize: 19, color: colors.text },
    headerButtonSmall: { fontSize: 15, fontWeight: '700', color: colors.text },
    headerButtonLarge: { fontSize: 22, fontWeight: '700', color: colors.text },
    sources: {
      marginBottom: spacing.lg,
      paddingTop: spacing.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      gap: spacing.sm,
    },
    sourcesNote: { fontSize: 13, lineHeight: 19, color: colors.muted },
    source: { fontSize: 14, lineHeight: 20, color: colors.text, textDecorationLine: 'underline' },
    sourcePublisher: { color: colors.muted },
    readButton: {
      marginHorizontal: spacing.md,
      marginBottom: spacing.lg,
      alignItems: 'center',
      paddingVertical: 13,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
    },
    readButtonDone: { borderColor: colors.text },
    readButtonText: { fontSize: 15, color: colors.text },
    readButtonTextDone: { color: colors.text, fontWeight: '600' },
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
      textTransform: 'uppercase',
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
    thumb: { width: 6, height: THUMB_HEIGHT, borderRadius: 3, backgroundColor: colors.border },
    thumbHeld: { width: 8, backgroundColor: colors.muted },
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
    saved: { color: colors.savedText, textDecorationLine: 'underline' },
    bar: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      backgroundColor: colors.background,
      paddingTop: spacing.md,
    },
    barWordRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    barWordText: { flex: 1 },
    barWord: { fontFamily: readingFont, fontSize: 21, fontWeight: '700', color: colors.text },
    barHint: { fontSize: 13, color: colors.muted, marginTop: 2 },
    meaning: { fontSize: 17, color: colors.text, marginTop: spacing.xs },
    pieces: { maxHeight: 132, marginTop: spacing.xs },
    translation: { fontSize: 15, color: colors.muted, marginTop: spacing.sm, fontStyle: 'italic' },
    piece: { fontSize: 15, color: colors.text, marginTop: 2 },
    pieceWord: { fontFamily: readingFont, fontWeight: '700' },
    unitBox: {
      marginTop: spacing.sm,
      paddingTop: spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    unitLink: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.text,
      textDecorationLine: 'underline',
      marginTop: spacing.xs,
    },
    notice: { fontSize: 15, fontWeight: '600', color: colors.text, marginTop: 2 },
    barButtons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
    button: { flex: 1, alignItems: 'center', paddingVertical: 13, borderRadius: radius.md },
    buttonPrimary: { backgroundColor: colors.primary },
    buttonDanger: { backgroundColor: colors.danger },
    buttonPrimaryText: { color: colors.onPrimary, fontSize: 16, fontWeight: '600' },
    buttonSecondary: { borderWidth: 1, borderColor: colors.border },
    buttonSecondaryText: { color: colors.text, fontSize: 16 },
  });
