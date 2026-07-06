/**
 * Datasheet + Component Intelligence Pipeline — shared types.
 *
 * Mirrors backend `backend/app/datasheets/`. Hardware engineering scope only.
 * AI extraction is never final: every field is `extracted_unverified` until a
 * human verifies it, and only verified fields can be applied.
 */

export type ComponentRole =
  | "esp32_module"
  | "regulator"
  | "temp_rh_sensor"
  | "light_sensor"
  | "usbc_connector"
  | "soil_connector"
  | "connector"
  | "test_point_assembly"
  | "pcb_layout"
  | "environmental_sensor"
  | "unknown";

export type DocumentType =
  | "datasheet"
  | "app_note"
  | "layout_guide"
  | "user_manual"
  | "certification_doc"
  | "unknown";

export type ParseStatus = "not_parsed" | "parsing" | "parsed" | "failed";
export type ExtractionStatus = "not_extracted" | "extracting" | "extracted" | "failed";
export type VerificationStatus = "extracted_unverified" | "user_verified" | "expert_verified" | "rejected";
export type FieldCategory =
  | "electrical"
  | "mechanical"
  | "environmental"
  | "interface"
  | "layout"
  | "firmware"
  | "compliance"
  | "packaging"
  | "sourcing";

export type TargetModule =
  | "component_mapping"
  | "electrical_budget"
  | "pcb_constraints"
  | "firmware"
  | "fmea"
  | "test_plan"
  | "compliance";

export type Confidence = "low" | "medium" | "high";

export interface SourceCitation {
  datasheetId: string;
  filename: string;
  page: number | null;
  text: string;
}

export interface ExtractedField {
  id: string;
  name: string;
  value: string;
  unit: string;
  category: FieldCategory;
  sourcePage: number | null;
  sourceText: string;
  confidence: Confidence;
  verificationStatus: VerificationStatus;
  notes: string;
}

export interface ExtractedComponentSpec {
  id: string;
  datasheetId: string;
  projectId: string;
  componentRole: ComponentRole;
  partNumber: string;
  manufacturer: string;
  extractedFields: ExtractedField[];
  sourceCitations: SourceCitation[];
  confidence: Confidence;
  verificationStatus: VerificationStatus;
  warnings: string[];
  usedLiveModel: boolean;
  createdAt: string;
}

export interface DatasheetDocument {
  id: string;
  projectId: string;
  artifactId: string;
  filename: string;
  contentType: string;
  componentRole: ComponentRole;
  candidateComponentId: string;
  manufacturer: string;
  partNumber: string;
  documentType: DocumentType;
  parseStatus: ParseStatus;
  extractionStatus: ExtractionStatus;
  confidence: Confidence;
  pageCount: number;
  verifiedFieldCount: number;
  appliedFieldCount: number;
  hash: string;
  createdAt: string;
}

export interface ParseResult {
  datasheetId: string;
  parseStatus: ParseStatus;
  pageCount: number;
  tablesExtracted: number;
  error: string | null;
}

export interface FieldVerification {
  fieldId: string;
  verificationStatus: VerificationStatus;
}

export interface VerifyRequest {
  specId: string;
  verifications: FieldVerification[];
}

export interface ApplyProposal {
  id: string;
  targetModule: TargetModule;
  title: string;
  description: string;
  fieldIds: string[];
  payload: Record<string, unknown>;
  sourceCitations: SourceCitation[];
  confidence: Confidence;
  requiresUserApproval: boolean;
}

export interface ApplyRequest {
  specId: string;
  targetModule: TargetModule;
  fieldIds: string[];
  candidateComponentId: string;
}

export interface ApplyResponse {
  proposals: ApplyProposal[];
  skippedUnverified: string[];
}

export const ROLE_LABELS: Record<ComponentRole, string> = {
  esp32_module: "ESP32 module",
  regulator: "Regulator",
  temp_rh_sensor: "Temp/RH sensor",
  light_sensor: "Light sensor",
  usbc_connector: "USB-C connector",
  soil_connector: "Soil connector",
  connector: "Connector",
  test_point_assembly: "Test point / assembly",
  pcb_layout: "PCB layout guide",
  environmental_sensor: "Environmental sensor",
  unknown: "Unknown",
};

export const ROLE_OPTIONS: { value: ComponentRole; label: string }[] = (
  Object.keys(ROLE_LABELS) as ComponentRole[]
).map((v) => ({ value: v, label: ROLE_LABELS[v] }));

export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  extracted_unverified: "Unverified",
  user_verified: "User verified",
  expert_verified: "Expert verified",
  rejected: "Rejected",
};

export const TARGET_MODULE_LABELS: Record<TargetModule, string> = {
  component_mapping: "Component Mapping",
  electrical_budget: "Electrical Budget",
  pcb_constraints: "PCB Constraints",
  firmware: "Firmware",
  fmea: "FMEA",
  test_plan: "Test Plan",
  compliance: "Compliance",
};

/** Apply targets shown as buttons in the extraction view. */
export const APPLY_TARGETS: TargetModule[] = [
  "component_mapping",
  "electrical_budget",
  "pcb_constraints",
  "firmware",
  "fmea",
  "test_plan",
];

export function isVerified(status: VerificationStatus): boolean {
  return status === "user_verified" || status === "expert_verified";
}
