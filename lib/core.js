// lib/core.js — the library API over the method modules in src/.
//
// makeApi(CX, W, load) returns { createDetector, DEFAULTS, MODEL }.
//   CX    the method modules merged into one object (opposition, extract,
//         graph, align)
//   W     the opposition weights (src/opposition-weights.js)
//   load  { nlp(), pipeline() }: how to get compromise and the
//         transformers.js `pipeline` function when the caller passes neither
//
// This file has no imports so it can be inlined into the single-file build
// (scripts/build-standalone.mjs). Node entry: lib/index.js.
'use strict';

module.exports = function makeApi(CX, W, load) {
    const DEFAULTS = {
        methods: ['graph', 'claims'],
        graph: { threshold: W.threshold, gate: W.gate, merge: 0.82 },
        claims: { threshold: -0.4, gate: 0.6, topic: 0.55 },
        crossOnly: false,
    };
    const MODEL = { id: W.model, dtype: W.dtype, pooling: W.pooling, dim: W.dim };

    // Join the extractions of several documents into one, so objects are
    // reconciled and claims aligned across them. Pronouns still resolve only
    // inside their own document.
    function merge(parts) {
        const out = { sentences: [], clauses: [], mentions: [], attrs: [], docOfSentence: [] };
        parts.forEach(({ ex, doc }, k) => {
            const p = id => 'd' + k + ':' + id, off = out.sentences.length;
            for (const s of ex.sentences) { out.sentences.push({ i: s.i + off, text: s.text }); out.docOfSentence.push(doc); }
            for (const c of ex.clauses) out.clauses.push(Object.assign({}, c, { id: p(c.id), s: c.s + off, subjects: c.subjects.map(p), attrs: c.attrs.map(p) }));
            for (const m of ex.mentions) {
                const n = Object.assign({}, m, { id: p(m.id) });
                if (typeof m.s === 'number') n.s = m.s + off;
                if (typeof m.clause === 'string') n.clause = p(m.clause);
                if (m.antecedents) n.antecedents = m.antecedents.map(p);
                out.mentions.push(n);
            }
            for (const a of ex.attrs) out.attrs.push(Object.assign({}, a, { id: p(a.id), s: a.s + off, clause: p(a.clause), mention: p(a.mention) }));
        });
        return out;
    }

    async function createDetector(config) {
        config = config || {};
        const nlp = config.nlp || await load.nlp();
        const extractor = CX.createExtractor(nlp);
        // config.weights: another projection for the same model (ablations, retrained weights).
        const opp = CX.createOpposition(config.weights || W);
        const V = new Map();

        // embed(texts) -> array of Float32Array, one per text, unit length.
        // The weights were trained on W.model; another model will not work.
        let embed = config.embed;
        if (!embed) {
            const pipeline = config.pipeline || await load.pipeline();
            const model = await pipeline('feature-extraction', W.model, Object.assign({ dtype: W.dtype }, config.pipelineOptions));
            embed = async texts => {
                const out = await model(texts, { pooling: W.pooling, normalize: true });
                return texts.map((_, j) => out.data.slice(j * W.dim, (j + 1) * W.dim));
            };
        }
        const batch = config.batchSize || 32;
        async function ensure(texts, onProgress) {
            const todo = texts.filter(t => !V.has(t));
            for (let i = 0; i < todo.length; i += batch) {
                const part = todo.slice(i, i + batch);
                const vecs = await embed(part);
                part.forEach((t, j) => V.set(t, vecs[j]));
                if (onProgress) onProgress(Math.min(i + batch, todo.length), todo.length);
            }
            if (config.cacheSize !== Infinity && V.size > (config.cacheSize || 20000)) {
                const keep = new Set(texts);
                for (const k of V.keys()) if (!keep.has(k)) V.delete(k);
            }
        }
        const vec = t => V.get(t);

        async function run(ex, options) {
            const o = options || {};
            const methods = o.methods || DEFAULTS.methods;
            const g = Object.assign({}, DEFAULTS.graph, o.graph), c = Object.assign({}, DEFAULTS.claims, o.claims);
            await ensure([...new Set([...CX.graphTexts(ex), ...CX.alignTexts(ex, true)])], o.onProgress);

            const attrById = new Map(ex.attrs.map(a => [a.id, a]));
            const clauseById = new Map(ex.clauses.map(x => [x.id, x]));
            const neg = a => (a.neg ? 'not ' : '') + a.text;
            const docOf = s => (ex.docOfSentence ? ex.docOfSentence[s] : undefined);
            const side = cl => ({ sentence: ex.sentences[cl.s] ? ex.sentences[cl.s].text : cl.text, clause: cl.text, index: cl.s });
            const rec = (base, A, B) => {
                const r = Object.assign(base, { sentences: [side(A).sentence, side(B).sentence], clauses: [A.text, B.text], sentenceIndex: [A.s, B.s] });
                if (ex.docOfSentence) r.docs = [docOf(A.s), docOf(B.s)];
                return r;
            };

            const contradictions = [], objects = [];
            const graph = CX.buildGraph(ex, vec, { merge: g.merge, anchors: true });
            for (const n of graph.nodes) if (n.attrs.length) objects.push({ label: n.label, attributes: [...new Set(n.attrs.map(id => neg(attrById.get(id))))] });
            if (methods.includes('graph')) {
                const labels = new Map(graph.nodes.map(n => [n.id, n.label]));
                for (const f of CX.detectGraph(ex, graph, vec, opp, g).found) {
                    const a = attrById.get(f.a), b = attrById.get(f.b);
                    contradictions.push(rec({ method: 'graph', object: labels.get(f.node), a: neg(a), b: neg(b), score: f.polar, relatedness: f.raw },
                        clauseById.get(a.clause), clauseById.get(b.clause)));
                }
            }
            if (methods.includes('claims')) {
                const key = r => [r.a, r.b].sort().join('|') + '|' + r.sentenceIndex.slice().sort().join('|');
                const known = new Set(contradictions.map(key));
                for (const f of CX.detectAlign(ex, vec, opp, { gate: c.gate, threshold: c.threshold, topic: c.topic, resolve: true }).found) {
                    const r = rec({ method: 'claims', object: null, a: (f.best.negU ? 'not ' : '') + f.best.u, b: (f.best.negW ? 'not ' : '') + f.best.w, score: f.best.polar, relatedness: f.topic },
                        clauseById.get(f.a), clauseById.get(f.b));
                    if (!known.has(key(r))) contradictions.push(r);
                }
            }
            const kept = o.crossOnly && ex.docOfSentence ? contradictions.filter(r => r.docs[0] !== r.docs[1]) : contradictions;
            kept.sort((x, y) => x.score - y.score);
            return {
                contradictory: kept.length > 0,
                contradictions: kept,
                objects,
                stats: { sentences: ex.sentences.length, claims: ex.clauses.length, objects: graph.nodes.length },
            };
        }

        return {
            model: MODEL,
            defaults: DEFAULTS,
            // One text: contradictions inside it.
            detect: (text, options) => run(extractor.extract(String(text || '')), options),
            // Several texts ([{ id, text }] or strings): contradictions inside
            // and between them; each result carries docs: [idA, idB].
            // options.crossOnly keeps only pairs from two different texts.
            detectAcross: (docs, options) => run(merge(docs.map((d, i) => {
                const doc = typeof d === 'string' ? { id: i, text: d } : d;
                return { ex: extractor.extract(String(doc.text || '')), doc: doc.id === undefined ? i : doc.id };
            })), options),
            // Opposition score of two words or short phrases: { raw, polar }.
            compare: async (a, b) => { await ensure([a, b]); const s = opp.score(vec(a), vec(b), false, false); return { raw: s.raw, polar: s.polar }; },
        };
    }

    return { createDetector, DEFAULTS, MODEL };
};
