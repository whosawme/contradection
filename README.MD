# CONTRADECTION 
a method for detetcing contradictions in text, by,,
- extracting `subject:attribute` pairs,  
- resolving multi instances of subjects/objects references,  
- solving for opposing attributes, 


## Processing 

The CONTRADECTION is an open source research library and methodology is currently designed to run through a pipeline of sequential steps.

### 1. Subject-Attribute Extraction
Using dependency parsing with spaCy, the system extracts subject-attribute pairs from text:
- Identifies subjects (including temporal subjects like "today", "week")
- Extracts associated attributes (adjectives, verbs, modifiers)
- Handles complex grammatical structures including copula constructions

**Example:**
- Input: "The weather today is perfect with clear blue skies."
- Extracted: `Subject: "today" | Attributes: ["perfect", "clear"]`

### 2. Coreference Resolution
Groups related subjects using multiple techniques:
- **Basic Pipeline**: Uses spaCy's coreference resolution to link pronouns and entity mentions
- **Enhanced Pipeline**: Employs transformer-based embeddings (Sentence-BERT) for semantic similarity
- Clusters subjects that refer to the same entity across sentences

### 3. Contradiction Detection
Identifies opposing attributes through semantic analysis:
- Computes cosine similarity between attribute embeddings
- Maintains a curated antonym dictionary for domain-specific contradictions
- Uses contextual embeddings for nuanced understanding
- Configurable threshold (default: -0.3) for contradiction sensitivity

**Example Contradiction Detected:**
- Sentence 1: "Today it will be raining all day."
- Sentence 2: "The pavement of the driveway today is so hot and dry."
- Contradiction: `raining` vs `dry` (similarity score: -1.0)

## Key Features

### Core Capabilities
- **Dependency Parsing**: Accurate extraction of grammatical relationships
- **Multi-Model Architecture**: Supports both traditional NLP and transformer models
- **Visualization Tools**: 
  - Network graphs showing subject-attribute relationships
  - Similarity matrices with heatmap visualization
  - Interactive contradiction highlighting

### Enhanced Pipeline Features
- **Transformer Integration**: Uses Sentence-BERT for contextual embeddings
- **Advanced Coreference**: Enhanced entity resolution with semantic similarity
- **Performance Metrics**: Built-in evaluation with precision, recall, and F1 scores

## Implementation

The library is implemented in Python with a modular architecture:

### Core Classes

```python
SubjectAttributeExtractor  # Extracts subject-attribute pairs
CoreferenceResolver        # Groups coreferent mentions
ContradictionDetector      # Identifies contradictions
ContradectionPipeline      # Orchestrates the full workflow
```

### Enhanced Classes (with transformers)

```python
EnhancedCoreferencResolver     # Uses BERT embeddings
EnhancedContradictionDetector  # Contextual contradiction detection  
EnhancedContradectionPipeline  # Full pipeline with visualization
```

## Technical Stack

- **spaCy**: Core NLP processing and dependency parsing
- **Coreferee**: Coreference resolution
- **Transformers**: HuggingFace models for enhanced analysis
- **Sentence-Transformers**: Semantic similarity computations
- **NetworkX**: Visualization of subject-attribute networks
- **NumPy/Pandas**: Data processing and analysis

## Example Usage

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

## Performance

Current evaluation metrics on test corpora:
- Handles weather, temporal, and factual contradictions
- Configurable sensitivity through threshold adjustment
- Scalable to large document collections



## Development Status

This is an active research project exploring advanced contradiction detection methodologies. The current implementation includes:
- ✅ Basic contradiction detection pipeline
- ✅ Enhanced pipeline with transformer models
- ✅ Visualization and analysis tools
- ✅ Evaluation framework
- 🚧 Web interface (in development)
- 🚧 Large-scale corpus processing optimizations

