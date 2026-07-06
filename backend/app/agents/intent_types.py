"""Agent Intent Router — types.

Models for classifying a free-text user message into a Bloomii intent, and the
request/response contract for the primary conversational assistant (/agents/ask).

Hardware + greenhouse-product scope only. The router never mutates project state;
in-scope answers may return proposals (which the user approves separately).
"""

from __future__ import annotations

from enum import Enum

from pydantic import BaseModel, Field

from ..models import AiProvenance
from .agent_types import AgentType, ProposedAction


class IntentCategory(str, Enum):
    HARDWARE_READINESS = "hardware_readiness"
    PCB_CONSTRAINTS = "pcb_constraints"
    COMPONENT_OR_DATASHEET = "component_or_datasheet"
    FMEA_OR_RISK = "fmea_or_risk"
    TEST_PLAN = "test_plan"
    EXPERT_FEEDBACK = "expert_feedback"
    MANUFACTURING_OR_PILOT = "manufacturing_or_pilot"
    PROJECT_GUIDANCE = "project_guidance"
    BLOOMII_PRODUCT_STRATEGY = "bloomii_product_strategy"
    PLANT_CARE_GREENHOUSE_GUIDANCE = "plant_care_greenhouse_guidance"
    APP_USAGE_HELP = "app_usage_help"
    OUT_OF_SCOPE = "out_of_scope"
    AMBIGUOUS = "ambiguous"


class ResponseMode(str, Enum):
    CONVERSATIONAL = "conversational"
    SPECIALIST_REVIEW = "specialist_review"
    PROPOSAL = "proposal"
    CLARIFICATION = "clarification"
    SCOPE_GUARD = "scope_guard"


class IntentClassification(BaseModel):
    intent: IntentCategory
    confidence: float = 0.0
    reason: str = ""
    recommendedAgent: AgentType | None = None
    requiresRetrieval: bool = False
    requiresLiveAi: bool = False
    allowProjectActions: bool = False
    responseMode: ResponseMode = ResponseMode.CONVERSATIONAL


class RetrievalProvenance(BaseModel):
    """Honest record of what grounding retrieval produced for an answer."""

    searchUsed: bool = False
    groundedSourcesCount: int = 0
    sources: list[str] = Field(default_factory=list)


class AskRequest(BaseModel):
    projectId: str
    revisionId: str = ""
    message: str
    requireLiveAi: bool = False
    requireGrounding: bool = False
    mode: str = "auto"  # auto | conversational | specialist
    # Optional read-only project snapshot (same shape as the specialist runner).
    # Lets in-scope answers surface real, grounded findings without a round-trip.
    projectContext: dict = Field(default_factory=dict)


class AskResponse(BaseModel):
    answer: str
    intent: IntentClassification
    aiProvenance: AiProvenance | None = None
    retrievalProvenance: RetrievalProvenance | None = None
    findings: list[str] = Field(default_factory=list)
    proposedActions: list[ProposedAction] = Field(default_factory=list)
    suggestedNextPrompts: list[str] = Field(default_factory=list)
    scopeGuarded: bool = False
