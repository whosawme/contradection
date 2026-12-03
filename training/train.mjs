// training/train.mjs — fit the opposition projection.
//
//   node training/train.mjs            train, evaluate on held-out pairs, write
//                                      src/opposition-weights.js
//
// The embedding model is frozen (all-MiniLM-L6-v2, 384-d, mean-pooled and
// normalised). On top of it we fit a linear map W (384 -> D) so that cosine in
// the projected space is -1 for antonyms, +1 for synonyms and 0 for unrelated
// words. Raw sentence embeddings put antonyms close together (hot/cold 0.52);
// the projection is what turns "opposite meaning" into a negative cosine.
// One pair in five is held out for evaluation, split by pair id.
import { createRequire } from 'module';
import { writeFileSync } from 'fs';
import { pipeline } from '@huggingface/transformers';

const require = createRequire(import.meta.url);
const { antonyms, synonyms } = require('./pairs.js');
const env = process.env;
const D = +(env.D || 16), EPOCHS = +(env.EPOCHS || 150), LR = +(env.LR || 0.01), L2 = +(env.L2 || 0), SEED = 7;

function mulberry32(a) {
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rng = mulberry32(SEED);
const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

const MODEL = env.MODEL || 'Xenova/bge-small-en-v1.5', DTYPE = env.DTYPE || 'q8';
const REL = +(env.REL || 0.55), FULL = env.FULL === '1';
const extractor = await pipeline('feature-extraction', MODEL, { dtype: DTYPE });
const vocab = [...new Set([...antonyms, ...synonyms].flat())];
const E = new Map();
for (let i = 0; i < vocab.length; i += 64) {
    const batch = vocab.slice(i, i + 64);
    const out = await extractor(batch, { pooling: 'mean', normalize: true });
    const dim = out.dims[1];
    batch.forEach((w, j) => E.set(w, Array.from(out.data.slice(j * dim, (j + 1) * dim))));
}
const DIM = E.get(vocab[0]).length;

const tag = (pairs, t) => pairs.map(([a, b]) => ({ a, b, t, test: hash(a + '|' + b) % 5 === 0 }));
const all = [...tag(antonyms, -1), ...tag(synonyms, 1)];
// FULL=1 trains the shipped weights on every pair; the held-out numbers come
// from a FULL=0 run with the same settings (recorded in README.MD).
const train = FULL ? all : all.filter(p => !p.test), test = all.filter(p => p.test);

// Unrelated pairs: random words that are not listed together anywhere.
const linked = new Set(all.flatMap(p => [p.a + '|' + p.b, p.b + '|' + p.a]));
function randomPairs(n, words) {
    const out = [];
    while (out.length < n) {
        const a = words[Math.floor(rng() * words.length)], b = words[Math.floor(rng() * words.length)];
        if (a !== b && !linked.has(a + '|' + b)) out.push({ a, b, t: 0 });
    }
    return out;
}
const trainWords = [...new Set(train.flatMap(p => [p.a, p.b]))];
const testUnrelated = randomPairs(200, vocab);

// W is D x DIM, initialised near a random orthogonal-ish projection.
let W = Array.from({ length: D }, () => Array.from({ length: DIM }, () => (rng() * 2 - 1) * Math.sqrt(3 / DIM)));
const proj = x => W.map(r => { let s = 0; for (let i = 0; i < DIM; i++) s += r[i] * x[i]; return s; });
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const pcos = (a, b) => {
    if (!E.has(a) || !E.has(b)) return 0; const pa = proj(E.get(a)), pb = proj(E.get(b)); return dot(pa, pb) / (Math.sqrt(dot(pa, pa) * dot(pb, pb)) || 1); };

const m = W.map(r => r.map(() => 0)), v = W.map(r => r.map(() => 0));
for (let ep = 1; ep <= EPOCHS; ep++) {
    const batch = train.concat(randomPairs(Math.round(train.length * 0.6), trainWords));
    const G = W.map(r => r.map(() => 0));
    let loss = 0;
    for (const p of batch) {
        const x = E.get(p.a), y = E.get(p.b), u = proj(x), w = proj(y);
        const nu = Math.sqrt(dot(u, u)) || 1, nw = Math.sqrt(dot(w, w)) || 1, c = dot(u, w) / (nu * nw);
        const weight = p.t === 0 ? 0.5 : 1, e = c - p.t;
        loss += weight * e * e;
        // d c / d u = w/(nu nw) - c u / nu^2 ; same for w. Chain into W via x, y.
        const g = 2 * weight * e;
        for (let k = 0; k < D; k++) {
            const gu = g * (w[k] / (nu * nw) - c * u[k] / (nu * nu));
            const gw = g * (u[k] / (nu * nw) - c * w[k] / (nw * nw));
            const Gk = G[k];
            for (let i = 0; i < DIM; i++) Gk[i] += gu * x[i] + gw * y[i];
        }
    }
    const t = ep;
    for (let k = 0; k < D; k++) for (let i = 0; i < DIM; i++) {
        const gr = G[k][i] / batch.length + L2 * W[k][i];
        m[k][i] = 0.9 * m[k][i] + 0.1 * gr;
        v[k][i] = 0.999 * v[k][i] + 0.001 * gr * gr;
        W[k][i] -= LR * (m[k][i] / (1 - 0.9 ** t)) / (Math.sqrt(v[k][i] / (1 - 0.999 ** t)) + 1e-8);
    }
    if (ep % 50 === 0) console.log(`epoch ${ep}  loss ${(loss / batch.length).toFixed(4)}`);
}

// ---- evaluation on held-out pairs -----------------------------------------
function report(name, pairs) {
    const c = pairs.map(p => pcos(p.a, p.b)).sort((a, b) => a - b);
    const q = f => c[Math.min(c.length - 1, Math.floor(f * c.length))].toFixed(2);
    console.log(`${name.padEnd(18)} n=${String(c.length).padStart(3)}  p10 ${q(0.1)}  median ${q(0.5)}  p90 ${q(0.9)}`);
    return c;
}
console.log('\nheld-out projected cosine');
const ta = report('antonyms', test.filter(p => p.t === -1));
const ts = report('synonyms', test.filter(p => p.t === 1));
const tu = report('unrelated', testUnrelated);
const others = ts.concat(tu);
let auc = 0;
for (const a of ta) for (const o of others) auc += a < o ? 1 : a === o ? 0.5 : 0;
auc /= ta.length * others.length;
console.log(`AUC antonym vs rest ${auc.toFixed(3)}`);
// Gated: a pair only counts as opposed when the raw embeddings say the two
// attributes are about the same thing. Ungated pairs score +1 (never flagged).
const gated = p => (dot(E.get(p.a), E.get(p.b)) >= REL ? pcos(p.a, p.b) : 1);
const gA = test.filter(p => p.t === -1).map(gated), gO = test.filter(p => p.t === 1).map(gated).concat(testUnrelated.map(gated));
let gauc = 0; for (const a of gA) for (const o of gO) gauc += a < o ? 1 : a === o ? 0.5 : 0; gauc /= gA.length * gO.length;
console.log(`GATED (raw >= ${REL}) AUC ${gauc.toFixed(3)}`);
for (const th of [-0.2, -0.3, -0.4, -0.5]) {
    const synF = test.filter(p => p.t === 1).map(gated).filter(x => x < th).length / test.filter(p => p.t === 1).length;
    const unF = testUnrelated.map(gated).filter(x => x < th).length / testUnrelated.length;
    console.log(`  gated ${th}: antonyms ${(gA.filter(x => x < th).length / gA.length * 100).toFixed(0)}%  synonyms ${(synF * 100).toFixed(0)}%  unrelated ${(unF * 100).toFixed(0)}%`);
}
for (const th of [-0.2, -0.3, -0.4, -0.5]) {
    const rec = ta.filter(x => x < th).length / ta.length, fp = others.filter(x => x < th).length / others.length;
    console.log(`threshold ${th}: antonyms caught ${(rec * 100).toFixed(0)}%, others flagged ${(fp * 100).toFixed(0)}%`);
}
const probes = [['hot', 'cold'], ['raining', 'dry'], ['freezing', 'boiling'], ['alive', 'dead'], ['open', 'shut'], ['hot', 'warm'], ['red', 'blue'], ['tall', 'big'], ['hot', 'tired'], ['delicious', 'late']];
for (const [a, b] of probes) {
    for (const w of [a, b]) if (!E.has(w)) E.set(w, Array.from((await extractor(w, { pooling: 'mean', normalize: true })).data));
    console.log(`  ${(a + '/' + b).padEnd(18)} raw ${dot(E.get(a), E.get(b)).toFixed(2)}  projected ${pcos(a, b).toFixed(2)}`);
}

const round = x => Math.round(x * 1e4) / 1e4;
const header = `// src/opposition-weights.js — generated by training/train.mjs; do not edit.
// Linear projection ${DIM} -> ${D} over ${MODEL} (${DTYPE}) embeddings, trained on
// ${FULL ? 'all' : 'four fifths of the'} ${antonyms.length} antonym and ${synonyms.length} synonym pairs in training/pairs.js.
`;
if (env.WRITE !== '0') writeFileSync(new URL('../src/opposition-weights.js', import.meta.url),
    header + `(function (root) {\n    const W = ${JSON.stringify({ model: MODEL, dtype: DTYPE, pooling: 'mean', dim: DIM, out: D, gate: 0.55, threshold: -0.4, W: W.map(r => r.map(round)) })};\n    if (typeof module === 'object' && module.exports) module.exports = W;\n    else root.OPPOSITION_WEIGHTS = W;\n}(typeof self !== 'undefined' ? self : this));\n`);
console.log('\nwrote src/opposition-weights.js');
