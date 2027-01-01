/**
 * Irregular forms of English and the dictionary form each belongs to:
 * "arose" and "arisen" give "arise", "wolves" "wolf", "oxen" "ox". The word
 * store tries them for a form it has not seen as written (`stemsOf`).
 * Old forms a reader of older books meets are in too ("spake", "shewn").
 */
const VERBS = `arise arose arisen|awake awoke awoken|bear bore borne born|beat beaten|become became|befall befell befallen|
beget begot begat begotten|begin began begun|behold beheld|bend bent|beseech besought|bid bade bidden|bind bound|bite bit bitten|
bleed bled|blow blew blown|break broke broken|breed bred|bring brought|build built|burn burnt|buy bought|cast|catch caught|
choose chose chosen|cling clung|come came|creep crept|deal dealt|dig dug|do did done doth dost didst|draw drew drawn|
dream dreamt|drink drank drunk|drive drove driven|dwell dwelt|eat ate eaten|fall fell fallen|feed fed|feel felt|fight fought|
find found|flee fled|fling flung|fly flew flown|forbid forbade forbidden|forget forgot forgotten|forgive forgave forgiven|
forsake forsook forsaken|freeze froze frozen|get got gotten|give gave given|go went gone|grind ground|grow grew grown|
hang hung|have had hath hast hadst|hear heard|hide hid hidden|hold held|keep kept|kneel knelt|know knew known|lay laid|
lead led|lean leant|leap leapt|learn learnt|leave left|lend lent|lie lay lain|light lit|lose lost|make made|mean meant|
meet met|mistake mistook mistaken|overcome overcame|overtake overtook overtaken|overthrow overthrew overthrown|pay paid|
ride rode ridden|ring rang rung|rise rose risen|run ran|say said saith|see saw seen|seek sought|sell sold|send sent|
shake shook shaken|shed|shine shone|shoot shot|show shown shewn shew shewed shews|shrink shrank shrunk|sing sang sung|
sink sank sunk|sit sat sate|slay slew slain|sleep slept|slide slid|sling slung|smell smelt|sow sown|speak spoke spoken spake|
speed sped|spell spelt|spend spent|spill spilt|spin spun|spit spat|spoil spoilt|spring sprang sprung|stand stood|
steal stole stolen|stick stuck|sting stung|stink stank stunk|stride strode stridden|strike struck stricken|string strung|
strive strove striven|swear swore sworn|sweep swept|swell swollen|swim swam swum|swing swung|take took taken|teach taught|
tear tore torn|tell told|think thought|thrive throve thriven|throw threw thrown|thrust|tread trod trodden|
undergo underwent undergone|understand understood|undertake undertook undertaken|undo undid undone|uphold upheld|
wake woke woken|wear wore worn|weave wove woven|weep wept|win won|wind wound|withdraw withdrew withdrawn|
withhold withheld|withstand withstood|wring wrung|write wrote written`;

const NOUNS = `child children|foot feet|tooth teeth|goose geese|mouse mice|louse lice|ox oxen|man men|woman women|
person people|die dice|penny pence|brother brethren`;

const ADJECTIVES = `good better best|bad worse worst|far farther farthest further furthest|little less least|
old elder eldest|many more most`;

function table(): Map<string, string[]> {
  const forms = new Map<string, string[]>();
  for (const block of [VERBS, NOUNS, ADJECTIVES]) {
    for (const line of block.split('|')) {
      const [base, ...others] = line.trim().split(/\s+/);
      for (const other of others) {
        const bases = forms.get(other) ?? [];
        if (!bases.includes(base)) bases.push(base);
        forms.set(other, bases);
      }
    }
  }
  return forms;
}

let kept: Map<string, string[]> | null = null;

/** The dictionary forms an irregular form may belong to; empty for any other form. */
export function irregularBases(form: string): string[] {
  kept ??= table();
  return kept.get(form) ?? [];
}
