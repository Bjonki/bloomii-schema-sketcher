import { useCallback, useEffect, useMemo, useState } from "react";
import { FileScan, Download, RefreshCw, Loader2, CircleCheck, FileText } from "lucide-react";
import { PanelHeader, Card, SectionCard, Badge, Button, type Tone } from "@/components/ui";
import { useProjectStore } from "@/store/useProjectStore";
import { downloadTextFile } from "@/lib/export/exportTypes";
import { genId } from "@/data/ids";
import {
  DatasheetClient,
  ROLE_LABELS,
  TARGET_MODULE_LABELS,
  type ApplyProposal,
  type DatasheetDocument,
  type ExtractedComponentSpec,
  type ExtractionStatus,
  type ParseStatus,
  type TargetModule,
  type VerificationStatus,
} from "@/lib/datasheets";
import type { PcbConstraint } from "@/lib/pcb";
import { DatasheetUploadPanel } from "./DatasheetUploadPanel";
import { ExtractionResultView } from "./ExtractionResultView";
import { ApplySpecReview } from "./ApplySpecReview";

const PARSE_TONE: Record<ParseStatus, Tone> = { not_parsed: "slate", parsing: "blue", parsed: "green", failed: "red" };
const EXTRACT_TONE: Record<ExtractionStatus, Tone> = { not_extracted: "slate", extracting: "blue", extracted: "green", failed: "red" };

/**
 * Datasheet + Component Intelligence Pipeline. Upload datasheets, extract cited
 * specs, verify each field, and apply verified fields to the hardware modules.
 * Local-first: disabled until the cloud backbone is enabled.
 */
