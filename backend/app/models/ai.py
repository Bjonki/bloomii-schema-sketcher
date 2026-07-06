"""AI request/response, audit and MCP models."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from .common import AgentType, ContextScope, ResourceState, now_iso, gen_id


# ---------------------------------------------------------------- provenance
# Explicit, user-visible AI provenance so an answer can NEVER silently come from
# a fallback / deterministic path while appearing to be live AI.
AiProvider = Literal[
    "azure_openai",       # live Azure OpenAI chat completion
    "azure_openai_rag",   # live Azure OpenAI grounded by AI Search retrieval
    "azure_foundry",      # live Azure AI Foundry Agent Service
    "local_rule_based",   # deterministic in-app Copilot (frontend, no model)
    "fallback",           # deterministic backend fallback (model unavailable)
    "mock",               # explicit stub/mock provider
    "unknown",
]


class AiProvenance(BaseModel):
    """Where an AI answer actually came from. Attached to every AI response."""

    provider: AiProvider = "unknown"
    deploymentName: str | None = None
    modelName: str | None = None
    apiVersion: str | None = None
    liveModelCall: bool = False
    fallbackUsed: bool = False
    fallbackReason: str | None = None
    requestId: str | None = None
    promptTokens: int = 0
    completionTokens: int = 0
    totalTokens: int = 0
    latencyMs: int = 0
    ragUsed: bool = False
    searchUsed: bool = False
    groundedSourcesCount: int = 0
    auditEventId: str | None = None
    createdAt: str = Field(default_factory=now_iso)


# --------------------------------------------------------------------------- AI
class CloudAIRequest(BaseModel):
    projectId: str
    revisionId: str | None = None
    query: str = ""
    contextScope: ContextScope = ContextScope.PROJECT
    artifactIds: list[str] = Field(default_factory=list)
    agentType: AgentType = AgentType.DESIGN_REVIEW
    # When true, the backend refuses to answer with a deterministic fallback and
    # returns an error instead of silently degrading.
    requireLiveAi: bool = False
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
    aiProvenance: AiProvenance | None = None


class AgentRunResult(BaseModel):
    agentType: AgentType
    summary: str
    findings: list[str] = Field(default_factory=list)
    citations: list[RagCitation] = Field(default_factory=list)
    jobId: str | None = None
    aiProvenance: AiProvenance | None = None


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
