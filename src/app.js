// src/app.js — the page: embeds in the browser and draws both methods.
//
// The embedding model (bge-small-en-v1.5, q8, ~34 MB) is fetched once by
// transformers.js and cached by the browser. Every distinct text (attribute,
// object name, claim, claim word) is embedded once per analysis; the sliders
// only re-score cached vectors, so they respond instantly.
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2/dist/transformers.min.js';

const CX = window.Contradection, W = window.OPPOSITION_WEIGHTS, nlp = window.nlp;
const $ = id => document.getElementById(id);
const STORE = 'contradection.text.v1';
env.allowLocalModels = false;

if (/loopstream\.ai$/.test(location.hostname)) $('backLink').classList.add('show');

const opp = CX.createOpposition(W);
const extractor = CX.createExtractor(nlp);
const V = new Map();          // text -> Float32Array
let model = null, ex = null, graph = null, g1 = null, g2 = null;
let sel1 = null, sel2 = null;

// ---- settings ----------------------------------------------------------------
const S = {
    g: { threshold: W.threshold, gate: W.gate, merge: 0.82, anchors: true },
    c: { threshold: -0.4, gate: 0.6, topic: 0.55, resolve: true },
};
function bindRange(id, obj, key, onChange) {
    const el = $(id), out = $(id + '-v');
    el.value = obj[key];
    out.textContent = (+obj[key]).toFixed(2);
    el.addEventListener('input', () => { obj[key] = +el.value; out.textContent = obj[key].toFixed(2); onChange(); });
}
bindRange('g-threshold', S.g, 'threshold', () => scoreGraph());
bindRange('g-gate', S.g, 'gate', () => scoreGraph());
bindRange('g-merge', S.g, 'merge', () => rebuildGraph());
bindRange('c-threshold', S.c, 'threshold', () => scoreClaims());
bindRange('c-gate', S.c, 'gate', () => scoreClaims());
bindRange('c-topic', S.c, 'topic', () => scoreClaims());
$('g-anchors').addEventListener('change', e => { S.g.anchors = e.target.checked; rebuildGraph(); });
$('c-resolve').addEventListener('change', e => { S.c.resolve = e.target.checked; scoreClaims(); });

// ---- samples & text ------------------------------------------------------------
const sampleSel = $('sample');
sampleSel.innerHTML = '<option value="">samples</option>' + Object.entries(CX.SAMPLES).map(([k, s]) => `<option value="${k}">${s.label}</option>`).join('');
sampleSel.addEventListener('change', () => {
    const s = CX.SAMPLES[sampleSel.value];
    if (s) { $('text').value = s.text; analyze(); }
});
let saved = null;
try { saved = localStorage.getItem(STORE); } catch (_) { /* storage unavailable */ }
$('text').value = saved || CX.SAMPLES.witness.text;
$('run').addEventListener('click', analyze);
$('text').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) analyze(); });

function status(msg, cls) {
    const el = $('status');
    el.textContent = msg;
    el.className = 'status' + (cls ? ' ' + cls : '');
}
function progress(f) { $('progress').style.width = (f == null ? 0 : Math.round(f * 100)) + '%'; }

// ---- embedding ------------------------------------------------------------------
async function loadModel() {
    if (model) return model;
    status('loading embedding model…', 'busy');
    const files = new Map();
    model = await pipeline('feature-extraction', W.model, {
        dtype: W.dtype,
        progress_callback: p => {
            if (p.status === 'progress' && p.total) {
                files.set(p.file, [p.loaded, p.total]);
                let l = 0, t = 0;
                for (const [a, b] of files.values()) { l += a; t += b; }
                progress(l / t);
                status(`loading embedding model · ${Math.round(l / 1048576)} / ${Math.round(t / 1048576)} MB`, 'busy');
            }
        },
    });
    progress(null);
    return model;
}

async function embedAll(texts) {
    const todo = texts.filter(t => !V.has(t));
    for (let i = 0; i < todo.length; i += 16) {
        const batch = todo.slice(i, i + 16);
        status(`embedding ${Math.min(i + 16, todo.length)} / ${todo.length}`, 'busy');
        progress((i + batch.length) / todo.length);
        const out = await model(batch, { pooling: W.pooling, normalize: true });
        batch.forEach((t, j) => V.set(t, out.data.slice(j * W.dim, (j + 1) * W.dim)));
        await new Promise(r => setTimeout(r));
    }
    progress(null);
}
const vec = t => V.get(t);

