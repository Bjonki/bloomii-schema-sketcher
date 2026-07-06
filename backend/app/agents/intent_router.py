"""Agent Intent Router.

Classifies a free-text user message into a Bloomii intent and drives the primary
conversational assistant (/agents/ask): scope-guards out-of-scope requests, asks
one clarifying question when ambiguous, routes hardware/product questions to the
right specialist capability, and answers in Bloomii's warm, grounded voice.

Design:
- Classification is DETERMINISTIC (keyword + question-shape). It never makes a
  paid model call just to route, and it is fully testable offline.
- Out-of-scope and ambiguous messages are answered by a deterministic guard with
  honest "no AI call" provenance — no specialist tools are touched.
- In-scope answers use the live model (respecting requireLiveAi) and, for
  specialist reviews, reuse the deterministic analyzer for grounded findings +
  proposals. Proposals remain proposals — nothing here mutates project state.
"""

from __future__ import annotations

from ..azure import get_openai_client
from ..config import get_settings
from ..models import AiProvenance
from .agent_orchestrator import analyze_context
from .agent_types import ActionType, AgentType, GroundingScope
from .grounding import gather_grounding
from .intent_types import (
    AskRequest,
    AskResponse,
    IntentCategory,
    IntentClassification,
    ResponseMode,
    RetrievalProvenance,
)

# --------------------------------------------------------------------- terms --
_PCB = ["pcb", "layout", "trace", "routing", "keepout", "keep-out", "antenna", "footprint",
        "silkscreen", "copper", "drill", "stackup", "impedance", "via ", "clearance"]
_READINESS = ["ready", "readiness", "expert review", "review-ready", "pcb prep", "prototype",
              "prototyping", "sign off", "sign-off", "good to go", "move forward", "proceed",
              "ship it", "greenlight", "green light"]
_COMPONENT = ["datasheet", "component", "part number", "part no", "bom", "regulator", "capacitor",
              "resistor", "connector", "adc", "i2c", "spi", "gpio", "esp32", "sensor", "soil probe",
              "module", "voltage", "current", "pinout", "pin map", "protection", "footprint"]
_FMEA = ["fmea", "failure mode", "risk", "rpn", "mitigation", "hazard", "reliability",
         "what could go wrong", "what can go wrong"]
_TEST = ["test plan", "test case", "test coverage", "tests", "verification", "validation plan",
         "bring-up test", "bringup test", "coverage"]
_EXPERT = ["expert feedback", "reviewer said", "review comment", "feedback from", "triage feedback",
           "expert said", "expert review comment"]
_MANUF = ["manufacturing", "pilot pack", "pilot", "production", "assembly", "dfm", "manufacture",
          "fabrication", "fab house", "panelize"]
_GUIDANCE = ["what should i do", "what next", "what now", "next step", "where do i start",
             "get started", "how do i start", "prioritize", "priorities", "what's next", "whats next"]
_PRODUCT = ["bloomii product", "product roadmap", "our product", "product vision", "positioning",
            "value prop", "who is this for", "target customer", "use case for bloomii"]
_GREENHOUSE = ["plant", "plants", "greenhouse", "soil moisture", "watering", "water my", "grow",
               "growing", "seedling", "seedlings", "crop", "crops", "harvest", "leaf", "leaves",
               "fertiliz", "wilting", "overwater", "underwater", "photosynth", "light schedule",
               "plant care", "tomato", "basil", "lettuce", "herb", "humidity for the plant"]
_APP = ["how do i use", "where is the", "which tab", "which button", "how to upload", "how do i sync",
        "how do i export", "where do i click", "in the app", "use the app", "find the button"]
_OOS = ["recipe", "pancake", "cook", "cooking", "bake ", "baking", "weather", "joke", "poem", "song",
        "movie", "sports", "football", "stock price", "translate", "capital of", "who won",
        "horoscope", "meaning of life", "dating", "workout", "diet plan", "lyrics"]
