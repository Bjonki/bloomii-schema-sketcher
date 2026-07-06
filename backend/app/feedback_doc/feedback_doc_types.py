"""Expert Feedback + Document Intelligence Pipeline — data models.

Upload expert-review PDFs, emails, transcripts, annotated images, and notes;
parse, segment, classify, link to the project graph, and propose structured
engineering actions. Nothing is applied without user approval. Hardware-only;
no legal/compliance guarantees.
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
class DocumentType(str, Enum):
    EXPERT_REVIEW_PDF = "expert_review_pdf"
    EMAIL = "email"
    TRANSCRIPT = "transcript"
    ANNOTATED_IMAGE = "annotated_image"
    SCHEMATIC_NOTES = "schematic_notes"
    PCB_NOTES = "pcb_notes"
    MANUFACTURING_NOTES = "manufacturing_notes"
    COMPLIANCE_NOTES = "compliance_notes"
    FIRMWARE_NOTES = "firmware_notes"
    OTHER = "other"


class ReviewerRole(str, Enum):
    ELECTRONICS_ENGINEER = "electronics_engineer"
    PCB_DESIGNER = "pcb_designer"
    FIRMWARE_ENGINEER = "firmware_engineer"
    INDUSTRIAL_DESIGNER = "industrial_designer"
    MANUFACTURING_ADVISOR = "manufacturing_advisor"
    COMPLIANCE_ADVISOR = "compliance_advisor"
    HARDWARE_GENERALIST = "hardware_generalist"
    UNKNOWN = "unknown"


class FeedbackCategory(str, Enum):
    POWER = "power"
    USB_C = "usb_c"
    REGULATOR = "regulator"
    ESP32_MCU = "esp32_mcu"
    RF_ANTENNA = "rf_antenna"
    TEMP_HUMIDITY = "temp_humidity"
    SOIL_PROBE = "soil_probe"
    LIGHT_SENSOR = "light_sensor"
    CONNECTOR = "connector"
    ENCLOSURE = "enclosure"
    FIRMWARE = "firmware"
    TELEMETRY = "telemetry"
    DEBUG_TEST = "debug_test"
    PCB_LAYOUT = "pcb_layout"
    BOM_COMPONENT = "bom_component"
    MANUFACTURABILITY = "manufacturability"
    COMPLIANCE = "compliance"
    SCOPE = "scope"
    SAFETY = "safety"
    DOCUMENTATION = "documentation"
    UNKNOWN = "unknown"


class FeedbackSeverity(str, Enum):
    CRITICAL = "critical"
    MAJOR = "major"
    WARNING = "warning"
    SUGGESTION = "suggestion"
    INFO = "info"


class FeedbackType(str, Enum):
    ISSUE = "issue"
    RISK = "risk"
    RECOMMENDATION = "recommendation"
    QUESTION = "question"
    REQUIRED_CHANGE = "required_change"
    OPTIONAL_IMPROVEMENT = "optional_improvement"
    TEST_RECOMMENDATION = "test_recommendation"
    DOCUMENTATION_NOTE = "documentation_note"


class DueStage(str, Enum):
    BEFORE_EXPERT_REVIEW = "before_expert_review"
    BEFORE_PCB_LAYOUT = "before_pcb_layout"
    BEFORE_PCB_MANUFACTURE = "before_pcb_manufacture"
    BEFORE_BRINGUP = "before_bringup"
    BEFORE_GREENHOUSE_TEST = "before_greenhouse_test"
    BEFORE_PILOT = "before_pilot"
    FUTURE = "future"


class ParseStatus(str, Enum):
    NOT_PARSED = "not_parsed"
    PARSING = "parsing"
    PARSED = "parsed"
    FAILED = "failed"


class ClassificationStatus(str, Enum):
    NOT_CLASSIFIED = "not_classified"
    CLASSIFYING = "classifying"
    CLASSIFIED = "classified"
    FAILED = "failed"


class LinkTargetType(str, Enum):
    REQUIREMENT = "requirement"
    BLOCK = "block"
    COMPONENT = "component"
    NET = "net"
    PCB_CONSTRAINT = "pcb_constraint"
    FIRMWARE = "firmware"
    TEST = "test"
    FMEA = "fmea"


class FeedbackActionType(str, Enum):
    CREATE_EXPERT_FEEDBACK_ITEM = "create_expert_feedback_item"
    CREATE_EXPERT_ACTION = "create_expert_action"
    CREATE_CHANGE_REQUEST = "create_change_request"
    CREATE_FMEA_ITEM = "create_fmea_item"
    CREATE_TEST_CASE = "create_test_case"
    CREATE_PCB_CONSTRAINT = "create_pcb_constraint"
    CREATE_COMPONENT_WARNING = "create_component_warning"
    CREATE_COMPLIANCE_NOTE = "create_compliance_note"
    NO_ACTION = "no_action"


# -------------------------------------------------------------------- models --
class SourceCitation(BaseModel):
    documentId: str = ""
    filename: str = ""
    page: int | None = None
    location: str = ""
    text: str = ""


class SuggestedLink(BaseModel):
    targetType: LinkTargetType
    targetId: str
    targetName: str = ""
    confidence: str = "medium"


class ProposedFeedbackItem(BaseModel):
    title: str = ""
    summary: str = ""
    category: FeedbackCategory = FeedbackCategory.UNKNOWN
    severity: FeedbackSeverity = FeedbackSeverity.SUGGESTION
    feedbackType: FeedbackType = FeedbackType.RECOMMENDATION
    dueStage: DueStage = DueStage.BEFORE_EXPERT_REVIEW
    affectedArtifacts: list[str] = Field(default_factory=list)


class ParsedFeedbackSegment(BaseModel):
    id: str = Field(default_factory=lambda: gen_id("seg"))
    documentId: str
    projectId: str = ""
    text: str
    pageNumber: int | None = None
    sourceLocation: str = ""
    detectedCategory: FeedbackCategory = FeedbackCategory.UNKNOWN
    detectedSeverity: FeedbackSeverity = FeedbackSeverity.SUGGESTION
    confidence: str = "medium"
    suggestedLinks: list[SuggestedLink] = Field(default_factory=list)
    proposedFeedbackItem: ProposedFeedbackItem = Field(default_factory=ProposedFeedbackItem)
    approved: bool = False


class FeedbackActionProposal(BaseModel):
    id: str = Field(default_factory=lambda: gen_id("fbact"))
    actionType: FeedbackActionType
    title: str
    description: str = ""
    targetModule: str = ""
    segmentIds: list[str] = Field(default_factory=list)
    payload: dict = Field(default_factory=dict)
    sourceCitations: list[SourceCitation] = Field(default_factory=list)
    confidence: str = "medium"
    requiresUserApproval: bool = True


class FeedbackClassificationOutput(BaseModel):
    documentId: str
    feedbackItems: list[ParsedFeedbackSegment] = Field(default_factory=list)
    summary: str = ""
    criticalIssues: list[str] = Field(default_factory=list)
    majorIssues: list[str] = Field(default_factory=list)
    suggestions: list[str] = Field(default_factory=list)
    openQuestions: list[str] = Field(default_factory=list)
    proposedActions: list[FeedbackActionProposal] = Field(default_factory=list)
    sourceCitations: list[SourceCitation] = Field(default_factory=list)
    usedLiveModel: bool = False


class FeedbackDocument(BaseModel):
    id: str = Field(default_factory=lambda: gen_id("fbdoc"))
    projectId: str
    revisionId: str = ""
    filename: str
    contentType: str = "text/plain"
    documentType: DocumentType = DocumentType.OTHER
    reviewerName: str = ""
    reviewerRole: ReviewerRole = ReviewerRole.UNKNOWN
    reviewedArtifacts: list[str] = Field(default_factory=list)
    artifactId: str = ""  # Knowledge Lake link for retrieval
    blobPath: str = ""
    hash: str = ""
    parseStatus: ParseStatus = ParseStatus.NOT_PARSED
    classificationStatus: ClassificationStatus = ClassificationStatus.NOT_CLASSIFIED
    pageCount: int = 0
    segmentCount: int = 0
    approvedCount: int = 0
    createdAt: str = Field(default_factory=now_iso)


# --------------------------------------------------------- requests / apply ---
class PasteRequest(BaseModel):
    projectId: str
    revisionId: str = ""
    text: str
    filename: str = "pasted_feedback.txt"
    documentType: DocumentType = DocumentType.OTHER
    reviewerName: str = ""
    reviewerRole: ReviewerRole = ReviewerRole.UNKNOWN
    reviewedArtifacts: list[str] = Field(default_factory=list)


class ClassifyRequest(BaseModel):
    # Read-only project graph snapshot for linking (blocks, nets, components,
    # requirement codes, pcb/test/fmea ids). Assembled by the frontend.
    projectContext: dict = Field(default_factory=dict)


class ApplyRequest(BaseModel):
    segmentIds: list[str] = Field(default_factory=list)
    actionIds: list[str] = Field(default_factory=list)


class ApplyResponse(BaseModel):
    proposals: list[FeedbackActionProposal] = Field(default_factory=list)
    combinedFeedbackText: str = ""  # approved segments joined for a review session
    approvedSegmentCount: int = 0


DOCUMENT_TYPE_LABELS: dict[DocumentType, str] = {
    DocumentType.EXPERT_REVIEW_PDF: "Expert review PDF",
    DocumentType.EMAIL: "Email",
    DocumentType.TRANSCRIPT: "Meeting transcript",
    DocumentType.ANNOTATED_IMAGE: "Annotated image",
    DocumentType.SCHEMATIC_NOTES: "Schematic notes",
    DocumentType.PCB_NOTES: "PCB designer notes",
    DocumentType.MANUFACTURING_NOTES: "Manufacturing notes",
    DocumentType.COMPLIANCE_NOTES: "Compliance notes",
    DocumentType.FIRMWARE_NOTES: "Firmware notes",
    DocumentType.OTHER: "Other",
}
