// test/methods.test.mjs — end-to-end checks of both methods on the samples.
// Downloads the embedding model on first run (~34 MB, cached afterwards).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const run = (...args) => JSON.parse(execFileSync('node', ['cli.mjs', '--json', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
const pairs = list => list.map(f => (f.words ? f.words : [f.a, f.b]).slice().sort().join('/'));

test('witness: graph reconciles "He" into John Smith and finds both contradictions', () => {
    const r = run('--sample', 'witness');
    const g = pairs(r.graph);
    assert.ok(g.includes('loud/quiet'), g.join(', '));
    assert.ok(g.includes('calm/nervous'), g.join(', '));
    assert.ok(g.includes('locked/open'), g.join(', '));
    assert.ok(r.graph.filter(f => f.a === 'calm' || f.b === 'calm').every(f => f.object === 'John Smith'));
});

test('story: graph finds cheap/expensive; claim alignment also finds spacious/cramped across objects', () => {
    const r = run('--sample', 'story');
    assert.deepEqual(pairs(r.graph), ['cheap/expensive']);
    const c = pairs(r.claims);
    assert.ok(c.includes('cheap/expensive') && c.includes('cramped/spacious'), c.join(', '));
});

test('zoo: every object in the poster example gets its contradiction', () => {
    const r = run('--sample', 'zoo');
    const byObject = new Map(r.graph.map(f => [pairs([f])[0], f.object]));
    for (const [pair, object] of [['cruel/gentle', 'Zoos'], ['cramped/spacious', 'lion enclosure'], ['clean/dirty', 'lion enclosure'],
        ['happy/happy', 'elephants'], ['healthy/sick', 'penguins'], ['cheap/expensive', 'Tickets'], ['loud/quiet', 'Zoos']]) {
        assert.equal(byObject.get(pair), object, pair + ' in ' + [...byObject].join(', '));
    }
});

test('weather: "it will be raining" attaches to today and opposes "dry"', () => {
    const r = run('--sample', 'weather');
    assert.ok(r.graph.some(f => f.object === 'Today' && pairs([f])[0] === 'dry/raining'));
});

test('negation: happy vs not happy is opposed; open vs not closed is not', () => {
    const r = run('John was happy at the party. He was not happy at all. The door is open. The door is not closed.');
    assert.deepEqual(pairs(r.graph), ['happy/happy']);
});

test('no contradiction in consistent text', () => {
    const r = run('The soup was hot. It was also very warm and fresh. The kitchen was clean and tidy.');
    assert.equal(r.graph.length, 0);
    assert.equal(r.claims.length, 0);
});
