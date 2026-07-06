"""AI-Enhanced Engineering Reasoning Layer — shared types + helpers.

Azure AI EXPLAINS and ENRICHES the deterministic engineering systems (design
rules, FMEA, impact analysis, test plan). It never replaces them, overrides
critical rules, certifies safety, or claims manufacturing readiness. Every
capability is grounded (retrieved sources + provided deterministic context),
cites its sources, and only produces PROPOSALS the user approves.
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


DISCLAIMER = (
    "AI reasoning augments deterministic engineering systems — it does not replace them. "
    "Suggestions are proposals for review, not verified specs, safety, or manufacturing-readiness claims."
)

SAFETY_SYSTEM = (
    "You are an AI engineering-reasoning assistant for the Bloomii greenhouse hardware platform "
    "(USB-first power, ESP32, temp/humidity/light/soil sensors, PCB, firmware, telemetry, enclosure).\n"
    "You EXPLAIN and ENRICH deterministic systems (design rules, FMEA, impact analysis, tests); "
    "you never replace them or override critical/deterministic rules.\n"
    "Rules:\n"
    "1. Ground every claim in the provided sources/context and cite as [n].\n"
    "2. Mark anything not supported by evidence as 'ASSUMPTION:'.\n"
    "3. Never invent exact component specs — only cite values from datasheets.\n"
    "4. No certification, safety, or manufacturing-ready claims.\n"
    "5. Stay strictly within hardware engineering; refuse business/marketing/pricing questions.\n"
    "6. Use conservative, review-oriented language."
)


# --------------------------------------------------------------------- enums --
class ReasoningKind(str, Enum):
    RULE_EXPLANATION = "rule_explanation"
    RULE_SUGGESTION = "rule_suggestion"
    FMEA_ENRICHMENT = "fmea_enrichment"
    TEST_GAPS = "test_gaps"
    IMPACT_NARRATIVE = "impact_narrative"
    PCB_BLOCKERS = "pcb_blockers"


class ProposalType(str, Enum):
    DESIGN_RULE = "design_rule"
    FMEA_ITEM = "fmea_item"
    TEST_CASE = "test_case"
    MITIGATION = "mitigation"
    CHANGE_REQUEST = "change_request"


# -------------------------------------------------------------------- models --
class ReasoningSource(BaseModel):
    kind: str = "rag"  # rag | graph | artifact | context
    ref: str = ""
    filename: str = ""
    page: int | None = None
    snippet: str = ""
    score: float = 0.0


class ReasoningProposal(BaseModel):
    id: str = Field(default_factory=lambda: gen_id("prop"))
    proposalType: ProposalType
    title: str
    description: str = ""
    rationale: str = ""
    severity: str = "warning"  # info | warning | major | critical (advisory only)
    dueStage: str = "before_expert_review"
    targetModule: str = ""
    payload: dict = Field(default_factory=dict)
    sourceCitations: list[ReasoningSource] = Field(default_factory=list)
    confidence: str = "medium"
    requiresUserApproval: bool = True


class ReasoningSection(BaseModel):
    title: str
    body: str = ""
    items: list[str] = Field(default_factory=list)


class ReasoningResult(BaseModel):
    kind: ReasoningKind
    summary: str = ""
    sections: list[ReasoningSection] = Field(default_factory=list)
    proposals: list[ReasoningProposal] = Field(default_factory=list)
    sourceCitations: list[ReasoningSource] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    # Rule-explanation only: whether suppressing the rule is reasonable.
    suppressionReasonable: bool | None = None
    confidence: str = "medium"
    usedLiveModel: bool = False
    disclaimer: str = DISCLAIMER
    createdAt: str = Field(default_factory=now_iso)


class ReasoningRequest(BaseModel):
    projectId: str
    revisionId: str = ""
    query: str = ""
    scope: str = "current_revision"
    # Read-only deterministic-system snapshot assembled by the frontend
    # (rule results, graph neighborhood, FMEA, test plan, requirements, impact
    # analysis result, component mapping, PCB constraints, expert feedback...).
    projectContext: dict = Field(default_factory=dict)
    # Endpoint-specific payload (e.g. the specific ruleResult or impactResult).
    input: dict = Field(default_factory=dict)


# ------------------------------------------------------------------ helpers ---
def retrieve_sources(project_id: str, query: str, scope: str, top: int = 6) -> tuple[list[ReasoningSource], list]:
    """Retrieve grounding sources from the Knowledge Lake (project-scoped)."""
    try:
        from ..knowledge import RagScope, SearchRequest, resolve_scope_filters, search_knowledge

        try:
            rag_scope = RagScope(scope)
        except ValueError:
            rag_scope = RagScope.CURRENT_REVISION
        base = SearchRequest(projectId=project_id, query=query, topK=top, mode="hybrid").filters
        filters = resolve_scope_filters(rag_scope, base, None)
        resp = search_knowledge(SearchRequest(projectId=project_id, query=query or "hardware", topK=top, mode="hybrid", filters=filters))
        sources = [
            ReasoningSource(kind="rag", ref=c.artifactId, filename=c.filename, page=c.pageNumber, snippet=c.text[:240], score=c.score)
            for c in resp.results
        ]
        return sources, resp.results
    except Exception:
        return [], []


def synthesize(user: str, sources: list[ReasoningSource]) -> tuple[str, bool]:
    """Produce a grounded narrative via the agent provider (offline fallback)."""
    from ..agents.foundry_provider import get_provider

    provider = get_provider()
    context = "\n\n".join(
        f"[{i + 1}] {s.filename or s.ref} {f'p.{s.page}' if s.page else ''}\n{s.snippet}" for i, s in enumerate(sources)
    ) or "(no indexed sources retrieved — rely on the provided deterministic context and label assumptions)"
    chat = provider.chat(SAFETY_SYSTEM, f"{user}\n\nSources:\n{context}", max_tokens=900)
    return chat.text, chat.used_live_model


def as_list(value) -> list:  # noqa: ANN001
    return value if isinstance(value, list) else ([] if value is None else [value])


def summarize_line(text: str, limit: int = 400) -> str:
    for line in text.splitlines():
        if line.strip():
            return line.strip()[:limit]
    return text.strip()[:limit]
