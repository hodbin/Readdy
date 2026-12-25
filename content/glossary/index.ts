// One folder per explanation language, one file per text. Metro needs static
// imports, so every file is listed here by hand; a unit test fails if a JSON
// file in these folders is missing from the list.
import trATownOnTheMove from './tr/a-town-on-the-move.json';
import trAForestOnTheSand from './tr/a-forest-on-the-sand.json';
import trTheLastBusHome from './tr/the-last-bus-home.json';
import trTheMapOfQuietPlaces from './tr/the-map-of-quiet-places.json';
import trThePianoUpstairs from './tr/the-piano-upstairs.json';
import trTheRepairCafe from './tr/the-repair-cafe.json';
import trTheSeedThatSlept from './tr/the-seed-that-slept.json';
import trTheSlowestDrop from './tr/the-slowest-drop.json';
import trTheSummerTheyCouldNotStopDancing from './tr/the-summer-they-could-not-stop-dancing.json';
import trTheWrongSuitcase from './tr/the-wrong-suitcase.json';
import trTheWindmillFromTheScrapyard from './tr/the-windmill-from-the-scrapyard.json';
import trTheValleyUnderTheAtlantic from './tr/the-valley-under-the-atlantic.json';
import trTheMapInTheHead from './tr/the-map-in-the-head.json';
import trWhyWeForgetNewWords from './tr/why-we-forget-new-words.json';
import trTheEmptyWall from './tr/the-empty-wall.json';
import trTheSmellOnTheirHands from './tr/the-smell-on-their-hands.json';
import trTheSmellThatMovedParliament from './tr/the-smell-that-moved-parliament.json';
import trTheBridgeThatWalkedBack from './tr/the-bridge-that-walked-back.json';
import trTheBoxThatShrankTheWorld from './tr/the-box-that-shrank-the-world.json';
import trTheYearTheSummerStayedAway from './tr/the-year-the-summer-stayed-away.json';
import trTheDayOfTwoNoons from './tr/the-day-of-two-noons.json';
import trTheLibraryOnACamel from './tr/the-library-on-a-camel.json';
import trTheLettersUnderYourFingers from './tr/the-letters-under-your-fingers.json';
import trTheDayTheSunReachedTheWires from './tr/the-day-the-sun-reached-the-wires.json';
import trTheFlowerThatNeverRuinedHolland from './tr/the-flower-that-never-ruined-holland.json';
import trTheShipThatKeptItsCrew from './tr/the-ship-that-kept-its-crew.json';
import trTheManTheTextbooksMade from './tr/the-man-the-textbooks-made.json';
import trTheMachineFromTheSeaFloor from './tr/the-machine-from-the-sea-floor.json';
import trWaterForAMillionPeople from './tr/water-for-a-million-people.json';
import trWhenALanguageFallsSilent from './tr/when-a-language-falls-silent.json';
import trWhenTheGroundMoves from './tr/when-the-ground-moves.json';
import trTheMedicinesThatStopWorking from './tr/the-medicines-that-stop-working.json';
import trWhyCitiesAreHotter from './tr/why-cities-are-hotter.json';
import trWhyWeSleep from './tr/why-we-sleep.json';
import trTheDanceOfTheBees from './tr/the-dance-of-the-bees.json';
import trTheLinesOnEveryPacket from './tr/the-lines-on-every-packet.json';

import trTheHappyPrince from './tr/the-happy-prince.json';
import trTheNightingaleAndTheRose from './tr/the-nightingale-and-the-rose.json';
import trTheSelfishGiant from './tr/the-selfish-giant.json';
import trTheDevotedFriend from './tr/the-devoted-friend.json';
import trTheRemarkableRocket from './tr/the-remarkable-rocket.json';
import trAScandalInBohemia from './tr/a-scandal-in-bohemia.json';
import trTheRedHeadedLeague from './tr/the-red-headed-league.json';
import trACaseOfIdentity from './tr/a-case-of-identity.json';
import trTheBoscombeValleyMystery from './tr/the-boscombe-valley-mystery.json';
import trTheFiveOrangePips from './tr/the-five-orange-pips.json';
import trTheManWithTheTwistedLip from './tr/the-man-with-the-twisted-lip.json';
import trTheAdventureOfTheBlueCarbuncle from './tr/the-adventure-of-the-blue-carbuncle.json';
import trTheAdventureOfTheSpeckledBand from './tr/the-adventure-of-the-speckled-band.json';
import trTheAdventureOfTheEngineersThumb from './tr/the-adventure-of-the-engineers-thumb.json';
import trTheAdventureOfTheNobleBachelor from './tr/the-adventure-of-the-noble-bachelor.json';
import trTheAdventureOfTheBerylCoronet from './tr/the-adventure-of-the-beryl-coronet.json';
import trTheAdventureOfTheCopperBeeches from './tr/the-adventure-of-the-copper-beeches.json';
export const GLOSSARY_FILES: Record<string, unknown[]> = {
  tr: [
    trATownOnTheMove,
    trTheLastBusHome,
    trTheRepairCafe,
    trWhyWeForgetNewWords,
    trTheMapOfQuietPlaces,
    trAForestOnTheSand,
    trTheSlowestDrop,
    trTheWrongSuitcase,
    trThePianoUpstairs,
    trTheWindmillFromTheScrapyard,
    trTheValleyUnderTheAtlantic,
    trTheEmptyWall,
    trTheMapInTheHead,
    trTheSeedThatSlept,
    trTheSmellOnTheirHands,
    trTheSummerTheyCouldNotStopDancing,
    trTheSmellThatMovedParliament,
    trTheBridgeThatWalkedBack,
    trTheBoxThatShrankTheWorld,
    trTheYearTheSummerStayedAway,
    trTheDayOfTwoNoons,
    trTheLibraryOnACamel,
    trTheLettersUnderYourFingers,
    trTheDayTheSunReachedTheWires,
    trTheFlowerThatNeverRuinedHolland,
    trTheShipThatKeptItsCrew,
    trTheManTheTextbooksMade,
    trTheMachineFromTheSeaFloor,
    trWaterForAMillionPeople,
    trWhenALanguageFallsSilent,
    trWhenTheGroundMoves,
    trTheMedicinesThatStopWorking,
    trWhyCitiesAreHotter,
    trWhyWeSleep,
    trTheDanceOfTheBees,
    trTheLinesOnEveryPacket,
    trTheHappyPrince,
    trTheNightingaleAndTheRose,
    trTheSelfishGiant,
    trTheDevotedFriend,
    trTheRemarkableRocket,
    trAScandalInBohemia,
    trTheRedHeadedLeague,
    trACaseOfIdentity,
    trTheBoscombeValleyMystery,
    trTheFiveOrangePips,
    trTheManWithTheTwistedLip,
    trTheAdventureOfTheBlueCarbuncle,
    trTheAdventureOfTheSpeckledBand,
    trTheAdventureOfTheEngineersThumb,
    trTheAdventureOfTheNobleBachelor,
    trTheAdventureOfTheBerylCoronet,
    trTheAdventureOfTheCopperBeeches,
  ],
};
