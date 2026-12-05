#!/usr/bin/env node
// benchmark/run.mjs — score contradiction detectors on benchmark/cases.js and
// write benchmark/results.json.
//
//   npm run bench               all systems
//   npm run bench -- --no-nli   skip the NLI baseline (a ~90 MB download)
//
// Systems
//   contradection   both methods at their default settings (lib/index.js)
//   graph           method 1 only
//   claims          method 2 only
//   no-projection   both methods with the learned opposition projection
//                   replaced by the identity: what plain embedding cosine
//                   can do (only negation can score as opposed)
//   nli             reference baseline: an NLI cross-encoder run on every
//                   ordered sentence pair; a pair is flagged when
//                   P(contradiction) >= 0.5 in either direction
//
// Measures
//   passage  is the passage flagged at all? precision / recall / F1 / accuracy
//   pair     flagged sentence pairs against the gold pairs: precision /
//            recall / F1 (a flag inside one sentence counts as a false positive)
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { CASES, CATEGORIES, VERSION } = require('./cases.js');
const { createDetector, DEFAULTS, MODEL } = require('../lib/index.js');
const W = require('../src/opposition-weights.js');
const { antonyms } = require('../training/pairs.js');
const pkg = require('../package.json');
const NLI_MODEL = 'Xenova/nli-deberta-v3-xsmall';

const text = c => c.sentences.join(' ');
const pairKey = (i, j) => (i < j ? i + '-' + j : j + '-' + i);
const fromDetection = r => [...new Set(r.contradictions.map(x => pairKey(...x.sentenceIndex)))];

const systems = [];
const nlp = require('compromise');
const { pipeline, AutoTokenizer, AutoModelForSequenceClassification } = await import('@huggingface/transformers');
const cx = await createDetector({ nlp, pipeline });
// The benchmark states sentence boundaries; check the detector sees the same ones.
for (const c of CASES) {
    const r = await cx.detect(text(c));
    if (r.stats.sentences !== c.sentences.length) throw new Error(`${c.id}: split into ${r.stats.sentences} sentences, expected ${c.sentences.length}`);
}
// Each system gets its own detector, so none is timed on another's cached embeddings.
const fresh = weights => createDetector({ nlp, pipeline, weights });
const identity = Array.from({ length: W.dim }, (_, k) => { const r = new Float32Array(W.dim); r[k] = 1; return r; });
const det = (methods, weights) => async () => { const d = await fresh(weights); return async c => fromDetection(await d.detect(text(c), { methods })); };
systems.push({ id: 'contradection', name: 'Contradection (graph + claims)', note: `opposition cosine over ${MODEL.id} (${MODEL.dtype}), default settings`, make: det(['graph', 'claims']) });
systems.push({ id: 'graph', name: 'Graph method only', note: 'object:attribute graph', make: det(['graph']) });
systems.push({ id: 'claims', name: 'Claims method only', note: 'claim alignment', make: det(['claims']) });
systems.push({ id: 'no-projection', name: 'Ablation: no opposition projection', note: 'same pipeline on plain embedding cosine', make: det(['graph', 'claims'], Object.assign({}, W, { W: identity })) });

if (!process.argv.includes('--no-nli')) {
    const tok = await AutoTokenizer.from_pretrained(NLI_MODEL);
    const model = await AutoModelForSequenceClassification.from_pretrained(NLI_MODEL, { dtype: 'q8' });
    const label = Object.entries(model.config.id2label).find(([, v]) => /contradiction/i.test(v));
    if (!label) throw new Error('NLI model has no contradiction label');
    const ci = +label[0];
    systems.push({
        id: 'nli', name: 'NLI cross-encoder (reference)', note: `${NLI_MODEL} (q8) on every sentence pair, both directions, P(contradiction) >= 0.5`,
        make: async () => async c => {
            const a = [], b = [], idx = [];
            c.sentences.forEach((x, i) => c.sentences.forEach((y, j) => { if (i !== j) { a.push(x); b.push(y); idx.push([i, j]); } }));
            const { logits } = await model(tok(a, { text_pair: b, padding: true, truncation: true }));
            const n = logits.dims[1], out = new Set();
            idx.forEach(([i, j], r) => {
                const row = Array.from(logits.data.slice(r * n, (r + 1) * n)), m = Math.max(...row);
                const e = row.map(v => Math.exp(v - m)), p = e[ci] / e.reduce((s, v) => s + v, 0);
                if (p >= 0.5) out.add(pairKey(i, j));
            });
            return [...out];
        },
    });
}

