"""Impact analysis narrative generation.

Turns a deterministic impact-analysis result into an executive engineering
summary: affected modules, required updates, risks, a recommended change path
and a revision-change draft. Proposes a change request; user approves.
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


def summarize_impact(req: ReasoningRequest) -> ReasoningResult:
    impact = req.input.get("impactResult", {}) or {}
    change_desc = str(impact.get("changeDescription") or req.query or "the proposed change")
    affected = as_list(impact.get("affectedModules") or impact.get("affected"))
    required_updates = as_list(impact.get("requiredUpdates"))
    risks = as_list(impact.get("risks"))

    sources, _ = retrieve_sources(req.projectId, change_desc, req.scope)
    narrative, used_live = synthesize(
        f"Write an executive engineering summary of the impact of: {change_desc}. Cover affected modules, required "
        "updates, risks, and a recommended change path. Be conservative and cite sources.",
        sources,
    )

    affected_names = [str(a.get("name", a) if isinstance(a, dict) else a) for a in affected]
    update_lines = [str(u.get("summary", u) if isinstance(u, dict) else u) for u in required_updates]
    risk_lines = [str(r.get("summary", r) if isinstance(r, dict) else r) for r in risks]

    change_path = _recommended_path(affected_names, update_lines)
    draft = _revision_change_draft(change_desc, affected_names, update_lines)

    sections = [
        ReasoningSection(title="Executive summary", body=summarize_line(narrative)),
        ReasoningSection(title="Affected modules", items=affected_names or ["(none identified)"]),
        ReasoningSection(title="Required updates", items=update_lines or ["(none identified)"]),
        ReasoningSection(title="Risks", items=risk_lines or ["(none identified)"]),
        ReasoningSection(title="Recommended change path", items=change_path),
        ReasoningSection(title="Revision change draft", body=draft),
    ]

    proposals = [
        ReasoningProposal(
            proposalType=ProposalType.CHANGE_REQUEST,
            title=f"Change: {change_desc[:70]}",
            description=draft,
            rationale="Derived from the impact analysis; review before creating the change.",
            severity="major" if risk_lines else "warning",
            dueStage="before_pcb_layout",
            targetModule="revisions",
            sourceCitations=sources[:3],
            payload={"title": f"Change: {change_desc[:70]}", "description": draft},
            confidence="medium",
        )
    ]

    return ReasoningResult(
        kind=ReasoningKind.IMPACT_NARRATIVE,
        summary=summarize_line(narrative),
        sections=sections,
        proposals=proposals,
        sourceCitations=sources,
        assumptions=(["No indexed sources retrieved — grounded in the provided impact result only."] if not sources else []),
        confidence="medium",
        usedLiveModel=used_live,
    )


def _recommended_path(affected: list[str], updates: list[str]) -> list[str]:
    path = ["Confirm the change scope with the design owner."]
    if affected:
        path.append(f"Update the affected modules: {', '.join(affected[:6])}.")
    if updates:
        path.append("Apply the required updates and re-run deterministic validation.")
    path.append("Run an expert review before PCB layout.")
    path.append("Create a revision change to track the update.")
    return path


def _revision_change_draft(change_desc: str, affected: list[str], updates: list[str]) -> str:
    lines = [f"Change: {change_desc}", ""]
    if affected:
        lines.append(f"Affected: {', '.join(affected)}")
    if updates:
        lines.append("Updates:")
        lines.extend(f"- {u}" for u in updates[:8])
    lines.append("")
    lines.append("Verification: re-run validation + expert review before PCB. Not manufacturing-ready.")
    return "\n".join(lines)
