// lib/index.js — Node / bundler entry of the contradection library.
//
//   const { createDetector } = require('contradection');
//   const cx = await createDetector();
//   const r = await cx.detect('The vault was locked. The guard said it was open.');
//   r.contradictions  // [{ method, object, a, b, score, sentences, ... }]
//
// compromise and @huggingface/transformers are peer dependencies; pass
// { nlp, pipeline } or { nlp, embed } to createDetector to supply your own.
'use strict';

const W = require('../src/opposition-weights.js');
const CX = Object.assign({}, require('../src/opposition.js'), require('../src/extract.js'), require('../src/graph.js'), require('../src/align.js'));

module.exports = require('./core.js')(CX, W, {
    nlp: async () => require('compromise'),
    pipeline: async () => (await import('@huggingface/transformers')).pipeline,
});
