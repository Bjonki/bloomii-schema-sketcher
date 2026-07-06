"""Rule failure explanation + missing-rule suggestion + PCB blocker explanation.

Explains WHY a deterministic rule failed (grounded + cited), suggests candidate
new rules from design gaps, and explains the top PCB-prep blockers. Never
overrides deterministic critical rules — only explains and proposes.
"""

from __future__ import annotations

from .reasoning_types import (
    ProposalType,
    ReasoningKind,
    ReasoningProposal,
    ReasoningRequest,
    ReasoningResult,
    ReasoningSection,
    as_list,
    retrieve_sources,
    summarize_line,
    synthesize,
)

_CRITICAL = {"critical", "error"}


def explain_rule(req: ReasoningRequest) -> ReasoningResult:
    rule = req.input.get("ruleResult", {}) or {}
    graph = req.input.get("graphNeighborhood", {}) or {}
    rule_id = str(rule.get("ruleId", "unknown"))
    severity = str(rule.get("severity", "warning")).lower()
    message = str(rule.get("message", ""))
    block_ids = as_list(rule.get("blockIds") or rule.get("affectedBlockIds"))

    query = req.query or message or rule_id
    sources, _ = retrieve_sources(req.projectId, query, req.scope)
    narrative, used_live = synthesize(
        f"Explain, for a hardware engineer, why the design rule '{rule_id}' failed: \"{message}\". "
        f"Severity {severity}. Affected blocks: {', '.join(block_ids) or 'n/a'}. "
        "Cover: plain explanation, why it matters, affected artifacts, risk if ignored, suggested fixes, "
        "and whether suppressing it is reasonable.",
        sources,
    )

    suppression_reasonable = severity not in _CRITICAL
    neighbors = as_list(graph.get("neighbors"))
    affected = block_ids + [str(n.get("name", n)) for n in neighbors if isinstance(n, dict)]

    sections = [
        ReasoningSection(title="Explanation", body=summarize_line(narrative)),
        ReasoningSection(title="Why it matters", body=_why_matters(severity, message)),
        ReasoningSection(title="Affected artifacts", items=affected or ["(none identified)"]),
        ReasoningSection(title="Risk if ignored", body=_risk_if_ignored(severity)),
        ReasoningSection(title="Suggested fixes", items=_suggested_fixes(rule_id, message)),
        ReasoningSection(
            title="Is suppression reasonable?",
            body=(
                "No — this is a deterministic critical/error rule; do not suppress without an expert sign-off."
                if not suppression_reasonable
                else "Possibly — this is an advisory rule. Suppress only with a documented rationale for this design."
            ),
        ),
    ]

    proposals: list[ReasoningProposal] = []
    if not suppression_reasonable:
        proposals.append(
            ReasoningProposal(
                proposalType=ProposalType.CHANGE_REQUEST,
                title=f"Resolve rule {rule_id} before PCB",
                description=message,
                rationale="Critical/error deterministic rule must be cleared before PCB layout.",
                severity="critical",
                dueStage="before_pcb_layout",
                targetModule="revisions",
                sourceCitations=sources[:3],
                payload={"title": f"Resolve {rule_id}", "description": message},
                confidence="high",
            )
        )

    return ReasoningResult(
        kind=ReasoningKind.RULE_EXPLANATION,
        summary=summarize_line(narrative),
        sections=sections,
        proposals=proposals,
        sourceCitations=sources,
        assumptions=_assumptions(sources, used_live),
        suppressionReasonable=suppression_reasonable,
        confidence="high" if sources else "medium",
        usedLiveModel=used_live,
    )


def _why_matters(severity: str, message: str) -> str:
    if severity in _CRITICAL:
        return "This is a hard blocker for expert review / PCB prep; the design is not review-ready while it fails."
    return "This is an advisory concern that can increase risk or rework if not addressed."


def _risk_if_ignored(severity: str) -> str:
    return {
        "critical": "High — likely non-functional design, respin, or unsafe operation.",
        "error": "High — likely functional failure or PCB rework.",
        "warning": "Medium — increased risk of field issues or later rework.",
    }.get(severity, "Low — minor or cosmetic.")


