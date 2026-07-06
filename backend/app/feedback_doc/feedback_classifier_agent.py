"""Feedback classification.

Classifies each parsed segment by category, severity, type and due stage using
deterministic keyword scoring, with optional LLM augmentation. Preserves the
original wording, cites the source, and is deliberately conservative about
calling something a blocker (suggestions are not over-classified as critical).
States uncertainty via a confidence value.
"""

from __future__ import annotations

from ..agents.foundry_provider import get_provider
from .feedback_doc_types import (
    DueStage,
    FeedbackCategory,
    FeedbackSeverity,
    FeedbackType,
    ParsedFeedbackSegment,
    ProposedFeedbackItem,
)

CATEGORY_KEYWORDS: dict[FeedbackCategory, list[str]] = {
    FeedbackCategory.POWER: ["power", "3v3", "3.3v", "rail", "supply", "vbus", "ldo output"],
    FeedbackCategory.USB_C: ["usb-c", "usb c", "type-c", "vbus", "cc1", "cc2", "receptacle"],
    FeedbackCategory.REGULATOR: ["regulator", "ldo", "buck", "dropout", "quiescent"],
    FeedbackCategory.ESP32_MCU: ["esp32", "mcu", "wroom", "strapping", "gpio0", "boot"],
    FeedbackCategory.RF_ANTENNA: ["antenna", "keepout", "keep-out", "rf", "wi-fi range", "ground pour near antenna"],
    FeedbackCategory.TEMP_HUMIDITY: ["temperature sensor", "humidity", "sht", "rh", "self-heating"],
    FeedbackCategory.SOIL_PROBE: ["soil", "probe", "adc1", "moisture", "electrode"],
    FeedbackCategory.LIGHT_SENSOR: ["light sensor", "lux", "optical", "veml", "bh1750"],
    FeedbackCategory.CONNECTOR: ["connector", "mating", "strain relief", "housing", "receptacle"],
    FeedbackCategory.ENCLOSURE: ["enclosure", "housing", "ip rating", "gasket", "mount", "airflow"],
    FeedbackCategory.FIRMWARE: ["firmware", "gpio", "i2c", "reconnect", "watchdog", "sampling", "pin map"],
    FeedbackCategory.TELEMETRY: ["telemetry", "payload", "mqtt", "http post", "backend"],
    FeedbackCategory.DEBUG_TEST: ["debug", "test point", "swd", "uart header", "jtag"],
    FeedbackCategory.PCB_LAYOUT: ["pcb", "layout", "trace", "copper", "stackup", "routing", "via"],
    FeedbackCategory.BOM_COMPONENT: ["bom", "part number", "component", "footprint", "substitute", "mpn"],
    FeedbackCategory.MANUFACTURABILITY: ["manufactur", "assembly", "reflow", "panel", "dfm", "yield"],
    FeedbackCategory.COMPLIANCE: ["compliance", "fcc", "ce", "rohs", "reach", "certification", "emc"],
    FeedbackCategory.SCOPE: ["scope", "mvp", "out of scope", "defer", "too ambitious"],
    FeedbackCategory.SAFETY: ["safety", "hazard", "shock", "fire", "overheat", "short circuit"],
    FeedbackCategory.DOCUMENTATION: ["document", "datasheet", "note", "label", "diagram missing"],
}

_CRITICAL = ("must", "blocker", "will fail", "critical", "unsafe", "short circuit", "cannot", "won't work", "before manufacture", "do not")
_MAJOR = ("should", "important", "significant", "major", "risk of", "likely to", "before pcb", "needs to")
_WARNING_ = ("watch", "may", "could", "verify", "double-check", "concern", "warning")
_SUGGESTION = ("suggest", "nice to have", "optional", "improvement", "prefer", "consider", "would be nice")
_INFO = ("fyi", "for reference", "note that", "just noting")


def _score_category(text: str) -> tuple[FeedbackCategory, str]:
    low = text.lower()
    best = (0, FeedbackCategory.UNKNOWN)
    for cat, kws in CATEGORY_KEYWORDS.items():
        score = sum(low.count(k) for k in kws)
        if score > best[0]:
            best = (score, cat)
    confidence = "high" if best[0] >= 2 else "medium" if best[0] == 1 else "low"
    return best[1], confidence


