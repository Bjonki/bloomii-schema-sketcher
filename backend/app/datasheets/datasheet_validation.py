"""Datasheet extraction validation.

Produces conservative warnings so users never treat AI-extracted specs as final
engineering decisions. Hardware-only.
"""

from __future__ import annotations

from .datasheet_types import (
    ComponentRole,
    ExtractedComponentSpec,
    VerificationStatus,
)


def _has_field(spec: ExtractedComponentSpec, *needles: str) -> bool:
    for f in spec.extractedFields:
        name = f.name.lower()
        if any(n in name for n in needles) and f.value.strip():
            return True
    return False


def _field(spec: ExtractedComponentSpec, *needles: str):
    for f in spec.extractedFields:
        if any(n in f.name.lower() for n in needles):
            return f
    return None


def validate_spec(spec: ExtractedComponentSpec) -> list[str]:
    warnings: list[str] = []

    if spec.confidence == "low":
        warnings.append("Extraction confidence is LOW — verify every field against the datasheet.")

    if not spec.partNumber.strip():
        warnings.append("Exact part number not extracted — the exact part must be confirmed before PCB.")

    footprint = _field(spec, "footprint", "package")
    if footprint and footprint.verificationStatus == VerificationStatus.EXTRACTED_UNVERIFIED:
        warnings.append("Footprint/package extracted but NOT verified — do not lay out until verified.")

    if not _has_field(spec, "current"):
        warnings.append("No current rating extracted — required for the electrical budget.")

    role = spec.componentRole
    if role == ComponentRole.ESP32_MODULE and not _has_field(spec, "keepout", "keep-out", "antenna keepout"):
        warnings.append("RF module: antenna keep-out guidance missing — required before PCB layout.")

    if role == ComponentRole.REGULATOR:
        if not _has_field(spec, "capacitor"):
            warnings.append("Regulator: recommended input/output capacitors missing.")
        if not _has_field(spec, "layout"):
            warnings.append("Regulator: layout/thermal notes missing.")

    if role in (ComponentRole.TEMP_RH_SENSOR, ComponentRole.LIGHT_SENSOR, ComponentRole.ENVIRONMENTAL_SENSOR):
        if not _has_field(spec, "operating temperature", "operating humidity", "environmental"):
            warnings.append("Sensor: environmental limits missing — needed for greenhouse suitability.")

    return warnings


def confidence_is_low(spec: ExtractedComponentSpec) -> bool:
    return spec.confidence == "low"