_EXPLANATORY = ["why", "what is", "what are", "what's", "whats", "how does", "how do ", "explain",
                "tell me about", "should we", "can we", "could we", "is it", "does the", "do we need",
                "when should", "what happens if", "help me understand"]

_HARDWARE_AGENT: dict[IntentCategory, AgentType] = {
    IntentCategory.HARDWARE_READINESS: AgentType.HARDWARE_DESIGN_REVIEWER,
    IntentCategory.PCB_CONSTRAINTS: AgentType.PCB_CONSTRAINT_REVIEWER,
    IntentCategory.COMPONENT_OR_DATASHEET: AgentType.COMPONENT_DATASHEET_ANALYST,
    IntentCategory.FMEA_OR_RISK: AgentType.FMEA_RISK_ANALYST,
    IntentCategory.TEST_PLAN: AgentType.TEST_PLAN_ANALYST,
    IntentCategory.EXPERT_FEEDBACK: AgentType.EXPERT_FEEDBACK_TRIAGE,
    IntentCategory.MANUFACTURING_OR_PILOT: AgentType.MANUFACTURING_PACK_REVIEWER,
}

# Priority for tie-breaking when several categories score equally.
_PRIORITY = [
    IntentCategory.HARDWARE_READINESS,
    IntentCategory.PCB_CONSTRAINTS,
    IntentCategory.FMEA_OR_RISK,
    IntentCategory.TEST_PLAN,
    IntentCategory.COMPONENT_OR_DATASHEET,
    IntentCategory.EXPERT_FEEDBACK,
    IntentCategory.MANUFACTURING_OR_PILOT,
    IntentCategory.PROJECT_GUIDANCE,
    IntentCategory.BLOOMII_PRODUCT_STRATEGY,
    IntentCategory.PLANT_CARE_GREENHOUSE_GUIDANCE,
    IntentCategory.APP_USAGE_HELP,
]

_IN_SCOPE_PROMPTS = [
    "Are we ready for expert review?",
    "Explain the top blockers",
    "What should I do next?",
]


def _count(text: str, terms: list[str]) -> int:
    return sum(1 for t in terms if t in text)


def classify_intent(message: str) -> IntentClassification:
    """Deterministically classify a user message. No model call is made."""
    text = (message or "").lower().strip()
    if not text:
        return IntentClassification(
            intent=IntentCategory.AMBIGUOUS, confidence=0.3,
            reason="Empty message.", responseMode=ResponseMode.CLARIFICATION,
        )

    scores: dict[IntentCategory, int] = {
        IntentCategory.PCB_CONSTRAINTS: _count(text, _PCB),
        IntentCategory.COMPONENT_OR_DATASHEET: _count(text, _COMPONENT),
        IntentCategory.FMEA_OR_RISK: _count(text, _FMEA),
        IntentCategory.TEST_PLAN: _count(text, _TEST),
        IntentCategory.EXPERT_FEEDBACK: _count(text, _EXPERT),
        IntentCategory.MANUFACTURING_OR_PILOT: _count(text, _MANUF),
        IntentCategory.HARDWARE_READINESS: _count(text, _READINESS),
        IntentCategory.PROJECT_GUIDANCE: _count(text, _GUIDANCE),
        IntentCategory.BLOOMII_PRODUCT_STRATEGY: _count(text, _PRODUCT),
        IntentCategory.PLANT_CARE_GREENHOUSE_GUIDANCE: _count(text, _GREENHOUSE),
        IntentCategory.APP_USAGE_HELP: _count(text, _APP),
    }
    in_scope_total = sum(scores.values())
    oos_hits = _count(text, _OOS)
    explanatory = any(text.startswith(m) or m in text for m in _EXPLANATORY)

    # --- no in-scope signal -> scope guard or clarify -------------------------
    if in_scope_total == 0:
        if oos_hits > 0:
            return _out_of_scope("The message asks for something outside Bloomii hardware/greenhouse scope.")
        words = text.split()
        if len(words) <= 4:
            return IntentClassification(
                intent=IntentCategory.AMBIGUOUS, confidence=0.4,
                reason="Too little detail to route confidently.",
                responseMode=ResponseMode.CLARIFICATION,
            )
        return _out_of_scope("No Bloomii hardware, greenhouse-product, or app-usage signal detected.")

    # --- pick the best in-scope category -------------------------------------
    best = max(scores.values())
    top = next(c for c in _PRIORITY if scores[c] == best)
    return _build_in_scope(top, scores[top], explanatory)


