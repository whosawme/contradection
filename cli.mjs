#!/usr/bin/env node
// cli.mjs — run both contradiction methods from the command line.
//
//   node cli.mjs "Some text. It contradicts itself."
//   node cli.mjs --sample witness
//   echo "text" | node cli.mjs
//   method 1 options: --threshold -0.4  --gate 0.55  --merge 0.82
//   method 2 options: --claim-threshold -0.4  --claim-gate 0.6  --topic 0.55
//   --json for machine-readable output
//
// Uses the same modules and model as the page (bge-small-en-v1.5, q8), via
// @huggingface/transformers and compromise from npm.
import { createRequire } from 'module';
import nlp from 'compromise';
import { pipeline } from '@huggingface/transformers';

const require = createRequire(import.meta.url);
const W = require('./src/opposition-weights.js');
const { createOpposition } = require('./src/opposition.js');
const { createExtractor } = require('./src/extract.js');
const { graphTexts, buildGraph, detectGraph } = require('./src/graph.js');
const { alignTexts, detectAlign } = require('./src/align.js');
const { SAMPLES } = require('./src/samples.js');

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf('--' + name); return i >= 0 ? args.splice(i, 2)[1] : def; };
const flag = name => { const i = args.indexOf('--' + name); return i >= 0 ? (args.splice(i, 1), true) : false; };
const opts = {
    // method 1: object:attribute graph
    threshold: +opt('threshold', W.threshold), gate: +opt('gate', W.gate), merge: +opt('merge', 0.82), anchors: true,
};
const claimOpts = {
    // method 2: claim alignment compares many more word pairs, so its word gate is stricter
    threshold: +opt('claim-threshold', -0.4), gate: +opt('claim-gate', 0.6), topic: +opt('topic', 0.55), resolve: true,
};
const sample = opt('sample', null), asJson = flag('json');
let text = sample ? SAMPLES[sample] && SAMPLES[sample].text : args.join(' ');
if (sample && !text) { console.error('samples: ' + Object.keys(SAMPLES).join(', ')); process.exit(2); }
if (!text) text = await new Promise(r => { let s = ''; process.stdin.on('data', d => (s += d)); process.stdin.on('end', () => r(s)); });
if (!text.trim()) { console.error('usage: node cli.mjs "text" | --sample <name>'); process.exit(2); }

const extractor = await pipeline('feature-extraction', W.model, { dtype: W.dtype });
const ex = createExtractor(nlp).extract(text);
const texts = [...new Set([...graphTexts(ex), ...alignTexts(ex, claimOpts.resolve)])];
const V = new Map();
for (let i = 0; i < texts.length; i += 32) {
    const batch = texts.slice(i, i + 32);
    const out = await extractor(batch, { pooling: W.pooling, normalize: true });
    batch.forEach((t, j) => V.set(t, out.data.slice(j * W.dim, (j + 1) * W.dim)));
}
const vec = t => V.get(t);
const opp = createOpposition(W);
const graph = buildGraph(ex, vec, opts);
const m1 = detectGraph(ex, graph, vec, opp, opts);
const m2 = detectAlign(ex, vec, opp, claimOpts);

const A = id => ex.attrs.find(a => a.id === id), C = id => ex.clauses.find(c => c.id === id);
const nodeLabel = id => graph.nodes.find(n => n.id === id).label;
if (asJson) {
    console.log(JSON.stringify({ options: { graph: opts, claims: claimOpts }, graph: m1.found.map(f => ({ object: nodeLabel(f.node), a: A(f.a).text, b: A(f.b).text, raw: f.raw, polar: f.polar })), claims: m2.found.map(f => ({ a: C(f.a).text, b: C(f.b).text, words: [f.best.u, f.best.w], topic: f.topic, polar: f.best.polar })) }, null, 2));
} else {
    const neg = a => (a.neg ? 'not ' : '') + a.text;
    console.log(`objects: ${graph.nodes.map(n => `${n.label} [${n.attrs.map(id => neg(A(id))).join(', ')}]`).join('  ·  ')}\n`);
    console.log(`method 1 · object:attribute graph   (gate ${opts.gate}, threshold ${opts.threshold}, merge ${opts.merge})`);
    for (const f of m1.found) console.log(`  ${nodeLabel(f.node)}: "${neg(A(f.a))}" vs "${neg(A(f.b))}"   cos ${f.raw.toFixed(2)}  opposition ${f.polar.toFixed(2)}\n     · ${C(A(f.a).clause).text}\n     · ${C(A(f.b).clause).text}`);
    if (!m1.found.length) console.log('  none');
    console.log(`\nmethod 2 · claim alignment   (topic ${claimOpts.topic}, gate ${claimOpts.gate}, threshold ${claimOpts.threshold})`);
    for (const f of m2.found) console.log(`  "${f.best.negU ? 'not ' : ''}${f.best.u}" vs "${f.best.negW ? 'not ' : ''}${f.best.w}"   topic ${f.topic.toFixed(2)}  opposition ${f.best.polar.toFixed(2)}\n     · ${C(f.a).text}\n     · ${C(f.b).text}`);
    if (!m2.found.length) console.log('  none');
}
