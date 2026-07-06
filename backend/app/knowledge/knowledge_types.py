"""Hardware Knowledge Lake — data models.

Private, project-scoped hardware knowledge lake for Bloomii internal artifacts
and user-provided external technical documents. Hardware-engineering scope only.

Copyright/access: only documents the user uploads, owns, generates, or is
explicitly allowed to use are ingested. Nothing is scraped.
"""

from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from uuid import uuid4

from pydantic import BaseModel, Field


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def gen_id(prefix: str) -> str:
    return f"{prefix}_{uuid4().hex[:12]}"


# --------------------------------------------------------------------- enums --
class KnowledgeArtifactType(str, Enum):
    # Bloomii internal artifacts
    HARDWARE_BRIEF = "hardware_brief"
    SCHEMATIC_EXPORT = "schematic_export"
    COMPONENT_MAPPING = "component_mapping"
    BOM = "bom"
    PCB_CONSTRAINTS = "pcb_constraints"
    FMEA = "fmea"
    TEST_PLAN = "test_plan"
    BRINGUP_LOG = "bringup_log"
    FIRMWARE = "firmware"
    TELEMETRY_CONTRACT = "telemetry_contract"
    EXPERT_FEEDBACK = "expert_feedback"
    COMPLIANCE_NOTES = "compliance_notes"
    REVISION_RELEASE_NOTES = "revision_release_notes"
    # External technical documents (user-provided / allowed only)
    DATASHEET = "datasheet"
    APP_NOTE = "app_note"
    ESP32_MODULE_DOC = "esp32_module_doc"
    SENSOR_DOC = "sensor_doc"
    CONNECTOR_DATASHEET = "connector_datasheet"
    REGULATOR_DATASHEET = "regulator_datasheet"
    KICAD_SKIDL_DOC = "kicad_skidl_doc"
    MANUFACTURING_GUIDELINE = "manufacturing_guideline"
    COMPLIANCE_ADVISOR_NOTE = "compliance_advisor_note"
    ENCLOSURE_MATERIAL_NOTE = "enclosure_material_note"
    IMAGE = "image"
    OTHER = "other"


INTERNAL_ARTIFACT_TYPES = {
    KnowledgeArtifactType.HARDWARE_BRIEF,
    KnowledgeArtifactType.SCHEMATIC_EXPORT,
    KnowledgeArtifactType.COMPONENT_MAPPING,
    KnowledgeArtifactType.BOM,
    KnowledgeArtifactType.PCB_CONSTRAINTS,
    KnowledgeArtifactType.FMEA,
    KnowledgeArtifactType.TEST_PLAN,
    KnowledgeArtifactType.BRINGUP_LOG,
    KnowledgeArtifactType.FIRMWARE,
    KnowledgeArtifactType.TELEMETRY_CONTRACT,
    KnowledgeArtifactType.EXPERT_FEEDBACK,
    KnowledgeArtifactType.COMPLIANCE_NOTES,
    KnowledgeArtifactType.REVISION_RELEASE_NOTES,
}

DATASHEET_TYPES = {
    KnowledgeArtifactType.DATASHEET,
    KnowledgeArtifactType.APP_NOTE,
    KnowledgeArtifactType.ESP32_MODULE_DOC,
    KnowledgeArtifactType.SENSOR_DOC,
    KnowledgeArtifactType.CONNECTOR_DATASHEET,
    KnowledgeArtifactType.REGULATOR_DATASHEET,
}


class ArtifactSource(str, Enum):
    UPLOADED = "uploaded"
    GENERATED = "generated"
    IMPORTED = "imported"
    MCP = "mcp"
    MANUAL = "manual"


class ParseStatus(str, Enum):
    NOT_PARSED = "not_parsed"
    PARSING = "parsing"
    PARSED = "parsed"
    FAILED = "failed"


class IndexStatus(str, Enum):
    NOT_INDEXED = "not_indexed"
    INDEXING = "indexing"
    INDEXED = "indexed"
    FAILED = "failed"


class EmbeddingStatus(str, Enum):
    PENDING = "pending"
    EMBEDDED = "embedded"
    FALLBACK = "fallback"  # deterministic offline embedding used
    FAILED = "failed"


class RagScope(str, Enum):
    CURRENT_REVISION = "current_revision"
    ALL_REVISIONS = "all_revisions"
    DATASHEETS_ONLY = "datasheets_only"
    INTERNAL_ARTIFACTS_ONLY = "internal_artifacts_only"
    EXPERT_FEEDBACK_ONLY = "expert_feedback_only"
    FMEA_TESTS_ONLY = "fmea_tests_only"
    COMPONENTS_ONLY = "components_only"
    MANUFACTURING_ONLY = "manufacturing_only"
    CUSTOM = "custom"


