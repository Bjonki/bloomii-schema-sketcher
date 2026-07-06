"""Structured component-spec extraction.

Combines deterministic regex/keyword extraction (works offline, always cited)
with optional LLM augmentation via the agent provider (Azure OpenAI / Foundry).
Every extracted value cites a source page + quote and is marked unverified.
Never invents values.
"""

from __future__ import annotations

import re

from ..agents.foundry_provider import get_provider
from .datasheet_types import (
    ApplyProposal,
    ComponentRole,
    ExtractedComponentSpec,
    ExtractedField,
    FieldCategory,
    SourceCitation,
    TargetModule,
    VerificationStatus,
    gen_id,
)
from .datasheet_validation import validate_spec
from .extraction_prompts import (
    EXTRACTION_SYSTEM,
    FIELD_SCHEMAS,
    FieldSpec,
    build_extraction_prompt,
)

_SENTENCE_SPLIT = re.compile(r"(?<=[.;:])\s+")


def _find_in_pages(spec: FieldSpec, pages: list[dict]) -> ExtractedField | None:
    for page in pages:
        page_no = page.get("pageNumber")
        text = str(page.get("text", ""))
        low = text.lower()
        if not any(k.lower() in low for k in spec.keywords) and not spec.patterns:
            continue
        # Prefer a regex pattern match for a precise value.
        for pat in spec.patterns:
            m = re.search(pat, text)
            if m:
                snippet = _context_around(text, m.start(), m.end())
                return ExtractedField(
                    name=spec.name,
                    value=m.group(1).strip(),
                    unit=spec.unit,
                    category=spec.category,
                    sourcePage=page_no,
                    sourceText=snippet,
                    confidence="medium",
                )
        # Otherwise capture the sentence containing the keyword (low confidence).
        for kw in spec.keywords:
            idx = low.find(kw.lower())
            if idx >= 0:
                sentence = _sentence_at(text, idx)
                return ExtractedField(
                    name=spec.name,
                    value=sentence[:200],
                    unit=spec.unit,
                    category=spec.category,
                    sourcePage=page_no,
                    sourceText=sentence,
                    confidence="low",
                    notes="Keyword match — verify the exact value.",
                )
    return None


def _context_around(text: str, start: int, end: int, radius: int = 90) -> str:
    a = max(0, start - radius)
    b = min(len(text), end + radius)
    return " ".join(text[a:b].split())


def _sentence_at(text: str, idx: int) -> str:
    sentences = _SENTENCE_SPLIT.split(text)
    pos = 0
    for s in sentences:
        pos += len(s) + 1
        if pos >= idx:
            return " ".join(s.split())
    return " ".join(text[max(0, idx - 80): idx + 120].split())


def _guess_part_and_mfr(pages: list[dict]) -> tuple[str, str]:
    if not pages:
        return "", ""
    head = str(pages[0].get("text", ""))[:600]
    part = ""
    m = re.search(r"\b([A-Z]{2,}[A-Z0-9]*-?[A-Z0-9]{2,})\b", head)
    if m:
        part = m.group(1)
    mfr = ""
    for name in ("Espressif", "Texas Instruments", "STMicroelectronics", "Sensirion", "Bosch", "ROHM", "Vishay", "Molex", "TE Connectivity", "Amphenol", "JST", "Würth", "Wurth"):
        if name.lower() in head.lower():
            mfr = name
            break
    return part, mfr


def _llm_augment(role: ComponentRole, part_hint: str, pages: list[dict], existing: dict[str, ExtractedField]) -> tuple[list[ExtractedField], bool]:
    provider = get_provider()
    # Build a compact, page-marked context.
    context = "\n".join(f"[page {p.get('pageNumber')}] {str(p.get('text',''))[:900]}" for p in pages[:8])
    prompt = build_extraction_prompt(role, part_hint, context)
    chat = provider.chat(EXTRACTION_SYSTEM, prompt, max_tokens=800)
    if not chat.used_live_model:
        return [], False  # offline: rely on deterministic extraction only

    fields: list[ExtractedField] = []
    schema_by_name = {s.name.lower(): s for s in FIELD_SCHEMAS.get(role, [])}
    for line in chat.text.splitlines():
        if "|" not in line:
            continue
        parts = [p.strip() for p in line.split("|")]
        if len(parts) < 2 or not parts[1]:
            continue
        name = parts[0].lstrip("-* ").strip()
        if name.lower() in existing:  # deterministic value wins for provenance
            continue
        spec = schema_by_name.get(name.lower())
        page = None
        if len(parts) >= 4 and parts[3].isdigit():
            page = int(parts[3])
        fields.append(ExtractedField(
            name=name,
            value=parts[1],
            unit=parts[2] if len(parts) >= 3 else (spec.unit if spec else ""),
            category=spec.category if spec else FieldCategory.ELECTRICAL,
            sourcePage=page,
            sourceText=parts[4].strip('"') if len(parts) >= 5 else "",
            confidence="medium",
            notes="LLM-extracted — verify against the datasheet.",
        ))
    return fields, True


def extract_spec(doc, pages: list[dict], role: ComponentRole) -> ExtractedComponentSpec:
    """Extract a component spec (deterministic + optional LLM). All unverified."""
    part, mfr = _guess_part_and_mfr(pages)
    part = doc.partNumber or part
    mfr = doc.manufacturer or mfr

    fields: list[ExtractedField] = []
    for spec in FIELD_SCHEMAS.get(role, []):
        found = _find_in_pages(spec, pages)
        if found:
            fields.append(found)

    existing = {f.name.lower(): f for f in fields}
    llm_fields, used_live = _llm_augment(role, part, pages, existing)
    fields.extend(llm_fields)

    citations = _dedupe_citations(doc, fields)
    confidence = _overall_confidence(fields)

    result = ExtractedComponentSpec(
        id=gen_id("spec"),
        datasheetId=doc.id,
        projectId=doc.projectId,
        componentRole=role,
        partNumber=part,
        manufacturer=mfr,
        extractedFields=fields,
        sourceCitations=citations,
        confidence=confidence,
        verificationStatus=VerificationStatus.EXTRACTED_UNVERIFIED,
        usedLiveModel=used_live,
    )
    result.warnings = validate_spec(result)
    return result


