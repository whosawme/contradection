// training/pairs.js — word pairs for fitting the opposition projection.
//
// ANTONYMS should land at cosine -1 in the projected space, SYNONYMS at +1.
// Unrelated pairs (target 0) are sampled from the union of the vocabulary at
// training time. Pairs are mostly adjectives and states, the kind of
// attribute the graph method attaches to an object, plus common verbs of
// state and event. Hand-written; extend freely and re-run training/train.mjs.
'use strict';

const ANTONYMS = `
hot cold|warm cool|freezing boiling|icy scorching|wet dry|damp dry|soaked parched|humid arid|raining sunny|rainy dry|stormy calm|cloudy clear|foggy clear
alive dead|living deceased|born died|survived perished|healthy sick|well ill|fit unwell|injured unhurt|wounded unharmed|sober drunk
open closed|open shut|unlocked locked|on off|switched on switched off|running stopped|working broken|connected disconnected|online offline|plugged in unplugged
happy sad|joyful miserable|cheerful gloomy|glad sorry|pleased annoyed|calm angry|relaxed tense|content dissatisfied|optimistic pessimistic|excited bored|brave afraid|confident insecure|proud ashamed|hopeful hopeless
fast slow|quick sluggish|rapid gradual|speeding crawling|early late|punctual delayed|before after|first last|beginning end|started finished|arrived departed|came went|entered exited
big small|large tiny|huge minute|giant miniature|tall short|long short|wide narrow|thick thin|deep shallow|high low|heavy light|fat thin|broad narrow|massive tiny
bright dark|light dark|sunlit shadowy|illuminated unlit|day night|daytime nighttime|dawn dusk|white black|colorful colorless|vivid dull
loud quiet|noisy silent|deafening hushed|loud silent|noisy peaceful
clean dirty|spotless filthy|tidy messy|neat untidy|pure contaminated|fresh rotten|fresh stale|new old|brand new ancient|modern old-fashioned|young old|youthful elderly|new used|recent outdated
safe dangerous|secure vulnerable|harmless harmful|protected exposed|careful reckless|cautious careless
rich poor|wealthy broke|affluent impoverished|expensive cheap|costly inexpensive|profitable unprofitable|gain loss|profit loss|paid unpaid|debt savings
strong weak|powerful powerless|sturdy fragile|tough delicate|solid flimsy|hard soft|rigid flexible|firm loose|tight loose|stiff limp
full empty|crowded deserted|packed empty|occupied vacant|busy idle|filled hollow|stocked depleted|loaded unloaded|complete incomplete|whole partial|entire fragmentary
true false|correct incorrect|right wrong|accurate inaccurate|real fake|genuine counterfeit|honest dishonest|truthful lying|sincere insincere|factual fictional|valid invalid|proven disproven|confirmed denied|fact myth
good bad|excellent terrible|great awful|positive negative|beneficial harmful|superior inferior|best worst|better worse|nice nasty|pleasant unpleasant|kind cruel|generous stingy|friendly hostile|polite rude|gentle harsh
easy difficult|simple complex|easy hard|effortless strenuous|clear confusing|obvious obscure
present absent|here away|attending missing|visible invisible|visible hidden|shown concealed|found lost|appear disappear|exists nonexistent
win lose|won lost|victory defeat|victorious defeated|winning losing|success failure|succeeded failed|pass fail|passed failed|achieved missed|accepted rejected|approved denied|allowed forbidden|permitted prohibited|legal illegal|lawful unlawful|guilty innocent|convicted acquitted
love hate|like dislike|adore despise|admire scorn|trust distrust|friend enemy|ally rival|together apart|married divorced|married single|engaged single|united divided|joined separated|attached detached
awake asleep|conscious unconscious|alert drowsy|active passive|active inactive|energetic exhausted|rested tired|lively lifeless
inside outside|indoors outdoors|interior exterior|inner outer|internal external|upstairs downstairs|above below|over under|top bottom|front back|left right|north south|east west|near far|close distant|here there
increase decrease|rise fall|grow shrink|expand contract|gain lose|raise lower|up down|ascending descending|more less|many few|plenty scarce|abundant scarce|maximum minimum|most least|add remove|include exclude
always never|often rarely|frequently seldom|constant intermittent|permanent temporary|forever briefly|everyone nobody|everything nothing|all none|every no|some none
accept reject|agree disagree|approve disapprove|support oppose|confirm deny|admit deny|yes no|for against|pro anti|include exclude|remember forget|believe doubt
sweet bitter|sweet sour|delicious disgusting|tasty bland|hungry full|thirsty quenched|raw cooked|ripe unripe|frozen thawed|melted solid
smooth rough|soft coarse|sharp blunt|shiny dull|polished scratched|straight crooked|flat bumpy|even uneven
quiet talkative|shy outgoing|introverted extroverted|humble arrogant|modest boastful|patient impatient|lazy hardworking|diligent negligent|organized disorganized|careful careless
male female|man woman|boy girl|husband wife|father mother|king queen
public private|open secret|known unknown|famous obscure|popular unpopular|common rare|usual unusual|normal abnormal|ordinary extraordinary|typical atypical|familiar strange
urban rural|city countryside|local foreign|domestic international|native foreign|modern primitive|digital analog|manual automatic|natural artificial|organic synthetic
moving still|moving stationary|mobile immobile|travelling staying|leaving staying|went stayed|walk stand|run stop|go stop|start stop|begin end|continue quit|attack defend|push pull|give take|buy sell|lend borrow|send receive|teach learn|ask answer|question answer|win draw
sane insane|rational irrational|logical illogical|sensible absurd|wise foolish|smart stupid|intelligent dumb|clever silly|educated ignorant|experienced inexperienced|expert novice|skilled unskilled|competent incompetent|qualified unqualified
cheap pricey|free paid|included excluded|optional mandatory|voluntary compulsory|required optional|necessary unnecessary|important trivial|relevant irrelevant|useful useless|helpful unhelpful|valuable worthless
excellent terrible|superb dreadful|wonderful horrible|fantastic awful|outstanding poor|brilliant mediocre|impressive disappointing|perfect flawed|flawless defective|reliable unreliable|trustworthy untrustworthy|durable flimsy|quality shoddy
spacious cramped|roomy tight|large cramped|airy stuffy|open enclosed|vast confined|crowded spacious|sparse dense|tidy cluttered
calm nervous|relaxed anxious|composed agitated|steady shaky|peaceful restless|serene frantic|confident nervous|cool flustered|patient restless|quiet loud|silent loud|quiet noisy|whispering shouting
light heavy|lightweight heavy|portable bulky|slim bulky|compact bulky|thin bulky|nimble clumsy|agile clumsy|graceful awkward
locked unlocked|sealed open|fastened unfastened|guarded unguarded|secured unsecured|closed opened|shut opened
alone together|alone accompanied|solitary social|isolated connected|lonely sociable|single paired
cheap costly|affordable pricey|bargain overpriced|cheap luxurious|modest lavish|plain fancy|simple elaborate
early late|ahead behind|on time late|premature overdue|sooner later|morning evening
quickly slowly|loudly quietly|happily sadly|easily hardly|carefully carelessly|eagerly reluctantly|gladly reluctantly
present past|future past|ancient modern|temporary lasting|fleeting enduring|sudden gradual
sick healthy|feverish well|tired energetic|weak robust|pale rosy|thin plump|hungry satisfied|sleepy alert
loyal disloyal|faithful unfaithful|honest deceitful|kind mean|warm cold|friendly unfriendly|welcoming hostile|helpful obstructive
noisy quiet|bustling sleepy|lively dull|exciting boring|interesting boring|fun tedious|thrilling dull
pregnant not pregnant|vegetarian carnivore|employed unemployed|hired fired|retired working|student graduate|rich bankrupt|alone accompanied|single couple|together alone
`;