def _suggested_fixes(rule_id: str, message: str) -> list[str]:
    low = f"{rule_id} {message}".lower()
    fixes: list[str] = []
    if "3v3" in low or "regulator" in low:
        fixes.append("Confirm the 3V3 rail source and decoupling; verify the regulator selection.")
    if "antenna" in low or "keepout" in low:
        fixes.append("Add/confirm the antenna keep-out PCB constraint from the module datasheet.")
    if "adc" in low or "soil" in low:
        fixes.append("Route the soil probe to an ADC1 pin and add analog protection.")
    if "i2c" in low or "pull" in low:
        fixes.append("Add I2C pull-up resistors of an appropriate value.")
    if not fixes:
        fixes.append("Review the affected blocks against the cited sources and update the design or add a constraint.")
    return fixes


def _assumptions(sources, used_live: bool) -> list[str]:  # noqa: ANN001
    out = []
    if not sources:
        out.append("No indexed sources retrieved — explanation is based on the provided rule/context only.")
    if not used_live:
        out.append("No live model configured — narrative generated deterministically.")
    return out


# --------------------------------------------------- missing-rule suggestion --
_RULE_GAP_CHECKS = [
    ("antenna", ["antenna", "keepout", "keep-out", "esp32", "wi-fi", "wifi", "rf"], "Require antenna keep-out constraint for the RF module",
     "before_pcb_layout", "critical", "Flag when an ESP32/RF block exists but no antenna keep-out PCB constraint is present."),
    ("soil adc", ["soil", "probe", "adc", "moisture"], "Require soil probe on ADC1 with analog protection",
     "before_pcb_layout", "major", "Flag when the soil probe is not on an ADC1 pin or lacks analog protection."),
    ("regulator thermal", ["regulator", "thermal", "dropout", "power rail"], "Require regulator thermal/capacitor notes",
     "before_pcb_layout", "warning", "Flag when the regulator lacks input/output capacitor + thermal layout notes."),
    ("usb-c mechanical", ["usb-c", "usb c", "type-c", "vbus", "connector"], "Require USB-C mechanical retention constraint",
     "before_pcb_layout", "warning", "Flag when a USB-C connector lacks a mechanical retention constraint."),
    ("sensor env", ["humidity", "temperature", "environmental", "condensation"], "Require sensor environmental-limit verification",
     "before_greenhouse_test", "warning", "Flag when a sensor lacks documented environmental limits for greenhouse use."),
]


def suggest_rules(req: ReasoningRequest) -> ReasoningResult:
    ctx = req.projectContext
    known = {str(r.get("ruleId", r)).lower() if isinstance(r, dict) else str(r).lower() for r in as_list(ctx.get("knownRules"))}
    fmea = as_list(ctx.get("fmeaTopRisks"))
    feedback = as_list(ctx.get("expertFeedback"))
    hay = " ".join(
        [str(f.get("failureMode", "")) for f in fmea if isinstance(f, dict)]
        + [str(f.get("text", f)) for f in feedback]
        + [str(ctx.get("designState", ""))]
    ).lower()

    sources, _ = retrieve_sources(req.projectId, req.query or "design rule gaps", req.scope)
    narrative, used_live = synthesize(
        "Suggest missing deterministic design rules for this greenhouse hardware design based on the FMEA, "
        "expert feedback and current state. For each, give rationale, stage, severity and an evaluator description.",
        sources,
    )

    proposals: list[ReasoningProposal] = []
    for key, kws, title, stage, sev, evaluator in _RULE_GAP_CHECKS:
        relevant = any(k in hay for k in kws)
        already = any(kws[0].split()[0] in kr for kr in known)
        if relevant and not already:
            proposals.append(
                ReasoningProposal(
                    proposalType=ProposalType.DESIGN_RULE,
                    title=title,
                    description=evaluator,
                    rationale=f"Design signals mention {key} but no matching rule was found.",
                    severity=sev,
                    dueStage=stage,
                    targetModule="rules",
                    sourceCitations=sources[:2],
                    payload={"ruleId": _slug(title), "evaluatorDescription": evaluator, "stage": stage, "severity": sev},
                    confidence="medium",
                )
            )

    return ReasoningResult(
        kind=ReasoningKind.RULE_SUGGESTION,
        summary=summarize_line(narrative) if proposals else "No obvious rule gaps detected from the provided context.",
        sections=[ReasoningSection(title="Proposed rules", items=[p.title for p in proposals] or ["(none)"])],
        proposals=proposals,
        sourceCitations=sources,
        assumptions=_assumptions(sources, used_live) + ["Proposed rules require user approval before becoming custom rules."],
        confidence="medium",
        usedLiveModel=used_live,
    )