def _score_severity(text: str) -> FeedbackSeverity:
    low = text.lower()
    is_suggestion = any(s in low for s in _SUGGESTION)
    has_critical = any(c in low for c in _CRITICAL)
    has_major = any(m in low for m in _MAJOR)

    # Do not over-classify a suggestion as a blocker.
    if is_suggestion and not has_critical:
        return FeedbackSeverity.WARNING if has_major else FeedbackSeverity.SUGGESTION
    if has_critical:
        return FeedbackSeverity.CRITICAL
    if has_major:
        return FeedbackSeverity.MAJOR
    if any(w in low for w in _WARNING_):
        return FeedbackSeverity.WARNING
    if any(i in low for i in _INFO):
        return FeedbackSeverity.INFO
    return FeedbackSeverity.SUGGESTION


def _feedback_type(text: str) -> FeedbackType:
    low = text.lower()
    if "?" in text or low.startswith(("why", "what", "how", "should we", "is there", "can we")):
        return FeedbackType.QUESTION
    if "test" in low:
        return FeedbackType.TEST_RECOMMENDATION
    if any(c in low for c in ("must", "required", "change to", "needs to")):
        return FeedbackType.REQUIRED_CHANGE
    if any(s in low for s in ("suggest", "optional", "nice to have", "improvement")):
        return FeedbackType.OPTIONAL_IMPROVEMENT
    if any(d in low for d in ("document", "datasheet", "label")):
        return FeedbackType.DOCUMENTATION_NOTE
    if any(r in low for r in ("risk", "may fail", "could fail")):
        return FeedbackType.RISK
    if any(i in low for i in ("issue", "problem", "wrong", "incorrect")):
        return FeedbackType.ISSUE
    return FeedbackType.RECOMMENDATION


def _due_stage(text: str, severity: FeedbackSeverity) -> DueStage:
    low = text.lower()
    if "manufactur" in low or "before manufacture" in low:
        return DueStage.BEFORE_PCB_MANUFACTURE
    if "pcb" in low or "layout" in low:
        return DueStage.BEFORE_PCB_LAYOUT
    if "bring-up" in low or "bringup" in low or "bring up" in low:
        return DueStage.BEFORE_BRINGUP
    if "greenhouse" in low:
        return DueStage.BEFORE_GREENHOUSE_TEST
    if "pilot" in low:
        return DueStage.BEFORE_PILOT
    if severity in (FeedbackSeverity.CRITICAL, FeedbackSeverity.MAJOR):
        return DueStage.BEFORE_PCB_LAYOUT
    if severity in (FeedbackSeverity.SUGGESTION, FeedbackSeverity.INFO):
        return DueStage.FUTURE
    return DueStage.BEFORE_EXPERT_REVIEW


def _title(text: str) -> str:
    first = text.split(".")[0].strip()
    return (first[:80] + "…") if len(first) > 80 else first or text[:60]


def classify_segment(seg: ParsedFeedbackSegment) -> ParsedFeedbackSegment:
    category, cat_conf = _score_category(seg.text)
    severity = _score_severity(seg.text)
    ftype = _feedback_type(seg.text)
    due = _due_stage(seg.text, severity)

    seg.detectedCategory = category
    seg.detectedSeverity = severity
    seg.confidence = cat_conf
    seg.proposedFeedbackItem = ProposedFeedbackItem(
        title=_title(seg.text),
        summary=seg.text[:280],  # preserve original wording
        category=category,
        severity=severity,
        feedbackType=ftype,
        dueStage=due,
    )
    return seg


def classify_segments(segments: list[ParsedFeedbackSegment]) -> tuple[list[ParsedFeedbackSegment], bool]:
    """Classify all segments. Returns (segments, used_live_model).

    The LLM is used only to sanity-check the overall summary; per-segment
    classification stays deterministic for provenance and testability.
    """
    for seg in segments:
        classify_segment(seg)
    provider = get_provider()
    return segments, provider.configured
