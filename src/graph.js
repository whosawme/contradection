// src/graph.js — method 1: the object:attribute graph.
//
// Every explicit mention (a noun phrase, a name, a time anchor) is an object
// candidate. Candidates are reconciled into one node when they share a head
// noun ("the car" / "car"), when one name extends another ("John" / "John
// Smith"), or when their embeddings are close enough (merge slider: "car" /
// "vehicle"). Pronoun mentions follow their antecedent into its node, so every
// attribute said of "he" or "it" lands on the object it refers to.
//
// Contradictions are pairs of attributes on the same node, from different
// clauses, whose opposition cosine (src/opposition.js) passes the gate and
// falls at or under the threshold slider.
// Browser: window.Contradection. Node: module.exports.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./opposition.js'));
    else root.Contradection = Object.assign(root.Contradection || {}, factory(root.Contradection));
}(typeof self !== 'undefined' ? self : this, function (O) {
    'use strict';

    // Strings that need an embedding for this method.
    function textsFor(ex) {
        const out = new Set();
        for (const a of ex.attrs) out.add(a.text);
        for (const m of ex.mentions) if (m.kind !== 'pronoun') out.add(m.key);
        return [...out];
    }

    function buildGraph(ex, vec, opts) {
        const merge = opts.merge, anchors = opts.anchors !== false;
        const explicit = ex.mentions.filter(m => m.kind !== 'pronoun' && (anchors || m.kind !== 'time'));
        const parent = new Map(explicit.map(m => [m.id, m.id]));
        const find = x => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
        const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(rb, ra); };

        const why = new Map();   // "a|b" -> reason, for the node detail view
        for (let i = 0; i < explicit.length; i++) for (let j = i + 1; j < explicit.length; j++) {
            const a = explicit[i], b = explicit[j];
            if ((a.kind === 'time') !== (b.kind === 'time')) continue;
            if (a.kind === 'weather' || b.kind === 'weather') { if (a.kind === b.kind) union(a.id, b.id); continue; }
            if (a.key === b.key) { union(a.id, b.id); continue; }
            if (a.kind === 'name' && b.kind === 'name') {
                const ta = a.key.split(' '), tb = b.key.split(' ');
                const [s, l] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
                if (s.every(t => l.includes(t))) { union(a.id, b.id); why.set(a.id + '|' + b.id, 'name'); continue; }
            }
            if (a.person !== b.person || a.kind === 'time') continue;
            const c = O.cosine(vec(a.key), vec(b.key));
            if (c >= merge) { union(a.id, b.id); why.set(a.id + '|' + b.id, 'embedding ' + c.toFixed(2)); }
        }

        const nodes = new Map();
        const nodeOf = id => {
            const r = find(id);
            if (!nodes.has(r)) nodes.set(r, { id: r, mentions: [], attrs: [], kind: null, label: '' });
            return nodes.get(r);
        };
        for (const m of explicit) {
            const n = nodeOf(m.id);
            n.mentions.push(m.id);
            n.kind = n.kind === 'name' || m.kind === 'name' ? 'name' : (n.kind || m.kind);
            if (m.text.length > n.label.length && (m.kind !== 'noun' || n.kind !== 'name')) n.label = m.text;
            if (n.kind === 'name' && m.kind === 'name' && m.text.length >= n.label.length) n.label = m.text;
        }
        // Pronouns join the node(s) of their antecedents.
        const mentionNodes = new Map();
        for (const m of ex.mentions) {
            if (m.kind === 'pronoun') {
                const ids = (m.antecedents || []).filter(id => parent.has(id)).map(id => find(id));
                const uniq = [...new Set(ids)];
                mentionNodes.set(m.id, uniq);
                for (const r of uniq) nodes.get(r).mentions.push(m.id);
            } else if (parent.has(m.id)) {
                mentionNodes.set(m.id, [find(m.id)]);
            }
        }
        for (const a of ex.attrs) for (const r of mentionNodes.get(a.mention) || []) nodes.get(r).attrs.push(a.id);
        return { nodes: [...nodes.values()].filter(n => n.attrs.length || n.mentions.length > 1), mentionNodes, why };
    }

    function detect(ex, graph, vec, opp, opts) {
        const attrById = new Map(ex.attrs.map(a => [a.id, a]));
        const found = [], candidates = [];
        for (const n of graph.nodes) {
            const list = n.attrs.map(id => attrById.get(id));
            for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
                const a = list[i], b = list[j];
                if (a.clause === b.clause) continue;
                if (a.text === b.text && a.neg === b.neg) continue;
                const s = opp.score(vec(a.text), vec(b.text), a.neg, b.neg);
                const rec = { node: n.id, a: a.id, b: b.id, raw: s.raw, polar: s.polar };
                if (s.raw >= opts.gate) candidates.push(rec);
                if (O.opposed(s, opts.gate, opts.threshold)) found.push(rec);
            }
        }
        found.sort((x, y) => x.polar - y.polar);
        candidates.sort((x, y) => x.polar - y.polar);
        return { found, candidates };
    }

    return { graphTexts: textsFor, buildGraph, detectGraph: detect };
}));
