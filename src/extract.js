// src/extract.js — clauses, mentions and object:attribute claims from text.
//
// Rule-based over compromise's part-of-speech tags, so it runs in the
// browser without a parser server. For every clause it finds the subject
// mention(s), the verb group (copula or action, negated or not) and the
// attributes the clause asserts of the subject. Pronouns (he, she, it, they
// and their object and possessive forms) are resolved to an earlier explicit
// mention, so "John ... He was not happy" attaches "happy" (negated) to John.
// Weather "it" ("it will be raining") attaches to the clause's time anchor
// ("today") or to a shared "weather" object.
//
// extract(text, nlp) -> {
//   sentences: [{ i, text }],
//   clauses:   [{ id, s, text, resolved, neg, subjects: [mentionId], attrs: [attrId], content: [{ text, neg }] }],
//   mentions:  [{ id, s, clause, text, head, key, kind, role, person, gender, plural, antecedents }],
//   attrs:     [{ id, s, clause, text, neg, mention, via }]
// }
// kind: 'noun' | 'name' | 'pronoun' | 'time' | 'weather'. A pronoun's
// antecedents are explicit mention ids; via is 'subject' | 'attributive' |
// 'anchor'. Browser: window.Contradection. Node: module.exports.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.Contradection = Object.assign(root.Contradection || {}, factory());
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const SPLIT_ALWAYS = new Set(['but', 'although', 'though', 'whereas', 'while', 'yet', 'however', 'because', 'since', 'whilst']);
    const SPLIT_IF_CLAUSE = new Set(['and', 'or', 'so', 'then']);
    const LINKING = new Set(['seem', 'seems', 'seemed', 'look', 'looks', 'looked', 'feel', 'feels', 'felt', 'appear', 'appears', 'appeared',
        'become', 'becomes', 'became', 'remain', 'remains', 'remained', 'stay', 'stays', 'stayed', 'sound', 'sounds', 'sounded',
        'get', 'gets', 'got', 'grow', 'grows', 'grew', 'turn', 'turns', 'turned', 'keep', 'kept']);
    const NEGATORS = new Set(['not', "n't", 'never', 'no', 'nor', 'neither', 'cannot']);
    const INTENSIFIERS = new Set(['so', 'very', 'really', 'quite', 'too', 'extremely', 'also', 'painfully', 'completely', 'totally', 'rather',
        'pretty', 'fairly', 'incredibly', 'absolutely', 'just', 'still', 'even', 'already', 'definitely', 'certainly', 'probably', 'perhaps',
        'maybe', 'always', 'usually', 'again', 'now', 'then', 'actually', 'basically', 'simply', 'almost', 'nearly', 'somewhat', 'utterly', 'truly',
        'only', 'later', 'earlier', 'soon', 'afterwards', 'meanwhile', 'mostly', 'largely', 'entirely', 'highly', 'deeply', 'clearly', 'obviously', 'apparently', 'seemingly', 'surely', 'indeed', 'however']);
    const QUANTIFIERS = new Set(['all', 'every', 'whole', 'entire', 'each', 'some', 'any', 'much', 'many', 'several', 'both']);
    const WEATHER = new Set(['raining', 'rain', 'rainy', 'snowing', 'snow', 'snowy', 'sunny', 'cloudy', 'windy', 'foggy', 'stormy', 'hot', 'cold',
        'warm', 'cool', 'freezing', 'humid', 'dry', 'wet', 'pouring', 'drizzling', 'clear', 'overcast', 'boiling', 'chilly', 'scorching', 'hailing', 'thundering']);
    const MALE = new Set(['man', 'boy', 'father', 'dad', 'brother', 'husband', 'son', 'king', 'mr', 'uncle', 'grandfather', 'sir', 'gentleman', 'nephew', 'boyfriend', 'prince', 'lord', 'guy']);
    const FEMALE = new Set(['woman', 'girl', 'mother', 'mom', 'mum', 'sister', 'wife', 'daughter', 'queen', 'mrs', 'ms', 'miss', 'aunt', 'grandmother', 'lady', 'madam', 'niece', 'girlfriend', 'princess']);
    const PERSONISH = new Set(['person', 'people', 'child', 'kid', 'baby', 'parent', 'friend', 'doctor', 'teacher', 'driver', 'witness', 'officer',
        'suspect', 'student', 'manager', 'neighbor', 'neighbour', 'customer', 'patient', 'lawyer', 'nurse', 'worker', 'owner', 'author', 'player', 'team', 'family', ...MALE, ...FEMALE]);
    const PRONOUNS = {
        he: { g: 'm' }, him: { g: 'm' }, his: { g: 'm' }, himself: { g: 'm' },
        she: { g: 'f' }, her: { g: 'f' }, hers: { g: 'f' }, herself: { g: 'f' },
        it: { g: 'n' }, its: { g: 'n' }, itself: { g: 'n' },
        they: { g: 'p' }, them: { g: 'p' }, their: { g: 'p' }, theirs: { g: 'p' }, themselves: { g: 'p' },
    };
    // Verbs that introduce reported speech or belief: the clause after them
    // ("said [that] he was miserable") is a separate claim with its own subject.
    const SPEECH = new Set(['said', 'says', 'say', 'claimed', 'claims', 'claim', 'told', 'tells', 'stated', 'states', 'reported', 'reports',
        'insisted', 'insists', 'admitted', 'admits', 'noted', 'notes', 'added', 'adds', 'explained', 'explains', 'argued', 'argues',
        'believed', 'believes', 'think', 'thinks', 'thought', 'knew', 'knows', 'swore', 'swears', 'confirmed', 'confirms', 'denied', 'mentioned', 'wrote', 'writes', 'announced',
        'insist', 'admit', 'argue', 'believe', 'know', 'swear', 'confirm', 'deny', 'denies', 'complain', 'complains', 'complained',
        'warn', 'warns', 'warned', 'agree', 'agrees', 'agreed', 'maintain', 'maintains', 'maintained', 'report', 'state', 'note']);
    // Subordinators open a dependent clause whose words are not the claim's
    // own ("The vault was locked when we checked").
    const SUBORD = new Set(['when', 'if', 'after', 'before', 'until', 'unless', 'where', 'which', 'who', 'whom', 'whose', 'whenever', 'once', 'as']);
    const DEICTIC = new Set(['there', 'here', 'then', 'now', 'today', 'thing', 'things', 'lot', 'way']);
    // Time nouns are when, not what: never attributes or aligned words.
    const TIME_WORDS = new Set(['morning', 'afternoon', 'evening', 'night', 'day', 'week', 'month', 'year', 'summer', 'winter', 'spring', 'autumn',
        'fall', 'weekend', 'hour', 'minute', 'moment', 'time', 'noon', 'midnight', 'season', 'decade', 'trip', 'trips']);
    const TIME_MODIFIERS = new Set(['last', 'next', 'past', 'previous', 'coming', 'early', 'late']);
    const DETERMINERS = new Set(['the', 'a', 'an', 'this', 'that', 'these', 'those', 'my', 'your', 'our', 'his', 'her', 'its', 'their']);

    const has = (t, tag) => t.tags.includes(tag);
    const isTime = t => has(t, 'Date') || has(t, 'Duration') || TIME_WORDS.has((t.normal || t.text || '').toLowerCase());
    const isSentenceAdverb = t => has(t, 'Adverb') || /ly$/i.test(t.text) || INTENSIFIERS.has((t.normal || '').toLowerCase());
    const norm = t => (t.normal || t.text || '').toLowerCase().replace(/[^a-z0-9'’-]/g, '');
    const isNeg = t => has(t, 'Negative') || NEGATORS.has(norm(t)) || /n['’]t$/.test(norm(t));
    // compromise tags some time nouns as verbs ("By noon it is loud"): never a verb here.
    const isVerb = t => has(t, 'Verb') && !has(t, 'Pronoun') && !TIME_WORDS.has(norm(t));
    const isAux = t => has(t, 'Auxiliary') || has(t, 'Modal') || ['will', 'would', 'can', 'could', 'may', 'might', 'shall', 'should', 'must', 'do', 'does', 'did', 'has', 'have', 'had'].includes(norm(t));
    const isCopula = t => has(t, 'Copula') || LINKING.has(norm(t));
    const isPossPronoun = (t, next) => has(t, 'Possessive') || (['his', 'her', 'its', 'their', 'my', 'your', 'our'].includes(norm(t)) && next && has(next, 'Noun') && !has(next, 'Pronoun'));
    const endsWithComma = t => /[,;]/.test(t.post || '');
    const isContent = t => (has(t, 'Adjective') || has(t, 'Noun') || (isVerb(t) && !isAux(t) && !isCopula(t)) || has(t, 'Adverb'))
        && !has(t, 'Pronoun') && !has(t, 'Determiner') && !INTENSIFIERS.has(norm(t)) && !QUANTIFIERS.has(norm(t)) && !isNeg(t) && !DETERMINERS.has(norm(t));

    function create(nlp) {
        const singularCache = new Map();
        function singular(word) {
            if (!singularCache.has(word)) {
                let s = word;
                try { const d = nlp(word); if (d.nouns().isPlural().found) s = d.nouns().toSingular().text('normal') || word; } catch (_) { /* keep word */ }
                singularCache.set(word, s);
            }
            return singularCache.get(word);
        }

        // Split a sentence's terms into clause term-lists.
        function clausesOf(terms) {
            const out = [];
            let cur = [];
            const hasVerb = list => list.some(isVerb);
            const startsClause = idx => {
                // Within a few tokens: a subject (noun or pronoun) followed by a verb.
                let seenSubj = false;
                for (let j = idx; j < Math.min(terms.length, idx + 6); j++) {
                    const t = terms[j];
                    if (!seenSubj && (has(t, 'Noun') || has(t, 'Pronoun'))) seenSubj = true;
                    else if (seenSubj && isVerb(t)) return true;
                    else if (!seenSubj && isVerb(t)) return false;
                }
                return false;
            };
            for (let i = 0; i < terms.length; i++) {
                const t = terms[i], n = norm(t);
                if (SPLIT_ALWAYS.has(n) && cur.length) { out.push(cur); cur = []; continue; }
                if (SPLIT_IF_CLAUSE.has(n) && hasVerb(cur) && startsClause(i + 1)) { out.push(cur); cur = []; continue; }
                cur.push(t);
                if (SPEECH.has(n) && i + 1 < terms.length) {
                    const skip = norm(terms[i + 1]) === 'that' ? 1 : 0;
                    if (startsClause(i + 1 + skip)) { out.push(cur); cur = []; i += skip; continue; }
                }
                if (endsWithComma(t) && hasVerb(cur) && i + 1 < terms.length && (/;/.test(t.post) || startsClause(i + 1))) { out.push(cur); cur = []; }
            }
            if (cur.length) out.push(cur);
            return out.filter(c => c.length);
        }

        // Clean an attribute chunk: drop determiners, intensifiers, quantifiers,
        // dates and any prepositional tail.
        function attrText(terms) {
            const keep = [];
            for (let k = 0; k < terms.length; k++) {
                const t = terms[k];
                if (TIME_MODIFIERS.has(norm(t)) && terms[k + 1] && isTime(terms[k + 1])) { k++; continue; }   // "sick last spring"
                if ((has(t, 'Preposition') || norm(t) === 'to') && keep.length) break;
                if ((has(t, 'Determiner') || DETERMINERS.has(norm(t))) && keep.length) break;   // "open the whole afternoon"
                if (isTime(t)) continue;
                if (has(t, 'Determiner') || DETERMINERS.has(norm(t)) || INTENSIFIERS.has(norm(t)) || QUANTIFIERS.has(norm(t))) continue;
                if (has(t, 'Date') || has(t, 'Duration') || isNeg(t) || has(t, 'Conjunction') || has(t, 'Preposition')) continue;
                if (has(t, 'Pronoun') && !has(t, 'Possessive')) continue;
                keep.push(norm(t));
            }
            return keep.filter(Boolean).join(' ');
        }

        function splitOn(terms, pred) {
            const segs = [];
            let cur = [];
            for (const t of terms) {
                if (pred(t)) { if (cur.length) segs.push(cur); cur = []; continue; }
                cur.push(t);
                if (endsWithComma(t)) { segs.push(cur); cur = []; }
            }
            if (cur.length) segs.push(cur);
            return segs;
        }

        function extract(text) {
            const doc = nlp(text);
            const sentences = [], clauses = [], mentions = [], attrs = [];
            const history = [];   // explicit mentions and groups, oldest first, for pronoun resolution
            let weatherId = null;

            function addMention(m) {
                m.id = 'm' + mentions.length;
                mentions.push(m);
                return m;
            }
            function addAttr(a) {
                if (!a.text) return null;
                a.id = 'a' + attrs.length;
                attrs.push(a);
                return a;
            }

            function nounMention(chunk, s, clause, role) {
                // chunk: terms of a noun phrase. Head = noun group before any preposition.
                const lead = [];
                for (const t of chunk) { if (has(t, 'Preposition')) break; lead.push(t); }
                const nouns = lead.filter(t => has(t, 'Noun') && !has(t, 'Pronoun') && !isTime(t) && !/ly$/i.test(t.text));
                if (!nouns.length) return null;
                const isName = nouns.some(t => has(t, 'Person') || has(t, 'ProperNoun') || has(t, 'FirstName') || has(t, 'LastName'));
                const headTerms = isName ? nouns.filter(t => has(t, 'Person') || has(t, 'ProperNoun') || has(t, 'FirstName') || has(t, 'LastName') || /^[A-Z]/.test(t.text)) : [nouns[nouns.length - 1]];
                const head = headTerms.map(norm).join(' ');
                const key = isName ? head : singular(head);
                const g = nouns.some(t => has(t, 'MaleName') || MALE.has(norm(t))) ? 'm' : nouns.some(t => has(t, 'FemaleName') || FEMALE.has(norm(t))) ? 'f' : null;
                const person = isName || nouns.some(t => has(t, 'Person') || has(t, 'Actor') || PERSONISH.has(singular(norm(t))));
                const m = addMention({
                    s, clause, role, kind: isName ? 'name' : 'noun',
                    text: chunk.filter(t => !has(t, 'Determiner') && !DETERMINERS.has(norm(t)) && !(has(t, 'Adverb') && !has(t, 'Noun'))).map(t => t.text).join(' ').replace(/[,;.]+$/, ''),
                    head, key, person, gender: g, plural: nouns.some(t => has(t, 'Plural')) && !isName, antecedents: null,
                });
                // Attributive adjectives: "the broken car" asserts "broken" of the car.
                for (const t of lead) if (has(t, 'Adjective') && !QUANTIFIERS.has(norm(t)) && !INTENSIFIERS.has(norm(t)))
                    addAttr({ s, clause, text: norm(t), neg: false, mention: m.id, via: 'attributive' });
                history.push({ ids: [m.id], person, gender: g, plural: m.plural, s, role, kind: m.kind });
                mentionCount.set(key, (mentionCount.get(key) || 0) + 1);
                return m;
            }

            // Salience: recent sentences count most, then how often the entity
            // has been mentioned (explicitly or through pronouns), then
            // whether it was a subject. "The laptop ... It runs ... the
            // screen is bright. After a week it was heavy" -> the laptop.
            const mentionCount = new Map();
            const keyOf = ids => ids.map(id => { const m = mentions.find(x => x.id === id); return m.key || m.id; }).join('+');
            function resolve(word, s) {
                const p = PRONOUNS[word];
                const fits = h => (p.g === 'm' && h.person && h.gender !== 'f' && !h.plural) || (p.g === 'f' && h.person && h.gender !== 'm' && !h.plural)
                    || (p.g === 'n' && !h.person && !h.plural) || (p.g === 'p' && h.plural);
                let best = null, bestScore = -Infinity;
                for (let i = history.length - 1; i >= 0; i--) {
                    const h = history[i];
                    if (s - h.s > 3) break;
                    if (h.kind === 'time' || !fits(h)) continue;
                    const score = -(s - h.s) + 0.5 * Math.min(4, mentionCount.get(keyOf(h.ids)) || 1) + (h.role === 'subject' ? 0.5 : 0) + i * 1e-3;
                    if (score > bestScore) { best = h; bestScore = score; }
                }
                if (best) return best.ids;
                // Fallbacks: "they" for a singular non-person collective, "it" for anything non-person.
                for (let i = history.length - 1; i >= 0; i--) {
                    const h = history[i];
                    if (s - h.s > 3) break;
                    if (p.g === 'p' && h.kind !== 'time') return h.ids;
                }
                return null;
            }

            const json = doc.json();
            json.forEach((sent, s) => {
                sentences.push({ i: s, text: sent.text.trim() });
                let prevSubjects = [];
                for (const cterms of clausesOf(sent.terms)) {
                    const cid = 'c' + clauses.length;
                    const clause = { id: cid, s, text: cterms.map(t => (t.pre || '') + t.text + (t.post || '')).join('').trim().replace(/^[,;\s]+|[,;\s]+$/g, ''), neg: false, subjects: [], attrs: [], content: [] };
                    clauses.push(clause);

                    // Strip leading connectives and adverbs.
                    let terms = cterms.slice();
                    while (terms.length > 1 && (has(terms[0], 'Conjunction') || isSentenceAdverb(terms[0]) || (has(terms[0], 'Preposition') && terms.findIndex(isVerb) > 0))) {
                        // A leading prepositional phrase ("After a week it was ...") is dropped up to its noun.
                        if (has(terms[0], 'Preposition')) { terms.shift(); while (terms.length > 1 && !has(terms[0], 'Noun') && !isVerb(terms[0])) terms.shift(); if (terms.length > 1 && has(terms[0], 'Noun') && !has(terms[0], 'Pronoun') && (has(terms[1], 'Pronoun') || has(terms[1], 'Determiner') || has(terms[1], 'Noun'))) terms.shift(); continue; }
                        terms.shift();
                    }

                    let v = terms.findIndex(isVerb);
                    // Verb group: verbs, negators and intensifiers from v on.
                    let ve = v;
                    if (v >= 0) while (ve + 1 < terms.length && (isVerb(terms[ve + 1]) || isNeg(terms[ve + 1]) || INTENSIFIERS.has(norm(terms[ve + 1])))) ve++;
                    const group = v >= 0 ? terms.slice(v, ve + 1) : [];
                    clause.neg = group.some(isNeg);
                    const copula = group.some(isCopula);
                    const pred = v >= 0 ? terms.slice(ve + 1) : [];
                    const subjRegion = v >= 0 ? terms.slice(0, v) : terms;

                    // Time anchors in the clause ("today", "this morning").
                    const anchors = [];
                    for (const t of terms) if (has(t, 'Date') && !has(t, 'Duration')) {
                        const key = norm(t);
                        anchors.push(addMention({ s, clause: cid, role: 'anchor', kind: 'time', text: t.text, head: key, key, person: false, gender: null, plural: false, antecedents: null }));
                    }

                    // Subjects.
                    let subjects = [];
                    const region = subjRegion.filter(t => !has(t, 'Date'));
                    for (const chunk of splitOn(region, t => norm(t) === 'and' || norm(t) === 'or')) {
                        const pron = chunk.find((t, i) => has(t, 'Pronoun') && PRONOUNS[norm(t)] && !isPossPronoun(t, chunk[i + 1]));
                        if (pron) {
                            const word = norm(pron);
                            // Weather "it": no antecedent needed, the clause is about the weather.
                            const predWords = pred.concat(group).map(norm);
                            if (word === 'it' && predWords.some(w => WEATHER.has(w)) && (anchors.length || predWords.some(w => /ing$/.test(w) && WEATHER.has(w)))) {
                                if (anchors.length) subjects.push(...anchors);
                                else {
                                    if (!weatherId) weatherId = addMention({ s, clause: cid, role: 'subject', kind: 'weather', text: 'weather', head: 'weather', key: 'weather', person: false, gender: null, plural: false, antecedents: null }).id;
                                    subjects.push(mentions.find(m => m.id === weatherId));
                                }
                                continue;
                            }
                            const ante = resolve(word, s);
                            if (ante) {
                                mentionCount.set(keyOf(ante), (mentionCount.get(keyOf(ante)) || 0) + 1);
                                // The pronoun is a fresh subject mention of its antecedent.
                                const h0 = history.slice().reverse().find(h => keyOf(h.ids) === keyOf(ante));
                                history.push(Object.assign({}, h0, { s, role: 'subject' }));
                            }
                            subjects.push(addMention({ s, clause: cid, role: 'subject', kind: 'pronoun', text: pron.text, head: word, key: null, person: PRONOUNS[word].g === 'm' || PRONOUNS[word].g === 'f', gender: null, plural: PRONOUNS[word].g === 'p', antecedents: ante }));
                        } else {
                            const m = nounMention(chunk, s, cid, 'subject');
                            if (m) subjects.push(m);
                        }
                    }
                    if (subjects.length > 1) history.push({ ids: subjects.map(m => m.antecedents || [m.id]).flat(), person: subjects.every(m => m.person), gender: null, plural: true, s, role: 'subject', kind: 'group' });
                    if (!subjects.length && !anchors.length) subjects = prevSubjects;   // elided subject: "... and was tired"
                    if (!subjects.length) subjects = anchors;
                    clause.subjects = subjects.map(m => m.id);
                    prevSubjects = subjects;

                    // Predicate-side content words for the claim-alignment method.
                    // Subject nouns are left out: they are what the claim is
                    // about, which the claim embedding already carries, and
                    // negation must not flip them.
                    // pos: A = adjective, adverb or a participle/gerund used as one
                    // ("was closed", "be raining"); V = action verb; N = noun.
                    const posOf = t => (has(t, 'Adjective') || has(t, 'Adverb')) ? 'A'
                        : isVerb(t) ? ((has(t, 'Gerund') || copulaGroup) ? 'A' : 'V') : 'N';
                    const copulaGroup = group.some(isCopula);
                    const own = [];
                    for (const t of (v >= 0 ? group.concat(pred) : [])) { if (SUBORD.has(norm(t))) break; own.push(t); }
                    clause.content = own.filter(t => isContent(t) && !isTime(t) && !SPEECH.has(norm(t)) && !DEICTIC.has(norm(t)))
                        .map(t => ({ text: norm(t), neg: clause.neg, pos: posOf(t) })).filter(c => c.text.length > 1);
                    // The clause with pronouns replaced by their antecedents, for embedding.
                    clause.resolved = clause.text;
                    for (const m of subjects) if (m.kind === 'pronoun' && m.antecedents && m.antecedents.length) {
                        const ante = m.antecedents.map(id => mentions.find(x => x.id === id).text).join(' and ');
                        clause.resolved = clause.resolved.replace(new RegExp('\\b' + m.text + '\\b'), ante);
                    }

                    if (v < 0) continue;
                    // A bare speech verb ("The manager said") asserts nothing about its subject.
                    if (!copula && group.every(t => isAux(t) || isNeg(t) || SPEECH.has(norm(t)) || INTENSIFIERS.has(norm(t))) && !attrText(pred)) continue;
                    // Attributes asserted by the predicate.
                    const texts = [];
                    if (copula) {
                        // A participle in the verb group is itself the attribute: "will be raining", "was closed".
                        const part = group.filter(t => isVerb(t) && !isAux(t) && !isCopula(t));
                        if (part.length) texts.push(norm(part[part.length - 1]));
                        for (const seg of splitOn(pred, t => ['and', 'or', 'nor'].includes(norm(t)))) {
                            const negSeg = seg.some(t => norm(t) === 'no');
                            const txt = attrText(seg);
                            if (txt) texts.push(negSeg ? { text: txt, neg: true } : txt);
                        }
                    } else {
                        const main = group.filter(t => !isAux(t) && !isNeg(t) && !INTENSIFIERS.has(norm(t)));
                        const verb = main.length ? norm(main[main.length - 1]) : norm(group[group.length - 1]);
                        const obj = attrText(pred);
                        texts.push(obj ? verb + ' ' + obj : verb);
                        // Single adjective/adverb complements stand alone too: "arrived late" also asserts "late".
                        for (let k = 0; k < pred.length; k++) {
                            const t = pred[k], nx = pred[k + 1];
                            if (has(t, 'Preposition')) break;
                            if (nx && (has(nx, 'Noun') || has(nx, 'Adjective'))) continue;   // attributive, belongs to the object
                            if ((has(t, 'Adjective') || has(t, 'Adverb')) && !INTENSIFIERS.has(norm(t)) && !QUANTIFIERS.has(norm(t)) && !has(t, 'Date')) texts.push(norm(t));
                        }
                        // Object noun phrases are antecedents for later pronouns: "He bought a car. It was red."
                        const objChunk = [];
                        for (const t of pred) { if (has(t, 'Preposition') && objChunk.length) break; objChunk.push(t); }
                        if (objChunk.some(t => has(t, 'Noun') && !has(t, 'Pronoun') && !has(t, 'Date'))) nounMention(objChunk, s, cid, 'object');
                    }
                    const seen = new Set();
                    for (const x of texts) {
                        const t = typeof x === 'string' ? x : x.text, neg = clause.neg !== (typeof x === 'object' && x.neg);
                        if (!t || seen.has(t)) continue;
                        seen.add(t);
                        for (const m of subjects) {
                            const a = addAttr({ s, clause: cid, text: t, neg, mention: m.id, via: m.kind === 'time' ? 'anchor' : 'subject' });
                            if (a) clause.attrs.push(a.id);
                        }
                        // Time anchors in a clause with another subject also carry its attributes.
                        if (!subjects.includes(anchors[0])) for (const an of anchors) {
                            const a = addAttr({ s, clause: cid, text: t, neg, mention: an.id, via: 'anchor' });
                            if (a) clause.attrs.push(a.id);
                        }
                    }
                }
            });
            return { sentences, clauses, mentions, attrs };
        }

        return { extract };
    }

    return { createExtractor: create };
}));
