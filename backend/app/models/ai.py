"""AI request/response, audit and MCP models."""

from __future__ import annotations

from pydantic import BaseModel, Field

from .common import AgentType, ContextScope, ResourceState, now_iso, gen_id


# --------------------------------------------------------------------------- AI
class CloudAIRequest(BaseModel):
    projectId: str
    revisionId: str | None = None
    query: str = ""
    contextScope: ContextScope = ContextScope.PROJECT
    artifactIds: list[str] = Field(default_factory=list)
    agentType: AgentType = AgentType.DESIGN_REVIEW
    options: dict = Field(default_factory=dict)


class RagCitation(BaseModel):
    artifactId: str
    filename: str
    snippet: str
    score: float


class RagQueryResult(BaseModel):
    answer: str
    citations: list[RagCitation] = Field(default_factory=list)
    jobId: str | None = None
    usedFallback: bool = False


class AgentRunResult(BaseModel):
    agentType: AgentType
    summary: str
    findings: list[str] = Field(default_factory=list)
    citations: list[RagCitation] = Field(default_factory=list)
    jobId: str | None = None


# ------------------------------------------------------------------------ audit
class AuditEvent(BaseModel):
    id: str = Field(default_factory=lambda: gen_id("aud"))
    timestamp: str = Field(default_factory=now_iso)
    actor: str
    action: str
    resourceType: str
    resourceId: str | None = None
    projectId: str | None = None
    outcome: str = "allowed"  # allowed | denied | error
    detail: dict = Field(default_factory=dict)


# -------------------------------------------------------------------------- MCP
class McpTool(BaseModel):
    name: str
    description: str
    category: str
    requiresApproval: bool = False
    policyGate: str = "read_only"


class McpInvokeRequest(BaseModel):
    tool: str
    args: dict = Field(default_factory=dict)
    projectId: str


class McpInvokeResult(BaseModel):
    tool: str
    allowed: bool
    policyReason: str
    jobId: str | None = None
    output: dict | None = None


# ------------------------------------------------------------------------ status
class CloudComponentStatus(BaseModel):
    key: str
    label: str
    state: ResourceState
    detail: str = ""


class CostGuardrail(BaseModel):
    enabled: bool = False
    dailyUsdLimit: float | None = None
    warningOnly: bool = True


class CloudStatus(BaseModel):
    backend: ResourceState = ResourceState.OK
    environment: str = "local"
    version: str = "1.0.0"
    authMode: str = "anonymous"  # entra_id | dev_token | anonymous
    signedInUser: str | None = None
    components: list[CloudComponentStatus] = Field(default_factory=list)
    costGuardrail: CostGuardrail = Field(default_factory=CostGuardrail)


class CloudHealth(BaseModel):
    status: str = "ok"
    version: str = "1.0.0"
    time: str = Field(default_factory=now_iso)
