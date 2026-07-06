"""Datasheet + Component Intelligence Pipeline — data models.

Extracts hardware-engineering data from user-provided datasheets/app notes into
structured, CITED, verifiable specs that can be applied (with confirmation) to
the Component Mapping, Electrical Budget, PCB Constraints, FMEA, Firmware and
Test Plan modules.

IMPORTANT: AI extraction is never a final engineering decision. Every extracted
value is marked `extracted_unverified` until a human verifies it.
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


# --------------------------------------------------------------------- enums --
class ComponentRole(str, Enum):
    ESP32_MODULE = "esp32_module"
    REGULATOR = "regulator"
    TEMP_RH_SENSOR = "temp_rh_sensor"
    LIGHT_SENSOR = "light_sensor"
    USBC_CONNECTOR = "usbc_connector"
    SOIL_CONNECTOR = "soil_connector"
    CONNECTOR = "connector"
    TEST_POINT_ASSEMBLY = "test_point_assembly"
    PCB_LAYOUT = "pcb_layout"
    ENVIRONMENTAL_SENSOR = "environmental_sensor"
    UNKNOWN = "unknown"


class DocumentType(str, Enum):
    DATASHEET = "datasheet"
    APP_NOTE = "app_note"
    LAYOUT_GUIDE = "layout_guide"
    USER_MANUAL = "user_manual"
    CERTIFICATION_DOC = "certification_doc"
    UNKNOWN = "unknown"


class ParseStatus(str, Enum):
    NOT_PARSED = "not_parsed"
    PARSING = "parsing"
    PARSED = "parsed"
    FAILED = "failed"


class ExtractionStatus(str, Enum):
    NOT_EXTRACTED = "not_extracted"
    EXTRACTING = "extracting"
    EXTRACTED = "extracted"
    FAILED = "failed"


class VerificationStatus(str, Enum):
    EXTRACTED_UNVERIFIED = "extracted_unverified"
    USER_VERIFIED = "user_verified"
    EXPERT_VERIFIED = "expert_verified"
    REJECTED = "rejected"


class FieldCategory(str, Enum):
    ELECTRICAL = "electrical"
    MECHANICAL = "mechanical"
    ENVIRONMENTAL = "environmental"
    INTERFACE = "interface"
    LAYOUT = "layout"
    FIRMWARE = "firmware"
    COMPLIANCE = "compliance"
    PACKAGING = "packaging"
    SOURCING = "sourcing"


class TargetModule(str, Enum):
    COMPONENT_MAPPING = "component_mapping"
    ELECTRICAL_BUDGET = "electrical_budget"
    PCB_CONSTRAINTS = "pcb_constraints"
    FIRMWARE = "firmware"
    FMEA = "fmea"
    TEST_PLAN = "test_plan"
    COMPLIANCE = "compliance"


# ------------------------------------------------------------------- models ---
class SourceCitation(BaseModel):
    datasheetId: str = ""
    filename: str = ""
    page: int | None = None
    text: str = ""


class ExtractedField(BaseModel):
    id: str = Field(default_factory=lambda: gen_id("fld"))
    name: str
    value: str = ""
    unit: str = ""
    category: FieldCategory = FieldCategory.ELECTRICAL
    sourcePage: int | None = None
    sourceText: str = ""
    confidence: str = "medium"  # low | medium | high
    verificationStatus: VerificationStatus = VerificationStatus.EXTRACTED_UNVERIFIED
    notes: str = ""


class ExtractedComponentSpec(BaseModel):
    id: str = Field(default_factory=lambda: gen_id("spec"))
    datasheetId: str
    projectId: str = ""
    componentRole: ComponentRole = ComponentRole.UNKNOWN
    partNumber: str = ""
    manufacturer: str = ""
    extractedFields: list[ExtractedField] = Field(default_factory=list)
    sourceCitations: list[SourceCitation] = Field(default_factory=list)
    confidence: str = "medium"
    verificationStatus: VerificationStatus = VerificationStatus.EXTRACTED_UNVERIFIED
    warnings: list[str] = Field(default_factory=list)
    usedLiveModel: bool = False
    createdAt: str = Field(default_factory=now_iso)


class DatasheetDocument(BaseModel):
    id: str = Field(default_factory=lambda: gen_id("ds"))
    projectId: str
    artifactId: str = ""  # link to the Knowledge Lake artifact (for retrieval)
    filename: str
    contentType: str = "application/pdf"
    componentRole: ComponentRole = ComponentRole.UNKNOWN
    candidateComponentId: str = ""  # target block/component id in the design
    manufacturer: str = ""
    partNumber: str = ""
    documentType: DocumentType = DocumentType.UNKNOWN
    parseStatus: ParseStatus = ParseStatus.NOT_PARSED
    extractionStatus: ExtractionStatus = ExtractionStatus.NOT_EXTRACTED
    confidence: str = "medium"
    pageCount: int = 0
    verifiedFieldCount: int = 0
    appliedFieldCount: int = 0
    hash: str = ""
    createdAt: str = Field(default_factory=now_iso)


# ---------------------------------------------------------- requests/apply ----
class ParseResult(BaseModel):
    datasheetId: str
    parseStatus: ParseStatus
    pageCount: int
    tablesExtracted: int
    error: str | None = None


class FieldVerification(BaseModel):
    fieldId: str
    verificationStatus: VerificationStatus


class VerifyRequest(BaseModel):
    specId: str
    verifications: list[FieldVerification] = Field(default_factory=list)


class ApplyProposal(BaseModel):
    id: str = Field(default_factory=lambda: gen_id("dsapply"))
    targetModule: TargetModule
    title: str
    description: str = ""
    fieldIds: list[str] = Field(default_factory=list)
    payload: dict = Field(default_factory=dict)
    sourceCitations: list[SourceCitation] = Field(default_factory=list)
    confidence: str = "medium"
    requiresUserApproval: bool = True


class ApplyRequest(BaseModel):
    specId: str
    targetModule: TargetModule
    # Only verified fields may be applied; the backend enforces this too.
    fieldIds: list[str] = Field(default_factory=list)
    candidateComponentId: str = ""


class ApplyResponse(BaseModel):
    proposals: list[ApplyProposal] = Field(default_factory=list)
    skippedUnverified: list[str] = Field(default_factory=list)


ROLE_LABELS: dict[ComponentRole, str] = {
    ComponentRole.ESP32_MODULE: "ESP32 module",
    ComponentRole.REGULATOR: "Regulator",
    ComponentRole.TEMP_RH_SENSOR: "Temp/RH sensor",
    ComponentRole.LIGHT_SENSOR: "Light sensor",
    ComponentRole.USBC_CONNECTOR: "USB-C connector",
    ComponentRole.SOIL_CONNECTOR: "Soil connector",
    ComponentRole.CONNECTOR: "Connector",
    ComponentRole.TEST_POINT_ASSEMBLY: "Test point / assembly",
    ComponentRole.PCB_LAYOUT: "PCB layout guide",
    ComponentRole.ENVIRONMENTAL_SENSOR: "Environmental sensor",
    ComponentRole.UNKNOWN: "Unknown",
}
