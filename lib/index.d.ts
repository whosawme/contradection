export interface DetectOptions {
  /** Which methods run. Default both. */
  methods?: ('graph' | 'claims')[];
  /** Object:attribute graph. Defaults: threshold -0.4, gate 0.55, merge 0.82. */
  graph?: { threshold?: number; gate?: number; merge?: number };
  /** Claim alignment. Defaults: threshold -0.4, gate 0.6, topic 0.55. */
  claims?: { threshold?: number; gate?: number; topic?: number };
  /** detectAcross only: keep pairs whose two sides come from different texts. */
  crossOnly?: boolean;
  onProgress?: (done: number, total: number) => void;
}

export interface Contradiction<Id = number | string> {
  method: 'graph' | 'claims';
  /** The object both attributes belong to (graph method), else null. */
  object: string | null;
  a: string;
  b: string;
  /** Opposition cosine, -1 (opposite) to +1 (same). */
  score: number;
  /** Raw cosine of the two attributes (graph) or of the two claims (claims). */
  relatedness: number;
  sentences: [string, string];
  clauses: [string, string];
  sentenceIndex: [number, number];
  /** detectAcross only: the id of the text each side came from. */
  docs?: [Id, Id];
}

export interface Detection<Id = number | string> {
  contradictory: boolean;
  contradictions: Contradiction<Id>[];
  objects: { label: string; attributes: string[] }[];
  stats: { sentences: number; claims: number; objects: number };
}

export interface DetectorConfig {
  /** compromise. Loaded for you when omitted. */
  nlp?: unknown;
  /** transformers.js `pipeline`. Loaded for you when omitted. */
  pipeline?: unknown;
  /** Extra options for the feature-extraction pipeline (device, progress_callback, ...). */
  pipelineOptions?: Record<string, unknown>;
  /** Your own embedder for the model in `MODEL`: unit-length vectors, one per text. */
  embed?: (texts: string[]) => Promise<ArrayLike<number>[]>;
  /** Another opposition projection for the same model (ablations, retrained weights). */
  weights?: unknown;
  batchSize?: number;
  cacheSize?: number;
}

export interface Detector {
  model: typeof MODEL;
  defaults: Required<Omit<DetectOptions, 'onProgress'>>;
  detect(text: string, options?: DetectOptions): Promise<Detection>;
  detectAcross<Id extends number | string = number>(docs: (string | { id?: Id; text: string })[], options?: DetectOptions): Promise<Detection<Id>>;
  compare(a: string, b: string): Promise<{ raw: number; polar: number }>;
}

export function createDetector(config?: DetectorConfig): Promise<Detector>;
export const DEFAULTS: Required<Omit<DetectOptions, 'onProgress'>>;
export const MODEL: { id: string; dtype: string; pooling: string; dim: number };
