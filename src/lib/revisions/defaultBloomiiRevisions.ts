import type { HardwareRevision, RevisionStatus, RevisionType } from "./revisionTypes";

/**
 * Default planned Bloomii revision ladder: module prototype → first schematic →
 * expert review → first PCB bring-up → greenhouse test → pilot candidate.
 *
 * Deterministic literal ids. Statuses are conservative: only the working
 * schematic draft is "in review"; every later revision is a planned "draft"
 * until it is actually reached. Snapshots start null and are captured on demand.
 */

const NOW = "2026-07-04T00:00:00.000Z";

/** Id of the current working revision (the first schematic draft). */
export const DEFAULT_CURRENT_REVISION_ID = "rev_0_1";

interface LadderInput {
  id: string;
  revisionCode: string;
  name: string;
  description: string;
  revisionType: RevisionType;
  status: RevisionStatus;
  parentRevisionId: string | null;
  knownIssues?: string[];
}

function revision(input: LadderInput): HardwareRevision {
  return {
    id: input.id,
    revisionCode: input.revisionCode,
    name: input.name,
    description: input.description,
    revisionType: input.revisionType,
    status: input.status,
    createdAt: NOW,
    updatedAt: NOW,
    createdBy: "Founder",
    parentRevisionId: input.parentRevisionId,
    snapshot: null,
    changeIds: [],
    linkedExpertFeedbackIds: [],
    linkedRiskIds: [],
    linkedFmeaItemIds: [],
    linkedTestCaseIds: [],
    linkedRequirementIds: [],
    linkedDecisionIds: [],
    releaseNotes: "",
    knownIssues: input.knownIssues ?? [],
    approvalNotes: "",
    manufacturingNotes: "",
  };
}

/** Build a fresh copy of the default planned revision ladder. */
export function buildDefaultBloomiiRevisions(): HardwareRevision[] {
  return [
    revision({
      id: "rev_0_0",
      revisionCode: "REV-0.0",
      name: "Module Prototype",
      description: "Validate ESP32, sensors, Wi-Fi, soil probe and basic telemetry using off-the-shelf modules on a breadboard/dev board.",
      revisionType: "module_prototype",
      status: "draft",
      parentRevisionId: null,
    }),
    revision({
      id: "rev_0_1",
      revisionCode: "REV-0.1",
      name: "First Schematic Draft",
      description: "First reviewable schematic architecture and EDA handoff draft for the custom Bloomii board.",
      revisionType: "schematic_draft",
      status: "in_review",
      parentRevisionId: "rev_0_0",
      knownIssues: [
        "Exact ESP32 module, 3.3V regulator and USB-C connector parts are not finalised — flagged as TODOs for the electronics expert.",
        "Light sensor inclusion in Rev 0.1 is pending a saturation test.",
      ],
    }),
    revision({
      id: "rev_0_2",
      revisionCode: "REV-0.2",
      name: "Expert Review Update",
      description: "Incorporate electronics-expert feedback before PCB layout/manufacture.",
      revisionType: "expert_review_update",
      status: "draft",
      parentRevisionId: "rev_0_1",
    }),
    revision({
      id: "rev_0_3",
      revisionCode: "REV-0.3",
      name: "First PCB Bring-Up",
      description: "Tiny board batch for bench bring-up (power, programming, sensors, telemetry).",
      revisionType: "pcb_revision",
      status: "draft",
      parentRevisionId: "rev_0_2",
    }),
    revision({
      id: "rev_0_4",
      revisionCode: "REV-0.4",
      name: "Greenhouse Test Revision",
      description: "Fix bring-up issues and test in real greenhouse conditions.",
      revisionType: "greenhouse_test_revision",
      status: "draft",
      parentRevisionId: "rev_0_3",
    }),
    revision({
      id: "rev_0_5",
      revisionCode: "REV-0.5",
      name: "Pilot Candidate",
      description: "Candidate for 10–20 controlled pilot units after bench + greenhouse success.",
      revisionType: "pilot_candidate",
      status: "draft",
      parentRevisionId: "rev_0_4",
    }),
  ];
}
