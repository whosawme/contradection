// test/lib.test.mjs — the library API (lib/index.js) and the single-file build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createDetector } = require('../lib/index.js');
const words = r => r.contradictions.map(c => [c.a, c.b].sort().join('/'));
const cx = await createDetector();

test('detect: finds the contradiction, names its object and sentences', async () => {
    const r = await cx.detect('The vault was locked when we checked. Later the guard said it was open the whole afternoon.');
    assert.equal(r.contradictory, true);
    const c = r.contradictions.find(x => x.method === 'graph');
    assert.deepEqual([c.object, c.a, c.b, c.sentenceIndex], ['vault', 'locked', 'open', [0, 1]]);
    assert.ok(c.score <= -0.4);
});

test('detect: a consistent text has none; methods can be chosen', async () => {
    const r = await cx.detect('The soup was hot. The bread was warm.');
    assert.equal(r.contradictory, false);
    const g = await cx.detect('The soup was hot. The soup was cold.', { methods: ['graph'] });
    assert.deepEqual(words(g), ['cold/hot']);
    assert.ok(g.contradictions.every(c => c.method === 'graph'));
});

test('detectAcross: reconciles an object across texts and reports which texts', async () => {
    const docs = [{ id: 'p1', text: 'The zoo is cruel to animals.' }, { id: 'p2', text: 'I visited last week. The zoo is gentle and kind.' }];
    const r = await cx.detectAcross(docs, { crossOnly: true });
    const c = r.contradictions.find(x => x.a === 'cruel' && x.b === 'gentle');
    assert.ok(c, JSON.stringify(r.contradictions));
    assert.deepEqual(c.docs, ['p1', 'p2']);
    const within = await cx.detectAcross(['The door is open. The door is closed.', 'Nothing else.'], { crossOnly: true });
    assert.equal(within.contradictions.length, 0);
});

test('standalone build gives the same answers', async () => {
    const s = await import('../standalone/contradection.mjs');
    const cy = await s.createDetector();
    const text = 'John was calm and quiet. The manager said that John was nervous and loud.';
    assert.deepEqual(words(await cy.detect(text)), words(await cx.detect(text)));
    assert.equal(s.VERSION, require('../package.json').version);
});

test('benchmark results cover every case', () => {
    const { CASES } = require('../benchmark/cases.js');
    const res = require('../benchmark/results.json');
    assert.equal(res.benchmark.passages, CASES.length);
    for (const s of res.systems) assert.equal(s.items.length, CASES.length, s.id);
    assert.deepEqual(res.cases.map(c => c.sentences), CASES.map(c => c.sentences), 'results.json is stale: npm run bench');
});