def _out_of_scope(reason: str) -> IntentClassification:
    return IntentClassification(
        intent=IntentCategory.OUT_OF_SCOPE, confidence=0.85, reason=reason,
        recommendedAgent=None, requiresRetrieval=False, requiresLiveAi=False,
        allowProjectActions=False, responseMode=ResponseMode.SCOPE_GUARD,
    )


def _build_in_scope(category: IntentCategory, score: int, explanatory: bool) -> IntentClassification:
    confidence = min(0.5 + 0.15 * score, 0.95)
    agent = _HARDWARE_AGENT.get(category)

    if category in _HARDWARE_AGENT:
        # Explanatory ("why/what/can we…") -> conversational; imperative -> review.
        if explanatory:
            return IntentClassification(
                intent=category, confidence=confidence,
                reason=f"Hardware question ({category.value}); explanatory phrasing.",
                recommendedAgent=agent, requiresRetrieval=True, requiresLiveAi=True,
                allowProjectActions=False, responseMode=ResponseMode.CONVERSATIONAL,
            )
        return IntentClassification(
            intent=category, confidence=confidence,
            reason=f"Hardware review request ({category.value}).",
            recommendedAgent=agent, requiresRetrieval=True, requiresLiveAi=True,
            allowProjectActions=True, responseMode=ResponseMode.SPECIALIST_REVIEW,
        )

    if category == IntentCategory.PROJECT_GUIDANCE:
        return IntentClassification(
            intent=category, confidence=confidence, reason="Project guidance / next-step question.",
            recommendedAgent=AgentType.ENGINEERING_COPILOT_CLOUD, requiresRetrieval=False,
            requiresLiveAi=True, allowProjectActions=False, responseMode=ResponseMode.CONVERSATIONAL,
        )
    if category == IntentCategory.PLANT_CARE_GREENHOUSE_GUIDANCE:
        return IntentClassification(
            intent=category, confidence=confidence, reason="Greenhouse plant-care question in Bloomii scope.",
            recommendedAgent=None, requiresRetrieval=True, requiresLiveAi=True,
            allowProjectActions=False, responseMode=ResponseMode.CONVERSATIONAL,
        )
    if category == IntentCategory.BLOOMII_PRODUCT_STRATEGY:
        return IntentClassification(
            intent=category, confidence=confidence, reason="Bloomii product question.",
            recommendedAgent=None, requiresRetrieval=False, requiresLiveAi=True,
            allowProjectActions=False, responseMode=ResponseMode.CONVERSATIONAL,
        )
    # app_usage_help
    return IntentClassification(
        intent=IntentCategory.APP_USAGE_HELP, confidence=confidence, reason="How-to / app-usage question.",
        recommendedAgent=None, requiresRetrieval=False, requiresLiveAi=False,
        allowProjectActions=False, responseMode=ResponseMode.CONVERSATIONAL,
    )


# ------------------------------------------------------------- system prompts --
_CONVERSATIONAL_GUARD = (
    "You are Bloomii, a calm, expert assistant for the Bloomii greenhouse sensor "
    "hardware platform (USB-first power, ESP32, temp/humidity/light/soil sensors, "
    "soil probe, PCB, firmware, telemetry, enclosure) and its greenhouse product.\n"
    "Voice: warm, concise, practical, hardware/product-specific, honest about "
    "uncertainty. Never behave like a generic chatbot. Never claim a design is "
    "manufacturing-ready or certified. Ground claims in the provided context and "
    "cite as [n]; if evidence is missing, say so and label it an ASSUMPTION. You "
    "propose changes only — you never modify the project yourself.\n"
    "Answer structure:\n"
    "1) Direct answer.\n2) Why it matters.\n3) Recommended next step.\n"
    "4) Note the evidence you used (or say it was not indexed).\n"
    "Keep it tight — a few short paragraphs or bullets, not an essay."
)

