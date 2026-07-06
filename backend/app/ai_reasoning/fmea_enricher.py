"""FMEA enrichment.

Suggests missing failure modes, improved causes/effects, mitigations, detection
controls and linked tests — grounded in the architecture, existing FMEA,
component docs, expert feedback and test plan. Proposals only; user approves.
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

# Candidate failure modes by subsystem (domain patterns — must be validated).
_FAILURE_MODE_LIBRARY: dict[str, list[tuple[str, str, str]]] = {
    "soil": [("Soil probe electrode corrosion over seasons", "Electrolytic corrosion in moist soil", "Drifting/failed moisture readings")],
    "power": [("3V3 rail droop under Wi-Fi TX peak", "Undersized regulator / decoupling", "Brownout resets during transmit")],
    "rf": [("Reduced Wi-Fi range from antenna detune", "Copper/enclosure too close to antenna", "Dropped telemetry / reconnect loops")],
    "temp": [("Temperature bias from self-heating / enclosure", "Poor airflow around the sensor", "Inaccurate temperature readings")],
    "connector": [("Soil connector ingress / intermittent contact", "Insufficient sealing or strain relief", "Intermittent probe signal")],
    "enclosure": [("Condensation on PCB in high humidity", "No conformal coating / venting", "Corrosion or leakage currents")],
}

_SUBSYSTEM_KEYS = {
    "soil": ["soil", "probe"],
    "power": ["power", "regulator", "3v3"],
    "rf": ["esp32", "antenna", "wi-fi", "wifi", "rf"],
    "temp": ["temp", "humidity", "sht"],
    "connector": ["connector"],
    "enclosure": ["enclosure", "housing"],
}


def enrich_fmea(req: ReasoningRequest) -> ReasoningResult:
    ctx = req.projectContext
    fmea = as_list(ctx.get("fmeaTopRisks"))
    architecture = " ".join(str(b.get("name", b) if isinstance(b, dict) else b) for b in as_list(ctx.get("architecture") or ctx.get("blocks"))).lower()
    existing_modes = " ".join(str(f.get("failureMode", "")) for f in fmea if isinstance(f, dict)).lower()

    sources, _ = retrieve_sources(req.projectId, req.query or "failure modes mitigations", req.scope)
    narrative, used_live = synthesize(
        "Suggest missing FMEA failure modes and improved mitigations/detection controls for this greenhouse "
        "sensor design, based on the architecture, existing FMEA, component docs and expert feedback. Propose "
        "linked tests. Do not assign fabricated S/O/D numbers without rationale.",
        sources,
    )

    proposals: list[ReasoningProposal] = []
    # 1) Missing failure modes for present subsystems.
    for subsystem, keys in _SUBSYSTEM_KEYS.items():
        present = any(k in architecture for k in keys)
        for mode, cause, effect in _FAILURE_MODE_LIBRARY.get(subsystem, []):
            covered = any(word in existing_modes for word in mode.lower().split()[:2])
            if present and not covered:
                proposals.append(
                    ReasoningProposal(
                        proposalType=ProposalType.FMEA_ITEM,
                        title=mode,
                        description=f"Cause: {cause}. Effect: {effect}.",
                        rationale=f"{subsystem} subsystem present but this failure mode is not in the FMEA (domain pattern — validate).",
                        severity="major" if subsystem in ("soil", "power", "rf") else "warning",
                        dueStage="before_pcb_layout",
                        targetModule="fmea",
                        sourceCitations=sources[:2],
                        payload={"failureMode": mode, "cause": cause, "effect": effect},
                        confidence="low",
                    )
                )

    # 2) Mitigations + tests for high/critical items lacking tests.
    for f in fmea:
        if not isinstance(f, dict):
            continue
        if f.get("criticality") in ("critical", "high") and not f.get("hasTest", False):
            code = f.get("code", "FMEA risk")
            proposals.append(
                ReasoningProposal(
                    proposalType=ProposalType.MITIGATION,
                    title=f"Add mitigation for {code}",
                    description=f"Mitigate: {f.get('failureMode', '')}",
                    rationale="High/critical FMEA risk — strengthen mitigation + detection.",
                    severity="major",
                    dueStage="before_pcb_layout",
                    targetModule="fmea",
                    sourceCitations=sources[:2],
                    payload={"fmeaCode": code, "note": "Add a detection control and design mitigation."},
                    confidence="medium",
                )
            )
            proposals.append(
                ReasoningProposal(
                    proposalType=ProposalType.TEST_CASE,
                    title=f"Test for {code}",
                    description=f"Verify: {f.get('failureMode', '')}",
                    rationale="High/critical FMEA risk lacks a linked test.",
                    severity="major",
                    dueStage="before_bringup",
                    targetModule="test_plan",
                    sourceCitations=sources[:2],
                    payload={"title": f"Verify: {f.get('failureMode', '')}", "purpose": str(f.get("failureMode", ""))},
                    confidence="medium",
                )
            )

    fmea_props = [p for p in proposals if p.proposalType == ProposalType.FMEA_ITEM]
    mit_props = [p for p in proposals if p.proposalType == ProposalType.MITIGATION]
    test_props = [p for p in proposals if p.proposalType == ProposalType.TEST_CASE]

    return ReasoningResult(
        kind=ReasoningKind.FMEA_ENRICHMENT,
        summary=summarize_line(narrative) if proposals else "Existing FMEA covers the provided subsystems; no obvious gaps.",
        sections=[
            ReasoningSection(title="Missing failure modes", items=[p.title for p in fmea_props] or ["(none)"]),
            ReasoningSection(title="Mitigation suggestions", items=[p.title for p in mit_props] or ["(none)"]),
            ReasoningSection(title="Detection controls / linked tests", items=[p.title for p in test_props] or ["(none)"]),
        ],
        proposals=proposals,
        sourceCitations=sources,
        assumptions=(["No indexed sources retrieved — grounded in provided context only."] if not sources else [])
        + ["Suggested failure modes are domain patterns — validate applicability before scoring S/O/D."],
        confidence="medium",
        usedLiveModel=used_live,
    )
