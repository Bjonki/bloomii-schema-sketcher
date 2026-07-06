/**
 * Hardware Knowledge Lake + RAG — shared types.
 *
 * Mirrors the backend Pydantic models in `backend/app/knowledge/`. Hardware
 * engineering scope only. The frontend holds no Azure secrets and never
 * generates embeddings — all retrieval/synthesis happens on the backend.
 */

export type KnowledgeArtifactType =
  // Bloomii internal artifacts
  | "hardware_brief"
  | "schematic_export"
  | "component_mapping"
  | "bom"
  | "pcb_constraints"
  | "fmea"
  | "test_plan"
  | "bringup_log"
  | "firmware"
  | "telemetry_contract"
  | "expert_feedback"
  | "compliance_notes"
  | "revision_release_notes"
  // External technical documents (user-provided / allowed only)
  | "datasheet"
  | "app_note"
  | "esp32_module_doc"
  | "sensor_doc"
  | "connector_datasheet"
  | "regulator_datasheet"
  | "kicad_skidl_doc"
  | "manufacturing_guideline"
  | "compliance_advisor_note"
  | "enclosure_material_note"
  | "image"
  | "other";

export type ArtifactSource = "uploaded" | "generated" | "imported" | "mcp" | "manual";
export type ParseStatus = "not_parsed" | "parsing" | "parsed" | "failed";
export type IndexStatus = "not_indexed" | "indexing" | "indexed" | "failed";
export type EmbeddingStatus = "pending" | "embedded" | "fallback" | "failed";

export type RagScope =
  | "current_revision"
  | "all_revisions"
  | "datasheets_only"
  | "internal_artifacts_only"
  | "expert_feedback_only"
  | "fmea_tests_only"
  | "components_only"
  | "manufacturing_only"
  | "custom";

export type AnswerStyle = "concise" | "engineering_review" | "risk_analysis" | "action_plan";
export type SearchMode = "hybrid" | "vector" | "keyword";
export type Confidence = "low" | "medium" | "high";

export interface KnowledgeArtifact {
  id: string;
  projectId: string;
  artifactType: KnowledgeArtifactType;
  filename: string;
  contentType: string;
  source: ArtifactSource;
  blobPath: string;
  hash: string;
  revisionId: string;
  parseStatus: ParseStatus;
  indexStatus: IndexStatus;
  chunkCount: number;
  tags: string[];
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface SourceCitation {
  artifactId: string;
  filename: string;
  artifactType: KnowledgeArtifactType;
  sectionTitle: string | null;
  pageNumber: number | null;
  revisionId: string;
}

export interface KnowledgeChunk {
  id: string;
  artifactId: string;
  projectId: string;
  chunkIndex: number;
  text: string;
  sectionTitle: string | null;
  pageNumber: number | null;
  tokenCount: number;
  embeddingStatus: EmbeddingStatus;
  metadata: Record<string, unknown>;
  sourceCitation: SourceCitation | null;
}

export interface SearchFilters {
  artifactTypes: KnowledgeArtifactType[];
  revisionId: string | null;
  tags: string[];
}

export interface SearchRequest {
  projectId: string;
  query: string;
  topK: number;
  mode: SearchMode;
  filters: SearchFilters;
}

export interface RetrievedChunk {
  id: string;
  artifactId: string;
  artifactType: KnowledgeArtifactType;
  filename: string;
  title: string;
  sectionTitle: string | null;
  pageNumber: number | null;
  revisionId: string;
  text: string;
  score: number;
  citation: SourceCitation;
}

export interface SearchResponse {
  results: RetrievedChunk[];
  mode: SearchMode;
  usedVector: boolean;
  usedSemanticRerank: boolean;
}

export interface RagQuery {
  projectId: string;
  query: string;
  scope: RagScope;
  topK: number;
  filters: SearchFilters;
  requireCitations: boolean;
  answerStyle: AnswerStyle;
  revisionId: string | null;
}

export interface RagAnswer {
  answer: string;
  citations: SourceCitation[];
  retrievedChunks: RetrievedChunk[];
  confidence: Confidence;
  limitations: string[];
  suggestedNextActions: string[];
  usedFallback: boolean;
  scope: RagScope;
}

export interface KnowledgeIndexStatus {
  projectId: string;
  indexName: string;
  searchConfigured: boolean;
  embeddingConfigured: boolean;
  documentIntelligenceConfigured: boolean;
  artifactCount: number;
  indexedArtifactCount: number;
  chunkCount: number;
  pendingArtifacts: number;
  failedArtifacts: number;
}

export interface IngestResult {
  artifactId: string;
  parseStatus: ParseStatus;
  indexStatus: IndexStatus;
  chunkCount: number;
  embeddedChunks: number;
  tablesExtracted: number;
  error: string | null;
}

/** Kinds of engineering records that can be created from a RAG answer. */
export type KnowledgeActionKind =
  | "add_risk"
  | "add_fmea"
  | "add_test_case"
  | "add_expert_feedback"
  | "add_component_note"
  | "add_pcb_constraint";

export const ARTIFACT_TYPE_LABELS: Record<KnowledgeArtifactType, string> = {
  hardware_brief: "Hardware brief",
  schematic_export: "Schematic export",
  component_mapping: "Component mapping",
  bom: "BOM",
  pcb_constraints: "PCB constraints",
  fmea: "FMEA",
  test_plan: "Test plan",
  bringup_log: "Bring-up log",
  firmware: "Firmware",
  telemetry_contract: "Telemetry contract",
  expert_feedback: "Expert feedback",
  compliance_notes: "Compliance notes",
  revision_release_notes: "Revision release notes",
  datasheet: "Datasheet",
  app_note: "Application note",
  esp32_module_doc: "ESP32 module doc",
  sensor_doc: "Sensor doc",
  connector_datasheet: "Connector datasheet",
  regulator_datasheet: "Regulator datasheet",
  kicad_skidl_doc: "KiCad/SKiDL doc",
  manufacturing_guideline: "Manufacturing guideline",
  compliance_advisor_note: "Compliance advisor note",
  enclosure_material_note: "Enclosure/material note",
  image: "Image",
  other: "Other",
};

export const ARTIFACT_TYPE_OPTIONS: { value: KnowledgeArtifactType; label: string }[] = (
  Object.keys(ARTIFACT_TYPE_LABELS) as KnowledgeArtifactType[]
).map((v) => ({ value: v, label: ARTIFACT_TYPE_LABELS[v] }));

export const RAG_PRESET_QUESTIONS: string[] = [
  "What are the key unresolved hardware risks?",
  "What does the datasheet say about antenna keepout?",
  "Which expert feedback affects PCB prep?",
  "Which FMEA risks lack tests?",
  "What do we know about soil probe connector durability?",
  "What components still need exact part selection?",
  "What tests should happen before greenhouse deployment?",
];

export const DEFAULT_SEARCH_FILTERS: SearchFilters = { artifactTypes: [], revisionId: null, tags: [] };