const SYNONYMS = `
hot scorching|hot boiling|cold freezing|cold icy|cold chilly|warm hot|cool chilly|wet damp|wet soaked|wet soggy|dry arid|dry parched|raining pouring|rainy wet|sunny bright|sunny clear|stormy windy
alive living|dead deceased|dead lifeless|healthy well|sick ill|sick unwell|injured hurt|injured wounded|drunk intoxicated|tired exhausted|tired weary|sleepy drowsy|asleep sleeping|awake alert
open unlocked|closed shut|closed locked|broken damaged|broken faulty|working functional|on running|off stopped|empty vacant|full packed|full crowded|busy occupied
happy joyful|happy cheerful|happy glad|sad unhappy|sad miserable|sad gloomy|angry furious|angry mad|calm peaceful|calm relaxed|afraid scared|afraid frightened|brave courageous|proud pleased|bored uninterested|excited thrilled
fast quick|fast rapid|fast speedy|slow sluggish|slow gradual|early premature|late delayed|late tardy|first initial|last final|start begin|finish end|finished complete|arrived came|left departed
big large|big huge|big enormous|huge enormous|huge massive|large giant|small little|small tiny|tiny minute|tall high|short brief|long lengthy|wide broad|thin slim|thin skinny|fat overweight|heavy weighty|light weightless
bright shiny|bright luminous|dark dim|dark gloomy|dark black|light pale|loud noisy|loud deafening|quiet silent|quiet hushed|silent mute
clean spotless|clean tidy|dirty filthy|dirty muddy|messy untidy|new fresh|new modern|old ancient|old aged|old elderly|young youthful|rotten spoiled|stale old
safe secure|safe protected|dangerous risky|dangerous hazardous|dangerous unsafe|harmful damaging|careful cautious|reckless careless
rich wealthy|rich affluent|poor broke|poor impoverished|expensive costly|expensive pricey|cheap inexpensive|cheap affordable|free complimentary
strong powerful|strong sturdy|weak feeble|weak frail|fragile delicate|hard firm|hard solid|soft tender|tight snug|loose slack
true correct|true accurate|true factual|false untrue|false incorrect|false wrong|right correct|wrong incorrect|real genuine|fake counterfeit|fake false|honest truthful|lying dishonest|valid legitimate
good fine|good great|good excellent|great excellent|bad poor|bad awful|bad terrible|terrible awful|nice pleasant|kind gentle|kind generous|cruel harsh|friendly kind|rude impolite|hostile aggressive
easy simple|easy effortless|difficult hard|difficult tough|complex complicated|clear obvious|confusing unclear
present attending|absent missing|absent away|missing lost|lost gone|hidden concealed|visible apparent|found discovered|appear emerge|disappear vanish
win triumph|won succeeded|lose fail|lost failed|victory triumph|defeat loss|success achievement|failure flop|accepted approved|rejected refused|denied refused|allowed permitted|forbidden prohibited|legal lawful|illegal unlawful|guilty culpable|innocent blameless
love adore|like enjoy|hate despise|hate loathe|friend ally|enemy foe|married wed|divorced separated|single unmarried|together united|apart separated
inside indoors|outside outdoors|above over|below under|top peak|bottom base|near close|far distant|near nearby
increase rise|increase grow|decrease fall|decrease drop|decrease shrink|rise climb|fall drop|grow expand|more additional|less fewer|many numerous|few scarce|abundant plentiful|maximum highest|minimum lowest
always constantly|always forever|never not ever|often frequently|rarely seldom|everyone everybody|nothing nil|all every|none no
agree concur|disagree differ|confirm verify|deny refute|support back|oppose resist|accept agree|yes affirmative|no negative|believe trust|doubt question|forget overlook|remember recall
sweet sugary|bitter sour|delicious tasty|delicious yummy|disgusting revolting|bland tasteless|hungry starving|raw uncooked|cooked prepared|ripe mature|frozen iced|melted liquid
smooth even|rough coarse|sharp keen|blunt dull|shiny glossy|straight direct|crooked bent
shy timid|outgoing sociable|humble modest|arrogant conceited|patient tolerant|lazy idle|hardworking diligent|organized orderly|messy disorganized
public open|private secret|private confidential|known familiar|unknown mysterious|famous renowned|famous well-known|popular liked|common usual|common ordinary|rare unusual|normal typical|strange odd|strange weird
urban metropolitan|rural countryside|local regional|foreign overseas|natural organic|artificial synthetic|manual handmade|automatic automated
moving mobile|still stationary|still motionless|stay remain|leave go|walk stroll|run sprint|stop halt|start commence|end conclude|buy purchase|sell vend|give donate|take grab|ask inquire|answer reply
smart intelligent|smart clever|stupid dumb|stupid foolish|wise sensible|silly foolish|absurd ridiculous|expert specialist|skilled competent|competent capable
important significant|important crucial|trivial minor|useful helpful|useless worthless|necessary required|mandatory compulsory|optional voluntary|relevant pertinent
excellent superb|excellent outstanding|terrible dreadful|terrible horrible|awful dreadful|great superb|reliable dependable|durable sturdy|flimsy fragile
spacious roomy|spacious large|cramped tight|cramped confined|crowded packed|vast huge
calm composed|calm serene|nervous anxious|nervous jittery|anxious worried|relaxed easygoing|quiet hushed|loud noisy
light lightweight|light portable|heavy bulky|heavy hefty|slim thin|clumsy awkward
locked sealed|locked secured|open unlocked|alone solitary|alone isolated|lonely isolated
cheap affordable|expensive overpriced|expensive luxurious|fancy elaborate|plain simple
early ahead|late behind|late overdue|quickly rapidly|slowly gradually|happily gladly
tired fatigued|energetic lively|healthy robust|hungry famished|kind warm|friendly welcoming|boring dull|boring tedious|exciting thrilling|interesting fascinating
employed working|unemployed jobless|fired dismissed|retired pensioned|alone solitary|alone lonely
`;

function parse(block) {
    return block.split(/[|\n]/).map(s => s.trim()).filter(Boolean).map(s => {
        // A pair is "a b" where either side may be multiword; the split point
        // is marked by the longest known multiword phrase, else the middle space.
        const parts = s.split(' ');
        if (parts.length === 2) return parts;
        const MULTI = ['switched on', 'switched off', 'plugged in', 'brand new', 'not pregnant', 'not ever', 'on time'];
        for (const m of MULTI) {
            if (s.startsWith(m + ' ')) return [m, s.slice(m.length + 1)];
            if (s.endsWith(' ' + m)) return [s.slice(0, s.length - m.length - 1), m];
        }
        throw new Error('ambiguous pair: ' + s);
    });
}

const antonyms = parse(ANTONYMS), synonyms = parse(SYNONYMS);
module.exports = { antonyms, synonyms };
