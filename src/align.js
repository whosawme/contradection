// src/align.js — method 2: claim alignment.
//
// No graph and no object reconciliation. Every clause is a claim and is
// embedded whole (with pronouns replaced by their antecedents when that
// option is on). Two claims are compared only when their embeddings say they
// are about the same thing (topic gate). Their predicate words are then
// aligned: each word of one claim against each word of the other, scored with
// the same opposition cosine as method 1, negation included. The pair's score
// is its most opposed aligned word pair, so "The store was closed" against
// "Customers said it was open all night" aligns closed/open.
//
// It complements the graph: it needs no subject to be found or merged, so it
// still works where the parse or the coreference fails, and the claim-level
// topic gate keeps opposite words in unrelated claims from firing.
// Browser: window.Contradection. Node: module.exports.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./opposition.js'));
    else root.Contradection = Object.assign(root.Contradection || {}, factory(root.Contradection));
}(typeof self !== 'undefined' ? self : this, function (O) {
    'use strict';

    const claimText = (c, resolve) => (resolve ? c.resolved || c.text : c.text);

    function textsFor(ex, resolve) {
        const out = new Set();
        for (const c of ex.clauses) {
            out.add(claimText(c, resolve));
            for (const w of c.content) out.add(w.text);
        }
        return [...out];
    }

    // Words are aligned only within a part of speech (see extract.js: pos).
    // Returns { matrix: [i][j] -> { topic, best } | null, found: [...] }.
    function detect(ex, vec, opp, opts) {
        const C = ex.clauses.filter(c => c.content.length);
        const matrix = C.map(() => C.map(() => null));
        const found = [];
        for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) {
            const A = C[i], B = C[j];
            const topic = O.cosine(vec(claimText(A, opts.resolve)), vec(claimText(B, opts.resolve)));
            let best = null;
            for (const u of A.content) for (const w of B.content) {
                if (u.pos !== w.pos) continue;   // adjective with adjective, verb with verb, noun with noun
                const s = opp.score(vec(u.text), vec(w.text), u.neg, w.neg);
                if (s.raw < opts.gate) continue;
                if (s.flipped && s.raw < O.NEG_GATE) continue;
                if (!best || s.polar < best.polar) best = { u: u.text, w: w.text, negU: u.neg, negW: w.neg, raw: s.raw, polar: s.polar, flipped: s.flipped };
            }
            const cell = { topic, best, i, j, a: A.id, b: B.id };
            matrix[i][j] = matrix[j][i] = cell;
            if (topic >= opts.topic && best && O.opposed(best, opts.gate, opts.threshold)) found.push(cell);
        }
        found.sort((x, y) => x.best.polar - y.best.polar);
        return { claims: C, matrix, found };
    }

    return { alignTexts: textsFor, detectAlign: detect };
}));