def _dedupe_citations(doc, fields: list[ExtractedField]) -> list[SourceCitation]:
    seen: set[int | None] = set()
    out: list[SourceCitation] = []
    for f in fields:
        if f.sourcePage in seen:
            continue
        seen.add(f.sourcePage)
        out.append(SourceCitation(datasheetId=doc.id, filename=doc.filename, page=f.sourcePage, text=f.sourceText[:160]))
    return out


def _overall_confidence(fields: list[ExtractedField]) -> str:
    if not fields:
        return "low"
    highish = sum(1 for f in fields if f.confidence in ("medium", "high"))
    ratio = highish / len(fields)
    if ratio >= 0.6 and len(fields) >= 4:
        return "high"
    if ratio >= 0.3:
        return "medium"
    return "low"


# --------------------------------------------------------------- apply --------
_VERIFIED = {VerificationStatus.USER_VERIFIED, VerificationStatus.EXPERT_VERIFIED}
_CATEGORY_MODULE = {
    TargetModule.ELECTRICAL_BUDGET: {FieldCategory.ELECTRICAL},
    TargetModule.PCB_CONSTRAINTS: {FieldCategory.LAYOUT, FieldCategory.MECHANICAL, FieldCategory.PACKAGING},
    TargetModule.FIRMWARE: {FieldCategory.INTERFACE, FieldCategory.FIRMWARE},
    TargetModule.COMPLIANCE: {FieldCategory.COMPLIANCE},
}


def _citations_for(spec: ExtractedComponentSpec, fields: list[ExtractedField]) -> list[SourceCitation]:
    out: list[SourceCitation] = []
    seen: set[int | None] = set()
    for f in fields:
        if f.sourcePage in seen:
            continue
        seen.add(f.sourcePage)
        out.append(SourceCitation(datasheetId=spec.datasheetId, filename="", page=f.sourcePage, text=f.sourceText[:160]))
    return out


def build_apply_proposals(
    spec: ExtractedComponentSpec,
    target: TargetModule,
    field_ids: list[str],
    candidate_component_id: str,
) -> tuple[list[ApplyProposal], list[str]]:
    """Build proposals from VERIFIED fields only. Returns (proposals, skipped)."""
    selected = [f for f in spec.extractedFields if f.id in field_ids] if field_ids else spec.extractedFields
    verified = [f for f in selected if f.verificationStatus in _VERIFIED]
    skipped = [f.id for f in selected if f.verificationStatus not in _VERIFIED]

    if not verified:
        return [], skipped

    block = candidate_component_id or spec.componentRole.value
    cites = _citations_for(spec, verified)
    fmt = "; ".join(f"{f.name}: {f.value}{(' ' + f.unit) if f.unit else ''}" for f in verified)
    proposals: list[ApplyProposal] = []

    if target == TargetModule.COMPONENT_MAPPING:
        proposals.append(ApplyProposal(
            targetModule=target,
            title=f"Update component note for {block}",
            description=f"Verified datasheet specs for {spec.partNumber or block}: {fmt}",
            fieldIds=[f.id for f in verified],
            payload={"blockId": block, "partNumber": spec.partNumber, "manufacturer": spec.manufacturer, "note": fmt},
            sourceCitations=cites,
            confidence=spec.confidence,
        ))
    else:
        cats = _CATEGORY_MODULE.get(target)
        relevant = [f for f in verified if (cats is None or f.category in cats)] if cats else verified
        if target == TargetModule.FMEA:
            relevant = verified
            title = f"Consider datasheet-driven failure mode for {block}"
            payload = {"failureMode": f"{block}: verify limits — {fmt}", "notes": "From verified datasheet fields."}
        elif target == TargetModule.TEST_PLAN:
            relevant = verified
            title = f"Add component test for {block}"
            payload = {"title": f"Verify {block} against datasheet", "purpose": fmt}
        elif target == TargetModule.ELECTRICAL_BUDGET:
            title = f"Update electrical budget for {block}"
            payload = {"blockId": block, "fields": [{"name": f.name, "value": f.value, "unit": f.unit} for f in relevant]}
        elif target == TargetModule.PCB_CONSTRAINTS:
            title = f"Create PCB constraint for {block}"
            payload = {"title": f"{block} layout per datasheet", "description": "; ".join(f"{f.name}: {f.value}" for f in relevant)}
        elif target == TargetModule.FIRMWARE:
            title = f"Firmware interface note for {block}"
            payload = {"note": "; ".join(f"{f.name}: {f.value}" for f in relevant)}
        else:  # COMPLIANCE
            title = f"Compliance awareness note for {block}"
            payload = {"note": "; ".join(f"{f.name}: {f.value}" for f in relevant) or "Review compliance fields with a qualified expert."}

        if relevant or target in (TargetModule.FMEA, TargetModule.TEST_PLAN, TargetModule.COMPLIANCE):
            proposals.append(ApplyProposal(
                targetModule=target,
                title=title,
                description=fmt,
                fieldIds=[f.id for f in relevant] or [f.id for f in verified],
                payload=payload,
                sourceCitations=cites,
                confidence=spec.confidence,
            ))

    return proposals, skipped