async function analyze() {
    const text = $('text').value.trim();
    if (!text) return;
    try { localStorage.setItem(STORE, text); } catch (_) { /* ignore */ }
    $('run').disabled = true;
    try {
        await loadModel();
        ex = extractor.extract(text);
        await embedAll([...new Set([...CX.graphTexts(ex), ...CX.alignTexts(ex, true), ...CX.alignTexts(ex, false)])]);
        sel1 = sel2 = null;
        rebuildGraph();
        scoreClaims();
        status(`${ex.sentences.length} sentences · ${ex.clauses.length} claims · ${V.size} texts embedded`);
    } catch (err) {
        console.error(err);
        status('error: ' + (err.message || err), 'err');
    } finally {
        $('run').disabled = false;
    }
}

// ---- helpers ----------------------------------------------------------------------
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const attrById = id => ex.attrs.find(a => a.id === id);
const clauseById = id => ex.clauses.find(c => c.id === id);
const mentionById = id => ex.mentions.find(m => m.id === id);
const negText = a => (a.neg ? 'not ' : '') + a.text;
const tip = $('tip');
function showTip(ev, html) {
    tip.innerHTML = html;
    tip.style.display = 'block';
    const x = Math.min(window.innerWidth - tip.offsetWidth - 10, ev.clientX + 14);
    const y = Math.min(window.innerHeight - tip.offsetHeight - 10, ev.clientY + 14);
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
}
const hideTip = () => { tip.style.display = 'none'; };

// ---- method 1: graph ----------------------------------------------------------------
let layout = new Map();   // persistent positions by key across rebuilds
let vnodes = [], vedges = [];

function rebuildGraph() {
    if (!ex) return;
    graph = CX.buildGraph(ex, vec, S.g);
    // Visual nodes: one per object, one per distinct (object, attribute, negation).
    vnodes = []; vedges = [];
    const byKey = new Map();
    for (const n of graph.nodes) {
        const v = { key: 'o:' + n.id, type: 'obj', node: n, r: 10 + Math.min(14, n.attrs.length * 2) };
        vnodes.push(v); byKey.set(v.key, v);
    }
    for (const n of graph.nodes) for (const id of n.attrs) {
        const a = attrById(id), key = `a:${n.id}|${a.neg ? '1' : '0'}|${a.text}`;
        const m = mentionById(a.mention);
        let v = byKey.get(key);
        if (!v) {
            v = { key, type: 'attr', node: n, attr: a, attrs: [], pron: false, anchor: false };
            vnodes.push(v); byKey.set(key, v);
            vedges.push({ from: 'o:' + n.id, to: key, v });
        }
        v.attrs.push(id);
        if (m.kind === 'pronoun') v.pron = true;
        if (a.via === 'anchor') v.anchor = true;
    }
    graph.vByAttr = new Map();
    for (const v of vnodes) if (v.type === 'attr') for (const id of v.attrs) graph.vByAttr.set(v.node.id + '|' + id, v);
    runLayout();
    scoreGraph();
}

function runLayout() {
    const box = $('graph').getBoundingClientRect();
    const Wd = Math.max(400, box.width), Ht = Math.max(320, box.height);
    const objs = vnodes.filter(v => v.type === 'obj');
    objs.forEach((v, i) => {
        const p = layout.get(v.key);
        const a = (i / Math.max(1, objs.length)) * Math.PI * 2;
        v.x = p ? p.x : Wd / 2 + Math.cos(a) * Wd * 0.28; v.y = p ? p.y : Ht / 2 + Math.sin(a) * Ht * 0.28;
    });
    for (const v of vnodes) if (v.type === 'attr') {
        const p = layout.get(v.key), o = vnodes.find(x => x.key === 'o:' + v.node.id);
        v.x = p ? p.x : o.x + (Math.random() - 0.5) * 80; v.y = p ? p.y : o.y + (Math.random() - 0.5) * 80;
    }
    const idx = new Map(vnodes.map(v => [v.key, v]));
    for (let it = 0; it < 260; it++) {
        const alpha = 1 - it / 260;
        for (let i = 0; i < vnodes.length; i++) for (let j = i + 1; j < vnodes.length; j++) {
            const a = vnodes[i], b = vnodes[j];
            let dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy || 0.01;
            const f = (a.type === 'obj' && b.type === 'obj' ? 5000 : 1400) / d2 * alpha;
            const d = Math.sqrt(d2);
            dx /= d; dy /= d;
            a.x += dx * f; a.y += dy * f; b.x -= dx * f; b.y -= dy * f;
        }
        for (const e of vedges) {
            const a = idx.get(e.from), b = idx.get(e.to);
            const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, k = (d - 70) * 0.05 * alpha;
            b.x -= dx / d * k * 1.6; b.y -= dy / d * k * 1.6; a.x += dx / d * k * 0.4; a.y += dy / d * k * 0.4;
        }
        for (const v of vnodes) { v.x += (Wd / 2 - v.x) * 0.01 * alpha; v.y += (Ht / 2 - v.y) * 0.01 * alpha; }
    }
    for (const v of vnodes) layout.set(v.key, { x: v.x, y: v.y });
}

