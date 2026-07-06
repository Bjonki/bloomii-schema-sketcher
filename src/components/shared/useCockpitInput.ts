import { useMemo } from "react";
import { useProjectStore } from "@/store/useProjectStore";
import type { CockpitInput } from "@/lib/cockpit";

/** Assemble the aggregated CockpitInput from the store (shared by the cockpit + graph). */
export function useCockpitInput(): CockpitInput {
  const project = useProjectStore((s) => s.project);
  const edaMappings = useProjectStore((s) => s.edaMappings);
  const componentLibrary = useProjectStore((s) => s.componentLibrary);
  const componentMappings = useProjectStore((s) => s.componentMappings);
  const pcbConstraints = useProjectStore((s) => s.pcbConstraints);
  const pcbBoard = useProjectStore((s) => s.pcbBoard);
  const firmwareConfig = useProjectStore((s) => s.firmwareConfig);
  const telemetryContract = useProjectStore((s) => s.telemetryContract);
  const testPlan = useProjectStore((s) => s.testPlan);
  const pilotPack = useProjectStore((s) => s.pilotPack);
  const traceabilityRequirements = useProjectStore((s) => s.traceabilityRequirements);
  const traceabilityLinks = useProjectStore((s) => s.traceabilityLinks);
  const revisions = useProjectStore((s) => s.revisions);
  const hardwareChanges = useProjectStore((s) => s.hardwareChanges);
  const currentRevisionId = useProjectStore((s) => s.currentRevisionId);
  const expertReviewSessions = useProjectStore((s) => s.expertReviewSessions);
  const expertFeedbackItems = useProjectStore((s) => s.expertFeedbackItems);
  const expertActions = useProjectStore((s) => s.expertActions);
  const fmeaItems = useProjectStore((s) => s.fmeaItems);
  const electricalAssumptions = useProjectStore((s) => s.electricalAssumptions);
  const powerConsumers = useProjectStore((s) => s.powerConsumers);
  const regulatorInput = useProjectStore((s) => s.regulatorInput);
  const batteryInput = useProjectStore((s) => s.batteryInput);
  const i2cInput = useProjectStore((s) => s.i2cInput);
  const adcInput = useProjectStore((s) => s.adcInput);
  const ledInput = useProjectStore((s) => s.ledInput);
  const enclosureConcept = useProjectStore((s) => s.enclosureConcept);
  const mechanicalConstraints = useProjectStore((s) => s.mechanicalConstraints);
  const calibrationProcedures = useProjectStore((s) => s.calibrationProcedures);
  const dataQualityRules = useProjectStore((s) => s.dataQualityRules);
  const plausibilityRanges = useProjectStore((s) => s.plausibilityRanges);
  const sensorTrustStates = useProjectStore((s) => s.sensorTrustStates);
  const prototypeDevices = useProjectStore((s) => s.prototypeDevices);
  const bringupRuns = useProjectStore((s) => s.bringupRuns);
  const bringupChecklist = useProjectStore((s) => s.bringupChecklist);
  const bringupIssues = useProjectStore((s) => s.bringupIssues);
  const complianceAreas = useProjectStore((s) => s.complianceAreas);
  const complianceChecklist = useProjectStore((s) => s.complianceChecklist);
  const complianceRisks = useProjectStore((s) => s.complianceRisks);

  return useMemo(
    () => ({
      project, edaMappings, componentLibrary, componentMappings, pcbConstraints, pcbBoard, firmwareConfig,
      telemetryContract, testPlan, pilotPack, traceabilityRequirements, traceabilityLinks, revisions,
      hardwareChanges, currentRevisionId, expertReviewSessions, expertFeedbackItems, expertActions, fmeaItems,
      electricalAssumptions, powerConsumers, regulatorInput, batteryInput, i2cInput, adcInput, ledInput,
      enclosureConcept, mechanicalConstraints, calibrationProcedures, dataQualityRules, plausibilityRanges,
      sensorTrustStates, prototypeDevices, bringupRuns, bringupChecklist, bringupIssues, complianceAreas,
      complianceChecklist, complianceRisks,
    }),
    [project, edaMappings, componentLibrary, componentMappings, pcbConstraints, pcbBoard, firmwareConfig,
      telemetryContract, testPlan, pilotPack, traceabilityRequirements, traceabilityLinks, revisions,
      hardwareChanges, currentRevisionId, expertReviewSessions, expertFeedbackItems, expertActions, fmeaItems,
      electricalAssumptions, powerConsumers, regulatorInput, batteryInput, i2cInput, adcInput, ledInput,
      enclosureConcept, mechanicalConstraints, calibrationProcedures, dataQualityRules, plausibilityRanges,
      sensorTrustStates, prototypeDevices, bringupRuns, bringupChecklist, bringupIssues, complianceAreas,
      complianceChecklist, complianceRisks],
  );
}