export function DatasheetLibraryPage() {
  const cloudConfig = useProjectStore((s) => s.cloudConfig);
  const project = useProjectStore((s) => s.project);
  const testPlan = useProjectStore((s) => s.testPlan);
  const componentMappings = useProjectStore((s) => s.componentMappings);
  const updateComponentMapping = useProjectStore((s) => s.updateComponentMapping);
  const addPcbConstraintItem = useProjectStore((s) => s.addPcbConstraintItem);
  const addFmeaItem = useProjectStore((s) => s.addFmeaItem);
  const addTestCaseWith = useProjectStore((s) => s.addTestCaseWith);
  const patchProject = useProjectStore((s) => s.patchProject);

  const client = useMemo(() => new DatasheetClient({ config: cloudConfig }), [cloudConfig]);
  const enabled = cloudConfig.enabled && cloudConfig.backendUrl.trim().length > 0;

  const [docs, setDocs] = useState<DatasheetDocument[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [spec, setSpec] = useState<ExtractedComponentSpec | null>(null);
  const [loading, setLoading] = useState(false);
  const [applyBusy, setApplyBusy] = useState(false);
  const [review, setReview] = useState<{ proposals: ApplyProposal[]; skipped: string[] } | null>(null);
  const [appliedIds, setAppliedIds] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 3500);
  };

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    const res = await client.list(project.id);
    if (res.ok) setDocs(res.value);
    setLoading(false);
  }, [client, enabled, project.id]);

  useEffect(() => {
    if (enabled) void refresh();
  }, [enabled, refresh]);

  const selectDoc = useCallback(
    async (doc: DatasheetDocument) => {
      setSelectedId(doc.id);
      setSpec(null);
      setReview(null);
      setLoading(true);
      let res = await client.extractions(doc.id);
      if (res.ok && res.value.length === 0 && doc.extractionStatus !== "extracted") {
        const ex = await client.extract(doc.id);
        if (ex.ok) {
          setSpec(ex.value);
          setLoading(false);
          void refresh();
          return;
        }
        res = await client.extractions(doc.id);
      }
      if (res.ok && res.value.length > 0) setSpec(res.value[0]);
      setLoading(false);
    },
    [client, refresh],
  );

  const setFieldStatus = useCallback(
    async (fieldId: string, status: VerificationStatus) => {
      if (!spec) return;
      // Optimistic local update.
      const next = { ...spec, extractedFields: spec.extractedFields.map((f) => (f.id === fieldId ? { ...f, verificationStatus: status } : f)) };
      setSpec(next);
      const res = await client.verify(spec.datasheetId, { specId: spec.id, verifications: [{ fieldId, verificationStatus: status }] });
      if (res.ok) setSpec(res.value);
      void refresh();
    },
    [client, spec, refresh],
  );

  const applyTarget = useCallback(
    async (target: TargetModule) => {
      if (!spec) return;
      setApplyBusy(true);
      const verifiedIds = spec.extractedFields.filter((f) => f.verificationStatus === "user_verified" || f.verificationStatus === "expert_verified").map((f) => f.id);
      const res = await client.apply(spec.datasheetId, { specId: spec.id, targetModule: target, fieldIds: verifiedIds, candidateComponentId: "" });
      if (res.ok) setReview({ proposals: res.value.proposals, skipped: res.value.skippedUnverified });
      setApplyBusy(false);
    },
    [client, spec],
  );

  // Convert a confirmed proposal into a local project record.
  const confirmApply = useCallback(
    (p: ApplyProposal) => {
      const payload = p.payload;
      const str = (k: string, fb = "") => (typeof payload[k] === "string" ? (payload[k] as string) : fb);
      const cites = p.sourceCitations.map((c) => (c.page != null ? `p.${c.page}` : "src")).join(", ");
      const provenance = `From datasheet (${cites || "cited"}).`;

      switch (p.targetModule) {
        case "component_mapping": {
          const blockId = str("blockId");
          const note = `${str("note", p.description)} ${provenance}`.trim();
          const existing = componentMappings.find((m) => m.blockId === blockId);
          if (existing) updateComponentMapping(blockId, { notes: `${existing.notes}\n${note}`.trim() });
          else patchProject({ notes: `${project.notes ?? ""}\n\n[Datasheet · ${blockId}] ${note}`.trim() });
          break;
        }
        case "electrical_budget":
          patchProject({ notes: `${project.notes ?? ""}\n\n[Datasheet · electrical] ${p.description} ${provenance}`.trim() });
          break;
        case "firmware":
          patchProject({ notes: `${project.notes ?? ""}\n\n[Datasheet · firmware] ${str("note", p.description)} ${provenance}`.trim() });
          break;
        case "compliance":
          patchProject({ notes: `${project.notes ?? ""}\n\n[Datasheet · compliance] ${str("note", p.description)} ${provenance}`.trim() });
          break;
        case "pcb_constraints": {
          const constraint: PcbConstraint = {
            id: genId("pcb"),
            title: str("title", p.title),
            category: "manufacturability",
            priority: "should",
            severity: "warning",
            appliesToBlockIds: [],
            appliesToComponentIds: [],
            appliesToNets: [],
            description: str("description", p.description),
            rationale: provenance,
            implementationGuidance: [],
            verificationMethod: [],
            status: "needs_expert_review",
            notes: provenance,
          };
          addPcbConstraintItem(constraint);
          break;
        }
        case "fmea":
          addFmeaItem({ failureMode: str("failureMode", p.title), effect: p.description, notes: provenance });
          break;
        case "test_plan": {
          const phaseId = testPlan.testPhases[0]?.id ?? "phase_module";
          addTestCaseWith(phaseId, { title: str("title", p.title), purpose: str("purpose", p.description), notes: provenance });
          break;
        }
      }
      setAppliedIds((ids) => [...ids, p.id]);
      flash(`Applied to ${TARGET_MODULE_LABELS[p.targetModule]}.`);
    },
    [componentMappings, updateComponentMapping, patchProject, addPcbConstraintItem, addFmeaItem, addTestCaseWith, project.notes, testPlan.testPhases],
  );

  // ---- Exports --------------------------------------------------------------
  const gatherSpecs = useCallback(async (): Promise<Record<string, ExtractedComponentSpec[]>> => {
    const out: Record<string, ExtractedComponentSpec[]> = {};
    for (const d of docs) {
      const res = await client.extractions(d.id);
      out[d.id] = res.ok ? res.value : [];
    }
    return out;
  }, [client, docs]);

  const exportReport = useCallback(async () => {
    const specs = await gatherSpecs();
    const lines = [`# Datasheet extraction report — ${project.projectName}`, "", `Revision ${project.revision} · generated ${new Date().toISOString()}`, ""];
    for (const d of docs) {
      lines.push(`## ${d.filename} — ${ROLE_LABELS[d.componentRole]}`);
      lines.push(`Part ${d.partNumber || "—"} · ${d.manufacturer || "—"} · confidence ${d.confidence} · parse ${d.parseStatus} · extract ${d.extractionStatus}`);
      for (const s of specs[d.id] ?? []) {
        for (const f of s.extractedFields) {
          lines.push(`- ${f.name}: ${f.value}${f.unit ? " " + f.unit : ""} [${f.verificationStatus}]${f.sourcePage != null ? ` (p.${f.sourcePage})` : ""}`);
        }
      }
      lines.push("");
    }
    lines.push("_AI-extracted — verify before use. Not verified specs, safety or compliance._");
    downloadTextFile("datasheet_extraction_report.md", lines.join("\n"), "text/markdown");
  }, [docs, gatherSpecs, project.projectName, project.revision]);

  const exportCsv = useCallback(async () => {
    const specs = await gatherSpecs();
    const rows = ["datasheet,role,part,field,value,unit,category,confidence,verification,source_page"];
    for (const d of docs) {
      for (const s of specs[d.id] ?? []) {
        for (const f of s.extractedFields) {
          const esc = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
          rows.push([esc(d.filename), d.componentRole, esc(s.partNumber), esc(f.name), esc(f.value), esc(f.unit), f.category, f.confidence, f.verificationStatus, f.sourcePage ?? ""].join(","));
        }
      }
    }
    downloadTextFile("extracted_component_specs.csv", rows.join("\n"), "text/csv");
  }, [docs, gatherSpecs]);

  const exportChecklist = useCallback(async () => {
    const specs = await gatherSpecs();
    const lines = [`# Component verification checklist — ${project.projectName}`, ""];
    for (const d of docs) {
      lines.push(`## ${d.filename} (${ROLE_LABELS[d.componentRole]})`);
      for (const s of specs[d.id] ?? []) {
        for (const f of s.extractedFields) {
          const box = f.verificationStatus === "user_verified" || f.verificationStatus === "expert_verified" ? "x" : " ";
          lines.push(`- [${box}] ${f.name}: ${f.value}${f.unit ? " " + f.unit : ""} — ${f.verificationStatus}`);
        }
      }
      lines.push("");
    }
    downloadTextFile("component_verification_checklist.md", lines.join("\n"), "text/markdown");
  }, [docs, gatherSpecs, project.projectName]);

  const exportCitations = useCallback(async () => {
    const specs = await gatherSpecs();
    const lines = [`# Datasheet source citations — ${project.projectName}`, ""];
    for (const d of docs) {
      lines.push(`## ${d.filename}`);
      for (const s of specs[d.id] ?? []) {
        for (const f of s.extractedFields) {
          if (f.sourceText) lines.push(`- **${f.name}** (${f.sourcePage != null ? `p.${f.sourcePage}` : "?"}): “${f.sourceText}”`);
        }
      }
      lines.push("");
    }
    downloadTextFile("datasheet_source_citations.md", lines.join("\n"), "text/markdown");
  }, [docs, gatherSpecs, project.projectName]);

  return (
    <div className="space-y-4">
      <PanelHeader
        title="Datasheet Intelligence"
        description="Extract cited hardware specs from datasheets into the Component Mapping, Electrical Budget, PCB, FMEA, Firmware and Test Plan modules. AI extraction is never final — verify every field."
        actions={<Badge tone={enabled ? "green" : "slate"}><FileScan size={13} /> {enabled ? "Cloud on" : "Local-first (offline)"}</Badge>}
      />

      {!enabled && (
        <Card className="border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          The datasheet pipeline needs the Azure cloud backbone. Enable cloud and set a backend URL in the <strong>Cloud</strong> settings page.
        </Card>
      )}

      {toast && (
        <div className="flex items-center gap-2 rounded-lg border border-greenhouse-200 bg-greenhouse-50 px-3 py-2 text-sm text-greenhouse-800">
          <CircleCheck size={15} /> {toast}
        </div>
      )}

      <DatasheetUploadPanel client={client} enabled={enabled} projectId={project.id} revision={project.revision} onUploaded={refresh} />

      <SectionCard
        title={`Datasheet library (${docs.length})`}
        description="Uploaded documents with parse/extraction status and verified-field counts."
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <Button variant="ghost" onClick={refresh} disabled={!enabled || loading}><RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh</Button>
            <Button variant="ghost" onClick={exportReport} disabled={docs.length === 0}><Download size={14} /> Report</Button>
            <Button variant="ghost" onClick={exportCsv} disabled={docs.length === 0}><Download size={14} /> CSV</Button>
            <Button variant="ghost" onClick={exportChecklist} disabled={docs.length === 0}><Download size={14} /> Checklist</Button>
            <Button variant="ghost" onClick={exportCitations} disabled={docs.length === 0}><Download size={14} /> Citations</Button>
          </div>
        }
      >
        {docs.length === 0 ? (
          <p className="text-sm text-slate-500">No datasheets yet. Upload one above.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-greenhouse-100 text-slate-500">
                  <th className="py-1.5 pr-3">Filename</th>
                  <th className="py-1.5 pr-3">Role</th>
                  <th className="py-1.5 pr-3">Parse</th>
                  <th className="py-1.5 pr-3">Extract</th>
                  <th className="py-1.5 pr-3">Conf.</th>
                  <th className="py-1.5 pr-3">Verified</th>
                  <th className="py-1.5 pr-3"></th>
                </tr>
              </thead>
              <tbody>
                {docs.map((d) => (
                  <tr key={d.id} className={`border-b border-greenhouse-50 ${selectedId === d.id ? "bg-greenhouse-50/50" : ""}`}>
                    <td className="py-2 pr-3 font-medium text-slate-700"><span className="flex items-center gap-1.5"><FileText size={13} className="text-slate-400" />{d.filename}</span></td>
                    <td className="py-2 pr-3 text-slate-500">{ROLE_LABELS[d.componentRole]}</td>
                    <td className="py-2 pr-3"><Badge tone={PARSE_TONE[d.parseStatus]}>{d.parseStatus}</Badge></td>
                    <td className="py-2 pr-3"><Badge tone={EXTRACT_TONE[d.extractionStatus]}>{d.extractionStatus}</Badge></td>
                    <td className="py-2 pr-3"><Badge tone={d.confidence === "high" ? "green" : d.confidence === "medium" ? "blue" : "amber"}>{d.confidence}</Badge></td>
                    <td className="py-2 pr-3 tabular-nums text-slate-600">{d.verifiedFieldCount}</td>
                    <td className="py-2 pr-3"><Button variant="ghost" onClick={() => void selectDoc(d)}>Open</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {loading && !spec && <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 size={15} className="animate-spin" /> Loading…</div>}

      {spec && (
        <ExtractionResultView spec={spec} applyBusy={applyBusy} onSetStatus={setFieldStatus} onApplyTarget={applyTarget} />
      )}

      {review && (
        <ApplySpecReview
          proposals={review.proposals}
          skippedUnverified={review.skipped}
          appliedIds={appliedIds}
          onConfirm={confirmApply}
          onClose={() => setReview(null)}
        />
      )}
    </div>
  );
}