_PLANT_CARE_GUARD = (
    "You are Bloomii, speaking about greenhouse plant-care in the context of the "
    "Bloomii sensor product. Warm, calm, practical, honest about uncertainty. Use "
    "the provided project/product context and cite as [n] when used. Give no "
    "medical/legal advice and no guarantees.\n"
    "Answer structure:\nWhat I see.\nWhy it matters.\nWhat I recommend.\n"
    "What to check manually.\nStay within greenhouse-product guidance."
)

_ROLE_HINT: dict[AgentType, str] = {
    AgentType.HARDWARE_DESIGN_REVIEWER: "Hardware readiness and blockers for expert review / PCB prep.",
    AgentType.PCB_CONSTRAINT_REVIEWER: "PCB layout constraints (antenna keepout, analog protection, test access).",
    AgentType.COMPONENT_DATASHEET_ANALYST: "Components and datasheets (ratings, package, interface, protection).",
    AgentType.FMEA_RISK_ANALYST: "FMEA and hardware risk reasoning.",
    AgentType.TEST_PLAN_ANALYST: "Test coverage for requirements and top risks.",
    AgentType.EXPERT_FEEDBACK_TRIAGE: "Triaging expert feedback into actions.",
    AgentType.MANUFACTURING_PACK_REVIEWER: "Pilot-pack completeness and stop gates.",
    AgentType.ENGINEERING_COPILOT_CLOUD: "General Bloomii hardware guidance and next safe step.",
}


def _system_for(classification: IntentClassification) -> str:
    if classification.intent == IntentCategory.PLANT_CARE_GREENHOUSE_GUIDANCE:
        return _PLANT_CARE_GUARD
    role = _ROLE_HINT.get(classification.recommendedAgent) if classification.recommendedAgent else None
    return _CONVERSATIONAL_GUARD + (f"\n\nFocus role: {role}" if role else "")


# ------------------------------------------------------------------ answers ---
def _scope_guard_text() -> str:
    return (
        "I'm focused on Bloomii hardware and greenhouse product work, so I can't help "
        "with that here. I can, though, review the current hardware revision, explain "
        "the blockers, or suggest the next safe Bloomii step — just ask."
    )


def _clarification_text() -> str:
    return (
        "I want to point you the right way — could you tell me a little more? For example, "
        "are you asking about the hardware revision (readiness, PCB, FMEA, tests), a "
        "component or datasheet, or greenhouse plant-care with Bloomii?"
    )


def _guard_provenance(note: str) -> AiProvenance:
    return AiProvenance(
        provider="unknown", deploymentName=None, modelName=None, apiVersion=None,
        liveModelCall=False, fallbackUsed=False, fallbackReason=note, requestId=None,
        promptTokens=0, completionTokens=0, totalTokens=0, latencyMs=0,
        ragUsed=False, searchUsed=False, groundedSourcesCount=0,
    )


def _provenance_from_outcome(outcome, *, rag_used: bool, search_used: bool, grounded: int) -> AiProvenance:  # noqa: ANN001
    if outcome.live:
        provider = "azure_openai_rag" if (rag_used and grounded > 0) else "azure_openai"
    elif outcome.fallback_used:
        provider = "fallback"
    else:
        provider = "unknown"
    return AiProvenance(
        provider=provider, deploymentName=outcome.deployment, modelName=outcome.model,
        apiVersion=outcome.api_version, liveModelCall=outcome.live, fallbackUsed=outcome.fallback_used,
        fallbackReason=outcome.fallback_reason, requestId=outcome.request_id,
        promptTokens=outcome.prompt_tokens, completionTokens=outcome.completion_tokens,
        totalTokens=outcome.total_tokens, latencyMs=outcome.latency_ms,
        ragUsed=rag_used, searchUsed=search_used, groundedSourcesCount=grounded,
    )


