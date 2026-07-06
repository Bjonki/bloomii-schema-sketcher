import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Library, HardDrive, Cloud } from "lucide-react";
import { Card, Badge, Button, Select, Th } from "@/components/ui";
import type { CloudArtifact, CloudArtifactType, CloudClient } from "@/lib/cloud";
import {
  ARTIFACT_STATUS_LABELS,
  ARTIFACT_STATUS_TONE,
  type UnifiedArtifact,
  type UnifiedArtifactKind,
  type UnifiedArtifactStatus,
} from "@/lib/platform";

const KIND_MAP: Record<CloudArtifactType, UnifiedArtifactKind> = {
  hardware_brief: "generated_export",
  datasheet: "datasheet",
  schematic_export: "generated_export",
  bom: "generated_export",
  expert_feedback: "expert_feedback_doc",
  fmea: "generated_export",
  test_report: "test_log",
  firmware: "firmware_file",
  telemetry_contract: "generated_export",
  pcb_constraints: "generated_export",
  manufacturing_pack: "manufacturing_pack",
  image: "other",
  other: "other",
};

function cloudToUnified(a: CloudArtifact): UnifiedArtifact {
  let status: UnifiedArtifactStatus = "synced";
  if (a.indexedStatus === "indexed") status = "indexed";
  else if (a.parsedStatus === "parsed") status = "parsed";
  const usedByAgent = a.metadata && (a.metadata as Record<string, unknown>)["usedByAgent"] === true;
  if (usedByAgent) status = "used_by_agent";
  return {
    id: a.id,
    kind: KIND_MAP[a.artifactType] ?? "other",
    name: a.filename,
    status,
    origin: "cloud",
    detail: `${a.artifactType} · rev ${a.sourceRevision}`,
    sizeBytes: null,
    updatedAt: a.createdAt,
  };
}

/**
 * Unified artifact library — local + cloud artifacts in one place.
 *
 * Local artifacts (generated exports, referenced datasheets, feedback docs,
 * test logs, firmware, manufacturing packs) are always shown. Cloud artifacts
 * are merged in when the backend is connected, with sync / parse / index /
 * used-by-agent status.
 */
export function UnifiedArtifactLibrary({
  localArtifacts,
  cloudEnabled,
  client,
  projectId,
}: {
  localArtifacts: UnifiedArtifact[];
  cloudEnabled: boolean;
  client: CloudClient;
  projectId: string;
}) {
  const [cloudArtifacts, setCloudArtifacts] = useState<UnifiedArtifact[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<UnifiedArtifactStatus | "all">("all");
  const [note, setNote] = useState("");

  const refresh = useCallback(async () => {
    if (!cloudEnabled) {
      setCloudArtifacts([]);
      return;
    }
    setLoading(true);
    const res = await client.listArtifacts(projectId);
    if (res.ok) setCloudArtifacts(res.value.map(cloudToUnified));
    else setNote(res.error.message);
    setLoading(false);
  }, [client, cloudEnabled, projectId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const all = useMemo(() => [...cloudArtifacts, ...localArtifacts], [cloudArtifacts, localArtifacts]);
  const shown = statusFilter === "all" ? all : all.filter((a) => a.status === statusFilter);

  const statusOptions = [
    { value: "all", label: "All statuses" },
    ...(Object.keys(ARTIFACT_STATUS_LABELS) as UnifiedArtifactStatus[]).map((s) => ({ value: s, label: ARTIFACT_STATUS_LABELS[s] })),
  ];

  return (
    <Card className="p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">
          <Library size={15} className="text-violet-600" /> Unified artifact library
        </h3>
        <div className="flex items-center gap-2">
          <Select value={statusFilter} onChange={(v) => setStatusFilter(v as UnifiedArtifactStatus | "all")} options={statusOptions} className="w-40" />
          <Button onClick={refresh} disabled={!cloudEnabled}>
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh cloud
          </Button>
        </div>
      </div>

      {!cloudEnabled && (
        <p className="mb-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] text-sky-800">
          Local-first mode — showing on-device artifacts only. Connect the backend to sync, parse, and index them for retrieval.
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-greenhouse-100">
              <Th>Artifact</Th>
              <Th>Origin</Th>
              <Th>Kind</Th>
              <Th>Status</Th>
              <Th>Detail</Th>
            </tr>
          </thead>
          <tbody>
            {shown.map((a) => (
              <tr key={`${a.origin}_${a.id}`} className="border-b border-greenhouse-50">
                <td className="py-2 pr-3 font-medium text-slate-700">{a.name}</td>
                <td className="py-2 pr-3">
                  <Badge tone={a.origin === "cloud" ? "blue" : "slate"}>
                    {a.origin === "cloud" ? <Cloud size={11} /> : <HardDrive size={11} />} {a.origin}
                  </Badge>
                </td>
                <td className="py-2 pr-3 text-xs text-slate-500">{a.kind.replace(/_/g, " ")}</td>
                <td className="py-2 pr-3">
                  <Badge tone={ARTIFACT_STATUS_TONE[a.status]}>{ARTIFACT_STATUS_LABELS[a.status]}</Badge>
                </td>
                <td className="py-2 pr-3 text-xs text-slate-500">{a.detail}</td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={5} className="py-4 text-center text-xs text-slate-400">
                  No artifacts for this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {note && <p className="mt-2 text-xs text-slate-500">{note}</p>}
    </Card>
  );
}