def _slug(text: str) -> str:
    return "ai_" + "_".join(text.lower().split())[:40]


# ------------------------------------------------------- PCB blocker explainer -
def explain_pcb_blockers(req: ReasoningRequest) -> ReasoningResult:
    ctx = req.projectContext
    rule_results = as_list(ctx.get("ruleResults"))
    fmea = ctx.get("fmea", {}) or {}
    mapping = ctx.get("componentMapping", {}) or {}
    pcb = ctx.get("pcbConstraints", {}) or {}

    sources, _ = retrieve_sources(req.projectId, req.query or "PCB blockers before layout", req.scope)
    narrative, used_live = synthesize(
        "Summarize the top blockers that must be resolved before PCB layout for this greenhouse sensor design, "
        "drawing on the design-rule results, FMEA, component mapping and PCB constraints. For each blocker, say why "
        "it matters, what to ask the expert, and what to update.",
        sources,
    )

    blockers: list[tuple[str, str, str, str]] = []  # (title, why, ask, update)
    for r in rule_results:
        if isinstance(r, dict) and str(r.get("severity", "")).lower() in _CRITICAL:
            blockers.append((str(r.get("message", r.get("ruleId", "rule"))), "Deterministic critical rule failing.", "Is this an acceptable exception for our design?", "Fix the design or add a justified suppression."))
    for block in as_list(mapping.get("unmappedCritical"))[:3]:
        blockers.append((f"Unmapped critical part: {block}", "Cannot finalize footprint without the exact part.", "Which exact part do you recommend?", "Select + confirm the exact part before layout."))
    for missing in as_list(pcb.get("missing"))[:3]:
        blockers.append((f"Missing PCB constraint: {missing}", "Layout guidance absent for a key area.", "What is your recommended constraint here?", "Add the PCB constraint before routing."))
    if int(fmea.get("criticalOpen", 0)) > 0:
        blockers.append((f"{fmea.get('criticalOpen')} open critical FMEA item(s)", "Unmitigated critical risks.", "Are the mitigations sufficient?", "Add mitigations + tests before PCB."))

    sections = [ReasoningSection(title=t, body=f"Why: {why}", items=[f"Ask expert: {ask}", f"Update: {upd}"]) for (t, why, ask, upd) in blockers[:8]]
    proposals = [
        ReasoningProposal(
            proposalType=ProposalType.CHANGE_REQUEST,
            title=f"Clear PCB blocker: {t}",
            description=why,
            rationale=upd,
            severity="critical",
            dueStage="before_pcb_layout",
            targetModule="revisions",
            sourceCitations=sources[:2],
            payload={"title": f"Clear blocker: {t}", "description": f"{why} {upd}"},
            confidence="high",
        )
        for (t, why, _ask, upd) in blockers[:5]
    ]

    return ReasoningResult(
        kind=ReasoningKind.PCB_BLOCKERS,
        summary=summarize_line(narrative) if blockers else "No hard PCB blockers detected in the provided context.",
        sections=sections or [ReasoningSection(title="No blockers", body="Confirm with an expert review.")],
        proposals=proposals,
        sourceCitations=sources,
        assumptions=_assumptions(sources, used_live),
        confidence="high" if blockers else "medium",
        usedLiveModel=used_live,
    )
