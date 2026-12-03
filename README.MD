# CONTRADECTION
a method for detecting contradictions in text, by,,
- extracting `object:attribute` pairs,
- resolving multiple references to the same object (names, "he", "it", "they"),
- solving for opposing attributes,

all scored with an embedding model. The web page runs both methods below in
the browser; `cli.mjs` runs them in Node.

**Live:** [contradection.com](https://contradection.com) · [loopstream.ai/contradection](https://loopstream.ai/contradection/) · the same page also deploys to its own Cloudflare Worker with `scripts/ship`.

## Methods

Both methods share one score, the **opposition cosine** (`src/opposition.js`).

Raw sentence embeddings put opposites *close together*: with
bge-small-en-v1.5, hot/cold has cosine 0.69 and wet/dry 0.78, because
antonyms appear in the same contexts. A plain cosine threshold of -0.3
therefore never fires on real antonyms. The opposition cosine splits the job
in two:

- **gate (relatedness):** the raw cosine must clear a threshold, so the two
  attributes are about the same dimension of meaning (temperature, openness,
  noise, ...). Unrelated attributes ("tall", "hungry") never count.
- **polarity:** the cosine after a learned linear projection of the frozen
  embeddings (384 → 16, `src/opposition-weights.js`, trained by
  `training/train.mjs` on the antonym and synonym pairs in
  `training/pairs.js`). In the projected space opposites land near -1, the
  same end of a dimension near +1. hot/cold: raw 0.69 → -0.68; hot/warm:
  raw 0.84 → +0.58.

Negation flips polarity ("happy" vs "not happy" → -1). A negated attribute only
contradicts a near-synonym of itself (raw ≥ 0.75), so "not closed" does not
contradict "open".

### 1 · Object : attribute graph

`src/extract.js`, `src/graph.js`

1. **Extraction.** Each sentence is split into clauses (on *but*, *although*,
   *while*, clause-joining *and*, and reported speech: "the guard said [that]
   it was open"). In each clause the subject noun phrase(s), the verb group
   (copula or action, negated or not) and the asserted attributes are found
   from part-of-speech tags (compromise). Attributive adjectives count too
   ("the broken car").
2. **Object reconciliation.** Mentions become one graph node when they share a
   head noun ("the car" / "car"), when one name extends another ("John" /
   "John Smith"), or when their embeddings are close enough (*object merge*
   slider: "car" / "vehicle"). Pronouns (he/she/it/they and their forms)
   resolve to an earlier mention by gender, number, person-ness and salience
   (recency, mention count, subject role), and their attributes land on that
   node. Weather "it" ("it will be raining") attaches to the clause's time
   anchor ("today") or to a shared *weather* node.
3. **Detection.** Every pair of attributes on the same node, from different
   clauses, is scored; a pair is a contradiction when relatedness ≥ gate and
   opposition cosine ≤ threshold. All three thresholds are sliders.

### 2 · Claim alignment

`src/align.js`

No graph and no object merging. Every clause is a claim, embedded whole (with
pronouns optionally replaced by their antecedents). Two claims are compared
when their embeddings put them on the same topic (*claim topic* slider). Their
predicate words are then aligned within a part of speech (adjective with
adjective, verb with verb, noun with noun), each pair scored with the same
opposition cosine. A claim pair's score is its most opposed aligned word pair.

It complements the graph. It needs no subject to be found or merged, so it
still works when the parse or the coreference misses: in the story sample it
finds "spacious" vs "cramped" between *the house* and *its rooms*, which the
graph keeps as separate objects. The graph is stronger where the same object
is referred to differently: it finds John "calm" vs "nervous" across "He was
calm" and "John was nervous".

## Calibration

Measured on pairs held out from training (one in five, split by pair;
`training/train.mjs` with `FULL=0`). The shipped weights are then trained on
all pairs (`FULL=1`), so pairs from the list score better than this.

| gate | threshold | antonyms caught | synonyms flagged | unrelated flagged |
|---|---|---|---|---|
| 0.50 | -0.3 | 69% | 1% | 11% |
| 0.55 | -0.3 | 63% | 0% | 2% |
| 0.55 | -0.4 | 56% | 0% | 2% |
| 0.55 | -0.5 | 44% | 0% | 1% |

Defaults: graph gate 0.55, threshold -0.40, object merge 0.82; claim
alignment word gate 0.60 (it compares many more word pairs per claim pair),
threshold -0.40, topic 0.55.

Known limits: some opposites have low raw similarity (excellent/terrible
0.47), so they sit under the default gate; lower the gate to catch them. The
extraction is rule-based English and misses complex syntax. Pronoun
resolution is a salience heuristic, not a trained resolver.

## Running it

```bash
npm install
node cli.mjs --sample witness          # samples: weather, witness, review, story
node cli.mjs "The vault was locked. Later the guard said it was open."
node cli.mjs --json --threshold -0.3 --gate 0.5 "..."
npm test                               # both methods end to end on the samples
npm run train                          # refit the projection (FULL=1 for the shipped weights)
```

The page is static: serve the repo root and open `index.html`. The model
(Xenova/bge-small-en-v1.5, q8, ~34 MB) downloads once from Hugging Face and
is cached by the browser; compromise and transformers.js load from jsDelivr.

## Citation

The approach was first presented in:

> Houssami, R. (2017). *Contradection: Detecting Contradictions in Text*.
> Poster, GW Research Days, Center for Intelligent Systems Research, The
> George Washington University.
> https://scholarspace.library.gwu.edu/work/9593tv55w

## Original design notes (Python pipeline)

The first write-up of the method, kept for reference. It describes a spaCy and
Sentence-BERT pipeline whose code is not in this repository; the JavaScript
implementation above follows the same three steps.

a method for detetcing contradictions in text, by,,
- extracting `subject:attribute` pairs,  
- resolving multi instances of subjects/objects references,  
- solving for opposing attributes, 


### Processing 

The CONTRADECTION is an open source research library and methodology is currently designed to run through a pipeline of sequential steps.

#### 1. Subject-Attribute Extraction
Using dependency parsing with spaCy, the system extracts subject-attribute pairs from text:
- Identifies subjects (including temporal subjects like "today", "week")
- Extracts associated attributes (adjectives, verbs, modifiers)
- Handles complex grammatical structures including copula constructions

**Example:**
- Input: "The weather today is perfect with clear blue skies."
- Extracted: `Subject: "today" | Attributes: ["perfect", "clear"]`

#### 2. Coreference Resolution
Groups related subjects using multiple techniques:
- **Basic Pipeline**: Uses spaCy's coreference resolution to link pronouns and entity mentions
- **Enhanced Pipeline**: Employs transformer-based embeddings (Sentence-BERT) for semantic similarity
- Clusters subjects that refer to the same entity across sentences

#### 3. Contradiction Detection
Identifies opposing attributes through semantic analysis:
- Computes cosine similarity between attribute embeddings
- Maintains a curated antonym dictionary for domain-specific contradictions
- Uses contextual embeddings for nuanced understanding
- Configurable threshold (default: -0.3) for contradiction sensitivity

**Example Contradiction Detected:**
- Sentence 1: "Today it will be raining all day."
- Sentence 2: "The pavement of the driveway today is so hot and dry."
- Contradiction: `raining` vs `dry` (similarity score: -1.0)

### Key Features

#### Core Capabilities
- **Dependency Parsing**: Accurate extraction of grammatical relationships
- **Multi-Model Architecture**: Supports both traditional NLP and transformer models
- **Visualization Tools**: 
  - Network graphs showing subject-attribute relationships
  - Similarity matrices with heatmap visualization
  - Interactive contradiction highlighting

#### Enhanced Pipeline Features
- **Transformer Integration**: Uses Sentence-BERT for contextual embeddings
- **Advanced Coreference**: Enhanced entity resolution with semantic similarity
- **Performance Metrics**: Built-in evaluation with precision, recall, and F1 scores

### Implementation

The library is implemented in Python with a modular architecture:

#### Core Classes

```python
SubjectAttributeExtractor  # Extracts subject-attribute pairs
CoreferenceResolver        # Groups coreferent mentions
ContradictionDetector      # Identifies contradictions
ContradectionPipeline      # Orchestrates the full workflow
```

#### Enhanced Classes (with transformers)

```python
EnhancedCoreferencResolver     # Uses BERT embeddings
EnhancedContradictionDetector  # Contextual contradiction detection  
EnhancedContradectionPipeline  # Full pipeline with visualization
```

### Technical Stack

- **spaCy**: Core NLP processing and dependency parsing
- **Coreferee**: Coreference resolution
- **Transformers**: HuggingFace models for enhanced analysis
- **Sentence-Transformers**: Semantic similarity computations
- **NetworkX**: Visualization of subject-attribute networks
- **NumPy/Pandas**: Data processing and analysis

### Example Usage

```python
from contradection import ContradectionPipeline

# Initialize pipeline
pipeline = ContradectionPipeline(contradiction_threshold=-0.3)

# Process text corpus
texts = [
    "The meeting is scheduled for 3 PM this afternoon.",
    "John said the meeting was cancelled for today."
]

# Detect contradictions
contradictions, results = pipeline.process(texts, verbose=True)
pipeline.display_contradictions(contradictions)
```

### Performance

Current evaluation metrics on test corpora:
- Handles weather, temporal, and factual contradictions
- Configurable sensitivity through threshold adjustment
- Scalable to large document collections



### Development Status

This is an active research project exploring advanced contradiction detection methodologies. The current implementation includes:
- ✅ Basic contradiction detection pipeline
- ✅ Enhanced pipeline with transformer models
- ✅ Visualization and analysis tools
- ✅ Evaluation framework
- 🚧 Web interface (in development)
- 🚧 Large-scale corpus processing optimizations