function scoreGraph() {
    if (!graph) return;
    g1 = CX.detectGraph(ex, graph, vec, opp, S.g);
    if (sel1 != null && sel1 >= g1.found.length) sel1 = null;
    drawGraph();
    renderGraphList();
}

function drawGraph() {
    const svg = $('graph');
    const box = svg.getBoundingClientRect();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const v of vnodes) {
        // Object labels sit to the right of their circle; attribute pills are centred.
        const right = v.type === 'obj' ? v.r + 10 + v.node.label.length * 7.6 : 12 + negText(v.attr).length * 3.4;
        const left = v.type === 'obj' ? v.r + 8 : right;
        x0 = Math.min(x0, v.x - left); y0 = Math.min(y0, v.y - 28); x1 = Math.max(x1, v.x + right); y1 = Math.max(y1, v.y + 30);
    }
    if (!vnodes.length) { x0 = 0; y0 = 0; x1 = box.width || 600; y1 = box.height || 400; }
    // Keep the aspect of the pane so text is not stretched.
    const aspect = (box.width || 600) / (box.height || 400);
    let w = x1 - x0, h = y1 - y0;
    if (w / h < aspect) { const nw = h * aspect; x0 -= (nw - w) / 2; w = nw; } else { const nh = w / aspect; y0 -= (nh - h) / 2; h = nh; }
    svg.setAttribute('viewBox', `${x0} ${y0} ${w} ${h}`);
    const scale = Math.max(1, w / (box.width || w));

    const hot = new Set(), sel = sel1 != null ? g1.found[sel1] : null;
    for (const f of g1.found) { hot.add(graph.vByAttr.get(f.node + '|' + f.a)); hot.add(graph.vByAttr.get(f.node + '|' + f.b)); }
    const selSet = sel ? new Set([graph.vByAttr.get(sel.node + '|' + sel.a), graph.vByAttr.get(sel.node + '|' + sel.b), vnodes.find(v => v.key === 'o:' + sel.node)]) : null;
    const dim = v => (selSet && !selSet.has(v) ? ' g-dim' : '');
    const idx = new Map(vnodes.map(v => [v.key, v]));

    let html = '';
    for (const e of vedges) {
        const a = idx.get(e.from), b = idx.get(e.to);
        html += `<line class="g-edge${b.anchor ? ' anchor' : ''}${b.pron ? ' pron' : ''}${dim(b)}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`;
    }
    g1.found.forEach((f, i) => {
        const a = graph.vByAttr.get(f.node + '|' + f.a), b = graph.vByAttr.get(f.node + '|' + f.b), o = idx.get('o:' + f.node);
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        const cx = mx + (mx - o.x) * 0.6, cy = my + (my - o.y) * 0.6;
        html += `<path class="g-contra${sel1 === i ? ' sel' : ''}${selSet && sel1 !== i ? ' g-dim' : ''}" d="M${a.x},${a.y} Q${cx},${cy} ${b.x},${b.y}" data-i="${i}" style="stroke-width:${(sel1 === i ? 3 : 1.8) * scale}"/>`;
    });
    for (const v of vnodes) {
        if (v.type === 'obj') {
            const n = v.node, sub = n.mentions.length > 1 ? `${n.mentions.length} mentions` : '';
            html += `<g class="g-obj ${n.kind || ''}${dim(v)}" data-key="${esc(v.key)}" transform="translate(${v.x},${v.y})"><circle r="${v.r}"/><text x="${v.r + 5}" y="4" style="font-size:${12 * scale}px">${esc(n.label)}</text>${sub ? `<text class="sub" x="${v.r + 5}" y="${4 + 13 * scale}" style="font-size:${9 * scale}px">${sub}</text>` : ''}</g>`;
        } else {
            const label = negText(v.attr), fw = 10 * scale, tw = label.length * fw * 0.62 + 12 * scale, th = 18 * scale;
            html += `<g class="g-attr${v.attr.neg ? ' neg' : ''}${hot.has(v) ? ' hot' : ''}${dim(v)}" data-key="${esc(v.key)}" transform="translate(${v.x},${v.y})"><rect x="${-tw / 2}" y="${-th / 2}" width="${tw}" height="${th}" rx="${5 * scale}"/><text text-anchor="middle" y="${3.5 * scale}" style="font-size:${fw}px">${esc(label)}</text></g>`;
        }
    }
    svg.innerHTML = html;
    $('graphMeta').textContent = `${graph.nodes.length} objects · ${vnodes.length - graph.nodes.length} attributes`;
}

