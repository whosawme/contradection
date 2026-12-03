// src/opposition.js — the opposition cosine shared by both methods.
//
// Raw sentence embeddings put antonyms close together (bge-small: hot/cold
// 0.69), so a plain cosine cannot say "opposite meaning". The score here has
// two parts:
//   gate     raw cosine >= gate: the two texts are about the same dimension
//            of meaning (temperature, life, openness, ...)
//   polarity cosine after the learned opposition projection (see
//            training/train.mjs): near -1 for opposite ends of that
//            dimension, near +1 for the same end
// A pair whose raw cosine is under the gate is unrelated and gets no score.
// Negation flips polarity: "happy" against "not happy" scores -1; a
// negated pair must also clear the stricter NEG_GATE similarity.
// Browser: window.Contradection. Node: module.exports.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.Contradection = Object.assign(root.Contradection || {}, factory());
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    function dot(a, b) {
        let s = 0;
        for (let i = 0; i < a.length; i++) s += a[i] * b[i];
        return s;
    }

    function cosine(a, b) {
        const d = Math.sqrt(dot(a, a) * dot(b, b));
        return d ? dot(a, b) / d : 0;
    }

    function createOpposition(weights) {
        const W = weights.W;
        const cache = new WeakMap();
        function project(v) {
            let p = cache.get(v);
            if (!p) {
                p = new Float32Array(W.length);
                for (let k = 0; k < W.length; k++) p[k] = dot(W[k], v);
                cache.set(v, p);
            }
            return p;
        }
        // a, b: embedding vectors; negA / negB: whether each side is negated.
        function score(a, b, negA, negB) {
            const raw = cosine(a, b);
            let polar = cosine(project(a), project(b));
            const flipped = !!negA !== !!negB;
            if (flipped) polar = -polar;
            return { raw, polar, flipped };
        }
        return { project, score, defaults: { gate: weights.gate, threshold: weights.threshold }, model: weights.model };
    }

    // A negated attribute only contradicts a near-synonym of itself: "not
    // happy" against "cheerful", not against "told her friends".
    const NEG_GATE = 0.75;

    // The verdict used by both methods for one pair under the current sliders.
    function opposed(s, gate, threshold) {
        return s.raw >= (s.flipped ? Math.max(gate, NEG_GATE) : gate) && s.polar <= threshold;
    }

    return { dot, cosine, createOpposition, opposed, NEG_GATE };
}));
