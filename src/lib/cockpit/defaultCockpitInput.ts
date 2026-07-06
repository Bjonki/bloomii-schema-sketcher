import { createDefaultBloomiiProject } from "@/data/defaultProject";
import { buildDefaultEdaMappings } from "@/lib/eda";
import { buildComponentLibrary, buildComponentMappings } from "@/lib/components";
import { DEFAULT_PCB_BOARD, buildPcbConstraints } from "@/lib/pcb";
import { buildDefaultFirmwareConfig } from "@/lib/firmware";
import { buildDefaultTelemetryContract } from "@/lib/telemetry";
import { buildDefaultTestPlan } from "@/lib/testing";
import { buildDefaultPilotPack } from "@/lib/pilot";
import { buildDefaultBloomiiRequirements } from "@/lib/traceability";
import { DEFAULT_CURRENT_REVISION_ID, buildDefaultBloomiiRevisions } from "@/lib/revisions";
import { buildDefaultBloomiiFmea } from "@/lib/fmea";
import {
  buildDefaultAdcInput,
  buildDefaultAssumptions,
  buildDefaultBatteryInput,
  buildDefaultConsumers,
  buildDefaultI2cInput,
  buildDefaultLedInput,
  buildDefaultRegulatorInput,
} from "@/lib/electrical";
import { buildDefaultEnclosureConcept, buildDefaultMechanicalConstraints } from "@/lib/mechanical";
import {
  buildDefaultCalibrationProcedures,
  buildDefaultDataQualityRules,
  buildDefaultPlausibilityRanges,
  buildDefaultTrustStates,
} from "@/lib/sensorQuality";
import { buildDefaultBenchDevices, buildDefaultBringupChecklist } from "@/lib/bringup";
import {
  buildDefaultComplianceAreas,
  buildDefaultComplianceChecklist,
  buildDefaultComplianceRisks,
} from "@/lib/compliance";
import type { CockpitInput } from "./engineeringReadinessEngine";

/** Assemble a full default CockpitInput from every module's default builders. */
export function buildDefaultCockpitInput(): CockpitInput {
  const project = createDefaultBloomiiProject();
  const componentLibrary = buildComponentLibrary();
  return {
    project,
    edaMappings: buildDefaultEdaMappings(project),
    componentLibrary,
    componentMappings: buildComponentMappings(project, componentLibrary),
    pcbConstraints: buildPcbConstraints(project),
    pcbBoard: { ...DEFAULT_PCB_BOARD },
    firmwareConfig: buildDefaultFirmwareConfig(project),
    telemetryContract: buildDefaultTelemetryContract(project),
    testPlan: buildDefaultTestPlan(project),
    pilotPack: buildDefaultPilotPack(project),
    traceabilityRequirements: buildDefaultBloomiiRequirements(),
    traceabilityLinks: [],
    revisions: buildDefaultBloomiiRevisions(),
    hardwareChanges: [],
    currentRevisionId: DEFAULT_CURRENT_REVISION_ID,
    expertReviewSessions: [],
    expertFeedbackItems: [],
    expertActions: [],
    fmeaItems: buildDefaultBloomiiFmea(),
    electricalAssumptions: buildDefaultAssumptions(),
    powerConsumers: buildDefaultConsumers(),
    regulatorInput: buildDefaultRegulatorInput(),
    batteryInput: buildDefaultBatteryInput(),
    i2cInput: buildDefaultI2cInput(),
    adcInput: buildDefaultAdcInput(),
    ledInput: buildDefaultLedInput(),
    enclosureConcept: buildDefaultEnclosureConcept(),
    mechanicalConstraints: buildDefaultMechanicalConstraints(),
    calibrationProcedures: buildDefaultCalibrationProcedures(),
    dataQualityRules: buildDefaultDataQualityRules(),
    plausibilityRanges: buildDefaultPlausibilityRanges(),
    sensorTrustStates: buildDefaultTrustStates(),
    prototypeDevices: buildDefaultBenchDevices(),
    bringupRuns: [],
    bringupChecklist: buildDefaultBringupChecklist(),
    bringupIssues: [],
    complianceAreas: buildDefaultComplianceAreas(),
    complianceChecklist: buildDefaultComplianceChecklist(),
    complianceRisks: buildDefaultComplianceRisks(),
  };
}