function renderGraphList() {
    const box = $('graphList');
    $('graphCount').textContent = g1.found.length ? String(g1.found.length) : '';
    if (!g1.found.length) { box.innerHTML = `<div class="empty">none at these settings${g1.candidates.length ? ` · closest ${g1.candidates[0].polar.toFixed(2)}` : ''}</div>`; return; }
    box.innerHTML = g1.found.map((f, i) => {
        const a = attrById(f.a), b = attrById(f.b), n = graph.nodes.find(x => x.id === f.node);
        return `<div class="card${sel1 === i ? ' sel' : ''}" data-i="${i}">
            <div class="card-top"><span><span class="obj">${esc(n.label)}</span> · <span class="vs"><b>${esc(negText(a))}</b> vs <b>${esc(negText(b))}</b></span></span><span class="num">${f.polar.toFixed(2)}</span></div>
            <div class="quote">${esc(clauseById(a.clause).text)}</div><div class="quote">${esc(clauseById(b.clause).text)}</div>
            <div class="num" style="margin-top:6px">relatedness ${f.raw.toFixed(2)} · opposition ${f.polar.toFixed(2)}</div></div>`;
    }).join('');
    box.querySelectorAll('.card').forEach(c => c.addEventListener('click', () => { const i = +c.dataset.i; sel1 = sel1 === i ? null : i; drawGraph(); renderGraphList(); }));
}

// Dragging and hover on the graph.
(function graphInteraction() {
    const svg = $('graph');
    let drag = null;
    const pt = ev => { const m = svg.getScreenCTM().inverse(); const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m); return p; };
    svg.addEventListener('pointerdown', ev => {
        const g = ev.target.closest('[data-key]');
        if (g) { drag = vnodes.find(v => v.key === g.dataset.key); svg.setPointerCapture(ev.pointerId); hideTip(); return; }
        const p = ev.target.closest('.g-contra');
        if (p) { const i = +p.dataset.i; sel1 = sel1 === i ? null : i; drawGraph(); renderGraphList(); }
    });
    svg.addEventListener('pointermove', ev => {
        if (drag) { const p = pt(ev); drag.x = p.x; drag.y = p.y; layout.set(drag.key, { x: p.x, y: p.y }); drawGraph(); return; }
        const g = ev.target.closest('[data-key]');
        if (!g) return hideTip();
        const v = vnodes.find(x => x.key === g.dataset.key);
        if (!v) return hideTip();
        if (v.type === 'obj') {
            const ms = v.node.mentions.map(mentionById);
            showTip(ev, `<b>${esc(v.node.label)}</b><br>${ms.map(m => esc(m.text) + (m.kind === 'pronoun' ? ' <span style="color:var(--pink)">(pronoun)</span>' : '')).join(' · ')}`);
        } else {
            showTip(ev, v.attrs.map(id => esc(clauseById(attrById(id).clause).text)).join('<br>'));
        }
    });
    const end = () => { if (drag) { drag = null; } };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);
    svg.addEventListener('pointerleave', hideTip);
}());

