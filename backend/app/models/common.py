"""Shared enums and base types for cloud models."""

from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from uuid import uuid4


def now_iso() -> str:
    """Timezone-aware UTC ISO-8601 timestamp."""
    return datetime.now(timezone.utc).isoformat()


def gen_id(prefix: str) -> str:
    return f"{prefix}_{uuid4().hex[:12]}"


class SyncStatus(str, Enum):
    LOCAL_ONLY = "local_only"
    SYNCED = "synced"
    LOCAL_NEWER = "local_newer"
    CLOUD_NEWER = "cloud_newer"
    CONFLICT = "conflict"
    UNKNOWN = "unknown"


class ArtifactType(str, Enum):
    HARDWARE_BRIEF = "hardware_brief"
    DATASHEET = "datasheet"
    SCHEMATIC_EXPORT = "schematic_export"
    BOM = "bom"
    EXPERT_FEEDBACK = "expert_feedback"
    FMEA = "fmea"
    TEST_REPORT = "test_report"
    FIRMWARE = "firmware"
    TELEMETRY_CONTRACT = "telemetry_contract"
    PCB_CONSTRAINTS = "pcb_constraints"
    MANUFACTURING_PACK = "manufacturing_pack"
    IMAGE = "image"
    OTHER = "other"


class ParsedStatus(str, Enum):
    NOT_PARSED = "not_parsed"
    PARSING = "parsing"
    PARSED = "parsed"
    FAILED = "failed"


class IndexedStatus(str, Enum):
    NOT_INDEXED = "not_indexed"
    INDEXING = "indexing"
    INDEXED = "indexed"
    FAILED = "failed"


class JobType(str, Enum):
    ARTIFACT_INGESTION = "artifact_ingestion"
    DOCUMENT_PARSE = "document_parse"
    SEARCH_INDEX_UPDATE = "search_index_update"
    AGENT_RUN = "agent_run"
    DATASHEET_ANALYSIS = "datasheet_analysis"
    DESIGN_REVIEW = "design_review"
    COMPONENT_RESEARCH = "component_research"
    EXPERT_FEEDBACK_ANALYSIS = "expert_feedback_analysis"
    MCP_INVOCATION = "mcp_invocation"


class JobStatus(str, Enum):
    QUEUED = "queued"
    RUNNING = "running"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    CANCELLED = "cancelled"


class AgentType(str, Enum):
    DESIGN_REVIEW = "design_review"
    COMPONENT_RESEARCH = "component_research"
    DATASHEET_ANALYSIS = "datasheet_analysis"
    EXPERT_FEEDBACK_ANALYSIS = "expert_feedback_analysis"
    RAG_ANSWER = "rag_answer"


class ContextScope(str, Enum):
    PROJECT = "project"
    REVISION = "revision"
    ARTIFACTS = "artifacts"
    GLOBAL = "global"


class ResourceState(str, Enum):
    OK = "ok"
    DEGRADED = "degraded"
    UNCONFIGURED = "unconfigured"
    ERROR = "error"
    UNKNOWN = "unknown"
