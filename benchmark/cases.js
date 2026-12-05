// benchmark/cases.js — the Contradection benchmark, v1.
//
// 120 short passages in 10 categories. Each category has 6 contradictory
// passages and, for each, a control: the same passage with one sentence
// changed so nothing contradicts. Controls keep the opposed words wherever
// they can and move them to another object, so they are hard negatives.
//
// A passage is a list of sentences. `gold` lists the contradicting sentence
// pairs by index; controls have none. `w` is the opposed word pair, where the
// contradiction is lexical (used to split results by whether that pair is in
// training/pairs.js).
//
// Row: [category, sentences, gold pairs, the control's replacement sentences
// ({ index: sentence }), w]
'use strict';

const ROWS = [
    // Opposite adjectives on the same, explicitly repeated object.
    ['antonym', ['The waiter brought the soup at eight.', 'The soup was hot.', 'The soup was cold.'], [[1, 2]], { 2: 'The salad was cold.' }, ['hot', 'cold']],
    ['antonym', ['The new teacher is lenient with late homework.', 'Parents like her.', 'The new teacher is strict with late homework.'], [[0, 2]], { 2: 'The old headmaster was strict with late homework.' }, ['lenient', 'strict']],
    ['antonym', ['The river is shallow near the mill.', 'Children wade across it.', 'The river is deep near the mill.'], [[0, 2]], { 2: 'The lake is deep near the dam.' }, ['shallow', 'deep']],
    ['antonym', ['The footbridge is sturdy.', 'Hikers cross it every day.', 'The footbridge is rickety.'], [[0, 2]], { 2: 'The old ladder is rickety.' }, ['sturdy', 'rickety']],
    ['antonym', ['The market street was crowded on Sunday.', 'The market street was deserted on Sunday.'], [[0, 1]], { 1: 'The harbour road was deserted on Sunday.' }, ['crowded', 'deserted']],
    ['antonym', ['Our landlord is generous.', 'He fixed the roof last year.', 'Our landlord is stingy.'], [[0, 2]], { 2: 'The previous owner was stingy.' }, ['generous', 'stingy']],

    // The same predicate asserted and denied.
    ['negation', ['The back door is locked.', 'The back door is not locked.'], [[0, 1]], { 1: 'The side window is not locked.' }],
    ['negation', ['The printer on the second floor is working.', 'Nobody has complained.', 'The printer on the second floor is not working.'], [[0, 2]], { 2: 'The scanner on the third floor is not working.' }],
    ['negation', ['Maria is a vegetarian.', 'Maria is not a vegetarian.'], [[0, 1]], { 1: 'Her husband is not a vegetarian.' }],
    ['negation', ['The water in the bay is safe for swimming.', 'The water in the bay is not safe for swimming.'], [[0, 1]], { 1: 'The water in the canal is not safe for swimming.' }],
    ['negation', ['The museum was open on Monday.', 'We checked the sign twice.', 'The museum was not open on Monday.'], [[0, 2]], { 2: 'The library was not open on Monday.' }],
    ['negation', ['The patient is allergic to penicillin.', 'The patient is not allergic to penicillin.'], [[0, 1]], { 1: 'The patient is not allergic to latex.' }],

    // The object is carried by a pronoun.
    ['pronoun', ['The hotel sits on a hill above the town.', 'It is quiet at night.', 'It is noisy at night.'], [[1, 2]], { 2: 'The town is noisy at night.' }, ['quiet', 'noisy']],
    ['pronoun', ['Anna joined the team in spring.', 'She is patient with new players.', 'She is impatient with new players.'], [[1, 2]], { 2: 'The coach is impatient with new players.' }, ['patient', 'impatient']],
    ['pronoun', ['The lake freezes every winter.', 'It is safe to skate on.', 'It is dangerous to skate on.'], [[1, 2]], { 2: 'The river is dangerous to skate on.' }, ['safe', 'dangerous']],
    ['pronoun', ['My grandfather keeps bees.', 'He is healthy.', 'He is ill.'], [[1, 2]], { 2: 'His dog is ill.' }, ['healthy', 'ill']],
    ['pronoun', ['The committee met on Friday.', 'They were unanimous.', 'They were divided.'], [[1, 2]], { 2: 'The shareholders were divided.' }, ['unanimous', 'divided']],
    ['pronoun', ['The apartment is on the fourth floor.', 'It is bright in the morning.', 'It is dark in the morning.'], [[1, 2]], { 2: 'The stairwell is dark in the morning.' }, ['bright', 'dark']],

    // One side is reported speech.
    ['reported', ['The suspect was calm during the interview.', 'The officer said the suspect was agitated.'], [[0, 1]], { 1: 'The officer said the lawyer was agitated.' }, ['calm', 'agitated']],
    ['reported', ['The bakery was closed on Tuesday.', 'A customer said that the bakery was open on Tuesday.'], [[0, 1]], { 1: 'A customer said that the pharmacy was open on Tuesday.' }, ['closed', 'open']],
    ['reported', ['The concert hall was full.', 'The organiser admitted the concert hall was empty.'], [[0, 1]], { 1: 'The organiser admitted the car park was empty.' }, ['full', 'empty']],
    ['reported', ['The trail is easy.', 'The guide warned that the trail is difficult.'], [[0, 1]], { 1: 'The guide warned that the summit route is difficult.' }, ['easy', 'difficult']],
    ['reported', ['The package arrived early.', 'The courier insisted the package arrived late.'], [[0, 1]], { 1: 'The courier insisted the invoice arrived late.' }, ['early', 'late']],
    ['reported', ['The witness was sober.', 'The barman claimed the witness was drunk.'], [[0, 1]], { 1: 'The barman claimed the driver was drunk.' }, ['sober', 'drunk']],

    // Three unrelated sentences between the two sides.
    ['distance', ['The warehouse on Dock Street is empty.', 'Rain fell all morning.', 'Two trucks waited at the gate.', 'A foreman smoked by the fence.', 'The warehouse on Dock Street is full.'], [[0, 4]], { 4: 'The warehouse on Mill Lane is full.' }, ['empty', 'full']],
    ['distance', ['The bread at the corner shop is fresh.', 'The owner bakes before dawn.', 'His daughter runs the till.', 'They close at noon on Sundays.', 'The bread at the corner shop is stale.'], [[0, 4]], { 4: 'The fruit at the corner shop is stale.' }, ['fresh', 'stale']],
    ['distance', ['Our flight was early.', 'We had coffee at the gate.', 'The children watched the planes.', 'A storm passed to the north.', 'Our flight was late.'], [[0, 4]], { 4: 'Our luggage was late.' }, ['early', 'late']],
    ['distance', ['The mayor is popular.', 'The town has four thousand residents.', 'Its main industry is fishing.', 'The harbour was rebuilt in 2010.', 'The mayor is unpopular.'], [[0, 4]], { 4: 'The harbour tax is unpopular.' }, ['popular', 'unpopular']],
    ['distance', ['The exam was simple.', 'It lasted two hours.', 'Students sat in the main hall.', 'Calculators were allowed.', 'The exam was complicated.'], [[0, 4]], { 4: 'The marking scheme was complicated.' }, ['simple', 'complicated']],
    ['distance', ['The cellar is dry.', 'Wine is stored along the north wall.', 'The stairs are steep.', 'A single bulb lights the room.', 'The cellar is damp.'], [[0, 4]], { 4: 'The attic is damp.' }, ['dry', 'damp']],

    // The object is named with a different word the second time.
    ['paraphrase', ['The car was fast.', 'Mechanics praised the engine.', 'The vehicle was slow.'], [[0, 2]], { 2: 'The tow truck was slow.' }, ['fast', 'slow']],
    ['paraphrase', ['The doctor was polite to everyone.', 'The physician was rude to everyone.'], [[0, 1]], { 1: 'The receptionist was rude to everyone.' }, ['polite', 'rude']],
    ['paraphrase', ['The film was thrilling.', 'Critics agreed that the movie was boring.'], [[0, 1]], { 1: 'Critics agreed that the trailer was boring.' }, ['thrilling', 'boring']],
    ['paraphrase', ['The house is spacious.', 'The home is cramped.'], [[0, 1]], { 1: 'The garage is cramped.' }, ['spacious', 'cramped']],
    ['paraphrase', ['The kids were awake at midnight.', 'The children were asleep at midnight.'], [[0, 1]], { 1: 'The parents were asleep at midnight.' }, ['awake', 'asleep']],
    ['paraphrase', ['The road to the village is smooth.', 'The street to the village is bumpy.'], [[0, 1]], { 1: 'The track to the quarry is bumpy.' }, ['smooth', 'bumpy']],

    // Opposite events or actions.
    ['verb', ['The team won the final.', 'The team lost the final.'], [[0, 1]], { 1: 'The visitors lost the final.' }, ['won', 'lost']],
    ['verb', ['The board approved the merger.', 'The board rejected the merger.'], [[0, 1]], { 1: 'The board rejected the bonus plan.' }, ['approved', 'rejected']],
    ['verb', ['Prices rose in March.', 'Prices fell in March.'], [[0, 1]], { 1: 'Prices fell in April.' }, ['rose', 'fell']],
    ['verb', ['Helen accepted the job offer.', 'Helen declined the job offer.'], [[0, 1]], { 1: 'Helen declined the dinner invitation.' }, ['accepted', 'declined']],
    ['verb', ['The driver remembered the address.', 'The driver forgot the address.'], [[0, 1]], { 1: 'The driver forgot the keys.' }, ['remembered', 'forgot']],
    ['verb', ['The council increased the parking fees.', 'The council reduced the parking fees.'], [[0, 1]], { 1: 'The council reduced the library hours.' }, ['increased', 'reduced']],

    // Numbers, times and dates that cannot both hold.
    ['numeric', ['The village has three schools.', 'The village has five schools.'], [[0, 1]], { 1: 'The village has five churches.' }],
    ['numeric', ['The meeting started at nine.', 'The meeting started at eleven.'], [[0, 1]], { 1: 'The meeting ended at eleven.' }],
    ['numeric', ['Tom is forty years old.', 'Tom is twenty-five years old.'], [[0, 1]], { 1: 'His niece is twenty-five years old.' }],
    ['numeric', ['The tower is ninety metres tall.', 'The tower is sixty metres tall.'], [[0, 1]], { 1: 'The chimney is sixty metres tall.' }],
    ['numeric', ['Ingrid was born in 1980.', 'Ingrid was born in 1975.'], [[0, 1]], { 1: 'Her brother was born in 1975.' }],
    ['numeric', ['The ticket cost ten dollars.', 'The ticket cost thirty dollars.'], [[0, 1]], { 1: 'The meal cost thirty dollars.' }],

    // No opposed words: the clash needs knowledge of the world.
    ['world', ['Peter has never left Ohio.', 'Peter spent last summer in Paris.'], [[0, 1]], { 1: 'His cousin spent last summer in Paris.' }],
    ['world', ['The lake is frozen solid.', 'Children are swimming in the lake.'], [[0, 1]], { 1: 'Children are swimming in the indoor pool.' }],
    ['world', ['Lena is an only child.', 'Her brother drove her to school.'], [[0, 1]], { 1: 'Her neighbour drove her to school.' }],
    ['world', ['The shop sells only books.', 'I bought a bicycle at the shop.'], [[0, 1]], { 1: 'I bought a novel at the shop.' }],
    ['world', ['Mark is blind.', 'Mark read the street sign from across the road.'], [[0, 1]], { 1: 'Mark heard the siren from across the road.' }],
    ['world', ['The power was out all night.', 'The street lamps shone until dawn.'], [[0, 1]], { 1: 'The stars shone until dawn.' }],

    // Two contradictions in one passage.
    ['multi', ['The hotel room was clean.', 'The bed was soft.', 'Another guest said the room was dirty.', 'She also said the bed was hard.'], [[0, 2], [1, 3]], { 2: 'Another guest said the lobby was dirty.', 3: 'She also said the chairs were hard.' }, ['clean', 'dirty']],
    ['multi', ['The laptop is light.', 'Its battery is reliable.', 'The laptop is heavy.', 'Its battery is unreliable.'], [[0, 2], [1, 3]], { 2: 'The charger is heavy.', 3: 'Its cable is unreliable.' }, ['light', 'heavy']],
    ['multi', ['The beach was empty.', 'The water was warm.', 'Tourists said the beach was packed.', 'They said the water was freezing.'], [[0, 2], [1, 3]], { 2: 'Tourists said the promenade was packed.', 3: 'They said the wind was freezing.' }, ['empty', 'packed']],
    ['multi', ['The manager is friendly.', 'The office is tidy.', 'The manager is hostile.', 'The office is messy.'], [[0, 2], [1, 3]], { 2: 'The owner is hostile.', 3: 'The storeroom is messy.' }, ['friendly', 'hostile']],
    ['multi', ['The train was punctual.', 'The seats were comfortable.', 'The train was delayed.', 'The seats were uncomfortable.'], [[0, 2], [1, 3]], { 2: 'The connecting bus was delayed.', 3: 'The benches were uncomfortable.' }, ['punctual', 'delayed']],
    ['multi', ['The garden is sunny.', 'The soil is wet.', 'The garden is shady.', 'The soil is dry.'], [[0, 2], [1, 3]], { 2: 'The courtyard is shady.', 3: 'The gravel is dry.' }, ['sunny', 'shady']],
];

const CATEGORIES = {
    antonym: 'Opposite adjectives on the same, repeated object',
    negation: 'The same predicate asserted and denied',
    pronoun: 'The object is carried by a pronoun',
    reported: 'One side is reported speech',
    distance: 'Three unrelated sentences between the two sides',
    paraphrase: 'The object is named with a different word',
    verb: 'Opposite events or actions',
    numeric: 'Numbers, times and dates that cannot both hold',
    world: 'No opposed words; needs knowledge of the world',
    multi: 'Two contradictions in one passage',
};

const CASES = [];
const count = {};
for (const [cat, s, gold, swap, w] of ROWS) {
    const n = (count[cat] = (count[cat] || 0) + 1);
    CASES.push({ id: `${cat}-${n}`, category: cat, label: 'contradiction', sentences: s, gold, w: w || null });
    CASES.push({ id: `${cat}-${n}-control`, category: cat, label: 'consistent', sentences: s.map((x, i) => swap[i] || x), gold: [], w: w || null });
}

module.exports = { VERSION: '1.0', CATEGORIES, CASES };