class AnswerStyle(str, Enum):
    CONCISE = "concise"
    ENGINEERING_REVIEW = "engineering_review"
    RISK_ANALYSIS = "risk_analysis"
    ACTION_PLAN = "action_plan"


# -------------------------------------------------------------------- models --
class KnowledgeArtifact(BaseModel):
    id: str = Field(default_factory=lambda: gen_id("kart"))
    projectId: str
    artifactType: KnowledgeArtifactType = KnowledgeArtifactType.OTHER
    filename: str
    contentType: str
    source: ArtifactSource = ArtifactSource.UPLOADED
    blobPath: str = ""
    hash: str = ""
    revisionId: str = ""
    parseStatus: ParseStatus = ParseStatus.NOT_PARSED
    indexStatus: IndexStatus = IndexStatus.NOT_INDEXED
    chunkCount: int = 0
    tags: list[str] = Field(default_factory=list)
    metadata: dict = Field(default_factory=dict)
    createdAt: str = Field(default_factory=now_iso)


class SourceCitation(BaseModel):
    artifactId: str
    filename: str
    artifactType: KnowledgeArtifactType
    sectionTitle: str | None = None
    pageNumber: int | None = None
    revisionId: str = ""


class KnowledgeChunk(BaseModel):
    id: str
    artifactId: str
    projectId: str
    chunkIndex: int
    text: str
    sectionTitle: str | None = None
    pageNumber: int | None = None
    tokenCount: int = 0
    embeddingStatus: EmbeddingStatus = EmbeddingStatus.PENDING
    metadata: dict = Field(default_factory=dict)
    sourceCitation: SourceCitation | None = None


class SearchDocument(BaseModel):
    id: str
    projectId: str
    artifactId: str
    revisionId: str = ""
    artifactType: KnowledgeArtifactType = KnowledgeArtifactType.OTHER
    title: str = ""
    chunkText: str = ""
    sectionTitle: str | None = None
    pageNumber: int | None = None
    tags: list[str] = Field(default_factory=list)
    vector: list[float] = Field(default_factory=list)
    metadata: dict = Field(default_factory=dict)
    createdAt: str = Field(default_factory=now_iso)


# ------------------------------------------------------------ request/response -
class SearchFilters(BaseModel):
    artifactTypes: list[KnowledgeArtifactType] = Field(default_factory=list)
    revisionId: str | None = None
    tags: list[str] = Field(default_factory=list)


class SearchRequest(BaseModel):
    projectId: str
    query: str
    topK: int = 8
    mode: str = "hybrid"  # hybrid | vector | keyword
    filters: SearchFilters = Field(default_factory=SearchFilters)


class RetrievedChunk(BaseModel):
    id: str
    artifactId: str
    artifactType: KnowledgeArtifactType
    filename: str
    title: str = ""
    sectionTitle: str | None = None
    pageNumber: int | None = None
    revisionId: str = ""
    text: str
    score: float = 0.0
    citation: SourceCitation


class SearchResponse(BaseModel):
    results: list[RetrievedChunk] = Field(default_factory=list)
    mode: str = "hybrid"
    usedVector: bool = False
    usedSemanticRerank: bool = False


class RagQuery(BaseModel):
    projectId: str
    query: str
    scope: RagScope = RagScope.CURRENT_REVISION
    topK: int = 8
    filters: SearchFilters = Field(default_factory=SearchFilters)
    requireCitations: bool = True
    answerStyle: AnswerStyle = AnswerStyle.ENGINEERING_REVIEW
    revisionId: str | None = None


class RagAnswer(BaseModel):
    answer: str
    citations: list[SourceCitation] = Field(default_factory=list)
    retrievedChunks: list[RetrievedChunk] = Field(default_factory=list)
    confidence: str = "low"  # low | medium | high
    limitations: list[str] = Field(default_factory=list)
    suggestedNextActions: list[str] = Field(default_factory=list)
    usedFallback: bool = False
    scope: RagScope = RagScope.CURRENT_REVISION


class IndexStatusModel(BaseModel):
    projectId: str
    indexName: str
    searchConfigured: bool
    embeddingConfigured: bool
    documentIntelligenceConfigured: bool
    artifactCount: int
    indexedArtifactCount: int
    chunkCount: int
    pendingArtifacts: int
    failedArtifacts: int


class IngestResult(BaseModel):
    artifactId: str
    parseStatus: ParseStatus
    indexStatus: IndexStatus
    chunkCount: int
    embeddedChunks: int
    tablesExtracted: int
    error: str | None = None
