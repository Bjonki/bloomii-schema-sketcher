"""Azure AI Hardware Agent Orchestrator — data models.

Cloud agents AUGMENT the deterministic local systems; they never mutate project
state. They produce grounded, cited proposals that the user reviews and approves.
Hardware engineering scope only.
"""

from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from uuid import uuid4

from pydantic import BaseModel, Field

from ..models import AiProvenance


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def gen_id(prefix: str) -> str:
    return f"{prefix}_{uuid4().hex[:12]}"


# --------------------------------------------------------------------- enums --
class AgentType(str, Enum):
    HARDWARE_DESIGN_REVIEWER = "hardware_design_reviewer"
    COMPONENT_DATASHEET_ANALYST = "component_datasheet_analyst"
    PCB_CONSTRAINT_REVIEWER = "pcb_constraint_reviewer"
    FIRMWARE_BRINGUP_ASSISTANT = "firmware_bringup_assistant"
    TEST_PLAN_ANALYST = "test_plan_analyst"
    FMEA_RISK_ANALYST = "fmea_risk_analyst"
    EXPERT_FEEDBACK_TRIAGE = "expert_feedback_triage"
    MANUFACTURING_PACK_REVIEWER = "manufacturing_pack_reviewer"
    COMPLIANCE_PRECHECK_ASSISTANT = "compliance_precheck_assistant"
    ENGINEERING_COPILOT_CLOUD = "engineering_copilot_cloud"


class GroundingScope(str, Enum):
    CURRENT_REVISION = "current_revision"
    ALL_REVISIONS = "all_revisions"
    DATASHEETS_ONLY = "datasheets_only"
    INTERNAL_ARTIFACTS_ONLY = "internal_artifacts_only"
    EXPERT_FEEDBACK_ONLY = "expert_feedback_only"
    FMEA_TESTS_ONLY = "fmea_tests_only"
    COMPONENTS_ONLY = "components_only"
    MANUFACTURING_ONLY = "manufacturing_only"
    CUSTOM = "custom"


class ActionType(str, Enum):
    CREATE_RISK = "create_risk"
    CREATE_FMEA_ITEM = "create_fmea_item"
    CREATE_TEST_CASE = "create_test_case"
    CREATE_PCB_CONSTRAINT = "create_pcb_constraint"
    UPDATE_COMPONENT_NOTE = "update_component_note"
    CREATE_EXPERT_FEEDBACK_ITEM = "create_expert_feedback_item"
    CREATE_REVISION_CHANGE = "create_revision_change"
    UPDATE_REQUIREMENT_LINK = "update_requirement_link"
    ADD_DESIGN_RULE_SUPPRESSION_SUGGESTION = "add_design_rule_suppression_suggestion"
    GENERATE_EXPORT = "generate_export"
    NO_ACTION = "no_action"


class ActionStatus(str, Enum):
    PROPOSED = "proposed"
    APPROVED = "approved"
    REJECTED = "rejected"


class AgentStatus(str, Enum):
    QUEUED = "queued"
    RUNNING = "running"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    NEEDS_REVIEW = "needs_review"


# -------------------------------------------------------------------- models --
class AgentSource(BaseModel):
    """A grounded source used by the agent (from the Knowledge Lake)."""

    artifactId: str = ""
    filename: str = "unknown"
    artifactType: str = "other"
    sectionTitle: str | None = None
    pageNumber: int | None = None
    revisionId: str = ""
    score: float = 0.0
    snippet: str = ""


class ToolCall(BaseModel):
    name: str
    args: dict = Field(default_factory=dict)
    ok: bool = True
    resultSummary: str = ""


class ProposedAction(BaseModel):
    id: str = Field(default_factory=lambda: gen_id("act"))
    actionType: ActionType
    title: str
    description: str = ""
    targetModule: str = ""  # e.g. fmea | test_plan | pcb | components | revisions
    targetIds: list[str] = Field(default_factory=list)
    confidence: str = "medium"  # low | medium | high
    requiresUserApproval: bool = True
    rationale: str = ""
    sourceCitations: list[AgentSource] = Field(default_factory=list)
    status: ActionStatus = ActionStatus.PROPOSED
    payload: dict = Field(default_factory=dict)  # data the frontend uses to create the object


class AgentOutput(BaseModel):
    summary: str = ""
    blockers: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    suggestedChanges: list[str] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)  # unsupported assumptions, labeled


class CostEstimate(BaseModel):
    model: str = "fallback"
    deployment: str | None = None
    promptTokensEstimate: int = 0
    completionTokensEstimate: int = 0
    retrievedChunks: int = 0
    usedLiveModel: bool = False
    note: str = ""


class AgentRun(BaseModel):
    id: str = Field(default_factory=lambda: gen_id("run"))
    projectId: str
    revisionId: str = ""
    agentType: AgentType
    input: str = ""
    groundingScope: GroundingScope = GroundingScope.CURRENT_REVISION
    retrievedSources: list[AgentSource] = Field(default_factory=list)
    toolCalls: list[ToolCall] = Field(default_factory=list)
    output: AgentOutput = Field(default_factory=AgentOutput)
    proposedActions: list[ProposedAction] = Field(default_factory=list)
    status: AgentStatus = AgentStatus.QUEUED
    costEstimate: CostEstimate = Field(default_factory=CostEstimate)
    provider: str = "azure_openai"
    aiProvenance: AiProvenance | None = None
    createdAt: str = Field(default_factory=now_iso)
    completedAt: str | None = None


class AgentRunRequest(BaseModel):
    projectId: str
    revisionId: str = ""
    agentType: AgentType
    input: str = ""
    groundingScope: GroundingScope = GroundingScope.CURRENT_REVISION
    # Structured snapshot the frontend assembles from its local store (FMEA top
    # risks, test plan summary, pcb constraints, component mapping, electrical /
    # mechanical / sensor status, traceability gaps, expert feedback, pilot pack,
    # design-rule results, knowledge-graph summary). The backend never mutates it.
    projectContext: dict = Field(default_factory=dict)
    # Refuse to answer with deterministic fallback; return an error instead.
    requireLiveAi: bool = False
    options: dict = Field(default_factory=dict)


class ActionDecision(BaseModel):
    note: str = ""


# ------------------------------------------------------------------- labels ---
AGENT_LABELS: dict[AgentType, str] = {
    AgentType.HARDWARE_DESIGN_REVIEWER: "Hardware Design Reviewer",
    AgentType.COMPONENT_DATASHEET_ANALYST: "Component / Datasheet Analyst",
    AgentType.PCB_CONSTRAINT_REVIEWER: "PCB Constraint Reviewer",
    AgentType.FIRMWARE_BRINGUP_ASSISTANT: "Firmware Bring-Up Assistant",
    AgentType.TEST_PLAN_ANALYST: "Test Plan Analyst",
    AgentType.FMEA_RISK_ANALYST: "FMEA Risk Analyst",
    AgentType.EXPERT_FEEDBACK_TRIAGE: "Expert Feedback Triage Agent",
    AgentType.MANUFACTURING_PACK_REVIEWER: "Manufacturing Pack Reviewer",
    AgentType.COMPLIANCE_PRECHECK_ASSISTANT: "Compliance Pre-Check Assistant",
    AgentType.ENGINEERING_COPILOT_CLOUD: "Engineering Copilot (Cloud Mode)",
}