def run_ask(req: AskRequest) -> AskResponse:
    """Classify, route, and answer — the primary conversational assistant.

    Raises LiveAiRequiredError (from the OpenAI client) when requireLiveAi is set
    and the live call is unavailable; the route surfaces that as a 502.
    """
    settings = get_settings()
    classification = classify_intent(req.message)

    # 1) Deterministic guard paths — NO model call, NO specialist tools.
    if classification.intent == IntentCategory.OUT_OF_SCOPE:
        return AskResponse(
            answer=_scope_guard_text(),
            intent=classification,
            aiProvenance=_guard_provenance("Out-of-scope request handled by a deterministic scope guard; no model call and no hardware tools were used."),
            retrievalProvenance=None,
            findings=[],
            proposedActions=[],
            suggestedNextPrompts=_IN_SCOPE_PROMPTS,
            scopeGuarded=True,
        )
    if classification.intent == IntentCategory.AMBIGUOUS:
        return AskResponse(
            answer=_clarification_text(),
            intent=classification,
            aiProvenance=_guard_provenance("Clarifying question — deterministic, no model call was needed."),
            retrievalProvenance=None,
            findings=[],
            proposedActions=[],
            suggestedNextPrompts=_IN_SCOPE_PROMPTS,
            scopeGuarded=False,
        )

    # 2) In-scope: gather grounding when useful.
    ctx = None
    context_block = ""
    sources: list = []
    effective_agent = classification.recommendedAgent or AgentType.ENGINEERING_COPILOT_CLOUD
    if classification.recommendedAgent is not None or classification.requiresRetrieval:
        ctx, context_block = gather_grounding(
            effective_agent, req.projectId, req.revisionId,
            GroundingScope.CURRENT_REVISION, req.message, req.projectContext,
        )
        sources = list(ctx.sources)

    # 3) Conversational, grounded answer (respects requireLiveAi).
    system = _system_for(classification)
    user = req.message if not context_block else f"{req.message}\n\nGrounding context (read-only):\n{context_block}"
    # Reasoning models (e.g. gpt-5-nano) spend part of the completion budget on
    # hidden reasoning tokens; a small cap can leave zero visible content. Give the
    # conversational answer the full per-request budget so the reply survives.
    outcome = get_openai_client().chat_detailed(
        system, user, max_tokens=settings.max_tokens_per_request, require_live=req.requireLiveAi,
    )
    provenance = _provenance_from_outcome(
        outcome, rag_used=ctx is not None, search_used=settings.search_configured, grounded=len(sources),
    )
    answer_text = outcome.text.strip() or (
        "I couldn't compose a full answer just now. Try rephrasing, or open the "
        "Specialist Agent Runner for a detailed grounded review."
    )

    # 4) Grounded findings + proposals (specialist reviews only; proposals stay proposals).
    findings: list[str] = []
    proposals: list = []
    if (
        classification.responseMode in (ResponseMode.SPECIALIST_REVIEW, ResponseMode.PROPOSAL)
        and classification.recommendedAgent is not None
        and ctx is not None
    ):
        output, proposal_list = analyze_context(classification.recommendedAgent, ctx, outcome.text)
        findings = list(output.blockers) + list(output.warnings)
        if classification.allowProjectActions:
            proposals = [p for p in proposal_list if p.actionType != ActionType.NO_ACTION]

    retrieval_prov = (
        RetrievalProvenance(
            searchUsed=settings.search_configured,
            groundedSourcesCount=len(sources),
            sources=[s.filename for s in sources][:10],
        )
        if ctx is not None
        else None
    )

    return AskResponse(
        answer=answer_text,
        intent=classification,
        aiProvenance=provenance,
        retrievalProvenance=retrieval_prov,
        findings=findings,
        proposedActions=proposals,
        suggestedNextPrompts=_IN_SCOPE_PROMPTS,
        scopeGuarded=False,
    )
