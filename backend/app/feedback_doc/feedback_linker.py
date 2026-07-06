"""Feedback linking + output assembly.

Links classified segments to project graph nodes (requirements, blocks,
components, nets, PCB constraints, firmware, tests, FMEA) using the read-only
project-context snapshot, and builds the classification output + proposed
engineering actions. Never mutates project state.
"""

from __future__ import annotations

from .feedback_doc_types import (
    DueStage,
    FeedbackActionProposal,
    FeedbackActionType,
    FeedbackCategory,
    FeedbackClassificationOutput,
    FeedbackDocument,
    FeedbackSeverity,
    FeedbackType,
    LinkTargetType,
    ParsedFeedbackSegment,
    SourceCitation,
    SuggestedLink,
)

# projectContext keys -> link target types.
_LINK_SOURCES = [
    ("blocks", LinkTargetType.BLOCK, "name"),
    ("nets", LinkTargetType.NET, "name"),
    ("components", LinkTargetType.COMPONENT, "name"),
    ("requirements", LinkTargetType.REQUIREMENT, "code"),
    ("pcbConstraints", LinkTargetType.PCB_CONSTRAINT, "title"),
    ("tests", LinkTargetType.TEST, "title"),
    ("fmea", LinkTargetType.FMEA, "code"),
]


def _as_list(value) -> list:  # noqa: ANN001
    return value if isinstance(value, list) else []


def link_segment(seg: ParsedFeedbackSegment, project_context: dict) -> ParsedFeedbackSegment:
    low = seg.text.lower()
    links: list[SuggestedLink] = []
    for key, target_type, name_field in _LINK_SOURCES:
        for node in _as_list(project_context.get(key)):
            if not isinstance(node, dict):
                continue
            name = str(node.get(name_field, "") or node.get("name", "") or node.get("id", ""))
            node_id = str(node.get("id", "") or node.get("code", "") or name)
            if not name or len(name) < 2:
                continue
            if name.lower() in low:
                links.append(SuggestedLink(targetType=target_type, targetId=node_id, targetName=name, confidence="medium"))
    # Firmware module hints (no ids — logical names).
    for fw in _as_list(project_context.get("firmwareModules")):
        if isinstance(fw, str) and fw.lower() in low:
            links.append(SuggestedLink(targetType=LinkTargetType.FIRMWARE, targetId=fw, targetName=fw, confidence="low"))

    # Dedupe by (type, id).
    seen: set[tuple[str, str]] = set()
    deduped: list[SuggestedLink] = []
    for lk in links:
        key = (lk.targetType.value, lk.targetId)
        if key not in seen:
            seen.add(key)
            deduped.append(lk)
    seg.suggestedLinks = deduped[:6]
    return seg


def link_segments(segments: list[ParsedFeedbackSegment], project_context: dict) -> list[ParsedFeedbackSegment]:
    for seg in segments:
        link_segment(seg, project_context)
    return segments


def _citation(doc: FeedbackDocument, seg: ParsedFeedbackSegment) -> SourceCitation:
    return SourceCitation(documentId=doc.id, filename=doc.filename, page=seg.pageNumber, location=seg.sourceLocation, text=seg.text[:160])


_PCB_CATEGORIES = {FeedbackCategory.PCB_LAYOUT, FeedbackCategory.RF_ANTENNA, FeedbackCategory.MANUFACTURABILITY, FeedbackCategory.CONNECTOR}


def action_for_segment(doc: FeedbackDocument, seg: ParsedFeedbackSegment) -> FeedbackActionProposal | None:
    item = seg.proposedFeedbackItem
    cite = [_citation(doc, seg)]
    base = dict(title=item.title, description=item.summary, segmentIds=[seg.id], sourceCitations=cite, confidence=seg.confidence)

    if item.feedbackType == FeedbackType.TEST_RECOMMENDATION:
        return FeedbackActionProposal(actionType=FeedbackActionType.CREATE_TEST_CASE, targetModule="test_plan", payload={"title": item.title, "purpose": item.summary}, **base)
    if item.feedbackType in (FeedbackType.RISK,) or item.category == FeedbackCategory.SAFETY:
        return FeedbackActionProposal(actionType=FeedbackActionType.CREATE_FMEA_ITEM, targetModule="fmea", payload={"failureMode": item.title, "effect": item.summary}, **base)
    if item.category in _PCB_CATEGORIES:
        return FeedbackActionProposal(actionType=FeedbackActionType.CREATE_PCB_CONSTRAINT, targetModule="pcb", payload={"title": item.title, "description": item.summary}, **base)
    if item.category == FeedbackCategory.COMPLIANCE:
        return FeedbackActionProposal(actionType=FeedbackActionType.CREATE_COMPLIANCE_NOTE, targetModule="compliance", payload={"note": item.summary}, **base)
    if item.category == FeedbackCategory.BOM_COMPONENT:
        return FeedbackActionProposal(actionType=FeedbackActionType.CREATE_COMPONENT_WARNING, targetModule="components", payload={"note": item.summary}, **base)
    if item.severity in (FeedbackSeverity.CRITICAL, FeedbackSeverity.MAJOR) or item.feedbackType == FeedbackType.REQUIRED_CHANGE:
        return FeedbackActionProposal(actionType=FeedbackActionType.CREATE_CHANGE_REQUEST, targetModule="revisions", payload={"title": item.title, "description": item.summary}, **base)
    return None


def build_output(doc: FeedbackDocument, segments: list[ParsedFeedbackSegment], used_live: bool) -> FeedbackClassificationOutput:
    critical = [s.text for s in segments if s.detectedSeverity == FeedbackSeverity.CRITICAL]
    major = [s.text for s in segments if s.detectedSeverity == FeedbackSeverity.MAJOR]
    suggestions = [s.text for s in segments if s.detectedSeverity in (FeedbackSeverity.SUGGESTION, FeedbackSeverity.INFO)]
    questions = [s.text for s in segments if s.proposedFeedbackItem.feedbackType == FeedbackType.QUESTION]

    proposals: list[FeedbackActionProposal] = []
    for seg in segments:
        p = action_for_segment(doc, seg)
        if p is not None:
            proposals.append(p)

    summary = (
        f"{len(segments)} feedback segment(s): {len(critical)} critical, {len(major)} major, "
        f"{len(suggestions)} suggestion/info, {len(questions)} question(s). "
        "Deterministic classification — verify before importing."
    )
    citations = [_citation(doc, s) for s in segments[:20]]

    return FeedbackClassificationOutput(
        documentId=doc.id,
        feedbackItems=segments,
        summary=summary,
        criticalIssues=critical,
        majorIssues=major,
        suggestions=suggestions,
        openQuestions=questions,
        proposedActions=proposals,
        sourceCitations=citations,
        usedLiveModel=used_live,
    )


def build_apply_proposals(doc: FeedbackDocument, segments: list[ParsedFeedbackSegment], segment_ids: list[str]) -> tuple[list[FeedbackActionProposal], str]:
    """Build action proposals for the selected (approved) segments + combined text."""
    selected = [s for s in segments if not segment_ids or s.id in segment_ids]
    proposals: list[FeedbackActionProposal] = []
    for seg in selected:
        p = action_for_segment(doc, seg)
        if p is not None:
            proposals.append(p)
    # Combined feedback text preserves original wording for a review session.
    combined = "\n".join(f"- {s.text}" for s in selected)
    return proposals, combined