// ---- method 2: claim alignment ----------------------------------------------------
function scoreClaims() {
    if (!ex) return;
    g2 = CX.detectAlign(ex, vec, opp, S.c);
    if (sel2 != null && !g2.found.includes(sel2)) sel2 = null;
    drawMatrix();
    renderClaimList();
}

function cellColor(c) {
    const p = Math.max(-1, Math.min(1, c.best.polar));
    if (p < 0) { const a = 0.15 + 0.75 * -p; return `rgba(255,107,107,${a.toFixed(2)})`; }
    return `rgba(79,195,247,${(0.08 + 0.4 * p).toFixed(2)})`;
}

function drawMatrix() {
    const C = g2.claims, M = g2.matrix, flagged = new Set(g2.found);
    const short = (c, i) => `${i + 1} · ${c.text.length > 34 ? c.text.slice(0, 33) + '…' : c.text}`;
    let html = '<table class="matrix"><tr><th></th>' + C.map((c, i) => `<th class="col" title="${esc(c.text)}">${i + 1}</th>`).join('') + '</tr>';
    C.forEach((c, i) => {
        html += `<tr><th title="${esc(c.text)}">${esc(short(c, i))}</th>`;
        C.forEach((_, j) => {
            const cell = M[i][j];
            if (!cell || !cell.best || cell.topic < S.c.topic || cell.best.raw < S.c.gate) { html += `<td class="off" data-i="${i}" data-j="${j}"></td>`; return; }
            html += `<td class="${flagged.has(cell) ? 'flag' : ''}${sel2 === cell ? ' sel' : ''}" style="background:${cellColor(cell)}" data-i="${i}" data-j="${j}"></td>`;
        });
        html += '</tr>';
    });
    $('matrix').innerHTML = html + '</table>';
    $('claimMeta').textContent = `${C.length} claims`;
}

function renderClaimList() {
    const box = $('claimList');
    $('claimCount').textContent = g2.found.length ? String(g2.found.length) : '';
    if (!g2.found.length) { box.innerHTML = '<div class="empty">none at these settings</div>'; return; }
    box.innerHTML = g2.found.map((f, k) => `<div class="card${sel2 === f ? ' sel' : ''}" data-k="${k}">
        <div class="card-top"><span class="vs"><b>${esc((f.best.negU ? 'not ' : '') + f.best.u)}</b> vs <b>${esc((f.best.negW ? 'not ' : '') + f.best.w)}</b></span><span class="num">${f.best.polar.toFixed(2)}</span></div>
        <div class="quote">${esc(clauseById(f.a).text)}</div><div class="quote">${esc(clauseById(f.b).text)}</div>
        <div class="num" style="margin-top:6px">topic ${f.topic.toFixed(2)} · relatedness ${f.best.raw.toFixed(2)} · opposition ${f.best.polar.toFixed(2)}</div></div>`).join('');
    box.querySelectorAll('.card').forEach(c => c.addEventListener('click', () => { const f = g2.found[+c.dataset.k]; sel2 = sel2 === f ? null : f; drawMatrix(); renderClaimList(); }));
}

(function matrixInteraction() {
    const m = $('matrix');
    m.addEventListener('pointermove', ev => {
        const td = ev.target.closest('td');
        if (!td) return hideTip();
        const i = +td.dataset.i, j = +td.dataset.j, cell = g2.matrix[i][j];
        if (!cell) return hideTip();
        const A = g2.claims[i], B = g2.claims[j];
        const words = cell.best ? `${esc((cell.best.negU ? 'not ' : '') + cell.best.u)} vs ${esc((cell.best.negW ? 'not ' : '') + cell.best.w)} · opposition ${cell.best.polar.toFixed(2)}<br>` : '';
        showTip(ev, `${esc(A.text)}<br>${esc(B.text)}<br><span style="color:var(--muted)">${words}topic ${cell.topic.toFixed(2)}</span>`);
    });
    m.addEventListener('pointerleave', hideTip);
    m.addEventListener('click', ev => {
        const td = ev.target.closest('td:not(.off)');
        if (!td) return;
        const cell = g2.matrix[+td.dataset.i][+td.dataset.j];
        if (g2.found.includes(cell)) { sel2 = sel2 === cell ? null : cell; drawMatrix(); renderClaimList(); }
    });
}());

let resizeTimer = null;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (graph) drawGraph(); }, 150); });

analyze();