const prf = (tp, fp, fn) => {
    const p = tp + fp ? tp / (tp + fp) : 0, r = tp + fn ? tp / (tp + fn) : 0;
    return { precision: p, recall: r, f1: p + r ? 2 * p * r / (p + r) : 0, tp, fp, fn };
};
const seenPairs = new Set(antonyms.map(([a, b]) => [a, b].sort().join('|')));
const isSeen = c => (c.w ? seenPairs.has(c.w.slice().sort().join('|')) : null);

const results = [];
for (const sys of systems) {
    const run = await sys.make();
    await run({ sentences: ['The kettle is new.', 'A bird sat on the wall.'] });   // load and warm the model
    const t0 = performance.now();
    const items = [];
    for (const c of CASES) items.push({ id: c.id, flagged: await run(c) });
    const ms = (performance.now() - t0) / CASES.length;

    const score = list => {
        let ptp = 0, pfp = 0, pfn = 0, tn = 0, tp = 0, fp = 0, fn = 0;
        for (const c of list) {
            const got = items.find(x => x.id === c.id).flagged, gold = c.gold.map(g => pairKey(...g));
            if (gold.length) (got.length ? ptp++ : pfn++); else (got.length ? pfp++ : tn++);
            for (const g of gold) (got.includes(g) ? tp++ : fn++);
            fp += got.filter(g => !gold.includes(g)).length;
        }
        return { passage: Object.assign(prf(ptp, pfp, pfn), { tn, accuracy: (ptp + tn) / list.length }), pair: prf(tp, fp, fn) };
    };
    const byCategory = {};
    for (const cat of Object.keys(CATEGORIES)) {
        const s = score(CASES.filter(c => c.category === cat)).passage;
        byCategory[cat] = { detected: s.tp, contradictory: s.tp + s.fn, falseAlarms: s.fp, controls: s.fp + s.tn };
    }
    const lexical = CASES.filter(c => c.label === 'contradiction' && c.w);
    const hit = list => ({ detected: list.filter(c => items.find(x => x.id === c.id).flagged.length).length, total: list.length });
    results.push({
        id: sys.id, name: sys.name, note: sys.note, msPerPassage: ms,
        overall: score(CASES), byCategory,
        vocabulary: { seen: hit(lexical.filter(isSeen)), unseen: hit(lexical.filter(c => !isSeen(c))) },
        items,
    });
    const o = results[results.length - 1].overall;
    console.log(`${sys.id.padEnd(14)} passage P ${o.passage.precision.toFixed(2)} R ${o.passage.recall.toFixed(2)} F1 ${o.passage.f1.toFixed(2)} acc ${o.passage.accuracy.toFixed(2)} | pair P ${o.pair.precision.toFixed(2)} R ${o.pair.recall.toFixed(2)} F1 ${o.pair.f1.toFixed(2)} | ${ms.toFixed(0)} ms/passage`);
    console.log('  ' + Object.entries(byCategory).map(([k, v]) => `${k} ${v.detected}/${v.contradictory} fa ${v.falseAlarms}`).join(' · '));
}

const out = {
    benchmark: { name: 'Contradection benchmark', version: VERSION, passages: CASES.length, contradictory: CASES.filter(c => c.gold.length).length, goldPairs: CASES.reduce((s, c) => s + c.gold.length, 0), categories: CATEGORIES },
    run: { date: new Date().toISOString().slice(0, 10), library: pkg.version, settings: DEFAULTS, node: process.version, platform: `${process.platform} ${process.arch}` },
    systems: results,
    cases: CASES,
};
writeFileSync(new URL('./results.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log('wrote benchmark/results.json');
